import { Injectable, computed } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { BehaviorSubject, Observable } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';
import {
  AppState, CheckAnswer, Inspection, InspectionResult, Lot, LotEvent, PurchaseOrder, ReceiptLineInput, SyncJob,
} from './models';
import { RESULT_TO_STATUS, b1BatchStatus, expiryFor, lineKey, toGoodsReceiptPO } from './rules';
import { itemByCode } from './sample-data';
import { seedState } from './seed';

const STORAGE_KEY = 'shopfloor-qc:v1';

let counter = 0;
export const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(counter++).toString(36)}`;

/**
 * One store for the app, built on a BehaviorSubject. Components read slices as observables or
 * signals; every change goes through a named method, so the flow of data stays easy to follow.
 */
@Injectable({ providedIn: 'root' })
export class AppStore {
  private readonly state$ = new BehaviorSubject<AppState>(this.load());
  /** Clock, replaceable in tests. */
  now: () => Date = () => new Date();

  readonly lots$ = this.select((s) => s.lots);
  readonly jobs$ = this.select((s) => s.jobs);

  readonly lots = toSignal(this.lots$, { requireSync: true });
  readonly jobs = toSignal(this.jobs$, { requireSync: true });
  readonly inspections = toSignal(this.select((s) => s.inspections), { requireSync: true });
  readonly received = toSignal(this.select((s) => s.received), { requireSync: true });
  readonly operator = toSignal(this.select((s) => s.operator), { requireSync: true });

  readonly pendingLots = computed(() => this.lots().filter((l) => l.status === 'pending'));
  readonly unsyncedCount = computed(() => this.jobs().filter((j) => j.status !== 'synced').length);

  constructor() {
    this.state$.subscribe((s) => {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
      } catch {
        /* storage full or blocked: the app still works for this visit */
      }
    });
  }

  get snapshot(): AppState {
    return this.state$.value;
  }

  select<T>(project: (s: AppState) => T): Observable<T> {
    return this.state$.pipe(map(project), distinctUntilChanged());
  }

  lot(id: string): Lot | undefined {
    return this.snapshot.lots.find((l) => l.id === id);
  }

  /** Records a receipt: new lots wait for inspection and a Goods Receipt PO is queued for SAP. */
  receive(po: PurchaseOrder, lines: ReceiptLineInput[]): Lot[] {
    const at = this.now();
    const by = this.snapshot.operator;
    const active = lines.filter((l) => l.quantity > 0);
    const lots: Lot[] = active.map((l) => {
      const poLine = po.DocumentLines.find((p) => p.LineNum === l.LineNum)!;
      const item = itemByCode(poLine.ItemCode);
      return {
        id: newId('lot'),
        BatchNumber: l.batchNumber.trim(),
        ItemCode: poLine.ItemCode,
        quantity: l.quantity,
        WarehouseCode: poLine.WarehouseCode,
        status: 'pending',
        receivedAt: at.toISOString(),
        expiryDate: l.expiryDate ?? expiryFor(item, at),
        poDocNum: po.DocNum,
        poDocEntry: po.DocEntry,
        poLineNum: l.LineNum,
        CardCode: po.CardCode,
        events: [this.event('received', `Received ${l.quantity} ${item.uom} from ${po.CardName} on PO ${po.DocNum}`)],
      };
    });
    const job: SyncJob = {
      id: newId('job'),
      kind: 'GoodsReceiptPO',
      endpoint: 'POST /b1s/v2/PurchaseDeliveryNotes',
      payload: toGoodsReceiptPO(po, active.map((l, i) => ({ ...l, expiryDate: lots[i].expiryDate })), at, by),
      status: 'queued',
      attempts: 0,
      createdAt: at.toISOString(),
      summary: `Goods receipt for PO ${po.DocNum}, ${lots.length} lot${lots.length === 1 ? '' : 's'}`,
    };
    const received = { ...this.snapshot.received };
    for (const l of active) {
      const key = lineKey(po.DocEntry, l.LineNum);
      received[key] = (received[key] ?? 0) + l.quantity;
    }
    this.patch((s) => ({ ...s, lots: [...lots, ...s.lots], jobs: [...s.jobs, job], received }));
    return lots;
  }

  /** Saves an inspection, moves the lot to its new status and queues the batch status change for SAP. */
  inspect(lotId: string, answers: CheckAnswer[], result: InspectionResult, note: string): Inspection {
    const lot = this.lot(lotId);
    if (!lot) throw new Error(`Unknown lot ${lotId}`);
    const at = this.now().toISOString();
    const inspection: Inspection = { id: newId('insp'), lotId, at, by: this.snapshot.operator, answers, result, note };
    const status = RESULT_TO_STATUS[result];
    const word = { pass: 'Passed', fail: 'Failed', hold: 'Put on hold' }[result];
    const text = `${word} inspection${note ? `: ${note}` : ''}`;
    this.patch((s) => ({
      ...s,
      inspections: [inspection, ...s.inspections],
      lots: s.lots.map((l) => (l.id === lotId ? { ...l, status, events: [...l.events, this.event('inspected', text)] } : l)),
      jobs: [...s.jobs, this.statusJob(lot, status)],
    }));
    return inspection;
  }

  /** Releases or rejects a lot that was on hold. */
  resolveHold(lotId: string, release: boolean, note: string): void {
    const lot = this.lot(lotId);
    if (!lot || lot.status !== 'on-hold') return;
    const status = release ? 'released' : 'rejected';
    const text = `${release ? 'Released' : 'Rejected'} from hold${note ? `: ${note}` : ''}`;
    this.patch((s) => ({
      ...s,
      lots: s.lots.map((l) => (l.id === lotId ? { ...l, status, events: [...l.events, this.event('status-changed', text)] } : l)),
      jobs: [...s.jobs, this.statusJob(lot, status)],
    }));
  }

  tagPrinted(lotIds: string[]): void {
    this.patch((s) => ({
      ...s,
      lots: s.lots.map((l) => (lotIds.includes(l.id) ? { ...l, events: [...l.events, this.event('tag-printed', 'Lot tag printed')] } : l)),
    }));
  }

  updateJob(id: string, change: Partial<SyncJob>): void {
    this.patch((s) => ({ ...s, jobs: s.jobs.map((j) => (j.id === id ? { ...j, ...change } : j)) }));
  }

  /** Adds a "synced" event to the lots a job was about. */
  markLotsSynced(job: SyncJob): void {
    const batches = this.batchesOf(job);
    this.patch((s) => ({
      ...s,
      lots: s.lots.map((l) =>
        batches.includes(l.BatchNumber) ? { ...l, events: [...l.events, this.event('synced', `Saved to SAP Business One: ${job.result}`)] } : l,
      ),
    }));
  }

  setOperator(name: string): void {
    this.patch((s) => ({ ...s, operator: name.trim() || s.operator }));
  }

  reset(): void {
    this.state$.next(seedState(this.now()));
  }

  private batchesOf(job: SyncJob): string[] {
    if (job.kind === 'BatchStatus') return [(job.payload as { Batch: string }).Batch];
    const body = job.payload as { DocumentLines: { BatchNumbers: { BatchNumber: string }[] }[] };
    return body.DocumentLines.flatMap((l) => l.BatchNumbers.map((b) => b.BatchNumber));
  }

  private statusJob(lot: Lot, status: Lot['status']): SyncJob {
    return {
      id: newId('job'),
      kind: 'BatchStatus',
      endpoint: 'PATCH /b1s/v2/BatchNumberDetails(AbsEntry)',
      payload: { ItemCode: lot.ItemCode, Batch: lot.BatchNumber, Status: b1BatchStatus(status) },
      status: 'queued',
      attempts: 0,
      createdAt: this.now().toISOString(),
      summary: `Batch ${lot.BatchNumber} to ${b1BatchStatus(status).replace('bdsStatus_', '')}`,
    };
  }

  private event(kind: LotEvent['kind'], text: string): LotEvent {
    return { at: this.now().toISOString(), kind, text, by: this.snapshot?.operator ?? 'Operator' };
  }

  private patch(fn: (s: AppState) => AppState): void {
    this.state$.next(fn(this.state$.value));
  }

  private load(): AppState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const state = JSON.parse(raw) as AppState;
        // A job that was being sent when the page closed never got its answer: send it again.
        return { ...state, jobs: state.jobs.map((j) => (j.status === 'sending' ? { ...j, status: 'queued' } : j)) };
      }
    } catch {
      /* fall through to the seed */
    }
    return seedState(new Date());
  }
}
