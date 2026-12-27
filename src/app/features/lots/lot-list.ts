import { Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { combineLatest, debounceTime, distinctUntilChanged, map, startWith } from 'rxjs';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { AppStore } from '../../core/app.store';
import { StatusPill } from '../../shared/status-pill';
import { ItemNamePipe } from '../../shared/item-name.pipe';
import { StatusFilter, filterLots } from './lot-filter';

@Component({
  selector: 'app-lot-list',
  imports: [DatePipe, ReactiveFormsModule, RouterLink, MatButtonToggleModule, MatFormFieldModule, MatIconModule, MatInputModule, StatusPill, ItemNamePipe],
  templateUrl: './lot-list.html',
  styleUrl: './lot-list.scss',
})
export class LotList {
  private readonly store = inject(AppStore);
  private readonly router = inject(Router);

  /** Bound from ?status= so a filtered view can be linked to. */
  readonly status = input<StatusFilter | undefined>();

  protected readonly search = new FormControl('', { nonNullable: true });
  protected readonly filters: { value: StatusFilter; label: string }[] = [
    { value: 'all', label: 'All' },
    { value: 'pending', label: 'Awaiting' },
    { value: 'released', label: 'Released' },
    { value: 'on-hold', label: 'On hold' },
    { value: 'rejected', label: 'Rejected' },
  ];

  /** Lots, search text and status filter combined into one stream of rows. */
  protected readonly rows = toSignal(
    combineLatest([
      this.store.lots$,
      this.search.valueChanges.pipe(startWith(''), debounceTime(150), distinctUntilChanged()),
      toObservable(this.status).pipe(map((s) => s ?? 'all')),
    ]).pipe(map(([lots, text, status]) => filterLots(lots, text, status))),
    { initialValue: [] },
  );

  protected setStatus(value: StatusFilter): void {
    this.router.navigate([], { queryParams: { status: value === 'all' ? null : value }, replaceUrl: true });
  }
}
