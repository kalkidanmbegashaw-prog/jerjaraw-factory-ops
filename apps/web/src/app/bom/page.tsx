"use client";

import { useCallback, useEffect, useState } from "react";

type StockItem = {
  itemId: string;
  sku: string;
  name: string;
  itemType: string;
  unit: string;
};

type Bom = {
  id: string;
  finishedItemId: string;
  finishedItemName: string;
  finishedItemSku: string;
  finishedItemUnit: string;
  batchOutputQty: number;
  lines: {
    rawItemId: string;
    rawItemName: string;
    rawItemUnit: string;
    requiredQty: number;
  }[];
};

type DraftLine = { rawItemId: string; requiredQty: string };

const API = process.env.NEXT_PUBLIC_API_URL;

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("access_token") ?? ""}`,
  };
}

export default function BomPage() {
  const [boms, setBoms] = useState<Bom[]>([]);
  const [items, setItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [finishedItemId, setFinishedItemId] = useState("");
  const [batchOutputQty, setBatchOutputQty] = useState("100");
  const [lines, setLines] = useState<DraftLine[]>([{ rawItemId: "", requiredQty: "" }]);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [bomRes, stockRes] = await Promise.all([
        fetch(`${API}/api/v1/production/boms`, { headers: authHeaders() }),
        fetch(`${API}/api/v1/inventory/stock`, { headers: authHeaders() }),
      ]);
      if (!bomRes.ok || !stockRes.ok) {
        throw new Error("Failed to load BOMs. Please sign in as Owner first.");
      }
      const bomJson = await bomRes.json();
      const stockJson = await stockRes.json();
      setBoms(bomJson.data);
      setItems(stockJson.data);

      const fg = stockJson.data.find((i: StockItem) => i.itemType === "finished_good");
      const rm = stockJson.data.find((i: StockItem) => i.itemType !== "finished_good");
      if (fg && !finishedItemId) setFinishedItemId(fg.itemId);
      if (rm && lines.length === 1 && !lines[0].rawItemId) {
        setLines([{ rawItemId: rm.itemId, requiredQty: "" }]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [finishedItemId, lines]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const finishedItems = items.filter((i) => i.itemType === "finished_good");
  const materialItems = items.filter((i) => i.itemType !== "finished_good");

  function updateLine(idx: number, patch: Partial<DraftLine>) {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  }

  function addLine() {
    setLines((prev) => [
      ...prev,
      { rawItemId: materialItems[0]?.itemId ?? "", requiredQty: "" },
    ]);
  }

  function removeLine(idx: number) {
    setLines((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleCreateBom(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const cleanLines = lines
        .filter((l) => l.rawItemId && Number(l.requiredQty) > 0)
        .map((l) => ({
          rawItemId: l.rawItemId,
          requiredQty: Number(l.requiredQty),
        }));

      if (cleanLines.length === 0) {
        throw new Error("Add at least one raw material with quantity > 0.");
      }

      const res = await fetch(`${API}/api/v1/production/boms`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          finishedItemId,
          batchOutputQty: Number(batchOutputQty),
          lines: cleanLines,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Failed to create BOM (${res.status})`);

      setShowCreate(false);
      setBatchOutputQty("100");
      setLines([{ rawItemId: materialItems[0]?.itemId ?? "", requiredQty: "" }]);
      setNotice("BOM recipe created and now available on the mobile floor app.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save BOM");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Bill of Materials (BOM) Recipes</h1>
          <p className="text-sm text-slate-500">
            Supervisors select these recipes on mobile to auto-deduct resin &amp; packaging per shift.
          </p>
        </div>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800"
        >
          {showCreate ? "Close Builder" : "+ New BOM Recipe"}
        </button>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-green-50 border border-green-200 text-green-800 text-sm px-4 py-3 rounded-lg">
          {notice}
        </div>
      )}

      {showCreate && (
        <form onSubmit={handleCreateBom} className="bg-white border rounded-xl p-5 space-y-4">
          <h2 className="font-semibold">Build New BOM Recipe</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">Finished Product</label>
              <select
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                value={finishedItemId}
                onChange={(e) => setFinishedItemId(e.target.value)}
                required
              >
                {finishedItems.map((i) => (
                  <option key={i.itemId} value={i.itemId}>
                    {i.sku} — {i.name} ({i.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Standard Batch Output Qty</label>
              <input
                type="number"
                step="any"
                min="0.001"
                className="w-full border rounded-lg px-3 py-2 text-sm"
                value={batchOutputQty}
                onChange={(e) => setBatchOutputQty(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold">
                Ingredients Required per Standard Batch
              </label>
              <button
                type="button"
                onClick={addLine}
                className="text-xs text-blue-700 font-semibold hover:underline"
              >
                + Add Ingredient
              </button>
            </div>
            {lines.map((line, idx) => (
              <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
                <select
                  className="md:col-span-8 border rounded-lg px-3 py-2 text-sm bg-white"
                  value={line.rawItemId}
                  onChange={(e) => updateLine(idx, { rawItemId: e.target.value })}
                  required
                >
                  {materialItems.map((m) => (
                    <option key={m.itemId} value={m.itemId}>
                      {m.sku} — {m.name} ({m.unit})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  step="any"
                  min="0.001"
                  placeholder="Qty"
                  className="md:col-span-3 border rounded-lg px-3 py-2 text-sm"
                  value={line.requiredQty}
                  onChange={(e) => updateLine(idx, { requiredQty: e.target.value })}
                  required
                />
                {lines.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeLine(idx)}
                    className="md:col-span-1 text-xs text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 text-sm border rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save BOM Recipe"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="text-sm text-slate-500">Loading BOM recipes...</p>
      ) : boms.length === 0 ? (
        <div className="bg-white border rounded-lg p-8 text-center text-slate-500">
          No active BOM recipes yet. Click &ldquo;+ New BOM Recipe&rdquo; to create one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {boms.map((bom) => (
            <div key={bom.id} className="bg-white border rounded-xl p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-xs font-mono text-slate-500">{bom.finishedItemSku}</span>
                  <h3 className="font-semibold text-base">{bom.finishedItemName}</h3>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
                  Batch: {bom.batchOutputQty.toLocaleString()} {bom.finishedItemUnit}
                </span>
              </div>
              <table className="w-full text-xs text-left border-t">
                <thead>
                  <tr className="text-slate-500 border-b">
                    <th className="py-2">Raw Material / Packaging</th>
                    <th className="py-2 text-right">Qty per Batch</th>
                  </tr>
                </thead>
                <tbody>
                  {bom.lines.map((l) => (
                    <tr key={l.rawItemId} className="border-b last:border-0">
                      <td className="py-1.5">{l.rawItemName}</td>
                      <td className="py-1.5 text-right font-semibold">
                        {l.requiredQty.toLocaleString()} {l.rawItemUnit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
