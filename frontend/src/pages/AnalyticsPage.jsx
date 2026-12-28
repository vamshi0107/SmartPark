import React, { useEffect, useState } from "react";
import api from "../api/client";

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        const [summaryRes, logsRes] = await Promise.all([
          api.get("/analytics/summary/"),
          api.get("/ocr-logs/?limit=10"),
        ]);
        setData(summaryRes.data);
        setLogs(logsRes.data.events || []);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading || !data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
        Loading analytics...
      </div>
    );
  }

  const maxEntry = Math.max(1, ...(data.peak_hours || []).map((h) => h.entries));
  const ocr = data.ocr_stats || {};

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Operations & OCR Analytics</h1>
          <p className="text-xs text-slate-500">
            SQL billing aggregations combined with MongoDB OCR telemetry (log store:{" "}
            <span className="font-mono font-semibold text-indigo-600">{ocr.storage}</span>).
          </p>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Revenue Today</div>
          <div className="mt-1 font-mono text-2xl font-bold text-emerald-700">
            ₹{data.revenue_today}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Revenue</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
            ₹{data.revenue_total}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Avg Duration</div>
          <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
            {data.avg_duration_mins}m
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">OCR Auto-Accuracy</div>
          <div className="mt-1 font-mono text-2xl font-bold text-indigo-600">
            {ocr.auto_accuracy_pct}%
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        {/* Peak Hours Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="mb-4 text-sm font-bold text-slate-900">Peak-Hour Vehicle Entries</h2>
          <div className="flex h-48 items-end justify-between gap-3">
            {(data.peak_hours || []).map((b) => {
              const pct = Math.max(6, Math.round((b.entries / maxEntry) * 100));
              return (
                <div key={b.hour} className="flex flex-1 flex-col items-center gap-1.5 h-full justify-end">
                  <span className="font-mono text-xs font-semibold text-slate-600">{b.entries}</span>
                  <div
                    className="w-full rounded-t-lg bg-indigo-500 transition-all"
                    style={{ height: `${pct}%` }}
                  />
                  <span className="font-mono text-xs text-slate-500">{b.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* OCR Auto vs Override */}
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5">
          <div>
            <h2 className="text-sm font-bold text-slate-900">ANPR Reliability</h2>
            <p className="text-xs text-slate-500">Tracked across {ocr.total_scans} logged scans</p>
          </div>

          <div className="my-4 space-y-4 text-xs">
            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-medium text-slate-700">Auto-Verified</span>
                <span className="font-mono font-bold text-emerald-700">
                  {ocr.auto_verified} ({ocr.auto_accuracy_pct}%)
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-emerald-500"
                  style={{ width: `${ocr.auto_accuracy_pct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="font-medium text-slate-700">Manual Overrides</span>
                <span className="font-mono font-bold text-amber-700">
                  {ocr.manual_overrides}
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-amber-500"
                  style={{
                    width: `${ocr.total_scans ? Math.round((ocr.manual_overrides / ocr.total_scans) * 100) : 0}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-3 text-xs text-slate-500">
            Avg OCR Latency:{" "}
            <span className="font-mono font-semibold text-slate-800">
              {ocr.avg_processing_ms} ms
            </span>
          </div>
        </div>
      </div>

      {/* Zone Breakdown + Recent OCR Events */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Zone Performance</h2>
          <div className="space-y-3">
            {(data.zone_stats || []).map((z) => (
              <div
                key={z.zone_name}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs"
              >
                <div>
                  <div className="font-semibold text-slate-900">{z.zone_name}</div>
                  <div className="text-slate-500">
                    {z.occupied_slots}/{z.total_slots} occupied · ₹{z.hourly_rate}/hr
                  </div>
                </div>
                <div className="font-mono text-sm font-bold text-emerald-700">₹{z.revenue}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Collections by Payment Mode</h2>
          <div className="space-y-3 text-xs">
            {[
              { key: "upi", label: "UPI" },
              { key: "cash", label: "Cash" },
              { key: "card", label: "Card" },
            ].map((pm) => (
              <div
                key={pm.key}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50 p-3"
              >
                <span className="font-semibold text-slate-800">{pm.label}</span>
                <span className="font-mono text-sm font-bold text-slate-900">
                  ₹{Number(data.payment_breakdown?.[pm.key] || 0).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Recent OCR Logs</h2>
          <div className="space-y-2 text-xs">
            {logs.length === 0 ? (
              <div className="text-slate-500">No OCR logs recorded yet.</div>
            ) : (
              logs.slice(0, 6).map((ev) => (
                <div
                  key={ev._id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2"
                >
                  <div>
                    <span className="font-mono font-bold text-slate-900">{ev.final_plate}</span>
                    <span className="ml-2 text-slate-500">{ev.event_type}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-500">{ev.confidence}%</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-medium ${
                        ev.manual_override
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {ev.manual_override ? "Override" : "Auto"}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
