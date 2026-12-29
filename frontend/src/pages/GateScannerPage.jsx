import React, { useEffect, useRef, useState } from "react";
import api from "../api/client";
import ReceiptModal from "../components/ReceiptModal";

const SCAN_INTERVAL_MS = 2500;
const PLATE_COOLDOWN_MS = 20000;
const MIN_AUTO_CONFIDENCE = 35;

export default function GateScannerPage({
  gateMode = "entry",
  initialSlotCode = "",
  initialPlate = "",
  onJumpToExit,
}) {
  const mode = gateMode;
  const isEntry = mode === "entry";

  const fileInputRef = useRef(null);
  const plateInputRef = useRef(null);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const scanBusyRef = useRef(false);
  const cooldownRef = useRef({});
  const stateRef = useRef({});

  const [inputSource, setInputSource] = useState("upload"); // "upload" | "camera"
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const [autoScan, setAutoScan] = useState(true);
  const [autoProcess, setAutoProcess] = useState(true);
  const [liveStatus, setLiveStatus] = useState("Idle");
  const [recentEvents, setRecentEvents] = useState([]);

  const [plate, setPlate] = useState(initialPlate);
  const [detectedPlate, setDetectedPlate] = useState("");
  const [vehicleType, setVehicleType] = useState("car");
  const [strategy, setStrategy] = useState("nearest");
  const [preferredSlot, setPreferredSlot] = useState(initialSlotCode);
  const [recommendedSlot, setRecommendedSlot] = useState(null);
  const [freeSlots, setFreeSlots] = useState([]);
  const [ownerName, setOwnerName] = useState("");
  const [paymentMode, setPaymentMode] = useState("upi");
  const [duplicateInfo, setDuplicateInfo] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [scanResult, setScanResult] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [receipt, setReceipt] = useState(null);

  const [parkedSlots, setParkedSlots] = useState([]);
  const [parkedLoading, setParkedLoading] = useState(false);
  const [parkedFilter, setParkedFilter] = useState("");
  const [exitingPlate, setExitingPlate] = useState("");

  stateRef.current = {
    mode,
    vehicleType,
    strategy,
    preferredSlot,
    autoProcess,
    paymentMode,
  };

  const pushEvent = (evt) => {
    setRecentEvents((prev) => [
      {
        id: `${Date.now()}-${Math.random()}`,
        time: new Date().toLocaleTimeString("en-IN"),
        ...evt,
      },
      ...prev.slice(0, 5),
    ]);
  };

  const clearUploadedImage = () => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
    if (fileInputRef.current) fileInputRef.current.value = "";
    setScanResult(null);
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
    setLiveStatus("Camera stopped");
  };

  const startCamera = async () => {
    setCameraError("");
    setFeedback(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "This browser does not support live camera access. Use Upload Image instead.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraActive(true);
      setLiveStatus("Camera live — waiting for plate...");
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setCameraError(
        err.name === "NotAllowedError"
          ? "Camera permission denied. Allow camera access in browser settings or switch to Upload Image."
          : `Could not start camera: ${err.message}`,
      );
      setCameraActive(false);
    }
  };

  const loadRecommendations = async (vType = vehicleType, strat = strategy) => {
    try {
      const { data } = await api.get("/slots/recommend/", {
        params: { vehicle_type: vType, strategy: strat },
      });
      setRecommendedSlot(data.recommended_slot || null);
      setFreeSlots(data.free_slots || []);
    } catch {
      setRecommendedSlot(null);
      setFreeSlots([]);
    }
  };

  const loadParkedVehicles = async () => {
    setParkedLoading(true);
    try {
      const { data } = await api.get("/slots/", {
        params: { is_occupied: "true" },
      });
      setParkedSlots((data.slots || []).filter((s) => s.active_session));
    } catch {
      setParkedSlots([]);
    } finally {
      setParkedLoading(false);
    }
  };

  useEffect(() => {
    if (isEntry) {
      loadRecommendations(vehicleType, strategy);
    } else {
      loadParkedVehicles();
    }
  }, [isEntry, vehicleType, strategy]);

  useEffect(() => {
    if (inputSource !== "camera") stopCamera();
  }, [inputSource]);

  useEffect(() => {
    return () => {
      stopCamera();
      setPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return "";
      });
    };
  }, []);

  const executeEntryOrExit = async ({
    targetPlate,
    rawDetected,
    scanMeta,
    vehicleTypeOverride,
    isAuto = false,
  }) => {
    const cleanPlate = targetPlate.toUpperCase().replace(/\s/g, "").trim();
    if (!cleanPlate) return;

    const effectiveVehicleType =
      vehicleTypeOverride || stateRef.current.vehicleType;
    setSubmitting(true);
    setDuplicateInfo(null);
    try {
      if (isEntry) {
        const { data } = await api.post("/sessions/entry/", {
          plate_number: cleanPlate,
          vehicle_type: effectiveVehicleType,
          owner_name: isAuto ? "" : ownerName,
          preferred_slot_code: isAuto ? "" : stateRef.current.preferredSlot,
          allocation_strategy: stateRef.current.strategy,
          detected_plate: rawDetected || cleanPlate,
          confidence: scanMeta?.confidence || 0,
          processing_time_ms: scanMeta?.processing_time_ms || 0,
          ocr_engine:
            scanMeta?.ocr_engine || (isAuto ? "live-camera" : "manual"),
          bbox: scanMeta?.bbox || {},
        });
        setFeedback({
          type: "success",
          text: isAuto ? `AUTO-ENTRY: ${data.message}` : data.message,
        });
        pushEvent({
          type: "entry",
          plate: cleanPlate,
          text: data.message,
          auto: isAuto,
        });
        setPlate("");
        setDetectedPlate("");
        setOwnerName("");
        setPreferredSlot("");
        if (!isAuto) clearUploadedImage();
        cooldownRef.current[cleanPlate] = Date.now() + PLATE_COOLDOWN_MS;
        await loadRecommendations(
          effectiveVehicleType,
          stateRef.current.strategy,
        );
      } else {
        const { data } = await api.post("/sessions/exit/", {
          plate_number: cleanPlate,
          payment_mode: stateRef.current.paymentMode || "upi",
          detected_plate: rawDetected || cleanPlate,
          confidence: scanMeta?.confidence || 0,
          processing_time_ms: scanMeta?.processing_time_ms || 0,
          ocr_engine:
            scanMeta?.ocr_engine || (isAuto ? "live-camera" : "manual"),
        });
        setFeedback({
          type: "success",
          text: isAuto ? `AUTO-EXIT: ${data.message}` : data.message,
        });
        setReceipt(data.receipt);
        pushEvent({
          type: "exit",
          plate: cleanPlate,
          text: `${data.message} · Bill ₹${Number(data.receipt.amount_charged).toFixed(0)}`,
          auto: isAuto,
        });
        setPlate("");
        setDetectedPlate("");
        if (!isAuto) clearUploadedImage();
        cooldownRef.current[cleanPlate] = Date.now() + PLATE_COOLDOWN_MS;
        await loadParkedVehicles();
      }
    } catch (err) {
      const detail =
        err.response?.data?.detail ||
        "Operation failed. Please check the plate number.";
      setFeedback({
        type: "error",
        text: isAuto ? `[AUTO] ${detail}` : detail,
      });
      if (
        isEntry &&
        err.response?.status === 409 &&
        err.response?.data?.slot_code
      ) {
        setDuplicateInfo({
          plate: cleanPlate,
          slotCode: err.response.data.slot_code,
        });
      }
      if (isAuto) {
        cooldownRef.current[cleanPlate] = Date.now() + 10000;
        pushEvent({
          type: "warn",
          plate: cleanPlate,
          text: detail,
          auto: true,
        });
      }
    } finally {
      setSubmitting(false);
      setExitingPlate("");
    }
  };

  const captureAndScanFrame = async () => {
    if (scanBusyRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2 || !video.videoWidth) return;

    scanBusyRef.current = true;
    setScanning(true);
    setLiveStatus("Scanning frame for license plate...");

    try {
      const maxWidth = 960;
      const scale = Math.min(1, maxWidth / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      canvas
        .getContext("2d")
        .drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.7),
      );
      if (!blob) return;

      const formData = new FormData();
      formData.append("image", blob, "live_gate_frame.jpg");
      formData.append(
        "vehicle_type",
        isEntry ? stateRef.current.vehicleType : "auto",
      );

      const { data } = await api.post("/anpr/scan/", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setScanResult(data);

      const found = (data.detected_plate || "").toUpperCase().trim();
      if (!found) {
        setLiveStatus("No plate detected — keep plate inside guide box");
        return;
      }

      const detectedType = data.detected_vehicle_type;
      if (
        isEntry &&
        (detectedType === "car" || detectedType === "bike") &&
        detectedType !== stateRef.current.vehicleType
      ) {
        setVehicleType(detectedType);
        setPreferredSlot("");
      }

      setDetectedPlate(found);
      setPlate(found);

      const now = Date.now();
      const coolUntil = cooldownRef.current[found] || 0;
      if (now < coolUntil) {
        const secs = Math.ceil((coolUntil - now) / 1000);
        setLiveStatus(`${found} already processed (cooldown ${secs}s)`);
        return;
      }

      if (
        stateRef.current.autoProcess &&
        data.confidence >= MIN_AUTO_CONFIDENCE
      ) {
        setLiveStatus(
          `Locked ${found} (${data.confidence}%) — auto-processing...`,
        );
        await executeEntryOrExit({
          targetPlate: found,
          rawDetected: found,
          scanMeta: data,
          vehicleTypeOverride: detectedType || stateRef.current.vehicleType,
          isAuto: true,
        });
      } else if (stateRef.current.autoProcess) {
        setLiveStatus(
          `Detected ${found} (${data.confidence}% < ${MIN_AUTO_CONFIDENCE}%) — confirm manually`,
        );
      } else {
        setLiveStatus(
          `Detected ${found} (${data.confidence}%) — ready to confirm`,
        );
      }
    } catch {
      setLiveStatus("Scan error — retrying...");
    } finally {
      scanBusyRef.current = false;
      setScanning(false);
    }
  };

  useEffect(() => {
    if (!cameraActive || !autoScan || inputSource !== "camera") return;
    const id = setInterval(captureAndScanFrame, SCAN_INTERVAL_MS);
    return () => clearInterval(id);
  }, [cameraActive, autoScan, inputSource]);

  const handleImageUpload = async (file) => {
    if (!file) return;
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    setScanResult(null);
    setFeedback(null);
    setScanning(true);

    const formData = new FormData();
    formData.append("image", file);
    formData.append("vehicle_type", isEntry ? vehicleType : "auto");

    try {
      const { data } = await api.post("/anpr/scan/", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setScanResult(data);
      setDetectedPlate(data.detected_plate || "");
      setPlate(data.detected_plate || "");
      if (
        isEntry &&
        (data.detected_vehicle_type === "car" ||
          data.detected_vehicle_type === "bike")
      ) {
        if (data.detected_vehicle_type !== vehicleType) {
          setVehicleType(data.detected_vehicle_type);
          setPreferredSlot("");
        }
      }
      // Move focus to plate input so pressing Enter submits Check-In / Checkout immediately
      requestAnimationFrame(() => plateInputRef.current?.focus());
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err.response?.data?.detail ||
          "ANPR scan failed. You can enter the plate manually.",
      });
    } finally {
      setScanning(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFeedback(null);
    await executeEntryOrExit({
      targetPlate: plate,
      rawDetected: detectedPlate || plate,
      scanMeta: scanResult,
      isAuto: false,
    });
  };

  // Keyboard-first kiosk shortcuts: Enter (submit), F2 (focus plate), F4 (scan live frame), Esc (close receipt)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === "Escape" && receipt) {
        setReceipt(null);
        return;
      }
      if (e.key === "F2") {
        e.preventDefault();
        plateInputRef.current?.focus();
        return;
      }
      if (e.key === "F4" && cameraActive && inputSource === "camera") {
        e.preventDefault();
        captureAndScanFrame();
        return;
      }
      if (e.key !== "Enter" || receipt || submitting || !plate.trim()) return;
      const tag = (e.target?.tagName || "").toLowerCase();
      if (
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        tag === "button" ||
        tag === "label"
      ) {
        return;
      }
      e.preventDefault();
      setFeedback(null);
      executeEntryOrExit({
        targetPlate: plate,
        rawDetected: detectedPlate || plate,
        scanMeta: scanResult,
        isAuto: false,
      });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    plate,
    detectedPlate,
    scanResult,
    receipt,
    submitting,
    isEntry,
    vehicleType,
    strategy,
    preferredSlot,
    ownerName,
    paymentMode,
    cameraActive,
    inputSource,
  ]);

  const handleRowExit = async (slot) => {
    const targetPlate = slot.active_session?.plate_number;
    if (!targetPlate) return;
    setExitingPlate(targetPlate);
    setFeedback(null);
    await executeEntryOrExit({
      targetPlate,
      rawDetected: targetPlate,
      scanMeta: { ocr_engine: "manual-exit-list" },
      isAuto: false,
    });
  };

  const fmtDuration = (mins) => {
    if (!mins && mins !== 0) return "—";
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
  };

  const fmtEntryTime = (iso) =>
    iso
      ? new Date(iso).toLocaleTimeString("en-IN", {
          hour: "2-digit",
          minute: "2-digit",
        })
      : "—";

  const filteredParked = parkedSlots.filter((s) => {
    const q = parkedFilter.trim().toUpperCase();
    if (!q) return true;
    return (
      s.slot_code.toUpperCase().includes(q) ||
      (s.active_session?.plate_number || "").toUpperCase().includes(q)
    );
  });

  const isOverride =
    detectedPlate &&
    plate &&
    detectedPlate.toUpperCase().replace(/\s/g, "") !==
      plate.toUpperCase().replace(/\s/g, "");

  return (
    <div className="space-y-6">
      {/* Dedicated Gate Hero Header */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl p-6 text-white shadow-md ${
          isEntry
            ? "bg-gradient-to-r from-slate-900 via-blue-900 to-indigo-900"
            : "bg-gradient-to-r from-slate-900 via-slate-800 to-cyan-900"
        }`}
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
            <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
            {isEntry
              ? "Entry Gate · Automated Check-In"
              : "Exit Gate · Automated Checkout & Billing"}
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">
            {isEntry ? "Vehicle Entry Gate" : "Vehicle Exit Gate"}
          </h1>
          <p className="max-w-2xl text-sm text-white/85">
            {isEntry
              ? "Scan arriving vehicles via live camera or upload to auto-assign the optimal free slot with atomic locking."
              : "Scan departing vehicles to vacate the slot and issue a receipt—or use the parked vehicles fallback list below."}
          </p>
        </div>

        <div className="rounded-xl bg-white/15 px-5 py-3 text-right backdrop-blur-sm">
          <div className="text-xs font-medium uppercase tracking-wide text-white/80">
            {isEntry ? `Free ${vehicleType} slots` : "Currently parked"}
          </div>
          <div className="font-mono text-3xl font-extrabold">
            {isEntry ? freeSlots.length : parkedSlots.length}
          </div>
          {isEntry && recommendedSlot && (
            <div className="text-xs text-white/90">
              Next auto:{" "}
              <span className="font-mono font-bold">
                {recommendedSlot.slot_code}
              </span>{" "}
              ({recommendedSlot.distance_from_gate}m)
            </div>
          )}
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Card 1: Live Camera / Upload (7 cols) */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex rounded-xl bg-slate-100 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setInputSource("camera");
                  clearUploadedImage();
                  setFeedback(null);
                }}
                className={`rounded-lg px-4 py-2 font-semibold transition ${
                  inputSource === "camera"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Live Camera
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputSource("upload");
                  stopCamera();
                  setFeedback(null);
                }}
                className={`rounded-lg px-4 py-2 font-semibold transition ${
                  inputSource === "upload"
                    ? "bg-white text-indigo-700 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Upload Image
              </button>
            </div>

            {scanResult && (
              <span
                className={`rounded-full px-3 py-1 font-mono text-xs font-semibold ${
                  scanResult.detected_plate
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {scanResult.detected_plate
                  ? `${scanResult.confidence}%`
                  : "No match"}{" "}
                ·{" "}
                {scanResult.processing_time_ms >= 1000
                  ? `${(scanResult.processing_time_ms / 1000).toFixed(1)}s`
                  : `${scanResult.processing_time_ms}ms`}
              </span>
            )}
          </div>

          {inputSource === "camera" ? (
            <div className="space-y-3">
              <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-2xl border border-slate-300 bg-slate-900">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`h-full w-full object-cover ${cameraActive ? "block" : "hidden"}`}
                />
                <canvas ref={canvasRef} className="hidden" />

                {cameraActive && (
                  <>
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <div
                        className={`h-28 w-72 max-w-[78%] rounded-xl border-2 border-dashed transition ${
                          scanning
                            ? "border-amber-400 shadow-[0_0_24px_rgba(251,191,36,0.45)]"
                            : scanResult?.detected_plate
                              ? "border-emerald-400 shadow-[0_0_24px_rgba(52,211,153,0.5)]"
                              : "border-white/75"
                        }`}
                      />
                    </div>
                    <div className="absolute left-3.5 top-3.5 flex items-center gap-2 rounded-full bg-slate-900/80 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                      <span className="h-2 w-2 rounded-full bg-rose-500 animate-pulse" />
                      {isEntry ? "ENTRY CAM LIVE" : "EXIT CAM LIVE"}
                    </div>
                  </>
                )}

                {!cameraActive && (
                  <div className="max-w-md space-y-3 px-6 text-center text-xs text-slate-300">
                    <div className="text-base font-bold text-white">
                      {isEntry
                        ? "Entry Gate Live Camera"
                        : "Exit Gate Live Camera"}
                    </div>
                    <p className="text-sm leading-relaxed text-slate-300">
                      Point your camera at an approaching plate to automatically{" "}
                      {isEntry
                        ? "assign the nearest free slot."
                        : "vacate the lot and generate the exit receipt."}
                    </p>
                    <button
                      type="button"
                      onClick={startCamera}
                      className={`rounded-xl px-5 py-2.5 text-sm font-semibold text-white shadow-md transition ${
                        isEntry
                          ? "bg-blue-700 hover:bg-blue-600"
                          : "bg-cyan-800 hover:bg-cyan-700"
                      }`}
                    >
                      Start Live Camera
                    </button>
                  </div>
                )}
              </div>

              {cameraError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
                  {cameraError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={autoScan}
                      onChange={(e) => setAutoScan(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    Auto-Scan (2.5s)
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-700">
                    <input
                      type="checkbox"
                      checked={autoProcess}
                      onChange={(e) => setAutoProcess(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"
                    />
                    {isEntry ? "Auto-Allot Slot" : "Auto-Exit & Receipt"}
                  </label>
                </div>

                {cameraActive && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={scanning}
                      onClick={captureAndScanFrame}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                    >
                      Scan Now
                    </button>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      Stop
                    </button>
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600">
                <span className="font-bold text-slate-900">Camera Status:</span>{" "}
                {liveStatus}
              </div>
            </div>
          ) : (
            <label
              className={`flex min-h-[290px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed bg-slate-50 p-6 text-center transition ${
                isEntry
                  ? "border-slate-300 hover:border-indigo-400 hover:bg-indigo-50/30"
                  : "border-slate-300 hover:border-emerald-400 hover:bg-emerald-50/30"
              }`}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Vehicle preview"
                  className="max-h-64 rounded-xl object-contain shadow-sm"
                />
              ) : (
                <div className="space-y-2">
                  <div
                    className={`mx-auto flex h-12 w-12 items-center justify-center rounded-2xl ${
                      isEntry
                        ? "bg-indigo-100 text-indigo-600"
                        : "bg-emerald-100 text-emerald-600"
                    }`}
                  >
                    <svg
                      className="h-6 w-6"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <div className="text-base font-bold text-slate-800">
                    Click to upload a vehicle plate image
                  </div>
                  <div className="text-xs text-slate-500">
                    Supports JPG / PNG front & rear plates — or switch to{" "}
                    <strong>Live Camera</strong> above
                  </div>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImageUpload(e.target.files?.[0])}
              />
            </label>
          )}

          {scanning && inputSource === "upload" && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-xs font-semibold text-indigo-700">
              Running OpenCV grayscale → deskew → contour crop → TesseractOCR...
            </div>
          )}

          {scanResult && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-700">
                    Engine: {scanResult.ocr_engine}
                  </span>
                  {scanResult.detected_vehicle_type && (
                    <span className="rounded bg-blue-100 px-2 py-0.5 font-semibold uppercase text-blue-800">
                      {scanResult.detected_vehicle_type}
                    </span>
                  )}
                </div>
                <span className="font-mono text-slate-500">
                  Raw: {scanResult.raw_text || "—"}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(scanResult.steps_completed || []).map((step) => (
                  <span
                    key={step}
                    className={`rounded-md border px-2 py-0.5 font-medium ${
                      scanResult.detected_plate
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-amber-200 bg-amber-50 text-amber-800"
                    }`}
                  >
                    {scanResult.detected_plate ? "✓" : "•"} {step}
                  </span>
                ))}
              </div>
              <p className="text-slate-600">{scanResult.note}</p>
            </div>
          )}
        </div>

        {/* Card 2: Confirmation Form + Recent Activity (5 cols) */}
        <div className="space-y-5 lg:col-span-5">
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <h2 className="text-base font-bold text-slate-900">
              {isEntry
                ? "Confirm Plate & Slot Assignment"
                : "Confirm Plate & Generate Receipt"}
            </h2>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  License Plate Number
                </label>
                {isOverride && (
                  <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                    Override logged
                  </span>
                )}
              </div>
              <input
                ref={plateInputRef}
                type="text"
                required
                value={plate}
                onChange={(e) => setPlate(e.target.value.toUpperCase())}
                placeholder="TS09AB1234"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 font-mono text-2xl font-extrabold uppercase tracking-widest outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            {isEntry && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Vehicle Type
                    </label>
                    <select
                      value={vehicleType}
                      onChange={(e) => {
                        setVehicleType(e.target.value);
                        setPreferredSlot("");
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                    >
                      <option value="car">Car (₹40/hr)</option>
                      <option value="bike">Bike (₹20/hr)</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Auto-Assign Strategy
                    </label>
                    <select
                      value={strategy}
                      onChange={(e) => {
                        setStrategy(e.target.value);
                        setPreferredSlot("");
                      }}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                    >
                      <option value="nearest">Nearest to Gate</option>
                      <option value="balanced">Least Occupied Zone</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">
                      Slot Allocation
                    </span>
                    <span className="font-mono text-slate-500">
                      {freeSlots.length} free
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreferredSlot("")}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        !preferredSlot
                          ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                          : "border-slate-300 bg-white text-slate-700 hover:border-indigo-400"
                      }`}
                    >
                      Auto
                      {recommendedSlot
                        ? `: ${recommendedSlot.slot_code} (${recommendedSlot.distance_from_gate}m)`
                        : ""}
                    </button>
                    {freeSlots.map((slot) => {
                      const selected = preferredSlot === slot.slot_code;
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setPreferredSlot(slot.slot_code)}
                          className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs transition ${
                            selected
                              ? "border-emerald-600 bg-emerald-600 font-semibold text-white shadow-sm"
                              : "border-emerald-200 bg-white text-emerald-800 hover:border-emerald-400"
                          }`}
                        >
                          {slot.slot_code} · {slot.distance_from_gate}m
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Owner Name (optional)
                  </label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Rahul Kumar"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            )}

            {!isEntry && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Payment Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "upi", label: "UPI" },
                    { id: "cash", label: "Cash" },
                    { id: "card", label: "Card" },
                  ].map((pm) => {
                    const active = paymentMode === pm.id;
                    return (
                      <button
                        key={pm.id}
                        type="button"
                        onClick={() => setPaymentMode(pm.id)}
                        className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                          active
                            ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                            : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white"
                        }`}
                      >
                        {pm.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs font-semibold space-y-2 ${
                  feedback.type === "success"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-rose-200 bg-rose-50 text-rose-700"
                }`}
              >
                <div>{feedback.text}</div>
                {duplicateInfo && onJumpToExit && (
                  <button
                    type="button"
                    onClick={() => onJumpToExit(duplicateInfo.plate)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800"
                  >
                    Go to Exit Gate for {duplicateInfo.plate} (Lot{" "}
                    {duplicateInfo.slotCode}) →
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !plate.trim()}
              className={`w-full cursor-pointer rounded-xl py-3 text-sm font-bold text-white shadow-sm transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 ${
                isEntry
                  ? "bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800"
                  : "bg-gradient-to-r from-slate-800 to-cyan-900 hover:from-slate-900 hover:to-cyan-950"
              }`}
            >
              {submitting
                ? "Processing..."
                : isEntry
                  ? preferredSlot
                    ? `Assign Selected Slot ${preferredSlot}  ↵`
                    : recommendedSlot
                      ? `Auto-Assign Slot ${recommendedSlot.slot_code} (${recommendedSlot.distance_from_gate}m)  ↵`
                      : "Auto-Assign Free Slot  ↵"
                  : `Checkout & Receipt (${paymentMode.toUpperCase()})  ↵`}
            </button>

            <div className="flex flex-wrap items-center justify-center gap-3 border-t border-slate-100 pt-3 text-xs text-slate-400">
              <span>
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-slate-600">
                  Enter
                </kbd>{" "}
                Submit
              </span>
              <span>
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-slate-600">
                  F2
                </kbd>{" "}
                Focus Plate
              </span>
              <span>
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-slate-600">
                  F4
                </kbd>{" "}
                Scan Frame
              </span>
              <span>
                <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-slate-600">
                  Esc
                </kbd>{" "}
                Close Receipt
              </span>
            </div>
          </form>

          {recentEvents.length > 0 && (
            <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="text-xs font-bold uppercase tracking-wide text-slate-500">
                Recent {isEntry ? "Entry" : "Exit"} Activity
              </div>
              <div className="space-y-2 text-xs">
                {recentEvents.map((ev) => (
                  <div
                    key={ev.id}
                    className={`flex items-start justify-between gap-2 rounded-xl border px-3.5 py-2.5 ${
                      ev.type === "entry"
                        ? "border-indigo-100 bg-indigo-50/50 text-indigo-900"
                        : ev.type === "exit"
                          ? "border-emerald-100 bg-emerald-50/50 text-emerald-900"
                          : "border-amber-200 bg-amber-50 text-amber-900"
                    }`}
                  >
                    <div>
                      <span className="font-mono font-bold">{ev.plate}</span>
                      {ev.auto && (
                        <span className="ml-1.5 rounded bg-white/80 px-1.5 py-0.5 text-xs font-semibold">
                          Auto
                        </span>
                      )}
                      <div className="text-slate-600">{ev.text}</div>
                    </div>
                    <span className="shrink-0 font-mono text-slate-400">
                      {ev.time}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Exit Gate Manual Fallback: Full-width Parked Vehicles Table */}
      {!isEntry && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Currently Parked Vehicles — Manual Exit Fallback (
                {parkedSlots.length})
              </h2>
              <p className="text-xs text-slate-500">
                If live camera or upload misses a plate, click{" "}
                <strong>Exit & Receipt</strong> to vacate the lot and print the
                bill instantly.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={parkedFilter}
                onChange={(e) => setParkedFilter(e.target.value.toUpperCase())}
                placeholder="Search lot or plate..."
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 font-mono text-xs uppercase outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                onClick={loadParkedVehicles}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Refresh
              </button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Lot Number</th>
                  <th className="px-4 py-3 font-semibold">Vehicle Number</th>
                  <th className="px-4 py-3 font-semibold">Type / Zone</th>
                  <th className="px-4 py-3 font-semibold">Parking Time</th>
                  <th className="px-4 py-3 font-semibold">Est. Fee</th>
                  <th className="px-4 py-3 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parkedLoading ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-sm text-slate-500"
                    >
                      Loading parked vehicles...
                    </td>
                  </tr>
                ) : filteredParked.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-sm text-slate-500"
                    >
                      {parkedSlots.length === 0
                        ? "No vehicles are currently parked."
                        : "No parked vehicle matches your search."}
                    </td>
                  </tr>
                ) : (
                  filteredParked.map((slot) => {
                    const sess = slot.active_session;
                    const busy =
                      submitting && exitingPlate === sess.plate_number;
                    return (
                      <tr key={slot.id} className="hover:bg-slate-50/80">
                        <td className="px-4 py-3.5 font-mono text-sm font-extrabold text-indigo-700">
                          {slot.slot_code}
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-sm font-bold text-slate-900">
                            {sess.plate_number}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          <span className="font-semibold uppercase text-slate-800">
                            {slot.vehicle_type}
                          </span>{" "}
                          · {slot.zone_name}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                          <span>{fmtEntryTime(sess.entry_time)}</span>
                          <span className="ml-2 rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-slate-700">
                            {fmtDuration(sess.duration_mins)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-sm font-extrabold text-emerald-700">
                          ₹{sess.estimated_amount}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleRowExit(slot)}
                            className="rounded-lg bg-gradient-to-r from-slate-800 to-cyan-900 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:from-slate-900 hover:to-cyan-950 disabled:opacity-50"
                          >
                            {busy ? "Exiting..." : "Exit & Receipt"}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
    </div>
  );
}
