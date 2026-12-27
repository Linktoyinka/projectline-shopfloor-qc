import {
  b1BatchStatus, expiryFor, firstPassYield, judge, makeLotNumber, nextSequence, openQty, toGoodsReceiptPO,
  validateReceipt, withinTolerance,
} from './rules';
import { CHECKS, PURCHASE_ORDERS, checksFor, itemByCode, poByEntry } from './sample-data';
import { Lot } from './models';

const date = new Date(2026, 11, 27, 9, 30);
const po = poByEntry(418)!;

describe('lot numbers', () => {
  it('uses the receipt date, a short item code and a two-digit sequence', () => {
    expect(makeLotNumber(date, 'RM-TUBE-2120', 3)).toBe('L261227-TUBE-03');
  });

  it('skips sequences already used that day', () => {
    const used = [makeLotNumber(date, 'RM-TUBE-2120', 1), makeLotNumber(date, 'RM-TUBE-2120', 2)];
    expect(nextSequence(used, date, 'RM-TUBE-2120')).toBe(3);
    expect(nextSequence(used, date, 'BR-6205-2RS')).toBe(1);
  });
});

describe('expiry dates', () => {
  it('adds the shelf life for items that expire', () => {
    expect(expiryFor(itemByCode('CT-PRIMER-ZN'), date)).toBe('2027-06-25');
  });

  it('leaves items without a shelf life alone', () => {
    expect(expiryFor(itemByCode('RM-TUBE-2120'), date)).toBeUndefined();
  });
});

describe('open quantity', () => {
  it('subtracts what was already received in the app', () => {
    expect(openQty(po, 0, {})).toBe(60);
    expect(openQty(po, 0, { '418:0': 25 })).toBe(35);
  });

  it('never goes below zero', () => {
    expect(openQty(po, 0, { '418:0': 99 })).toBe(0);
  });
});

describe('receipt validation', () => {
  const ok = { LineNum: 0, quantity: 20, batchNumber: 'L261227-TUBE-01' };

  it('accepts a valid receipt', () => {
    expect(validateReceipt(po, [ok], {}, [])).toEqual([]);
  });

  it('needs at least one quantity', () => {
    expect(validateReceipt(po, [{ ...ok, quantity: 0 }], {}, [])).toContain('Enter a quantity on at least one line.');
  });

  it('blocks receiving more than is open', () => {
    const errors = validateReceipt(po, [{ ...ok, quantity: 61 }], {}, []);
    expect(errors[0]).toMatch(/more than the 60 still open/);
  });

  it('counts earlier receipts against the open quantity', () => {
    expect(validateReceipt(po, [{ ...ok, quantity: 40 }], { '418:0': 30 }, [])[0]).toMatch(/30 still open/);
  });

  it('requires a lot number', () => {
    expect(validateReceipt(po, [{ ...ok, batchNumber: '  ' }], {}, [])).toContain('Line 1: a lot number is required.');
  });

  it('rejects a lot number used before or twice in one receipt', () => {
    expect(validateReceipt(po, [ok], {}, ['L261227-TUBE-01'])).toContain('Lot L261227-TUBE-01 is already in use.');
    const twice = [ok, { LineNum: 1, quantity: 2, batchNumber: 'L261227-TUBE-01' }];
    expect(validateReceipt(po, twice, {}, [])).toContain('Lot L261227-TUBE-01 is already in use.');
  });
});

