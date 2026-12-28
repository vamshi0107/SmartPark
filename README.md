# SmartPark — Full-Stack ANPR Parking Management System

A full-stack parking operations platform built with **Python, Django REST Framework, React, Tailwind CSS, MySQL, MongoDB, OpenCV, and TesseractOCR**.

It evolves a standalone license plate recognition pipeline (**Autolume**) into a production-structured web application with JWT role-based authentication, concurrency-safe slot assignment, human-in-the-loop OCR error correction, server-side billing, hybrid SQL + NoSQL persistence, and analytics.

## Problem Statement

Urban parking facilities (malls, IT parks, apartments, hospitals) still depend on manual logs and paper tokens, leading to gate queues, accidental double-booking, billing errors, zero real-time visibility, and poor analytics. Standalone ANPR scripts fail in real operations because they lack transactional storage, operator override workflows, role-based access, and automated billing.

## Architecture

```mermaid
flowchart TB
    UI["React + Tailwind CSS\n(Login, Live Grid, Gate Scanner, History, Analytics)"]
    API["Django + DRF + SimpleJWT\n(Auth, Atomic Slots, Billing, Analytics)"]
    ANPR["Autolume ANPR Service\n(OpenCV + TesseractOCR)"]
    MYSQL[("MySQL\nusers, zones, slots,\nvehicles, sessions, billing")]
    MONGO[("MongoDB\nocr_events, bbox metadata,\nmanual overrides")]

    UI -->|"HTTPS / JSON + JWT"| API
    API --> ANPR
    API -->|"transaction.atomic() + FOR UPDATE"| MYSQL
    API -->|"OCR Telemetry & Audit Logs"| MONGO
```

## Key Features

- **JWT Role-Based Auth (`accounts/`)**: Admin & Gate Operator roles with quick demo login buttons.
- **Autolume ANPR Pipeline (`anpr/service.py`)**: Grayscale → bilateral noise filter → Canny edge detection → contour plate localization → Otsu threshold + TesseractOCR (includes automatic fallback mode when CV binaries aren't installed yet).
- **Human-in-the-Loop Gate UI**: Editable detected plate preview with instant manual-override tracking.
- **Race-Condition-Safe Slot Locking**: `transaction.atomic()` + `SELECT ... FOR UPDATE` prevents two gates from double-booking the same slot.
- **Server-Side Billing & Printable Receipts**: Duration rounded up to whole hours (minimum 1 hr) computed strictly on the backend.
- **Hybrid Storage (`MySQL` + `MongoDB`)**: Structured relational/financial data in MySQL; variable OCR telemetry (bounding boxes, confidence, latency, override flags) in MongoDB (with automatic local JSON fallback when `MONGO_URI` is unset).
- **Analytics Dashboard**: Revenue today/total, occupancy rate, peak-hour entries chart, zone performance, and OCR auto-verified vs. manual override accuracy.

## Tech Stack

- **Backend:** Python, Django, Django REST Framework, SimpleJWT, PyMySQL, PyMongo
- **Frontend:** React, Vite, Tailwind CSS, Axios
- **Databases:** MySQL (transactional), MongoDB (OCR event logs)
- **Computer Vision:** OpenCV, TesseractOCR (optional install for live CV)
- **DevOps:** Docker, Docker Compose

## Quick Start (Local Development — Zero DB Setup Needed)

### 1. Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate      # Windows (or: source .venv/bin/activate on macOS/Linux)
pip install -r requirements.txt
copy .env.example .env      # Optional: configure real MySQL / MongoDB Atlas here
python manage.py makemigrations accounts parking
python manage.py migrate
python manage.py seed_smartpark
python manage.py runserver
```

Demo logins created by `seed_smartpark`:
- **Gate Operator:** `operator` / `operator123`
- **Admin:** `admin` / `admin123`

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173** in your browser.

### Optional: Switch to Full MySQL + MongoDB + Live OpenCV/Tesseract

- **Docker Compose (all-in-one):**
  ```bash
  docker compose up --build
  ```
- **Manual `.env`:** Set `USE_MYSQL=True` with your MySQL credentials (local or Aiven/Railway) and set `MONGO_URI` to your MongoDB / MongoDB Atlas URI.
- **Live ANPR:** Install Tesseract OCR on your OS and run `pip install opencv-python-headless pytesseract numpy`.

## REST API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health/` | Service & DB mode health check |
| `POST` | `/api/auth/login/` | JWT login (returns tokens + user role) |
| `POST` | `/api/auth/register/` | Register new Gate Operator |
| `GET` | `/api/auth/me/` | Current authenticated user |
| `GET` | `/api/slots/` | Live slot grid with summary counts |
| `GET/POST` | `/api/zones/` | List zones (Admin can create) |
| `POST` | `/api/anpr/scan/` | Upload vehicle image → ANPR plate detection |
| `POST` | `/api/sessions/entry/` | Atomic slot assignment + OCR event log |
| `POST` | `/api/sessions/exit/` | Close session, compute fee, free slot, return receipt |
| `GET` | `/api/sessions/` | Paginated history (`?plate=`, `?status=`) |
| `GET` | `/api/ocr-logs/` | Recent OCR telemetry & accuracy stats |
| `GET` | `/api/analytics/summary/` | Revenue, peak hours, zone stats, OCR accuracy |
