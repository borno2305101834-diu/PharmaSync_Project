import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import type { Medicine, Region } from '../shared/domain.ts';
import { getUnitPrice } from '../shared/domain.ts';

interface CatalogueViewProps {
  medicines: Medicine[];
  onUpdatePrice: (medicineId: string, region: Region, newPrice: number) => Promise<void>;
  onCreateMedicine: (input: Omit<Medicine, 'id' | 'updatedAtSeq'>) => Promise<void>;
}

const REGIONS: Region[] = ['Dhaka Metro', 'Chattogram', 'Sylhet'];

export const CatalogueView: React.FC<CatalogueViewProps> = ({
  medicines,
  onUpdatePrice,
  onCreateMedicine,
}) => {
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [draftPrice, setDraftPrice] = useState<string>('');
  const [showAdd, setShowAdd] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [newMed, setNewMed] = useState({
    barcode: '',
    genericName: '',
    brandName: '',
    strength: '500mg',
    form: 'Tablet' as Medicine['form'],
    stripsPerBox: 10,
    tabletsPerStrip: 10,
    prescriptionOnly: false,
    supplierLeadTimeDays: 5,
    safetyStockTablets: 120,
    dhakaPrice: 0.25,
    ctgPrice: 0.26,
    sylPrice: 0.27,
  });

  const handleSavePrice = async (medId: string, region: Region) => {
    const val = Number(draftPrice);
    if (Number.isNaN(val) || val <= 0) return;
    await onUpdatePrice(medId, region, val);
    setEditingKey(null);
    setStatusMsg(
      `Central price updated for ${region} ($${val.toFixed(2)}/tab). Offline branches keep their cached price until next sync; any stale-price sales will be flagged automatically.`
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await onCreateMedicine({
      barcode: newMed.barcode,
      genericName: newMed.genericName,
      brandName: newMed.brandName,
      strength: newMed.strength,
      form: newMed.form,
      stripsPerBox: Number(newMed.stripsPerBox),
      tabletsPerStrip: Number(newMed.tabletsPerStrip),
      prescriptionOnly: newMed.prescriptionOnly,
      supplierLeadTimeDays: Number(newMed.supplierLeadTimeDays),
      safetyStockTablets: Number(newMed.safetyStockTablets),
      regionalPrices: {
        'Dhaka Metro': Number(newMed.dhakaPrice),
        Chattogram: Number(newMed.ctgPrice),
        Sylhet: Number(newMed.sylPrice),
      },
    });
    setShowAdd(false);
    setNewMed({ ...newMed, barcode: '', genericName: '', brandName: '' });
    setStatusMsg('Added medicine to Head Office catalogue. Branches receive it on next sync pull.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Central Medicine Catalogue & Regional Price Lists (FR1)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pack hierarchy (Box → Strip → Tablet), Rx flag, and regional pricing flow from Head Office to branches on sync.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-md whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Medicine
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900">
          {statusMsg}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleCreate}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 text-xs"
        >
          <h3 className="text-sm font-semibold text-slate-900">New Catalogue SKU</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">Barcode</label>
              <input
                type="text"
                required
                value={newMed.barcode}
                onChange={(e) => setNewMed({ ...newMed, barcode: e.target.value })}
                placeholder="8901100100999"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Brand Name</label>
              <input
                type="text"
                required
                value={newMed.brandName}
                onChange={(e) => setNewMed({ ...newMed, brandName: e.target.value })}
                placeholder="e.g. Sergel 20"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Generic Name</label>
              <input
                type="text"
                required
                value={newMed.genericName}
                onChange={(e) => setNewMed({ ...newMed, genericName: e.target.value })}
                placeholder="e.g. Esomeprazole"
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Strength</label>
              <input
                type="text"
                required
                value={newMed.strength}
                onChange={(e) => setNewMed({ ...newMed, strength: e.target.value })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Strips / Box</label>
              <input
                type="number"
                min={1}
                value={newMed.stripsPerBox}
                onChange={(e) =>
                  setNewMed({ ...newMed, stripsPerBox: Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Tablets / Strip</label>
              <input
                type="number"
                min={1}
                value={newMed.tabletsPerStrip}
                onChange={(e) =>
                  setNewMed({ ...newMed, tabletsPerStrip: Number(e.target.value) })
                }
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Dhaka Price ($/tab)
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                value={newMed.dhakaPrice}
                onChange={(e) => setNewMed({ ...newMed, dhakaPrice: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Chattogram Price ($/tab)
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                value={newMed.ctgPrice}
                onChange={(e) => setNewMed({ ...newMed, ctgPrice: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Sylhet Price ($/tab)
              </label>
              <input
                type="number"
                step="0.01"
                min={0.01}
                value={newMed.sylPrice}
                onChange={(e) => setNewMed({ ...newMed, sylPrice: Number(e.target.value) })}
                className="w-full px-2.5 py-1.5 border border-slate-300 rounded-md font-mono"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <label className="inline-flex items-center gap-2 font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={newMed.prescriptionOnly}
                onChange={(e) =>
                  setNewMed({ ...newMed, prescriptionOnly: e.target.checked })
                }
                className="h-4 w-4 accent-teal-700"
              />
              Prescription-Only Medicine (FR8 Gate)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="px-3 py-1.5 border border-slate-300 rounded-md text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 bg-teal-700 text-white font-semibold rounded-md hover:bg-teal-800"
              >
                Save Medicine
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-4">Medicine & Barcode</th>
                <th className="py-2.5 px-3">Pack Hierarchy</th>
                <th className="py-2.5 px-3">Dispense Rule</th>
                {REGIONS.map((r) => (
                  <th key={r} className="py-2.5 px-3 text-right">
                    {r} ($/tab · strip)
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {medicines.map((med) => (
                <tr key={med.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-4">
                    <div className="font-medium text-slate-900">
                      {med.brandName} · {med.strength} ({med.form})
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {med.genericName} · {med.barcode}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700">
                    1 box = {med.stripsPerBox} strip × {med.tabletsPerStrip} tab (
                    {med.stripsPerBox * med.tabletsPerStrip} tab)
                  </td>
                  <td className="py-2.5 px-3">
                    {med.prescriptionOnly ? (
                      <span className="text-amber-700 font-medium">Prescription Only</span>
                    ) : (
                      <span className="text-slate-600">OTC</span>
                    )}
                  </td>
                  {REGIONS.map((region) => {
                    const key = `${med.id}::${region}`;
                    const isEditing = editingKey === key;
                    const priceTab = med.regionalPrices[region];
                    const priceStrip = getUnitPrice(med, region, 'STRIP');

                    return (
                      <td key={region} className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {isEditing ? (
                          <div className="inline-flex items-center gap-1 justify-end">
                            <input
                              type="number"
                              step="0.01"
                              min={0.01}
                              value={draftPrice}
                              onChange={(e) => setDraftPrice(e.target.value)}
                              className="w-16 px-1.5 py-0.5 text-xs border border-teal-600 rounded bg-white text-right"
                            />
                            <button
                              type="button"
                              onClick={() => handleSavePrice(med.id, region)}
                              className="px-2 py-0.5 text-[11px] bg-teal-700 text-white rounded"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingKey(key);
                              setDraftPrice(priceTab.toFixed(2));
                            }}
                            title="Click to update central regional price"
                            className="hover:underline text-slate-900"
                          >
                            ${priceTab.toFixed(2)}{' '}
                            <span className="text-slate-400">(${priceStrip.toFixed(2)})</span>
                          </button>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
