"""
Google Apps Script (GAS) & Google Sheets Synchronization Module
Unified backend module for syncing Service Reports & PDFs to Google Sheets & Google Drive
"""

import os
import json
import base64
import threading
import requests
from datetime import datetime
from typing import Dict, Any, Optional

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_FILE = os.path.join(BASE_DIR, "data", "gas_config.json")

def get_gas_config() -> Dict[str, Any]:
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception as e:
            print(f"[GAS] Config read error: {e}")
    return {"enabled": False, "webapp_url": "", "last_synced": None, "last_status": None}

def save_gas_config(webapp_url: str, enabled: bool = True) -> Dict[str, Any]:
    cfg = get_gas_config()
    cfg["webapp_url"] = webapp_url.strip()
    cfg["enabled"] = bool(enabled and cfg["webapp_url"])
    os.makedirs(os.path.dirname(CONFIG_FILE), exist_ok=True)
    with open(CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=2)
    return cfg

VALID_SALES_GROUPS = ("A", "B", "C", "D", "R", "PD")

def normalize_sales_group(raw_group: Any) -> str:
    """Normalize group strings like 'A', 'group a', 'Group PD' -> 'Group A'..'Group PD', or 'Other'."""
    if not raw_group:
        return "Other"
    s = str(raw_group).strip().upper()
    s = s.replace("GROUP", "").replace("กลุ่ม", "").strip(" -_:")
    if s in VALID_SALES_GROUPS:
        return f"Group {s}"
    return "Other"

def sanitize_filename_part(name: Any, max_len: Optional[int] = None) -> str:
    if not name:
        return ""
    raw = str(name).replace("\r", " ").replace("\n", " ").replace("\t", " ")
    # Convert '/' and '\' to '-' so Job numbers like 'Job 1/69' stay readable as 'Job 1-69'
    raw = raw.replace("/", "-").replace("\\", "-")
    cleaned = "".join(c for c in raw if c not in r':*?"<>|')
    while "--" in cleaned:
        cleaned = cleaned.replace("--", "-")
    cleaned = " ".join(cleaned.split()).strip(" .-")
    if cleaned in ("", "-", "nan", "none", "None"):
        return ""
    if max_len and len(cleaned) > max_len:
        cut = cleaned[:max_len]
        if " " in cut and cut.rfind(" ") > int(max_len * 0.55):
            cut = cut[:cut.rfind(" ")]
        cleaned = cut.strip(" .-_")
    return cleaned

def build_report_pdf_filename(ticket_no: str, customer: str = "", detail: str = "") -> str:
    """Build delivery PDF filename: '{RequestNo} {Customer} {Detail}.pdf'."""
    parts = []
    clean_ticket = sanitize_filename_part(ticket_no)
    clean_cust = sanitize_filename_part(customer, max_len=80)
    clean_detail = sanitize_filename_part(detail, max_len=70)
    if clean_ticket:
        parts.append(clean_ticket)
    if clean_cust:
        parts.append(clean_cust)
    if clean_detail:
        parts.append(clean_detail)
    base = " ".join(parts) if parts else f"REPORT_{ticket_no}"
    return f"{base}.pdf"

