import { Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AppStore } from '../../core/app.store';
import { itemByCode } from '../../core/sample-data';
import { Barcode } from '../../shared/barcode';

@Component({
  selector: 'app-lot-tags',
  imports: [DatePipe, RouterLink, MatButtonModule, MatIconModule, Barcode],
  templateUrl: './lot-tags.html',
  styleUrl: './lot-tags.scss',
})
export class LotTags {
  private readonly store = inject(AppStore);

  /** Comma-separated lot ids from the ?lots= query parameter. */
  readonly lotsParam = input<string>('', { alias: 'lots' });

  protected readonly lots = computed(() => {
    const ids = (this.lotsParam() ?? '').split(',').filter(Boolean);
    return this.store.lots().filter((l) => ids.includes(l.id));
  });

  protected item(code: string) {
    return itemByCode(code);
  }

  protected print(): void {
    this.store.tagPrinted(this.lots().map((l) => l.id));
    window.print();
  }
}
