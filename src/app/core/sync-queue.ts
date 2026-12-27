import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { EMPTY, Observable, Subject, defer, merge, of, timer } from 'rxjs';
import { catchError, exhaustMap, expand, filter, finalize, map, retry, skip } from 'rxjs/operators';
import { AppStore } from './app.store';
import { SapB1Client } from './sap-b1.client';

export const MAX_RETRIES = 3;

/** Wait before retry n (1-based): 0.5 s, 1 s, 2 s ... capped at 8 s. */
export function backoff(n: number): number {
  return Math.min(500 * 2 ** (n - 1), 8000);
}

/**
 * Sends queued jobs to SAP Business One one at a time, oldest first, so a lot's status change
 * never reaches SAP before the receipt that created the lot. A job that keeps failing stops the
 * queue until it is retried; going back online retries it automatically.
 */
@Injectable({ providedIn: 'root' })
export class SyncQueue {
  private readonly store = inject(AppStore);
  private readonly client = inject(SapB1Client);
  private readonly kick$ = new Subject<void>();
  readonly busy = signal(false);

  constructor() {
    const newWork$ = this.store.jobs$.pipe(filter((jobs) => jobs.some((j) => j.status === 'queued')));
    const backOnline$ = toObservable(this.client.online).pipe(
      skip(1),
      filter(Boolean),
      map(() => this.requeueFailed()),
    );
    merge(this.kick$, newWork$, backOnline$)
      .pipe(
        exhaustMap(() => this.drain()),
        takeUntilDestroyed(inject(DestroyRef)),
      )
      .subscribe();
  }

  /** Puts a failed job back in the queue and starts sending. */
  retry(jobId: string): void {
    this.store.updateJob(jobId, { status: 'queued', lastError: undefined });
    this.kick$.next();
  }

  retryAll(): void {
    this.requeueFailed();
    this.kick$.next();
  }

  private requeueFailed(): void {
    for (const job of this.store.snapshot.jobs.filter((j) => j.status === 'failed')) {
      this.store.updateJob(job.id, { status: 'queued' });
    }
  }

  private drain(): Observable<boolean> {
    return defer(() => {
      this.busy.set(true);
      return this.sendNext().pipe(
        expand((ok) => (ok ? this.sendNext() : EMPTY)),
        finalize(() => this.busy.set(false)),
      );
    });
  }

  /** Sends the oldest queued job. Emits true when it synced, false when it failed, nothing when idle. */
  private sendNext(): Observable<boolean> {
    const jobs = this.store.snapshot.jobs;
    if (jobs.some((j) => j.status === 'failed')) return EMPTY;
    const job = jobs.find((j) => j.status === 'queued');
    if (!job) return EMPTY;

    let attempts = job.attempts + 1;
    this.store.updateJob(job.id, { status: 'sending', attempts });

    return this.client.send(job).pipe(
      retry({
        count: MAX_RETRIES,
        delay: (error: Error, n: number) => {
          attempts++;
          this.store.updateJob(job.id, { attempts, lastError: error.message });
          return timer(backoff(n));
        },
      }),
      map((result) => {
        this.store.updateJob(job.id, { status: 'synced', result, lastError: undefined });
        this.store.markLotsSynced({ ...job, result });
        return true;
      }),
      catchError((error: Error) => {
        this.store.updateJob(job.id, { status: 'failed', lastError: error.message });
        return of(false);
      }),
    );
  }
}
