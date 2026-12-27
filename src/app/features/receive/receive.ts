import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { debounceTime, distinctUntilChanged, map, startWith } from 'rxjs';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { AppStore } from '../../core/app.store';
import { PurchaseOrder, ReceiptLineInput } from '../../core/models';
import { expiryFor, makeLotNumber, nextSequence, openQty, validateReceipt } from '../../core/rules';
import { PURCHASE_ORDERS, itemByCode, poByEntry } from '../../core/sample-data';

type LineForm = FormGroup<{
  LineNum: FormControl<number>;
  quantity: FormControl<number>;
  batchNumber: FormControl<string>;
  expiryDate: FormControl<string>;
}>;

/** Filters purchase orders by number, vendor or item, ignoring case. */
export function searchOrders(orders: PurchaseOrder[], query: string): PurchaseOrder[] {
  const q = query.trim().toLowerCase();
  if (!q) return orders;
  return orders.filter((po) =>
    [String(po.DocNum), po.CardName, po.CardCode, ...po.DocumentLines.flatMap((l) => [l.ItemCode, itemByCode(l.ItemCode).ItemName])]
      .some((v) => v.toLowerCase().includes(q)),
  );
}

@Component({
  selector: 'app-receive',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, MatFormFieldModule, MatInputModule, MatButtonModule, MatIconModule, MatSnackBarModule],
  templateUrl: './receive.html',
  styleUrl: './receive.scss',
})
export class Receive {
  private readonly store = inject(AppStore);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Bound from the ?po= query parameter. */
  readonly po = input<string>();

  protected readonly search = new FormControl('', { nonNullable: true });
  private readonly query = toSignal(
    this.search.valueChanges.pipe(debounceTime(200), map((v) => v.trim()), distinctUntilChanged(), startWith('')),
    { requireSync: true },
  );
  protected readonly results = computed(() => searchOrders(PURCHASE_ORDERS, this.query()));

  protected readonly selected = signal<PurchaseOrder | null>(null);
  protected readonly lines = this.fb.array<LineForm>([]);
  protected readonly form = new FormGroup({ lines: this.lines });
  protected readonly submitted = signal(false);

  private readonly lineValues = toSignal(this.lines.valueChanges.pipe(startWith(this.lines.getRawValue())), { requireSync: true });

  protected readonly errors = computed(() => {
    const po = this.selected();
    this.lineValues();
    if (!po) return [];
    return validateReceipt(po, this.lineInputs(), this.store.received(), this.store.lots().map((l) => l.BatchNumber));
  });

  protected readonly totals = computed(() => {
    this.lineValues();
    const active = this.lineInputs().filter((l) => l.quantity > 0);
    return { lines: active.length, units: active.reduce((sum, l) => sum + l.quantity, 0) };
  });

  constructor() {
    // Open the order named in the link, e.g. from "Expected deliveries" on the dashboard.
    effect(() => {
      const entry = Number(this.po());
      const po = entry ? poByEntry(entry) : undefined;
      if (po && this.selected()?.DocEntry !== po.DocEntry) this.choose(po);
    });
  }

  protected item(code: string) {
    return itemByCode(code);
  }

  protected open(lineNum: number): number {
    const po = this.selected();
    return po ? openQty(po, lineNum, this.store.received()) : 0;
  }

  /** Enter in the search box picks the order if the text is an exact PO number, like a scanner would send. */
  protected scan(): void {
    const exact = PURCHASE_ORDERS.find((p) => String(p.DocNum) === this.search.value.trim());
    if (exact) this.choose(exact);
    else if (this.results().length === 1) this.choose(this.results()[0]);
  }

  protected choose(po: PurchaseOrder): void {
    this.selected.set(po);
    this.submitted.set(false);
    const now = this.store.now();
    const taken = this.store.lots().map((l) => l.BatchNumber);
    this.lines.clear();
    for (const line of po.DocumentLines) {
      const seq = nextSequence(taken, now, line.ItemCode);
      const batch = makeLotNumber(now, line.ItemCode, seq);
      taken.push(batch);
      this.lines.push(
        this.fb.group({
          LineNum: [line.LineNum],
          quantity: [0, [Validators.min(0)]],
          batchNumber: [batch, [Validators.required]],
          expiryDate: [expiryFor(itemByCode(line.ItemCode), now) ?? ''],
        }),
      );
    }
  }

  protected clear(): void {
    this.selected.set(null);
    this.lines.clear();
    this.router.navigate([], { queryParams: {} });
  }

  protected fillOpen(i: number): void {
    const group = this.lines.at(i);
    group.controls.quantity.setValue(this.open(group.controls.LineNum.value));
  }

  protected fillAll(): void {
    this.lines.controls.forEach((_, i) => this.fillOpen(i));
  }

  protected submit(): void {
    this.submitted.set(true);
    const po = this.selected();
    if (!po || this.errors().length) return;
    const lots = this.store.receive(po, this.lineInputs());
    this.snack.open(`${lots.length} lot${lots.length === 1 ? '' : 's'} received. Goods receipt queued for SAP Business One.`, 'OK', { duration: 5000 });
    this.router.navigate(['/tags'], { queryParams: { lots: lots.map((l) => l.id).join(',') } });
  }

  private lineInputs(): ReceiptLineInput[] {
    return this.lines.getRawValue().map((v) => ({
      LineNum: v.LineNum,
      quantity: Number(v.quantity) || 0,
      batchNumber: v.batchNumber,
      expiryDate: v.expiryDate || undefined,
    }));
  }
}
