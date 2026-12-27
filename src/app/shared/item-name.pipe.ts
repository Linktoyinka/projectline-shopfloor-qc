import { Pipe, PipeTransform } from '@angular/core';
import { ITEMS } from '../core/sample-data';

/** Turns an ItemCode into its description, e.g. BR-6205-2RS into "Ball bearing 6205-2RS". */
@Pipe({ name: 'itemName' })
export class ItemNamePipe implements PipeTransform {
  transform(code: string): string {
    return ITEMS.find((i) => i.ItemCode === code)?.ItemName ?? code;
  }
}
