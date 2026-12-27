import { Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { startWith, switchMap } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AppStore } from '../../core/app.store';
import { CheckAnswer, CheckDefinition, InspectionResult } from '../../core/models';
import { judge, withinTolerance } from '../../core/rules';
import { checksFor, itemByCode } from '../../core/sample-data';
import { StatusPill } from '../../shared/status-pill';

type Value = number | boolean | null;

@Component({
  selector: 'app-inspect-lot',
  imports: [
    ReactiveFormsModule, RouterLink, DatePipe, MatButtonModule, MatButtonToggleModule, MatFormFieldModule,
    MatIconModule, MatInputModule, MatSnackBarModule, StatusPill,
  ],
  templateUrl: './inspect-lot.html',
  styleUrl: './inspect-lot.scss',
})
export class InspectLot {
  private readonly store = inject(AppStore);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);

  /** Lot id from the route. */
  readonly id = input.required<string>();

  protected readonly lot = computed(() => this.store.lots().find((l) => l.id === this.id()));
  private readonly itemCode = computed(() => this.lot()?.ItemCode);
  protected readonly item = computed(() => (this.itemCode() ? itemByCode(this.itemCode()!) : undefined));
  protected readonly checks = computed(() => (this.itemCode() ? checksFor(this.itemCode()!) : []));

  /** A fresh form for each lot; rebuilt only when the lot changes, not when the store updates. */
  protected readonly form = computed(() => {
    this.id();
    const controls: Record<string, FormControl<Value>> = {};
    for (const c of this.checks()) controls[c.id] = new FormControl<Value>(null);
    return new FormGroup({ checks: new FormGroup(controls), note: new FormControl('', { nonNullable: true }) });
  });

  /** The form's value as a signal, following whichever form is current. */
  private readonly value = toSignal(
    toObservable(this.form).pipe(switchMap((f) => f.valueChanges.pipe(startWith(f.getRawValue())))),
  );

  protected readonly answers = computed<CheckAnswer[]>(() => {
    const checks = (this.value()?.checks ?? {}) as Record<string, Value>;
    return this.checks().map((c) => ({ checkId: c.id, value: checks[c.id] ?? null }));
  });
  protected readonly verdict = computed(() => judge(this.checks(), this.answers()));
  protected readonly note = computed(() => (this.value()?.note ?? '').trim());

  protected measureState(check: CheckDefinition): 'ok' | 'out' | null {
    const v = this.answers().find((a) => a.checkId === check.id)?.value;
    if (typeof v !== 'number' || Number.isNaN(v)) return null;
    return withinTolerance(check, v) ? 'ok' : 'out';
  }

  protected save(result: InspectionResult): void {
    const lot = this.lot();
    if (!lot) return;
    const v = this.verdict();
    if (result === 'pass' && (!v.complete || v.failed.length)) return;
    if (result === 'hold' && !this.note()) {
      this.snack.open('Add a note saying why the lot is on hold.', 'OK', { duration: 4000 });
      return;
    }
    const note = this.note() || (result === 'fail' ? v.failed.join(', ') : '');
    this.store.inspect(lot.id, this.answers(), result, note);
    const word = { pass: 'released', fail: 'rejected', hold: 'put on hold' }[result];
    this.snack.open(`${lot.BatchNumber} ${word}. SAP batch status queued.`, 'OK', { duration: 4000 });
    const next = [...this.store.pendingLots()].sort((a, b) => a.receivedAt.localeCompare(b.receivedAt))[0];
    this.router.navigate(next ? ['/inspect', next.id] : ['/inspect']);
  }
}
