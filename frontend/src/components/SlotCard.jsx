import React from "react";

export default function SlotCard({ slot, onSelect }) {
  const occupied = slot.is_occupied;
  const session = slot.active_session;

  return (
    <button
      type="button"
      onClick={() => onSelect(slot)}
      className={`group flex min-h-[132px] flex-col justify-between rounded-2xl border-2 p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
        occupied
          ? "border-rose-200 bg-gradient-to-br from-rose-50 to-white hover:border-rose-400"
          : "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white hover:border-emerald-400"
      }`}
    >
      <div className="flex w-full items-center justify-between">
        <span className="font-mono text-base font-extrabold text-slate-900">
          {slot.slot_code}
        </span>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold ${
            occupied
              ? "bg-rose-100 text-rose-700"
              : "bg-emerald-100 text-emerald-700"
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${occupied ? "bg-rose-500" : "bg-emerald-500"}`} />
          {occupied ? "Busy" : "Free"}
        </span>
      </div>

      {occupied && session ? (
        <div className="my-2 space-y-1">
          <div className="inline-block max-w-full truncate rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs font-extrabold text-slate-900 shadow-sm">
            {session.plate_number}
          </div>
          <div className="font-mono text-xs font-semibold text-rose-700">
            {session.duration_mins}m · ₹{session.estimated_amount}
          </div>
        </div>
      ) : (
        <div className="my-2 flex items-center gap-1.5 text-xs font-bold text-emerald-700">
          {slot.vehicle_type === "bike" ? (
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="6" cy="17" r="3" />
              <circle cx="18" cy="17" r="3" />
              <path d="M6 17l4-9h4l4 9" />
              <path d="M10 12h6" />
            </svg>
          ) : (
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M5 17h14l-1-6-3-4H9L6 11l-1 6z" />
              <circle cx="7.5" cy="17.5" r="1.5" />
              <circle cx="16.5" cy="17.5" r="1.5" />
            </svg>
          )}
          <span>READY</span>
        </div>
      )}

      <div className="flex w-full items-center justify-between border-t border-slate-200/70 pt-2 text-xs font-medium text-slate-500">
        <span className="uppercase">{slot.vehicle_type} · {slot.distance_from_gate}m</span>
        <span className="font-mono font-semibold text-slate-700">₹{Number(slot.hourly_rate)}/hr</span>
      </div>
    </button>
  );
}