describe('Goods Receipt PO payload', () => {
  const body = toGoodsReceiptPO(po, [
    { LineNum: 0, quantity: 20, batchNumber: ' L1 ' },
    { LineNum: 1, quantity: 0, batchNumber: 'L2' },
  ], date, 'Dana K.');

  it('copies from the purchase order with BaseType 22', () => {
    expect(body.CardCode).toBe('V-NSTEEL');
    expect(body.DocDate).toBe('2026-12-27');
    expect(body.DocumentLines).toHaveLength(1);
    expect(body.DocumentLines[0]).toMatchObject({ BaseType: 22, BaseEntry: 418, BaseLine: 0, ItemCode: 'RM-TUBE-2120', WarehouseCode: 'YARD' });
  });

  it('carries the trimmed batch number and quantity', () => {
    expect(body.DocumentLines[0].BatchNumbers).toEqual([{ BatchNumber: 'L1', Quantity: 20 }]);
  });

  it('adds an expiry date only when there is one', () => {
    const coat = toGoodsReceiptPO(poByEntry(427)!, [{ LineNum: 0, quantity: 5, batchNumber: 'C1', expiryDate: '2027-12-27' }], date, 'x');
    expect(coat.DocumentLines[0].BatchNumbers[0]).toEqual({ BatchNumber: 'C1', Quantity: 5, ExpiryDate: '2027-12-27' });
  });
});

describe('inspection rules', () => {
  const checks = CHECKS['raw-steel'];
  const wall = checks[0];

  it('treats the tolerance edge as inside', () => {
    expect(withinTolerance(wall, 0.128)).toBe(true);
    expect(withinTolerance(wall, 0.112)).toBe(true);
    expect(withinTolerance(wall, 0.1281)).toBe(false);
  });

  it('is incomplete until every check has an answer', () => {
    const v = judge(checks, [{ checkId: 'wall', value: 0.12 }, { checkId: 'mtr', value: true }]);
    expect(v).toEqual({ complete: false, failed: [], suggested: null });
  });

  it('suggests a pass when every check is good', () => {
    const v = judge(checks, [{ checkId: 'wall', value: 0.121 }, { checkId: 'mtr', value: true }, { checkId: 'rust', value: true }]);
    expect(v.suggested).toBe('pass');
  });

  it('lists every failed check and suggests a fail', () => {
    const v = judge(checks, [{ checkId: 'wall', value: 0.14 }, { checkId: 'mtr', value: false }, { checkId: 'rust', value: true }]);
    expect(v.failed).toEqual(['Wall or plate thickness', 'Mill test report matches heat number']);
    expect(v.suggested).toBe('fail');
  });

  it('maps lot statuses to SAP Business One batch statuses', () => {
    expect(b1BatchStatus('released')).toBe('bdsStatus_Released');
    expect(b1BatchStatus('on-hold')).toBe('bdsStatus_Locked');
    expect(b1BatchStatus('pending')).toBe('bdsStatus_Locked');
    expect(b1BatchStatus('rejected')).toBe('bdsStatus_NotAccessible');
  });
});

describe('first pass yield', () => {
  const lot = (status: Lot['status'], first?: string): Lot => ({
    id: Math.random().toString(), BatchNumber: 'x', ItemCode: 'RM-TUBE-2120', quantity: 1, WarehouseCode: 'YARD', status,
    receivedAt: '', poDocNum: 1, poDocEntry: 1, poLineNum: 0, CardCode: 'v',
    events: first ? [{ at: '', kind: 'inspected', text: first, by: '' }] : [],
  });

  it('is null before any inspection', () => {
    expect(firstPassYield([lot('pending')])).toBeNull();
  });

  it('counts lots that passed on their first inspection', () => {
    const lots = [lot('released', 'Passed inspection'), lot('released', 'Put on hold: seals'), lot('rejected', 'Failed inspection'), lot('pending')];
    expect(firstPassYield(lots)).toBe(33);
  });
});

describe('sample data', () => {
  it('only references items that exist', () => {
    for (const p of PURCHASE_ORDERS) for (const l of p.DocumentLines) expect(() => itemByCode(l.ItemCode)).not.toThrow();
  });
});

describe('checklists', () => {
  it('uses the category checks for most items', () => {
    expect(checksFor('RM-TUBE-2120')[0]).toMatchObject({ id: 'wall', nominal: 0.12 });
  });

  it('applies item-specific nominal values', () => {
    expect(checksFor('RM-PLATE-375')[0]).toMatchObject({ id: 'wall', nominal: 0.375, tolerance: 0.015 });
    expect(checksFor('HY-CYL-3008')[0].label).toBe('Stroke length');
  });
});
