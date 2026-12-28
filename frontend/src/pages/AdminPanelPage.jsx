import React, { useEffect, useState } from "react";
import api from "../api/client";
import ReceiptModal from "../components/ReceiptModal";
import AnalyticsPage from "./AnalyticsPage";

const SUB_TABS = [
  { id: "analytics", label: "Analytics" },
  { id: "operators", label: "Gate Operators" },
  { id: "shifts", label: "Employee Shifts" },
  { id: "receipts", label: "All Receipts" },
];

const EMPTY_FORM = {
  username: "",
  first_name: "",
  last_name: "",
  employee_id: "",
  phone_number: "",
  shift: "morning",
  email: "",
  password: "",
  is_active: true,
};

const SHIFT_LABELS = {
  morning: "Morning (6 AM – 2 PM)",
  evening: "Evening (2 PM – 10 PM)",
  night: "Night (10 PM – 6 AM)",
};

export default function AdminPanelPage() {
  const [subTab, setSubTab] = useState("analytics");

  // Operators state
  const [operators, setOperators] = useState([]);
  const [opLoading, setOpLoading] = useState(false);
  const [showOpModal, setShowOpModal] = useState(false);
  const [editingOp, setEditingOp] = useState(null);
  const [opForm, setOpForm] = useState(EMPTY_FORM);
  const [opError, setOpError] = useState("");
  const [opSaving, setOpSaving] = useState(false);

  // Employee Shifts state
  const [shiftDate, setShiftDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [shiftsData, setShiftsData] = useState({ date: "", totals: null, shifts: [] });
  const [shiftsLoading, setShiftsLoading] = useState(false);

  // Receipts state
  const [receiptsData, setReceiptsData] = useState({
    count: 0,
    total_revenue: 0,
    payment_breakdown: { cash: 0, upi: 0, card: 0 },
    receipts: [],
  });
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [receiptQuery, setReceiptQuery] = useState("");
  const [plateQuery, setPlateQuery] = useState("");
  const [paymentFilter, setPaymentFilter] = useState("");
  const [selectedReceipt, setSelectedReceipt] = useState(null);

  const loadOperators = async () => {
    setOpLoading(true);
    try {
      const { data } = await api.get("/auth/operators/");
      setOperators(Array.isArray(data) ? data : data.results || []);
    } finally {
      setOpLoading(false);
    }
  };

  const loadShifts = async (targetDate = shiftDate) => {
    setShiftsLoading(true);
    try {
      const { data } = await api.get("/auth/operators/shifts/", {
        params: { date: targetDate },
      });
      setShiftsData(data);
    } finally {
      setShiftsLoading(false);
    }
  };

  const loadReceipts = async (modeOverride = paymentFilter) => {
    setReceiptLoading(true);
    try {
      const params = {};
      if (plateQuery.trim()) params.plate = plateQuery.trim();
      if (receiptQuery.trim()) params.receipt = receiptQuery.trim();
      if (modeOverride) params.payment_mode = modeOverride;
      const { data } = await api.get("/receipts/", { params });
      setReceiptsData(data);
    } finally {
      setReceiptLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === "operators") loadOperators();
    if (subTab === "shifts") loadShifts(shiftDate);
    if (subTab === "receipts") loadReceipts(paymentFilter);
  }, [subTab]);

  const openAddOperator = () => {
    setEditingOp(null);
    setOpForm(EMPTY_FORM);
    setOpError("");
    setShowOpModal(true);
  };

  const openEditOperator = (op) => {
    setEditingOp(op);
    setOpForm({
      username: op.username || "",
      first_name: op.first_name || "",
      last_name: op.last_name || "",
      employee_id: op.employee_id || "",
      phone_number: op.phone_number || "",
      shift: op.shift || "morning",
      email: op.email || "",
      password: "",
      is_active: op.is_active,
    });
    setOpError("");
    setShowOpModal(true);
  };

  const handleSaveOperator = async (e) => {
    e.preventDefault();
    setOpError("");
    setOpSaving(true);
    try {
      const payload = { ...opForm };
      if (!payload.password) delete payload.password;
      if (editingOp) {
        await api.patch(`/auth/operators/${editingOp.id}/`, payload);
      } else {
        await api.post("/auth/operators/", { ...payload, role: "operator" });
      }
      setShowOpModal(false);
      await loadOperators();
    } catch (err) {
      const data = err.response?.data;
      setOpError(
        typeof data === "string"
          ? data
          : Object.values(data || {}).flat().join(" ") || "Could not save operator."
      );
    } finally {
      setOpSaving(false);
    }
  };

  const fmt = (iso) =>
    iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" }) : "—";

  return (
    <div className="space-y-5">
      {/* Admin Header + Sub-nav */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-900">Admin Panel</h1>
          <p className="text-xs text-slate-500">
            Admin-only access: analytics, gate operator directory, and complete receipts ledger.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {SUB_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`rounded-md px-3.5 py-1.5 text-xs font-semibold transition ${
                subTab === t.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Sub-tab 1: Analytics */}
      {subTab === "analytics" && <AnalyticsPage />}

      {/* Sub-tab 2: Gate Operators Directory */}
      {subTab === "operators" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Gate Operator Details</h2>
              <p className="text-xs text-slate-500">
                Manage operator names, employee ID numbers, phone numbers, and shift activity.
              </p>
            </div>
            <button
              onClick={openAddOperator}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              + Add Gate Operator
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">ID No</th>
                  <th className="px-4 py-3 font-semibold">Candidate Name</th>
                  <th className="px-4 py-3 font-semibold">Assigned Shift</th>
                  <th className="px-4 py-3 font-semibold">Phone Number</th>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Entries / Exits</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {opLoading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      Loading gate operators...
                    </td>
                  </tr>
                ) : operators.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                      No gate operators added yet.
                    </td>
                  </tr>
                ) : (
                  operators.map((op) => (
                    <tr key={op.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-indigo-700">
                        {op.employee_id || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{op.full_name}</div>
                        <div className="font-mono text-slate-500">@{op.username}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-800">
                          {SHIFT_LABELS[op.shift] || "Morning (6 AM – 2 PM)"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {op.phone_number || "—"}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{op.email || "—"}</td>
                      <td className="px-4 py-3 font-mono">
                        <span className="text-indigo-700 font-semibold">{op.entries_handled}</span>
                        <span className="text-slate-400"> / </span>
                        <span className="text-emerald-700 font-semibold">{op.exits_handled}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 font-semibold ${
                            op.is_active
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-rose-100 text-rose-700"
                          }`}
                        >
                          {op.is_active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => openEditOperator(op)}
                          className="font-semibold text-indigo-600 hover:underline"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Employee Shifts Reconciliation */}
      {subTab === "shifts" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Employee Shift Details</h2>
              <p className="text-xs text-slate-500">
                Daily shift reconciliation per gate operator — entries, exits, overrides, and payment collections.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={shiftDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setShiftDate(val);
                  loadShifts(val);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                onClick={() => loadShifts(shiftDate)}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Refresh
              </button>
            </div>
          </div>

          {shiftsData.totals && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Total Check-Ins</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-blue-700">
                  {shiftsData.totals.entries}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Total Check-Outs</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-cyan-800">
                  {shiftsData.totals.exits}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">UPI</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                  ₹{Number(shiftsData.totals.payment_breakdown.upi).toFixed(0)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Cash</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                  ₹{Number(shiftsData.totals.payment_breakdown.cash).toFixed(0)}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                <div className="text-xs text-slate-500">Card</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-slate-900">
                  ₹{Number(shiftsData.totals.payment_breakdown.card).toFixed(0)}
                </div>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                <div className="text-xs text-emerald-700">Shift Total</div>
                <div className="mt-1 font-mono text-xl font-extrabold text-emerald-700">
                  ₹{Number(shiftsData.totals.total_collected).toFixed(0)}
                </div>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">ID No</th>
                  <th className="px-4 py-3 font-semibold">Candidate Name</th>
                  <th className="px-4 py-3 font-semibold">Shift Timing</th>
                  <th className="px-4 py-3 font-semibold">Phone</th>
                  <th className="px-4 py-3 font-semibold">Check-Ins</th>
                  <th className="px-4 py-3 font-semibold">Check-Outs</th>
                  <th className="px-4 py-3 font-semibold">Overrides</th>
                  <th className="px-4 py-3 font-semibold">UPI</th>
                  <th className="px-4 py-3 font-semibold">Cash</th>
                  <th className="px-4 py-3 font-semibold">Card</th>
                  <th className="px-4 py-3 text-right font-semibold">Total Collected</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shiftsLoading ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                      Loading shift details...
                    </td>
                  </tr>
                ) : (shiftsData.shifts || []).length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                      No employee shifts found for {shiftDate}.
                    </td>
                  </tr>
                ) : (
                  shiftsData.shifts.map((sh) => (
                    <tr key={sh.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-indigo-700">
                        {sh.employee_id || "—"}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{sh.full_name}</div>
                        <div className="font-mono text-slate-500">@{sh.username}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-800">
                          {sh.shift_label || SHIFT_LABELS[sh.shift] || "Morning (6 AM – 2 PM)"}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-700">
                        {sh.phone_number || "—"}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-blue-700">
                        {sh.entries_count}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-cyan-800">
                        {sh.exits_count}
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-amber-700">
                        {sh.overrides_count}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-800">
                        ₹{Number(sh.payment_breakdown.upi).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-800">
                        ₹{Number(sh.payment_breakdown.cash).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-800">
                        ₹{Number(sh.payment_breakdown.card).toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                        ₹{Number(sh.total_collected).toFixed(2)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sub-tab 4: All Receipts Ledger */}
      {subTab === "receipts" && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total Receipts</div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                {receiptsData.count}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
              <div className="text-xs text-emerald-700">Total Collected</div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-700">
                ₹{receiptsData.total_revenue}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">UPI</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                ₹{Number(receiptsData.payment_breakdown?.upi || 0).toFixed(0)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Cash</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                ₹{Number(receiptsData.payment_breakdown?.cash || 0).toFixed(0)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Card</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                ₹{Number(receiptsData.payment_breakdown?.card || 0).toFixed(0)}
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadReceipts(paymentFilter);
            }}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3"
          >
            <input
              type="text"
              value={receiptQuery}
              onChange={(e) => setReceiptQuery(e.target.value.toUpperCase())}
              placeholder="Receipt No (SP-00018)"
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs uppercase outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              value={plateQuery}
              onChange={(e) => setPlateQuery(e.target.value.toUpperCase())}
              placeholder="Plate Number"
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs uppercase outline-none focus:border-indigo-500"
            />
            <select
              value={paymentFilter}
              onChange={(e) => {
                const mode = e.target.value;
                setPaymentFilter(mode);
                loadReceipts(mode);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-500"
            >
              <option value="">All Payment Modes</option>
              <option value="upi">UPI</option>
              <option value="cash">Cash</option>
              <option value="card">Card</option>
            </select>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Filter Receipts
            </button>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Receipt No</th>
                  <th className="px-4 py-3 font-semibold">Plate</th>
                  <th className="px-4 py-3 font-semibold">Slot / Zone</th>
                  <th className="px-4 py-3 font-semibold">Entry → Exit</th>
                  <th className="px-4 py-3 font-semibold">Duration</th>
                  <th className="px-4 py-3 font-semibold">Entry Operator</th>
                  <th className="px-4 py-3 font-semibold">Exit Operator</th>
                  <th className="px-4 py-3 font-semibold">Amount</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {receiptLoading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                      Loading receipts...
                    </td>
                  </tr>
                ) : receiptsData.receipts.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                      No receipts found.
                    </td>
                  </tr>
                ) : (
                  receiptsData.receipts.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono font-bold text-indigo-700">
                        {r.receipt_number}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-slate-900">
                        {r.plate_number}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-semibold">{r.slot_code}</div>
                        <div className="text-slate-500">{r.zone_name}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-600">
                        <div>{fmt(r.entry_time)}</div>
                        <div>→ {fmt(r.exit_time)}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div>{r.duration_mins} min</div>
                        <div className="text-slate-500">
                          {r.billed_hours} hr × ₹{Number(r.hourly_rate)}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-medium">
                          {r.entry_operator_full_name || r.entry_operator_name || "—"}
                        </div>
                        <div className="font-mono text-slate-500">
                          {r.entry_operator_id_no || ""}
                          {r.entry_operator_phone ? ` · ${r.entry_operator_phone}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div className="font-medium">
                          {r.exit_operator_full_name || r.exit_operator_name || "—"}
                        </div>
                        <div className="font-mono text-slate-500">
                          {r.exit_operator_id_no || ""}
                          {r.exit_operator_phone ? ` · ${r.exit_operator_phone}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-emerald-700">
                        <div>₹{Number(r.amount_charged).toFixed(2)}</div>
                        <div className="text-xs font-semibold uppercase text-slate-500">
                          {r.payment_mode || "upi"}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setSelectedReceipt(r)}
                          className="font-semibold text-indigo-600 hover:underline"
                        >
                          View / Print
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Operator Modal */}
      {showOpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveOperator}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              {editingOp ? `Edit Operator — ${editingOp.username}` : "Add Gate Operator"}
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="mb-1 block font-medium text-slate-700">First Name</label>
                <input
                  required
                  value={opForm.first_name}
                  onChange={(e) => setOpForm({ ...opForm, first_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Last Name</label>
                <input
                  value={opForm.last_name}
                  onChange={(e) => setOpForm({ ...opForm, last_name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Employee ID No</label>
                <input
                  required
                  value={opForm.employee_id}
                  onChange={(e) => setOpForm({ ...opForm, employee_id: e.target.value.toUpperCase() })}
                  placeholder="OP-103"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono uppercase outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Phone Number</label>
                <input
                  required
                  value={opForm.phone_number}
                  onChange={(e) => setOpForm({ ...opForm, phone_number: e.target.value })}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">Username</label>
                <input
                  required
                  disabled={Boolean(editingOp)}
                  value={opForm.username}
                  onChange={(e) => setOpForm({ ...opForm, username: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono outline-none focus:border-indigo-500 disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-slate-700">
                  {editingOp ? "New Password (optional)" : "Password"}
                </label>
                <input
                  type="password"
                  required={!editingOp}
                  minLength={6}
                  value={opForm.password}
                  onChange={(e) => setOpForm({ ...opForm, password: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>
              <div className="col-span-2">
                <label className="mb-1 block font-medium text-slate-700">Assigned Shift</label>
                <select
                  value={opForm.shift}
                  onChange={(e) => setOpForm({ ...opForm, shift: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 outline-none focus:border-indigo-500"
                >
                  <option value="morning">Morning (6 AM – 2 PM)</option>
                  <option value="evening">Evening (2 PM – 10 PM)</option>
                  <option value="night">Night (10 PM – 6 AM)</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 block font-medium text-slate-700">Email</label>
                <input
                  type="email"
                  value={opForm.email}
                  onChange={(e) => setOpForm({ ...opForm, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </div>
              <label className="col-span-2 flex items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={opForm.is_active}
                  onChange={(e) => setOpForm({ ...opForm, is_active: e.target.checked })}
                  className="rounded border-slate-300"
                />
                Account Active (can log in to Gate Scanner)
              </label>
            </div>

            {opError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {opError}
              </div>
            )}

            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={opSaving}
                className="flex-1 rounded-lg bg-indigo-600 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {opSaving ? "Saving..." : "Save Operator"}
              </button>
              <button
                type="button"
                onClick={() => setShowOpModal(false)}
                className="flex-1 rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      <ReceiptModal receipt={selectedReceipt} onClose={() => setSelectedReceipt(null)} />
    </div>
  );
}
