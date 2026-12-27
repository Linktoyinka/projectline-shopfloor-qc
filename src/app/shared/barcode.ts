import { Component, computed, input } from '@angular/core';
import { code39 } from './code39';

@Component({
  selector: 'app-barcode',
  template: `
    <svg [attr.viewBox]="'0 0 ' + (data().width + 20) + ' 40'" preserveAspectRatio="none" role="img" [attr.aria-label]="'Barcode ' + value()">
      <rect [attr.width]="data().width + 20" height="40" fill="#fff" />
      @for (b of data().bars; track $index) {
        <rect [attr.x]="b.x + 10" y="0" [attr.width]="b.width" height="40" fill="#000" />
      }
    </svg>
  `,
  styles: `:host { display: block; } svg { width: 100%; height: 56px; display: block; }`,
})
export class Barcode {
  readonly value = input.required<string>();
  protected readonly data = computed(() => {
    try {
      return code39(this.value());
    } catch {
      return { bars: [], width: 0 };
    }
  });
}
