import React, { useEffect, useState } from "react";
import Navbar from "./components/Navbar";
import ShiftSummaryModal from "./components/ShiftSummaryModal";
import AdminPanelPage from "./pages/AdminPanelPage";
import GateScannerPage from "./pages/GateScannerPage";
import HistoryPage from "./pages/HistoryPage";
import LiveGridPage from "./pages/LiveGridPage";
import LoginPage from "./pages/LoginPage";

export default function App() {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("smartpark_user");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState(() => (user?.role === "admin" ? "admin" : "grid"));
  const [prefillSlot, setPrefillSlot] = useState("");
  const [prefillPlate, setPrefillPlate] = useState("");
  const [shiftOpen, setShiftOpen] = useState(false);

  useEffect(() => {
    const onForceLogout = () => setUser(null);
    window.addEventListener("smartpark:logout", onForceLogout);
    return () => window.removeEventListener("smartpark:logout", onForceLogout);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("smartpark_token");
    localStorage.removeItem("smartpark_user");
    setUser(null);
  };

  const handleQuickEntry = (slotCode) => {
    setPrefillSlot(slotCode);
    setPrefillPlate("");
    setActiveTab("entry");
  };

  const handleQuickExit = (plate) => {
    setPrefillPlate(plate);
    setPrefillSlot("");
    setActiveTab("exit");
  };

  if (!user) {
    return (
      <LoginPage
        onLoginSuccess={(u) => {
          setUser(u);
          setActiveTab(u.role === "admin" ? "admin" : "grid");
        }}
      />
    );
  }

  const isAdmin = user.role === "admin";
  let currentTab = activeTab;
  if (isAdmin && (activeTab === "entry" || activeTab === "exit")) {
    currentTab = "admin";
  } else if (!isAdmin && activeTab === "admin") {
    currentTab = "grid";
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar
        activeTab={currentTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          if (tab !== "entry") setPrefillSlot("");
          if (tab !== "exit") setPrefillPlate("");
        }}
        user={user}
        onLogout={handleLogout}
        onOpenShift={() => setShiftOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-5 py-7">
        {currentTab === "grid" && (
          <LiveGridPage
            readOnly={isAdmin}
            onQuickEntry={handleQuickEntry}
            onQuickExit={handleQuickExit}
          />
        )}
        {!isAdmin && currentTab === "entry" && (
          <GateScannerPage
            key="entry-gate"
            gateMode="entry"
            initialSlotCode={prefillSlot}
            onJumpToExit={handleQuickExit}
          />
        )}
        {!isAdmin && currentTab === "exit" && (
          <GateScannerPage
            key="exit-gate"
            gateMode="exit"
            initialPlate={prefillPlate}
          />
        )}
        {currentTab === "history" && <HistoryPage />}
        {currentTab === "admin" && isAdmin && <AdminPanelPage />}
      </main>

      {!isAdmin && <ShiftSummaryModal open={shiftOpen} onClose={() => setShiftOpen(false)} />}
    </div>
  );
}
