import React, { useEffect, useState } from 'react';
import { Copy, Check, Download, FileCode2, Terminal } from 'lucide-react';

interface MetricsPayload {
  totalRequests: number;
  syncPushCount: number;
  syncOpsProcessed: number;
  syncDuplicatesSkipped: number;
  conflictsFlagged: number;
  serverSeq: number;
  branches: number;
  medicines: number;
  batches: number;
}

interface ProjectFile {
  path: string;
  content: string;
}

const PATTERN_TABLE = [
  {
    pattern: 'Command',
    requirement: 'FR3, FR4, QA1, QA5',
    classes: 'OperationCommand, executeLocalSale, processSyncPush',
    alternative: 'Overwriting mutable stock rows directly (rejected: loses offline history and breaks idempotency)',
  },
  {
    pattern: 'Strategy',
    requirement: 'FR2, FR5, QA2, QA4',
    classes: 'allocateFefoBatches, conflict resolution rules in HeadOfficeStore',
    alternative: 'Hardcoded if-else inside UI controllers (rejected: untestable and rigid for policy changes)',
  },
  {
    pattern: 'State',
    requirement: 'FR2, FR7, QA4',
    classes: 'BatchStatus (ACTIVE / QUARANTINED / RECALLED / EXPIRED), resolveEffectiveBatchStatus',
    alternative: 'Unvalidated boolean flags (rejected: allows invalid combinations like active+recalled)',
  },
  {
    pattern: 'Composite',
    requirement: 'FR1 (Box → Strip → Tablet)',
    classes: 'tabletsPerBox, toTablets, formatPackHierarchy, getUnitPrice',
    alternative: 'Separate SKU rows per pack size (rejected: splits batch stock across pack variants)',
  },
  {
    pattern: 'Observer / Sync Pull',
    requirement: 'FR1, FR4, FR7',
    classes: 'serverSeq delta pull (/api/sync/pull), recall & price propagation',
    alternative: 'Full catalogue re-download on every request (rejected: fails 256 kbps QA5 budget)',
  },
  {
    pattern: 'Repository & Unit of Work',
    requirement: 'FR3, FR4, QA2',
    classes: 'HeadOfficeStore, BranchLocalDatabase outbox checkpointing',
    alternative: 'Ad-hoc direct file/storage mutations per view (rejected: breaks atomic outbox updates)',
  },
  {
    pattern: 'Adapter',
    requirement: 'FR3 (Mock Printer & Scanner)',
    classes: 'ReceiptModal (#printable-receipt), Barcode enter handler',
    alternative: 'Vendor-locked hardware SDK calls (rejected: blocks local testing and offline preview)',
  },
];

