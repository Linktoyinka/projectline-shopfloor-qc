import { Lot, LotStatus } from '../../core/models';
import { itemByCode } from '../../core/sample-data';

export type StatusFilter = LotStatus | 'all';

/** Filters lots by status and by free text across lot, item, vendor and PO; newest first. */
export function filterLots(lots: Lot[], text: string, status: StatusFilter): Lot[] {
  const q = text.trim().toLowerCase();
  return lots
    .filter((l) => status === 'all' || l.status === status)
    .filter((l) =>
      !q ||
      [l.BatchNumber, l.ItemCode, itemByCode(l.ItemCode).ItemName, l.CardCode, String(l.poDocNum)].some((v) => v.toLowerCase().includes(q)),
    )
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}
