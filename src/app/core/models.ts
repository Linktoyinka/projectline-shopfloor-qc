/** Domain types for the shop floor app. Field names that mirror SAP Business One keep its casing. */

export type ItemCategory = 'raw-steel' | 'hydraulics' | 'bearings' | 'coatings';

export interface Item {
  ItemCode: string;
  ItemName: string;
  category: ItemCategory;
  uom: string;
  /** Items managed by batches need a lot number on every receipt. */
  batchManaged: boolean;
  /** Days of shelf life, if the item expires. */
  shelfLifeDays?: number;
}

export interface PurchaseOrderLine {
  LineNum: number;
  ItemCode: string;
  Quantity: number;
  /** Quantity still to be received. */
  OpenQty: number;
  WarehouseCode: string;
}

export interface PurchaseOrder {
  DocEntry: number;
  DocNum: number;
  CardCode: string;
  CardName: string;
  DocDueDate: string;
  DocumentLines: PurchaseOrderLine[];
}

export type LotStatus = 'pending' | 'released' | 'on-hold' | 'rejected';

export type LotEventKind = 'received' | 'inspected' | 'status-changed' | 'tag-printed' | 'synced';

export interface LotEvent {
  at: string;
  kind: LotEventKind;
  text: string;
  by: string;
}

export interface Lot {
  id: string;
  BatchNumber: string;
  ItemCode: string;
  quantity: number;
  WarehouseCode: string;
  status: LotStatus;
  receivedAt: string;
  expiryDate?: string;
  poDocNum: number;
  poDocEntry: number;
  poLineNum: number;
  CardCode: string;
  events: LotEvent[];
}

export interface ReceiptLineInput {
  LineNum: number;
  quantity: number;
  batchNumber: string;
  expiryDate?: string;
}

export interface CheckDefinition {
  id: string;
  label: string;
  kind: 'measure' | 'yes-no';
  /** For measure checks: the nominal value and the allowed deviation either way. */
  nominal?: number;
  tolerance?: number;
  unit?: string;
}

export type InspectionResult = 'pass' | 'fail' | 'hold';

export interface CheckAnswer {
  checkId: string;
  value: number | boolean | null;
}

export interface Inspection {
  id: string;
  lotId: string;
  at: string;
  by: string;
  answers: CheckAnswer[];
  result: InspectionResult;
  note: string;
}

export type SyncKind = 'GoodsReceiptPO' | 'BatchStatus';
export type SyncStatus = 'queued' | 'sending' | 'synced' | 'failed';

export interface SyncJob {
  id: string;
  kind: SyncKind;
  /** Service Layer style endpoint, e.g. "POST /b1s/v2/PurchaseDeliveryNotes". */
  endpoint: string;
  payload: unknown;
  status: SyncStatus;
  attempts: number;
  createdAt: string;
  lastError?: string;
  /** Document number SAP Business One gave back. */
  result?: string;
  /** What the job is about, for the list. */
  summary: string;
}

export interface AppState {
  lots: Lot[];
  inspections: Inspection[];
  jobs: SyncJob[];
  /** Open quantity per PO line, keyed "DocEntry:LineNum", after receipts in this app. */
  received: Record<string, number>;
  operator: string;
}
