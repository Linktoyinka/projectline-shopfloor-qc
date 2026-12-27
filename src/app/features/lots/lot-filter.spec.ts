import { filterLots } from './lot-filter';
import { seedState } from '../../core/seed';

describe('filterLots', () => {
  const lots = seedState(new Date(2026, 11, 27, 15, 0)).lots;

  it('shows every lot, newest first, with no filter', () => {
    const rows = filterLots(lots, '', 'all');
    expect(rows).toHaveLength(lots.length);
    expect(rows[0].receivedAt >= rows[rows.length - 1].receivedAt).toBe(true);
  });

  it('filters by status', () => {
    expect(filterLots(lots, '', 'on-hold').map((l) => l.ItemCode)).toEqual(['BR-6205-2RS']);
  });

  it('searches lot number, item name, vendor and PO', () => {
    expect(filterLots(lots, 'powder', 'all')).toHaveLength(1);
    expect(filterLots(lots, 'v-bearco', 'all')).toHaveLength(2);
    expect(filterLots(lots, '20402', 'all')).toHaveLength(2);
    expect(filterLots(lots, lots[0].BatchNumber.toLowerCase(), 'all')[0].id).toBe(lots[0].id);
  });

  it('combines text and status', () => {
    expect(filterLots(lots, 'bearing', 'rejected').map((l) => l.ItemCode)).toEqual(['BR-UCF-207']);
  });
});
