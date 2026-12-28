import React, { useEffect, useState } from "react";
import api from "../api/client";

export default function ShiftSummaryModal({ open, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    api
      .get("/sessions/my-shift/")
      .then((res) => setData(res.data))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [open]);

  if (!open) return null;

  const pb = data?.payment_breakdown || { cash: 0, upi: 0, card: 0 };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900 px-6 py-5 text-white">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-blue-200">
                Operator Shift Handover
              </div>
              <h2 className="mt-0.5 text-lg font-extrabold">
                {data?.operator?.full_name || "My Shift Summary"}
              </h2>
              <div className="mt-0.5 font-mono text-xs text-slate-300">
                {data?.operator?.employee_id || "—"}
                {data?.operator?.phone_number ? ` · ${data.operator.phone_number}` : ""}
              </div>
            </div>
            <span className="rounded-full bg-white/15 px-2.5 py-1 font-mono text-xs font-semibold">
              {data?.date || "Today"}
            </span>
          </div>
        </div>

        <div className="space-y-5 p-6">
          {loading || !data ? (
            <div className="py-6 text-center text-sm text-slate-500">
              {loading ? "Loading your shift summary..." : "Unable to load shift summary."}
            </div>
          ) : (
            <>
              {/* Activity Counts */}
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs text-slate-500">Check-Ins</div>
                  <div className="mt-1 font-mono text-2xl font-extrabold text-blue-700">
                    {data.entries_today}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs text-slate-500">Check-Outs</div>
                  <div className="mt-1 font-mono text-2xl font-extrabold text-cyan-800">
                    {data.exits_today}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="text-xs text-slate-500">Overrides</div>
                  <div className="mt-1 font-mono text-2xl font-extrabold text-amber-700">
                    {data.overrides_today}
                  </div>
                </div>
              </div>

              {/* Payment Breakdown */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 p-4 text-sm">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Collections by Payment Mode
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">UPI</span>
                  <span className="font-mono font-bold text-slate-900">₹{pb.upi.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Cash</span>
                  <span className="font-mono font-bold text-slate-900">₹{pb.cash.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Card</span>
                  <span className="font-mono font-bold text-slate-900">₹{pb.card.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between border-t border-dashed border-slate-300 pt-2.5">
                  <span className="font-bold text-slate-900">Total Collected (My Shift)</span>
                  <span className="font-mono text-xl font-extrabold text-emerald-700">
                    ₹{data.total_collected.toFixed(2)}
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-500">
                Scoped strictly to your own operator ID for handover reconciliation. Company-wide analytics remain admin-only.
              </p>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white transition hover:bg-slate-800"
          >
            Close Shift Summary
          </button>
        </div>
      </div>
    </div>
  );
}
