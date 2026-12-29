import React, { useEffect, useState } from "react";
import api from "../api/client";

export default function LoginPage({ onLoginSuccess }) {
  const [username, setUsername] = useState("operator");
  const [password, setPassword] = useState("operator123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Silently wake up the Render backend as soon as the login page opens
  useEffect(() => {
    api.get("/health/").catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const { data } = await api.post("/auth/login/", { username, password });
      localStorage.setItem("smartpark_token", data.access);
      localStorage.setItem("smartpark_user", JSON.stringify(data.user));
      onLoginSuccess(data.user);
    } catch (err) {
      if (!err.response) {
        setError(
          "Cannot reach the backend API. If deployed on Vercel, deploy backend/ on Render/Railway and set VITE_API_BASE_URL in Vercel Environment Variables.",
        );
      } else {
        setError(
          err.response?.data?.detail ||
            "Invalid credentials. Check backend server & seed data.",
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (role) => {
    if (role === "admin") {
      setUsername("admin");
      setPassword("admin123");
    } else {
      setUsername("operator");
      setPassword("operator123");
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-100 via-indigo-50/40 to-emerald-50/40 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-base font-bold text-white shadow-sm">
            SP
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              SmartPark Portal
            </h1>
            <p className="text-xs text-slate-500">
              Full-Stack ANPR Parking Management System
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Username
            </label>
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              placeholder="operator"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {loading ? "Signing in..." : "Sign in with JWT Auth"}
          </button>
        </form>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <div className="mb-2 text-xs font-medium text-slate-500">
            Quick demo credentials:
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => fillDemo("operator")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50"
            >
              Gate Operator
            </button>
            <button
              type="button"
              onClick={() => fillDemo("admin")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50"
            >
              Admin
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
