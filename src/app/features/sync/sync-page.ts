import { Component, computed, inject } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { AppStore } from '../../core/app.store';
import { SyncStatus } from '../../core/models';
import { SapB1Client } from '../../core/sap-b1.client';
import { SyncQueue } from '../../core/sync-queue';

const STATUS: Record<SyncStatus, { icon: string; label: string }> = {
  queued: { icon: 'schedule', label: 'Waiting' },
  sending: { icon: 'sync', label: 'Sending' },
  synced: { icon: 'cloud_done', label: 'Saved' },
  failed: { icon: 'error', label: 'Stopped' },
};

@Component({
  selector: 'app-sync-page',
  imports: [DatePipe, JsonPipe, MatButtonModule, MatIconModule, MatSlideToggleModule],
  templateUrl: './sync-page.html',
  styleUrl: './sync-page.scss',
})
export class SyncPage {
  protected readonly store = inject(AppStore);
  protected readonly client = inject(SapB1Client);
  protected readonly queue = inject(SyncQueue);
  protected readonly status = STATUS;

  protected readonly jobs = computed(() => [...this.store.jobs()].reverse());
  protected readonly failed = computed(() => this.store.jobs().filter((j) => j.status === 'failed').length);
  protected readonly counts = computed(() => {
    const jobs = this.store.jobs();
    return {
      waiting: jobs.filter((j) => j.status === 'queued' || j.status === 'sending').length,
      failed: this.failed(),
      synced: jobs.filter((j) => j.status === 'synced').length,
    };
  });

  protected resetDemo(): void {
    if (confirm('Clear everything you entered and go back to the demo data?')) this.store.reset();
  }
}
