import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Database,
  Download,
  Menu,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  type BranchLocalDatabase,
  type CartRequestItem,
  type SyncRunResult,
  clearAllBranchStorage,
  executeLocalReturn,
  executeLocalSale,
  executeLocalStockCount,
  executeLocalStockReceive,
  generateOfflineSalesBurst,
  initBranchDbFromBootstrap,
  loadBranchDb,
  syncBranchWithHeadOffice,
} from './client/branchStore.ts';
import { ArchitectureView } from './components/ArchitectureView.tsx';
import { BranchPosView } from './components/BranchPosView.tsx';
import { CatalogueView } from './components/CatalogueView.tsx';
import { ConflictsRxView } from './components/ConflictsRxView.tsx';
import {
  type HeadOfficeDashboardData,
  HeadOfficeView,
} from './components/HeadOfficeView.tsx';
import { OutboxSyncView } from './components/OutboxSyncView.tsx';
import { ReceiptModal } from './components/ReceiptModal.tsx';
import { TransfersRecallsView } from './components/TransfersRecallsView.tsx';
import {
  type BatchStock,
  type BranchInfo,
  type ConflictRecord,
  type Medicine,
  type PrescriptionRecord,
  type PrescriptionRegisterEntry,
  type RecallRecord,
  type Region,
  type SalePayload,
  type StockReceivePayload,
  type TransferRecord,
  computeBatchOnHand,
} from './shared/domain.ts';

type NavSection = 'pos' | 'headoffice' | 'sync';
type HeadOfficeTab = 'overview' | 'catalogue' | 'transfers' | 'conflicts';
type SyncTab = 'outbox' | 'architecture';

interface BootstrapPayload {
  serverSeq: number;
  branches: BranchInfo[];
  medicines: Medicine[];
  batches: BatchStock[];
  recalls: RecallRecord[];
  transfers: TransferRecord[];
  conflicts: ConflictRecord[];
  prescriptionRegister: PrescriptionRegisterEntry[];
  dashboard: HeadOfficeDashboardData & {
    recallReports: Array<{
      recall: RecallRecord;
      perBranch: Array<{
        branchId: string;
        branchName: string;
        quantityOnHandTablets: number;
        postRecallIncidents: number;
      }>;
    }>;
  };
}

