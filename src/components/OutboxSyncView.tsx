import React, { useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Play,
  RefreshCw,
  Scissors,
  WifiOff,
  Zap,
} from 'lucide-react';
import type { BranchLocalDatabase, SyncRunResult } from '../client/branchStore.ts';
import { computeBatchOnHand } from '../shared/domain.ts';

interface OutboxSyncViewProps {
  branchDb: BranchLocalDatabase;
  isOffline: boolean;
  throttle256kbps: boolean;
  simulateMidCut: boolean;
  syncing: boolean;
  lastSyncResult: SyncRunResult | null;
  onToggleOffline: () => void;
  onToggleThrottle: () => void;
  onToggleMidCut: () => void;
  onRunSync: () => Promise<void>;
  onRunOfflineBurst: (count: number) => void;
  onVerifyConvergence: () => Promise<{
    converged: boolean;
    batchesChecked: number;
    invariantPassed: boolean;
    mismatches: string[];
  }>;
}

export const OutboxSyncView: React.FC<OutboxSyncViewProps> = ({
  branchDb,
  isOffline,
  throttle256kbps,
  simulateMidCut,
  syncing,
  lastSyncResult,
  onToggleOffline,
  onToggleThrottle,
  onToggleMidCut,
  onRunSync,
  onRunOfflineBurst,
  onVerifyConvergence,
}) => {
  const [burstReport, setBurstReport] = useState<string | null>(null);
  const [convergenceResult, setConvergenceResult] = useState<{
    converged: boolean;
    batchesChecked: number;
    invariantPassed: boolean;
    mismatches: string[];
  } | null>(null);

  const ackSet = new Set(branchDb.acknowledgedOpIds);
  const pendingSet = new Set(branchDb.pendingOutbox.map((o) => o.opId));

  const handleBurst = (count: number) => {
    onRunOfflineBurst(count);
    setBurstReport(
      `Generated ${count.toLocaleString()} offline operations across 72 simulated hours into ${branchDb.branch.name}'s outbox.`
    );
  };

  const handleConvergenceCheck = async () => {
    const res = await onVerifyConvergence();
    setConvergenceResult(res);
  };

  return (
    <div className="space-y-6">
      {/* Top Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Pending Outbox</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {branchDb.pendingOutbox.length.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Awaiting Head Office ACK</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Acknowledged Ops</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {branchDb.acknowledgedOpIds.length.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">Idempotent replay protected</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Branch Logical Clock</p>
          <p className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            L{branchDb.logicalClock}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Server Seq: #{branchDb.lastServerSeq}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <p className="text-xs text-slate-500">Last Full Sync</p>
          <p className="text-sm font-semibold text-slate-900 font-mono tabular-nums mt-2">
            {branchDb.lastSyncedAt
              ? new Date(branchDb.lastSyncedAt).toLocaleTimeString()
              : 'Never'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {isOffline ? 'Link Offline (Local Mode)' : 'Link Online'}
          </p>
        </div>
      </div>

      {/* Sync Controls & QA Simulators */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Network & Resumable Sync Controls
            </h2>
            <button
              type="button"
              disabled={isOffline || syncing || branchDb.pendingOutbox.length === 0}
              onClick={onRunSync}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md disabled:opacity-40 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing
                ? 'Syncing...'
                : branchDb.pendingOutbox.length > 0
                ? `Push & Pull (${branchDb.pendingOutbox.length})`
                : 'Pull Updates'}
            </button>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            <label className="flex items-center justify-between py-3 cursor-pointer">
              <div>
                <p className="font-medium text-slate-900 flex items-center gap-1.5">
                  <WifiOff className="w-3.5 h-3.5 text-slate-500" />
                  Offline Blackout Mode
                </p>
                <p className="text-[11px] text-slate-500">
                  Disconnect branch from Head Office; POS continues on local storage.
                </p>
              </div>
              <input
                type="checkbox"
                checked={isOffline}
                onChange={onToggleOffline}
                className="h-4 w-4 accent-teal-700"
              />
            </label>

            <label className="flex items-center justify-between py-3 cursor-pointer">
              <div>
                <p className="font-medium text-slate-900 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-slate-500" />
                  Throttle Link to 256 kbps (QA5)
                </p>
                <p className="text-[11px] text-slate-500">
                  Applies bandwidth delay proportional to payload bytes per chunk.
                </p>
              </div>
              <input
                type="checkbox"
                checked={throttle256kbps}
                onChange={onToggleThrottle}
                className="h-4 w-4 accent-teal-700"
              />
            </label>

            <label className="flex items-center justify-between py-3 cursor-pointer">
              <div>
                <p className="font-medium text-slate-900 flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5 text-slate-500" />
                  Simulate Mid-Sync Connection Cut (QA5)
                </p>
                <p className="text-[11px] text-slate-500">
                  Aborts halfway through multi-chunk upload so you can resume without resending.
                </p>
              </div>
              <input
                type="checkbox"
                checked={simulateMidCut}
                onChange={onToggleMidCut}
                className="h-4 w-4 accent-teal-700"
              />
            </label>
          </div>

          {lastSyncResult && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-md text-xs space-y-1">
              <p className="font-semibold text-slate-900">
                {lastSyncResult.abortedHalfway
                  ? 'Sync Interrupted Halfway (Checkpoint Saved)'
                  : 'Last Sync Completed'}
              </p>
              <p className="text-slate-600 font-mono tabular-nums">
                Chunks: {lastSyncResult.chunksSent} · Accepted: {lastSyncResult.opsAccepted} ·
                Duplicates skipped: {lastSyncResult.duplicatesSkipped} ·{' '}
                {(lastSyncResult.bytesTransferred / 1024).toFixed(1)} KB in{' '}
                {lastSyncResult.elapsedMs} ms
              </p>
              {lastSyncResult.conflictsDetected.length > 0 && (
                <p className="text-amber-700 font-medium">
                  {lastSyncResult.conflictsDetected.length} conflict(s) flagged during sync.
                </p>
              )}
            </div>
          )}
        </div>

        {/* QA Benchmark & Convergence Suite */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Quality Attribute Verification Runners (QA1 · QA2 · QA5)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Execute real load bursts and ledger convergence checks against the local store and Head Office API.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => handleBurst(800)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md"
            >
              <Zap className="w-3.5 h-3.5 text-amber-600" />
              QA5: Queue 800 Offline Sales
            </button>

            <button
              type="button"
              onClick={() => handleBurst(5000)}
              className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md"
            >
              <Play className="w-3.5 h-3.5 text-teal-700" />
              QA1: Queue 5,000 Sales (72h)
            </button>
          </div>

          <button
            type="button"
            onClick={handleConvergenceCheck}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-900 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
            QA2: Verify Stock Ledger Convergence & Invariant
          </button>

          {burstReport && (
            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-md p-3">
              {burstReport} Click Push & Pull to upload in resumable chunks.
            </p>
          )}

          {convergenceResult && (
            <div
              className={`p-3 rounded-md border text-xs space-y-1 ${
                convergenceResult.converged && convergenceResult.invariantPassed
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <p className="font-semibold">
                {convergenceResult.converged && convergenceResult.invariantPassed
                  ? 'Convergence & Stock Invariant Verified'
                  : 'Pending Sync or Variance Detected'}
              </p>
              <p className="font-mono tabular-nums">
                Batches checked: {convergenceResult.batchesChecked} · Formula (receipts - sales ± transfers ± adjustments):{' '}
                {convergenceResult.invariantPassed ? 'PASS' : 'FAIL'}
              </p>
              {convergenceResult.mismatches.length > 0 && (
                <ul className="list-disc pl-4 text-[11px] space-y-0.5">
                  {convergenceResult.mismatches.slice(0, 5).map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 font-mono tabular-nums">
            Local Batch Invariant Check:{' '}
            {branchDb.batches.every(
              (b) =>
                computeBatchOnHand(b) ===
                b.receiptsTablets -
                  b.salesTablets +
                  b.transfersInTablets -
                  b.transfersOutTablets +
                  b.adjustmentsTablets
            )
              ? 'All local batches satisfy ledger invariant'
              : 'Mismatch'}
          </div>
        </div>
      </div>

      {/* Operation Log Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Branch Append-Only Operation Log (Recent 50)
          </h3>
          <span className="text-xs text-slate-500 tabular-nums">
            Command Pattern · Ordered by Logical Clock
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Clock</th>
                <th className="py-2.5 px-3">Operation ID</th>
                <th className="py-2.5 px-3">Type</th>
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-4 text-right">Sync State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {branchDb.operationLog.slice(0, 50).map((op) => {
                const isPending = pendingSet.has(op.opId);
                const isAcked = ackSet.has(op.opId);
                return (
                  <tr key={op.opId} className="hover:bg-slate-50/70">
                    <td className="py-2 px-4 font-mono tabular-nums text-slate-700">
                      L{op.logicalClock}
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-800">{op.opId}</td>
                    <td className="py-2 px-3 font-medium text-slate-900">{op.type}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-500">
                      {new Date(op.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 px-4 text-right font-medium">
                      {isPending ? (
                        <span className="text-amber-700">Pending Outbox</span>
                      ) : isAcked ? (
                        <span className="text-emerald-700">Acknowledged</span>
                      ) : (
                        <span className="text-slate-500">Recorded</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {branchDb.operationLog.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                    No operations recorded yet on this branch. Complete a sale or receive stock to populate the outbox.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
