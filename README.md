# SmartPark — Full-Stack ANPR Parking Management System

A full-stack parking operations platform built with **Python, Django REST Framework, React, Tailwind CSS, MySQL, MongoDB, OpenCV, and TesseractOCR**.

SmartPark evolves a standalone license plate recognition pipeline (**Autolume**) into a multi-role operations web app featuring separate **Entry / Exit Gate kiosks**, **live camera auto-allotment & exit billing**, **strict backend RBAC**, **hybrid SQL + NoSQL persistence**, **employee shift reconciliation**, and **payment mode tracking**.

## Problem Statement

Urban parking facilities (malls, IT parks, apartments, hospitals) still rely on manual logs, paper tokens, and cash registers—causing gate queues, accidental double-booking, billing errors, zero real-time occupancy visibility, and poor accountability. Standalone ANPR scripts also fail in real operations because they lack transactional storage, human-in-the-loop error correction, role separation, shift tracking, and billing workflows.

## Architecture

```mermaid
flowchart TB
    subgraph UI["Frontend — React + Vite + Tailwind CSS"]
        OP["Gate Operator View\n(Live Grid, Entry Gate, Exit Gate, History, My Shift)"]
        ADM["Admin Oversight View\n(Admin Panel: Analytics, Operators, Shifts, Receipts)"]
    end

    subgraph API["Backend — Django + DRF + SimpleJWT"]
        AUTH["JWT Auth & RBAC\n(IsAdminRole enforced server-side)"]
        PARK["Parking Engine\n(Atomic Slot Locking + Smart Allocation + Billing)"]
        ANPR["Autolume ANPR Service\n(Deskew + Sobel + Grayscale + 2-Line Bike + RTO Check)"]
    end

    subgraph DB["Hybrid Persistence"]
        MYSQL[("MySQL\nusers, shifts, zones, slots,\nvehicles, sessions, payments")]
        MONGO[("MongoDB\nocr_events, bbox metadata,\nconfidence, overrides")]
    end

    UI -->|"HTTPS / JSON + JWT"| AUTH
    AUTH --> PARK
    AUTH --> ANPR
    PARK -->|"transaction.atomic() + FOR UPDATE"| MYSQL
    ANPR -->|"OCR Telemetry & Override Logs"| MONGO
    PARK -->|"Entry / Exit Audit Events"| MONGO
```

## Key Features

### Role-Based Access Control (Strict Backend + UI Separation)
- **Gate Operator (`operator`):** Dedicated **`Live Grid` · `Entry Gate` · `Exit Gate` · `History`** tabs plus a scoped **`My Shift`** handover modal (shows only their own check-ins, check-outs, overrides, and payment collections). Gets **`403 Forbidden`** on all admin APIs even if called directly.
- **Admin (`admin`):** Oversight head dashboard with **`Admin Panel` · `Live Grid` (read-only) · `History`** — no Gate Scanner clutter. Includes:
  - **Analytics:** Revenue today/total, occupancy %, peak-hour entries, zone performance, payment mode breakdown (`UPI` / `Cash` / `Card`), and OCR reliability metrics.
  - **Gate Operators Directory:** Manage candidate names, `@username`, Employee ID (`OP-101`), phone numbers, assigned shift timings (`Morning` / `Evening` / `Night`), active status, and lifetime entries/exits.
  - **Employee Shifts Reconciliation:** Daily date-filtered report across every operator showing check-ins, check-outs, overrides, and `UPI`/`Cash`/`Card` totals.
  - **All Receipts Ledger:** Filterable by receipt number (`SP-00018`), plate number, and payment mode, with full entry/exit operator details and printable receipt view.

