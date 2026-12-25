"use client";

import { useState } from "react";

export type ChartMetric = "production" | "scrap" | "financials" | "stock";

export type SeriesPoint = {
  label: string;
  value: number;
  secondary?: number;
  unit?: string;
  alert?: boolean;
};

interface ParameterChartProps {
  seriesByMetric: Record<ChartMetric, SeriesPoint[]>;
}

const METRICS: { key: ChartMetric; label: string }[] = [
  { key: "production", label: "Output vs Target" },
  { key: "scrap", label: "Scrap %" },
  { key: "financials", label: "Cash & Billing (ETB)" },
  { key: "stock", label: "Stock vs Reorder" },
];

export function ParameterChart({ seriesByMetric }: ParameterChartProps) {
  const [metric, setMetric] = useState<ChartMetric>("production");
  const points = seriesByMetric[metric] ?? [];
  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(Math.abs(p.value), Math.abs(p.secondary ?? 0)))
  );

  return (
    <section className="bg-white border rounded-lg p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold text-slate-900">Graphic Breakdown</h2>
        <div role="tablist" aria-label="Dashboard metric" className="flex flex-wrap gap-1.5">
          {METRICS.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={metric === m.key}
              onClick={() => setMetric(m.key)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition ${
                metric === m.key
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-700 hover:bg-slate-200"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {points.length === 0 ? (
        <p className="text-sm text-slate-500 py-6 text-center">
          No records for this parameter yet.
        </p>
      ) : (
        <div className="space-y-3">
          {points.map((pt) => {
            const pct = Math.min(100, (Math.abs(pt.value) / maxVal) * 100);
            const targetPct =
              pt.secondary !== undefined
                ? Math.min(100, (Math.abs(pt.secondary) / maxVal) * 100)
                : null;

            return (
              <div key={pt.label} className="space-y-1">
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="font-medium text-slate-800 truncate pr-2">
                    {pt.label}
                  </span>
                  <span className={pt.alert ? "text-red-600 font-semibold" : "text-slate-600"}>
                    {pt.value.toLocaleString()}
                    {pt.unit ? ` ${pt.unit}` : ""}
                    {pt.secondary !== undefined ? ` / ${pt.secondary.toLocaleString()}` : ""}
                  </span>
                </div>
                <div className="relative h-3 rounded bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded ${
                      pt.alert ? "bg-red-600" : "bg-slate-900"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                  {targetPct !== null && (
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-amber-500"
                      style={{ left: `${targetPct}%` }}
                      title="Target / Reorder threshold"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
