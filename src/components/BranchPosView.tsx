import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Barcode,
  ClipboardCheck,
  PackagePlus,
  Plus,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import type { BranchLocalDatabase, CartRequestItem } from '../client/branchStore.ts';
import {
  type Medicine,
  type PackUnit,
  type PrescriptionRecord,
  type SalePayload,
  type StockReceivePayload,
  allocateFefoBatches,
  computeBatchOnHand,
  daysUntilExpiry,
  formatPackHierarchy,
  getUnitPrice,
  resolveEffectiveBatchStatus,
  roundMoney,
  toTablets,
} from '../shared/domain.ts';

interface BranchPosViewProps {
  branchDb: BranchLocalDatabase;
  isOffline: boolean;
  onCheckout: (
    cart: CartRequestItem[],
    prescription?: PrescriptionRecord
  ) => { receipt: SalePayload; elapsedMs: number };
  onReturn: (input: {
    originalReceiptNumber: string;
    medicineId: string;
    batchNumber: string;
    tabletsReturned: number;
    reason: string;
  }) => void;
  onReceiveStock: (input: StockReceivePayload) => void;
  onStockCount: (input: {
    medicineId: string;
    batchNumber: string;
    countedTablets: number;
    notes: string;
  }) => void;
  onOpenReceipt: (receipt: SalePayload, elapsedMs: number | null) => void;
}

type PosSubTab = 'counter' | 'receive' | 'count' | 'returns';

