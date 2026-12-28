"""
MongoDB client helper with transparent local JSON fallback.
When MONGO_URI is configured and reachable, logs are persisted in MongoDB (ocr_events).
Otherwise, events are written to backend/data/ocr_events.json so local dev works zero-config.
"""
import json
import threading
from datetime import datetime, timezone
from pathlib import Path

from django.conf import settings

_lock = threading.Lock()
_mongo_collection = None
_mongo_attempted = False


def _get_mongo_collection():
    global _mongo_collection, _mongo_attempted
    if _mongo_attempted:
        return _mongo_collection

    _mongo_attempted = True
    uri = getattr(settings, "MONGO_URI", "")
    if not uri:
        return None

    try:
        from pymongo import MongoClient

        client = MongoClient(uri, serverSelectionTimeoutMS=2000)
        client.admin.command("ping")
        db_name = getattr(settings, "MONGO_DB", "smartpark_logs")
        _mongo_collection = client[db_name]["ocr_events"]
    except Exception:
        _mongo_collection = None
    return _mongo_collection


def _local_log_path() -> Path:
    log_dir = Path(settings.LOCAL_LOG_DIR)
    log_dir.mkdir(parents=True, exist_ok=True)
    return log_dir / "ocr_events.json"


def _read_local_logs() -> list:
    path = _local_log_path()
    if not path.exists():
        return []
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError):
        return []


def _write_local_logs(items: list) -> None:
    path = _local_log_path()
    path.write_text(json.dumps(items[-500:], indent=2), encoding="utf-8")


def log_ocr_event(payload: dict) -> dict:
    doc = {
        **payload,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    col = _get_mongo_collection()
    if col is not None:
        inserted = col.insert_one(doc)
        doc["_id"] = str(inserted.inserted_id)
        doc["storage"] = "mongodb"
        return doc

    with _lock:
        items = _read_local_logs()
        doc["_id"] = f"local-{len(items) + 1}"
        doc["storage"] = "local-json"
        items.append(doc)
        _write_local_logs(items)
    return doc


def fetch_ocr_events(limit: int = 50) -> tuple[str, list]:
    col = _get_mongo_collection()
    if col is not None:
        cursor = col.find().sort("timestamp", -1).limit(limit)
        events = []
        for item in cursor:
            item["_id"] = str(item["_id"])
            events.append(item)
        return "mongodb", events

    with _lock:
        items = list(reversed(_read_local_logs()))[:limit]
    return "local-json", items


def compute_ocr_stats() -> dict:
    storage, events = fetch_ocr_events(limit=500)
    total = len(events)
    if total == 0:
        return {
            "storage": storage,
            "total_scans": 0,
            "auto_verified": 0,
            "manual_overrides": 0,
            "auto_accuracy_pct": 0.0,
            "avg_processing_ms": 0,
        }

    overrides = sum(1 for e in events if e.get("manual_override"))
    auto_ok = total - overrides
    times = [int(e.get("processing_time_ms", 0)) for e in events if e.get("processing_time_ms")]
    avg_ms = int(sum(times) / len(times)) if times else 0
    return {
        "storage": storage,
        "total_scans": total,
        "auto_verified": auto_ok,
        "manual_overrides": overrides,
        "auto_accuracy_pct": round((auto_ok / total) * 100, 1),
        "avg_processing_ms": avg_ms,
    }