### Automated Entry & Exit Gate Kiosks
- **Live Camera Mode (`getUserMedia`) + Upload Image Mode** on both gates.
- **Hands-Free Automation:** Continuous 2.5s auto-scan with 20s per-plate cooldown automatically allots free slots on Entry and vacates lots + pops up printable receipts on Exit.
- **Manual Exit Fallback Table:** Exit Gate lists every currently parked vehicle (lot number, plate, entry time, elapsed duration, live estimated fee) with a one-click **`Exit & Receipt`** button when OCR misses.
- **Smart Auto-Allocation (`nearest` / `balanced`):** Assigns either the closest free slot by `distance_from_gate` or the least-occupied zone inside `transaction.atomic()` + `SELECT ... FOR UPDATE` (prevents double-booking race conditions), plus clickable free-slot chips.
- **Payment Mode Reconciliation:** Select **`UPI`**, **`Cash`**, or **`Card`** on exit; persisted in MySQL, printed on receipts, and aggregated in shift & admin reports.
- **Keyboard-First Kiosk UX & Duplicate Guard:** `Enter` (submit), `F2` (focus plate), `F4` (scan live frame), `Esc` (close receipt), plus a one-click **"Go to Exit Gate"** button on `409 Conflict` duplicate-entry alerts.

### Upgraded Autolume ANPR Pipeline (`backend/anpr/service.py`)
- **Multi-Strategy OpenCV Localization:** Deskewed bright-plate crop (`minAreaRect` + `warpAffine` with `IND`-tag left trim), Blackhat + Sobel-X gradient morphology, Canny edge contours, and two-line stacked bike plate pass (`--psm 6`).
- **Smooth Grayscale + Conditional Otsu:** Preserves laser-etched HSRP diagonal strokes (fixes `N → H` misreads on angled Indian plates); falls back to Otsu only when grayscale misses or scores `< 60%`.
- **Indian RTO State-Code Validation:** Matches `[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{3,4}` against 37 official state/UT codes with single-character prefix normalization (e.g., `1N → TN`, `0L → DL`).
- **Auto `Car` ↔ `Bike` Detection:** Infers vehicle type from plate geometry (`1-line` car vs. `2-line` bike) and auto-switches the Entry Gate bay zone (`Floor A` vs. `Floor B`).
- **Zero-Download Speed Optimization:** Downscales oversized photos (`max_width = 1400px`), scores confidence only on alphanumeric tokens, and early-exits once a valid 9–10 char plate hits `≥ 68%` confidence.

## Tech Stack

- **Backend:** Python, Django, Django REST Framework, SimpleJWT, PyMySQL, PyMongo
- **Frontend:** React, Vite, Tailwind CSS, Axios
- **Databases:** MySQL (transactional slots/billing/shifts), MongoDB (OCR event logs & overrides)
- **Computer Vision:** OpenCV, TesseractOCR
- **DevOps:** Docker, Docker Compose

## Verified ANPR Benchmark (Live Zero-Hint Tests)

| Vehicle / Case | Condition | Time | Detected Plate | Type | Result |
| :--- | :--- | :---: | :--- | :---: | :---: |
| Hyundai Creta (`sample_images/DL7CQ1939.jpg`) | `IND` tag, low-res `431×297` | `3.7s` | `DL7CQ1939` (`63.7%`) | `car` | Exact |
| Hyundai i20 N Line (`sample_images/TN87C5106.jpg`) | `-3.73°` tilt, HSRP texture | `3.3s` | `TN87C5106` (`17.0%`) | `car` | Exact |
| Tata Indigo eCS (`sample_images/MP33C3370.jpg`) | Cream body / white plate | `1.4s` | `MP33C3370` (`69.5%`) | `car` | Exact |
| VW Polo Cross (open-source ANPR set) | Rear street view | `3.5s` | `MH14DX5842` (`64.5%`) | `car` | Exact |
| Two-line bike plate (synthetic gate-distance) | Stacked `TS 17` / `M 1001` | `1.2s` | `TS17M1001` (`94.7%`) | `bike` | Exact |

*Sample car test photos are included inside `backend/sample_images/`.*

## Known Limitations & Roadmap

