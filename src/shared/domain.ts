export type PackUnit = 'TABLET' | 'STRIP' | 'BOX';

export type BatchStatus = 'ACTIVE' | 'QUARANTINED' | 'RECALLED' | 'EXPIRED';

export type Region = 'Dhaka Metro' | 'Chattogram' | 'Sylhet';

export interface BranchInfo {
  id: string;
  code: string;
  name: string;
  region: Region;
  address: string;
}

export interface Medicine {
  id: string;
  barcode: string;
  genericName: string;
  brandName: string;
  strength: string;
  form: 'Tablet' | 'Capsule' | 'Syrup Bottle' | 'Inhaler';
  stripsPerBox: number;
  tabletsPerStrip: number;
  prescriptionOnly: boolean;
  supplierLeadTimeDays: number;
  safetyStockTablets: number;
  regionalPrices: Record<Region, number>; // Price per base tablet/unit in USD
  updatedAtSeq: number;
}

export interface BatchStock {
  batchNumber: string;
  medicineId: string;
  branchId: string;
  expiryDate: string; // YYYY-MM-DD
  status: BatchStatus;
  unitCost: number;
  receiptsTablets: number;
  salesTablets: number;
  transfersInTablets: number;
  transfersOutTablets: number;
  adjustmentsTablets: number;
  recalledAt?: string;
  recallReason?: string;
}

export interface PrescriptionRecord {
  prescriberRegNo: string;
  patientName: string;
  prescriptionDate: string;
}

export interface SaleLineItem {
  medicineId: string;
  barcode: string;
  brandName: string;
  genericName: string;
  strength: string;
  batchNumber: string;
  expiryDate: string;
  unit: PackUnit;
  quantityInUnit: number;
  tabletsCount: number;
  unitPricePerTablet: number;
  lineTotal: number;
  prescriptionOnly: boolean;
}

export type OperationType =
  | 'SALE'
  | 'RETURN'
  | 'STOCK_RECEIVE'
  | 'STOCK_COUNT'
  | 'TRANSFER_DISPATCH'
  | 'TRANSFER_RECEIVE';

export interface SalePayload {
  receiptNumber: string;
  region: Region;
  items: SaleLineItem[];
  totalAmount: number;
  prescription?: PrescriptionRecord;
  soldAt: string;
}

export interface ReturnPayload {
  returnNumber: string;
  originalReceiptNumber: string;
  medicineId: string;
  batchNumber: string;
  tabletsReturned: number;
  refundAmount: number;
  reason: string;
}

export interface StockReceivePayload {
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  tabletsReceived: number;
  unitCost: number;
  supplierRef: string;
}

export interface StockCountPayload {
  medicineId: string;
  batchNumber: string;
  expectedTablets: number;
  countedTablets: number;
  deltaTablets: number;
  notes: string;
}

export interface TransferDispatchPayload {
  transferId: string;
  toBranchId: string;
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  unitCost: number;
  tabletsDispatched: number;
}

export interface TransferReceivePayload {
  transferId: string;
  fromBranchId: string;
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  unitCost: number;
  expectedTablets: number;
  receivedTablets: number;
}

export type OperationPayload =
  | SalePayload
  | ReturnPayload
  | StockReceivePayload
  | StockCountPayload
  | TransferDispatchPayload
  | TransferReceivePayload;

export interface OperationCommand {
  opId: string;
  branchId: string;
  logicalClock: number;
  createdAt: string;
  type: OperationType;
  payload: OperationPayload;
}

export interface TransferRecord {
  transferId: string;
  fromBranchId: string;
  toBranchId: string;
  medicineId: string;
  batchNumber: string;
  expiryDate: string;
  unitCost: number;
  dispatchedTablets: number;
  receivedTablets?: number;
  status: 'DISPATCHED' | 'IN_TRANSIT' | 'RECEIVED';
  dispatchedAt: string;
  receivedAt?: string;
  discrepancyTablets: number;
  discrepancyFlagged: boolean;
}

export type ConflictType =
  | 'PRICE_VARIANCE'
  | 'NEGATIVE_STOCK_COUNT_TASK'
  | 'POST_RECALL_SALE'
  | 'TRANSFER_DISCREPANCY';

