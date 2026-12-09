import {
  type BatchStock,
  type BranchInfo,
  type ConflictRecord,
  type Medicine,
  type OperationCommand,
  type PackUnit,
  type PrescriptionRecord,
  type RecallRecord,
  type ReturnPayload,
  type SaleLineItem,
  type SalePayload,
  type StockCountPayload,
  type StockReceivePayload,
  allocateFefoBatches,
  computeBatchOnHand,
  getUnitPrice,
  roundMoney,
  toTablets,
} from '../shared/domain.ts';

export interface BranchLocalDatabase {
  branch: BranchInfo;
  medicines: Medicine[];
  batches: BatchStock[];
  recalls: RecallRecord[];
  pendingOutbox: OperationCommand[];
  operationLog: OperationCommand[];
  acknowledgedOpIds: string[];
  receipts: SalePayload[];
  logicalClock: number;
  lastSyncedAt: string | null;
  lastServerSeq: number;
}

const STORAGE_PREFIX = 'pharmasync_branch_v1_';

function makeOpId(branchCode: string): string {
  return `OP-${branchCode}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function loadBranchDb(branchId: string): BranchLocalDatabase | null {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${branchId}`);
    if (!raw) return null;
    return JSON.parse(raw) as BranchLocalDatabase;
  } catch {
    return null;
  }
}

export function saveBranchDb(db: BranchLocalDatabase): void {
  try {
    // Keep operationLog & receipts bounded so 5,000-sale bursts fit comfortably inside localStorage 5MB quota
    const trimmed: BranchLocalDatabase = {
      ...db,
      operationLog: db.operationLog.slice(0, 300),
      receipts: db.receipts.slice(0, 100),
      acknowledgedOpIds: db.acknowledgedOpIds.slice(-6000),
    };
    localStorage.setItem(`${STORAGE_PREFIX}${db.branch.id}`, JSON.stringify(trimmed));
  } catch {
    // Fallback if storage quota is tight during massive burst
    const compact: BranchLocalDatabase = {
      ...db,
      operationLog: db.operationLog.slice(0, 50),
      receipts: db.receipts.slice(0, 20),
      acknowledgedOpIds: db.acknowledgedOpIds.slice(-1000),
    };
    localStorage.setItem(`${STORAGE_PREFIX}${db.branch.id}`, JSON.stringify(compact));
  }
}

export function clearAllBranchStorage(branchIds: string[]): void {
  for (const id of branchIds) {
    localStorage.removeItem(`${STORAGE_PREFIX}${id}`);
  }
}

export function initBranchDbFromBootstrap(
  branch: BranchInfo,
  medicines: Medicine[],
  allBatches: BatchStock[],
  recalls: RecallRecord[],
  serverSeq: number
): BranchLocalDatabase {
  const existing = loadBranchDb(branch.id);
  if (existing) return existing;

  const branchBatches = allBatches
    .filter((b) => b.branchId === branch.id)
    .map((b) => ({ ...b }));

  const fresh: BranchLocalDatabase = {
    branch,
    medicines: medicines.map((m) => ({ ...m, regionalPrices: { ...m.regionalPrices } })),
    batches: branchBatches,
    recalls: [...recalls],
    pendingOutbox: [],
    operationLog: [],
    acknowledgedOpIds: [],
    receipts: [],
    logicalClock: 10,
    lastSyncedAt: new Date().toISOString(),
    lastServerSeq: serverSeq,
  };
  saveBranchDb(fresh);
  return fresh;
}

export interface CartRequestItem {
  medicineId: string;
  unit: PackUnit;
  quantityInUnit: number;
}