- **Classical ANPR limits:** Best suited for front/rear gate-distance shots. Very distant street shots, steep perspective trapezoid skew, thick black plate frames, and tiny low-res (`< 30 px` char height) plates may require manual override. *v2 roadmap: fine-tuned YOLOv8 plate detector + in-memory OCR (`PaddleOCR` / `EasyOCR`).*
- **Night shift rollover:** Shifts are currently stored as labels (`Morning` / `Evening` / `Night`) and filtered by calendar date (`00:00–23:59`). *v2 roadmap: explicit clock-in/clock-out shift records for midnight-crossing shifts.*
- **Local fallback mode:** Defaults to SQLite + local JSON (`backend/data/ocr_events.json`) for instant zero-config local testing. Connect real **MySQL (InnoDB)** and **MongoDB Atlas** via `.env` (or Docker Compose) for true concurrent `SELECT ... FOR UPDATE` row locking.

## Quick Start (Local Development)

```bash
git clone https://github.com/vamshi0107/SmartPark.git
cd SmartPark
```

### 1. Backend (Terminal 1)

```bash
cd backend
python -m venv env
env\Scripts\activate            # Windows (macOS/Linux: source env/bin/activate)
pip install -r requirements.txt
pip install opencv-python-headless pytesseract numpy   # Optional: live ANPR
copy .env.example .env          # Set USE_MYSQL, MONGO_URI, TESSERACT_CMD as needed
python manage.py makemigrations accounts parking
python manage.py migrate
python manage.py seed_smartpark
python manage.py runserver
```

Demo accounts created by `seed_smartpark`:
- **Admin:** `admin` / `admin123` (`ADM-001`)
- **Gate Operator (Morning):** `operator` / `operator123` (`OP-101` · Ramesh Reddy)
- **Gate Operator (Evening):** `operator2` / `operator123` (`OP-102` · Priya Sharma)

### 2. Frontend (Terminal 2)

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**.

### Optional: Docker Compose (MySQL 8 + MongoDB 7 + Django w/ OpenCV & Tesseract)

```bash
docker compose up --build
```

## REST API Reference

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health/` | Public | Service & active DB/Mongo mode check |
| `POST` | `/api/auth/login/` | Public | JWT login (returns tokens + user profile/role) |
| `POST` | `/api/auth/register/` | Public | Register a Gate Operator |
| `POST` | `/api/auth/refresh/` | Public | Refresh JWT access token |
| `GET` | `/api/auth/me/` | Auth | Current authenticated user |
| `GET/POST` | `/api/auth/operators/` | **Admin** | List/create gate operators with shift & ID details |
| `PATCH` | `/api/auth/operators/<id>/` | **Admin** | Update operator profile, shift, or active status |
| `GET` | `/api/auth/operators/shifts/?date=` | **Admin** | Daily employee shift reconciliation report |
| `GET` | `/api/slots/` | Auth | Live slot grid (`?is_occupied=`, `?vehicle_type=`) |
| `GET` | `/api/slots/recommend/?vehicle_type=&strategy=` | Auth | Optimal free slot preview (`nearest` / `balanced`) |
| `GET/POST` | `/api/zones/` | Auth / **Admin** | List zones (Admin creates) |
| `POST` | `/api/anpr/scan/` | Auth | Upload image / live frame → plate + `car`/`bike` type |
| `POST` | `/api/sessions/entry/` | Auth | Atomic slot lock + OCR telemetry log |
| `POST` | `/api/sessions/exit/` | Auth | Server-side billing, payment mode, free slot & receipt |
| `GET` | `/api/sessions/` | Auth | Paginated history (`?plate=`, `?status=`) |
| `GET` | `/api/sessions/my-shift/` | Auth | Logged-in operator's own shift summary today |
| `GET` | `/api/receipts/?plate=&receipt=&payment_mode=` | **Admin** | Complete receipts ledger with payment breakdown |
| `GET` | `/api/ocr-logs/` | **Admin** | MongoDB / JSON OCR telemetry & override logs |
| `GET` | `/api/analytics/summary/` | **Admin** | Revenue, peak hours, zones, payment modes & OCR stats |

## Author

**Rayakanti Sai Vamshi** — [GitHub](https://github.com/vamshi0107)