export interface ConflictRecord {
  conflictId: string;
  branchId: string;
  opId: string;
  type: ConflictType;
  severity: 'WARNING' | 'CRITICAL';
  medicineId: string;
  batchNumber: string;
  detectedAt: string;
  summary: string;
  financialImpact?: number;
  resolved: boolean;
  resolvedNote?: string;
}

export interface RecallRecord {
  recallId: string;
  batchNumber: string;
  medicineId: string;
  recalledAt: string;
  reason: string;
  initiatedBy: string;
}

export interface PrescriptionRegisterEntry {
  entryId: string;
  receiptNumber: string;
  branchId: string;
  soldAt: string;
  prescriberRegNo: string;
  patientName: string;
  prescriptionDate: string;
  medicineSummary: string;
  batchNumbers: string[];
  totalTablets: number;
}

export interface BranchSyncTelemetry {
  branchId: string;
  lastSyncAt: string | null;
  lastServerSeq: number;
  logicalClock: number;
  acknowledgedCount: number;
  pendingOpsReported: number;
}

// ---------- Composite Pattern: Pack Hierarchy ----------

export function tabletsPerBox(med: Pick<Medicine, 'stripsPerBox' | 'tabletsPerStrip'>): number {
  return Math.max(1, med.stripsPerBox) * Math.max(1, med.tabletsPerStrip);
}

export function toTablets(
  med: Pick<Medicine, 'stripsPerBox' | 'tabletsPerStrip'>,
  unit: PackUnit,
  quantity: number
): number {
  const safeQty = Math.max(0, Math.floor(quantity));
  if (unit === 'TABLET') return safeQty;
  if (unit === 'STRIP') return safeQty * Math.max(1, med.tabletsPerStrip);
  return safeQty * tabletsPerBox(med);
}

export function getUnitPrice(med: Medicine, region: Region, unit: PackUnit): number {
  const basePrice = med.regionalPrices[region] ?? Object.values(med.regionalPrices)[0] ?? 0;
  if (unit === 'TABLET') return roundMoney(basePrice);
  if (unit === 'STRIP') return roundMoney(basePrice * med.tabletsPerStrip);
  return roundMoney(basePrice * tabletsPerBox(med));
}

export function formatPackHierarchy(
  med: Pick<Medicine, 'stripsPerBox' | 'tabletsPerStrip'>,
  totalTablets: number
): string {
  const sign = totalTablets < 0 ? '-' : '';
  const abs = Math.abs(Math.round(totalTablets));
  const perBox = tabletsPerBox(med);
  const perStrip = Math.max(1, med.tabletsPerStrip);

  const boxes = Math.floor(abs / perBox);
  const remAfterBox = abs % perBox;
  const strips = Math.floor(remAfterBox / perStrip);
  const tablets = remAfterBox % perStrip;

  const parts: string[] = [];
  if (boxes > 0) parts.push(`${boxes} box`);
  if (strips > 0) parts.push(`${strips} strip`);
  if (tablets > 0 || parts.length === 0) parts.push(`${tablets} tab`);
  return `${sign}${parts.join(' · ')}`;
}

export function roundMoney(val: number): number {
  return Math.round(val * 100) / 100;
}

// ---------- Stock Invariant & Batch State Machine ----------

export function computeBatchOnHand(b: Pick<
  BatchStock,
  'receiptsTablets' | 'salesTablets' | 'transfersInTablets' | 'transfersOutTablets' | 'adjustmentsTablets'
>): number {
  return (
    b.receiptsTablets -
    b.salesTablets +
    b.transfersInTablets -
    b.transfersOutTablets +
    b.adjustmentsTablets
  );
}

export function todayIsoDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function daysUntilExpiry(expiryDate: string, now: Date = new Date()): number {
  const today = new Date(todayIsoDate(now) + 'T00:00:00Z').getTime();
  const exp = new Date(expiryDate + 'T00:00:00Z').getTime();
  return Math.round((exp - today) / (1000 * 60 * 60 * 24));
}