export function executeLocalSale(
  db: BranchLocalDatabase,
  cartItems: CartRequestItem[],
  prescription?: PrescriptionRecord
): {
  updatedDb: BranchLocalDatabase;
  receipt: SalePayload;
  command: OperationCommand;
  elapsedMs: number;
} {
  const t0 = performance.now();
  if (cartItems.length === 0) {
    throw new Error('Cart is empty.');
  }

  const now = new Date();
  const nextBatches = db.batches.map((b) => ({ ...b }));
  const lineItems: SaleLineItem[] = [];
  let requiresRx = false;

  for (const req of cartItems) {
    const med = db.medicines.find((m) => m.id === req.medicineId);
    if (!med) {
      throw new Error(`Medicine '${req.medicineId}' not found in local catalogue.`);
    }
    if (med.prescriptionOnly) {
      requiresRx = true;
    }
    const tabletsNeeded = toTablets(med, req.unit, req.quantityInUnit);
    if (tabletsNeeded <= 0) {
      throw new Error(`Invalid quantity for ${med.brandName}.`);
    }

    const fefo = allocateFefoBatches(nextBatches, med.id, tabletsNeeded, now);
    if (fefo.shortfallTablets > 0) {
      if (fefo.blockedRecalledCount > 0 && fefo.allocations.length === 0) {
        throw new Error(
          `${med.brandName} batch is RECALLED and blocked from sale.`
        );
      }
      if (fefo.blockedExpiredCount > 0 && fefo.allocations.length === 0) {
        throw new Error(
          `Only EXPIRED stock remains for ${med.brandName}. Expired stock cannot be sold.`
        );
      }
      throw new Error(
        `Insufficient active stock for ${med.brandName} (short by ${fefo.shortfallTablets} tablets).`
      );
    }

    const unitPricePerTablet = med.regionalPrices[db.branch.region];

    for (const alloc of fefo.allocations) {
      const targetBatch = nextBatches.find(
        (b) => b.medicineId === med.id && b.batchNumber === alloc.batchNumber
      );
      if (targetBatch) {
        targetBatch.salesTablets += alloc.tabletsAllocated;
      }

      lineItems.push({
        medicineId: med.id,
        barcode: med.barcode,
        brandName: med.brandName,
        genericName: med.genericName,
        strength: med.strength,
        batchNumber: alloc.batchNumber,
        expiryDate: alloc.expiryDate,
        unit: req.unit,
        quantityInUnit: req.quantityInUnit,
        tabletsCount: alloc.tabletsAllocated,
        unitPricePerTablet,
        lineTotal: roundMoney(alloc.tabletsAllocated * unitPricePerTablet),
        prescriptionOnly: med.prescriptionOnly,
      });
    }
  }

  if (requiresRx) {
    if (
      !prescription ||
      !prescription.prescriberRegNo.trim() ||
      !prescription.patientName.trim() ||
      !prescription.prescriptionDate.trim()
    ) {
      throw new Error(
        'Prescription-only medicine in cart: Prescriber Registration No., Patient Name, and Prescription Date are mandatory.'
      );
    }
  }

  const totalAmount = roundMoney(lineItems.reduce((sum, i) => sum + i.lineTotal, 0));
  const nextClock = db.logicalClock + 1;
  const soldAt = now.toISOString();
  const receiptNumber = `RCP-${db.branch.code}-${nextClock.toString().padStart(5, '0')}`;

  const receipt: SalePayload = {
    receiptNumber,
    region: db.branch.region,
    items: lineItems,
    totalAmount,
    prescription: requiresRx ? prescription : undefined,
    soldAt,
  };

  const command: OperationCommand = {
    opId: makeOpId(db.branch.code),
    branchId: db.branch.id,
    logicalClock: nextClock,
    createdAt: soldAt,
    type: 'SALE',
    payload: receipt,
  };

  const updatedDb: BranchLocalDatabase = {
    ...db,
    batches: nextBatches,
    logicalClock: nextClock,
    pendingOutbox: [...db.pendingOutbox, command],
    operationLog: [command, ...db.operationLog].slice(0, 300),
    receipts: [receipt, ...db.receipts].slice(0, 100),
  };

  saveBranchDb(updatedDb);
  const elapsedMs = Math.round((performance.now() - t0) * 100) / 100;
  return { updatedDb, receipt, command, elapsedMs };
}