def build_gas_payload(ticket_no: str, data: Dict[str, Any], pdf_path: Optional[str] = None) -> Dict[str, Any]:
    # Extract customer, site, group, and job detail
    customer = data.get("customer") or data.get("Customer") or data.get("exp_customer") or data.get("sat_customer") or ""
    raw_group = data.get("sales_group") or data.get("exp_group") or data.get("Group") or data.get("group") or ""
    if not raw_group and isinstance(data.get("form_instances"), list):
        for fi in data["form_instances"]:
            if isinstance(fi, dict) and isinstance(fi.get("data"), dict):
                g_val = fi["data"].get("exp_group") or fi["data"].get("sales_group")
                if g_val:
                    raw_group = g_val
                    break
    sales_group = normalize_sales_group(raw_group)

    job_detail = (
        data.get("job_detail")
        or data.get("Detail")
        or data.get("ProblemDetail")
        or data.get("Description")
        or data.get("cause")
        or data.get("sr_cause")
        or ""
    )
    if not job_detail and isinstance(data.get("form_instances"), list):
        for fi in data["form_instances"]:
            if isinstance(fi, dict) and isinstance(fi.get("data"), dict):
                d_val = fi["data"].get("cause") or fi["data"].get("sr_cause") or fi["data"].get("problem_detail")
                if d_val and str(d_val).strip() not in ("", "-"):
                    job_detail = d_val
                    break

    default_pdf_name = build_report_pdf_filename(ticket_no, customer, job_detail)
    plant = data.get("plant") or data.get("Plant") or data.get("Site") or data.get("site") or data.get("exp_place") or ""
    model = data.get("model") or data.get("PumpModel") or data.get("cr_pump_model") or data.get("insp_sheet_model") or ""
    serial = data.get("serial_no") or data.get("SerialNo") or data.get("cr_pump_serial") or data.get("insp_sheet_serial") or ""
    serviced_by = data.get("serviced_by") or data.get("tech_signer_name") or data.get("Tech") or data.get("tech") or ""
    serviced_date = data.get("serviced_date") or data.get("date") or data.get("cr_serviced_date") or data.get("exp_date") or ""
    status = data.get("_status", "submitted")

    # Forms included
    form_instances = data.get("form_instances", [])
    if form_instances:
        forms_list = []
        for fi in form_instances:
            code = fi.get("code", "")
            lbl = fi.get("customLabel")
            forms_list.append(f"{code} ({lbl})" if lbl else code)
        forms_included = ", ".join(forms_list)
    else:
        forms_included = "FM-EPS-23"

    # Total Expense
    total_expense = "-"
    if "exp_cost_labor" in data or "exp_amt_labor" in data:
        items = []
        for k in ["labor", "toll", "gas", "equip", "allowance", "hotel", "other"]:
            amt = data.get(f"exp_amt_{k}")
            if amt:
                items.append(f"{amt}")
        if items:
            total_expense = " / ".join(items)

    # Satisfaction Score
    sat_score = "-"
    if data.get("sat_total_score"):
        sat_score = f"{data.get('sat_total_score')} / 56 ({data.get('sat_percent', '100%')})"

    # Handle PDF base64 encoding if file exists and is under 20MB
    pdf_base64 = None
    pdf_filename = default_pdf_name
    if pdf_path and os.path.exists(pdf_path):
        size_mb = os.path.getsize(pdf_path) / (1024 * 1024)
        if size_mb <= 20:
            try:
                with open(pdf_path, "rb") as pf:
                    pdf_base64 = base64.b64encode(pf.read()).decode("utf-8")
                pdf_filename = default_pdf_name
            except Exception as e:
                print(f"[GAS] Base64 PDF encode error: {e}")

    return {
        "action": "sync_report",
        "request_no": ticket_no,
        "ticket_no": ticket_no,
        "status": status,
        "sales_group": sales_group,
        "group": sales_group,
        "job_detail": sanitize_filename_part(job_detail, max_len=120),
        "customer": customer,
        "plant": plant,
        "model": model,
        "serial": serial,
        "serviced_by": serviced_by,
        "serviced_date": serviced_date,
        "forms_included": forms_included,
        "total_expense": total_expense,
        "sat_score": sat_score,
        "pdf_filename": pdf_filename,
        "pdf_base64": pdf_base64,
        "raw_json": json.dumps(data, ensure_ascii=False),
        "raw_data": data
    }

