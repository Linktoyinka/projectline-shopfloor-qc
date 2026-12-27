import { Component, computed, input } from '@angular/core';
import { LotStatus } from '../core/models';
import { STATUS_LABEL } from '../core/rules';

@Component({
  selector: 'app-status-pill',
  template: `<span class="pill" [attr.data-status]="status()"><span class="dot" aria-hidden="true"></span>{{ label() }}</span>`,
  styles: `
    .pill {
      display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
      padding: 2px 10px; border-radius: 999px; font: var(--mat-sys-label-medium);
      background: var(--bg); color: var(--fg);
    }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
    [data-status='pending'] { --bg: #e8eef7; --fg: #2d4a73; }
    [data-status='released'] { --bg: #e3f4e8; --fg: #17652f; }
    [data-status='on-hold'] { --bg: #fdf0dc; --fg: #8a4b00; }
    [data-status='rejected'] { --bg: #fde6e4; --fg: #a1241b; }
  `,
})
export class StatusPill {
  readonly status = input.required<LotStatus>();
  protected readonly label = computed(() => STATUS_LABEL[this.status()]);
}
