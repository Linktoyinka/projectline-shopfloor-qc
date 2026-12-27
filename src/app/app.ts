import { Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { AppStore } from './core/app.store';
import { SapB1Client } from './core/sap-b1.client';
import { SyncQueue } from './core/sync-queue';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  exact?: boolean;
  badge?: () => number;
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, MatToolbarModule, MatIconModule, MatButtonModule, MatSlideToggleModule, MatTooltipModule],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly store = inject(AppStore);
  protected readonly client = inject(SapB1Client);
  protected readonly queue = inject(SyncQueue);

  protected readonly nav: NavItem[] = [
    { path: '/', label: 'Today', icon: 'space_dashboard', exact: true },
    { path: '/receive', label: 'Receive', icon: 'local_shipping' },
    { path: '/inspect', label: 'Inspect', icon: 'fact_check', badge: () => this.store.pendingLots().length },
    { path: '/lots', label: 'Lots', icon: 'inventory_2' },
    { path: '/sync', label: 'SAP sync', icon: 'sync', badge: () => this.store.unsyncedCount() },
  ];

  protected readonly syncState = computed(() => {
    const failed = this.store.jobs().some((j) => j.status === 'failed');
    const waiting = this.store.unsyncedCount();
    if (!this.client.online()) return { icon: 'cloud_off', text: waiting ? `Offline, ${waiting} waiting` : 'Offline', tone: 'warn' };
    if (failed) return { icon: 'error', text: 'Sync stopped', tone: 'error' };
    if (this.queue.busy() || waiting) return { icon: 'sync', text: `Saving ${waiting} to SAP`, tone: 'busy' };
    return { icon: 'cloud_done', text: 'All saved to SAP', tone: 'ok' };
  });
}
