"use client";

import { useCallback, useEffect, useState } from "react";

type StockRow = {
  itemId: string;
  sku: string;
  name: string;
  itemType: "raw_material" | "packaging" | "finished_good";
  unit: string;
  qtyOnHand: number;
  reorderLevel: number;
  isLowStock: boolean;
};

const API = process.env.NEXT_PUBLIC_API_URL;

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${localStorage.getItem("access_token") ?? ""}`,
  };
}

export default function InventoryPage() {
  const [stock, setStock] = useState<StockRow[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add Item Form
  const [showAddItem, setShowAddItem] = useState(false);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [itemType, setItemType] = useState<"raw_material" | "packaging" | "finished_good">("raw_material");
  const [unit, setUnit] = useState("kg");
  const [reorderLevel, setReorderLevel] = useState("100");
  const [standardCost, setStandardCost] = useState("0");
  const [savingItem, setSavingItem] = useState(false);

  // Stock Movement Form
  const [showMovement, setShowMovement] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState("");
  const [movementType, setMovementType] = useState<
    "purchase_in" | "sale_out" | "scrap_waste" | "manual_adjustment"
  >("purchase_in");
  const [quantity, setQuantity] = useState("");
  const [unitCost, setUnitCost] = useState("");
  const [notes, setNotes] = useState("");
  const [savingMove, setSavingMove] = useState(false);

  const loadStock = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch(`${API}/api/v1/inventory/stock`, {
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error(`Failed to load stock (${res.status}). Please sign in first.`);
      const json = await res.json();
      setStock(json.data);
      if (json.data.length > 0 && !selectedItemId) {
        setSelectedItemId(json.data[0].itemId);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected error");
    } finally {
      setLoading(false);
    }
  }, [selectedItemId]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingItem(true);
    try {
      const res = await fetch(`${API}/api/v1/inventory/items`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          sku: sku.trim().toUpperCase(),
          name: name.trim(),
          itemType,
          unit: unit.trim(),
          reorderLevel: Number(reorderLevel) || 0,
          standardCost: Number(standardCost) || 0,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Failed to add item (${res.status})`);
      setSku("");
      setName("");
      setReorderLevel("100");
      setStandardCost("0");
      setShowAddItem(false);
      setNotice(`Item "${json.data.name}" (${json.data.sku}) created.`);
      await loadStock();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add item");
    } finally {
      setSavingItem(false);
    }
  }

  async function handleMovement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSavingMove(true);
    try {
      const res = await fetch(`${API}/api/v1/inventory/movements`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          clientRequestId: crypto.randomUUID(),
          itemId: selectedItemId,
          movementType,
          quantity: Number(quantity),
          ...(unitCost !== "" ? { unitCost: Number(unitCost) } : {}),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `Failed to log movement (${res.status})`);
      setQuantity("");
      setUnitCost("");
      setNotes("");
      setShowMovement(false);
      setNotice("Stock movement recorded.");
      await loadStock();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to log movement");
    } finally {
      setSavingMove(false);
    }
  }

  const filtered = filter === "all" ? stock : stock.filter((s) => s.itemType === filter);
  const lowCount = stock.filter((s) => s.isLowStock).length;

  return (
    <main className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Inventory On Hand</h1>
          <p className="text-sm text-slate-500">
            {stock.length} SKUs &middot;{" "}
            <span className={lowCount > 0 ? "text-red-600 font-medium" : ""}>
              {lowCount} low-stock alerts
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => {
              setShowMovement((v) => !v);
              setShowAddItem(false);
            }}
            className="bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-800"
          >
            {showMovement ? "Close Stock Entry" : "+ Stock In / Out"}
          </button>
          <button
            onClick={() => {
              setShowAddItem((v) => !v);
              setShowMovement(false);
            }}
            className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800"
          >
            {showAddItem ? "Close Add Item" : "+ Add New SKU"}
          </button>
        </div>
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

      {showAddItem && (
        <form onSubmit={handleAddItem} className="bg-white border rounded-xl p-5 space-y-4">
          <h2 className="font-semibold">Create New Inventory Item</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">SKU</label>
              <input
                className="w-full border rounded-lg px-3 py-2 text-sm font-mono"
                placeholder="e.g. RM-PP-COPOLY"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                required
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">Item Name</label>
              <input
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="e.g. Food-Grade PP Copolymer Resin"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Category</label>
              <select
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                value={itemType}
                onChange={(e) => setItemType(e.target.value as StockRow["itemType"])}
              >
                <option value="raw_material">Raw Material</option>
                <option value="packaging">Packaging</option>
                <option value="finished_good">Finished Good</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit (kg, pcs, bags)</label>
              <input
                className="w-full border rounded-lg px-3 py-2 text-sm"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                required
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Reorder Level</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                  value={reorderLevel}
                  onChange={(e) => setReorderLevel(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Std Cost (ETB)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                  value={standardCost}
                  onChange={(e) => setStandardCost(e.target.value)}
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddItem(false)}
              className="px-4 py-2 text-sm border rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingItem}
              className="bg-slate-900 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
            >
              {savingItem ? "Saving..." : "Save Item"}
            </button>
          </div>
        </form>
      )}

      {showMovement && (
        <form onSubmit={handleMovement} className="bg-white border rounded-xl p-5 space-y-4">
          <h2 className="font-semibold">Record Stock Movement</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">Item</label>
              <select
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                value={selectedItemId}
                onChange={(e) => setSelectedItemId(e.target.value)}
                required
              >
                {stock.map((s) => (
                  <option key={s.itemId} value={s.itemId}>
                    {s.sku} — {s.name} ({s.qtyOnHand} {s.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Movement Type</label>
              <select
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white"
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as typeof movementType)}
              >
                <option value="purchase_in">Purchase In (+)</option>
                <option value="sale_out">Sale Dispatch (-)</option>
                <option value="scrap_waste">Scrap / Waste (-)</option>
                <option value="manual_adjustment">Manual Adjustment (+/-)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Quantity</label>
              <input
                type="number"
                step="any"
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="e.g. 500"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Unit Cost ETB (optional)</label>
              <input
                type="number"
                step="any"
                min="0"
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="e.g. 240"
                value={unitCost}
                onChange={(e) => setUnitCost(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Notes</label>
              <input
                className="w-full border rounded-lg px-3 py-2 text-sm"
                placeholder="e.g. GRN #104 from Addis Polymer"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowMovement(false)}
              className="px-4 py-2 text-sm border rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingMove}
              className="bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-blue-800 disabled:opacity-50"
            >
              {savingMove ? "Recording..." : "Record Movement"}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-2">
        {[
          { key: "all", label: "All Items" },
          { key: "raw_material", label: "Raw Materials" },
          { key: "packaging", label: "Packaging" },
          { key: "finished_good", label: "Finished Goods" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
              filter === tab.key
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading stock...</p>
      ) : filtered.length === 0 ? (
        <div className="bg-white border rounded-lg p-8 text-center text-slate-500">
          No items match this filter. Click &ldquo;+ Add New SKU&rdquo; to create one.
        </div>
      ) : (
        <div className="bg-white border rounded-lg overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b bg-slate-50">
                <th className="p-3">SKU</th>
                <th className="p-3">Item</th>
                <th className="p-3">Type</th>
                <th className="p-3 text-right">On Hand</th>
                <th className="p-3 text-right">Reorder Level</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => (
                <tr key={row.itemId} className="border-b last:border-0 hover:bg-slate-50">
                  <td className="p-3 font-mono text-xs">{row.sku}</td>
                  <td className="p-3 font-medium">{row.name}</td>
                  <td className="p-3 capitalize text-slate-600">
                    {row.itemType.replace("_", " ")}
                  </td>
                  <td className="p-3 text-right font-semibold">
                    {row.qtyOnHand.toLocaleString()} {row.unit}
                  </td>
                  <td className="p-3 text-right text-slate-500">
                    {row.reorderLevel.toLocaleString()} {row.unit}
                  </td>
                  <td className="p-3">
                    {row.isLowStock ? (
                      <span className="px-2 py-1 rounded bg-red-100 text-red-700 text-xs font-medium">
                        Low Stock
                      </span>
                    ) : (
                      <span className="px-2 py-1 rounded bg-green-100 text-green-700 text-xs font-medium">
                        OK
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