def sync_to_google_sheet(ticket_no: str, data: Dict[str, Any], pdf_path: Optional[str] = None, async_mode: bool = True) -> Dict[str, Any]:
    cfg = get_gas_config()
    if not cfg.get("enabled") or not cfg.get("webapp_url"):
        return {"ok": False, "skipped": True, "reason": "GAS sync not enabled or URL not configured"}

    def _do_sync():
        try:
            invalidate_reports_cache()
            url = cfg["webapp_url"]
            payload = build_gas_payload(ticket_no, data, pdf_path)
            print(f"[GAS] Syncing ticket {ticket_no} to Google Sheets ({url[:45]}...)")
            
            # Google Apps Script web apps redirect 302 to googleusercontent.com
            resp = requests.post(url, json=payload, timeout=75, allow_redirects=True)
            if resp.status_code == 200:
                res_data = resp.json()
                cfg["last_synced"] = datetime.now().isoformat()
                cfg["last_status"] = "success"
                save_gas_config(cfg["webapp_url"], True)
                print(f"[GAS] Sync SUCCESS for ticket {ticket_no}: {res_data}")
                return res_data
            else:
                cfg["last_status"] = f"error HTTP {resp.status_code}"
                print(f"[GAS] Sync failed HTTP {resp.status_code}: {resp.text[:200]}")
                return {"ok": False, "status_code": resp.status_code, "text": resp.text[:200]}
        except Exception as e:
            cfg["last_status"] = f"exception {str(e)}"
            print(f"[GAS] Sync Exception: {e}")
            return {"ok": False, "error": str(e)}

    if async_mode:
        t = threading.Thread(target=_do_sync, daemon=True)
        t.start()
        return {"ok": True, "async": True, "ticket_no": ticket_no}
    else:
        return _do_sync()

def test_gas_connection(webapp_url: str) -> Dict[str, Any]:
    try:
        url = webapp_url.strip()
        resp = requests.get(url, timeout=15, allow_redirects=True)
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, dict) and data.get("ok") is False:
                return {"ok": False, "error": data.get("error", "GAS returned error"), "response": data}
            return {"ok": True, "response": data}
        return {"ok": False, "status_code": resp.status_code, "text": resp.text[:200]}
    except Exception as e:
        return {"ok": False, "error": str(e)}


# =============================================================================
# PERMANENT CLOUD SYNC: PHOTO REPORT PHOTOS, METADATA & DRAFT CLEANUP
# =============================================================================

def _post_gas_action(payload: Dict[str, Any], async_mode: bool = True, timeout: int = 45) -> Dict[str, Any]:
    cfg = get_gas_config()
    if not cfg.get("enabled") or not cfg.get("webapp_url"):
        return {"ok": False, "skipped": True}

    url = cfg["webapp_url"]
    action = payload.get("action", "unknown")
    ticket = payload.get("ticket_no") or payload.get("request_no") or ""

    def _run():
        try:
            resp = requests.post(url, json=payload, timeout=timeout, allow_redirects=True)
            if resp.status_code == 200:
                try:
                    res = resp.json()
                    print(f"[GAS:{action}] OK for {ticket}: {str(res)[:160]}")
                    return res
                except Exception:
                    return {"ok": True}
            print(f"[GAS:{action}] HTTP {resp.status_code} for {ticket}")
            return {"ok": False, "status_code": resp.status_code}
        except Exception as e:
            print(f"[GAS:{action}] Error for {ticket}: {e}")
            return {"ok": False, "error": str(e)}

    if async_mode:
        t = threading.Thread(target=_run, daemon=True)
        t.start()
        return {"ok": True, "async": True}
    return _run()


