import React, { useEffect, useState } from "react";
import api from "../api/client";
import ReceiptModal from "../components/ReceiptModal";
import SlotCard from "../components/SlotCard";

export default function LiveGridPage({ onQuickEntry, onQuickExit, readOnly = false }) {
  const [slots, setSlots] = useState([]);
  const [summary, setSummary] = useState({ total_slots: 0, occupied_slots: 0, free_slots: 0 });
  const [filter, setFilter] = useState("all");
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const loadSlots = async () => {
    try {
      setError("");
      const { data } = await api.get("/slots/");
      setSlots(data.slots || []);
      setSummary(data.summary || { total_slots: 0, occupied_slots: 0, free_slots: 0 });
    } catch (err) {
      setError(err.response?.data?.detail || "Failed to load parking slots.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSlots();
  }, []);

  const handleDirectCheckout = async (plate) => {
    setBusy(true);
    try {
      const { data } = await api.post("/sessions/exit/", { plate_number: plate });
      setSelectedSlot(null);
      setReceipt(data.receipt);
      await loadSlots();
    } catch (err) {
      setError(err.response?.data?.detail || "Checkout failed.");
    } finally {
      setBusy(false);
    }
  };

  const filtered = slots.filter((s) => {
    if (filter === "free") return !s.is_occupied;
    if (filter === "occupied") return s.is_occupied;
    if (filter === "car") return s.vehicle_type === "car";
    if (filter === "bike") return s.vehicle_type === "bike";
    return true;
  });

  const zones = [...new Set(filtered.map((s) => s.zone_name))];
  const occPct = summary.total_slots
    ? Math.round((summary.occupied_slots / summary.total_slots) * 100)
    : 0;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-900 p-6 text-white shadow-md">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            Real-Time Floor Monitor
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
            Live Parking Grid
          </h1>
          <p className="text-sm text-slate-300">
            Click any free slot to check in a vehicle, or any occupied slot to inspect duration and check out.
          </p>
        </div>

        <div className="w-full max-w-xs space-y-2 rounded-xl bg-white/10 p-4 backdrop-blur-sm">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-200">Overall Occupancy</span>
            <span className="font-mono text-white">{occPct}%</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-500"
              style={{ width: `${occPct}%` }}
            />
          </div>
          <div className="flex justify-between font-mono text-xs text-slate-300">
            <span>{summary.occupied_slots} occupied</span>
            <span>{summary.free_slots} free</span>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Capacity</div>
          <div className="mt-2 font-mono text-3xl font-extrabold text-slate-900">{summary.total_slots}</div>
          <div className="mt-1 text-xs text-slate-500">Car & Bike bays combined</div>
        </div>
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Available Now</div>
          <div className="mt-2 font-mono text-3xl font-extrabold text-emerald-700">{summary.free_slots}</div>
          <div className="mt-1 text-xs text-emerald-700/80">Ready for auto-assignment</div>
        </div>
        <div className="rounded-2xl border border-rose-200 bg-rose-50/60 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-rose-700">Occupied Lots</div>
          <div className="mt-2 font-mono text-3xl font-extrabold text-rose-700">{summary.occupied_slots}</div>
          <div className="mt-1 text-xs text-rose-700/80">Active sessions running</div>
        </div>
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 shadow-sm">
          <div className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Occupancy Rate</div>
          <div className="mt-2 font-mono text-3xl font-extrabold text-indigo-700">{occPct}%</div>
          <div className="mt-1 text-xs text-indigo-700/80">Synced live from database</div>
        </div>
      </div>

      {/* Filters & Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: "all", label: "All Slots" },
            { id: "free", label: "Available" },
            { id: "occupied", label: "Occupied" },
            { id: "car", label: "Cars" },
            { id: "bike", label: "Bikes" },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
                filter === f.id
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button
          onClick={loadSlots}
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
        >
          ↻ Refresh Grid
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-14 text-center text-sm text-slate-500">
          Loading parking grid...
        </div>
      ) : (
        zones.map((zoneName) => {
          const zoneSlots = filtered.filter((s) => s.zone_name === zoneName);
          const freeInZone = zoneSlots.filter((s) => !s.is_occupied).length;
          return (
            <section key={zoneName} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-base font-extrabold text-slate-900">{zoneName}</h2>
                <span className="rounded-full bg-emerald-50 px-3 py-1 font-mono text-xs font-bold text-emerald-700">
                  {freeInZone} / {zoneSlots.length} free
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {zoneSlots.map((slot) => (
                  <SlotCard key={slot.id} slot={slot} onSelect={setSelectedSlot} />
                ))}
              </div>
            </section>
          );
        })
      )}

      {/* Selected Slot Modal */}
      {selectedSlot && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-mono text-xl font-extrabold text-slate-900">
                Lot {selectedSlot.slot_code}
              </h3>
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  selectedSlot.is_occupied
                    ? "bg-rose-100 text-rose-700"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                {selectedSlot.is_occupied ? "Occupied" : "Available"}
              </span>
            </div>

            {selectedSlot.is_occupied && selectedSlot.active_session ? (
              <div className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">Vehicle</span>
                  <span className="font-mono font-extrabold text-slate-900">
                    {selectedSlot.active_session.plate_number}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Elapsed</span>
                  <span className="font-mono font-semibold">{selectedSlot.active_session.duration_mins} min</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Estimated Fee</span>
                  <span className="font-mono text-base font-extrabold text-emerald-700">
                    ₹{selectedSlot.active_session.estimated_amount}
                  </span>
                </div>

                {!readOnly ? (
                  <div className="mt-5 flex gap-2 pt-2">
                    <button
                      disabled={busy}
                      onClick={() => handleDirectCheckout(selectedSlot.active_session.plate_number)}
                      className="flex-1 rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {busy ? "Processing..." : "Checkout & Receipt"}
                    </button>
                    <button
                      onClick={() => onQuickExit(selectedSlot.active_session.plate_number)}
                      className="rounded-xl border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Exit Gate
                    </button>
                  </div>
                ) : (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs font-medium text-slate-500">
                    Admin oversight mode — gate check-out is performed by Gate Operators.
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <p className="text-sm text-slate-600">
                  {selectedSlot.zone_name} · <span className="font-mono">{selectedSlot.distance_from_gate}m</span> from gate ·{" "}
                  <span className="font-semibold">₹{Number(selectedSlot.hourly_rate)}/hr</span>
                </p>
                {!readOnly ? (
                  <button
                    onClick={() => onQuickEntry(selectedSlot.slot_code)}
                    className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
                  >
                    Open Entry Gate for {selectedSlot.slot_code}
                  </button>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-center text-xs font-medium text-slate-500">
                    Admin oversight mode — gate check-in is performed by Gate Operators.
                  </div>
                )}
              </div>
            )}

            <button
              onClick={() => setSelectedSlot(null)}
              className="mt-3 w-full rounded-xl border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
