import React from 'react';
import { Printer, X } from 'lucide-react';
import type { BranchInfo, SalePayload } from '../shared/domain.ts';

interface ReceiptModalProps {
  receipt: SalePayload | null;
  branch: BranchInfo;
  checkoutMs?: number | null;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  receipt,
  branch,
  checkoutMs,
  onClose,
}) => {
  if (!receipt) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Thermal Receipt Preview</h3>
            {checkoutMs !== null && checkoutMs !== undefined && (
              <p className="text-xs text-slate-500 tabular-nums">
                Completed locally in {checkoutMs.toFixed(2)} ms
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-800 rounded-md hover:bg-slate-200/60"
            aria-label="Close receipt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div id="printable-receipt" className="p-6 font-mono text-xs text-slate-800 space-y-4">
          <div className="text-center border-b border-dashed border-slate-300 pb-3">
            <p className="text-sm font-bold text-slate-900">PHARMASYNC CHAIN</p>
            <p className="text-slate-600">{branch.name}</p>
            <p className="text-slate-500">{branch.address}</p>
            <p className="text-slate-500 mt-1">
              Receipt: {receipt.receiptNumber} · Region: {receipt.region}
            </p>
            <p className="text-slate-500">
              {new Date(receipt.soldAt).toLocaleString()}
            </p>
          </div>

          <div className="space-y-2 border-b border-dashed border-slate-300 pb-3">
            {receipt.items.map((item, idx) => (
              <div key={`${item.batchNumber}-${idx}`} className="flex justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900 truncate">
                    {item.brandName} ({item.strength})
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Batch {item.batchNumber} · Exp {item.expiryDate} · {item.quantityInUnit}{' '}
                    {item.unit.toLowerCase()} ({item.tabletsCount} tab)
                  </p>
                </div>
                <span className="tabular-nums font-medium text-slate-900 shrink-0">
                  ${item.lineTotal.toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          {receipt.prescription && (
            <div className="border-b border-dashed border-slate-300 pb-3 space-y-0.5 text-[11px]">
              <p className="font-semibold text-slate-900">PRESCRIPTION RECORD</p>
              <p>Patient: {receipt.prescription.patientName}</p>
              <p>Prescriber Reg: {receipt.prescription.prescriberRegNo}</p>
              <p>Rx Date: {receipt.prescription.prescriptionDate}</p>
            </div>
          )}

          <div className="flex justify-between items-center text-sm font-bold text-slate-900">
            <span>TOTAL PAID</span>
            <span className="tabular-nums">${receipt.totalAmount.toFixed(2)}</span>
          </div>

          <p className="text-center text-[11px] text-slate-500 pt-1">
            Mock Thermal Printer Adapter · Thank you for choosing PharmaSync
          </p>
        </div>

        <div className="flex items-center justify-end gap-3 px-5 py-3.5 border-t border-slate-200 bg-slate-50">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
          >
            Done
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 rounded-md hover:bg-teal-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            Print Receipt
          </button>
        </div>
      </div>
    </div>
  );
};