export default function App() {
  const [section, setSection] = useState<NavSection>('pos');
  const [hoTab, setHoTab] = useState<HeadOfficeTab>('overview');
  const [syncTab, setSyncTab] = useState<SyncTab>('outbox');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [headOffice, setHeadOffice] = useState<BootstrapPayload | null>(null);
  const [activeBranchId, setActiveBranchId] = useState<string>('BR-DHK-01');
  const [branchDb, setBranchDb] = useState<BranchLocalDatabase | null>(null);

  // Offline & Sync Simulation State
  const [isOffline, setIsOffline] = useState(false);
  const [throttle256kbps, setThrottle256kbps] = useState(false);
  const [simulateMidCut, setSimulateMidCut] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);
  const [lastSyncResult, setLastSyncResult] = useState<SyncRunResult | null>(null);

  // Receipt Modal State
  const [modalReceipt, setModalReceipt] = useState<SalePayload | null>(null);
  const [modalCheckoutMs, setModalCheckoutMs] = useState<number | null>(null);

  const fetchBootstrap = useCallback(async (preferredBranchId?: string) => {
    try {
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error(`Head Office API returned ${res.status}`);
      const data = (await res.json()) as BootstrapPayload;
      setHeadOffice(data);

      const targetBranchId = preferredBranchId ?? 'BR-DHK-01';
      const branch =
        data.branches.find((b) => b.id === targetBranchId) ?? data.branches[0];
      if (branch) {
        const local = initBranchDbFromBootstrap(
          branch,
          data.medicines,
          data.batches,
          data.recalls,
          data.serverSeq
        );
        setBranchDb(local);
      }
      setLoadError(null);
    } catch (err) {
      // Offline fallback: boot from localStorage if cached
      const cached = loadBranchDb(preferredBranchId ?? 'BR-DHK-01');
      if (cached) {
        setBranchDb(cached);
        setIsOffline(true);
        setLoadError(null);
      } else {
        setLoadError(
          err instanceof Error ? err.message : 'Unable to connect to Head Office.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBootstrap(activeBranchId);
  }, []);

  const handleSwitchBranch = (nextBranchId: string) => {
    setActiveBranchId(nextBranchId);
    setSyncBanner(null);
    if (!headOffice) return;
    const br = headOffice.branches.find((b) => b.id === nextBranchId);
    if (!br) return;
    const local = initBranchDbFromBootstrap(
      br,
      headOffice.medicines,
      headOffice.batches,
      headOffice.recalls,
      headOffice.serverSeq
    );
    setBranchDb(local);
  };

  const handleCheckout = (
    cart: CartRequestItem[],
    prescription?: PrescriptionRecord
  ) => {
    if (!branchDb) throw new Error('Branch store unavailable.');
    const result = executeLocalSale(branchDb, cart, prescription);
    setBranchDb(result.updatedDb);
    return { receipt: result.receipt, elapsedMs: result.elapsedMs };
  };

  const handleReturn = (input: {
    originalReceiptNumber: string;
    medicineId: string;
    batchNumber: string;
    tabletsReturned: number;
    reason: string;
  }) => {
    if (!branchDb) return;
    const { updatedDb } = executeLocalReturn(branchDb, input);
    setBranchDb(updatedDb);
  };

  const handleReceiveStock = (input: StockReceivePayload) => {
    if (!branchDb) return;
    const { updatedDb } = executeLocalStockReceive(branchDb, input);
    setBranchDb(updatedDb);
  };

  const handleStockCount = (input: {
    medicineId: string;
    batchNumber: string;
    countedTablets: number;
    notes: string;
  }) => {
    if (!branchDb) return;
    const { updatedDb } = executeLocalStockCount(branchDb, input);
    setBranchDb(updatedDb);
  };

  const handleRunSync = async () => {
    if (!branchDb || isOffline || syncing) return;
    setSyncing(true);
    setSyncBanner(null);
    try {
      const result = await syncBranchWithHeadOffice(branchDb, {
        chunkSize: 200,
        throttle256kbps,
        simulateMidSyncCut: simulateMidCut,
      });
      setBranchDb(result.updatedDb);
      setLastSyncResult(result);
      await fetchBootstrap(branchDb.branch.id);
      if (result.abortedHalfway) {
        setSyncBanner(
          `Connection cut mid-sync after ${result.opsAccepted} operations. Checkpoint saved (${result.updatedDb.pendingOutbox.length} remaining). Click Sync Now to resume without duplicates.`
        );
      } else {
        setSyncBanner(
          `Synced ${result.opsAccepted} operation(s) in ${result.elapsedMs} ms (${result.conflictsDetected.length} conflict(s) flagged).`
        );
      }
    } catch (err) {
      setSyncBanner(err instanceof Error ? err.message : 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const handleOfflineBurst = (count: number) => {
    if (!branchDb) return;
    const res = generateOfflineSalesBurst(branchDb, count);
    setBranchDb(res.updatedDb);
  };

  const handleVerifyConvergence = async () => {
    const res = await fetch('/api/bootstrap');
    const latest = (await res.json()) as BootstrapPayload;
    setHeadOffice(latest);

    const mismatches: string[] = [];
    let invariantPassed = true;
    let batchesChecked = 0;

    for (const b of latest.batches) {
      batchesChecked += 1;
      const calc =
        b.receiptsTablets -
        b.salesTablets +
        b.transfersInTablets -
        b.transfersOutTablets +
        b.adjustmentsTablets;
      if (computeBatchOnHand(b) !== calc) {
        invariantPassed = false;
        mismatches.push(`Invariant error on ${b.branchId} ${b.batchNumber}`);
      }
    }

    if (branchDb) {
      if (branchDb.pendingOutbox.length > 0) {
        mismatches.push(
          `${branchDb.branch.name} still has ${branchDb.pendingOutbox.length} unsynced ops in outbox.`
        );
      } else {
        for (const lb of branchDb.batches) {
          const hb = latest.batches.find(
            (x) =>
              x.branchId === branchDb.branch.id &&
              x.medicineId === lb.medicineId &&
              x.batchNumber === lb.batchNumber
          );
          const localQty = computeBatchOnHand(lb);
          const serverQty = hb ? computeBatchOnHand(hb) : 0;
          if (localQty !== serverQty) {
            mismatches.push(
              `Batch ${lb.batchNumber}: branch=${localQty} vs headOffice=${serverQty}`
            );
          }
        }
      }
    }

    return {
      converged: mismatches.length === 0,
      batchesChecked,
      invariantPassed,
      mismatches,
    };
  };

  const handleUpdatePrice = async (
    medicineId: string,
    region: Region,
    newPricePerTablet: number
  ) => {
    const res = await fetch(`/api/medicines/${medicineId}/price`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ region, newPricePerTablet }),
    });
    if (!res.ok) throw new Error('Price update failed');
    await fetchBootstrap(activeBranchId);
  };

  const handleCreateMedicine = async (input: Omit<Medicine, 'id' | 'updatedAtSeq'>) => {
    const res = await fetch('/api/medicines', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error('Create medicine failed');
    await fetchBootstrap(activeBranchId);
  };

  const handleCreateTransfer = async (input: {
    fromBranchId: string;
    toBranchId: string;
    medicineId: string;
    batchNumber: string;
    dispatchedTablets: number;
  }) => {
    const res = await fetch('/api/transfers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const p = await res.json().catch(() => ({}));
      throw new Error(p.detail || 'Transfer creation failed');
    }
    await fetchBootstrap(activeBranchId);
  };

  const handleReceiveTransfer = async (transferId: string, receivedTablets: number) => {
    const res = await fetch(`/api/transfers/${transferId}/receive`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ receivedTablets }),
    });
    if (!res.ok) {
      const p = await res.json().catch(() => ({}));
      throw new Error(p.detail || 'Transfer receive failed');
    }
    await fetchBootstrap(activeBranchId);
  };

  const handleInitiateRecall = async (batchNumber: string, reason: string) => {
    const res = await fetch('/api/recalls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ batchNumber, reason }),
    });
    if (!res.ok) {
      const p = await res.json().catch(() => ({}));
      throw new Error(p.detail || 'Recall failed');
    }
    await fetchBootstrap(activeBranchId);
  };

  const handleResolveConflict = async (conflictId: string) => {
    await fetch(`/api/conflicts/${conflictId}/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ resolvedNote: 'Reviewed and reconciled at Head Office' }),
    });
    await fetchBootstrap(activeBranchId);
  };

  const handleResetDemo = async () => {
    const branchIds = headOffice?.branches.map((b) => b.id) ?? [
      'BR-DHK-01',
      'BR-CTG-02',
      'BR-SYL-03',
    ];
    clearAllBranchStorage(branchIds);
    await fetch('/api/admin/reset', { method: 'POST' });
    setLastSyncResult(null);
    setSyncBanner('System reset to clean seed dataset.');
    await fetchBootstrap(activeBranchId);
  };

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof ShoppingBag;
    count?: number;
  }> = [
    { id: 'pos', label: 'Branch POS', icon: ShoppingBag },
    {
      id: 'headoffice',
      label: 'Head Office',
      icon: Building2,
      count: headOffice?.dashboard.openConflictsCount || undefined,
    },
    {
      id: 'sync',
      label: 'Sync & QA',
      icon: Database,
      count: branchDb?.pendingOutbox.length || undefined,
    },
  ];

  const sectionTitle = navItems.find((n) => n.id === section)?.label ?? 'Workspace';

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600 font-medium">Loading PharmaSync workspace...</div>
      </div>
    );
  }

  if (loadError || !branchDb) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md bg-white border border-slate-200 rounded-lg p-6 space-y-3">
          <h1 className="text-base font-semibold text-slate-900">Unable to Initialize Branch</h1>
          <p className="text-xs text-slate-600">{loadError || 'No branch data available.'}</p>
          <button
            type="button"
            onClick={() => fetchBootstrap(activeBranchId)}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 rounded-md"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Sidebar Navigation (Desktop) */}
      <aside className="hidden lg:flex lg:flex-col w-60 bg-white border-r border-slate-200 shrink-0">
        <div className="h-14 px-5 flex items-center border-b border-slate-200">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            PharmaSync
          </span>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-teal-50 text-teal-900 font-semibold'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                  {item.label}
                </span>
                {item.count !== undefined && item.count > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-amber-700">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3 text-xs">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Active Branch Node
            </label>
            <select
              value={activeBranchId}
              onChange={(e) => handleSwitchBranch(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white font-medium text-slate-800"
            >
              {(headOffice?.branches ?? [branchDb.branch]).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleResetDemo}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            Reset Seed Dataset
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('sync');
              setSyncTab('architecture');
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-teal-800 hover:text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors"
          >
            <Download className="w-3 h-3" />
            Export Spring Boot
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-64 bg-white h-full border-r border-slate-200 p-4 flex flex-col justify-between z-50">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-200">
                <span className="font-display text-lg font-bold text-slate-900">PharmaSync</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 text-slate-500"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <nav className="mt-4 space-y-1">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-md ${
                        active ? 'bg-teal-50 text-teal-900 font-semibold' : 'text-slate-600'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4" />
                        {item.label}
                      </span>
                      {item.count !== undefined && item.count > 0 && (
                        <span className="font-mono text-[11px] text-amber-700">{item.count}</span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
            <div className="pt-4 border-t border-slate-200 space-y-2">
              <select
                value={activeBranchId}
                onChange={(e) => handleSwitchBranch(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                {(headOffice?.branches ?? [branchDb.branch]).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Workspace Top Bar */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
              <span className="font-medium text-slate-900">{sectionTitle}</span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{branchDb.branch.name}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsOffline((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                isOffline
                  ? 'bg-amber-50 border-amber-300 text-amber-900'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isOffline ? (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-amber-700" />
                  Offline Mode
                </>
              ) : (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-700" />
                  Link Online
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isOffline || syncing}
              onClick={handleRunSync}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing
                ? 'Syncing...'
                : branchDb.pendingOutbox.length > 0
                ? `Sync Now (${branchDb.pendingOutbox.length})`
                : 'Sync Now'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1400px] w-full mx-auto space-y-4">
          {syncBanner && (
            <div className="flex items-center justify-between gap-4 px-4 py-2.5 bg-slate-900 text-white rounded-md text-xs">
              <span>{syncBanner}</span>
              <button
                type="button"
                onClick={() => setSyncBanner(null)}
                className="text-slate-300 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}

          {section === 'pos' && (
            <BranchPosView
              branchDb={branchDb}
              isOffline={isOffline}
              onCheckout={handleCheckout}
              onReturn={handleReturn}
              onReceiveStock={handleReceiveStock}
              onStockCount={handleStockCount}
              onOpenReceipt={(receipt, ms) => {
                setModalReceipt(receipt);
                setModalCheckoutMs(ms);
              }}
            />
          )}

          {section === 'sync' && (
            <div className="space-y-6">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setSyncTab('outbox')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    syncTab === 'outbox'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Outbox & Simulator
                </button>
                <button
                  type="button"
                  onClick={() => setSyncTab('architecture')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    syncTab === 'architecture'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Architecture & API
                </button>
              </div>

              {syncTab === 'outbox' && (
                <OutboxSyncView
                  branchDb={branchDb}
                  isOffline={isOffline}
                  throttle256kbps={throttle256kbps}
                  simulateMidCut={simulateMidCut}
                  syncing={syncing}
                  lastSyncResult={lastSyncResult}
                  onToggleOffline={() => setIsOffline((v) => !v)}
                  onToggleThrottle={() => setThrottle256kbps((v) => !v)}
                  onToggleMidCut={() => setSimulateMidCut((v) => !v)}
                  onRunSync={handleRunSync}
                  onRunOfflineBurst={handleOfflineBurst}
                  onVerifyConvergence={handleVerifyConvergence}
                />
              )}

              {syncTab === 'architecture' && <ArchitectureView />}
            </div>
          )}

          {section === 'headoffice' && headOffice && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setHoTab('overview')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    hoTab === 'overview'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Overview & Stock
                </button>
                <button
                  type="button"
                  onClick={() => setHoTab('catalogue')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    hoTab === 'catalogue'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Catalogue & Pricing
                </button>
                <button
                  type="button"
                  onClick={() => setHoTab('transfers')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    hoTab === 'transfers'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Transfers & Recalls
                </button>
                <button
                  type="button"
                  onClick={() => setHoTab('conflicts')}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    hoTab === 'conflicts'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Conflicts & Rx
                  {headOffice.dashboard.openConflictsCount > 0 && (
                    <span className="ml-1.5 font-mono text-amber-700">
                      ({headOffice.dashboard.openConflictsCount})
                    </span>
                  )}
                </button>
              </div>

              {hoTab === 'overview' && (
                <HeadOfficeView
                  branches={headOffice.branches}
                  medicines={headOffice.medicines}
                  batches={headOffice.batches}
                  dashboard={headOffice.dashboard}
                  onRefresh={() => fetchBootstrap(activeBranchId)}
                />
              )}

              {hoTab === 'catalogue' && (
                <CatalogueView
                  medicines={headOffice.medicines}
                  onUpdatePrice={handleUpdatePrice}
                  onCreateMedicine={handleCreateMedicine}
                />
              )}

              {hoTab === 'transfers' && (
                <TransfersRecallsView
                  branches={headOffice.branches}
                  medicines={headOffice.medicines}
                  batches={headOffice.batches}
                  transfers={headOffice.transfers}
                  recallReports={headOffice.dashboard.recallReports}
                  onCreateTransfer={handleCreateTransfer}
                  onReceiveTransfer={handleReceiveTransfer}
                  onInitiateRecall={handleInitiateRecall}
                />
              )}

              {hoTab === 'conflicts' && (
                <ConflictsRxView
                  conflicts={headOffice.conflicts}
                  prescriptionRegister={headOffice.prescriptionRegister}
                  onResolveConflict={handleResolveConflict}
                />
              )}
            </div>
          )}
        </main>
      </div>

      <ReceiptModal
        receipt={modalReceipt}
        branch={branchDb.branch}
        checkoutMs={modalCheckoutMs}
        onClose={() => setModalReceipt(null)}
      />
    </div>
  );
}