export function executeLocalReturn(
  db: BranchLocalDatabase,
  input: {
    originalReceiptNumber: string;
    medicineId: string;
    batchNumber: string;
    tabletsReturned: number;
    reason: string;
  }
): { updatedDb: BranchLocalDatabase; command: OperationCommand } {
  const med = db.medicines.find((m) => m.id === input.medicineId);
  if (!med) throw new Error('Medicine not found.');
  if (input.tabletsReturned <= 0) throw new Error('Returned quantity must be positive.');

  const nextBatches = db.batches.map((b) => ({ ...b }));
  const batch = nextBatches.find(
    (b) => b.medicineId === input.medicineId && b.batchNumber === input.batchNumber
  );
  if (batch) {
    batch.adjustmentsTablets += input.tabletsReturned;
  }

  const nextClock = db.logicalClock + 1;
  const payload: ReturnPayload = {
    returnNumber: `RET-${db.branch.code}-${nextClock}`,
    originalReceiptNumber: input.originalReceiptNumber || 'WALK-IN',
    medicineId: input.medicineId,
    batchNumber: input.batchNumber,
    tabletsReturned: input.tabletsReturned,
    refundAmount: roundMoney(input.tabletsReturned * med.regionalPrices[db.branch.region]),
    reason: input.reason || 'Customer return',
  };

  const command: OperationCommand = {
    opId: makeOpId(db.branch.code),
    branchId: db.branch.id,
    logicalClock: nextClock,
    createdAt: new Date().toISOString(),
    type: 'RETURN',
    payload,
  };

  const updatedDb: BranchLocalDatabase = {
    ...db,
    batches: nextBatches,
    logicalClock: nextClock,
    pendingOutbox: [...db.pendingOutbox, command],
    operationLog: [command, ...db.operationLog].slice(0, 300),
  };
  saveBranchDb(updatedDb);
  return { updatedDb, command };
}

export function executeLocalStockReceive(
  db: BranchLocalDatabase,
  input: StockReceivePayload
): { updatedDb: BranchLocalDatabase; command: OperationCommand } {
  if (!input.batchNumber.trim() || input.tabletsReceived <= 0) {
    throw new Error('Batch number and positive quantity are required.');
  }
  const nextBatches = db.batches.map((b) => ({ ...b }));
  let batch = nextBatches.find(
    (b) => b.medicineId === input.medicineId && b.batchNumber === input.batchNumber
  );
  if (batch) {
    batch.receiptsTablets += input.tabletsReceived;
  } else {
    batch = {
      batchNumber: input.batchNumber.trim(),
      medicineId: input.medicineId,
      branchId: db.branch.id,
      expiryDate: input.expiryDate,
      status: 'ACTIVE',
      unitCost: input.unitCost,
      receiptsTablets: input.tabletsReceived,
      salesTablets: 0,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    };
    nextBatches.push(batch);
  }

  const nextClock = db.logicalClock + 1;
  const command: OperationCommand = {
    opId: makeOpId(db.branch.code),
    branchId: db.branch.id,
    logicalClock: nextClock,
    createdAt: new Date().toISOString(),
    type: 'STOCK_RECEIVE',
    payload: input,
  };

  const updatedDb: BranchLocalDatabase = {
    ...db,
    batches: nextBatches,
    logicalClock: nextClock,
    pendingOutbox: [...db.pendingOutbox, command],
    operationLog: [command, ...db.operationLog].slice(0, 300),
  };
  saveBranchDb(updatedDb);
  return { updatedDb, command };
}

export function executeLocalStockCount(
  db: BranchLocalDatabase,
  input: {
    medicineId: string;
    batchNumber: string;
    countedTablets: number;
    notes: string;
  }
): { updatedDb: BranchLocalDatabase; command: OperationCommand } {
  const nextBatches = db.batches.map((b) => ({ ...b }));
  const batch = nextBatches.find(
    (b) => b.medicineId === input.medicineId && b.batchNumber === input.batchNumber
  );
  if (!batch) throw new Error('Batch not found in branch.');

  const expectedTablets = computeBatchOnHand(batch);
  const deltaTablets = input.countedTablets - expectedTablets;
  batch.adjustmentsTablets += deltaTablets;

  const nextClock = db.logicalClock + 1;
  const payload: StockCountPayload = {
    medicineId: input.medicineId,
    batchNumber: input.batchNumber,
    expectedTablets,
    countedTablets: input.countedTablets,
    deltaTablets,
    notes: input.notes || 'Routine physical cycle count',
  };

  const command: OperationCommand = {
    opId: makeOpId(db.branch.code),
    branchId: db.branch.id,
    logicalClock: nextClock,
    createdAt: new Date().toISOString(),
    type: 'STOCK_COUNT',
    payload,
  };

  const updatedDb: BranchLocalDatabase = {
    ...db,
    batches: nextBatches,
    logicalClock: nextClock,
    pendingOutbox: [...db.pendingOutbox, command],
    operationLog: [command, ...db.operationLog].slice(0, 300),
  };
  saveBranchDb(updatedDb);
  return { updatedDb, command };
}

