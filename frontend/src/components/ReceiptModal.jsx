import React from "react";

export default function ReceiptModal({ receipt, onClose }) {
  if (!receipt) return null;

  const fmt = (iso) => (iso ? new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "—");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
      <div
        id="printable-receipt"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 pb-4">
          <div>
            <div className="text-lg font-bold text-slate-900">SmartPark Receipt</div>
            <div className="font-mono text-xs text-slate-500">
              {receipt.receipt_number || `SP-${String(receipt.id).padStart(5, "0")}`}
            </div>
          </div>
          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-700">
            PAID · Slot Freed
          </span>
        </div>

        <dl className="mt-4 space-y-2.5 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">Plate Number</dt>
            <dd className="font-mono font-bold text-slate-900">{receipt.plate_number}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Slot / Zone</dt>
            <dd className="font-medium text-slate-900">
              {receipt.slot_code} · {receipt.zone_name}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Entry Time</dt>
            <dd className="font-mono text-xs text-slate-700">{fmt(receipt.entry_time)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Exit Time</dt>
            <dd className="font-mono text-xs text-slate-700">{fmt(receipt.exit_time)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Duration</dt>
            <dd className="font-medium text-slate-900">
              {receipt.duration_mins} min ({receipt.billed_hours} hr billed)
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Rate</dt>
            <dd className="text-slate-900">₹{Number(receipt.hourly_rate)} / hr</dd>
          </div>
          {receipt.payment_mode && (
            <div className="flex justify-between">
              <dt className="text-slate-500">Payment Mode</dt>
              <dd className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold uppercase text-slate-800">
                {receipt.payment_mode}
              </dd>
            </div>
          )}
          {(receipt.entry_operator_full_name || receipt.entry_operator_name) && (
            <div className="flex justify-between">
              <dt className="text-slate-500">Entry Operator</dt>
              <dd className="text-right text-xs text-slate-800">
                {receipt.entry_operator_full_name || receipt.entry_operator_name}
                {receipt.entry_operator_id_no ? ` (${receipt.entry_operator_id_no})` : ""}
              </dd>
            </div>
          )}
          {(receipt.exit_operator_full_name || receipt.exit_operator_name) && (
            <div className="flex justify-between">
              <dt className="text-slate-500">Exit Operator</dt>
              <dd className="text-right text-xs text-slate-800">
                {receipt.exit_operator_full_name || receipt.exit_operator_name}
                {receipt.exit_operator_id_no ? ` (${receipt.exit_operator_id_no})` : ""}
              </dd>
            </div>
          )}
        </dl>

        <div className="mt-4 flex items-center justify-between border-t border-dashed border-slate-300 pt-4">
          <span className="text-sm font-semibold text-slate-900">Total Charged</span>
          <span className="font-mono text-2xl font-bold text-emerald-700">
            ₹{Number(receipt.amount_charged).toFixed(2)}
          </span>
        </div>

        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex-1 rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            Print Receipt
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-lg border border-slate-200 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
