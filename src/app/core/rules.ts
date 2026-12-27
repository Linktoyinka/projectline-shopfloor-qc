import {
  CheckAnswer, CheckDefinition, InspectionResult, Item, Lot, LotStatus, PurchaseOrder, ReceiptLineInput,
} from './models';

/** Business rules kept as pure functions so they are easy to test and reuse. */

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Lot numbers read like L261227-TUBE-03: receipt date, a short item code and a sequence for that day. */
export function makeLotNumber(date: Date, itemCode: string, sequence: number): string {
  const yymmdd = `${pad(date.getFullYear() % 100)}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const parts = itemCode.split('-');
  const short = (parts[1] ?? parts[0]).slice(0, 5).toUpperCase();
  return `L${yymmdd}-${short}-${pad(sequence)}`;
}

/** Next free sequence for an item on a date, given lot numbers already used. */
export function nextSequence(existing: string[], date: Date, itemCode: string): number {
  let seq = 1;
  const used = new Set(existing);
  while (used.has(makeLotNumber(date, itemCode, seq))) seq++;
  return seq;
}

export function expiryFor(item: Item, received: Date): string | undefined {
  if (!item.shelfLifeDays) return undefined;
  const d = new Date(received);
  d.setDate(d.getDate() + item.shelfLifeDays);
  return isoDate(d);
}

export const lineKey = (docEntry: number, lineNum: number) => `${docEntry}:${lineNum}`;

/** Open quantity left on a PO line after the receipts already made in this app. */
export function openQty(po: PurchaseOrder, lineNum: number, received: Record<string, number>): number {
  const line = po.DocumentLines.find((l) => l.LineNum === lineNum);
  if (!line) return 0;
  return Math.max(0, line.OpenQty - (received[lineKey(po.DocEntry, lineNum)] ?? 0));
}

/** Returns a list of problems; an empty list means the receipt can be posted. */
export function validateReceipt(
  po: PurchaseOrder,
  lines: ReceiptLineInput[],
  received: Record<string, number>,
  existingLots: string[],
): string[] {
  const errors: string[] = [];
  const active = lines.filter((l) => l.quantity > 0);
  if (active.length === 0) errors.push('Enter a quantity on at least one line.');
  const seen = new Set<string>();
  for (const l of active) {
    const open = openQty(po, l.LineNum, received);
    if (!Number.isFinite(l.quantity) || l.quantity < 0) errors.push(`Line ${l.LineNum + 1}: quantity must be a positive number.`);
    if (l.quantity > open) errors.push(`Line ${l.LineNum + 1}: ${l.quantity} is more than the ${open} still open.`);
    const batch = l.batchNumber.trim();
    if (!batch) errors.push(`Line ${l.LineNum + 1}: a lot number is required.`);
    else if (seen.has(batch) || existingLots.includes(batch)) errors.push(`Lot ${batch} is already in use.`);
    seen.add(batch);
  }
  return errors;
}

/**
 * Builds the body SAP Business One's Service Layer expects for a Goods Receipt PO
 * (entity PurchaseDeliveryNotes), copied from the purchase order (BaseType 22) with batch numbers.
 */
export function toGoodsReceiptPO(po: PurchaseOrder, lines: ReceiptLineInput[], date: Date, operator: string) {
  return {
    CardCode: po.CardCode,
    DocDate: isoDate(date),
    Comments: `Received on the shop floor by ${operator}. Based on PO ${po.DocNum}.`,
    DocumentLines: lines
      .filter((l) => l.quantity > 0)
      .map((l) => {
        const poLine = po.DocumentLines.find((p) => p.LineNum === l.LineNum)!;
        return {
          BaseType: 22,
          BaseEntry: po.DocEntry,
          BaseLine: l.LineNum,
          ItemCode: poLine.ItemCode,
          Quantity: l.quantity,
          WarehouseCode: poLine.WarehouseCode,
          BatchNumbers: [
            {
              BatchNumber: l.batchNumber.trim(),
              Quantity: l.quantity,
              ...(l.expiryDate ? { ExpiryDate: l.expiryDate } : {}),
            },
          ],
        };
      }),
  };
}

/** SAP Business One batch status values. Lots wait locked until quality signs them off. */
export function b1BatchStatus(status: LotStatus): string {
  switch (status) {
    case 'released': return 'bdsStatus_Released';
    case 'rejected': return 'bdsStatus_NotAccessible';
    default: return 'bdsStatus_Locked';
  }
}

export function withinTolerance(check: CheckDefinition, value: number): boolean {
  if (check.nominal === undefined || check.tolerance === undefined) return true;
  // Round to avoid floating point noise such as 0.128 - 0.12 = 0.00800000000000001.
  const deviation = Math.round(Math.abs(value - check.nominal) * 1e6) / 1e6;
  return deviation <= check.tolerance;
}

export interface Verdict {
  complete: boolean;
  failed: string[];
  suggested: InspectionResult | null;
}

/** Works out what an inspection says so far: which checks failed and what the result should be. */
export function judge(checks: CheckDefinition[], answers: CheckAnswer[]): Verdict {
  const failed: string[] = [];
  let complete = true;
  for (const check of checks) {
    const value = answers.find((a) => a.checkId === check.id)?.value;
    if (value === null || value === undefined || (typeof value === 'number' && Number.isNaN(value))) {
      complete = false;
      continue;
    }
    if (check.kind === 'measure' && typeof value === 'number' && !withinTolerance(check, value)) failed.push(check.label);
    if (check.kind === 'yes-no' && value === false) failed.push(check.label);
  }
  return { complete, failed, suggested: complete ? (failed.length ? 'fail' : 'pass') : null };
}

export const RESULT_TO_STATUS: Record<InspectionResult, LotStatus> = {
  pass: 'released',
  fail: 'rejected',
  hold: 'on-hold',
};

export const STATUS_LABEL: Record<LotStatus, string> = {
  pending: 'Awaiting inspection',
  released: 'Released',
  'on-hold': 'On hold',
  rejected: 'Rejected',
};

/** Share of inspected lots that passed the first time. Null when nothing has been inspected. */
export function firstPassYield(lots: Lot[]): number | null {
  const inspected = lots.filter((l) => l.status !== 'pending');
  if (!inspected.length) return null;
  const firstTime = inspected.filter((l) => {
    const first = l.events.find((e) => e.kind === 'inspected');
    return first?.text.startsWith('Passed');
  });
  return Math.round((firstTime.length / inspected.length) * 100);
}
