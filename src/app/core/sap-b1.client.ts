import { Injectable, signal } from '@angular/core';
import { Observable, defer, of, throwError, timer } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { SyncJob } from './models';

export class B1Error extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message);
  }
}

/**
 * Stand-in for SAP Business One's Service Layer. A real build would call it over HTTPS through
 * an API that holds the session; here it answers after a short delay so the queue behaves the same way.
 * Switch `online` off to watch the queue hold jobs and retry.
 */
@Injectable({ providedIn: 'root' })
export class SapB1Client {
  readonly online = signal(true);
  /** Delay in ms before the simulated server answers. */
  latency = 600;
  private nextDocNum = 30100;
  private nextAbsEntry = 9100;
  private readonly absEntries = new Map<string, number>();

  send(job: SyncJob): Observable<string> {
    return defer(() =>
      timer(this.latency).pipe(
        mergeMap(() => {
          if (!this.online()) {
            return throwError(() => new B1Error('Could not reach the SAP Business One Service Layer (network)', true));
          }
          return of(this.answer(job));
        }),
      ),
    );
  }

  private answer(job: SyncJob): string {
    if (job.kind === 'GoodsReceiptPO') {
      const body = job.payload as { DocumentLines: { ItemCode: string; BatchNumbers: { BatchNumber: string }[] }[] };
      for (const line of body.DocumentLines) {
        for (const b of line.BatchNumbers) this.absEntries.set(`${line.ItemCode}|${b.BatchNumber}`, this.nextAbsEntry++);
      }
      return `Goods Receipt PO ${this.nextDocNum++}`;
    }
    const body = job.payload as { ItemCode: string; Batch: string };
    const abs = this.absEntries.get(`${body.ItemCode}|${body.Batch}`) ?? this.nextAbsEntry++;
    return `Batch ${body.Batch} updated (AbsEntry ${abs})`;
  }
}
