import { TestBed } from '@angular/core/testing';
import { AppStore } from './app.store';
import { openQty } from './rules';
import { poByEntry } from './sample-data';

describe('AppStore', () => {
  let store: AppStore;
  const po = poByEntry(427)!;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(AppStore);
    store.now = () => new Date(2026, 11, 27, 10, 0);
  });

  it('seeds a few days of lots on first visit', () => {
    expect(store.lots().length).toBe(7);
    expect(store.pendingLots().length).toBe(2);
  });

  it('creates one lot per received line, waiting for inspection', () => {
    const lots = store.receive(po, [
      { LineNum: 0, quantity: 12, batchNumber: 'L-A' },
      { LineNum: 1, quantity: 0, batchNumber: 'L-B' },
    ]);
    expect(lots).toHaveLength(1);
    expect(lots[0]).toMatchObject({ BatchNumber: 'L-A', ItemCode: 'CT-PWD-RED', status: 'pending', WarehouseCode: 'PAINT', poDocNum: 20427 });
    expect(lots[0].expiryDate).toBe('2027-12-27');
    expect(store.lots()[0].id).toBe(lots[0].id);
  });

  it('reduces the open quantity on the purchase order', () => {
    store.receive(po, [{ LineNum: 0, quantity: 12, batchNumber: 'L-A' }]);
    store.receive(po, [{ LineNum: 0, quantity: 8, batchNumber: 'L-B' }]);
    expect(openQty(po, 0, store.received())).toBe(20);
  });

  it('queues a Goods Receipt PO with the batch numbers', () => {
    store.receive(po, [{ LineNum: 0, quantity: 12, batchNumber: 'L-A' }]);
    const job = store.snapshot.jobs.at(-1)!;
    expect(job.kind).toBe('GoodsReceiptPO');
    expect(job.endpoint).toBe('POST /b1s/v2/PurchaseDeliveryNotes');
    expect(job.summary).toBe('Goods receipt for PO 20427, 1 lot');
  });

  it('moves a lot to its new status after inspection and queues the SAP update', () => {
    const [lot] = store.receive(po, [{ LineNum: 0, quantity: 12, batchNumber: 'L-A' }]);
    store.inspect(lot.id, [{ checkId: 'coa', value: false }], 'fail', 'No certificate');
    const after = store.lot(lot.id)!;
    expect(after.status).toBe('rejected');
    expect(after.events.at(-1)!.text).toBe('Failed inspection: No certificate');
    expect(store.inspections()[0].result).toBe('fail');
    expect(store.snapshot.jobs.at(-1)!.payload).toEqual({ ItemCode: 'CT-PWD-RED', Batch: 'L-A', Status: 'bdsStatus_NotAccessible' });
  });

  it('releases a lot from hold', () => {
    const held = store.lots().find((l) => l.status === 'on-hold')!;
    store.resolveHold(held.id, true, 'Vendor sent new seals');
    expect(store.lot(held.id)!.status).toBe('released');
    expect(store.snapshot.jobs.at(-1)!.summary).toBe(`Batch ${held.BatchNumber} to Released`);
  });

  it('ignores a hold decision for a lot that is not on hold', () => {
    const released = store.lots().find((l) => l.status === 'released')!;
    const jobs = store.snapshot.jobs.length;
    store.resolveHold(released.id, false, '');
    expect(store.lot(released.id)!.status).toBe('released');
    expect(store.snapshot.jobs.length).toBe(jobs);
  });

  it('keeps its state across visits', () => {
    store.receive(po, [{ LineNum: 0, quantity: 3, batchNumber: 'L-KEEP' }]);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    expect(TestBed.inject(AppStore).lots().some((l) => l.BatchNumber === 'L-KEEP')).toBe(true);
  });

  it('puts a job that was mid-send when the page closed back in the queue', () => {
    store.receive(po, [{ LineNum: 0, quantity: 3, batchNumber: 'L-MID' }]);
    const id = store.snapshot.jobs.at(-1)!.id;
    store.updateJob(id, { status: 'sending' });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const job = TestBed.inject(AppStore).snapshot.jobs.find((j) => j.id === id)!;
    expect(job.status).toBe('queued');
  });

  it('can reset to the demo data', () => {
    store.receive(po, [{ LineNum: 0, quantity: 3, batchNumber: 'L-GONE' }]);
    store.reset();
    expect(store.lots().some((l) => l.BatchNumber === 'L-GONE')).toBe(false);
  });
});
