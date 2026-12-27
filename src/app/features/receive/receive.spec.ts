import { searchOrders } from './receive';
import { PURCHASE_ORDERS } from '../../core/sample-data';

describe('searchOrders', () => {
  const nums = (q: string) => searchOrders(PURCHASE_ORDERS, q).map((p) => p.DocNum);

  it('returns every order for an empty search', () => {
    expect(nums('  ')).toHaveLength(PURCHASE_ORDERS.length);
  });

  it('finds an order by its number', () => {
    expect(nums('20421')).toEqual([20421]);
  });

  it('finds orders by vendor, ignoring case', () => {
    expect(nums('western bearing')).toEqual([20425]);
  });

  it('finds orders by item code or item description', () => {
    expect(nums('HY-CYL')).toEqual([20421]);
    expect(nums('powder coat')).toEqual([20427]);
  });
});
