import fs from 'fs';
import path from 'path';
import {
  type BatchStock,
  type BranchInfo,
  type BranchSyncTelemetry,
  type ConflictRecord,
  type Medicine,
  type OperationCommand,
  type PrescriptionRegisterEntry,
  type RecallRecord,
  type Region,
  type ReturnPayload,
  type SalePayload,
  type StockCountPayload,
  type StockReceivePayload,
  type TransferDispatchPayload,
  type TransferReceivePayload,
  type TransferRecord,
  computeBatchOnHand,
  computeReorderSuggestion,
  daysUntilExpiry,
  roundMoney,
} from '../shared/domain.ts';

export interface HeadOfficeDatabase {
  serverSeq: number;
  branches: BranchInfo[];
  medicines: Medicine[];
  batches: BatchStock[];
  recalls: RecallRecord[];
  transfers: TransferRecord[];
  conflicts: ConflictRecord[];
  prescriptionRegister: PrescriptionRegisterEntry[];
  acknowledgedOpIdsByBranch: Record<string, string[]>;
  branchTelemetry: Record<string, BranchSyncTelemetry>;
  thirtyDaySalesByBranchMed: Record<string, number>; // key: `${branchId}::${medicineId}`
  recentSyncLog: Array<{
    id: string;
    branchId: string;
    syncedAt: string;
    opsAccepted: number;
    opsDuplicate: number;
    conflictsDetected: number;
  }>;
}