export const BranchPosView: React.FC<BranchPosViewProps> = ({
  branchDb,
  isOffline,
  onCheckout,
  onReturn,
  onReceiveStock,
  onStockCount,
  onOpenReceipt,
}) => {
  const [subTab, setSubTab] = useState<PosSubTab>('counter');
  const [searchQuery, setSearchQuery] = useState('');
  const [lookupMs, setLookupMs] = useState<number | null>(null);
  const [cart, setCart] = useState<CartRequestItem[]>([]);
  const [rxForm, setRxForm] = useState<PrescriptionRecord>({
    prescriberRegNo: '',
    patientName: '',
    prescriptionDate: new Date().toISOString().slice(0, 10),
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Receive Stock form state
  const [rcvMedId, setRcvMedId] = useState(branchDb.medicines[0]?.id ?? '');
  const [rcvBatch, setRcvBatch] = useState('');
  const [rcvExpiry, setRcvExpiry] = useState(
    new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString().slice(0, 10)
  );
  const [rcvQty, setRcvQty] = useState(100);
  const [rcvCost, setRcvCost] = useState(0.15);
  const [rcvRef, setRcvRef] = useState('SUP-INV-2026-88');

  // Stock Count form state
  const [cntKey, setCntKey] = useState('');
  const [cntQty, setCntQty] = useState(0);
  const [cntNotes, setCntNotes] = useState('Shelf physical audit');

  // Returns form state
  const [retReceipt, setRetReceipt] = useState(branchDb.receipts[0]?.receiptNumber ?? '');
  const [retMedId, setRetMedId] = useState(branchDb.medicines[0]?.id ?? '');
  const [retBatch, setRetBatch] = useState('');
  const [retQty, setRetQty] = useState(10);
  const [retReason, setRetReason] = useState('Unopened strip returned by customer');

  const now = useMemo(() => new Date(), [branchDb.logicalClock]);

  const filteredMedicines = useMemo(() => {
    const t0 = performance.now();
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? branchDb.medicines.filter(
          (m) =>
            m.barcode.toLowerCase().includes(q) ||
            m.brandName.toLowerCase().includes(q) ||
            m.genericName.toLowerCase().includes(q)
        )
      : branchDb.medicines;
    const elapsed = Math.round((performance.now() - t0) * 100) / 100;
    if (q) {
      setTimeout(() => setLookupMs(elapsed), 0);
    }
    return list;
  }, [branchDb.medicines, searchQuery]);

  const getMedStockSummary = (med: Medicine) => {
    const batches = branchDb.batches.filter((b) => b.medicineId === med.id);
    let activeTablets = 0;
    let expiredTablets = 0;
    let recalledTablets = 0;
    let earliestActiveExpiry: string | null = null;

    for (const b of batches) {
      const onHand = computeBatchOnHand(b);
      const eff = resolveEffectiveBatchStatus(b, now);
      if (eff === 'ACTIVE' && onHand > 0) {
        activeTablets += onHand;
        if (!earliestActiveExpiry || b.expiryDate < earliestActiveExpiry) {
          earliestActiveExpiry = b.expiryDate;
        }
      } else if (eff === 'EXPIRED' && onHand > 0) {
        expiredTablets += onHand;
      } else if (eff === 'RECALLED' && onHand > 0) {
        recalledTablets += onHand;
      }
    }
    return { activeTablets, expiredTablets, recalledTablets, earliestActiveExpiry };
  };

  const handleBarcodeEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    const q = searchQuery.trim();
    if (!q) return;
    const exact = branchDb.medicines.find((m) => m.barcode === q);
    if (exact) {
      addToCart(exact.id, 'STRIP');
      setSearchQuery('');
    }
  };

  const addToCart = (medicineId: string, unit: PackUnit = 'STRIP') => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.medicineId === medicineId && c.unit === unit);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantityInUnit: copy[idx].quantityInUnit + 1 };
        return copy;
      }
      return [...prev, { medicineId, unit, quantityInUnit: 1 }];
    });
  };

  const updateCartItem = (index: number, patch: Partial<CartRequestItem>) => {
    setErrorMsg(null);
    setCart((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const removeCartItem = (index: number) => {
    setCart((prev) => prev.filter((_, i) => i !== index));
  };

  const cartDetails = useMemo(() => {
    let requiresRx = false;
    let total = 0;
    const enriched = cart.map((item) => {
      const med = branchDb.medicines.find((m) => m.id === item.medicineId)!;
      if (!med) return null;
      if (med.prescriptionOnly) requiresRx = true;
      const tabletsNeeded = toTablets(med, item.unit, item.quantityInUnit);
      const fefo = allocateFefoBatches(branchDb.batches, med.id, tabletsNeeded, now);
      const unitPrice = getUnitPrice(med, branchDb.branch.region, item.unit);
      const lineTotal = roundMoney(unitPrice * item.quantityInUnit);
      total = roundMoney(total + lineTotal);
      return { item, med, tabletsNeeded, fefo, unitPrice, lineTotal };
    });
    return {
      rows: enriched.filter((r): r is NonNullable<typeof r> => r !== null),
      requiresRx,
      total,
    };
  }, [cart, branchDb, now]);

  const handleCompleteSale = () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const { receipt, elapsedMs } = onCheckout(
        cart,
        cartDetails.requiresRx ? rxForm : undefined
      );
      setCart([]);
      setRxForm({
        prescriberRegNo: '',
        patientName: '',
        prescriptionDate: new Date().toISOString().slice(0, 10),
      });
      setSuccessMsg(
        `Sale ${receipt.receiptNumber} recorded in ${elapsedMs.toFixed(2)} ms (${
          isOffline ? 'queued in offline outbox' : 'ready for sync'
        }).`
      );
      onOpenReceipt(receipt, elapsedMs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed.');
    }
  };

  const handleReceiveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      onReceiveStock({
        medicineId: rcvMedId,
        batchNumber: rcvBatch.trim().toUpperCase(),
        expiryDate: rcvExpiry,
        tabletsReceived: Number(rcvQty),
        unitCost: Number(rcvCost),
        supplierRef: rcvRef,
      });
      setSuccessMsg(`Received ${rcvQty} tablets into batch ${rcvBatch.trim().toUpperCase()}.`);
      setRcvBatch('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Stock receive failed.');
    }
  };

  const handleCountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const [medicineId, batchNumber] = cntKey.split('::');
    if (!medicineId || !batchNumber) {
      setErrorMsg('Please select a batch to count.');
      return;
    }
    try {
      onStockCount({
        medicineId,
        batchNumber,
        countedTablets: Number(cntQty),
        notes: cntNotes,
      });
      setSuccessMsg(`Stock count adjustment recorded for batch ${batchNumber}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Stock count failed.');
    }
  };

  const handleReturnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const batchToUse =
        retBatch.trim() ||
        branchDb.batches.find((b) => b.medicineId === retMedId)?.batchNumber ||
        '';
      if (!batchToUse) throw new Error('Select a valid batch for return.');
      onReturn({
        originalReceiptNumber: retReceipt,
        medicineId: retMedId,
        batchNumber: batchToUse,
        tabletsReturned: Number(retQty),
        reason: retReason,
      });
      setSuccessMsg(`Return recorded for ${retQty} tablets (batch ${batchToUse}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Return failed.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Branch Sub-Navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSubTab('counter')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'counter'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Counter Checkout
          </button>
          <button
            type="button"
            onClick={() => setSubTab('receive')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'receive'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Receive Stock
          </button>
          <button
            type="button"
            onClick={() => setSubTab('count')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'count'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Physical Count
          </button>
          <button
            type="button"
            onClick={() => setSubTab('returns')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subTab === 'returns'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Customer Returns
          </button>
        </div>

        <div className="text-xs text-slate-500 flex items-center gap-3 tabular-nums">
          <span>Region: {branchDb.branch.region}</span>
          <span aria-hidden="true">·</span>
          <span>Logical Clock: L{branchDb.logicalClock}</span>
          <span aria-hidden="true">·</span>
          <span>Outbox: {branchDb.pendingOutbox.length} pending</span>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center justify-between gap-2.5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
          <span>{successMsg}</span>
          {branchDb.receipts[0] && (
            <button
              type="button"
              onClick={() => onOpenReceipt(branchDb.receipts[0], null)}
              className="text-emerald-800 font-semibold underline hover:no-underline whitespace-nowrap"
            >
              Reprint Last Receipt
            </button>
          )}
        </div>
      )}

      {subTab === 'counter' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Fast Barcode / Medicine Catalogue Lookup */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Local Branch Catalogue & Batch Stock
                </h2>
                {lookupMs !== null && (
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    Lookup: {lookupMs.toFixed(2)} ms
                  </span>
                )}
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleBarcodeEnter}
                  placeholder="Scan barcode (press Enter) or search generic / brand name..."
                  className="w-full pl-9 pr-10 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-600/20 focus:border-teal-700"
                />
                <Barcode className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Medicine</th>
                    <th className="py-2.5 px-3">Active Stock</th>
                    <th className="py-2.5 px-3">FEFO Next Exp</th>
                    <th className="py-2.5 px-3 text-right">Strip Price</th>
                    <th className="py-2.5 px-4 text-right">Add</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredMedicines.map((med) => {
                    const summary = getMedStockSummary(med);
                    const stripPrice = getUnitPrice(med, branchDb.branch.region, 'STRIP');
                    const daysLeft = summary.earliestActiveExpiry
                      ? daysUntilExpiry(summary.earliestActiveExpiry, now)
                      : null;

                    return (
                      <tr key={med.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-2.5 px-4">
                          <div className="font-medium text-slate-900">
                            {med.brandName} · {med.strength}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {med.genericName} · <span className="font-mono">{med.barcode}</span>
                            {med.prescriptionOnly && (
                              <span className="text-amber-700 font-medium"> · Rx Required</span>
                            )}
                          </div>
                          {summary.recalledTablets > 0 && (
                            <div className="text-[11px] font-medium text-red-700 mt-0.5">
                              Blocked: {summary.recalledTablets} tab in recalled batch
                            </div>
                          )}
                          {summary.expiredTablets > 0 && (
                            <div className="text-[11px] font-medium text-red-600 mt-0.5">
                              Quarantined: {summary.expiredTablets} expired tab blocked
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums">
                          <div className="font-medium text-slate-800">
                            {summary.activeTablets} tab
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatPackHierarchy(med, summary.activeTablets)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 tabular-nums">
                          {summary.earliestActiveExpiry ? (
                            <div>
                              <span className="font-mono text-slate-700">
                                {summary.earliestActiveExpiry}
                              </span>
                              {daysLeft !== null && daysLeft <= 90 && (
                                <div className="text-[11px] text-amber-700 font-medium">
                                  {daysLeft}d left
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-red-600 font-medium">Out of active stock</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                          ${stripPrice.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-4 text-right">
                          <button
                            type="button"
                            disabled={summary.activeTablets <= 0}
                            onClick={() => addToCart(med.id, 'STRIP')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Strip
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredMedicines.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                        No medicine matches "{searchQuery}".
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Active Checkout Cart & FEFO Batch Allocation */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-slate-700" />
                <h2 className="text-sm font-semibold text-slate-900">Active Basket</h2>
              </div>
              <span className="text-xs text-slate-500 tabular-nums">
                {cart.length} {cart.length === 1 ? 'line' : 'lines'}
              </span>
            </div>

            {cartDetails.rows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                <p>Select a medicine or scan a barcode to start a sale.</p>
                <p className="text-slate-400">
                  FEFO automatically picks the earliest-expiring active batch and blocks expired or recalled stock.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {cartDetails.rows.map((row, idx) => (
                  <div key={`${row.med.id}-${idx}`} className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-slate-900">
                          {row.med.brandName} ({row.med.strength})
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {row.med.genericName}
                          {row.med.prescriptionOnly && (
                            <span className="text-amber-700 font-medium"> · Prescription Only</span>
                          )}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCartItem(idx)}
                        className="text-slate-400 hover:text-red-600 p-1"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={row.item.unit}
                        onChange={(e) =>
                          updateCartItem(idx, { unit: e.target.value as PackUnit })
                        }
                        className="px-2 py-1 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value="TABLET">Tablet (1 tab)</option>
                        <option value="STRIP">Strip ({row.med.tabletsPerStrip} tab)</option>
                        <option value="BOX">
                          Box ({row.med.stripsPerBox * row.med.tabletsPerStrip} tab)
                        </option>
                      </select>

                      <input
                        type="number"
                        min={1}
                        value={row.item.quantityInUnit}
                        onChange={(e) =>
                          updateCartItem(idx, {
                            quantityInUnit: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-20 px-2 py-1 text-xs border border-slate-300 rounded-md tabular-nums font-mono"
                      />

                      <span className="text-[11px] text-slate-500 tabular-nums">
                        = {row.tabletsNeeded} tab
                      </span>

                      <span className="ml-auto text-xs font-mono font-semibold text-slate-900 tabular-nums">
                        ${row.lineTotal.toFixed(2)}
                      </span>
                    </div>

                    {/* FEFO Allocation Preview */}
                    <div className="text-[11px] bg-slate-50 border border-slate-200/80 rounded px-2.5 py-1.5 space-y-0.5">
                      {row.fefo.allocations.map((alloc) => (
                        <div
                          key={alloc.batchNumber}
                          className="flex justify-between text-slate-600 font-mono tabular-nums"
                        >
                          <span>
                            FEFO Batch {alloc.batchNumber} (Exp {alloc.expiryDate})
                          </span>
                          <span>{alloc.tabletsAllocated} tab</span>
                        </div>
                      ))}
                      {row.fefo.shortfallTablets > 0 && (
                        <p className="text-red-700 font-medium">
                          Shortfall: {row.fefo.shortfallTablets} tab unavailable (expired/recalled batches skipped).
                        </p>
                      )}
                    </div>
                  </div>
                ))}

                {/* Prescription Gate (FR8) */}
                {cartDetails.requiresRx && (
                  <div className="p-4 bg-amber-50/70 space-y-2.5">
                    <p className="text-xs font-semibold text-amber-900">
                      Prescription-Only Verification Required
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Prescriber Reg. No.
                        </label>
                        <input
                          type="text"
                          value={rxForm.prescriberRegNo}
                          onChange={(e) =>
                            setRxForm({ ...rxForm, prescriberRegNo: e.target.value })
                          }
                          placeholder="e.g. BMDC-A-54920"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Patient Name
                        </label>
                        <input
                          type="text"
                          value={rxForm.patientName}
                          onChange={(e) =>
                            setRxForm({ ...rxForm, patientName: e.target.value })
                          }
                          placeholder="Full patient name"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Prescription Date
                        </label>
                        <input
                          type="date"
                          value={rxForm.prescriptionDate}
                          onChange={(e) =>
                            setRxForm({ ...rxForm, prescriptionDate: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div className="p-4 bg-slate-50 space-y-3">
                  <div className="flex items-center justify-between text-sm font-semibold text-slate-900">
                    <span>Total Due</span>
                    <span className="font-mono tabular-nums">${cartDetails.total.toFixed(2)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCompleteSale}
                    className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md transition-colors"
                  >
                    Complete Sale & Print Receipt
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'receive' && (
        <form
          onSubmit={handleReceiveSubmit}
          className="max-w-2xl bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <PackagePlus className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Receive Supplier Stock (Offline-Capable)
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Medicine</label>
              <select
                value={rcvMedId}
                onChange={(e) => setRcvMedId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
              >
                {branchDb.medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.brandName} ({m.strength})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Batch Number</label>
              <input
                type="text"
                required
                value={rcvBatch}
                onChange={(e) => setRcvBatch(e.target.value)}
                placeholder="e.g. AMX-27C"
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Expiry Date</label>
              <input
                type="date"
                required
                value={rcvExpiry}
                onChange={(e) => setRcvExpiry(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Quantity Received (Tablets)
              </label>
              <input
                type="number"
                min={1}
                required
                value={rcvQty}
                onChange={(e) => setRcvQty(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Unit Cost ($/tab)</label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                required
                value={rcvCost}
                onChange={(e) => setRcvCost(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Supplier Invoice Ref</label>
              <input
                type="text"
                value={rcvRef}
                onChange={(e) => setRcvRef(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
          >
            Record Stock Receipt Operation
          </button>
        </form>
      )}

      {subTab === 'count' && (
        <form
          onSubmit={handleCountSubmit}
          className="max-w-2xl bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <ClipboardCheck className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Physical Cycle Count & Adjustment
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Select Batch</label>
              <select
                value={cntKey}
                onChange={(e) => {
                  setCntKey(e.target.value);
                  const [mId, bNo] = e.target.value.split('::');
                  const b = branchDb.batches.find(
                    (x) => x.medicineId === mId && x.batchNumber === bNo
                  );
                  if (b) setCntQty(computeBatchOnHand(b));
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
              >
                <option value="">-- Choose a batch --</option>
                {branchDb.batches.map((b) => {
                  const med = branchDb.medicines.find((m) => m.id === b.medicineId);
                  return (
                    <option
                      key={`${b.medicineId}::${b.batchNumber}`}
                      value={`${b.medicineId}::${b.batchNumber}`}
                    >
                      {med?.brandName ?? b.medicineId} · Batch {b.batchNumber} (Book:{' '}
                      {computeBatchOnHand(b)} tab · Exp {b.expiryDate})
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Physical Counted Tablets
              </label>
              <input
                type="number"
                min={0}
                required
                value={cntQty}
                onChange={(e) => setCntQty(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Audit Note</label>
              <input
                type="text"
                value={cntNotes}
                onChange={(e) => setCntNotes(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
          >
            Submit Stock Count Operation
          </button>
        </form>
      )}

      {subTab === 'returns' && (
        <form
          onSubmit={handleReturnSubmit}
          className="max-w-2xl bg-white border border-slate-200 rounded-lg p-6 space-y-4"
        >
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <RotateCcw className="w-4 h-4 text-teal-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Process Customer Return
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Original Receipt Number
              </label>
              <input
                type="text"
                value={retReceipt}
                onChange={(e) => setRetReceipt(e.target.value)}
                placeholder="RCP-DHK-00011"
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Medicine</label>
              <select
                value={retMedId}
                onChange={(e) => setRetMedId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md bg-white"
              >
                {branchDb.medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.brandName} ({m.strength})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Batch Number</label>
              <input
                type="text"
                value={retBatch}
                onChange={(e) => setRetBatch(e.target.value)}
                placeholder="Auto-picks active batch if blank"
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Tablets Returned
              </label>
              <input
                type="number"
                min={1}
                required
                value={retQty}
                onChange={(e) => setRetQty(Number(e.target.value))}
                className="w-full px-3 py-2 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-slate-700 mb-1">Reason</label>
              <input
                type="text"
                value={retReason}
                onChange={(e) => setRetReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md"
          >
            Record Return Operation
          </button>
        </form>
      )}
    </div>
  );
};