def upload_photo_to_drive(
    ticket_no: str,
    filename: str,
    file_path: str,
    photos_meta: Optional[list] = None,
    customer: str = "",
    job_detail: str = "",
    sales_group: str = "",
    async_mode: bool = True,
) -> Dict[str, Any]:
    """Backup an uploaded Photo Report JPEG to Google Drive so it survives Render restarts & works cross-device."""
    if not file_path or not os.path.exists(file_path):
        return {"ok": False, "error": "Local photo file missing"}
    try:
        with open(file_path, "rb") as f:
            b64 = base64.b64encode(f.read()).decode("utf-8")
    except Exception as e:
        return {"ok": False, "error": str(e)}

    clean_meta = None
    if isinstance(photos_meta, list):
        clean_meta = [
            {k: v for k, v in p.items() if k not in ("base64", "data_url", "dataUrl")} if isinstance(p, dict) else p
            for p in photos_meta
        ]

    payload = {
        "action": "upload_photo",
        "ticket_no": ticket_no.strip(),
        "customer": sanitize_filename_part(customer, max_len=80),
        "job_detail": sanitize_filename_part(job_detail, max_len=70),
        "sales_group": normalize_sales_group(sales_group) if sales_group else "",
        "filename": filename,
        "image_base64": b64,
        "photos_meta": clean_meta
    }
    return _post_gas_action(payload, async_mode=async_mode, timeout=60)


def sync_photo_meta_to_drive(
    ticket_no: str,
    photos_meta: Optional[list] = None,
    covers: Optional[Any] = None,
    recommended: Optional[str] = None,
    customer: str = "",
    job_detail: str = "",
    sales_group: str = "",
    async_mode: bool = True,
) -> Dict[str, Any]:
    """Sync Photo Report captions, order, covers, and recommendations to Google Drive."""
    clean_meta = None
    if isinstance(photos_meta, list):
        clean_meta = [
            {k: v for k, v in p.items() if k not in ("base64", "data_url", "dataUrl")} if isinstance(p, dict) else p
            for p in photos_meta
        ]
    payload: Dict[str, Any] = {
        "action": "save_photo_meta",
        "ticket_no": ticket_no.strip(),
        "customer": sanitize_filename_part(customer, max_len=80),
        "job_detail": sanitize_filename_part(job_detail, max_len=70),
        "sales_group": normalize_sales_group(sales_group) if sales_group else "",
    }
    if clean_meta is not None:
        payload["photos_meta"] = clean_meta
    if covers is not None:
        payload["covers"] = covers
    if recommended is not None:
        payload["recommended"] = recommended
    return _post_gas_action(payload, async_mode=async_mode, timeout=30)


def delete_photo_from_drive(ticket_no: str, filename: str, photos_meta: Optional[list] = None, async_mode: bool = True) -> Dict[str, Any]:
    """Delete a removed photo from Google Drive folder and update metadata."""
    clean_meta = None
    if isinstance(photos_meta, list):
        clean_meta = [
            {k: v for k, v in p.items() if k not in ("base64", "data_url", "dataUrl")} if isinstance(p, dict) else p
            for p in photos_meta
        ]
    payload = {
        "action": "delete_photo",
        "ticket_no": ticket_no.strip(),
        "filename": filename,
        "photos_meta": clean_meta
    }
    return _post_gas_action(payload, async_mode=async_mode, timeout=30)


def clear_draft_in_drive(ticket_no: str, async_mode: bool = True) -> Dict[str, Any]:
    """Trash the saved draft JSON in Google Drive when user explicitly clears all forms."""
    invalidate_reports_cache()
    payload = {
        "action": "clear_draft",
        "ticket_no": ticket_no.strip()
    }
    return _post_gas_action(payload, async_mode=async_mode, timeout=20)


def fetch_photos_bundle_from_drive(ticket_no: str) -> Optional[Dict[str, Any]]:
    """Fetch photo metadata, covers, and recommended text for a ticket from Google Drive."""
    cfg = get_gas_config()
    if not cfg.get("enabled") or not cfg.get("webapp_url"):
        return None
    try:
        url = cfg["webapp_url"]
        resp = requests.get(f"{url}?action=get_photos&ticket_no={ticket_no.strip()}", timeout=20, allow_redirects=True)
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, dict) and data.get("ok") and "photos" in data:
                return data
    except Exception as e:
        print(f"[GAS:get_photos] Notice for {ticket_no}: {e}")
    return None