// QA1 / QA5 Offline Burst Generator (e.g., 5,000 sales over 72 simulated offline hours)
export function generateOfflineSalesBurst(
  db: BranchLocalDatabase,
  count: number
): {
  updatedDb: BranchLocalDatabase;
  generatedCount: number;
  generationMs: number;
} {
  const t0 = performance.now();
  const nextBatches = db.batches.map((b) => ({ ...b }));
  const otcMeds = db.medicines.filter((m) => !m.prescriptionOnly);
  const pool = otcMeds.length > 0 ? otcMeds : db.medicines;

  // Ensure enough stock exists for large bursts by simulating an initial wholesale stock receipt if needed
  const addedOps: OperationCommand[] = [];
  let clock = db.logicalClock;

  for (const med of pool) {
    const activeBatch = nextBatches.find(
      (b) => b.medicineId === med.id && b.status === 'ACTIVE' && computeBatchOnHand(b) >= 0
    );
    if (activeBatch && computeBatchOnHand(activeBatch) < count * 2) {
      const topUp = count * 3;
      activeBatch.receiptsTablets += topUp;
      clock += 1;
      addedOps.push({
        opId: makeOpId(db.branch.code),
        branchId: db.branch.id,
        logicalClock: clock,
        createdAt: new Date(Date.now() - 72 * 3600 * 1000).toISOString(),
        type: 'STOCK_RECEIVE',
        payload: {
          medicineId: med.id,
          batchNumber: activeBatch.batchNumber,
          expiryDate: activeBatch.expiryDate,
          tabletsReceived: topUp,
          unitCost: activeBatch.unitCost,
          supplierRef: 'SUP-BULK-72H',
        },
      });
    }
  }

  const nowMs = Date.now();
  const span72h = 72 * 3600 * 1000;

  for (let i = 0; i < count; i++) {
    const med = pool[i % pool.length];
    const batch = nextBatches.find(
      (b) => b.medicineId === med.id && b.status === 'ACTIVE' && computeBatchOnHand(b) > 0
    );
    if (!batch) continue;

    const tabletsCount = 2;
    batch.salesTablets += tabletsCount;
    clock += 1;
    const simulatedTime = new Date(
      nowMs - span72h + Math.floor((i / Math.max(1, count)) * span72h)
    ).toISOString();
    const unitPrice = med.regionalPrices[db.branch.region];

    addedOps.push({
      opId: `${db.branch.code}-BRST-${clock}-${i}`,
      branchId: db.branch.id,
      logicalClock: clock,
      createdAt: simulatedTime,
      type: 'SALE',
      payload: {
        receiptNumber: `RCP-${db.branch.code}-${clock}`,
        region: db.branch.region,
        items: [
          {
            medicineId: med.id,
            barcode: med.barcode,
            brandName: med.brandName,
            genericName: med.genericName,
            strength: med.strength,
            batchNumber: batch.batchNumber,
            expiryDate: batch.expiryDate,
            unit: 'TABLET',
            quantityInUnit: tabletsCount,
            tabletsCount,
            unitPricePerTablet: unitPrice,
            lineTotal: roundMoney(tabletsCount * unitPrice),
            prescriptionOnly: med.prescriptionOnly,
          },
        ],
        totalAmount: roundMoney(tabletsCount * unitPrice),
        soldAt: simulatedTime,
      },
    });
  }

  const updatedDb: BranchLocalDatabase = {
    ...db,
    batches: nextBatches,
    logicalClock: clock,
    pendingOutbox: [...db.pendingOutbox, ...addedOps],
    operationLog: [...addedOps.slice(-100).reverse(), ...db.operationLog].slice(0, 300),
  };

  // Skip persisting massive 5,000-op arrays if > 4MB, keep in React state + safe summary
  try {
    saveBranchDb(updatedDb);
  } catch {
    // Kept in memory for immediate sync test
  }

  return {
    updatedDb,
    generatedCount: addedOps.length,
    generationMs: Math.round((performance.now() - t0) * 100) / 100,
  };
}

export interface SyncRunResult {
  updatedDb: BranchLocalDatabase;
  abortedHalfway: boolean;
  chunksSent: number;
  opsSent: number;
  opsAccepted: number;
  duplicatesSkipped: number;
  conflictsDetected: ConflictRecord[];
  elapsedMs: number;
  bytesTransferred: number;
}

