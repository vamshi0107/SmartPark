import React from "react";

function TabIcon({ id, className = "h-[18px] w-[18px]" }) {
  if (id === "grid") {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  }
  if (id === "entry") {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
        <polyline points="10 17 15 12 10 7" />
        <line x1="15" y1="12" x2="3" y2="12" />
      </svg>
    );
  }
  if (id === "exit") {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
    );
  }
  if (id === "history") {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <polyline points="12 7 12 12 15 15" />
      </svg>
    );
  }
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

export default function Navbar({ activeTab, onChangeTab, user, onLogout, onOpenShift }) {
  const isAdmin = user?.role === "admin";
  const tabs = isAdmin
    ? [
        {
          id: "admin",
          label: "Admin Panel",
          activeCls: "bg-gradient-to-r from-indigo-900 to-slate-900 text-white shadow-md shadow-indigo-950/25",
        },
        {
          id: "grid",
          label: "Live Grid",
          activeCls: "bg-slate-900 text-white shadow-md shadow-slate-900/20",
        },
        {
          id: "history",
          label: "History",
          activeCls: "bg-slate-900 text-white shadow-md shadow-slate-900/20",
        },
      ]
    : [
        {
          id: "grid",
          label: "Live Grid",
          activeCls: "bg-slate-900 text-white shadow-md shadow-slate-900/20",
        },
        {
          id: "entry",
          label: "Entry Gate",
          activeCls: "bg-gradient-to-r from-blue-700 to-indigo-700 text-white shadow-md shadow-blue-900/25",
        },
        {
          id: "exit",
          label: "Exit Gate",
          activeCls: "bg-gradient-to-r from-slate-800 to-cyan-900 text-white shadow-md shadow-cyan-950/25",
        },
        {
          id: "history",
          label: "History",
          activeCls: "bg-slate-900 text-white shadow-md shadow-slate-900/20",
        },
      ];

  const displayName = user?.full_name || user?.username || "User";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join("");

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onChangeTab("grid")}
          className="flex items-center gap-3 text-left"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 via-blue-900 to-indigo-900 text-sm font-extrabold tracking-tight text-white shadow-md">
            SP
          </div>
          <div>
            <div className="text-lg font-extrabold leading-tight tracking-tight text-slate-900">
              SmartPark
            </div>
            <div className="text-xs font-medium text-slate-500">ANPR Parking Operations</div>
          </div>
        </button>

        {/* Larger, Executive Segmented Navbar */}
        <nav className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/90 bg-slate-100/90 p-1.5 shadow-inner">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onChangeTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold tracking-tight transition-all duration-200 ${
                  active
                    ? tab.activeCls
                    : "text-slate-600 hover:bg-white hover:text-slate-900 hover:shadow-sm"
                }`}
              >
                <TabIcon id={tab.id} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* User Profile & Logout */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-slate-100 text-xs font-extrabold text-slate-800">
              {initials || "SP"}
            </div>
            <div className="text-left leading-tight">
              <div className="text-sm font-bold text-slate-900">{displayName}</div>
              <div className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                {user?.role}
                {user?.employee_id ? ` · ${user.employee_id}` : ""}
              </div>
            </div>
          </div>
          {!isAdmin && (
            <button
              onClick={onOpenShift}
              className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-bold text-blue-800 transition hover:bg-blue-700 hover:text-white"
            >
              My Shift
            </button>
          )}
          <button
            onClick={onLogout}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-900 hover:text-white"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