def restore_photo_file_from_drive(ticket_no: str, filename: str, target_path: str) -> bool:
    """Download a missing photo JPEG from Google Drive and save it to target_path on local disk."""
    cfg = get_gas_config()
    if not cfg.get("enabled") or not cfg.get("webapp_url"):
        return False
    try:
        url = cfg["webapp_url"]
        resp = requests.get(
            f"{url}?action=get_photo_data&ticket_no={ticket_no.strip()}&filename={filename}",
            timeout=25,
            allow_redirects=True
        )
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, dict) and data.get("ok") and data.get("base64"):
                raw_bytes = base64.b64decode(data["base64"])
                os.makedirs(os.path.dirname(target_path), exist_ok=True)
                with open(target_path, "wb") as f:
                    f.write(raw_bytes)
                print(f"[GAS:get_photo_data] Restored {ticket_no}/{filename} ({len(raw_bytes)} bytes) from Google Drive")
                return True
    except Exception as e:
        print(f"[GAS:get_photo_data] Notice for {ticket_no}/{filename}: {e}")
    return False


_REPORTS_LIST_CACHE: Dict[str, Any] = {"ts": 0.0, "data": None}
_REPORTS_LIST_LOCK = threading.Lock()
_REPORTS_CACHE_TTL_SEC = 30.0


def invalidate_reports_cache() -> None:
    with _REPORTS_LIST_LOCK:
        _REPORTS_LIST_CACHE["ts"] = 0.0
        _REPORTS_LIST_CACHE["data"] = None


def list_reports_from_gas(force: bool = False) -> Dict[str, Any]:
    """Fetch all saved/submitted reports & Google Drive PDF links from Google Sheets via GAS v2.3 (30s cached)."""
    import time
    cfg = get_gas_config()
    if not cfg.get("enabled") or not cfg.get("webapp_url"):
        return {"reports": [], "spreadsheet_url": "", "folder_url": ""}

    now = time.time()
    if not force:
        with _REPORTS_LIST_LOCK:
            cached = _REPORTS_LIST_CACHE.get("data")
            if cached is not None and (now - _REPORTS_LIST_CACHE.get("ts", 0.0)) < _REPORTS_CACHE_TTL_SEC:
                return cached

    try:
        url = cfg["webapp_url"]
        resp = requests.get(f"{url}?action=list_reports", timeout=20, allow_redirects=True)
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, dict) and data.get("ok"):
                result = {
                    "reports": data.get("reports", []) if isinstance(data.get("reports"), list) else [],
                    "spreadsheet_url": data.get("spreadsheet_url", ""),
                    "folder_url": data.get("folder_url", ""),
                    "app_root_url": data.get("app_root_url", "")
                }
                with _REPORTS_LIST_LOCK:
                    _REPORTS_LIST_CACHE["ts"] = time.time()
                    _REPORTS_LIST_CACHE["data"] = result
                return result
    except Exception as e:
        print(f"[GAS:list_reports] Notice: {e}")
    return {"reports": [], "spreadsheet_url": "", "folder_url": ""}


def batch_rename_from_crm(items: list, async_mode: bool = True) -> Dict[str, Any]:
    """Ask GAS to auto-rename existing PDFs and Photo folders in Drive when CRM Detail of work changes."""
    if not items:
        return {"ok": True, "checked": 0}
    payload = {
        "action": "batch_rename_from_crm",
        "items": items
    }
    return _post_gas_action(payload, async_mode=async_mode, timeout=60)


def reorganize_drive_via_gas() -> Dict[str, Any]:
    """Trigger GAS v2.3 one-click Drive folder reorganization into Siamraj_Service_Report/."""
    cfg = get_gas_config()
    if not cfg.get("enabled") or not cfg.get("webapp_url"):
        return {"ok": False, "error": "GAS sync not enabled"}
    try:
        url = cfg["webapp_url"]
        resp = requests.get(f"{url}?action=reorganize_drive", timeout=60, allow_redirects=True)
        if resp.status_code == 200:
            return resp.json()
        return {"ok": False, "status_code": resp.status_code, "text": resp.text[:200]}
    except Exception as e:
        return {"ok": False, "error": str(e)}
