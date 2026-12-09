import React, { useState } from 'react';
import type { ConflictRecord, PrescriptionRegisterEntry } from '../shared/domain.ts';

interface ConflictsRxViewProps {
  conflicts: ConflictRecord[];
  prescriptionRegister: PrescriptionRegisterEntry[];
  onResolveConflict: (conflictId: string) => Promise<void>;
}

export const ConflictsRxView: React.FC<ConflictsRxViewProps> = ({
  conflicts,
  prescriptionRegister,
  onResolveConflict,
}) => {
  const [tab, setTab] = useState<'conflicts' | 'rx'>('conflicts');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-slate-200 pb-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('conflicts')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'conflicts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sync Conflict Ledger ({conflicts.filter((c) => !c.resolved).length} open)
          </button>
          <button
            type="button"
            onClick={() => setTab('rx')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              tab === 'rx'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Prescription-Only Register ({prescriptionRegister.length})
          </button>
        </div>
      </div>

      {tab === 'conflicts' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Deterministic Conflict Rules (FR5)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Stale-price offline sales stand with variance reported; negative stock generates a count task; post-recall offline sales and transfer discrepancies are flagged.
            </p>
          </div>

          {conflicts.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No sync conflicts recorded. Try updating a medicine price centrally while a branch is offline, making a sale, and syncing to observe deterministic conflict resolution.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-3">Branch · Batch</th>
                    <th className="py-2.5 px-3">Resolution Summary</th>
                    <th className="py-2.5 px-3 text-right">Impact</th>
                    <th className="py-2.5 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {conflicts.map((c) => (
                    <tr key={c.conflictId} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-mono font-medium">
                        <span
                          className={
                            c.severity === 'CRITICAL' ? 'text-red-700' : 'text-amber-700'
                          }
                        >
                          {c.type}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">
                        {c.branchId} · {c.batchNumber}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800 max-w-md">
                        {c.summary}
                        {c.resolvedNote && (
                          <div className="text-[11px] text-emerald-700 mt-0.5">
                            Note: {c.resolvedNote}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {typeof c.financialImpact === 'number'
                          ? `${c.financialImpact >= 0 ? '+' : ''}$${c.financialImpact.toFixed(2)}`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {c.resolved ? (
                          <span className="text-emerald-700 font-medium">Resolved</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onResolveConflict(c.conflictId)}
                            className="px-2.5 py-1 text-[11px] font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded"
                          >
                            Mark Reviewed
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'rx' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">
              Prescription-Only Sales Register (FR8)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Immutable audit register of every controlled medicine sale with prescriber registration number, patient name, and prescription date.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Receipt · Branch</th>
                  <th className="py-2.5 px-3">Prescriber Reg No.</th>
                  <th className="py-2.5 px-3">Patient Name</th>
                  <th className="py-2.5 px-3">Rx Date</th>
                  <th className="py-2.5 px-3">Medicines & Batches</th>
                  <th className="py-2.5 px-4 text-right">Sold At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {prescriptionRegister.map((rx) => (
                  <tr key={rx.entryId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-800">
                      {rx.receiptNumber} · {rx.branchId}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-slate-900">
                      {rx.prescriberRegNo}
                    </td>
                    <td className="py-2.5 px-3 text-slate-900">{rx.patientName}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                      {rx.prescriptionDate}
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {rx.medicineSummary}{' '}
                      <span className="font-mono text-slate-400">
                        [{rx.batchNumbers.join(', ')}]
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                      {new Date(rx.soldAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
