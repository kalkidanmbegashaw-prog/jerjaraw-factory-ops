"use client";

import { ParameterChart, type ChartMetric, type SeriesPoint } from "../../components/ParameterChart";
import { useEffect, useState } from "react";

type DailySummary = {
  date: string;
  production: {
    shiftName: string;
    productName: string;
    unit: string;
    targetQty: number;
    actualGoodQty: number;
    scrapQty: number;
    scrapPct: number;
  }[];
  lowStockAlerts: {
    name: string;
    sku: string;
    unit: string;
    qtyOnHand: number;
    reorderLevel: number;
  }[];
  financials: {
    invoiced: number;
    paymentsReceived: number;
    purchaseBills: number;
    paymentsMade: number;
  };
  shareableText: string;
};

export default function DashboardPage() {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState<DailySummary | null>(null);
  const [stockRows, setStockRows] = useState([]);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setError(null);
      try {
        const res = await fetch(
          `${process.env.NEXT_PUBLIC_API_URL}/api/v1/reports/daily-summary?date=${date}`,
          {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("access_token") ?? ""}`,
            },
          }
        );
        if (!res.ok) throw new Error(`Failed to load summary (${res.status}). Please sign in first.`);
        const json = await res.json();
        setSummary(json.data);
        const stockRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/v1/inventory/stock`, { headers: { Authorization: `Bearer ${localStorage.getItem("access_token") ?? ""}` } });
        if (stockRes.ok) { const stockJson = await stockRes.json(); if (Array.isArray(stockJson?.data)) setStockRows(stockJson.data); }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load");
      }
    }
    load();
  }, [date]);

  async function copyDigest() {
    if (!summary) return;
    await navigator.clipboard.writeText(summary.shareableText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }
const seriesByMetric: Record<ChartMetric, SeriesPoint[]> = {
production: (summary?.production ?? []).map((row: any) => ({
  label: row.productName ?? row.sku ?? "Product",
  value: Number(row.actualGoodQty ?? 0),
  secondary: Number(row.targetQty ?? 0),
  unit: row.unit ?? "",
})),
scrap: (summary?.production ?? []).map((row: any) => {
  const scrapPct = Number(row.scrapPct ?? 0);
  return {
    label: row.productName ?? row.sku ?? "Product",
    value: scrapPct,
    unit: "%",
    alert: scrapPct >= 5,
  };
}),
financials: summary?.financials
  ? [
      { label: "Sales Invoiced", value: Number(summary.financials.invoicesTotal ?? 0), unit: "ETB" },
      { label: "Cash Collected", value: Number(summary.financials.paymentsReceivedTotal ?? 0), unit: "ETB" },
      { label: "Purchase Bills", value: Number(summary.financials.purchaseBillsTotal ?? 0), unit: "ETB" },
      { label: "Supplier Payments", value: Number(summary.financials.paymentsMadeTotal ?? 0), unit: "ETB" },
    ]
  : [],
stock: stockRows.map((row: any) => ({
  label: row.name,
  value: Number(row.qtyOnHand ?? 0),
  secondary: Number(row.reorderLevel ?? 0),
  unit: row.unit ?? "",
  alert: Boolean(row.isLowStock ?? Number(row.qtyOnHand ?? 0) <= Number(row.reorderLevel ?? 0)),
})),
};


  return (
    <main className="p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Daily Factory Summary</h1>
        <div className="flex items-center gap-3">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="border rounded px-3 py-1.5 text-sm bg-white"
          />
          <button
            onClick={copyDigest}
            disabled={!summary}
            className="bg-green-700 text-white px-4 py-1.5 rounded text-sm font-medium hover:bg-green-800 disabled:opacity-50"
          >
            {copied ? "Copied!" : "Copy for WhatsApp / Telegram"}
          </button>
        </div>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      {summary && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white border rounded-lg p-4">
              <p className="text-xs text-slate-500">Sales Invoiced</p>
              <p className="text-xl font-bold mt-1">
                {(summary.financials?.invoiced ?? summary.financials?.invoicesTotal ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white border rounded-lg p-4">
              <p className="text-xs text-slate-500">Cash Collected</p>
              <p className="text-xl font-bold text-green-700 mt-1">
                {(summary.financials?.paymentsReceived ?? summary.financials?.paymentsReceivedTotal ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white border rounded-lg p-4">
              <p className="text-xs text-slate-500">Supplier Payments</p>
              <p className="text-xl font-bold text-blue-700 mt-1">
                {(summary.financials?.paymentsMade ?? summary.financials?.paymentsMadeTotal ?? 0).toLocaleString()}
              </p>
            </div>
            <div className="bg-white border rounded-lg p-4">
              <p className="text-xs text-slate-500">Low Stock Alerts</p>
              <p className="text-xl font-bold text-red-600 mt-1">
                {summary.lowStockAlerts.length}
              </p>
            </div>
          </div>

          <section className="bg-white border rounded-lg p-4">
            <h2 className="font-semibold mb-3">Shift Production</h2>
            {summary.production.length === 0 ? (
              <p className="text-sm text-slate-500">No production runs logged for {date}.</p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b text-slate-500">
                    <th className="py-2">Product</th>
                    <th className="py-2">Shift</th>
                    <th className="py-2 text-right">Good / Target</th>
                    <th className="py-2 text-right">Scrap</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.production.map((p, idx) => (
                    <tr key={idx} className="border-b last:border-0">
                      <td className="py-2 font-medium">{p.productName}</td>
                      <td className="py-2">{p.shiftName}</td>
                      <td className="py-2 text-right">
                        {p.actualGoodQty} / {p.targetQty} {p.unit}
                      </td>
                      <td className="py-2 text-right text-red-600">
                        {p.scrapQty} ({p.scrapPct}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
          <ParameterChart seriesByMetric={seriesByMetric} />
      )}
    </main>
  );
}