function addDaysIso(days: number): string {
  const d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

export function createSeedDatabase(): HeadOfficeDatabase {
  const branches: BranchInfo[] = [
    {
      id: 'BR-DHK-01',
      code: 'DHK-01',
      name: 'Dhaka Dhanmondi Flagship',
      region: 'Dhaka Metro',
      address: 'House 42, Satmasjid Road, Dhaka',
    },
    {
      id: 'BR-CTG-02',
      code: 'CTG-02',
      name: 'Chattogram Agrabad',
      region: 'Chattogram',
      address: '108 Agrabad C/A, Chattogram',
    },
    {
      id: 'BR-SYL-03',
      code: 'SYL-03',
      name: 'Sylhet Zindabazar',
      region: 'Sylhet',
      address: '24 Zindabazar Main Rd, Sylhet',
    },
  ];

  const medicines: Medicine[] = [
    {
      id: 'MED-AMOX-500',
      barcode: '8901100100011',
      genericName: 'Amoxicillin Trihydrate',
      brandName: 'Moxacil 500',
      strength: '500mg',
      form: 'Capsule',
      stripsPerBox: 10,
      tabletsPerStrip: 10,
      prescriptionOnly: true,
      supplierLeadTimeDays: 5,
      safetyStockTablets: 150,
      regionalPrices: { 'Dhaka Metro': 0.28, Chattogram: 0.29, Sylhet: 0.30 },
      updatedAtSeq: 1,
    },
    {
      id: 'MED-AZIT-500',
      barcode: '8901100100028',
      genericName: 'Azithromycin',
      brandName: 'Zimax 500',
      strength: '500mg',
      form: 'Tablet',
      stripsPerBox: 5,
      tabletsPerStrip: 6,
      prescriptionOnly: true,
      supplierLeadTimeDays: 6,
      safetyStockTablets: 90,
      regionalPrices: { 'Dhaka Metro': 0.85, Chattogram: 0.88, Sylhet: 0.90 },
      updatedAtSeq: 1,
    },
    {
      id: 'MED-PARA-500',
      barcode: '8901100100035',
      genericName: 'Paracetamol',
      brandName: 'Napa Extra',
      strength: '500mg',
      form: 'Tablet',
      stripsPerBox: 20,
      tabletsPerStrip: 10,
      prescriptionOnly: false,
      supplierLeadTimeDays: 3,
      safetyStockTablets: 400,
      regionalPrices: { 'Dhaka Metro': 0.08, Chattogram: 0.08, Sylhet: 0.09 },
      updatedAtSeq: 1,
    },
    {
      id: 'MED-OMEP-20',
      barcode: '8901100100042',
      genericName: 'Omeprazole',
      brandName: 'Seclo 20',
      strength: '20mg',
      form: 'Capsule',
      stripsPerBox: 10,
      tabletsPerStrip: 10,
      prescriptionOnly: false,
      supplierLeadTimeDays: 4,
      safetyStockTablets: 250,
      regionalPrices: { 'Dhaka Metro': 0.16, Chattogram: 0.17, Sylhet: 0.17 },
      updatedAtSeq: 1,
    },
    {
      id: 'MED-METF-500',
      barcode: '8901100100059',
      genericName: 'Metformin HCl',
      brandName: 'Comet 500',
      strength: '500mg',
      form: 'Tablet',
      stripsPerBox: 10,
      tabletsPerStrip: 10,
      prescriptionOnly: true,
      supplierLeadTimeDays: 7,
      safetyStockTablets: 200,
      regionalPrices: { 'Dhaka Metro': 0.14, Chattogram: 0.14, Sylhet: 0.15 },
      updatedAtSeq: 1,
    },
    {
      id: 'MED-ATOR-20',
      barcode: '8901100100066',
      genericName: 'Atorvastatin',
      brandName: 'Lipicon 20',
      strength: '20mg',
      form: 'Tablet',
      stripsPerBox: 5,
      tabletsPerStrip: 10,
      prescriptionOnly: true,
      supplierLeadTimeDays: 6,
      safetyStockTablets: 120,
      regionalPrices: { 'Dhaka Metro': 0.42, Chattogram: 0.44, Sylhet: 0.45 },
      updatedAtSeq: 1,
    },
    {
      id: 'MED-CETI-10',
      barcode: '8901100100073',
      genericName: 'Cetirizine HCl',
      brandName: 'Alatrol 10',
      strength: '10mg',
      form: 'Tablet',
      stripsPerBox: 10,
      tabletsPerStrip: 10,
      prescriptionOnly: false,
      supplierLeadTimeDays: 4,
      safetyStockTablets: 180,
      regionalPrices: { 'Dhaka Metro': 0.10, Chattogram: 0.11, Sylhet: 0.11 },
      updatedAtSeq: 1,
    },
    {
      id: 'MED-LOSA-50',
      barcode: '8901100100080',
      genericName: 'Losartan Potassium',
      brandName: 'Angilock 50',
      strength: '50mg',
      form: 'Tablet',
      stripsPerBox: 6,
      tabletsPerStrip: 10,
      prescriptionOnly: true,
      supplierLeadTimeDays: 5,
      safetyStockTablets: 120,
      regionalPrices: { 'Dhaka Metro': 0.34, Chattogram: 0.35, Sylhet: 0.36 },
      updatedAtSeq: 1,
    },
    {
      id: 'MED-CIPR-500',
      barcode: '8901100100097',
      genericName: 'Ciprofloxacin',
      brandName: 'Ciprocin 500',
      strength: '500mg',
      form: 'Tablet',
      stripsPerBox: 5,
      tabletsPerStrip: 10,
      prescriptionOnly: true,
      supplierLeadTimeDays: 5,
      safetyStockTablets: 100,
      regionalPrices: { 'Dhaka Metro': 0.52, Chattogram: 0.54, Sylhet: 0.55 },
      updatedAtSeq: 1,
    },
    {
      id: 'MED-VITD-2000',
      barcode: '8901100100103',
      genericName: 'Cholecalciferol',
      brandName: 'D-Rise 2000',
      strength: '2000 IU',
      form: 'Capsule',
      stripsPerBox: 6,
      tabletsPerStrip: 10,
      prescriptionOnly: false,
      supplierLeadTimeDays: 7,
      safetyStockTablets: 120,
      regionalPrices: { 'Dhaka Metro': 0.32, Chattogram: 0.33, Sylhet: 0.34 },
      updatedAtSeq: 1,
    },
  ];

  const batches: BatchStock[] = [
    // Dhaka Flagship
    {
      batchNumber: 'AMX-26A',
      medicineId: 'MED-AMOX-500',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(38), // Near expiry (< 90d) -> picked first by FEFO!
      status: 'ACTIVE',
      unitCost: 0.19,
      receiptsTablets: 300,
      salesTablets: 160,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'AMX-26B',
      medicineId: 'MED-AMOX-500',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(280),
      status: 'ACTIVE',
      unitCost: 0.19,
      receiptsTablets: 600,
      salesTablets: 40,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'AMX-25X',
      medicineId: 'MED-AMOX-500',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(-18), // Expired batch - must be blocked at POS!
      status: 'ACTIVE',
      unitCost: 0.18,
      receiptsTablets: 80,
      salesTablets: 45,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'AZT-26C',
      medicineId: 'MED-AZIT-500',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(240),
      status: 'ACTIVE',
      unitCost: 0.55,
      receiptsTablets: 240,
      salesTablets: 60,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'NAP-26F',
      medicineId: 'MED-PARA-500',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(64), // Near expiry (<90d)
      status: 'ACTIVE',
      unitCost: 0.04,
      receiptsTablets: 1000,
      salesTablets: 620,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'NAP-27A',
      medicineId: 'MED-PARA-500',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(410),
      status: 'ACTIVE',
      unitCost: 0.04,
      receiptsTablets: 2000,
      salesTablets: 120,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'OMP-26D',
      medicineId: 'MED-OMEP-20',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(195),
      status: 'ACTIVE',
      unitCost: 0.09,
      receiptsTablets: 800,
      salesTablets: 520,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'MET-26E',
      medicineId: 'MED-METF-500',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(320),
      status: 'ACTIVE',
      unitCost: 0.08,
      receiptsTablets: 500,
      salesTablets: 310,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'ATR-26G',
      medicineId: 'MED-ATOR-20',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(72), // Near expiry
      status: 'ACTIVE',
      unitCost: 0.25,
      receiptsTablets: 300,
      salesTablets: 140,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'CET-26H',
      medicineId: 'MED-CETI-10',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(350),
      status: 'ACTIVE',
      unitCost: 0.05,
      receiptsTablets: 600,
      salesTablets: 210,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'LOS-26J',
      medicineId: 'MED-LOSA-50',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(290),
      status: 'ACTIVE',
      unitCost: 0.20,
      receiptsTablets: 420,
      salesTablets: 180,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'CIP-26K',
      medicineId: 'MED-CIPR-500',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(210),
      status: 'ACTIVE',
      unitCost: 0.31,
      receiptsTablets: 350,
      salesTablets: 110,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'VTD-26L',
      medicineId: 'MED-VITD-2000',
      branchId: 'BR-DHK-01',
      expiryDate: addDaysIso(380),
      status: 'ACTIVE',
      unitCost: 0.18,
      receiptsTablets: 360,
      salesTablets: 120,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },

    // Chattogram Agrabad
    {
      batchNumber: 'AMX-26A',
      medicineId: 'MED-AMOX-500',
      branchId: 'BR-CTG-02',
      expiryDate: addDaysIso(38),
      status: 'ACTIVE',
      unitCost: 0.19,
      receiptsTablets: 200,
      salesTablets: 90,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'AMX-26B',
      medicineId: 'MED-AMOX-500',
      branchId: 'BR-CTG-02',
      expiryDate: addDaysIso(280),
      status: 'ACTIVE',
      unitCost: 0.19,
      receiptsTablets: 400,
      salesTablets: 120,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'AZT-26C',
      medicineId: 'MED-AZIT-500',
      branchId: 'BR-CTG-02',
      expiryDate: addDaysIso(240),
      status: 'ACTIVE',
      unitCost: 0.55,
      receiptsTablets: 180,
      salesTablets: 90,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'NAP-27A',
      medicineId: 'MED-PARA-500',
      branchId: 'BR-CTG-02',
      expiryDate: addDaysIso(410),
      status: 'ACTIVE',
      unitCost: 0.04,
      receiptsTablets: 1500,
      salesTablets: 480,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'OMP-26D',
      medicineId: 'MED-OMEP-20',
      branchId: 'BR-CTG-02',
      expiryDate: addDaysIso(52), // Near expiry
      status: 'ACTIVE',
      unitCost: 0.09,
      receiptsTablets: 500,
      salesTablets: 310,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'MET-26E',
      medicineId: 'MED-METF-500',
      branchId: 'BR-CTG-02',
      expiryDate: addDaysIso(320),
      status: 'ACTIVE',
      unitCost: 0.08,
      receiptsTablets: 400,
      salesTablets: 260,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'CIP-26K',
      medicineId: 'MED-CIPR-500',
      branchId: 'BR-CTG-02',
      expiryDate: addDaysIso(210),
      status: 'ACTIVE',
      unitCost: 0.31,
      receiptsTablets: 250,
      salesTablets: 140,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },

    // Sylhet Zindabazar
    {
      batchNumber: 'AMX-26B',
      medicineId: 'MED-AMOX-500',
      branchId: 'BR-SYL-03',
      expiryDate: addDaysIso(280),
      status: 'ACTIVE',
      unitCost: 0.19,
      receiptsTablets: 350,
      salesTablets: 230,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'NAP-27A',
      medicineId: 'MED-PARA-500',
      branchId: 'BR-SYL-03',
      expiryDate: addDaysIso(410),
      status: 'ACTIVE',
      unitCost: 0.04,
      receiptsTablets: 1200,
      salesTablets: 310,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'OMP-26D',
      medicineId: 'MED-OMEP-20',
      branchId: 'BR-SYL-03',
      expiryDate: addDaysIso(195),
      status: 'ACTIVE',
      unitCost: 0.09,
      receiptsTablets: 400,
      salesTablets: 290,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'ATR-26G',
      medicineId: 'MED-ATOR-20',
      branchId: 'BR-SYL-03',
      expiryDate: addDaysIso(72), // Near expiry
      status: 'ACTIVE',
      unitCost: 0.25,
      receiptsTablets: 200,
      salesTablets: 110,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
    {
      batchNumber: 'CET-26H',
      medicineId: 'MED-CETI-10',
      branchId: 'BR-SYL-03',
      expiryDate: addDaysIso(350),
      status: 'ACTIVE',
      unitCost: 0.05,
      receiptsTablets: 400,
      salesTablets: 90,
      transfersInTablets: 0,
      transfersOutTablets: 0,
      adjustmentsTablets: 0,
    },
  ];

  // Seed 1 active transfer in-transit to Dhaka so Transfers tab is immediately interactive
  const transfers: TransferRecord[] = [
    {
      transferId: 'TRF-2026-101',
      fromBranchId: 'BR-CTG-02',
      toBranchId: 'BR-DHK-01',
      medicineId: 'MED-CIPR-500',
      batchNumber: 'CIP-26K',
      expiryDate: addDaysIso(210),
      unitCost: 0.31,
      dispatchedTablets: 50,
      status: 'IN_TRANSIT',
      dispatchedAt: daysAgoIso(1),
      discrepancyTablets: 0,
      discrepancyFlagged: false,
    },
  ];

  // Deduct the dispatched transfer on source batch so invariants match
  const ctgCip = batches.find(
    (b) => b.branchId === 'BR-CTG-02' && b.batchNumber === 'CIP-26K'
  );
  if (ctgCip) {
    ctgCip.transfersOutTablets += 50;
  }

  const thirtyDaySalesByBranchMed: Record<string, number> = {
    'BR-DHK-01::MED-AMOX-500': 420,
    'BR-DHK-01::MED-AZIT-500': 180,
    'BR-DHK-01::MED-PARA-500': 1140,
    'BR-DHK-01::MED-OMEP-20': 680,
    'BR-DHK-01::MED-METF-500': 510,
    'BR-DHK-01::MED-ATOR-20': 210,
    'BR-DHK-01::MED-CETI-10': 270,
    'BR-DHK-01::MED-LOSA-50': 240,
    'BR-DHK-01::MED-CIPR-500': 190,
    'BR-DHK-01::MED-VITD-2000': 150,
    'BR-CTG-02::MED-AMOX-500': 310,
    'BR-CTG-02::MED-AZIT-500': 140,
    'BR-CTG-02::MED-PARA-500': 780,
    'BR-CTG-02::MED-OMEP-20': 410,
    'BR-CTG-02::MED-METF-500': 380,
    'BR-CTG-02::MED-CIPR-500': 220,
    'BR-SYL-03::MED-AMOX-500': 290,
    'BR-SYL-03::MED-PARA-500': 490,
    'BR-SYL-03::MED-OMEP-20': 340,
    'BR-SYL-03::MED-ATOR-20': 160,
    'BR-SYL-03::MED-CETI-10': 120,
  };

  const prescriptionRegister: PrescriptionRegisterEntry[] = [
    {
      entryId: 'RX-REG-1001',
      receiptNumber: 'RCP-DHK-0991',
      branchId: 'BR-DHK-01',
      soldAt: daysAgoIso(2),
      prescriberRegNo: 'BMDC-A-48219',
      patientName: 'Tariq Mahmud',
      prescriptionDate: addDaysIso(-2),
      medicineSummary: 'Moxacil 500 (20 tab), Zimax 500 (6 tab)',
      batchNumbers: ['AMX-26A', 'AZT-26C'],
      totalTablets: 26,
    },
    {
      entryId: 'RX-REG-1002',
      receiptNumber: 'RCP-CTG-0412',
      branchId: 'BR-CTG-02',
      soldAt: daysAgoIso(1),
      prescriberRegNo: 'BMDC-A-31904',
      patientName: 'Nusrat Jahan',
      prescriptionDate: addDaysIso(-1),
      medicineSummary: 'Comet 500 (30 tab)',
      batchNumbers: ['MET-26E'],
      totalTablets: 30,
    },
  ];

  const acknowledgedOpIdsByBranch: Record<string, string[]> = {};
  const branchTelemetry: Record<string, BranchSyncTelemetry> = {};
  for (const br of branches) {
    acknowledgedOpIdsByBranch[br.id] = [];
    branchTelemetry[br.id] = {
      branchId: br.id,
      lastSyncAt: daysAgoIso(0),
      lastServerSeq: 1,
      logicalClock: 10,
      acknowledgedCount: 0,
      pendingOpsReported: 0,
    };
  }

  return {
    serverSeq: 1,
    branches,
    medicines,
    batches,
    recalls: [],
    transfers,
    conflicts: [],
    prescriptionRegister,
    acknowledgedOpIdsByBranch,
    branchTelemetry,
    thirtyDaySalesByBranchMed,
    recentSyncLog: [],
  };
}

export class HeadOfficeStore {
  private dbPath: string;
  private db: HeadOfficeDatabase;

  constructor(dataDir: string = path.resolve(process.cwd(), '.data')) {
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    this.dbPath = path.join(dataDir, 'headoffice.json');
    if (fs.existsSync(this.dbPath)) {
      try {
        const raw = fs.readFileSync(this.dbPath, 'utf-8');
        this.db = JSON.parse(raw) as HeadOfficeDatabase;
      } catch {
        this.db = createSeedDatabase();
        this.persist();
      }
    } else {
      this.db = createSeedDatabase();
      this.persist();
    }
  }

  private persist(): void {
    fs.writeFileSync(this.dbPath, JSON.stringify(this.db, null, 2), 'utf-8');
  }

  public resetToSeed(): HeadOfficeDatabase {
    this.db = createSeedDatabase();
    this.persist();
    return this.db;
  }

  public getDatabase(): HeadOfficeDatabase {
    return this.db;
  }

  public getBranch(branchId: string): BranchInfo | undefined {
    return this.db.branches.find((b) => b.id === branchId);
  }

  public updateMedicinePrice(
    medicineId: string,
    region: Region,
    newPricePerTablet: number
  ): Medicine | null {
    const med = this.db.medicines.find((m) => m.id === medicineId);
    if (!med) return null;
    this.db.serverSeq += 1;
    med.regionalPrices[region] = roundMoney(newPricePerTablet);
    med.updatedAtSeq = this.db.serverSeq;
    this.persist();
    return med;
  }

  public createMedicine(input: Omit<Medicine, 'id' | 'updatedAtSeq'>): Medicine {
    this.db.serverSeq += 1;
    const med: Medicine = {
      ...input,
      id: `MED-${Date.now().toString(36).toUpperCase()}`,
      updatedAtSeq: this.db.serverSeq,
    };
    this.db.medicines.push(med);
    this.persist();
    return med;
  }

  public initiateRecall(batchNumber: string, reason: string, initiatedBy: string): {
    recall: RecallRecord;
    affectedBranches: number;
  } | null {
    const matchingBatches = this.db.batches.filter((b) => b.batchNumber === batchNumber);
    if (matchingBatches.length === 0) return null;

    const now = new Date().toISOString();
    this.db.serverSeq += 1;

    const recall: RecallRecord = {
      recallId: `RCL-${Date.now().toString(36).toUpperCase()}`,
      batchNumber,
      medicineId: matchingBatches[0].medicineId,
      recalledAt: now,
      reason,
      initiatedBy,
    };
    this.db.recalls.unshift(recall);

    for (const batch of matchingBatches) {
      batch.status = 'RECALLED';
      batch.recalledAt = now;
      batch.recallReason = reason;
    }

    this.persist();
    return {
      recall,
      affectedBranches: new Set(matchingBatches.map((b) => b.branchId)).size,
    };
  }

  public resolveConflict(conflictId: string, resolvedNote: string): ConflictRecord | null {
    const c = this.db.conflicts.find((item) => item.conflictId === conflictId);
    if (!c) return null;
    c.resolved = true;
    c.resolvedNote = resolvedNote;
    this.persist();
    return c;
  }

  public createTransferFromHeadOffice(input: {
    fromBranchId: string;
    toBranchId: string;
    medicineId: string;
    batchNumber: string;
    dispatchedTablets: number;
  }): TransferRecord | { error: string } {
    const srcBatch = this.db.batches.find(
      (b) =>
        b.branchId === input.fromBranchId &&
        b.medicineId === input.medicineId &&
        b.batchNumber === input.batchNumber
    );
    if (!srcBatch) return { error: 'Source batch not found at origin branch.' };
    if (srcBatch.status === 'RECALLED') return { error: 'Cannot transfer a recalled batch.' };

    const onHand = computeBatchOnHand(srcBatch);
    if (onHand < input.dispatchedTablets) {
      return { error: `Insufficient stock at origin branch (${onHand} tab available).` };
    }

    srcBatch.transfersOutTablets += input.dispatchedTablets;
    this.db.serverSeq += 1;

    const transfer: TransferRecord = {
      transferId: `TRF-${Date.now().toString(36).toUpperCase()}`,
      fromBranchId: input.fromBranchId,
      toBranchId: input.toBranchId,
      medicineId: input.medicineId,
      batchNumber: input.batchNumber,
      expiryDate: srcBatch.expiryDate,
      unitCost: srcBatch.unitCost,
      dispatchedTablets: input.dispatchedTablets,
      status: 'IN_TRANSIT',
      dispatchedAt: new Date().toISOString(),
      discrepancyTablets: 0,
      discrepancyFlagged: false,
    };
    this.db.transfers.unshift(transfer);
    this.persist();
    return transfer;
  }

  public receiveTransferAtHeadOffice(
    transferId: string,
    receivedTablets: number
  ): TransferRecord | { error: string } {
    const trf = this.db.transfers.find((t) => t.transferId === transferId);
    if (!trf) return { error: 'Transfer not found.' };
    if (trf.status === 'RECEIVED') return { error: 'Transfer has already been received.' };

    const discrepancy = receivedTablets - trf.dispatchedTablets;
    trf.receivedTablets = receivedTablets;
    trf.status = 'RECEIVED';
    trf.receivedAt = new Date().toISOString();
    trf.discrepancyTablets = discrepancy;
    trf.discrepancyFlagged = discrepancy !== 0;

    let destBatch = this.db.batches.find(
      (b) =>
        b.branchId === trf.toBranchId &&
        b.medicineId === trf.medicineId &&
        b.batchNumber === trf.batchNumber
    );
    if (!destBatch) {
      destBatch = {
        batchNumber: trf.batchNumber,
        medicineId: trf.medicineId,
        branchId: trf.toBranchId,
        expiryDate: trf.expiryDate,
        status: 'ACTIVE',
        unitCost: trf.unitCost,
        receiptsTablets: 0,
        salesTablets: 0,
        transfersInTablets: 0,
        transfersOutTablets: 0,
        adjustmentsTablets: 0,
      };
      this.db.batches.push(destBatch);
    }
    destBatch.transfersInTablets += receivedTablets;

    if (discrepancy !== 0) {
      this.db.conflicts.unshift({
        conflictId: `CNF-${Date.now().toString(36).toUpperCase()}-TRF`,
        branchId: trf.toBranchId,
        opId: trf.transferId,
        type: 'TRANSFER_DISCREPANCY',
        severity: 'WARNING',
        medicineId: trf.medicineId,
        batchNumber: trf.batchNumber,
        detectedAt: new Date().toISOString(),
        summary: `Transfer ${trf.transferId} dispatched ${trf.dispatchedTablets} tab, received ${receivedTablets} tab (delta ${discrepancy > 0 ? '+' : ''}${discrepancy}).`,
        resolved: false,
      });
    }

    this.db.serverSeq += 1;
    this.persist();
    return trf;
  }

  private findOrCreateBatch(
    branchId: string,
    medicineId: string,
    batchNumber: string,
    expiryDate: string,
    unitCost: number
  ): BatchStock {
    let batch = this.db.batches.find(
      (b) =>
        b.branchId === branchId &&
        b.medicineId === medicineId &&
        b.batchNumber === batchNumber
    );
    if (!batch) {
      const recall = this.db.recalls.find((r) => r.batchNumber === batchNumber);
      batch = {
        batchNumber,
        medicineId,
        branchId,
        expiryDate,
        status: recall ? 'RECALLED' : 'ACTIVE',
        unitCost,
        receiptsTablets: 0,
        salesTablets: 0,
        transfersInTablets: 0,
        transfersOutTablets: 0,
        adjustmentsTablets: 0,
        recalledAt: recall?.recalledAt,
        recallReason: recall?.reason,
      };
      this.db.batches.push(batch);
    }
    return batch;
  }

  public processSyncPush(
    branchId: string,
    operations: OperationCommand[],
    reportedLogicalClock: number,
    pendingRemaining: number
  ): {
    acknowledgedOpIds: string[];
    newlyAccepted: number;
    duplicatesSkipped: number;
    conflictsDetected: ConflictRecord[];
    serverSeq: number;
  } {
    const branch = this.getBranch(branchId);
    if (!branch) {
      throw new Error(`Unknown branchId: ${branchId}`);
    }

    if (!this.db.acknowledgedOpIdsByBranch[branchId]) {
      this.db.acknowledgedOpIdsByBranch[branchId] = [];
    }
    const ackSet = new Set(this.db.acknowledgedOpIdsByBranch[branchId]);

    // Sort deterministically by logicalClock then createdAt
    const orderedOps = [...operations].sort((a, b) => {
      if (a.logicalClock !== b.logicalClock) return a.logicalClock - b.logicalClock;
      return a.createdAt.localeCompare(b.createdAt);
    });

    const newlyAcked: string[] = [];
    let newlyAccepted = 0;
    let duplicatesSkipped = 0;
    const conflictsDetected: ConflictRecord[] = [];

    for (const op of orderedOps) {
      if (ackSet.has(op.opId)) {
        duplicatesSkipped += 1;
        newlyAcked.push(op.opId);
        continue;
      }

      if (op.type === 'SALE') {
        const p = op.payload as SalePayload;
        let hasRxItem = false;
        const rxMedNames: string[] = [];
        const rxBatches: string[] = [];
        let rxTablets = 0;

        for (const item of p.items) {
          const med = this.db.medicines.find((m) => m.id === item.medicineId);
          const batch = this.findOrCreateBatch(
            branchId,
            item.medicineId,
            item.batchNumber,
            item.expiryDate,
            med ? roundMoney(med.regionalPrices[branch.region] * 0.6) : 0.1
          );
          batch.salesTablets += item.tabletsCount;

          // Update 30-day velocity
          const velKey = `${branchId}::${item.medicineId}`;
          this.db.thirtyDaySalesByBranchMed[velKey] =
            (this.db.thirtyDaySalesByBranchMed[velKey] ?? 0) + item.tabletsCount;

          if (item.prescriptionOnly) {
            hasRxItem = true;
            rxMedNames.push(`${item.brandName} (${item.tabletsCount} tab)`);
            rxBatches.push(item.batchNumber);
            rxTablets += item.tabletsCount;
          }

          // Conflict Rule 1: Stale price sale
          if (med) {
            const centralPrice = med.regionalPrices[branch.region];
            if (Math.abs(item.unitPricePerTablet - centralPrice) > 0.001) {
              const variance = roundMoney(
                (centralPrice - item.unitPricePerTablet) * item.tabletsCount
              );
              const c: ConflictRecord = {
                conflictId: `CNF-${op.opId.slice(-6)}-${item.batchNumber}`,
                branchId,
                opId: op.opId,
                type: 'PRICE_VARIANCE',
                severity: 'WARNING',
                medicineId: item.medicineId,
                batchNumber: item.batchNumber,
                detectedAt: new Date().toISOString(),
                summary: `Sold ${item.tabletsCount} tab of ${item.brandName} at $${item.unitPricePerTablet.toFixed(2)}/tab while central price was $${centralPrice.toFixed(2)}/tab. Sale stands.`,
                financialImpact: variance,
                resolved: false,
              };
              this.db.conflicts.unshift(c);
              conflictsDetected.push(c);
            }
          }

          // Conflict Rule 2: Negative stock after sync -> auto-create count task
          const onHandAfter = computeBatchOnHand(batch);
          if (onHandAfter < 0) {
            const c: ConflictRecord = {
              conflictId: `CNF-NEG-${op.opId.slice(-6)}-${item.batchNumber}`,
              branchId,
              opId: op.opId,
              type: 'NEGATIVE_STOCK_COUNT_TASK',
              severity: 'CRITICAL',
              medicineId: item.medicineId,
              batchNumber: item.batchNumber,
              detectedAt: new Date().toISOString(),
              summary: `Stock for batch ${item.batchNumber} went negative (${onHandAfter} tab) after sync. Physical count task created.`,
              resolved: false,
            };
            this.db.conflicts.unshift(c);
            conflictsDetected.push(c);
          }

          // Conflict Rule 3: Post-recall offline sale
          const recall = this.db.recalls.find((r) => r.batchNumber === item.batchNumber);
          if (recall && p.soldAt >= recall.recalledAt) {
            const c: ConflictRecord = {
              conflictId: `CNF-RCL-${op.opId.slice(-6)}-${item.batchNumber}`,
              branchId,
              opId: op.opId,
              type: 'POST_RECALL_SALE',
              severity: 'CRITICAL',
              medicineId: item.medicineId,
              batchNumber: item.batchNumber,
              detectedAt: new Date().toISOString(),
              summary: `Sold ${item.tabletsCount} tab of recalled batch ${item.batchNumber} offline after recall timestamp (${recall.recalledAt.slice(0, 16).replace('T', ' ')}).`,
              resolved: false,
            };
            this.db.conflicts.unshift(c);
            conflictsDetected.push(c);
          }
        }

        if (hasRxItem && p.prescription) {
          this.db.prescriptionRegister.unshift({
            entryId: `RX-${op.opId.slice(-8).toUpperCase()}`,
            receiptNumber: p.receiptNumber,
            branchId,
            soldAt: p.soldAt,
            prescriberRegNo: p.prescription.prescriberRegNo,
            patientName: p.prescription.patientName,
            prescriptionDate: p.prescription.prescriptionDate,
            medicineSummary: rxMedNames.join(', '),
            batchNumbers: Array.from(new Set(rxBatches)),
            totalTablets: rxTablets,
          });
        }
      } else if (op.type === 'RETURN') {
        const p = op.payload as ReturnPayload;
        const batch = this.findOrCreateBatch(branchId, p.medicineId, p.batchNumber, addDaysIso(180), 0.1);
        batch.adjustmentsTablets += p.tabletsReturned;
      } else if (op.type === 'STOCK_RECEIVE') {
        const p = op.payload as StockReceivePayload;
        const batch = this.findOrCreateBatch(
          branchId,
          p.medicineId,
          p.batchNumber,
          p.expiryDate,
          p.unitCost
        );
        batch.receiptsTablets += p.tabletsReceived;
      } else if (op.type === 'STOCK_COUNT') {
        const p = op.payload as StockCountPayload;
        const batch = this.findOrCreateBatch(branchId, p.medicineId, p.batchNumber, addDaysIso(180), 0.1);
        batch.adjustmentsTablets += p.deltaTablets;
        if (computeBatchOnHand(batch) >= 0) {
          for (const c of this.db.conflicts) {
            if (
              !c.resolved &&
              c.type === 'NEGATIVE_STOCK_COUNT_TASK' &&
              c.branchId === branchId &&
              c.batchNumber === p.batchNumber
            ) {
              c.resolved = true;
              c.resolvedNote = `Resolved via branch stock count (${p.countedTablets} tab).`;
            }
          }
        }
      } else if (op.type === 'TRANSFER_DISPATCH') {
        const p = op.payload as TransferDispatchPayload;
        const batch = this.findOrCreateBatch(
          branchId,
          p.medicineId,
          p.batchNumber,
          p.expiryDate,
          p.unitCost
        );
        batch.transfersOutTablets += p.tabletsDispatched;
        this.db.transfers.unshift({
          transferId: p.transferId,
          fromBranchId: branchId,
          toBranchId: p.toBranchId,
          medicineId: p.medicineId,
          batchNumber: p.batchNumber,
          expiryDate: p.expiryDate,
          unitCost: p.unitCost,
          dispatchedTablets: p.tabletsDispatched,
          status: 'IN_TRANSIT',
          dispatchedAt: op.createdAt,
          discrepancyTablets: 0,
          discrepancyFlagged: false,
        });
      } else if (op.type === 'TRANSFER_RECEIVE') {
        const p = op.payload as TransferReceivePayload;
        const batch = this.findOrCreateBatch(
          branchId,
          p.medicineId,
          p.batchNumber,
          p.expiryDate,
          p.unitCost
        );
        batch.transfersInTablets += p.receivedTablets;
        const trf = this.db.transfers.find((t) => t.transferId === p.transferId);
        const discrepancy = p.receivedTablets - p.expectedTablets;
        if (trf) {
          trf.receivedTablets = p.receivedTablets;
          trf.status = 'RECEIVED';
          trf.receivedAt = op.createdAt;
          trf.discrepancyTablets = discrepancy;
          trf.discrepancyFlagged = discrepancy !== 0;
        }
        if (discrepancy !== 0) {
          const c: ConflictRecord = {
            conflictId: `CNF-TRF-${op.opId.slice(-6)}`,
            branchId,
            opId: op.opId,
            type: 'TRANSFER_DISCREPANCY',
            severity: 'WARNING',
            medicineId: p.medicineId,
            batchNumber: p.batchNumber,
            detectedAt: new Date().toISOString(),
            summary: `Transfer ${p.transferId} expected ${p.expectedTablets} tab, received ${p.receivedTablets} tab (${discrepancy > 0 ? '+' : ''}${discrepancy} tab).`,
            resolved: false,
          };
          this.db.conflicts.unshift(c);
          conflictsDetected.push(c);
        }
      }

      ackSet.add(op.opId);
      this.db.acknowledgedOpIdsByBranch[branchId].push(op.opId);
      newlyAcked.push(op.opId);
      newlyAccepted += 1;
    }

    // Keep acknowledged set bounded cleanly if huge (retain last 10,000 IDs for memory safety, or full in demo)
    if (this.db.acknowledgedOpIdsByBranch[branchId].length > 20000) {
      this.db.acknowledgedOpIdsByBranch[branchId] =
        this.db.acknowledgedOpIdsByBranch[branchId].slice(-15000);
    }

    this.db.serverSeq += 1;
    const now = new Date().toISOString();

    this.db.branchTelemetry[branchId] = {
      branchId,
      lastSyncAt: now,
      lastServerSeq: this.db.serverSeq,
      logicalClock: Math.max(
        this.db.branchTelemetry[branchId]?.logicalClock ?? 0,
        reportedLogicalClock
      ),
      acknowledgedCount: this.db.acknowledgedOpIdsByBranch[branchId].length,
      pendingOpsReported: pendingRemaining,
    };

    if (newlyAccepted > 0 || duplicatesSkipped > 0) {
      this.db.recentSyncLog.unshift({
        id: `SYN-${Date.now().toString(36)}`,
        branchId,
        syncedAt: now,
        opsAccepted: newlyAccepted,
        opsDuplicate: duplicatesSkipped,
        conflictsDetected: conflictsDetected.length,
      });
      this.db.recentSyncLog = this.db.recentSyncLog.slice(0, 40);
    }

    this.persist();

    return {
      acknowledgedOpIds: newlyAcked,
      newlyAccepted,
      duplicatesSkipped,
      conflictsDetected,
      serverSeq: this.db.serverSeq,
    };
  }

  public getDashboardSummary() {
    const now = new Date();
    let totalOnHandTablets = 0;
    let expiring90DaysTablets = 0;
    let expiring90DaysValue = 0;
    let expiredTablets = 0;

    const expiringBatches: Array<
      BatchStock & { onHandTablets: number; daysLeft: number; stockValue: number }
    > = [];

    for (const batch of this.db.batches) {
      const onHand = computeBatchOnHand(batch);
      if (onHand <= 0) continue;
      totalOnHandTablets += onHand;
      const daysLeft = daysUntilExpiry(batch.expiryDate, now);
      if (daysLeft < 0) {
        expiredTablets += onHand;
      } else if (daysLeft <= 90 && batch.status !== 'RECALLED') {
        const val = roundMoney(onHand * batch.unitCost);
        expiring90DaysTablets += onHand;
        expiring90DaysValue = roundMoney(expiring90DaysValue + val);
        expiringBatches.push({
          ...batch,
          onHandTablets: onHand,
          daysLeft,
          stockValue: val,
        });
      }
    }

    expiringBatches.sort((a, b) => a.daysLeft - b.daysLeft);

    const reorderSuggestions = [];
    for (const branch of this.db.branches) {
      for (const med of this.db.medicines) {
        const branchBatches = this.db.batches.filter(
          (b) => b.branchId === branch.id && b.medicineId === med.id && b.status === 'ACTIVE' && daysUntilExpiry(b.expiryDate, now) >= 0
        );
        const onHand = branchBatches.reduce((sum, b) => sum + Math.max(0, computeBatchOnHand(b)), 0);
        const sales30 = this.db.thirtyDaySalesByBranchMed[`${branch.id}::${med.id}`] ?? 0;
        const suggestion = computeReorderSuggestion(branch.id, med, sales30, onHand);
        if (suggestion.status === 'REORDER_NOW' || sales30 > 0) {
          reorderSuggestions.push(suggestion);
        }
      }
    }

    const recallReports = this.db.recalls.map((recall) => {
      const perBranch = this.db.branches.map((br) => {
        const batches = this.db.batches.filter(
          (b) => b.branchId === br.id && b.batchNumber === recall.batchNumber
        );
        const onHand = batches.reduce((s, b) => s + Math.max(0, computeBatchOnHand(b)), 0);
        const postRecallConflicts = this.db.conflicts.filter(
          (c) =>
            c.branchId === br.id &&
            c.batchNumber === recall.batchNumber &&
            c.type === 'POST_RECALL_SALE'
        );
        return {
          branchId: br.id,
          branchName: br.name,
          quantityOnHandTablets: onHand,
          postRecallIncidents: postRecallConflicts.length,
        };
      });
      return {
        recall,
        perBranch,
      };
    });

    return {
      serverSeq: this.db.serverSeq,
      totalOnHandTablets,
      expiring90DaysTablets,
      expiring90DaysValue,
      expiredTablets,
      openConflictsCount: this.db.conflicts.filter((c) => !c.resolved).length,
      activeRecallsCount: this.db.recalls.length,
      inTransitTransfersCount: this.db.transfers.filter((t) => t.status === 'IN_TRANSIT').length,
      expiringBatches,
      reorderSuggestions,
      recallReports,
      branchTelemetry: Object.values(this.db.branchTelemetry),
      recentSyncLog: this.db.recentSyncLog,
    };
  }
}
