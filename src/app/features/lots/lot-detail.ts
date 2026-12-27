import { Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AppStore } from '../../core/app.store';
import { LotEventKind } from '../../core/models';
import { checksFor, itemByCode, poByEntry } from '../../core/sample-data';
import { StatusPill } from '../../shared/status-pill';

const EVENT_ICON: Record<LotEventKind, string> = {
  received: 'local_shipping',
  inspected: 'fact_check',
  'status-changed': 'swap_horiz',
  'tag-printed': 'print',
  synced: 'cloud_done',
};

@Component({
  selector: 'app-lot-detail',
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule, StatusPill],
  templateUrl: './lot-detail.html',
  styleUrl: './lot-detail.scss',
})
export class LotDetail {
  private readonly store = inject(AppStore);
  readonly id = input.required<string>();

  protected readonly icon = EVENT_ICON;
  protected readonly lot = computed(() => this.store.lots().find((l) => l.id === this.id()));
  protected readonly item = computed(() => (this.lot() ? itemByCode(this.lot()!.ItemCode) : undefined));
  protected readonly vendor = computed(() => poByEntry(this.lot()?.poDocEntry ?? -1)?.CardName);
  protected readonly events = computed(() => [...(this.lot()?.events ?? [])].sort((a, b) => b.at.localeCompare(a.at)));

  protected readonly inspection = computed(() => {
    const lot = this.lot();
    const insp = this.store.inspections().find((i) => i.lotId === this.id());
    if (!lot || !insp) return null;
    const checks = checksFor(lot.ItemCode);
    return {
      ...insp,
      rows: checks.map((c) => {
        const v = insp.answers.find((a) => a.checkId === c.id)?.value;
        const shown = v === null || v === undefined ? 'Not answered' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : `${v} ${c.unit}`;
        return { label: c.label, value: shown };
      }),
    };
  });

  protected readonly jobs = computed(() => {
    const batch = this.lot()?.BatchNumber;
    return this.store.jobs().filter((j) => JSON.stringify(j.payload).includes(`"${batch}"`));
  });
}
