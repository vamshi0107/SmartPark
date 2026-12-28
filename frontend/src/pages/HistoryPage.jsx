import React, { useEffect, useState } from "react";
import api from "../api/client";
import ReceiptModal from "../components/ReceiptModal";

export default function HistoryPage() {
  const [sessions, setSessions] = useState([]);
  const [plateFilter, setPlateFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState(null);

  const loadSessions = async () => {
    setLoading(true);
    try {
      const params = {};
      if (plateFilter.trim()) params.plate = plateFilter.trim();
      if (statusFilter) params.status = statusFilter;
      const { data } = await api.get("/sessions/", { params });
      setSessions(data.results || data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
  }, [statusFilter]);

  const fmt = (iso) =>
    iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }) : "—";

  const activeCount = sessions.filter((s) => s.status === "active").length;
  const completedCount = sessions.filter((s) => s.status === "completed").length;
  const totalShownFee = sessions.reduce(
    (sum, s) => sum + (s.amount_charged ? Number(s.amount_charged) : 0),
    0
  );

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-700 p-6 text-white shadow-md">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
            Session Audit Trail
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
            Parking History & Billing
          </h1>
          <p className="text-sm text-slate-300">
            Search any vehicle plate, filter active vs. completed stays, and reprint official parking receipts.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadSessions();
          }}
          className="flex flex-wrap items-center gap-2"
        >
          <input
            type="text"
            value={plateFilter}
            onChange={(e) => setPlateFilter(e.target.value.toUpperCase())}
            placeholder="Search plate (TS09...)"
            className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 font-mono text-xs uppercase text-white placeholder-slate-300 outline-none focus:border-white"
          />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-xl border border-white/20 bg-white px-3 py-2 text-xs font-semibold text-slate-800 outline-none"
          >
            <option value="">All Status</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
          </select>
          <button
            type="submit"
            className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-indigo-400"
          >
            Search
          </button>
        </form>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Sessions Shown</div>
          <div className="mt-2 font-mono text-3xl font-extrabold text-slate-900">{sessions.length}</div>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Currently Parked</div>
          <div className="mt-2 font-mono text-3xl font-extrabold text-indigo-700">{activeCount}</div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Completed</div>
          <div className="mt-2 font-mono text-3xl font-extrabold text-slate-900">{completedCount}</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Revenue Shown</div>
          <div className="mt-2 font-mono text-3xl font-extrabold text-emerald-700">₹{totalShownFee}</div>
        </div>
      </div>

      {/* Table */}
      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full min-w-[820px] text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
            <tr>
              <th className="px-5 py-3.5 font-semibold">Receipt / ID</th>
              <th className="px-5 py-3.5 font-semibold">Plate Number</th>
              <th className="px-5 py-3.5 font-semibold">Lot</th>
              <th className="px-5 py-3.5 font-semibold">Entry</th>
              <th className="px-5 py-3.5 font-semibold">Exit</th>
              <th className="px-5 py-3.5 font-semibold">Fee</th>
              <th className="px-5 py-3.5 font-semibold">OCR</th>
              <th className="px-5 py-3.5 font-semibold">Status</th>
              <th className="px-5 py-3.5 text-right font-semibold">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={9} className="px-5 py-12 text-center text-sm text-slate-500">
                  Loading parking history...
                </td>
              </tr>
            ) : sessions.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-5 py-12 text-center text-sm text-slate-500">
                  No parking sessions match your filter.
                </td>
              </tr>
            ) : (
              sessions.map((s) => (
                <tr key={s.id} className="transition hover:bg-slate-50/80">
                  <td className="px-5 py-3.5 font-mono text-xs font-bold text-indigo-700">
                    {s.receipt_number || `SP-${String(s.id).padStart(5, "0")}`}
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-extrabold text-slate-900">
                      {s.plate_number}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs font-bold text-slate-800">
                    {s.slot_code}
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{fmt(s.entry_time)}</td>
                  <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{fmt(s.exit_time)}</td>
                  <td className="px-5 py-3.5 font-mono text-sm font-extrabold text-emerald-700">
                    {s.amount_charged ? `₹${Number(s.amount_charged)}` : "—"}
                  </td>
                  <td className="px-5 py-3.5">
                    {s.manual_override ? (
                      <span className="rounded-md bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                        Override
                      </span>
                    ) : (
                      <span className="rounded-md bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        Auto
                      </span>
                    )}
                  </td>
                  <td className="px-5 py-3.5">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        s.status === "active"
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {s.status}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    {s.status === "completed" ? (
                      <button
                        onClick={() =>
                          setReceipt({
                            ...s,
                            receipt_number: s.receipt_number || `SP-${String(s.id).padStart(5, "0")}`,
                          })
                        }
                        className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                      >
                        Receipt
                      </button>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">Parked</span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
