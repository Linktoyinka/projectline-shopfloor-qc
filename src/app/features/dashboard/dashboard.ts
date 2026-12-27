import { Component, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { AppStore } from '../../core/app.store';
import { firstPassYield, openQty } from '../../core/rules';
import { PURCHASE_ORDERS } from '../../core/sample-data';
import { StatusPill } from '../../shared/status-pill';
import { ItemNamePipe } from '../../shared/item-name.pipe';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, DatePipe, MatIconModule, MatButtonModule, StatusPill, ItemNamePipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly store = inject(AppStore);

  private readonly today = new Date().toDateString();

  protected readonly pending = this.store.pendingLots;
  protected readonly stats = computed(() => {
    const lots = this.store.lots();
    const fpy = firstPassYield(lots);
    return [
      { label: 'Lots received today', value: lots.filter((l) => new Date(l.receivedAt).toDateString() === this.today).length, icon: 'local_shipping', link: '/lots' },
      { label: 'Awaiting inspection', value: this.pending().length, icon: 'fact_check', link: '/inspect' },
      { label: 'On hold', value: lots.filter((l) => l.status === 'on-hold').length, icon: 'pan_tool', link: '/lots', query: { status: 'on-hold' } },
      { label: 'First pass yield', value: fpy === null ? 'n/a' : `${fpy}%`, icon: 'verified', link: '/lots' },
      { label: 'Waiting for SAP', value: this.store.unsyncedCount(), icon: 'sync', link: '/sync' },
    ];
  });

  protected readonly expected = computed(() => {
    const received = this.store.received();
    return PURCHASE_ORDERS.map((po) => ({
      po,
      open: po.DocumentLines.filter((l) => openQty(po, l.LineNum, received) > 0).length,
    }))
      .filter((x) => x.open > 0)
      .sort((a, b) => a.po.DocDueDate.localeCompare(b.po.DocDueDate));
  });

  protected readonly activity = computed(() =>
    this.store
      .lots()
      .flatMap((lot) => lot.events.map((e) => ({ ...e, lot })))
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 8),
  );
}
