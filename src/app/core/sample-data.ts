import { CheckDefinition, Item, ItemCategory, PurchaseOrder } from './models';

/** Sample data for a fictional Saskatchewan equipment manufacturer. Not real customer data. */

export const ITEMS: Item[] = [
  { ItemCode: 'RM-TUBE-2120', ItemName: 'Steel tube 2 in x 0.120 wall, 24 ft', category: 'raw-steel', uom: 'ea', batchManaged: true },
  { ItemCode: 'RM-PLATE-375', ItemName: 'Steel plate 3/8 in, 4 x 8 ft', category: 'raw-steel', uom: 'sheet', batchManaged: true },
  { ItemCode: 'HY-HOSE-08-36', ItemName: 'Hydraulic hose assembly -08, 36 in', category: 'hydraulics', uom: 'ea', batchManaged: true },
  { ItemCode: 'HY-CYL-3008', ItemName: 'Hydraulic cylinder 3 x 8 in', category: 'hydraulics', uom: 'ea', batchManaged: true },
  { ItemCode: 'BR-6205-2RS', ItemName: 'Ball bearing 6205-2RS', category: 'bearings', uom: 'ea', batchManaged: true },
  { ItemCode: 'BR-UCF-207', ItemName: 'Flange bearing UCF207', category: 'bearings', uom: 'ea', batchManaged: true },
  { ItemCode: 'CT-PWD-RED', ItemName: 'Powder coat, safety red, 25 kg', category: 'coatings', uom: 'box', batchManaged: true, shelfLifeDays: 365 },
  { ItemCode: 'CT-PRIMER-ZN', ItemName: 'Zinc primer, 20 L', category: 'coatings', uom: 'pail', batchManaged: true, shelfLifeDays: 180 },
];

export const CHECKS: Record<ItemCategory, CheckDefinition[]> = {
  'raw-steel': [
    { id: 'wall', label: 'Wall or plate thickness', kind: 'measure', nominal: 0.12, tolerance: 0.008, unit: 'in' },
    { id: 'mtr', label: 'Mill test report matches heat number', kind: 'yes-no' },
    { id: 'rust', label: 'Free of pitting and heavy rust', kind: 'yes-no' },
  ],
  hydraulics: [
    { id: 'length', label: 'Assembly length', kind: 'measure', nominal: 36, tolerance: 0.25, unit: 'in' },
    { id: 'caps', label: 'Ports capped and clean', kind: 'yes-no' },
    { id: 'tag', label: 'Pressure rating tag present', kind: 'yes-no' },
  ],
  bearings: [
    { id: 'bore', label: 'Bore diameter', kind: 'measure', nominal: 25, tolerance: 0.01, unit: 'mm' },
    { id: 'spin', label: 'Spins freely, no roughness', kind: 'yes-no' },
    { id: 'seal', label: 'Seals intact', kind: 'yes-no' },
  ],
  coatings: [
    { id: 'temp', label: 'Storage temperature on arrival', kind: 'measure', nominal: 20, tolerance: 8, unit: '°C' },
    { id: 'coa', label: 'Certificate of analysis received', kind: 'yes-no' },
    { id: 'sealed', label: 'Containers sealed and undamaged', kind: 'yes-no' },
  ],
};

export const PURCHASE_ORDERS: PurchaseOrder[] = [
  {
    DocEntry: 418, DocNum: 20418, CardCode: 'V-NSTEEL', CardName: 'Northgate Steel Supply', DocDueDate: '2026-12-28',
    DocumentLines: [
      { LineNum: 0, ItemCode: 'RM-TUBE-2120', Quantity: 60, OpenQty: 60, WarehouseCode: 'YARD' },
      { LineNum: 1, ItemCode: 'RM-PLATE-375', Quantity: 12, OpenQty: 12, WarehouseCode: 'YARD' },
    ],
  },
  {
    DocEntry: 421, DocNum: 20421, CardCode: 'V-PRAIRIEH', CardName: 'Prairie Hydraulic Components', DocDueDate: '2026-12-29',
    DocumentLines: [
      { LineNum: 0, ItemCode: 'HY-HOSE-08-36', Quantity: 120, OpenQty: 120, WarehouseCode: 'MAIN' },
      { LineNum: 1, ItemCode: 'HY-CYL-3008', Quantity: 24, OpenQty: 16, WarehouseCode: 'MAIN' },
    ],
  },
  {
    DocEntry: 425, DocNum: 20425, CardCode: 'V-BEARCO', CardName: 'Western Bearing Co.', DocDueDate: '2026-12-30',
    DocumentLines: [
      { LineNum: 0, ItemCode: 'BR-6205-2RS', Quantity: 400, OpenQty: 400, WarehouseCode: 'MAIN' },
      { LineNum: 1, ItemCode: 'BR-UCF-207', Quantity: 80, OpenQty: 80, WarehouseCode: 'MAIN' },
    ],
  },
  {
    DocEntry: 427, DocNum: 20427, CardCode: 'V-COATPRO', CardName: 'CoatPro Finishing Supply', DocDueDate: '2027-01-04',
    DocumentLines: [
      { LineNum: 0, ItemCode: 'CT-PWD-RED', Quantity: 40, OpenQty: 40, WarehouseCode: 'PAINT' },
      { LineNum: 1, ItemCode: 'CT-PRIMER-ZN', Quantity: 18, OpenQty: 18, WarehouseCode: 'PAINT' },
    ],
  },
];

export function itemByCode(code: string): Item {
  const item = ITEMS.find((i) => i.ItemCode === code);
  if (!item) throw new Error(`Unknown item ${code}`);
  return item;
}

export function poByEntry(docEntry: number): PurchaseOrder | undefined {
  return PURCHASE_ORDERS.find((p) => p.DocEntry === docEntry);
}

/** Item-specific nominal values that differ from the category defaults. */
const OVERRIDES: Record<string, Record<string, Partial<CheckDefinition>>> = {
  'RM-PLATE-375': { wall: { nominal: 0.375, tolerance: 0.015 } },
  'HY-CYL-3008': { length: { label: 'Stroke length', nominal: 8, tolerance: 0.06 } },
  'BR-UCF-207': { bore: { nominal: 35, tolerance: 0.012 } },
};

/** The inspection checklist for an item: its category's checks with any item-specific values. */
export function checksFor(itemCode: string): CheckDefinition[] {
  const item = itemByCode(itemCode);
  const overrides = OVERRIDES[itemCode] ?? {};
  return CHECKS[item.category].map((c) => ({ ...c, ...overrides[c.id] }));
}