export function resolveEffectiveBatchStatus(batch: BatchStock, now: Date = new Date()): BatchStatus {
  if (batch.status === 'RECALLED') return 'RECALLED';
  if (batch.status === 'QUARANTINED') return 'QUARANTINED';
  if (daysUntilExpiry(batch.expiryDate, now) < 0) return 'EXPIRED';
  return 'ACTIVE';
}

// ---------- Strategy Pattern: FEFO Batch Picking ----------

export interface FefoAllocation {
  batchNumber: string;
  expiryDate: string;
  tabletsAllocated: number;
}

export interface FefoAllocationResult {
  allocations: FefoAllocation[];
  shortfallTablets: number;
  blockedExpiredCount: number;
  blockedRecalledCount: number;
  blockedQuarantinedCount: number;
}

export function allocateFefoBatches(
  branchBatches: BatchStock[],
  medicineId: string,
  requiredTablets: number,
  now: Date = new Date()
): FefoAllocationResult {
  const medBatches = branchBatches.filter((b) => b.medicineId === medicineId);
  let blockedExpiredCount = 0;
  let blockedRecalledCount = 0;
  let blockedQuarantinedCount = 0;

  const eligible: { batch: BatchStock; onHand: number }[] = [];

  for (const batch of medBatches) {
    const onHand = computeBatchOnHand(batch);
    const effective = resolveEffectiveBatchStatus(batch, now);
    if (effective === 'EXPIRED') {
      if (onHand > 0) blockedExpiredCount++;
      continue;
    }
    if (effective === 'RECALLED') {
      if (onHand > 0) blockedRecalledCount++;
      continue;
    }
    if (effective === 'QUARANTINED') {
      if (onHand > 0) blockedQuarantinedCount++;
      continue;
    }
    if (onHand > 0) {
      eligible.push({ batch, onHand });
    }
  }

  // First-Expiry-First-Out deterministic sort
  eligible.sort((a, b) => {
    const dateDiff = a.batch.expiryDate.localeCompare(b.batch.expiryDate);
    if (dateDiff !== 0) return dateDiff;
    return a.batch.batchNumber.localeCompare(b.batch.batchNumber);
  });

  let remaining = Math.max(0, Math.floor(requiredTablets));
  const allocations: FefoAllocation[] = [];

  for (const entry of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, entry.onHand);
    if (take > 0) {
      allocations.push({
        batchNumber: entry.batch.batchNumber,
        expiryDate: entry.batch.expiryDate,
        tabletsAllocated: take,
      });
      remaining -= take;
    }
  }

  return {
    allocations,
    shortfallTablets: remaining,
    blockedExpiredCount,
    blockedRecalledCount,
    blockedQuarantinedCount,
  };
}

// ---------- Reordering Calculation (FR9) ----------

export interface ReorderSuggestion {
  branchId: string;
  medicineId: string;
  dailyVelocityTablets: number;
  leadTimeDays: number;
  safetyStockTablets: number;
  currentOnHandTablets: number;
  reorderPointTablets: number;
  suggestedOrderTablets: number;
  status: 'REORDER_NOW' | 'ADEQUATE';
}

export function computeReorderSuggestion(
  branchId: string,
  med: Medicine,
  salesLast30DaysTablets: number,
  currentOnHandTablets: number
): ReorderSuggestion {
  const dailyVelocityTablets = Math.round((salesLast30DaysTablets / 30) * 10) / 10;
  const reorderPointTablets = Math.ceil(
    dailyVelocityTablets * med.supplierLeadTimeDays + med.safetyStockTablets
  );
  // Target cover = reorderPoint + 14 days cycle stock
  const targetStock = reorderPointTablets + Math.ceil(dailyVelocityTablets * 14);
  const needsReorder = currentOnHandTablets <= reorderPointTablets;
  const suggestedOrderTablets = needsReorder ? Math.max(0, targetStock - currentOnHandTablets) : 0;

  return {
    branchId,
    medicineId: med.id,
    dailyVelocityTablets,
    leadTimeDays: med.supplierLeadTimeDays,
    safetyStockTablets: med.safetyStockTablets,
    currentOnHandTablets,
    reorderPointTablets,
    suggestedOrderTablets,
    status: needsReorder ? 'REORDER_NOW' : 'ADEQUATE',
  };
}
