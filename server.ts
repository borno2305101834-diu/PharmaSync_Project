import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { HeadOfficeStore } from './src/server/headOfficeStore.ts';
import type { OperationCommand, Region } from './src/shared/domain.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const store = new HeadOfficeStore();

const metrics = {
  totalRequests: 0,
  syncPushCount: 0,
  syncOpsProcessed: 0,
  syncDuplicatesSkipped: 0,
  conflictsFlagged: 0,
  startedAt: new Date().toISOString(),
};

function sendProblem(
  res: Response,
  status: number,
  title: string,
  detail: string,
  instance: string
) {
  res
    .status(status)
    .type('application/problem+json')
    .json({
      type: `https://pharmasync.internal/errors/${status}`,
      title,
      status,
      detail,
      instance,
      timestamp: new Date().toISOString(),
    });
}

function paginate<T>(items: T[], pageRaw?: unknown, sizeRaw?: unknown) {
  const page = Math.max(0, Number(pageRaw ?? 0) || 0);
  const size = Math.min(200, Math.max(1, Number(sizeRaw ?? 50) || 50));
  const start = page * size;
  return {
    content: items.slice(start, start + size),
    page,
    size,
    totalElements: items.length,
    totalPages: Math.max(1, Math.ceil(items.length / size)),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Trace ID & structured JSON request log middleware (C4 Observability)
  app.use((req: Request, res: Response, next: NextFunction) => {
    const traceId =
      (req.headers['x-trace-id'] as string) ||
      `trc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    res.setHeader('x-trace-id', traceId);
    if (req.path.startsWith('/api')) {
      metrics.totalRequests += 1;
    }
    next();
  });

  // Health & Metrics (C4)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'UP',
      service: 'pharmasync-head-office',
      serverSeq: store.getDatabase().serverSeq,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/metrics', (_req, res) => {
    res.json({
      ...metrics,
      serverSeq: store.getDatabase().serverSeq,
      branches: store.getDatabase().branches.length,
      medicines: store.getDatabase().medicines.length,
      batches: store.getDatabase().batches.length,
    });
  });

  // OpenAPI 3.1 Specification (C3)
  app.get('/api/openapi.json', (_req, res) => {
    res.json({
      openapi: '3.1.0',
      info: {
        title: 'PharmaSync Head Office Central Inventory API',
        version: '1.0.0',
        description:
          'Idempotent offline-first branch sync, FEFO batch inventory, recall propagation, transfer tracking, and prescription register.',
      },
      paths: {
        '/api/health': { get: { summary: 'Readiness & liveness health probe' } },
        '/api/metrics': { get: { summary: 'Service counters and inventory totals' } },
        '/api/sync/push': {
          post: { summary: 'Idempotent batch operation push from offline branch POS' },
        },
        '/api/sync/pull': {
          get: { summary: 'Delta pull for catalogue, regional prices, recalls, and transfers' },
        },
        '/api/dashboard': {
          get: { summary: 'Head office analytics, 90-day expiry value, and reorder suggestions' },
        },
        '/api/medicines': {
          get: { summary: 'Paginated medicine catalogue with regional prices' },
          post: { summary: 'Add medicine to central catalogue' },
        },
        '/api/medicines/{id}/price': {
          patch: { summary: 'Update regional price per tablet and increment serverSeq' },
        },
        '/api/batches': { get: { summary: 'Paginated batch stock ledger across branches' } },
        '/api/recalls': { post: { summary: 'Mark batch recalled and generate branch impact report' } },
        '/api/transfers': {
          get: { summary: 'List branch-to-branch transfers' },
          post: { summary: 'Dispatch branch-to-branch transfer' },
        },
        '/api/transfers/{id}/receive': {
          post: { summary: 'Receive transfer and flag quantity discrepancies' },
        },
        '/api/conflicts': { get: { summary: 'List deterministic sync conflicts & count tasks' } },
        '/api/conflicts/{id}/resolve': { post: { summary: 'Mark conflict or count task resolved' } },
        '/api/prescriptions': { get: { summary: 'Paginated prescription-only sales register' } },
      },
    });
  });

  // Downloadable Spring Boot Multi-Module Archive
  app.get('/api/download-springboot', (req, res) => {
    const zipPath = path.resolve(__dirname, '.data', 'pharmasync-springboot.zip');
    if (!fs.existsSync(zipPath)) {
      return sendProblem(
        res,
        404,
        'Archive Not Found',
        'Spring Boot archive has not been generated.',
        req.originalUrl
      );
    }
    res.download(zipPath, 'PharmaSync.zip');
  });

  // Uncompressed file tree export for browser Save-to-Folder & Code Viewer
  app.get('/api/springboot-files', (_req, res) => {
    const baseDir = path.resolve(__dirname, 'PharmaSync');
    if (!fs.existsSync(baseDir)) {
      return res.json({ files: [] });
    }
    const collected: Array<{ path: string; content: string }> = [];
    const walk = (dir: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else {
          const rel = path.relative(__dirname, full).replace(/\\/g, '/');
          collected.push({
            path: rel,
            content: fs.readFileSync(full, 'utf-8'),
          });
        }
      }
    };
    walk(baseDir);
    collected.sort((a, b) => a.path.localeCompare(b.path));
    res.json({ files: collected });
  });

  // Full Head Office state snapshot
  app.get('/api/bootstrap', (_req, res) => {
    const db = store.getDatabase();
    res.json({
      serverSeq: db.serverSeq,
      branches: db.branches,
      medicines: db.medicines,
      batches: db.batches,
      recalls: db.recalls,
      transfers: db.transfers,
      conflicts: db.conflicts,
      prescriptionRegister: db.prescriptionRegister,
      dashboard: store.getDashboardSummary(),
    });
  });

  // Idempotent Sync Push (FR4, QA1, QA2, QA5)
  app.post('/api/sync/push', (req, res) => {
    const { branchId, operations, reportedLogicalClock, pendingRemaining } = req.body as {
      branchId?: string;
      operations?: OperationCommand[];
      reportedLogicalClock?: number;
      pendingRemaining?: number;
    };

    if (!branchId || !store.getBranch(branchId)) {
      return sendProblem(
        res,
        400,
        'Invalid Branch Identifier',
        `Branch '${branchId ?? ''}' is not registered in Head Office.`,
        req.originalUrl
      );
    }
    if (!Array.isArray(operations)) {
      return sendProblem(
        res,
        400,
        'Invalid Sync Payload',
        'Field "operations" must be an array of OperationCommand records.',
        req.originalUrl
      );
    }

    try {
      const result = store.processSyncPush(
        branchId,
        operations,
        Number(reportedLogicalClock ?? 0),
        Number(pendingRemaining ?? 0)
      );
      metrics.syncPushCount += 1;
      metrics.syncOpsProcessed += result.newlyAccepted;
      metrics.syncDuplicatesSkipped += result.duplicatesSkipped;
      metrics.conflictsFlagged += result.conflictsDetected.length;
      return res.json(result);
    } catch (err) {
      return sendProblem(
        res,
        500,
        'Sync Processing Error',
        err instanceof Error ? err.message : 'Unexpected sync failure',
        req.originalUrl
      );
    }
  });

  // Delta Sync Pull (FR4, FR7)
  app.get('/api/sync/pull', (req, res) => {
    const branchId = String(req.query.branchId ?? '');
    if (!branchId || !store.getBranch(branchId)) {
      return sendProblem(
        res,
        400,
        'Invalid Branch Identifier',
        `Branch '${branchId}' not found.`,
        req.originalUrl
      );
    }
    const db = store.getDatabase();
    const branchBatches = db.batches.filter((b) => b.branchId === branchId);
    const incomingTransfers = db.transfers.filter(
      (t) => t.toBranchId === branchId && t.status === 'IN_TRANSIT'
    );

    res.json({
      serverSeq: db.serverSeq,
      medicines: db.medicines,
      recalls: db.recalls,
      branchBatches,
      incomingTransfers,
      conflicts: db.conflicts.filter((c) => c.branchId === branchId && !c.resolved),
    });
  });

  app.get('/api/dashboard', (_req, res) => {
    res.json(store.getDashboardSummary());
  });

  // Catalogue & Regional Prices (FR1)
  app.get('/api/medicines', (req, res) => {
    const db = store.getDatabase();
    res.json(paginate(db.medicines, req.query.page, req.query.size));
  });

  app.post('/api/medicines', (req, res) => {
    const body = req.body;
    if (!body?.brandName || !body?.genericName || !body?.barcode) {
      return sendProblem(
        res,
        400,
        'Validation Failed',
        'brandName, genericName, and barcode are required.',
        req.originalUrl
      );
    }
    const created = store.createMedicine({
      barcode: String(body.barcode),
      genericName: String(body.genericName),
      brandName: String(body.brandName),
      strength: String(body.strength || '500mg'),
      form: body.form || 'Tablet',
      stripsPerBox: Math.max(1, Number(body.stripsPerBox || 10)),
      tabletsPerStrip: Math.max(1, Number(body.tabletsPerStrip || 10)),
      prescriptionOnly: Boolean(body.prescriptionOnly),
      supplierLeadTimeDays: Math.max(1, Number(body.supplierLeadTimeDays || 5)),
      safetyStockTablets: Math.max(10, Number(body.safetyStockTablets || 100)),
      regionalPrices: body.regionalPrices || {
        'Dhaka Metro': 0.2,
        Chattogram: 0.21,
        Sylhet: 0.22,
      },
    });
    res.status(201).json(created);
  });

  app.patch('/api/medicines/:id/price', (req, res) => {
    const { region, newPricePerTablet } = req.body as {
      region?: Region;
      newPricePerTablet?: number;
    };
    if (!region || typeof newPricePerTablet !== 'number' || newPricePerTablet <= 0) {
      return sendProblem(
        res,
        400,
        'Invalid Price Update',
        'A valid region and positive newPricePerTablet are required.',
        req.originalUrl
      );
    }
    const updated = store.updateMedicinePrice(req.params.id, region, newPricePerTablet);
    if (!updated) {
      return sendProblem(
        res,
        404,
        'Medicine Not Found',
        `Medicine '${req.params.id}' does not exist.`,
        req.originalUrl
      );
    }
    res.json(updated);
  });

  // Batches (FR2)
  app.get('/api/batches', (req, res) => {
    const db = store.getDatabase();
    const branchId = req.query.branchId ? String(req.query.branchId) : null;
    const filtered = branchId ? db.batches.filter((b) => b.branchId === branchId) : db.batches;
    res.json(paginate(filtered, req.query.page, req.query.size));
  });

  // Recalls (FR7)
  app.post('/api/recalls', (req, res) => {
    const { batchNumber, reason, initiatedBy } = req.body as {
      batchNumber?: string;
      reason?: string;
      initiatedBy?: string;
    };
    if (!batchNumber || !reason) {
      return sendProblem(
        res,
        400,
        'Validation Failed',
        'batchNumber and reason are required to issue a recall.',
        req.originalUrl
      );
    }
    const result = store.initiateRecall(
      batchNumber,
      reason,
      initiatedBy || 'Head Office QA Director'
    );
    if (!result) {
      return sendProblem(
        res,
        404,
        'Batch Not Found',
        `No branch inventory records found for batch '${batchNumber}'.`,
        req.originalUrl
      );
    }
    res.status(201).json(result);
  });

  // Transfers (FR6)
  app.get('/api/transfers', (req, res) => {
    res.json(paginate(store.getDatabase().transfers, req.query.page, req.query.size));
  });

  app.post('/api/transfers', (req, res) => {
    const { fromBranchId, toBranchId, medicineId, batchNumber, dispatchedTablets } = req.body;
    if (!fromBranchId || !toBranchId || fromBranchId === toBranchId) {
      return sendProblem(
        res,
        400,
        'Invalid Transfer Route',
        'Origin and destination branches must be distinct.',
        req.originalUrl
      );
    }
    const result = store.createTransferFromHeadOffice({
      fromBranchId,
      toBranchId,
      medicineId,
      batchNumber,
      dispatchedTablets: Number(dispatchedTablets),
    });
    if ('error' in result) {
      return sendProblem(res, 422, 'Transfer Rejected', result.error, req.originalUrl);
    }
    res.status(201).json(result);
  });

  app.post('/api/transfers/:id/receive', (req, res) => {
    const receivedTablets = Number(req.body?.receivedTablets);
    if (Number.isNaN(receivedTablets) || receivedTablets < 0) {
      return sendProblem(
        res,
        400,
        'Invalid Received Quantity',
        'receivedTablets must be a non-negative integer.',
        req.originalUrl
      );
    }
    const result = store.receiveTransferAtHeadOffice(req.params.id, receivedTablets);
    if ('error' in result) {
      return sendProblem(res, 422, 'Transfer Receipt Error', result.error, req.originalUrl);
    }
    res.json(result);
  });

  // Conflicts (FR5)
  app.get('/api/conflicts', (req, res) => {
    res.json(paginate(store.getDatabase().conflicts, req.query.page, req.query.size));
  });

  app.post('/api/conflicts/:id/resolve', (req, res) => {
    const resolved = store.resolveConflict(
      req.params.id,
      String(req.body?.resolvedNote || 'Reviewed and reconciled by Head Office.')
    );
    if (!resolved) {
      return sendProblem(res, 404, 'Conflict Not Found', 'Invalid conflictId.', req.originalUrl);
    }
    res.json(resolved);
  });

  // Prescription Register (FR8)
  app.get('/api/prescriptions', (req, res) => {
    res.json(paginate(store.getDatabase().prescriptionRegister, req.query.page, req.query.size));
  });

  // Reset database to clean seed for benchmark/chaos verification
  app.post('/api/admin/reset', (_req, res) => {
    const db = store.resetToSeed();
    res.json({ status: 'reset', serverSeq: db.serverSeq });
  });

  // Vite Dev Middleware or Static Production Build
  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PharmaSync server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PharmaSync server:', err);
  process.exit(1);
});
