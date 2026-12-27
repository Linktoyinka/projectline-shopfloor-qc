import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AppStore } from '../../core/app.store';
import { ItemNamePipe } from '../../shared/item-name.pipe';

@Component({
  selector: 'app-inspect-queue',
  imports: [DatePipe, FormsModule, RouterLink, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatSnackBarModule, ItemNamePipe],
  templateUrl: './inspect-queue.html',
  styleUrl: './inspect-queue.scss',
})
export class InspectQueue {
  private readonly store = inject(AppStore);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);

  /** Oldest first: whatever arrived first gets inspected first. */
  protected readonly pending = computed(() => [...this.store.pendingLots()].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt)));
  protected readonly onHold = computed(() => this.store.lots().filter((l) => l.status === 'on-hold'));
  protected readonly scanValue = signal('');
  protected readonly notes: Record<string, string> = {};

  protected scan(): void {
    const value = this.scanValue().trim().toUpperCase();
    const lot = this.store.lots().find((l) => l.BatchNumber === value);
    if (!lot) {
      this.snack.open(`No lot ${value} found.`, 'OK', { duration: 4000 });
    } else if (lot.status === 'pending') {
      this.router.navigate(['/inspect', lot.id]);
    } else {
      this.router.navigate(['/lots', lot.id]);
    }
  }

  protected resolve(id: string, release: boolean): void {
    const lot = this.store.lot(id);
    this.store.resolveHold(id, release, this.notes[id] ?? '');
    this.snack.open(`${lot?.BatchNumber} ${release ? 'released' : 'rejected'}. SAP batch status queued.`, 'OK', { duration: 4000 });
  }
}
