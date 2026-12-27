import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { AppStore } from './app.store';
import { SapB1Client } from './sap-b1.client';
import { MAX_RETRIES, SyncQueue, backoff } from './sync-queue';
import { poByEntry } from './sample-data';

describe('backoff', () => {
  it('doubles from half a second and stops at eight', () => {
    expect([1, 2, 3, 4, 5, 6].map(backoff)).toEqual([500, 1000, 2000, 4000, 8000, 8000]);
  });
});

describe('SyncQueue', () => {
  let store: AppStore;
  let client: SapB1Client;
  let queue: SyncQueue;

  const unsynced = () => store.snapshot.jobs.filter((j) => j.status !== 'synced');

  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    TestBed.configureTestingModule({});
    store = TestBed.inject(AppStore);
    client = TestBed.inject(SapB1Client);
    client.latency = 100;
    queue = TestBed.inject(SyncQueue);
  });

  afterEach(() => vi.useRealTimers());

  const receive = (qty = 5) =>
    store.receive(poByEntry(425)!, [{ LineNum: 0, quantity: qty, batchNumber: `B-${Math.random().toString(36).slice(2, 7)}` }]);

  it('starts with every seeded job synced', () => {
    expect(unsynced()).toEqual([]);
  });

  it('sends a new receipt and records the document number SAP returns', async () => {
    const [lot] = receive();
    expect(unsynced()[0].status).toBe('sending');
    await vi.advanceTimersByTimeAsync(100);
    const job = store.snapshot.jobs.at(-1)!;
    expect(job.status).toBe('synced');
    expect(job.result).toMatch(/^Goods Receipt PO \d+$/);
    expect(store.lot(lot.id)!.events.at(-1)!.kind).toBe('synced');
    expect(queue.busy()).toBe(false);
  });

  it('sends jobs in order, receipt before status change', async () => {
    const [lot] = receive();
    store.inspect(lot.id, [], 'pass', '');
    const [first, second] = unsynced();
    expect(first.kind).toBe('GoodsReceiptPO');
    expect(second.kind).toBe('BatchStatus');
    expect(second.status).toBe('queued');
    await vi.advanceTimersByTimeAsync(100);
    expect(store.snapshot.jobs.find((j) => j.id === first.id)!.status).toBe('synced');
    expect(store.snapshot.jobs.find((j) => j.id === second.id)!.status).toBe('sending');
    await vi.advanceTimersByTimeAsync(100);
    expect(unsynced()).toEqual([]);
  });

  it('retries with backoff, then marks the job failed and holds the rest of the queue', async () => {
    client.online.set(false);
    receive();
    receive();
    const [first, second] = unsynced();
    // first try plus three retries, each 100 ms of latency, with 0.5 + 1 + 2 s of backoff between them
    await vi.advanceTimersByTimeAsync(400 + 3500);
    const failed = store.snapshot.jobs.find((j) => j.id === first.id)!;
    expect(failed.status).toBe('failed');
    expect(failed.attempts).toBe(MAX_RETRIES + 1);
    expect(failed.lastError).toMatch(/Could not reach/);
    expect(store.snapshot.jobs.find((j) => j.id === second.id)!.status).toBe('queued');
  });

  it('picks up again on its own when the connection comes back', async () => {
    client.online.set(false);
    receive();
    await vi.advanceTimersByTimeAsync(4000);
    expect(unsynced()[0].status).toBe('failed');
    client.online.set(true);
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(100);
    expect(unsynced()).toEqual([]);
  });

  it('can retry a single failed job by hand', async () => {
    client.online.set(false);
    receive();
    await vi.advanceTimersByTimeAsync(4000);
    const job = unsynced()[0];
    client.online.set(true);
    queue.retry(job.id);
    await vi.advanceTimersByTimeAsync(100);
    expect(store.snapshot.jobs.find((j) => j.id === job.id)!.status).toBe('synced');
  });
});
