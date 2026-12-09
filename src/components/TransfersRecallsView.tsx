import React, { useState } from 'react';
import { ArrowRightLeft, ShieldAlert } from 'lucide-react';
import {
  type BatchStock,
  type BranchInfo,
  type Medicine,
  type RecallRecord,
  type TransferRecord,
  computeBatchOnHand,
} from '../shared/domain.ts';

interface TransfersRecallsViewProps {
  branches: BranchInfo[];
  medicines: Medicine[];
  batches: BatchStock[];
  transfers: TransferRecord[];
  recallReports: Array<{
    recall: RecallRecord;
    perBranch: Array<{
      branchId: string;
      branchName: string;
      quantityOnHandTablets: number;
      postRecallIncidents: number;
    }>;
  }>;
  onCreateTransfer: (input: {
    fromBranchId: string;
    toBranchId: string;
    medicineId: string;
    batchNumber: string;
    dispatchedTablets: number;
  }) => Promise<void>;
  onReceiveTransfer: (transferId: string, receivedTablets: number) => Promise<void>;
  onInitiateRecall: (batchNumber: string, reason: string) => Promise<void>;
}

export const TransfersRecallsView: React.FC<TransfersRecallsViewProps> = ({
  branches,
  medicines,
  batches,
  transfers,
  recallReports,
  onCreateTransfer,
  onReceiveTransfer,
  onInitiateRecall,
}) => {
  // Transfer form
  const [fromBranch, setFromBranch] = useState(branches[0]?.id ?? 'BR-DHK-01');
  const [toBranch, setToBranch] = useState(branches[1]?.id ?? 'BR-CTG-02');
  const [selectedBatchKey, setSelectedBatchKey] = useState('');
  const [dispatchQty, setDispatchQty] = useState(20);
  const [receiveInputs, setReceiveInputs] = useState<Record<string, number>>({});

  // Recall form
  const [recallBatch, setRecallBatch] = useState('AMX-26A');
  const [recallReason, setRecallReason] = useState(
    'Manufacturer stability notice: potential potency drift'
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const availableSourceBatches = batches.filter(
    (b) => b.branchId === fromBranch && b.status === 'ACTIVE' && computeBatchOnHand(b) > 0
  );

  const uniqueBatchNumbers = Array.from(new Set(batches.map((b) => b.batchNumber)));

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const [medicineId, batchNumber] = selectedBatchKey.split('::');
    if (!medicineId || !batchNumber) {
      setErrorMsg('Select a source batch to dispatch.');
      return;
    }
    try {
      await onCreateTransfer({
        fromBranchId: fromBranch,
        toBranchId: toBranch,
        medicineId,
        batchNumber,
        dispatchedTablets: Number(dispatchQty),
      });
      setFeedback(`Transfer dispatched from ${fromBranch} to ${toBranch} (${dispatchQty} tab).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Transfer failed.');
    }
  };

  const handleReceive = async (trf: TransferRecord) => {
    setErrorMsg(null);
    setFeedback(null);
    const qty = receiveInputs[trf.transferId] ?? trf.dispatchedTablets;
    try {
      await onReceiveTransfer(trf.transferId, Number(qty));
      setFeedback(
        qty !== trf.dispatchedTablets
          ? `Transfer ${trf.transferId} received with discrepancy flagged (${qty} vs ${trf.dispatchedTablets} tab).`
          : `Transfer ${trf.transferId} received cleanly (${qty} tab).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Receive failed.');
    }
  };

  const handleRecallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onInitiateRecall(recallBatch, recallReason);
      setFeedback(
        `Batch ${recallBatch} marked RECALLED centrally. Branches will block sales on their next sync; offline sales after recall time are flagged.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Recall failed.');
    }
  };

  return (
    <div className="space-y-8">
      {errorMsg && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-900">
          {feedback}
        </div>
      )}

      {/* Section 1: Branch-to-Branch Transfers (FR6) */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-teal-700" />
          <h2 className="text-base font-semibold text-slate-900">
            Branch-to-Branch Stock Transfers (FR6)
          </h2>
        </div>

        <form
          onSubmit={handleDispatch}
          className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs"
        >
          <div>
            <label className="block font-medium text-slate-700 mb-1">From Branch</label>
            <select
              value={fromBranch}
              onChange={(e) => {
                setFromBranch(e.target.value);
                setSelectedBatchKey('');
              }}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">To Branch</label>
            <select
              value={toBranch}
              onChange={(e) => setToBranch(e.target.value)}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.code} · {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-700 mb-1">Batch to Dispatch</label>
            <select
              value={selectedBatchKey}
              onChange={(e) => setSelectedBatchKey(e.target.value)}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white"
            >
              <option value="">-- Select batch --</option>
              {availableSourceBatches.map((b) => {
                const med = medicines.find((m) => m.id === b.medicineId);
                return (
                  <option
                    key={`${b.medicineId}::${b.batchNumber}`}
                    value={`${b.medicineId}::${b.batchNumber}`}
                  >
                    {med?.brandName} · {b.batchNumber} ({computeBatchOnHand(b)} tab avail)
                  </option>
                );
              })}
            </select>
          </div>
          <div className="flex gap-2 items-end">
            <div className="flex-1">
              <label className="block font-medium text-slate-700 mb-1">Qty (tab)</label>
              <input
                type="number"
                min={1}
                value={dispatchQty}
                onChange={(e) => setDispatchQty(Number(e.target.value))}
                className="w-full px-2.5 py-2 border border-slate-300 rounded-md font-mono tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold rounded-md whitespace-nowrap"
            >
              Dispatch
            </button>
          </div>
        </form>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Transfer ID</th>
                <th className="py-2.5 px-3">Route</th>
                <th className="py-2.5 px-3">Medicine & Batch</th>
                <th className="py-2.5 px-3 text-right">Dispatched</th>
                <th className="py-2.5 px-3">State</th>
                <th className="py-2.5 px-4 text-right">Receipt / Discrepancy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {transfers.map((trf) => {
                const med = medicines.find((m) => m.id === trf.medicineId);
                return (
                  <tr key={trf.transferId} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-800">{trf.transferId}</td>
                    <td className="py-2.5 px-3 text-slate-700">
                      {trf.fromBranchId} → {trf.toBranchId}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-medium text-slate-900">
                        {med?.brandName ?? trf.medicineId}
                      </span>{' '}
                      <span className="font-mono text-slate-500">· {trf.batchNumber}</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {trf.dispatchedTablets} tab
                    </td>
                    <td className="py-2.5 px-3 font-medium">
                      {trf.status === 'IN_TRANSIT' ? (
                        <span className="text-amber-700">In-Transit</span>
                      ) : (
                        <span className="text-emerald-700">Received</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {trf.status === 'IN_TRANSIT' ? (
                        <div className="inline-flex items-center gap-1.5 justify-end">
                          <input
                            type="number"
                            min={0}
                            value={receiveInputs[trf.transferId] ?? trf.dispatchedTablets}
                            onChange={(e) =>
                              setReceiveInputs({
                                ...receiveInputs,
                                [trf.transferId]: Number(e.target.value),
                              })
                            }
                            className="w-16 px-2 py-1 border border-slate-300 rounded font-mono tabular-nums text-right"
                            title="Enter actual received tablets (mismatch flags discrepancy)"
                          />
                          <button
                            type="button"
                            onClick={() => handleReceive(trf)}
                            className="px-2.5 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-medium whitespace-nowrap"
                          >
                            Confirm Receipt
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono tabular-nums">
                          {trf.receivedTablets} tab
                          {trf.discrepancyFlagged && (
                            <span className="text-red-700 font-semibold">
                              {' '}
                              · Discrepancy ({trf.discrepancyTablets > 0 ? '+' : ''}
                              {trf.discrepancyTablets})
                            </span>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 2: Batch Recalls & Impact Report (FR7) */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-red-600" />
          <h2 className="text-base font-semibold text-slate-900">
            Batch Recall Center & Impact Report (FR7)
          </h2>
        </div>

        <form
          onSubmit={handleRecallSubmit}
          className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs"
        >
          <div>
            <label className="block font-medium text-slate-700 mb-1">Batch Number</label>
            <select
              value={recallBatch}
              onChange={(e) => setRecallBatch(e.target.value)}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-md bg-white font-mono"
            >
              {uniqueBatchNumbers.map((bn) => (
                <option key={bn} value={bn}>
                  {bn}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-medium text-slate-700 mb-1">Recall Reason</label>
            <input
              type="text"
              required
              value={recallReason}
              onChange={(e) => setRecallReason(e.target.value)}
              className="w-full px-2.5 py-2 border border-slate-300 rounded-md"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-md whitespace-nowrap"
          >
            Issue Batch Recall
          </button>
        </form>

        {recallReports.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-lg p-6 text-center text-xs text-slate-500">
            No active batch recalls. Issuing a recall above immediately marks the batch RECALLED at Head Office and blocks branch sales on their next sync.
          </div>
        ) : (
          <div className="space-y-4">
            {recallReports.map(({ recall, perBranch }) => {
              const med = medicines.find((m) => m.id === recall.medicineId);
              return (
                <div
                  key={recall.recallId}
                  className="bg-white border border-red-200 rounded-lg overflow-hidden"
                >
                  <div className="px-5 py-3 bg-red-50/70 border-b border-red-200 flex flex-wrap justify-between gap-2 text-xs">
                    <div>
                      <span className="font-semibold text-red-900">
                        RECALLED BATCH {recall.batchNumber}
                      </span>{' '}
                      · {med?.brandName ?? recall.medicineId} · {recall.reason}
                    </div>
                    <span className="font-mono text-red-800">
                      Issued {new Date(recall.recalledAt).toLocaleString()}
                    </span>
                  </div>
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                        <th className="py-2 px-4">Branch</th>
                        <th className="py-2 px-3 text-right">Qty On Hand (Quarantined)</th>
                        <th className="py-2 px-4 text-right">Post-Recall Sales Flagged</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {perBranch.map((pb) => (
                        <tr key={pb.branchId}>
                          <td className="py-2 px-4 text-slate-800">{pb.branchName}</td>
                          <td className="py-2 px-3 text-right font-mono tabular-nums">
                            {pb.quantityOnHandTablets} tab
                          </td>
                          <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold">
                            {pb.postRecallIncidents > 0 ? (
                              <span className="text-red-700">
                                {pb.postRecallIncidents} incident(s) flagged
                              </span>
                            ) : (
                              <span className="text-emerald-700">0</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
