import { AppState, Lot, LotStatus, SyncJob } from './models';
import { b1BatchStatus, expiryFor, makeLotNumber } from './rules';
import { itemByCode } from './sample-data';

interface SeedLot {
  item: string;
  qty: number;
  daysAgo: number;
  po: number;
  vendor: string;
  vendorName: string;
  wh: string;
  status: LotStatus;
  inspection?: string;
}

const SEED: SeedLot[] = [
  { item: 'RM-TUBE-2120', qty: 40, daysAgo: 2, po: 20402, vendor: 'V-NSTEEL', vendorName: 'Northgate Steel Supply', wh: 'YARD', status: 'released', inspection: 'Passed inspection' },
  { item: 'BR-UCF-207', qty: 20, daysAgo: 2, po: 20409, vendor: 'V-BEARCO', vendorName: 'Western Bearing Co.', wh: 'MAIN', status: 'rejected', inspection: 'Failed inspection: housing cracked on 3 units, returned to vendor' },
  { item: 'RM-PLATE-375', qty: 6, daysAgo: 1, po: 20402, vendor: 'V-NSTEEL', vendorName: 'Northgate Steel Supply', wh: 'YARD', status: 'released', inspection: 'Passed inspection' },
  { item: 'HY-CYL-3008', qty: 8, daysAgo: 1, po: 20421, vendor: 'V-PRAIRIEH', vendorName: 'Prairie Hydraulic Components', wh: 'MAIN', status: 'released', inspection: 'Passed inspection' },
  { item: 'BR-6205-2RS', qty: 200, daysAgo: 1, po: 20409, vendor: 'V-BEARCO', vendorName: 'Western Bearing Co.', wh: 'MAIN', status: 'on-hold', inspection: 'Put on hold: two seals torn, waiting on the vendor' },
  { item: 'CT-PWD-RED', qty: 10, daysAgo: 0, po: 20412, vendor: 'V-COATPRO', vendorName: 'CoatPro Finishing Supply', wh: 'PAINT', status: 'pending' },
  { item: 'HY-HOSE-08-36', qty: 60, daysAgo: 0, po: 20415, vendor: 'V-PRAIRIEH', vendorName: 'Prairie Hydraulic Components', wh: 'MAIN', status: 'pending' },
];

/** Demo data: a few days of receipts so every screen has something to show on first visit. */
export function seedState(now: Date): AppState {
  const lots: Lot[] = [];
  const jobs: SyncJob[] = [];
  let docNum = 30087;
  SEED.forEach((s, i) => {
    // Spread receipts back from now so nothing is dated in the future.
    const at = new Date(now.getTime() - s.daysAgo * 86_400_000 - (SEED.length - i) * 50 * 60_000);
    const item = itemByCode(s.item);
    const batch = makeLotNumber(at, s.item, 1);
    const inspected = new Date(at.getTime() + 45 * 60_000).toISOString();
    const synced = `Goods Receipt PO ${docNum++}`;
    const events: Lot['events'] = [
      { at: at.toISOString(), kind: 'received', text: `Received ${s.qty} ${item.uom} from ${s.vendorName} on PO ${s.po}`, by: 'Dana K.' },
      { at: new Date(at.getTime() + 60_000).toISOString(), kind: 'synced', text: `Saved to SAP Business One: ${synced}`, by: 'Dana K.' },
    ];
    if (s.inspection) events.push({ at: inspected, kind: 'inspected', text: s.inspection, by: 'Marc T.' });
    lots.unshift({
      id: `lot-seed-${i}`,
      BatchNumber: batch,
      ItemCode: s.item,
      quantity: s.qty,
      WarehouseCode: s.wh,
      status: s.status,
      receivedAt: at.toISOString(),
      expiryDate: expiryFor(item, at),
      poDocNum: s.po,
      poDocEntry: s.po - 20000,
      poLineNum: 0,
      CardCode: s.vendor,
      events,
    });
    jobs.push({
      id: `job-seed-${i}`, kind: 'GoodsReceiptPO', endpoint: 'POST /b1s/v2/PurchaseDeliveryNotes',
      payload: { CardCode: s.vendor, DocumentLines: [{ BaseType: 22, BaseEntry: s.po - 20000, BaseLine: 0, ItemCode: s.item, Quantity: s.qty, BatchNumbers: [{ BatchNumber: batch, Quantity: s.qty }] }] },
      status: 'synced', attempts: 1, createdAt: at.toISOString(), result: synced, summary: `Goods receipt for PO ${s.po}, 1 lot`,
    });
    if (s.inspection) {
      jobs.push({
        id: `job-seed-${i}-s`, kind: 'BatchStatus', endpoint: 'PATCH /b1s/v2/BatchNumberDetails(AbsEntry)',
        payload: { ItemCode: s.item, Batch: batch, Status: b1BatchStatus(s.status) },
        status: 'synced', attempts: 1, createdAt: inspected, result: `Batch ${batch} updated`,
        summary: `Batch ${batch} to ${b1BatchStatus(s.status).replace('bdsStatus_', '')}`,
      });
    }
  });
  return {
    lots,
    inspections: [],
    jobs: jobs.sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
    received: { '421:1': 0 },
    operator: 'Dana K.',
  };
}
