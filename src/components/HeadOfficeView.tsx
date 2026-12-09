import React, { useMemo, useState } from 'react';
import {
  type BatchStock,
  type BranchInfo,
  type BranchSyncTelemetry,
  type Medicine,
  type ReorderSuggestion,
  computeBatchOnHand,
  daysUntilExpiry,
  formatPackHierarchy,
  resolveEffectiveBatchStatus,
} from '../shared/domain.ts';

export interface HeadOfficeDashboardData {
  serverSeq: number;
  totalOnHandTablets: number;
  expiring90DaysTablets: number;
  expiring90DaysValue: number;
  expiredTablets: number;
  openConflictsCount: number;
  activeRecallsCount: number;
  inTransitTransfersCount: number;
  expiringBatches: Array<
    BatchStock & { onHandTablets: number; daysLeft: number; stockValue: number }
  >;
  reorderSuggestions: ReorderSuggestion[];
  branchTelemetry: BranchSyncTelemetry[];
}

interface HeadOfficeViewProps {
  branches: BranchInfo[];
  medicines: Medicine[];
  batches: BatchStock[];
  dashboard: HeadOfficeDashboardData;
  onRefresh: () => Promise<void>;
}

export const HeadOfficeView: React.FC<HeadOfficeViewProps> = ({
  branches,
  medicines,
  batches,
  dashboard,
  onRefresh,
}) => {
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'stock' | 'expiring' | 'reorder'>('stock');

  const now = useMemo(() => new Date(), [dashboard.serverSeq]);

  const filteredBatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return batches.filter((b) => {
      if (branchFilter !== 'ALL' && b.branchId !== branchFilter) return false;
      if (!q) return true;
      const med = medicines.find((m) => m.id === b.medicineId);
      return (
        b.batchNumber.toLowerCase().includes(q) ||
        (med?.brandName.toLowerCase().includes(q) ?? false) ||
        (med?.genericName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [batches, branchFilter, searchTerm, medicines]);

  const reorderRows = useMemo(() => {
    return dashboard.reorderSuggestions
      .filter((r) => branchFilter === 'ALL' || r.branchId === branchFilter)
      .sort((a, b) => b.suggestedOrderTablets - a.suggestedOrderTablets);
  }, [dashboard.reorderSuggestions, branchFilter]);

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Chain Total Active Stock</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {dashboard.totalOnHandTablets.toLocaleString()} tab
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Across {branches.length} branches · Seq #{dashboard.serverSeq}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Expiring Within 90 Days</p>
          <p className="text-2xl font-semibold text-amber-700 font-mono tabular-nums mt-1">
            ${dashboard.expiring90DaysValue.toFixed(2)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            {dashboard.expiring90DaysTablets.toLocaleString()} tablets at cost
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Open Sync Conflicts</p>
          <p
            className={`text-2xl font-semibold font-mono tabular-nums mt-1 ${
              dashboard.openConflictsCount > 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {dashboard.openConflictsCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {dashboard.activeRecallsCount} active recall(s) · {dashboard.inTransitTransfersCount}{' '}
            in-transit
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Reorder Alerts (FR9)</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {
              dashboard.reorderSuggestions.filter((r) => r.status === 'REORDER_NOW')
                .length
            }
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            30-day velocity + lead time + safety stock
          </p>
        </div>
      </div>

      {/* Branch Sync Health Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">
            Branch Synchronization Status (FR10)
          </h2>
          <button
            type="button"
            onClick={onRefresh}
            className="text-xs font-medium text-teal-800 hover:text-teal-900 underline"
          >
            Refresh Data
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Branch</th>
                <th className="py-2.5 px-3">Region</th>
                <th className="py-2.5 px-3">Last Sync Time</th>
                <th className="py-2.5 px-3 text-right">Logical Clock</th>
                <th className="py-2.5 px-3 text-right">Acked Ops</th>
                <th className="py-2.5 px-4 text-right">Pending Ops</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {branches.map((br) => {
                const tel = dashboard.branchTelemetry.find((t) => t.branchId === br.id);
                return (
                  <tr key={br.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {br.name} <span className="text-slate-400 font-mono">({br.code})</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600">{br.region}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600">
                      {tel?.lastSyncAt ? new Date(tel.lastSyncAt).toLocaleString() : 'Never'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      L{tel?.logicalClock ?? 0}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {(tel?.acknowledgedCount ?? 0).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium">
                      {(tel?.pendingOpsReported ?? 0) > 0 ? (
                        <span className="text-amber-700">
                          {tel?.pendingOpsReported} pending
                        </span>
                      ) : (
                        <span className="text-emerald-700">0 pending</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Main Analytics Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('stock')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'stock'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Stock by Product & Batch
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('expiring')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'expiring'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Expiring ≤ 90 Days ({dashboard.expiringBatches.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reorder')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                activeTab === 'reorder'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Reorder Suggestions (FR9)
            </button>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Branches</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            {activeTab === 'stock' && (
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Filter product or batch..."
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md w-48"
              />
            )}
          </div>
        </div>

        {activeTab === 'stock' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Branch</th>
                  <th className="py-2.5 px-3">Product</th>
                  <th className="py-2.5 px-3">Batch</th>
                  <th className="py-2.5 px-3">Expiry</th>
                  <th className="py-2.5 px-3">State</th>
                  <th className="py-2.5 px-4 text-right">On Hand</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredBatches.map((b) => {
                  const med = medicines.find((m) => m.id === b.medicineId);
                  const br = branches.find((x) => x.id === b.branchId);
                  const onHand = computeBatchOnHand(b);
                  const eff = resolveEffectiveBatchStatus(b, now);
                  const dLeft = daysUntilExpiry(b.expiryDate, now);

                  return (
                    <tr
                      key={`${b.branchId}-${b.medicineId}-${b.batchNumber}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="py-2 px-4 text-slate-700">{br?.code ?? b.branchId}</td>
                      <td className="py-2 px-3">
                        <span className="font-medium text-slate-900">
                          {med?.brandName ?? b.medicineId}
                        </span>{' '}
                        <span className="text-slate-500">· {med?.genericName}</span>
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-800">{b.batchNumber}</td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-600">
                        {b.expiryDate} ({dLeft}d)
                      </td>
                      <td className="py-2 px-3 font-medium">
                        {eff === 'RECALLED' ? (
                          <span className="text-red-700">Recalled</span>
                        ) : eff === 'EXPIRED' ? (
                          <span className="text-red-600">Expired</span>
                        ) : dLeft <= 90 ? (
                          <span className="text-amber-700">Expiring Soon</span>
                        ) : (
                          <span className="text-emerald-700">Active</span>
                        )}
                      </td>
                      <td className="py-2 px-4 text-right font-mono tabular-nums">
                        <div className={onHand < 0 ? 'text-red-700 font-semibold' : 'text-slate-900'}>
                          {onHand} tab
                        </div>
                        {med && (
                          <div className="text-[11px] text-slate-400">
                            {formatPackHierarchy(med, onHand)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'expiring' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Branch</th>
                  <th className="py-2.5 px-3">Medicine</th>
                  <th className="py-2.5 px-3">Batch</th>
                  <th className="py-2.5 px-3">Days Left</th>
                  <th className="py-2.5 px-3 text-right">Units On Hand</th>
                  <th className="py-2.5 px-4 text-right">Stock Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {dashboard.expiringBatches
                  .filter((b) => branchFilter === 'ALL' || b.branchId === branchFilter)
                  .map((b) => {
                    const med = medicines.find((m) => m.id === b.medicineId);
                    const br = branches.find((x) => x.id === b.branchId);
                    return (
                      <tr
                        key={`${b.branchId}-${b.batchNumber}`}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="py-2.5 px-4 text-slate-700">{br?.name ?? b.branchId}</td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {med?.brandName ?? b.medicineId} ({med?.strength})
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-800">{b.batchNumber}</td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-amber-700 font-medium">
                          {b.daysLeft} days ({b.expiryDate})
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {b.onHandTablets} tab
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                          ${b.stockValue.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'reorder' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Branch</th>
                  <th className="py-2.5 px-3">Medicine</th>
                  <th className="py-2.5 px-3 text-right">30d Daily Velocity</th>
                  <th className="py-2.5 px-3 text-right">Lead + Safety</th>
                  <th className="py-2.5 px-3 text-right">On Hand / ROP</th>
                  <th className="py-2.5 px-4 text-right">Suggested Order</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {reorderRows.map((r) => {
                  const med = medicines.find((m) => m.id === r.medicineId);
                  const br = branches.find((b) => b.id === r.branchId);
                  return (
                    <tr
                      key={`${r.branchId}-${r.medicineId}`}
                      className="hover:bg-slate-50/70"
                    >
                      <td className="py-2.5 px-4 text-slate-700">{br?.code ?? r.branchId}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {med?.brandName ?? r.medicineId}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {r.dailyVelocityTablets} tab/d
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                        {r.leadTimeDays}d · {r.safetyStockTablets} tab
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {r.currentOnHandTablets} / {r.reorderPointTablets} tab
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                        {r.suggestedOrderTablets > 0 ? (
                          <span className="text-amber-700">
                            Order {r.suggestedOrderTablets} tab
                          </span>
                        ) : (
                          <span className="text-emerald-700">Adequate</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