export async function syncBranchWithHeadOffice(
  db: BranchLocalDatabase,
  options: {
    chunkSize?: number;
    throttle256kbps?: boolean;
    simulateMidSyncCut?: boolean;
    onProgress?: (sent: number, total: number) => void;
  } = {}
): Promise<SyncRunResult> {
  const t0 = performance.now();
  const chunkSize = options.chunkSize ?? 200;
  let workingDb: BranchLocalDatabase = {
    ...db,
    pendingOutbox: [...db.pendingOutbox],
    acknowledgedOpIds: [...db.acknowledgedOpIds],
  };

  const totalToSend = workingDb.pendingOutbox.length;
  let chunksSent = 0;
  let opsSent = 0;
  let opsAccepted = 0;
  let duplicatesSkipped = 0;
  let bytesTransferred = 0;
  const allConflicts: ConflictRecord[] = [];
  let abortedHalfway = false;

  const totalChunks = Math.ceil(totalToSend / chunkSize);

  while (workingDb.pendingOutbox.length > 0) {
    if (
      options.simulateMidSyncCut &&
      totalChunks >= 2 &&
      chunksSent >= Math.floor(totalChunks / 2)
    ) {
      abortedHalfway = true;
      break;
    }

    const chunk = workingDb.pendingOutbox.slice(0, chunkSize);
    const remainingAfterChunk = workingDb.pendingOutbox.length - chunk.length;
    const bodyStr = JSON.stringify({
      branchId: workingDb.branch.id,
      operations: chunk,
      reportedLogicalClock: workingDb.logicalClock,
      pendingRemaining: remainingAfterChunk,
    });
    bytesTransferred += bodyStr.length;

    if (options.throttle256kbps) {
      // 256 kbps = 32,000 bytes/sec; simulate realistic throttled link latency (capped reasonably for UX)
      const msDelay = Math.min(800, Math.max(80, Math.round((bodyStr.length / 32000) * 1000)));
      await new Promise((r) => setTimeout(r, msDelay));
    }

    const res = await fetch('/api/sync/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: bodyStr,
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Sync push failed (${res.status}): ${errText}`);
    }

    const data = (await res.json()) as {
      acknowledgedOpIds: string[];
      newlyAccepted: number;
      duplicatesSkipped: number;
      conflictsDetected: ConflictRecord[];
      serverSeq: number;
    };

    const ackSet = new Set(data.acknowledgedOpIds);
    workingDb.pendingOutbox = workingDb.pendingOutbox.filter((op) => !ackSet.has(op.opId));
    workingDb.acknowledgedOpIds = [
      ...workingDb.acknowledgedOpIds,
      ...data.acknowledgedOpIds,
    ];
    workingDb.lastServerSeq = data.serverSeq;

    chunksSent += 1;
    opsSent += chunk.length;
    opsAccepted += data.newlyAccepted;
    duplicatesSkipped += data.duplicatesSkipped;
    allConflicts.push(...data.conflictsDetected);
    options.onProgress?.(opsSent, totalToSend);

    // Save checkpoint after every acknowledged chunk (resumable!)
    try {
      saveBranchDb(workingDb);
    } catch {
      // Ignore quota during intermediate chunk
    }
  }

  // Phase 2: Pull Head Office updates (unless aborted mid-push)
  if (!abortedHalfway) {
    const pullRes = await fetch(
      `/api/sync/pull?branchId=${encodeURIComponent(workingDb.branch.id)}&sinceSeq=${workingDb.lastServerSeq}`
    );
    if (!pullRes.ok) {
      throw new Error(`Sync pull failed (${pullRes.status})`);
    }
    const pullData = (await pullRes.json()) as {
      serverSeq: number;
      medicines: Medicine[];
      recalls: RecallRecord[];
      branchBatches: BatchStock[];
    };

    workingDb.medicines = pullData.medicines;
    workingDb.recalls = pullData.recalls;
    workingDb.batches = pullData.branchBatches;
    workingDb.lastServerSeq = pullData.serverSeq;
    workingDb.lastSyncedAt = new Date().toISOString();
    saveBranchDb(workingDb);
  }

  return {
    updatedDb: workingDb,
    abortedHalfway,
    chunksSent,
    opsSent,
    opsAccepted,
    duplicatesSkipped,
    conflictsDetected: allConflicts,
    elapsedMs: Math.round((performance.now() - t0) * 100) / 100,
    bytesTransferred,
  };
}