function toBase64Utf8(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export const ArchitectureView: React.FC = () => {
  const [metrics, setMetrics] = useState<MetricsPayload | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<ProjectFile | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedPs, setCopiedPs] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    fetch('/api/metrics')
      .then((r) => r.json())
      .then((d) => setMetrics(d))
      .catch(() => {});

    fetch('/api/springboot-files')
      .then((r) => r.json())
      .then((d: { files?: ProjectFile[] }) => {
        if (d.files && d.files.length > 0) {
          setFiles(d.files);
          setSelectedFile(d.files.find((f) => f.path.endsWith('plan.md')) ?? d.files[0]);
        }
      })
      .catch(() => {});
  }, []);

  const handleDownloadZip = async () => {
    setDownloadStatus(null);
    setDownloading(true);
    try {
      const res = await fetch('/api/download-springboot');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('zip') && !contentType.includes('octet-stream')) {
        throw new Error('Preview frame blocked zip download. Use "Copy Windows Script" or AI Studio top-right Download.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'PharmaSync.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadStatus(
        'PharmaSync.zip downloaded. Right-click it on Windows -> Extract All... before opening in IntelliJ IDEA.'
      );
    } catch (err) {
      setDownloadStatus(
        err instanceof Error
          ? err.message
          : 'Download failed inside preview frame. Use "Copy Windows Script" below.'
      );
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyPowerShellScript = async () => {
    if (files.length === 0) return;
    const lines: string[] = [
      '$root = Join-Path ([Environment]::GetFolderPath("Desktop")) ""',
      'Set-Location $root',
    ];
    for (const f of files) {
      const b64 = toBase64Utf8(f.content);
      const winPath = f.path.replace(/\//g, '\\');
      lines.push(
        `$p = "${winPath}"; $d = Split-Path $p -Parent; if ($d) { New-Item -ItemType Directory -Force -Path $d | Out-Null }; [IO.File]::WriteAllText((Join-Path $PWD $p), [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String("${b64}")))`
      );
    }
    lines.push('Write-Host "PharmaSync created on Desktop!" -ForegroundColor Green');
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopiedPs(true);
    setDownloadStatus(
      'Windows PowerShell script copied! Open PowerShell on your laptop, paste (Ctrl+V), and press Enter—the entire PharmaSync folder will be created on your Desktop.'
    );
    setTimeout(() => setCopiedPs(false), 3000);
  };

  const handleCopyFile = async () => {
    if (!selectedFile) return;
    await navigator.clipboard.writeText(selectedFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Architecture, Design Patterns & Spring Boot Project Files
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Create the full PharmaSync folder directly on your laptop via PowerShell, download PharmaSync.zip, or copy any file below.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={files.length === 0}
            onClick={handleCopyPowerShellScript}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap disabled:opacity-50"
          >
            {copiedPs ? <Check className="w-3.5 h-3.5" /> : <Terminal className="w-3.5 h-3.5" />}
            {copiedPs ? 'PowerShell Copied' : 'Copy Windows Script (No Zip)'}
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {downloading ? 'Preparing...' : 'Download PharmaSync.zip'}
          </button>
        </div>
      </div>

      {downloadStatus && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900">
          {downloadStatus}
        </div>
      )}

      {metrics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <p className="text-xs text-slate-500">API Requests Served</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {metrics.totalRequests}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <p className="text-xs text-slate-500">Sync Operations Accepted</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {metrics.syncOpsProcessed}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <p className="text-xs text-slate-500">Idempotent Duplicates Skipped</p>
            <p className="text-xl font-semibold font-mono tabular-nums text-slate-900 mt-1">
              {metrics.syncDuplicatesSkipped}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-lg p-4">
            <p className="text-xs text-slate-500">Endpoints & OpenAPI</p>
            <div className="flex items-center gap-3 mt-2 text-xs">
              <a
                href="/api/openapi.json"
                target="_blank"
                rel="noreferrer"
                className="text-teal-800 font-medium underline"
              >
                OpenAPI JSON
              </a>
              <a
                href="/api/health"
                target="_blank"
                rel="noreferrer"
                className="text-teal-800 font-medium underline"
              >
                Health Probe
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Uncompressed Project File Browser */}
      {files.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-teal-700" />
              <h3 className="text-sm font-semibold text-slate-900">
                PharmaSync Project Explorer ({files.length} files)
              </h3>
            </div>
            {selectedFile && (
              <button
                type="button"
                onClick={handleCopyFile}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy File'}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12">
            <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 max-h-80 overflow-y-auto divide-y divide-slate-100">
              {files.map((f) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedFile(f)}
                  className={`w-full text-left px-3 py-2 text-[11px] font-mono truncate transition-colors ${
                    selectedFile?.path === f.path
                      ? 'bg-teal-50 text-teal-900 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {f.path}
                </button>
              ))}
            </div>
            <div className="md:col-span-8 p-4 bg-slate-950 text-slate-100 max-h-80 overflow-auto">
              <pre className="text-[11px] font-mono leading-relaxed whitespace-pre-wrap break-words">
                {selectedFile?.content ?? ''}
              </pre>
            </div>
          </div>
        </div>
      )}

      {/* Pattern Justification Table (C8) */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Design Pattern Justification Matrix (C8)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Pattern</th>
                <th className="py-2.5 px-3">Requirement Served</th>
                <th className="py-2.5 px-3">Participating Modules / Classes</th>
                <th className="py-2.5 px-4">Alternative Rejected</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {PATTERN_TABLE.map((row) => (
                <tr key={row.pattern} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{row.pattern}</td>
                  <td className="py-2.5 px-3 font-mono text-teal-800">{row.requirement}</td>
                  <td className="py-2.5 px-3 font-mono text-slate-700">{row.classes}</td>
                  <td className="py-2.5 px-4 text-slate-600">{row.alternative}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
          <h4 className="text-sm font-semibold text-slate-900">
            ADR-01: Operation-Log Outbox over Row Overwrites
          </h4>
          <p className="text-slate-600 leading-relaxed">
            Branches record immutable Command records ordered by a per-branch Lamport clock. Sync pushes resumable chunks keyed by opId so interrupted 256 kbps transfers never double-deduct stock or lose sales.
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
          <h4 className="text-sm font-semibold text-slate-900">
            ADR-02: Deterministic Stock Ledger Invariant
          </h4>
          <p className="text-slate-600 leading-relaxed">
            Every batch quantity is derived strictly from receipts − sales + transfersIn − transfersOut + adjustments. Concurrent syncs converge identically across all branches and Head Office.
          </p>
        </div>
      </div>
    </div>
  );
};
