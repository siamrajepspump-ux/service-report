"""

Siamraj Service Report - Unified Backend API Server

"""



import os

import sys

import csv

import json

import uuid

import shutil

import time

from typing import Dict, Any, List, Optional, Tuple

from datetime import datetime, timezone

def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")

def _normalize_iso_utc(ts: Any) -> str:
    s = str(ts or "").strip()
    if not s:
        return ""
    if "T" in s and not s.endswith("Z") and "+" not in s[10:] and "-" not in s[10:]:
        return s + "Z"
    return s

import openpyxl
import requests
import base64

from fastapi import FastAPI, UploadFile, File, Form, Query, HTTPException, BackgroundTasks, Body, Response, Request

from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.gzip import GZipMiddleware

from fastapi.staticfiles import StaticFiles

from fastapi.responses import FileResponse, JSONResponse, HTMLResponse, RedirectResponse

from pydantic import BaseModel



# Add current directory and pdf_engine to sys.path

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))

BASE_DIR = os.path.dirname(CURRENT_DIR)

sys.path.append(CURRENT_DIR)

sys.path.append(os.path.join(CURRENT_DIR, "pdf_engine"))



from iso_engine import IsoPdfEngine
import gas_sync



app = FastAPI(

    title="Siamraj Service Report API",

    version="2.0.0",

    description="Unified API for Service Report, Inspection, Photo Report & ISO PDF Automation"

)



# Enable GZip compression for responses > 1000 bytes (compresses JSON, HTML, JS by ~80-85%)
app.add_middleware(GZipMiddleware, minimum_size=1000)

# Enable CORS for local development and mobile network access

app.add_middleware(

    CORSMiddleware,

    allow_origins=["*"],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"],

)



@app.middleware("http")
async def add_cache_control_headers(request, call_next):
    response = await call_next(request)
    path = request.url.path
    if path == "/" or path.endswith(".html"):
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
        response.headers["Pragma"] = "no-cache"
    elif any(path.endswith(ext) for ext in [".js", ".css"]):
        # Cache with validation: browser checks ETag/304 without re-downloading entire 250KB file
        response.headers["Cache-Control"] = "no-cache, must-revalidate"
    elif any(path.endswith(ext) for ext in [".png", ".jpg", ".jpeg", ".svg", ".ico", ".woff", ".woff2"]):
        response.headers["Cache-Control"] = "public, max-age=86400"
    return response



DATA_DIR = os.path.join(BASE_DIR, "data")

STORAGE_DIR = os.path.join(BASE_DIR, "storage")

REPORTS_DIR = os.path.join(STORAGE_DIR, "reports")

PHOTOS_DIR = os.path.join(STORAGE_DIR, "photos")

OUTPUT_PDF_DIR = os.path.join(STORAGE_DIR, "output_pdf")

FRONTEND_DIR = os.path.join(BASE_DIR, "frontend", "public")



for d in [DATA_DIR, STORAGE_DIR, REPORTS_DIR, PHOTOS_DIR, OUTPUT_PDF_DIR]:

    os.makedirs(d, exist_ok=True)



pdf_engine = IsoPdfEngine()



# Primary source on Google Drive and local fallback

PRIMARY_TICKETS_CSV = r"G:\My Drive\Service_App_Data\Tickets_Cleaned.csv"

FALLBACK_TICKETS_CSV = os.path.join(DATA_DIR, "crm_tickets_cache.csv")



# In-memory CRM cache

crm_cache: List[Dict[str, Any]] = []

crm_cache_mtime: float = 0.0



# Safe startup: preserve all user drafts and submissions

def load_crm_cache(force: bool = False) -> List[Dict[str, Any]]:

    global crm_cache, crm_cache_mtime



    # Auto clean if raw Tickets.csv is newer than Tickets_Cleaned.csv

    raw_csv = r"G:\My Drive\Service_App_Data\Tickets.csv"

    clean_csv = r"G:\My Drive\Service_App_Data\Tickets_Cleaned.csv"

    if os.path.exists(raw_csv) and os.path.exists(clean_csv):

        try:

            if os.path.getmtime(raw_csv) > os.path.getmtime(clean_csv):

                import sys

                app_data_dir = r"G:\My Drive\Service_App_Data"

                if app_data_dir not in sys.path:

                    sys.path.insert(0, app_data_dir)

                from clean_data import run_data_cleaning

                run_data_cleaning()

                print("[CRM Cache] Auto-cleaned newer Tickets.csv on the fly!")

        except Exception as ex:

            print(f"[CRM Cache] Auto-clean notice: {ex}")



    target_path = PRIMARY_TICKETS_CSV if os.path.exists(PRIMARY_TICKETS_CSV) else FALLBACK_TICKETS_CSV

    if not os.path.exists(target_path):

        print(f"[CRM Cache] Neither primary nor fallback CSV exists.")

        return crm_cache



    try:

        current_mtime = os.path.getmtime(target_path)

        if not force and current_mtime == crm_cache_mtime and crm_cache:

            return crm_cache



        is_service_app_data = (target_path == PRIMARY_TICKETS_CSV)
        with open(target_path, mode="r", encoding="utf-8-sig") as f:
            reader = csv.DictReader(f)
            loaded_items = []
            clean_str = lambda val: "" if (val is None or str(val).strip().lower() in ["nan", "none"]) else str(val).strip()

            for r in reader:
                item = {k: clean_str(v) for k, v in r.items()}

                if is_service_app_data:
                    # In Tickets_Cleaned.csv:
                    # Title = Request No (e.g. 260024, 260001)
                    # Ticket Number = Vtiger Ticket No (e.g. TT4635)
                    req_no = clean_str(r.get("Title"))
                    vtiger_no = clean_str(r.get("Ticket Number"))
                    if not req_no:
                        req_no = vtiger_no
                    if not req_no:
                        continue

                    item["RequestNo"] = req_no
                    item["TicketNo"] = req_no
                    item["TicketKey"] = req_no
                    item["VtigerTicket"] = vtiger_no
                    item["Customer"] = clean_str(r.get("Organization Name"))
                    item["Site"] = clean_str(r.get("Address or Site"))
                    item["ContactPerson"] = clean_str(r.get("Site Contact Person"))
                    item["ContactPhone"] = clean_str(r.get("Site Contact Phone"))
                    item["Model"] = clean_str(r.get("Model"))
                    item["SerialNo"] = clean_str(r.get("Serial Number"))
                    item["Product"] = clean_str(r.get("Product"))
                    item["ServiceBy"] = clean_str(r.get("Service By"))
                    item["SalesOrder"] = clean_str(r.get("Sales Orders"))
                    item["Description"] = clean_str(r.get("Description"))
                    item["ProblemDetail"] = clean_str(r.get("Description"))
                    item["Cause"] = clean_str(r.get("Cause"))
                    item["Prevention"] = clean_str(r.get("Prevention"))
                    item["Solution"] = clean_str(r.get("Solution"))
                    item["AppointmentDate"] = clean_str(r.get("Appointment Date"))
                    item["CompletedDate"] = clean_str(r.get("Completed Date"))
                    item["CreatedDate"] = clean_str(r.get("Created Time"))
                    item["Status"] = clean_str(r.get("Status")) or "Open"
                    loaded_items.append(item)
                else:
                    # In crm_tickets_cache.csv:
                    # TicketKey = Request No (e.g. 260678, 260024, A620101)
                    # TicketNo = Vtiger Ticket No (e.g. TT5290, TT1)
                    raw_key = clean_str(r.get("TicketKey"))
                    raw_no = clean_str(r.get("TicketNo"))

                    if raw_key and (not raw_key.startswith("TT")):
                        req_no = raw_key
                        vtiger_no = raw_no
                    elif raw_no and (not raw_no.startswith("TT")):
                        req_no = raw_no
                        vtiger_no = raw_key
                    else:
                        req_no = raw_key or raw_no
                        vtiger_no = raw_no or raw_key

                    if not req_no:
                        continue

                    item["RequestNo"] = req_no
                    item["TicketNo"] = req_no          # TicketNo is ALWAYS Request No (e.g. 260024)
                    item["TicketKey"] = req_no         # Keeps compatibility
                    item["VtigerTicket"] = vtiger_no   # e.g. TT4635
                    item["Status"] = clean_str(r.get("Status")) or "Open"
                    loaded_items.append(item)

            # Deduplicate loaded_items by RequestNo / TicketKey
            dedup_dict = {}
            for it in loaded_items:
                k = it.get("RequestNo") or it.get("TicketNo") or it.get("TicketKey")
                if not k:
                    continue
                if k not in dedup_dict:
                    dedup_dict[k] = it
                else:
                    for field, val in it.items():
                        if val and not dedup_dict[k].get(field):
                            dedup_dict[k][field] = val
            def get_recency_key(t):
                d_str = str(t.get("CreatedDate") or t.get("Created Time") or t.get("AppointmentDate") or "").strip()
                req = str(t.get("RequestNo") or t.get("TicketNo") or t.get("TicketKey") or "").strip()
                num = int(req) if req.isdigit() else 0
                year_prefix = int(req[:2]) if (len(req) >= 2 and req[:2].isdigit()) else 0
                return (d_str, year_prefix, num, req)

            crm_cache = sorted(list(dedup_dict.values()), key=get_recency_key, reverse=True)
            crm_cache_mtime = current_mtime
            print(f"[CRM Cache] Loaded {len(crm_cache)} unique tickets from {target_path} (updated: {time.ctime(current_mtime)})")
    except Exception as e:
        print(f"[CRM Cache] Error loading {target_path}: {e}")
    return crm_cache

load_crm_cache(force=True)

# =============================================================================
# API ROUTES: TICKETS & CRM
# =============================================================================
@app.get("/api/health")
def health_check():
    load_crm_cache()
    return {
        "status": "online",
        "timestamp": datetime.now().isoformat(),
        "tickets_cached": len(crm_cache),
        "source": PRIMARY_TICKETS_CSV if os.path.exists(PRIMARY_TICKETS_CSV) else FALLBACK_TICKETS_CSV,
        "version": "2.0.0"
    }

TECHNICIANS_FILE = os.path.join(DATA_DIR, "active_technicians.json")

DEFAULT_ACTIVE_TECHS = [
    { "name": "โชคชัย", "fullName": "นาย โชคชัย เป็นอัน", "position": "Senior Technician" },
    { "name": "พูลศักดิ์", "fullName": "นาย พูลศักดิ์ จำปาบุรี", "position": "Senior Technician" },
    { "name": "พิชิตชัย", "fullName": "นาย พิชิตชัย แสดใหม่", "position": "Senior Technician" },
    { "name": "ธนพล", "fullName": "นาย ธนพล สุภิษะ", "position": "Senior Technician" },
    { "name": "ฉัตรชัย", "fullName": "นาย ฉัตรชัย เที่ยงเกตุ", "position": "Technician" },
    { "name": "ธีริทธิ์", "fullName": "นาย ธีริทธิ์ ตาลพุดซา", "position": "Technician" },
    { "name": "ภาศกร", "fullName": "นาย ภาศกร ธรรมประชา", "position": "Technician" },
    { "name": "โชคอำนวย", "fullName": "นาย โชคอำนวย ดอนแก้ว", "position": "Technician" },
    { "name": "วีรวัฒน์", "fullName": "นาย วีรวัฒน์ คุประตกุล", "position": "Technician" },
    { "name": "สนั่น", "fullName": "นาย สนั่น จอมทรักษ์", "position": "Engineer" },
    { "name": "รณพร", "fullName": "นาย รณพร หยวกใจธรรม", "position": "Planner" },
    { "name": "Paisan Sangawong", "fullName": "Paisan Sangawong", "position": "Assist. Manager" }
]

SALES_USERS_MAP = {
    "vipoo": "Vipoo Srisawadi",
    "nattawut": "Nattawut Junkong",
    "sujittra": "Sujittra Tungprakobjaroen",
    "pattamaporn": "Pattamaporn Chadkurupin",
    "thanaaran": "Thanaaran Sirawattanamongkol",
    "kanittha_c": "Kanittha Cheryhom",
    "benjamas": "Benjamas Tanjit",
    "katewadee": "Katewadee Pratipagorn",
    "thitima": "Thitima Plaibua",
    "udomlak": "Udomlak Panya-Apiban",
    "saovaluck": "Saovaluck Jangjai",
    "sarawut_v": "Sarawut Viseshasiri",
    "tanaporn": "Tanaporn Chanchanaroj",
    "napadol": "Napadol Peoksangthip",
    "phanuwat": "Phanuwat Murot",
    "patthamanan": "Patthamanan Pudgajang",
    "peeraya": "Peeraya Peeploy",
    "piyanuch": "Piyanuch Janthanarak",
    "samantha_t": "Samantha Tanittha Nilsandhi"
}

def resolve_sales_person(t: Dict[str, Any]) -> str:
    assigned = str(
        t.get("AssignedTo") or 
        t.get("Assigned To") or 
        t.get("Assigned_To") or 
        t.get("Sales") or 
        t.get("SalesPerson") or 
        t.get("sales_person") or 
        t.get("Sales Person") or 
        ""
    ).strip()
    if not assigned or assigned.lower() in ["-", "nan", "none", "null"]:
        return ""
    if assigned.lower() in SALES_USERS_MAP:
        return SALES_USERS_MAP[assigned.lower()]
    if " " in assigned:
        return assigned
    return assigned.title()

def resolve_sales_group(t: Dict[str, Any]) -> str:
    return str(
        t.get("Request By Group") or 
        t.get("RequestByGroup") or 
        t.get("Request_By_Group") or 
        t.get("Group") or 
        t.get("sales_group") or 
        t.get("SalesGroup") or 
        ""
    ).strip()

def _find_crm_ticket(ticket_no: str) -> Optional[Dict[str, Any]]:
    t_clean = str(ticket_no or "").strip().lower()
    if not t_clean:
        return None
    try:
        crm_list = load_crm_cache()
        for c_item in crm_list:
            for key in ("RequestNo", "TicketNo", "TicketKey", "VtigerTicket"):
                if str(c_item.get(key, "")).strip().lower() == t_clean:
                    return c_item
    except Exception:
        pass
    return None

def _enrich_report_group_and_detail(ticket_no: str, data: Dict[str, Any]) -> Tuple[str, str]:
    """Populate normalized sales_group (Group A/B/C/D/R/PD/Other) and job_detail from CRM + form data."""
    crm_item = _find_crm_ticket(ticket_no)

    # 1. Sales Group (CRM or form exp_group)
    raw_group = data.get("sales_group") or data.get("exp_group") or data.get("group") or ""
    if not raw_group and isinstance(data.get("form_instances"), list):
        for fi in data["form_instances"]:
            if isinstance(fi, dict) and isinstance(fi.get("data"), dict):
                gv = fi["data"].get("exp_group") or fi["data"].get("sales_group")
                if gv:
                    raw_group = gv
                    break
    if not raw_group and crm_item:
        raw_group = resolve_sales_group(crm_item)
    norm_group = gas_sync.normalize_sales_group(raw_group)
    data["sales_group"] = norm_group

    # 2. Customer, Sales Person & Technician fallback from CRM
    if not data.get("customer") and crm_item:
        c_cust = crm_item.get("Customer") or crm_item.get("Organization Name") or ""
        if c_cust:
            data["customer"] = c_cust
    if crm_item:
        if not str(data.get("sales_person") or "").strip() or str(data.get("sales_person") or "").strip() == "-":
            sp = resolve_sales_person(crm_item)
            if sp:
                data["sales_person"] = sp
        if not str(data.get("serviced_by") or "").strip() or str(data.get("serviced_by") or "").strip() == "-":
            raw_sb = str(crm_item.get("ServiceBy") or crm_item.get("Service By") or "").strip()
            if raw_sb:
                sb_clean = raw_sb
                for pfx in ("นางสาว", "นาย", "นาง"):
                    if sb_clean.startswith(pfx):
                        sb_clean = sb_clean[len(pfx):].strip()
                data["serviced_by"] = sb_clean.split()[0] if sb_clean else ""

    # 3. Job Detail (CRM Detail -> CRM ProblemDetail -> CRM Description -> Form cause)
    raw_detail = ""
    if crm_item:
        for k in ("Detail", "ProblemDetail", "Description"):
            v = str(crm_item.get(k) or "").strip()
            if v and v not in ("-", "nan", "none", "None"):
                raw_detail = v
                break
    if not raw_detail:
        for k in ("job_detail", "Detail", "ProblemDetail", "Description", "cause", "sr_cause"):
            v = str(data.get(k) or "").strip()
            if v and v not in ("-", "nan", "none", "None"):
                raw_detail = v
                break
    if not raw_detail and isinstance(data.get("form_instances"), list):
        for fi in data["form_instances"]:
            if isinstance(fi, dict) and isinstance(fi.get("data"), dict):
                for k in ("cause", "sr_cause", "problem_detail", "job_detail"):
                    v = str(fi["data"].get(k) or "").strip()
                    if v and v not in ("-", "nan", "none", "None"):
                        raw_detail = v
                        break
            if raw_detail:
                break

    clean_detail = gas_sync.sanitize_filename_part(raw_detail, max_len=120)
    data["job_detail"] = clean_detail
    return norm_group, clean_detail

@app.get("/api/technicians")
def list_technicians():
    """Return sorted unique list of active technicians from data/active_technicians.json"""
    techs = DEFAULT_ACTIVE_TECHS
    if os.path.exists(TECHNICIANS_FILE):
        try:
            with open(TECHNICIANS_FILE, "r", encoding="utf-8") as f:
                loaded = json.load(f)
                if isinstance(loaded, list) and len(loaded) > 0:
                    techs = loaded
        except Exception as e:
            print(f"Error reading {TECHNICIANS_FILE}: {e}")
    return {"technicians": techs}

@app.post("/api/technicians")
def update_technicians(payload: Dict[str, Any] = Body(...)):
    """Save updated list of active technicians to data/active_technicians.json"""
    techs = payload.get("technicians")
    if not isinstance(techs, list):
        raise HTTPException(status_code=400, detail="Invalid payload, 'technicians' array required")
    with open(TECHNICIANS_FILE, "w", encoding="utf-8") as f:
        json.dump(techs, f, ensure_ascii=False, indent=2)
    return {"ok": True, "technicians": techs}

def _extract_iso_date(raw_date: Any) -> str:
    """Normalize date strings like '2026-12-21', '2026-12-21 08:30', '21/12/2026', '21/12/2569' -> 'YYYY-MM-DD'."""
    if not raw_date:
        return ""
    s = str(raw_date).strip()
    if not s or s.lower() in ("-", "nan", "none", "null"):
        return ""
    import re
    # YYYY-MM-DD or YYYY/MM/DD
    m = re.match(r"^(\d{4})[-/](\d{1,2})[-/](\d{1,2})", s)
    if m:
        y, mo, d = int(m.group(1)), int(m.group(2)), int(m.group(3))
        if y > 2400:
            y -= 543
        return f"{y:04d}-{mo:02d}-{d:02d}"
    # DD/MM/YYYY or DD-MM-YYYY
    m2 = re.match(r"^(\d{1,2})[-/](\d{1,2})[-/](\d{4})", s)
    if m2:
        d, mo, y = int(m2.group(1)), int(m2.group(2)), int(m2.group(3))
        if y > 2400:
            y -= 543
        return f"{y:04d}-{mo:02d}-{d:02d}"
    return ""

@app.get("/api/tickets")
def list_tickets(
    q: Optional[str] = Query(None),
    appointment_date: Optional[str] = Query(None),
    page: int = 1,
    limit: int = 25,
    sort: str = "desc"
):
    """Search and paginate cached CRM tickets by Request No. (primary), Customer, Model, Serial, TT, or Appointment Date"""
    load_crm_cache()
    results = crm_cache

    resolved_appt_date = ""
    if appointment_date:
        ad_str = appointment_date.strip().lower()
        if ad_str == "today":
            from datetime import timezone, timedelta
            bkk_now = datetime.now(timezone(timedelta(hours=7)))
            resolved_appt_date = bkk_now.strftime("%Y-%m-%d")
        else:
            resolved_appt_date = _extract_iso_date(ad_str)
        if resolved_appt_date:
            results = [
                t for t in results
                if _extract_iso_date(t.get("AppointmentDate") or t.get("Appointment Date")) == resolved_appt_date
            ]

    if q:
        query = q.lower().strip()
        # Support multi-word AND search (e.g. "บริด 179" or "บริด ถอด") and '/' <-> '-' Job No. normalization
        tokens = [tok for tok in query.split() if tok]

        def _ticket_haystack(t: Dict[str, Any]) -> str:
            parts = [
                str(t.get("RequestNo", "")),
                str(t.get("TicketNo", "")),
                str(t.get("TicketKey", "")),
                str(t.get("VtigerTicket", "")),
                str(t.get("Customer", "")),
                str(t.get("Organization Name", "")),
                str(t.get("Site", "")),
                str(t.get("ProblemDetail", "")),
                str(t.get("Description", "")),
                str(t.get("Detail", "")),
                str(t.get("Model", "")),
                str(t.get("SerialNo", "")),
                str(t.get("ServiceBy", "")),
                str(t.get("SalesOrder", "")),
                str(t.get("Group", "")),
            ]
            joined = " ".join(parts).lower()
            return joined

        def _matches_all_tokens(t: Dict[str, Any]) -> bool:
            hay = _ticket_haystack(t)
            hay_norm = hay.replace("/", "-")
            for tok in tokens:
                tok_norm = tok.replace("/", "-")
                if tok not in hay and tok_norm not in hay_norm:
                    return False
            return True

        results = [t for t in results if _matches_all_tokens(t)]

        # Prioritize Request Number match #1, then Customer match, then Detail/Job match — newest Request No. first within same tier!
        def _req_num_desc(t: Dict[str, Any]) -> int:
            r_str = str(t.get("RequestNo") or t.get("TicketNo") or "").strip()
            digits = "".join(ch for ch in r_str if ch.isdigit())
            return -int(digits) if digits else 0

        def sort_rank(t):
            req = str(t.get("RequestNo", "")).lower()
            cust = str(t.get("Customer", "")).lower()
            vt = str(t.get("VtigerTicket", "")).lower()
            num_desc = _req_num_desc(t)
            if req == query:
                return (0, num_desc)
            if req.startswith(query):
                return (1, num_desc)
            if query in req:
                return (2, num_desc)
            if cust == query:
                return (3, num_desc)
            if cust.startswith(query) or (tokens and cust.startswith(tokens[0])):
                return (4, num_desc)
            if query in cust or (tokens and tokens[0] in cust):
                return (5, num_desc)
            if vt == query:
                return (6, num_desc)
            return (7, num_desc)

        results.sort(key=sort_rank)

        # Ensure results are strictly unique by RequestNo
        seen_keys = set()
        deduped_results = []
        for r in results:
            k = r.get("RequestNo") or r.get("TicketNo") or r.get("TicketKey")
            if k and k in seen_keys:
                continue
            seen_keys.add(k)
            deduped_results.append(r)
        results = deduped_results
    elif sort == "asc":
        results = list(reversed(results))

    total = len(results)
    start = (page - 1) * limit
    end = start + limit
    items = [dict(r) for r in results[start:end]]
    for item in items:
        item["sales_person"] = resolve_sales_person(item)
        item["sales_group"] = resolve_sales_group(item)
    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
        "appointment_date": resolved_appt_date
    }

@app.get("/api/tickets/{ticket_no}")
def get_ticket(ticket_no: str):
    """Retrieve full details of a specific ticket by Request No. or Vtiger Ticket"""
    load_crm_cache()
    t_clean = ticket_no.strip().lower()
    for t in crm_cache:
        t_req = str(t.get("RequestNo", "")).strip().lower()
        t_no = str(t.get("TicketNo", "")).strip().lower()
        t_key = str(t.get("TicketKey", "")).strip().lower()
        t_vtiger = str(t.get("VtigerTicket", "")).strip().lower()
        if t_req == t_clean or t_no == t_clean or t_key == t_clean or t_vtiger == t_clean:
            res = dict(t)
            res["sales_person"] = resolve_sales_person(t)
            res["sales_group"] = resolve_sales_group(t)
            return res

    # Fallback: allow opening saved reports / manual drafts even if ticket is not in CRM CSV
    raw_ticket = ticket_no.strip()
    saved_data = None
    for fname in [f"{raw_ticket}_submitted.json", f"{raw_ticket}_draft.json"]:
        fpath = os.path.join(REPORTS_DIR, fname)
        if os.path.exists(fpath):
            try:
                with open(fpath, "r", encoding="utf-8") as sf:
                    saved_data = json.load(sf)
                break
            except Exception:
                pass

    if not saved_data:
        try:
            cfg = gas_sync.get_gas_config()
            if cfg.get("enabled") and cfg.get("webapp_url"):
                resp = requests.get(f"{cfg['webapp_url']}?action=get_draft&ticket_no={raw_ticket}", timeout=15, allow_redirects=True)
                if resp.status_code == 200:
                    gd = resp.json()
                    if isinstance(gd, dict) and gd.get("ok") is not False and (gd.get("request_no") or gd.get("ticket_no") or gd.get("customer")):
                        saved_data = gd
        except Exception:
            pass

    if saved_data:
        return {
            "RequestNo": raw_ticket,
            "TicketNo": raw_ticket,
            "TicketKey": raw_ticket,
            "VtigerTicket": "",
            "Customer": saved_data.get("customer") or "-",
            "Site": saved_data.get("plant") or saved_data.get("site") or "-",
            "ContactPerson": saved_data.get("contact_person") or "-",
            "ContactPhone": saved_data.get("contact_no") or "-",
            "Model": saved_data.get("pump_model") or saved_data.get("model") or "",
            "SerialNo": saved_data.get("serial_no") or "",
            "Product": saved_data.get("pump_brand") or "",
            "ServiceBy": saved_data.get("serviced_by") or saved_data.get("tech_name") or "",
            "SalesOrder": saved_data.get("sales_orders") or saved_data.get("so") or "",
            "Status": saved_data.get("_status") or "Draft",
            "sales_person": saved_data.get("sale_name") or saved_data.get("exp_sales_name") or "",
            "sales_group": saved_data.get("exp_group") or "",
            "_from_saved_report": True
        }

    raise HTTPException(status_code=404, detail="Ticket not found")

@app.post("/api/tickets/reload")

def reload_tickets():

    """Force reload tickets from Google Drive and auto-rename existing Drive PDFs/Photo folders if CRM Detail changed."""

    tickets = load_crm_cache(force=True)

    # Background sync: if Detail of work changed in CRM (e.g. 'ถอดตรวจเช็ค' -> 'ถอดตรวจเช็ค Job 1/69'),
    # automatically rename existing PDFs and Photo folders in Google Drive!
    def _bg_sync_crm_names(cached_tickets):
        try:
            cloud = gas_sync.list_reports_from_gas()
            existing_reqs = {str(r.get("ticket_no", "")).strip() for r in (cloud.get("reports") or []) if r.get("ticket_no")}
            rename_items = []
            for t in (cached_tickets or []):
                req = str(t.get("RequestNo") or t.get("TicketNo") or "").strip()
                if not req:
                    continue
                if existing_reqs and req not in existing_reqs:
                    continue
                ctx = {}
                grp, det = _enrich_report_group_and_detail(req, ctx)
                cust = ctx.get("customer") or t.get("Customer") or t.get("Organization Name") or ""
                if cust or det:
                    rename_items.append({
                        "request_no": req,
                        "customer": cust,
                        "job_detail": det,
                        "sales_group": grp
                    })
            if rename_items:
                gas_sync.batch_rename_from_crm(rename_items, async_mode=False)
        except Exception as re_err:
            print(f"[ReloadTickets] Background Drive auto-rename notice: {re_err}")

    try:
        import threading
        threading.Thread(target=_bg_sync_crm_names, args=(list(tickets or []),), daemon=True).start()
    except Exception:
        pass

    target_path = PRIMARY_TICKETS_CSV if os.path.exists(PRIMARY_TICKETS_CSV) else FALLBACK_TICKETS_CSV

    return {

        "status": "success",

        "tickets_cached": len(tickets),

        "source": target_path,

        "timestamp": datetime.now().isoformat()

    }


@app.post("/api/gas/reorganize-drive")
def reorganize_drive_folders():
    """Organize all loose app folders in Google Drive under Siamraj_Service_Report/."""
    return gas_sync.reorganize_drive_via_gas()



# =============================================================================

# API ROUTES: BOM (VIKING & GOULDS) & INSPECTION SPECS

# =============================================================================

def _load_insp_csv_data():

    insp_csv_path = os.path.join(DATA_DIR, "bom", "viking", "insp.csv")

    if not os.path.exists(insp_csv_path):

        return []

    try:

        with open(insp_csv_path, "r", encoding="utf-8-sig") as f:

            return list(csv.DictReader(f))

    except:

        return []



def _resolve_pir_file(model_str: str, insp_files: set, models_data: dict) -> Optional[str]:

    m = model_str.strip().upper()

    if not m:

        return None

    if m in insp_files:

        return m

    if f"PIR-{m}" in insp_files:

        return f"PIR-{m}"



    m_info = models_data.get(m, {})

    if m_info.get("insp") and m_info["insp"] in insp_files:

        return m_info["insp"]

    for opt in m_info.get("inspOptions", []):

        if opt in insp_files:

            return opt



    sizes = ["ROTOR", "CASING", "BUSHING", "SHAFT", "IDLER", "AL", "AK", "AS", "GG", "HJ", "HL", "FH", "KK", "LQ", "LL", "LS", "QS", "RS", "KE", "KKE", "ALE", "ATE", "HLE", "LSE", "C", "F", "G", "H", "J", "K", "L", "M", "N", "P", "Q", "R", "W"]

    sizes.sort(key=len, reverse=True)



    matched_size = None

    series_part = ""

    for s in sizes:

        if m.startswith(s):

            matched_size = s

            series_part = m[len(s):]

            break



    clean_series = series_part

    alt_series = series_part

    if series_part.startswith("4") and len(series_part) > 2:

        if series_part.startswith("41") and len(series_part) >= 4 and series_part[2] in "1234567890":

            alt_series = series_part[1:]

        elif series_part.startswith("4") and len(series_part) == 3 and series_part[1:] == "32":

            alt_series = "32"



    candidates = [

        f"PIR-{series_part}-{matched_size}",

        f"PIR-{alt_series}-{matched_size}",

        f"PIR-{matched_size}-{series_part}",

        f"PIR-{matched_size}{series_part}",

        f"{matched_size}{series_part}",

        f"{m}"

    ]

    if matched_size == "LQ":

        candidates.extend([f"PIR-{series_part}-LLQ", f"PIR-{alt_series}-LLQ"])



    for c in candidates:

        if c in insp_files:

            return c



    for f in insp_files:

        if matched_size and f"-{matched_size}" in f:

            if series_part in f or alt_series in f:

                return f



    return None



def _parse_insp_num(s: str) -> Optional[float]:

    if not s:

        return None

    s = s.strip()

    if s.startswith("."):

        s = "0" + s

    if s.count(".") > 1:

        p = s.split(".")

        s = p[0] + "." + "".join(p[1:])

    try:

        return float(s)

    except:

        return None



def _build_inspection_19_rows(model_str: str) -> Tuple[Optional[str], List[Dict[str, Any]]]:

    insp_rows = _load_insp_csv_data()

    if not insp_rows:

        return None, []

    insp_files = set(r["File"] for r in insp_rows)



    models_file = os.path.join(DATA_DIR, "bom", "viking", "models.json")

    models_data = {}

    if os.path.exists(models_file):

        try:

            with open(models_file, "r", encoding="utf-8") as f:

                models_data = json.load(f).get("models", {})

        except:

            pass



    pir_file = _resolve_pir_file(model_str, insp_files, models_data)

    if not pir_file:

        return None, []



    items = [r for r in insp_rows if r["File"] == pir_file]

    sections = [

        ("ROTOR OD", ["ROTOR O.D.", "ROTOR OD"], "U/L"),

        ("ROTOR ID", ["ROTOR I.D.", "ROTOR ID"], "U/L"),

        ("ROTOR TOOTH LENGTH", ["ROTOR TOOTH LENGTH"], "-"),

        ("IDLER OD", ["IDLER O.D.", "IDLER OD"], "U/L"),

        ("IDLER BUSHING ID", ["IDLER (BUSHING) I.D.", "IDLER BUSHING I.D.", "BUSHING I.D."], "U/L"),

        ("IDLER TOOTH LENGTH", ["IDLER TOOTH LENGTH"], "-"),

        ("IDLER PIN OD", ["IDLER PIN O.D.", "IDLER PIN O.D. (1)"], "U/L"),

        ("SHAFT OD", ["SHAFT O.D.", "SHAFT O.D. (CASING)", "SHAFT O.D. (HEAD)"], "U/L"),

        ("SHAFT BUSHING ID", ["SHAFT BUSHING I.D.", "ADAPTOR BUSHING I.D.", "CANISTER BUSHING I.D."], "U/L"),

        ("CRESCENT LENGTH", ["CRESCENT LENGTH"], "-"),

        ("CASING ID", ["CASING I.D.", "CASING ROTOR CHAMBER"], "U/L")

    ]



    rows = []

    for title, match_keys, pos_type in sections:

        found = None

        for it in items:

            if it.get("Description") in match_keys:

                found = it

                break



        cmp_op = (found.get("Cmp") or "").strip() if found else ""

        std_raw = (found.get("Standard") or "").strip() if found else ""

        val_in = _parse_insp_num(std_raw)

        val_mm = round(val_in * 25.4, 2) if val_in is not None else None



        std_in_str = f"{cmp_op} {val_in:.4f}\"" if val_in is not None else (f"{cmp_op} {std_raw}" if std_raw else "-")

        std_mm_str = f"{cmp_op} {val_mm:.2f} mm" if val_mm is not None else "-"

        std_min = f"{val_mm:.2f}" if (cmp_op == "≥" and val_mm is not None) else ""

        std_max = f"{val_mm:.2f}" if (cmp_op == "≤" and val_mm is not None) else ""



        # Initial value for inputs: default to '-' as requested by technician

        if pos_type == "U/L":

            rows.append({

                "part": title, "pos": "UPPER", "cmp": cmp_op,

                "std_in": std_in_str, "std_mm": std_mm_str,

                "min": std_min, "max": std_max, "val_mm": val_mm,

                "in_a": "-", "in_b": "-",

                "final_a": "-", "final_b": "-"

            })

            rows.append({

                "part": title, "pos": "LOWER", "cmp": cmp_op,

                "std_in": std_in_str, "std_mm": std_mm_str,

                "min": std_min, "max": std_max, "val_mm": val_mm,

                "in_a": "-", "in_b": "-",

                "final_a": "-", "final_b": "-"

            })

        else:

            rows.append({

                "part": title, "pos": "-", "cmp": cmp_op,

                "std_in": std_in_str, "std_mm": std_mm_str,

                "min": std_min, "max": std_max, "val_mm": val_mm,

                "in_a": "-", "in_b": "-",

                "final_a": "-", "final_b": "-"

            })



    return pir_file, rows



@app.get("/api/bom/inspection/models")

def get_inspection_models():

    models_file = os.path.join(DATA_DIR, "bom", "viking", "models.json")

    insp_csv_path = os.path.join(DATA_DIR, "bom", "viking", "insp.csv")

    

    unique_models = set()

    if os.path.exists(models_file):

        try:

            with open(models_file, "r", encoding="utf-8") as f:

                data = json.load(f).get("models", {})

                for k in data.keys():

                    unique_models.add(k)

        except:

            pass



    insp_files = []

    if os.path.exists(insp_csv_path):

        try:

            with open(insp_csv_path, "r", encoding="utf-8-sig") as f:

                r = csv.DictReader(f)

                for row in r:

                    unique_models.add(row["File"])

                    insp_files.append(row["File"])

        except:

            pass



    # Curate popular models list

    popular = [

        "H4124A", "HL4124A", "K4124A", "KK4124A", "L4124A", "LQ4124A", "LL4124A", "LS4124A", "Q4124A", "QS4124A", "M4124A",

        "H124A", "HL124A", "K124A", "KK124A", "L124A", "LQ124A", "LL124A", "LS124A", "Q124A", "QS124A", "M124A",

        "H4123A", "HL4123A", "K4123A", "KK4123A", "L4123A", "LQ4123A", "LL4123A", "LS4123A", "Q4123A", "QS4123A",

        "H123A", "HL123A", "K123A", "KK123A", "L123A", "LQ123A", "LL123A", "LS123A", "Q123A", "QS123A",

        "H4127A", "HL4127A", "K4127A", "KK4127A", "L4127A", "LQ4127A", "LL4127A", "LS4127A", "Q4127A", "QS4127A",

        "H127A", "HL127A", "K127A", "KK127A", "L127A", "LQ127A", "LL127A", "LS127A", "Q127A", "QS127A",

        "H32", "HL32", "K32", "KK32", "L32", "LQ32", "LL32", "Q32", "M32", "N32",

        "H432", "HL432", "AK4195", "AL4195", "GG4195", "HJ4195", "HL4195", "AS4195",

        "AK4197", "AL4197", "GG4197", "HJ4197", "HL4197", "AS4197",

        "KS157B", "157B"

    ]

    all_sorted = sorted(list(unique_models))

    return {

        "popular": popular,

        "all_models": all_sorted,

        "pir_files": sorted(list(set(insp_files)))

    }



@app.get("/api/bom/inspection/specs")

def get_inspection_specs(model: str = Query(...)):

    pir_file, rows = _build_inspection_19_rows(model)

    if not pir_file or not rows:

        return {

            "ok": False,

            "model": model,

            "detail": f"ไม่พบข้อมูลเกณฑ์มาตรฐานสำหรับรุ่น '{model}' ในฐานข้อมูล Inspection",

            "rows": []

        }

    return {

        "ok": True,

        "model": model,

        "pir_file": pir_file,

        "rows": rows

    }



@app.get("/api/bom/viking/models")

def get_viking_models():

    models_file = os.path.join(DATA_DIR, "bom", "viking", "models.json")

    if os.path.exists(models_file):

        try:

            with open(models_file, "r", encoding="utf-8") as f:

                return json.load(f)

        except Exception as e:

            raise HTTPException(status_code=500, detail=str(e))

    return []



@app.get("/api/bom/viking/specs")

def get_viking_specs():

    stock_file = os.path.join(DATA_DIR, "bom", "viking", "stock.json")

    stock_data = {}

    if os.path.exists(stock_file):

        try:

            with open(stock_file, "r", encoding="utf-8") as f:

                stock_data = json.load(f)

        except:

            pass

    return {

        "stock": stock_data

    }



@app.get("/api/bom/goulds/groups")

def get_goulds_groups():

    return [

        {"id": "STi", "name": "Goulds 3196 STi Frame", "sizes": ["1.5x3-6", "1.5x3-8", "2x3-8", "3x4-8", "3x4-8G"]},

        {"id": "MTi", "name": "Goulds 3196 MTi Frame", "sizes": ["1x2-10", "1.5x3-10", "2x3-10", "3x4-10", "4x6-10", "2x3-13", "3x4-13"]},

        {"id": "LTi", "name": "Goulds 3196 LTi Frame", "sizes": ["4x6-13", "6x8-13", "8x10-13", "4x6-15", "6x8-15", "8x10-15"]},

        {"id": "XLT-i", "name": "Goulds 3196 XLT-i Frame", "sizes": ["6x8-15G", "8x10-15G", "8x10-16G", "10x12-16"]},

        {"id": "i-17", "name": "Goulds 3196 i-17 Frame", "sizes": ["10x12-17", "12x14-17"]}

    ]



SHARED_VIKING_APP = r"g:\Shared drives\Service Report\BOM_Viking Part List\_app"

SHARED_GOULDS_DIR = r"g:\Shared drives\Service Report\BOM_Goulds Part List"



def _load_viking_bom_parts(model_query: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:

    models_file = os.path.join(DATA_DIR, "bom", "viking", "models.json")

    if not os.path.exists(models_file):

        models_file = os.path.join(SHARED_VIKING_APP, "models.json")

    if not os.path.exists(models_file):

        return None, "models.json not found"

        

    with open(models_file, "r", encoding="utf-8") as f:

        models_dict = json.load(f).get("models", {})

        

    mq_upper = model_query.strip().upper()

    matched_key = None

    if mq_upper in models_dict:

        matched_key = mq_upper

    else:

        for k in models_dict:

            if k.upper() == mq_upper:

                matched_key = k

                break

        if not matched_key:

            for k in models_dict:

                if k.upper().startswith(mq_upper) or mq_upper.startswith(k.upper()):

                    matched_key = k

                    break

        if not matched_key:

            for k in models_dict:

                if mq_upper in k.upper():

                    matched_key = k

                    break

                    

    if not matched_key:

        return None, f"ไม่พบข้อมูล BOM ของรุ่น '{model_query}' ในฐานข้อมูล Viking"

        

    info = models_dict[matched_key]

    parts_key = info.get("parts")

    diagram = info.get("diagram")

    

    bom_dirs = [

        os.path.join(DATA_DIR, "bom", "viking", "bom"),

        os.path.join(SHARED_VIKING_APP, "bom")

    ]

    

    parts_file = None

    for bd in bom_dirs:

        cand = os.path.join(bd, f"{parts_key}.json")

        if os.path.exists(cand):

            parts_file = cand

            break

            

    if not parts_file:

        return None, f"ไม่พบไฟล์ BOM ({parts_key}.json) ของรุ่น {matched_key}"

        

    with open(parts_file, "r", encoding="utf-8") as f:

        bom_data = json.load(f)

        

    stock_file = os.path.join(DATA_DIR, "bom", "viking", "stock.json")

    stock_dict = {}

    if os.path.exists(stock_file):

        try:

            with open(stock_file, "r", encoding="utf-8") as f:

                stock_dict = json.load(f).get("parts", {})

        except:

            pass

            

    res_parts = []

    for p in bom_data.get("parts", []):

        pno = str(p.get("partNo") or "").strip()

        stock_info = stock_dict.get(pno, {})

        res_parts.append({

            "item": str(p.get("item") or "").strip(),

            "part_no": pno,

            "desc": p.get("desc") or "",

            "material": p.get("material") or "",

            "qty": p.get("qty") or 1,

            "price": stock_info.get("unit"),

            "stock_qty": stock_info.get("qty"),

            "stock_status": stock_info.get("status")

        })

        

    return {

        "ok": True,

        "brand": "VIKING",

        "model": matched_key,

        "title": bom_data.get("title") or matched_key,

        "diagram": f"/api/bom/diagram/{diagram}" if diagram else None,

        "count": len(res_parts),

        "parts": res_parts

    }, None



def _load_goulds_bom_parts(model_query: str) -> Tuple[Optional[Dict[str, Any]], Optional[str]]:

    goulds_dirs = [

        os.path.join(DATA_DIR, "bom", "goulds"),

        SHARED_GOULDS_DIR

    ]

    mq_clean = model_query.upper().replace("GOULDS", "").replace("3196", "").replace(" ", "").strip()

    

    file_map = {

        "STI": ("Goulds_3196_PartList_STi.xlsx", "STi", "ผังรวม_3196_STi.png"),

        "MTI": ("Goulds_3196_PartList_MTi.xlsx", "MTi", "ผังรวม_3196_MTi.png"),

        "LTI": ("Goulds_3196_PartList_LTi.xlsx", "LTi", "ผังรวม_3196_LTi.png"),

        "XLT-I": ("Goulds_3196_PartList_XLT-i.xlsx", "XLT-i", "ผังรวม_3196_XLT-i.png"),

        "XLTI": ("Goulds_3196_PartList_XLT-i.xlsx", "XLT-i", "ผังรวม_3196_XLT-i.png"),

        "I-17": ("Goulds_3196_PartList_i-17.xlsx", "i-17", None),

        "I17": ("Goulds_3196_PartList_i-17.xlsx", "i-17", None),

    }

    

    target_info = None

    for k, info in file_map.items():

        if k == mq_clean or k in mq_clean or mq_clean in k:

            target_info = info

            break

            

    if not target_info:

        target_info = ("Goulds_3196_PartList_STi.xlsx", "STi", "ผังรวม_3196_STi.png")

        

    target_filename, group_name, diag_fname = target_info

    xlsx_path = None

    for gd in goulds_dirs:

        cand = os.path.join(gd, target_filename)

        if os.path.exists(cand):

            xlsx_path = cand

            break

            

    if not xlsx_path:

        return None, f"ไม่พบไฟล์ BOM ({target_filename})"

        

    try:

        wb = openpyxl.load_workbook(xlsx_path, read_only=True)

        ws = wb["Part List"] if "Part List" in wb.sheetnames else wb.active

        rows = list(ws.iter_rows(values_only=True))

    except Exception as e:

        return None, f"Error reading Excel: {e}"

        

    if not rows:

        return None, "BOM Sheet ว่างเปล่า"

        

    parts = []

    for r in rows[1:]:

        if not r or not any(r):

            continue

        item = str(r[0] or "").strip()

        pno = str(r[1] or "").strip()

        desc = str(r[2] or "").strip()

        mat = str(r[3] or "").strip()

        qty = r[4] if len(r) > 4 and r[4] is not None else 1

        price = r[5] if len(r) > 5 and r[5] is not None else None

        parts.append({

            "item": item,

            "part_no": pno if pno != "None" else "",

            "desc": desc,

            "material": mat,

            "qty": qty,

            "price": price,

            "stock_qty": None,

            "stock_status": None

        })

        

    return {

        "ok": True,

        "brand": "GOULDS",

        "model": f"3196 {group_name}",

        "title": f"Goulds 3196 i-FRAME ({group_name})",

        "diagram": f"/api/bom/diagram/{diag_fname}" if diag_fname else None,

        "count": len(parts),

        "parts": parts

    }, None



@app.get("/api/bom/parts")

def get_bom_parts(brand: str = Query("VIKING"), model: str = Query(...)):

    brand_upper = brand.strip().upper()

    if brand_upper == "VIKING":

        res, err = _load_viking_bom_parts(model)

        if not res:

            return {"ok": False, "detail": err or "Not found", "parts": []}

        return res

    elif brand_upper == "GOULDS":

        res, err = _load_goulds_bom_parts(model)

        if not res:

            return {"ok": False, "detail": err or "Not found", "parts": []}

        return res

    else:

        return {"ok": False, "detail": f"ไม่มีฐานข้อมูล BOM สำหรับยี่ห้อ '{brand}' (กรอกเอง)", "parts": []}



@app.get("/api/bom/diagram/{filename}")

def get_bom_diagram(filename: str):

    diag_dirs = [

        os.path.join(DATA_DIR, "bom", "viking", "diagrams"),

        os.path.join(SHARED_VIKING_APP, "diagrams"),

        os.path.join(DATA_DIR, "bom", "goulds", "diagrams"),

        os.path.join(SHARED_GOULDS_DIR, "diagrams")

    ]

    for d in diag_dirs:

        p = os.path.join(d, filename)

        if os.path.exists(p):

            return FileResponse(p, media_type="image/png")

    raise HTTPException(status_code=404, detail="Diagram image not found")



# =============================================================================

# API ROUTES: REPORTS & DRAFTS

# =============================================================================

class SaveReportPayload(BaseModel):

    ticket_no: str

    form_type: Optional[str] = "ALL"

    data: Dict[str, Any]

    is_auto_sync: Optional[bool] = False

    base_updated_at: Optional[str] = None



@app.post("/api/reports/save-draft")
def save_draft(payload: SaveReportPayload, response: Response):
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    ticket = payload.ticket_no.strip()

    if not ticket:

        raise HTTPException(status_code=400, detail="Ticket number required")

    file_path = os.path.join(REPORTS_DIR, f"{ticket}_draft.json")

    # Optimistic concurrency guard: background auto-sync from an older tab must NEVER overwrite newer cloud/mobile edits!
    if payload.is_auto_sync:
        client_base = _normalize_iso_utc(payload.base_updated_at or "")
        for check_p in (file_path, os.path.join(REPORTS_DIR, f"{ticket}_submitted.json")):
            if os.path.exists(check_p):
                try:
                    with open(check_p, "r", encoding="utf-8") as cf:
                        existing_d = json.load(cf)
                    srv_ts = _normalize_iso_utc(existing_d.get("_updated_at") or existing_d.get("_submitted_at") or "")
                    if srv_ts and (not client_base or srv_ts > client_base):
                        print(f"[SaveDraft] Blocked stale auto-sync for {ticket}: client={client_base} < server={srv_ts}")
                        return {
                            "ok": False,
                            "stale": True,
                            "ticket_no": ticket,
                            "server_updated_at": srv_ts,
                            "detail": "Server has newer version from another device"
                        }
                except Exception:
                    pass

    payload_data = payload.data

    payload_data["_updated_at"] = _utc_now_iso()

    payload_data["_status"] = "draft"

    payload_data["ticket_no"] = ticket
    _enrich_report_group_and_detail(ticket, payload_data)

    # Sync any photos uploaded under DRAFT to this ticket folder
    if ticket and ticket != "DRAFT":
        draft_dir = os.path.join(PHOTOS_DIR, "DRAFT")
        target_dir = os.path.join(PHOTOS_DIR, ticket)
        if os.path.exists(draft_dir):
            os.makedirs(target_dir, exist_ok=True)
            for f in os.listdir(draft_dir):
                if f.startswith("photo_") and os.path.isfile(os.path.join(draft_dir, f)):
                    tf = os.path.join(target_dir, f)
                    if not os.path.exists(tf):
                        try:
                            shutil.copy2(os.path.join(draft_dir, f), tf)
                        except Exception:
                            pass

    # Strip photo base64/data_url BEFORE writing once to disk (keeps draft tiny & avoids double write)
    if isinstance(payload_data.get("photos"), list):
        payload_data["photos"] = [{k: v for k, v in p.items() if k not in ("base64", "data_url")} if isinstance(p, dict) else p for p in payload_data["photos"]]
    if isinstance(payload_data.get("form_instances"), list):
        for fi in payload_data["form_instances"]:
            if isinstance(fi, dict) and isinstance(fi.get("data"), dict) and isinstance(fi["data"].get("photos"), list):
                fi["data"]["photos"] = [{k: v for k, v in p.items() if k not in ("base64", "data_url")} if isinstance(p, dict) else p for p in fi["data"]["photos"]]

    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(payload_data, f, ensure_ascii=False, indent=2)

    storage_draft_path = os.path.join(STORAGE_DIR, "reports", f"{ticket}_draft.json")
    try:
        os.makedirs(os.path.dirname(storage_draft_path), exist_ok=True)
        with open(storage_draft_path, "w", encoding="utf-8") as sf:
            json.dump(payload_data, sf, ensure_ascii=False, indent=2)
    except Exception:
        pass

    try:
        gas_sync.sync_to_google_sheet(ticket, payload_data, pdf_path=None, async_mode=True)
    except Exception as ge:
        print(f"[SaveDraft] GAS sync notice: {ge}")

    return {
        "ok": True,
        "ticket_no": ticket,
        "status": "draft",
        "saved_at": payload_data["_updated_at"],
        "full_package_url": f"/api/download/{ticket}/ALL_{ticket}.pdf"
    }



@app.post("/api/reports/clear-draft/{ticket_no}")
@app.delete("/api/reports/clear-draft/{ticket_no}")
def clear_draft(ticket_no: str):
    ticket = ticket_no.strip()
    file_path = os.path.join(REPORTS_DIR, f"{ticket}_draft.json")
    if os.path.exists(file_path):
        try:
            os.remove(file_path)
            print(f"[Draft] Cleared draft file for {ticket}")
        except Exception as e:
            print(f"[Draft] Error deleting {file_path}: {e}")
    sub_path = os.path.join(REPORTS_DIR, f"{ticket}_submitted.json")
    if os.path.exists(sub_path):
        try:
            os.remove(sub_path)
            print(f"[Draft] Cleared submitted file for {ticket}")
        except Exception as e:
            print(f"[Draft] Error deleting {sub_path}: {e}")
    try:
        gas_sync.clear_draft_in_drive(ticket, async_mode=True)
    except Exception as ge:
        print(f"[Draft] GAS clear notice: {ge}")
    return {"ok": True, "message": f"Draft for {ticket} cleared"}

@app.get("/api/reports/load-draft/{ticket_no}")
def load_draft(ticket_no: str, response: Response):
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    ticket = ticket_no.strip()
    draft_path = os.path.join(REPORTS_DIR, f"{ticket}_draft.json")
    sub_path = os.path.join(REPORTS_DIR, f"{ticket}_submitted.json")

    candidates = []
    for p in (draft_path, sub_path):
        if os.path.exists(p):
            try:
                with open(p, "r", encoding="utf-8") as f:
                    d = json.load(f)
                if isinstance(d, dict):
                    ts_str = _normalize_iso_utc(d.get("_updated_at") or d.get("_submitted_at") or "")
                    if ts_str:
                        d["_updated_at"] = ts_str
                    candidates.append((ts_str, os.path.getmtime(p), d))
            except Exception:
                pass

    if candidates:
        # Always return the newest between _draft.json and _submitted.json!
        candidates.sort(key=lambda item: (item[0] or "", item[1]), reverse=True)
        return candidates[0][2]

    # Neither exists locally (e.g. Render restarted) -> recover from Google Drive
    try:
        cfg = gas_sync.get_gas_config()
        if cfg.get("enabled") and cfg.get("webapp_url"):
            gas_url = cfg["webapp_url"]
            resp = requests.get(f"{gas_url}?action=get_draft&ticket_no={ticket}", timeout=15, allow_redirects=True)
            if resp.status_code == 200:
                gas_data = resp.json()
                if gas_data and gas_data.get("ok") is not False and (gas_data.get("request_no") or gas_data.get("ticket_no") or gas_data.get("customer")):
                    ts_str = _normalize_iso_utc(gas_data.get("_updated_at") or gas_data.get("_submitted_at") or "")
                    if ts_str:
                        gas_data["_updated_at"] = ts_str
                    os.makedirs(REPORTS_DIR, exist_ok=True)
                    with open(draft_path, "w", encoding="utf-8") as f:
                        json.dump(gas_data, f, ensure_ascii=False, indent=2)
                    return gas_data
    except Exception as ge:
        print(f"[GAS] Draft recovery notice: {ge}")
    raise HTTPException(status_code=404, detail="No draft found for this ticket")

@app.delete("/api/reports/{ticket_no}")
@app.post("/api/reports/reset/{ticket_no}")
def reset_report(ticket_no: str):
    ticket = ticket_no.strip()
    deleted = []
    for fname in [f"{ticket}_draft.json", f"{ticket}_submitted.json"]:
        fpath = os.path.join(REPORTS_DIR, fname)
        if os.path.exists(fpath):
            try:
                os.remove(fpath)
                deleted.append(fname)
            except Exception as e:
                print(f"[Reset] Error deleting {fname}: {e}")
    return {"status": "ok", "ticket": ticket, "deleted": deleted}



@app.get("/api/reports/cloud-links")
def get_reports_cloud_links():
    """Return Google Sheet & Google Drive PDF Folder URLs from live GAS."""
    info = gas_sync.list_reports_from_gas()
    if not info.get("spreadsheet_url"):
        cfg = gas_sync.get_gas_config()
        if cfg.get("enabled") and cfg.get("webapp_url"):
            try:
                r = requests.get(cfg["webapp_url"], timeout=10, allow_redirects=True)
                if r.status_code == 200:
                    d = r.json()
                    info["spreadsheet_url"] = d.get("spreadsheet_url", "")
                    info["folder_url"] = d.get("folder_url", "")
            except Exception:
                pass
    return {
        "ok": True,
        "spreadsheet_url": info.get("spreadsheet_url", ""),
        "folder_url": info.get("folder_url", "")
    }


@app.get("/api/reports")
def list_reports(response: Response):
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"

    by_ticket: Dict[str, Dict[str, Any]] = {}

    # 1. Load permanent cloud reports from Google Sheets / Google Drive (survives Render restarts!)
    try:
        cloud_info = gas_sync.list_reports_from_gas()
        for cr in cloud_info.get("reports", []):
            t_no = str(cr.get("ticket_no", "")).strip()
            if not t_no:
                continue
            by_ticket[t_no] = {
                "ticket_no": t_no,
                "customer": cr.get("customer") or "-",
                "status": cr.get("status") or "submitted",
                "updated_at": cr.get("updated_at") or "",
                "serviced_by": cr.get("serviced_by") or "-",
                "forms_included": cr.get("forms_included") or "",
                "drive_pdf_url": cr.get("drive_pdf_url") or "",
                "generated_files": {},
                "source": "google_drive"
            }
    except Exception as ce:
        print(f"[ListReports] Cloud fetch notice: {ce}")

    # 2. Merge local Render reports (prefer submitted over draft, keep drive_pdf_url from cloud if present)
    if os.path.exists(REPORTS_DIR):
        # Process draft files first, then submitted files so submitted overrides draft
        json_files = sorted(
            [fn for fn in os.listdir(REPORTS_DIR) if fn.endswith(".json")],
            key=lambda fn: (0 if "_draft" in fn else 1, fn)
        )
        for fname in json_files:
            fpath = os.path.join(REPORTS_DIR, fname)
            try:
                with open(fpath, "r", encoding="utf-8") as f:
                    data = json.load(f)
                t_no = str(data.get("ticket_no") or fname.replace("_submitted.json", "").replace("_draft.json", "").replace(".json", "")).strip()
                if not t_no:
                    continue
                existing = by_ticket.get(t_no, {})
                local_files = data.get("_generated_files", {})
                # Only keep local PDF links if the files actually exist on current Render disk
                valid_local_files = {}
                if isinstance(local_files, dict):
                    ticket_out_dir = os.path.join(OUTPUT_PDF_DIR, t_no)
                    for k, u in local_files.items():
                        fn_only = os.path.basename(str(u))
                        if os.path.exists(os.path.join(ticket_out_dir, fn_only)):
                            valid_local_files[k] = u
                by_ticket[t_no] = {
                    "ticket_no": t_no,
                    "customer": data.get("customer") or existing.get("customer") or "-",
                    "status": data.get("_status") or existing.get("status") or "saved",
                    "updated_at": data.get("_updated_at") or existing.get("updated_at") or "",
                    "serviced_by": data.get("serviced_by") or existing.get("serviced_by") or "-",
                    "forms_included": existing.get("forms_included") or "",
                    "drive_pdf_url": existing.get("drive_pdf_url") or "",
                    "generated_files": valid_local_files,
                    "source": "hybrid" if existing else "local"
                }
            except Exception:
                pass

    reports = list(by_ticket.values())
    reports.sort(key=lambda x: str(x.get("updated_at", "")), reverse=True)
    return reports


def _extract_job_key(text: Any) -> str:
    """
    Normalize a Job No. from free text (e.g. 'ถอดตรวจเช็ค Job 1-69', 'ถอดตรวจเช็ค 1-69', 'ประกอบซ่อม Job 01/69', '215-69')
    into a canonical comparable key like '1-69' or '215-69'. Returns '' if none found.
    """
    import re
    s = str(text or "").strip()
    if not s:
        return ""
    m = re.search(r"job\.?\s*[:#\-]?\s*0*(\d{1,5})\s*[/\-]\s*(\d{2,4})", s, flags=re.IGNORECASE)
    if not m:
        m = re.match(r"^\s*0*(\d{1,5})\s*[/\-]\s*(\d{2,4})\s*$", s)
    if not m:
        # Fallback: bare Thai-year Job No. like 'ถอดตรวจเช็ค 1-69' or '(215-69)' without matching dates like 23/12/2026
        m = re.search(r"(?<![\d/\-])0*(\d{1,4})\s*[/\-]\s*(6[5-9]|7\d|25\d{2})(?![\d/\-])", s)
    if m:
        num = str(int(m.group(1)))
        yr = m.group(2)
        return f"{num}-{yr}"
    return ""


def _load_ticket_saved_json(ticket_no: str, allow_cloud: bool = True) -> Optional[Dict[str, Any]]:
    """Loads the newest saved JSON (_draft.json or _submitted.json) for a ticket from local disk or Google Drive."""
    ticket = str(ticket_no or "").strip()
    if not ticket:
        return None
    draft_path = os.path.join(REPORTS_DIR, f"{ticket}_draft.json")
    sub_path = os.path.join(REPORTS_DIR, f"{ticket}_submitted.json")
    cands = []
    for p in (draft_path, sub_path):
        if os.path.exists(p):
            try:
                with open(p, "r", encoding="utf-8") as f:
                    d = json.load(f)
                if isinstance(d, dict):
                    ts = _normalize_iso_utc(d.get("_updated_at") or d.get("_submitted_at") or "")
                    cands.append((ts, os.path.getmtime(p), d))
            except Exception:
                pass
    if cands:
        cands.sort(key=lambda item: (item[0] or "", item[1]), reverse=True)
        return cands[0][2]

    if allow_cloud:
        try:
            cfg = gas_sync.get_gas_config()
            if cfg.get("enabled") and cfg.get("webapp_url"):
                resp = requests.get(f"{cfg['webapp_url']}?action=get_draft&ticket_no={ticket}", timeout=12, allow_redirects=True)
                if resp.status_code == 200:
                    gas_data = resp.json()
                    if isinstance(gas_data, dict) and gas_data.get("ok") is not False and (
                        gas_data.get("request_no") or gas_data.get("ticket_no") or gas_data.get("customer") or gas_data.get("form_instances")
                    ):
                        os.makedirs(REPORTS_DIR, exist_ok=True)
                        with open(draft_path, "w", encoding="utf-8") as f:
                            json.dump(gas_data, f, ensure_ascii=False, indent=2)
                        return gas_data
        except Exception as ge:
            print(f"[DisassemblyLookup] Cloud draft fetch notice for {ticket}: {ge}")
    return None


def _extract_job_keys_from_report_data(data: Dict[str, Any], crm_detail: str = "") -> List[str]:
    keys: List[str] = []
    def _add(v):
        k = _extract_job_key(v)
        if k and k not in keys:
            keys.append(k)

    _add(crm_detail)
    _add(data.get("job_detail"))
    _add(data.get("parts_job_no"))
    _add(data.get("job_no"))
    _add(data.get("photo_job"))
    _add(data.get("del_job_no"))

    insts = data.get("form_instances") or data.get("package_instances") or []
    if isinstance(insts, list):
        for inst in insts:
            if not isinstance(inst, dict):
                continue
            idict = inst.get("data") if isinstance(inst.get("data"), dict) else {}
            for kname in ("parts_job_no", "job_no", "job", "photo_job", "del_job_no"):
                _add(idict.get(kname))
    return keys


def _get_crm_detail(crm_info: Optional[Dict[str, Any]]) -> str:
    if not isinstance(crm_info, dict):
        return ""
    for k in ("ProblemDetail", "Description", "Detail", "Detail of work"):
        v = str(crm_info.get(k) or "").strip()
        if v and v not in ("-", "nan", "none", "None"):
            return v
    return ""


def _build_disassembly_carryover(source_ticket: str, data: Dict[str, Any], crm_info: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    """Extracts FM-EPS-25 + FM-EPS-31 + Pump Profile from a Disassembly ticket ready for Final assembly carry-over."""
    crm_info = crm_info or {}
    insts = data.get("form_instances") or data.get("package_instances") or []
    if not isinstance(insts, list):
        insts = []

    fm25_inst = next((i for i in insts if isinstance(i, dict) and i.get("code") == "FM-EPS-25"), None)
    fm31_inst = next((i for i in insts if isinstance(i, dict) and i.get("code") == "FM-EPS-31"), None)

    raw_25 = dict(fm25_inst.get("data") or {}) if fm25_inst else {}
    raw_31 = dict(fm31_inst.get("data") or {}) if fm31_inst else {}

    # Fallback to legacy top-level fields if saved before form_instances
    if not raw_25 and isinstance(data.get("parts"), list) and len(data["parts"]) > 0:
        raw_25 = {
            "parts": data.get("parts") or [],
            "parts_job_no": data.get("parts_job_no") or data.get("job_no") or "",
            "parts_customer": data.get("parts_customer") or data.get("customer") or "",
            "parts_brand": data.get("parts_brand") or data.get("pump_brand") or "",
            "parts_sheet_model": data.get("parts_sheet_model") or data.get("pump_model") or "",
            "parts_sheet_serial": data.get("parts_sheet_serial") or data.get("serial_no") or "",
            "parts_incoming_report": data.get("parts_incoming_report") or data.get("test_pump_note") or "",
            "parts_incoming_req_no": data.get("parts_incoming_req_no") or source_ticket,
            "parts_incoming_tech": data.get("parts_incoming_tech") or data.get("serviced_by") or "",
            "parts_incoming_date": data.get("parts_incoming_date") or data.get("serviced_date") or "",
            "parts_incoming_approve": data.get("parts_incoming_approve") or "",
            "parts_incoming_approve_date": data.get("parts_incoming_approve_date") or "",
        }
    if not raw_31 and isinstance(data.get("measurements"), list) and len(data["measurements"]) > 0:
        raw_31 = {
            "measurements": data.get("measurements") or [],
            "sheet_brand": data.get("sheet_brand") or data.get("pump_brand") or "",
            "sheet_model": data.get("sheet_model") or data.get("pump_model") or "",
            "sheet_serial": data.get("sheet_serial") or data.get("serial_no") or "",
            "measuring_with": data.get("measuring_with") or "Vernier Caliper",
            "insp_incoming_req_no": data.get("insp_incoming_req_no") or source_ticket,
            "insp_tech_incoming": data.get("insp_tech_incoming") or data.get("serviced_by") or "",
            "insp_incoming_date": data.get("insp_incoming_date") or data.get("serviced_date") or "",
            "insp_approve_incoming": data.get("insp_approve_incoming") or "",
            "insp_approve_incoming_date": data.get("insp_approve_incoming_date") or "",
        }

    # Resolve canonical pump profile from pump_sets[0] -> FM-EPS-25 -> FM-EPS-31 -> root
    ps0 = {}
    if isinstance(data.get("pump_sets"), list) and len(data["pump_sets"]) > 0 and isinstance(data["pump_sets"][0], dict):
        ps0 = data["pump_sets"][0]

    def _pick(*vals):
        for v in vals:
            s = str(v or "").strip()
            if s and s not in ("-", "nan", "none", "None"):
                return s
        return ""

    pump_profile = {
        "pump_brand": _pick(ps0.get("pump_brand"), raw_31.get("sheet_brand"), raw_31.get("pump_brand"), raw_25.get("parts_brand_custom"), raw_25.get("pump_brand"), data.get("pump_brand")),
        "pump_model": _pick(ps0.get("pump_model"), raw_31.get("sheet_model"), raw_31.get("pump_model"), raw_25.get("parts_sheet_model"), raw_25.get("sheet_model"), data.get("pump_model")),
        "serial_no": _pick(ps0.get("serial_no"), raw_31.get("sheet_serial"), raw_31.get("serial_no"), raw_25.get("parts_sheet_serial"), raw_25.get("sheet_serial"), data.get("serial_no")),
        "pump_code": _pick(ps0.get("pump_code"), raw_31.get("sheet_code"), raw_25.get("sheet_code"), data.get("pump_code")),
        "motor_brand": _pick(ps0.get("motor_brand"), data.get("motor_brand")),
        "motor_kw": _pick(ps0.get("motor_kw"), data.get("motor_kw")),
        "motor_rpm": _pick(ps0.get("motor_rpm"), data.get("motor_rpm")),
        "motor_max_amp": _pick(ps0.get("motor_max_amp"), data.get("motor_max_amp")),
        "gear_brand": _pick(ps0.get("gear_brand"), data.get("gear_brand")),
        "gear_ratio": _pick(ps0.get("gear_ratio"), data.get("gear_ratio")),
        "gear_model": _pick(ps0.get("gear_model"), data.get("gear_model")),
        "gear_serial": _pick(ps0.get("gear_serial"), data.get("gear_serial")),
    }

    crm_detail = _get_crm_detail(crm_info) or str(data.get("job_detail") or "").strip()
    job_keys = _extract_job_keys_from_report_data(data, crm_detail)
    canonical_job = job_keys[0] if job_keys else _pick(raw_25.get("parts_job_no"), data.get("parts_job_no"), data.get("job_no"))

    # Sanitize FM-EPS-25 for Final Carry-Over: preserve ALL Incoming data, clear Final fields
    fm25_clean = None
    if raw_25:
        fm25_clean = dict(raw_25)
        parts_list = []
        for p in (raw_25.get("parts") or []):
            if isinstance(p, dict):
                cp = dict(p)
                cp["nr_status"] = ""  # Fresh N/R selection for assembly!
                parts_list.append(cp)
        fm25_clean["parts"] = parts_list
        if not _pick(fm25_clean.get("parts_job_no")) and canonical_job:
            fm25_clean["parts_job_no"] = canonical_job
        if not _pick(fm25_clean.get("parts_incoming_req_no")):
            fm25_clean["parts_incoming_req_no"] = source_ticket
        for fk in ("parts_final_report", "parts_final_req_no", "parts_final_tech", "parts_final_date", "parts_final_approve", "parts_final_approve_date"):
            fm25_clean[fk] = ""

    # Sanitize FM-EPS-31 for Final Carry-Over: preserve ALL Incoming measurements & Incoming sign-off, clear Final fields
    fm31_clean = None
    if raw_31:
        fm31_clean = dict(raw_31)
        clean_meas = []
        for mrow in (raw_31.get("measurements") or []):
            if isinstance(mrow, dict):
                cm = dict(mrow)
                cm["final_a"] = "-"
                cm["final_b"] = "-"
                clean_meas.append(cm)
        if clean_meas:
            fm31_clean["measurements"] = clean_meas
        if not _pick(fm31_clean.get("insp_incoming_req_no")):
            fm31_clean["insp_incoming_req_no"] = source_ticket
        for fk in ("insp_final_req_no", "insp_tech_final", "tech_final_name", "insp_final_date", "insp_approve_final", "approve_final_name", "insp_approve_final_date"):
            fm31_clean[fk] = ""

    return {
        "source_ticket_no": source_ticket,
        "source_customer": _pick(data.get("customer"), crm_info.get("Customer"), raw_25.get("parts_customer")) or "-",
        "source_detail": crm_detail or "-",
        "job_no": canonical_job or "",
        "source_updated_at": data.get("_updated_at") or data.get("_submitted_at") or "",
        "pump_profile": pump_profile,
        "has_fm25": fm25_clean is not None,
        "has_fm31": fm31_clean is not None,
        "parts_count": len(fm25_clean.get("parts") or []) if fm25_clean else 0,
        "insp_rows_count": len(fm31_clean.get("measurements") or []) if fm31_clean else 0,
        "fm25_data": fm25_clean,
        "fm31_data": fm31_clean,
    }


@app.get("/api/reports/lookup-disassembly")
def lookup_disassembly_report(
    job_no: str = "",
    detail: str = "",
    exclude_ticket: str = "",
    customer: str = "",
    response: Response = None,
):
    """
    Finds the original Disassembly (ถอดตรวจเช็ค) report matching a Job No. (e.g. '1/69' or '1-69')
    or direct Request No. (e.g. '260001'), and returns FM-EPS-25 + FM-EPS-31 + Pump Profile
    ready to carry over into an Assembly (ประกอบซ่อม / ประกอบคืน) ticket for filling Final fields.
    """
    if response is not None:
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"

    q_raw = str(job_no or "").strip()
    ex_ticket = str(exclude_ticket or "").strip()
    cust_hint = str(customer or "").strip().lower()

    # Build quick CRM lookup map by RequestNo / TicketNo
    crm_by_req: Dict[str, Dict[str, Any]] = {}
    for t in crm_cache:
        rno = str(t.get("RequestNo") or t.get("TicketNo") or "").strip()
        if rno:
            crm_by_req[rno] = t

    # Case 1: Direct Request No. lookup (e.g. user typed '260001' with no '/' or '-')
    target_job_key = _extract_job_key(q_raw) or _extract_job_key(detail)
    if q_raw and not target_job_key and q_raw != ex_ticket:
        direct_data = _load_ticket_saved_json(q_raw, allow_cloud=True)
        if direct_data:
            carried = _build_disassembly_carryover(q_raw, direct_data, crm_by_req.get(q_raw))
            if carried["has_fm25"] or carried["has_fm31"]:
                return {"ok": True, "found": True, "match_type": "request_no", "match": carried, "candidates": [carried]}
            return {
                "ok": True,
                "found": False,
                "reason": f"พบเลขงาน {q_raw} แต่ยังไม่มีใบรายการเปลี่ยนชิ้นส่วน (FM-EPS-25) หรือ Inspection (FM-EPS-31) ในใบงานนี้ครับ",
            }
        return {"ok": True, "found": False, "reason": f"ไม่พบข้อมูลที่บันทึกไว้ของเลขงาน {q_raw} ครับ"}

    if not target_job_key:
        return {"ok": True, "found": False, "reason": "กรุณาระบุเลข Job (เช่น 1-69) หรือเลข Request งานถอดตรวจเช็คเดิมครับ"}

    # Case 2: Job No. lookup across Local Reports + CRM Cache + GAS Cloud Reports
    candidate_tickets: List[Tuple[int, str, Optional[Dict[str, Any]]]] = []
    seen_tickets = set()

    def _score_candidate(t_no: str, t_detail: str, t_cust: str, has_25: bool, has_31: bool) -> int:
        score = 0
        dl = (t_detail or "").lower()
        if "ถอด" in dl or "ตรวจเช็ค" in dl or "incoming" in dl:
            score += 50
        if "ประกอบ" in dl:
            score -= 40
        if cust_hint and t_cust and (cust_hint[:10] in t_cust.lower() or t_cust.lower()[:10] in cust_hint):
            score += 25
        if has_25:
            score += 15
        if has_31:
            score += 15
        return score

    # 2A. Scan local saved reports first (instant, catches even jobs where CRM Detail doesn't yet include Job No.)
    if os.path.exists(REPORTS_DIR):
        local_tickets = set()
        for fn in os.listdir(REPORTS_DIR):
            if fn.endswith("_submitted.json"):
                local_tickets.add(fn[:-15])
            elif fn.endswith("_draft.json"):
                local_tickets.add(fn[:-11])
        for t_no in sorted(local_tickets):
            if not t_no or t_no == ex_ticket:
                continue
            d = _load_ticket_saved_json(t_no, allow_cloud=False)
            if not d:
                continue
            c_info = crm_by_req.get(t_no, {})
            keys = _extract_job_keys_from_report_data(d, _get_crm_detail(c_info))
            if target_job_key in keys:
                carried = _build_disassembly_carryover(t_no, d, c_info)
                if carried["has_fm25"] or carried["has_fm31"]:
                    sc = _score_candidate(t_no, carried["source_detail"], carried["source_customer"], carried["has_fm25"], carried["has_fm31"])
                    candidate_tickets.append((sc, t_no, carried))
                    seen_tickets.add(t_no)

    # 2B. Scan CRM Cache for any tickets matching target_job_key that aren't on local Render disk yet -> hydrate from GAS!
    crm_matching_reqs: List[Tuple[int, str]] = []
    for rno, t_crm in crm_by_req.items():
        if not rno or rno == ex_ticket or rno in seen_tickets:
            continue
        det = _get_crm_detail(t_crm)
        if _extract_job_key(det) == target_job_key:
            sc = _score_candidate(rno, det, str(t_crm.get("Customer") or t_crm.get("Organization Name") or ""), True, True)
            crm_matching_reqs.append((sc, rno))

    # Also check GAS reports list (both direct detail match AND fallback scan if Job No. was only typed inside FM-EPS-25)
    cloud_reports_list: List[Dict[str, Any]] = []
    try:
        cloud_info = gas_sync.list_reports_from_gas()
        cloud_reports_list = cloud_info.get("reports", []) or []
        for cr in cloud_reports_list:
            rno = str(cr.get("ticket_no") or "").strip()
            if not rno or rno == ex_ticket or rno in seen_tickets:
                continue
            det = str(cr.get("job_detail") or cr.get("detail") or "") or _get_crm_detail(crm_by_req.get(rno))
            if _extract_job_key(det) == target_job_key:
                if all(x[1] != rno for x in crm_matching_reqs):
                    sc = _score_candidate(rno, det, str(cr.get("customer") or ""), True, True)
                    crm_matching_reqs.append((sc, rno))
    except Exception:
        pass

    crm_matching_reqs.sort(key=lambda x: (-x[0], x[1]))
    for _, rno in crm_matching_reqs[:8]:
        d = _load_ticket_saved_json(rno, allow_cloud=True)
        if not d:
            continue
        carried = _build_disassembly_carryover(rno, d, crm_by_req.get(rno))
        if carried["has_fm25"] or carried["has_fm31"]:
            sc = _score_candidate(rno, carried["source_detail"], carried["source_customer"], carried["has_fm25"], carried["has_fm31"])
            candidate_tickets.append((sc, rno, carried))
            seen_tickets.add(rno)

    # 2C. Cloud fallback: if still not found (e.g. Render restarted & Job No. was entered only inside FM-EPS-25 JOB NO., not CRM Detail),
    # inspect recent cloud reports containing FM-EPS-25 or FM-EPS-31 (prioritizing matching customer first).
    if not candidate_tickets and cloud_reports_list:
        fallback_cloud: List[Tuple[int, str]] = []
        for cr in cloud_reports_list:
            rno = str(cr.get("ticket_no") or "").strip()
            if not rno or rno == ex_ticket or rno in seen_tickets:
                continue
            forms_str = str(cr.get("forms_included") or "")
            if "FM-EPS-25" not in forms_str and "FM-EPS-31" not in forms_str:
                continue
            c_name = str(cr.get("customer") or "")
            sc = 0
            if cust_hint and c_name and (cust_hint[:10] in c_name.lower() or c_name.lower()[:10] in cust_hint):
                sc += 30
            if "FM-EPS-25" in forms_str and "FM-EPS-31" in forms_str:
                sc += 10
            fallback_cloud.append((sc, rno))
        fallback_cloud.sort(key=lambda x: (-x[0], x[1]))
        for _, rno in fallback_cloud[:12]:
            d = _load_ticket_saved_json(rno, allow_cloud=True)
            if not d:
                continue
            c_info = crm_by_req.get(rno, {})
            keys = _extract_job_keys_from_report_data(d, _get_crm_detail(c_info))
            if target_job_key in keys:
                carried = _build_disassembly_carryover(rno, d, c_info)
                if carried["has_fm25"] or carried["has_fm31"]:
                    sc = _score_candidate(rno, carried["source_detail"], carried["source_customer"], carried["has_fm25"], carried["has_fm31"])
                    candidate_tickets.append((sc, rno, carried))
                    seen_tickets.add(rno)

    if not candidate_tickets:
        return {
            "ok": True,
            "found": False,
            "job_no": target_job_key,
            "reason": f"ไม่พบงานถอดตรวจเช็คที่มี FM-EPS-25 / FM-EPS-31 สำหรับ Job {target_job_key} ครับ",
        }

    # Sort best candidate first (Disassembly > Customer match > Both forms > earliest Request No.)
    candidate_tickets.sort(key=lambda x: (-x[0], x[1]))
    best = candidate_tickets[0][2]
    all_matches = [c[2] for c in candidate_tickets]
    return {
        "ok": True,
        "found": True,
        "match_type": "job_no",
        "job_no": target_job_key,
        "match": best,
        "candidates": all_matches,
    }



# =============================================================================

# API ROUTES: SUBMIT & ISO PDF GENERATION

# =============================================================================

class SubmitPayload(BaseModel):

    ticket_no: str

    data: Dict[str, Any]

    generate_forms: Optional[List[str]] = None

    form_instances: Optional[List[Dict[str, Any]]] = None

    preview_only: Optional[bool] = False

    include_service_request: Optional[bool] = True

    custom_export: Optional[bool] = False



@app.post("/api/reports/submit")

def submit_and_generate(payload: SubmitPayload):

    ticket = payload.ticket_no.strip()

    if not ticket:

        raise HTTPException(status_code=400, detail="Ticket number required")



    data = payload.data

    data["ticket_no"] = ticket

    data["_status"] = "submitted"

    data["_submitted_at"] = _utc_now_iso()



    # Create ticket output directory

    ticket_out_dir = os.path.join(OUTPUT_PDF_DIR, ticket)

    os.makedirs(ticket_out_dir, exist_ok=True)



    generated_files = {}

    pdf_paths_for_merge = []

    # Resolve list of forms to generate
    forms_to_gen = payload.generate_forms or []
    if payload.form_instances and len(payload.form_instances) > 0:
        forms_to_gen = list(set([inst.get("code") for inst in payload.form_instances if inst.get("code")]))




    # Dynamic multi-form package handling

    if payload.form_instances and len(payload.form_instances) > 0:

        # Count frequency of each form code to decide if numbering suffix is needed
        code_counts = {}
        for inst in payload.form_instances:
            c = inst.get("code")
            code_counts[c] = code_counts.get(c, 0) + 1

        # Build Pump Set ordering & equipment lookup map for structured PDF package ordering:
        # FM-EPS-21 -> Pump Set 1 (SR, CR, INSP, PARTS, PHOTO) -> Pump Set 2 (...) -> FM-EPS-45
        pump_sets_list = data.get("pump_sets") if isinstance(data.get("pump_sets"), list) else []
        pump_set_rank = {}
        pump_set_by_id = {}
        for ps_idx, ps in enumerate(pump_sets_list):
            if isinstance(ps, dict) and ps.get("id"):
                ps_num = ps.get("num") if isinstance(ps.get("num"), int) else (ps_idx + 1)
                pump_set_rank[ps["id"]] = ps_num
                pump_set_by_id[ps["id"]] = ps

        CODE_ORDER = {
            "FM-EPS-21": 0,
            "FM-EPS-23": 1,
            "FM-EPS-22": 2,
            "FM-EPS-25": 3,
            "FM-EPS-31": 4,
            "PHOTO_REPORT": 5,
            "FM-EPS-33": 6,
            "FM-EPS-45": 99
        }

        def _inst_sort_key(pair):
            orig_i, inst_obj = pair
            c = inst_obj.get("code") or ""
            if c == "FM-EPS-21":
                return (-1, 0, orig_i)
            if c == "FM-EPS-45":
                return (999999, 99, orig_i)
            ps_id = inst_obj.get("pumpSetId") or ""
            ps_num = pump_set_rank.get(ps_id, 1)
            return (ps_num, CODE_ORDER.get(c, 50), orig_i)

        ordered_instances = [inst for _, inst in sorted(enumerate(payload.form_instances), key=_inst_sort_key)]
        first_pump_set_id = pump_sets_list[0].get("id") if (pump_sets_list and isinstance(pump_sets_list[0], dict)) else "pump_1"

        code_counters = {}

        for idx, inst in enumerate(ordered_instances, 1):

            code = inst.get("code")

            code_counters[code] = code_counters.get(code, 0) + 1

            inst_num = code_counters[code]

            custom_label = (inst.get("customLabel") or "").strip()

            # Merge base data with instance-specific data
            inst_data = dict(data)

            # Backfill equipment from Pump Set profile if attached
            inst_ps_id = inst.get("pumpSetId")
            if inst_ps_id and inst_ps_id in pump_set_by_id:
                ps_obj = pump_set_by_id[inst_ps_id]
                for eq_k in ["pump_brand", "pump_model", "serial_no", "pump_code",
                             "motor_brand", "motor_kw", "motor_rpm", "motor_max_amp",
                             "gear_brand", "gear_ratio", "gear_model", "gear_serial"]:
                    if ps_obj.get(eq_k):
                        inst_data[eq_k] = ps_obj[eq_k]
                if not custom_label and ps_obj.get("label"):
                    custom_label = ps_obj["label"]

            if inst.get("data") and isinstance(inst.get("data"), dict):

                inst_data.update(inst["data"])

                # Instance / sheet-specific pump identity override

                s_model = inst["data"].get("pump_model") or inst["data"].get("sheet_model") or inst["data"].get("model")

                if s_model:

                    inst_data["pump_model"] = s_model



                s_serial = inst["data"].get("serial_no") or inst["data"].get("sheet_serial")

                if s_serial:

                    inst_data["serial_no"] = s_serial



                s_code = inst["data"].get("pump_code") or inst["data"].get("sheet_code")

                if s_code:

                    inst_data["pump_code"] = s_code



                s_brand = inst["data"].get("pump_brand") or inst["data"].get("brand")

                if s_brand:

                    inst_data["pump_brand"] = s_brand



            # Ensure Customer, Plant, Contact Person, Tel default to "-" if missing or empty

            for req_field in ["customer", "plant", "contact_person", "contact_no"]:

                f_val = inst_data.get(req_field) or inst_data.get(f"sat_{req_field}") or inst_data.get(f"parts_{req_field}") or data.get(req_field) or data.get(f"sat_{req_field}") or data.get(f"parts_{req_field}")

                inst_data[req_field] = str(f_val).strip() if (f_val and str(f_val).strip() not in ["", "nan", "none"]) else "-"



            if custom_label:

                inst_data["form_instance_label"] = custom_label



            is_multi = code_counts.get(code, 0) > 1

            num_suffix = f"_{inst_num}" if is_multi else ""

            label_text = f" (#{inst_num})" if is_multi else ""

            if custom_label:

                label_text += f" - {custom_label}"



            try:

                if code == "FM-EPS-21":
                    for k in ["customer", "plant", "contact_person", "contact_no", "io_no", "sales_orders", "so"]:
                        v = inst_data.get(k) or inst_data.get(f"exp_{k}")
                        if v:
                            inst_data[k] = v
                    # Ensure Product on FM-EPS-21 reflects the Pump Brand(s) filled in this job
                    ps_brands = []
                    for ps_item in pump_sets_list:
                        if isinstance(ps_item, dict):
                            pb = str(ps_item.get("pump_brand") or "").strip()
                            if pb and pb.upper() != "OTHER" and pb not in ("-", "nan", "none") and pb not in ps_brands:
                                ps_brands.append(pb)
                    if not ps_brands:
                        fb_brand = str(inst_data.get("pump_brand") or data.get("pump_brand") or "").strip()
                        if fb_brand and fb_brand.upper() != "OTHER" and fb_brand != "-":
                            ps_brands.append(fb_brand)
                    if ps_brands:
                        resolved_brand_str = " / ".join(ps_brands)
                        cur_exp_prod = str(inst_data.get("exp_product") or "").strip()
                        ps_models = {str(ps_item.get("pump_model") or "").strip().lower() for ps_item in pump_sets_list if isinstance(ps_item, dict) and ps_item.get("pump_model")}
                        # Fill Product with Pump Brand when blank or previously auto-filled with a pump model
                        if not cur_exp_prod or cur_exp_prod == "-" or cur_exp_prod.lower() in ps_models:
                            inst_data["exp_product"] = resolved_brand_str
                        inst_data["pump_brand"] = resolved_brand_str
                    if not inst_data.get("exp_sr_tech_name"):
                        inst_data["exp_sr_tech_name"] = "รณพร"
                    if not inst_data.get("exp_mgr_name") or str(inst_data.get("exp_mgr_name")).strip() in ("-", "ไพศาล"):
                        inst_data["exp_mgr_name"] = "Paisan Sangawong"
                    crm_t = next((t for t in crm_cache if str(t.get("RequestNo", "")).lower() == str(ticket).lower()), None)
                    if crm_t:
                        if not inst_data.get("exp_sales"):
                            inst_data["exp_sales"] = resolve_sales_person(crm_t)
                        if not inst_data.get("exp_sales_name"):
                            inst_data["exp_sales_name"] = inst_data.get("exp_sales") or resolve_sales_person(crm_t)
                        if not inst_data.get("exp_group"):
                            inst_data["exp_group"] = resolve_sales_group(crm_t)
                    out_file = f"EXP_{ticket}{num_suffix}.pdf"
                    out_path = os.path.join(ticket_out_dir, out_file)
                    pdf_engine.fill_fm_eps_21(inst_data, out_path)
                    generated_files[f"FM-EPS-21{label_text}"] = f"/api/download/{ticket}/{out_file}"
                    pdf_paths_for_merge.append(out_path)

                elif code == "FM-EPS-22":

                    # Custom dates & times for Check Report

                    if inst_data.get("cr_date"):

                        inst_data["date"] = inst_data["cr_date"]

                    if inst_data.get("cr_serviced_date"):

                        inst_data["serviced_date"] = inst_data["cr_serviced_date"]

                    elif inst_data.get("cr_date"):

                        inst_data["serviced_date"] = inst_data["cr_date"]

                    if inst_data.get("cr_time_start"):

                        inst_data["time_start"] = inst_data["cr_time_start"]

                    if inst_data.get("cr_time_finished"):

                        inst_data["time_finished"] = inst_data["cr_time_finished"]

                    if inst_data.get("cr_customer_sign_datetime"):

                        inst_data["customer_sign_datetime"] = inst_data["cr_customer_sign_datetime"]

                    elif inst_data.get("cr_serviced_date") or inst_data.get("cr_date") or inst_data.get("cr_time_finished"):

                        inst_data["customer_sign_datetime"] = None

                    # Ensure inspection datasets from top-level payload are merged if missing in instance
                    for k in ["alignment", "vibration", "operation", "visual_checklist", "recommendation", "cr_subjects"]:
                        if not inst_data.get(k) and data.get(k):
                            inst_data[k] = data[k]



                    out_file = f"CR_{ticket}{num_suffix}.pdf"

                    out_path = os.path.join(ticket_out_dir, out_file)

                    pdf_engine.fill_fm_eps_22(inst_data, out_path)

                    generated_files[f"FM-EPS-22{label_text}"] = f"/api/download/{ticket}/{out_file}"

                    pdf_paths_for_merge.append(out_path)



                elif code == "FM-EPS-23":

                    out_file = f"SR_{ticket}{num_suffix}.pdf"

                    out_path = os.path.join(ticket_out_dir, out_file)

                    pdf_engine.fill_fm_eps_23(inst_data, out_path)

                    generated_files[f"FM-EPS-23{label_text}"] = f"/api/download/{ticket}/{out_file}"

                    pdf_paths_for_merge.append(out_path)



                elif code == "FM-EPS-25":

                    for k in ["job_no", "io_no", "customer", "plant", "contact_person", "contact_no", "sheet_date", "date"]:

                        v = inst_data.get(k) or inst_data.get(f"parts_{k}")

                        if v:

                            inst_data[k] = v

                    out_file = f"PARTS_{ticket}{num_suffix}.pdf"

                    out_path = os.path.join(ticket_out_dir, out_file)

                    pdf_engine.fill_fm_eps_25(inst_data, out_path)

                    generated_files[f"FM-EPS-25{label_text}"] = f"/api/download/{ticket}/{out_file}"

                    pdf_paths_for_merge.append(out_path)



                elif code == "FM-EPS-31":

                    out_file = f"INSP_{ticket}{num_suffix}.pdf"

                    out_path = os.path.join(ticket_out_dir, out_file)

                    pdf_engine.fill_fm_eps_31(inst_data, out_path)

                    generated_files[f"FM-EPS-31{label_text}"] = f"/api/download/{ticket}/{out_file}"

                    pdf_paths_for_merge.append(out_path)

                elif code == "FM-EPS-33":

                    out_file = f"DEL_{ticket}{num_suffix}.pdf"

                    out_path = os.path.join(ticket_out_dir, out_file)

                    pdf_engine.fill_fm_eps_33(inst_data, out_path)

                    generated_files[f"FM-EPS-33{label_text}"] = f"/api/download/{ticket}/{out_file}"

                    pdf_paths_for_merge.append(out_path)



                elif code == "FM-EPS-45":

                    for k in ["customer", "contact_person", "contact_no", "eval_date"]:

                        v = inst_data.get(f"sat_{k}") or inst_data.get(k)

                        if v:

                            inst_data[k] = v

                    out_file = f"SAT_{ticket}{num_suffix}.pdf"

                    out_path = os.path.join(ticket_out_dir, out_file)

                    pdf_engine.fill_fm_eps_45(inst_data, out_path)

                    generated_files[f"FM-EPS-45{label_text}"] = f"/api/download/{ticket}/{out_file}"

                    pdf_paths_for_merge.append(out_path)



                elif code == "PHOTO_REPORT":

                    out_file = f"PHOTO_{ticket}{num_suffix}.pdf"

                    excel_out_file = f"PHOTO_{ticket}{num_suffix}.xlsx"

                    out_path = os.path.join(ticket_out_dir, out_file)

                    excel_out_path = os.path.join(ticket_out_dir, excel_out_file)



                    # Get photos strictly isolated to this specific Pump Set / PHOTO_REPORT instance
                    raw_inst_dict = inst.get("data") if isinstance(inst.get("data"), dict) else {}
                    target_cover_id = inst.get("pumpSetId") or raw_inst_dict.get("cover_id") or ""
                    is_first_pump_photo = (not target_cover_id) or (target_cover_id in (first_pump_set_id, "pump_1", "cover_1"))

                    def _filter_photos_by_pump(photo_list):
                        if not isinstance(photo_list, list):
                            return []
                        if not target_cover_id:
                            return photo_list
                        res_p = []
                        for ph in photo_list:
                            if not isinstance(ph, dict):
                                continue
                            cid = ph.get("cover_id") or ""
                            if cid == target_cover_id:
                                res_p.append(ph)
                            elif is_first_pump_photo and cid in ("", "cover_1", "pump_1"):
                                res_p.append(ph)
                        return res_p

                    if "photos" in raw_inst_dict and isinstance(raw_inst_dict.get("photos"), list):
                        inst_photos = raw_inst_dict["photos"]
                    else:
                        inst_photos = _filter_photos_by_pump(data.get("photos") or [])

                    if not inst_photos:
                        for meta_file in [
                            os.path.join(PHOTOS_DIR, ticket, "photos.json"),
                            os.path.join(DATA_DIR, "photos", ticket, "photos.json"),
                            os.path.join(PHOTOS_DIR, "DRAFT", "photos.json"),
                            os.path.join(DATA_DIR, "photos", "DRAFT", "photos.json")
                        ]:
                            if os.path.exists(meta_file):
                                try:
                                    with open(meta_file, "r", encoding="utf-8") as pf:
                                        disk_photos = json.load(pf)
                                        filtered_disk = _filter_photos_by_pump(disk_photos)
                                        if filtered_disk:
                                            inst_photos = filtered_disk
                                            break
                                except:
                                    pass



                    # Ensure Customer, Sales Person & Technician (Reported By) are populated on Photo Report
                    _enrich_report_group_and_detail(ticket, inst_data)
                    if not str(inst_data.get("reported_by") or "").strip() or str(inst_data.get("reported_by") or "").strip() == "-":
                        inst_data["reported_by"] = inst_data.get("serviced_by") or data.get("serviced_by") or ""

                    pdf_engine.generate_photo_report(inst_data, inst_photos, out_path, include_cover=(not payload.custom_export))

                    if not payload.preview_only:
                        try:
                            pdf_engine.generate_photo_report_excel(inst_data, inst_photos, excel_out_path)
                            generated_files[f"PHOTO_REPORT_EXCEL{label_text}"] = f"/api/download/{ticket}/{excel_out_file}"
                        except Exception as ex_err:
                            print(f"Error generating photo excel: {ex_err}")



                    generated_files[f"PHOTO_REPORT{label_text}"] = f"/api/download/{ticket}/{out_file}"

                    pdf_paths_for_merge.append(out_path)



            except Exception as e:

                print(f"Error generating {code} (#{inst_num}): {e}")



    else:

        # Fallback to generate_forms legacy list

        forms_to_gen = payload.generate_forms or ["FM-EPS-22", "FM-EPS-23", "FM-EPS-45"]



        # Ensure Customer, Plant, Contact Person, Tel default to "-" if missing or empty

        for req_field in ["customer", "plant", "contact_person", "contact_no"]:

            f_val = data.get(req_field) or data.get(f"parts_{req_field}")

            data[req_field] = str(f_val).strip() if (f_val and str(f_val).strip() not in ["", "nan", "none"]) else "-"



        # 0. FM-EPS-21 Service Expense
        if "FM-EPS-21" in forms_to_gen:
            exp_path = os.path.join(ticket_out_dir, f"EXP_{ticket}.pdf")
            try:
                for k in ["customer", "plant", "contact_person", "contact_no", "io_no", "sales_orders", "so"]:
                    v = data.get(k) or data.get(f"exp_{k}")
                    if v:
                        data[k] = v
                pdf_engine.fill_fm_eps_21(data, exp_path)
                generated_files["FM-EPS-21"] = f"/api/download/{ticket}/EXP_{ticket}.pdf"
                pdf_paths_for_merge.append(exp_path)
            except Exception as e:
                print(f"Error generating FM-EPS-21: {e}")

        # 1. FM-EPS-22 Check Report

        if "FM-EPS-22" in forms_to_gen:

            cr_path = os.path.join(ticket_out_dir, f"CR_{ticket}.pdf")

            try:

                cr_data = dict(data)

                if cr_data.get("cr_date"):

                    cr_data["date"] = cr_data["cr_date"]

                if cr_data.get("cr_serviced_date"):

                    cr_data["serviced_date"] = cr_data["cr_serviced_date"]

                elif cr_data.get("cr_date"):

                    cr_data["serviced_date"] = cr_data["cr_date"]

                if cr_data.get("cr_time_start"):

                    cr_data["time_start"] = cr_data["cr_time_start"]

                if cr_data.get("cr_time_finished"):

                    cr_data["time_finished"] = cr_data["cr_time_finished"]

                if cr_data.get("cr_customer_sign_datetime"):

                    cr_data["customer_sign_datetime"] = cr_data["cr_customer_sign_datetime"]

                elif cr_data.get("cr_serviced_date") or cr_data.get("cr_date") or cr_data.get("cr_time_finished"):

                    cr_data["customer_sign_datetime"] = None

                pdf_engine.fill_fm_eps_22(cr_data, cr_path)

                generated_files["FM-EPS-22"] = f"/api/download/{ticket}/CR_{ticket}.pdf"

                pdf_paths_for_merge.append(cr_path)

            except Exception as e:

                print(f"Error generating FM-EPS-22: {e}")



        # 2. FM-EPS-23 Service Report

        if "FM-EPS-23" in forms_to_gen:

            sr_path = os.path.join(ticket_out_dir, f"SR_{ticket}.pdf")

            try:

                pdf_engine.fill_fm_eps_23(data, sr_path)

                generated_files["FM-EPS-23"] = f"/api/download/{ticket}/SR_{ticket}.pdf"

                pdf_paths_for_merge.append(sr_path)

            except Exception as e:

                print(f"Error generating FM-EPS-23: {e}")



        # 3. FM-EPS-25 Spare Parts

        if "FM-EPS-25" in forms_to_gen:

            parts_path = os.path.join(ticket_out_dir, f"PARTS_{ticket}.pdf")

            try:

                for k in ["job_no", "io_no", "customer", "plant", "contact_person", "contact_no", "sheet_date", "date"]:

                    v = data.get(f"parts_{k}") or data.get(k)

                    if v:

                        data[k] = v

                pdf_engine.fill_fm_eps_25(data, parts_path)

                generated_files["FM-EPS-25"] = f"/api/download/{ticket}/PARTS_{ticket}.pdf"

                pdf_paths_for_merge.append(parts_path)

            except Exception as e:

                print(f"Error generating FM-EPS-25: {e}")



        # 4. FM-EPS-31 Inspection Report

        if "FM-EPS-31" in forms_to_gen:

            insp_path = os.path.join(ticket_out_dir, f"INSP_{ticket}.pdf")

            try:

                pdf_engine.fill_fm_eps_31(data, insp_path)

                generated_files["FM-EPS-31"] = f"/api/download/{ticket}/INSP_{ticket}.pdf"

                pdf_paths_for_merge.append(insp_path)

            except Exception as e:

                print(f"Error generating FM-EPS-31: {e}")

        # 4b. FM-EPS-33 Internal Delivery Note

        if "FM-EPS-33" in forms_to_gen:

            del_path = os.path.join(ticket_out_dir, f"DEL_{ticket}.pdf")

            try:

                pdf_engine.fill_fm_eps_33(data, del_path)

                generated_files["FM-EPS-33"] = f"/api/download/{ticket}/DEL_{ticket}.pdf"

                pdf_paths_for_merge.append(del_path)

            except Exception as e:

                print(f"Error generating FM-EPS-33: {e}")



        # 5. FM-EPS-45 Customer Satisfaction

        if "FM-EPS-45" in forms_to_gen:

            for k in ["customer", "contact_person", "contact_no", "eval_date"]:

                v = data.get(f"sat_{k}") or data.get(k)

                if v:

                    data[k] = v

            sat_path = os.path.join(ticket_out_dir, f"SAT_{ticket}.pdf")

            try:

                pdf_engine.fill_fm_eps_45(data, sat_path)

                generated_files["FM-EPS-45"] = f"/api/download/{ticket}/SAT_{ticket}.pdf"

                pdf_paths_for_merge.append(sat_path)

            except Exception as e:

                print(f"Error generating FM-EPS-45: {e}")



        # 6. Service Photo Report (if photos exist)

        photos = data.get("photos", [])

        if not photos:

            meta_file = os.path.join(PHOTOS_DIR, ticket, "photos.json")

            if os.path.exists(meta_file):

                try:

                    with open(meta_file, "r", encoding="utf-8") as pf:

                        photos = json.load(pf)

                except:

                    pass

        if "covers" not in data:
            for c_meta in [os.path.join(PHOTOS_DIR, ticket, "covers.json"), os.path.join(DATA_DIR, "photos", ticket, "covers.json")]:
                if os.path.exists(c_meta):
                    try:
                        with open(c_meta, "r", encoding="utf-8") as cf:
                            data["covers"] = json.load(cf)
                            break
                    except Exception:
                        pass

        if "PHOTO_REPORT" in forms_to_gen or len(photos) > 0:

            photo_report_path = os.path.join(ticket_out_dir, f"PHOTO_{ticket}.pdf")

            try:

                pdf_engine.generate_photo_report(data, photos, photo_report_path, include_cover=(not payload.custom_export))

                generated_files["PHOTO_REPORT"] = f"/api/download/{ticket}/PHOTO_{ticket}.pdf"

                pdf_paths_for_merge.append(photo_report_path)

            except Exception as e:

                print(f"Error generating PHOTO_REPORT: {e}")



            # Also generate authentic Excel report (.xlsx)

            photo_excel_path = os.path.join(ticket_out_dir, f"PHOTO_{ticket}.xlsx")

            try:

                pdf_engine.generate_photo_report_excel(data, photos, photo_excel_path)

                generated_files["PHOTO_REPORT_EXCEL"] = f"/api/download/{ticket}/PHOTO_{ticket}.xlsx"

            except Exception as e:

                print(f"Error generating PHOTO_REPORT_EXCEL: {e}")



    # Fast path: single-form PDF preview skips CRM_REQUEST generation & full package merge
    is_single_form_preview = bool(
        payload.preview_only
        and not payload.custom_export
        and payload.form_instances
        and len(payload.form_instances) == 1
        and len(pdf_paths_for_merge) == 1
    )
    if is_single_form_preview:
        print(f"[Preview-Fast] Generated single preview PDF for {ticket} ({payload.form_instances[0].get('code')})")
        return {
            "ok": True,
            "ticket_no": ticket,
            "status": "ready",
            "generated_files": generated_files
        }

    # 7. Merge All into one complete delivery document (STRICT PUMP-SET PACKAGE ORDER)
    # Page 1: CRM Service Request (FM-EPS-28) — optional when custom_export=True
    # Page 2: Service Expense (FM-EPS-21, EXP_*) if present
    # Middle Pages: Pump Set 1 (SR, CR, INSP, PARTS, PHOTO) -> Pump Set 2 (...) in exact sorted order
    # Last Page: Customer Satisfaction Evaluation (FM-EPS-45, SAT_*)
    should_include_sr_req = True if not payload.custom_export else bool(payload.include_service_request)
    crm_request_path = None
    if should_include_sr_req:
        crm_request_path = pdf_engine.get_or_create_service_request_pdf(ticket, data, ticket_out_dir)
        if crm_request_path and os.path.exists(crm_request_path):
            generated_files["SERVICE_REQUEST"] = f"/api/download/{ticket}/CRM_REQUEST_{ticket}.pdf"

    exp_paths = [p for p in pdf_paths_for_merge if os.path.basename(p).startswith("EXP_")]
    sat_paths = [p for p in pdf_paths_for_merge if os.path.basename(p).startswith("SAT_")]

    # Include FM-EPS-45 only when selected by user in forms_to_gen
    if "FM-EPS-45" in forms_to_gen and not sat_paths:
        sat_path = os.path.join(ticket_out_dir, f"SAT_{ticket}.pdf")
        sat_data = dict(data)
        for k in ["customer", "contact_person", "contact_no", "eval_date"]:
            v = sat_data.get(f"sat_{k}") or sat_data.get(k)
            if v:
                sat_data[k] = v
        try:
            pdf_engine.fill_fm_eps_45(sat_data, sat_path)
            sat_paths.append(sat_path)
            generated_files["FM-EPS-45"] = f"/api/download/{ticket}/SAT_{ticket}.pdf"
        except Exception as e:
            print(f"Error auto-generating FM-EPS-45 for package: {e}")

    # Preserve exact Pump-Set order for all pump-level forms (SR, CR, INSP, PARTS, PHOTO grouped per pump!)
    pump_set_paths = [p for p in pdf_paths_for_merge if p not in exp_paths and p not in sat_paths]

    ordered_merge_paths = []
    if crm_request_path and os.path.exists(crm_request_path):
        ordered_merge_paths.append(crm_request_path)
    ordered_merge_paths.extend(exp_paths)
    ordered_merge_paths.extend(pump_set_paths)
    ordered_merge_paths.extend(sat_paths)

    # Enrich sales_group (Group A/B/C/D/R/PD) and job_detail from CRM + form data for file naming & Drive folders
    sales_group, job_detail = _enrich_report_group_and_detail(ticket, data)
    customer = data.get("customer") or data.get("Customer") or data.get("exp_customer") or data.get("sat_customer") or ""
    named_report_pdf = gas_sync.build_report_pdf_filename(ticket, customer, job_detail)

    if payload.custom_export:
        # Custom Customer-Selected PDF: ALWAYS prepend official Photo-Report-style Cover Page (Page 1)
        # populated automatically from filled Pump Set(s) (1 pump or 2+ pumps), without touching Drive or ALL_{ticket}.pdf.
        if len(ordered_merge_paths) == 0:
            raise HTTPException(status_code=400, detail="กรุณาเลือกใบงานอย่างน้อย 1 ใบก่อนส่งออก PDF")

        def _clean_cover_val(v):
            s = str(v or "").strip()
            return "" if s in ("", "-", "nan", "none", "None") else s

        cover_pumps: List[Dict[str, str]] = []
        raw_pump_sets = data.get("pump_sets") if isinstance(data.get("pump_sets"), list) else []
        ps_by_id = {ps.get("id"): ps for ps in raw_pump_sets if isinstance(ps, dict) and ps.get("id")}
        ps_rank = {ps.get("id"): (ps.get("num") if isinstance(ps.get("num"), int) else (idx + 1)) for idx, ps in enumerate(raw_pump_sets) if isinstance(ps, dict) and ps.get("id")}

        selected_insts = payload.form_instances if (payload.form_instances and len(payload.form_instances) > 0) else []
        # Gather pump info in exact Pump Set order for selected pump-level forms
        seen_ps_ids: List[str] = []
        insts_by_ps: Dict[str, List[Dict[str, Any]]] = {}
        for inst in selected_insts:
            c_code = inst.get("code") or ""
            if c_code in ("FM-EPS-21", "FM-EPS-45"):
                continue
            ps_id = inst.get("pumpSetId") or ""
            if ps_id:
                if ps_id not in insts_by_ps:
                    insts_by_ps[ps_id] = []
                    seen_ps_ids.append(ps_id)
                insts_by_ps[ps_id].append(inst)

        seen_ps_ids.sort(key=lambda pid: ps_rank.get(pid, 999))

        for ps_id in seen_ps_ids:
            ps_obj = ps_by_id.get(ps_id) or {}
            p_brand = _clean_cover_val(ps_obj.get("pump_brand"))
            p_model = _clean_cover_val(ps_obj.get("pump_model") or ps_obj.get("model"))
            p_sn = _clean_cover_val(ps_obj.get("serial_no"))
            # Backfill from any selected form instance inside this Pump Set if Pump Set header was left blank
            for inst in insts_by_ps.get(ps_id, []):
                idict = inst.get("data") if isinstance(inst.get("data"), dict) else {}
                if not p_brand:
                    p_brand = _clean_cover_val(idict.get("pump_brand") or idict.get("brand"))
                if not p_model:
                    p_model = _clean_cover_val(idict.get("pump_model") or idict.get("model") or idict.get("sheet_model"))
                if not p_sn:
                    p_sn = _clean_cover_val(idict.get("serial_no") or idict.get("sheet_serial"))
            cover_pumps.append({
                "pump_brand": p_brand or "-",
                "model": p_model or "-",
                "serial_no": p_sn or "-",
            })

        # Fallback if only job-level forms were selected (or legacy instances without pumpSetId): use filled pump_sets or top-level data
        if not cover_pumps and raw_pump_sets:
            for ps_obj in raw_pump_sets:
                if not isinstance(ps_obj, dict):
                    continue
                p_brand = _clean_cover_val(ps_obj.get("pump_brand"))
                p_model = _clean_cover_val(ps_obj.get("pump_model") or ps_obj.get("model"))
                p_sn = _clean_cover_val(ps_obj.get("serial_no"))
                if p_brand or p_model or p_sn:
                    cover_pumps.append({
                        "pump_brand": p_brand or "-",
                        "model": p_model or "-",
                        "serial_no": p_sn or "-",
                    })

        if not cover_pumps:
            cover_pumps.append({
                "pump_brand": _clean_cover_val(data.get("pump_brand") or data.get("product_code")) or "-",
                "model": _clean_cover_val(data.get("pump_model") or data.get("model")) or "-",
                "serial_no": _clean_cover_val(data.get("serial_no")) or "-",
            })

        # Resolve cover metadata (Job, Date, Reported By, Plant/Site) cleanly from selected forms + CRM
        cover_job = ""
        cover_date = ""
        cover_reported_by = ""
        cover_plant = _clean_cover_val(data.get("plant") or data.get("site"))
        for inst in selected_insts:
            idict = inst.get("data") if isinstance(inst.get("data"), dict) else {}
            if not cover_job:
                cover_job = _clean_cover_val(idict.get("job") or idict.get("photo_job"))
            if not cover_date:
                cover_date = _clean_cover_val(idict.get("date_dmy") or idict.get("serviced_date") or idict.get("cr_date") or idict.get("date"))
            if not cover_reported_by:
                cover_reported_by = _clean_cover_val(idict.get("reported_by") or idict.get("serviced_by") or idict.get("tech_name"))
            if not cover_plant:
                cover_plant = _clean_cover_val(idict.get("plant") or idict.get("site"))

        if not cover_job:
            cover_job = _clean_cover_val(data.get("photo_job") or job_detail or data.get("job_no") or data.get("job"))
        if not cover_date:
            cover_date = _clean_cover_val(data.get("serviced_date") or data.get("date_dmy") or data.get("date") or data.get("cr_date"))
        if not cover_reported_by:
            cover_reported_by = _clean_cover_val(data.get("reported_by") or data.get("serviced_by") or data.get("tech_name") or data.get("exp_sr_tech_name"))

        selected_codes = [inst.get("code") for inst in selected_insts if inst.get("code")]
        cover_title = "PHOTO REPORT" if (selected_codes and all(c == "PHOTO_REPORT" for c in selected_codes) and not payload.include_service_request) else "SERVICE REPORT"

        cover_data = {
            "customer": _clean_cover_val(customer) or "-",
            "plant": cover_plant or "-",
            "job": cover_job or "-",
            "date": cover_date or "-",
            "reported_by": cover_reported_by or "",
        }
        cover_path = os.path.join(ticket_out_dir, f"COVER_{ticket}.pdf")
        try:
            pdf_engine.generate_report_cover_pdf(
                cover_data,
                cover_path,
                pumps=cover_pumps,
                cover_title=cover_title,
            )
            if os.path.exists(cover_path):
                ordered_merge_paths.insert(0, cover_path)
                generated_files["COVER_PAGE"] = f"/api/download/{ticket}/COVER_{ticket}.pdf"
        except Exception as ce:
            print(f"[CustomExport] Error generating mandatory Cover Page: {ce}")

        custom_out_name = f"CUSTOMER_{ticket}.pdf"
        custom_out_path = os.path.join(ticket_out_dir, custom_out_name)
        if len(ordered_merge_paths) > 1:
            pdf_engine.merge_pdf_package(ordered_merge_paths, custom_out_path)
        else:
            import shutil
            shutil.copyfile(ordered_merge_paths[0], custom_out_path)

        generated_files["CUSTOMER_MERGED"] = f"/api/download/{ticket}/{custom_out_name}"
        return {
            "ok": True,
            "ticket_no": ticket,
            "status": "custom_export",
            "named_filename": named_report_pdf,
            "cover_pumps_count": len(cover_pumps),
            "preview_url": f"/api/download/{ticket}/{custom_out_name}",
            "download_url": f"/api/download/{ticket}/{custom_out_name}?download=1",
            "generated_files": generated_files
        }

    if len(ordered_merge_paths) > 1:
        merged_path = os.path.join(ticket_out_dir, f"ALL_{ticket}.pdf")
        try:
            pdf_engine.merge_pdf_package(ordered_merge_paths, merged_path)
            try:
                full_merged_path = os.path.join(ticket_out_dir, f"FULL_PACKAGE_{ticket}.pdf")
                named_path = os.path.join(ticket_out_dir, named_report_pdf)
                import shutil
                shutil.copyfile(merged_path, full_merged_path)
                shutil.copyfile(merged_path, named_path)
            except Exception as ce:
                print(f"[Merge] Error copying named PDF: {ce}")
            generated_files["ALL_MERGED"] = f"/api/download/{ticket}/ALL_{ticket}.pdf"
        except Exception as e:
            print(f"Error generating ALL_MERGED: {e}")
    elif len(ordered_merge_paths) == 1:
        merged_path = os.path.join(ticket_out_dir, f"ALL_{ticket}.pdf")
        try:
            import shutil
            shutil.copyfile(ordered_merge_paths[0], merged_path)
            full_merged_path = os.path.join(ticket_out_dir, f"FULL_PACKAGE_{ticket}.pdf")
            named_path = os.path.join(ticket_out_dir, named_report_pdf)
            shutil.copyfile(merged_path, full_merged_path)
            shutil.copyfile(merged_path, named_path)
            generated_files["ALL_MERGED"] = f"/api/download/{ticket}/ALL_{ticket}.pdf"
        except Exception as ce:
            print(f"[Merge] Error copying single PDF: {ce}")



    # Save final report state & sync to Google Sheets + Google Drive ONLY when NOT in preview_only mode
    drive_pdf_url = ""
    gas_sync_ok = None
    if not payload.preview_only:
        data["_generated_files"] = generated_files
        data["_updated_at"] = data["_submitted_at"]
        sub_path = os.path.join(REPORTS_DIR, f"{ticket}_submitted.json")
        with open(sub_path, "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
        # Keep _draft.json synced with latest submitted state so cross-device reloads never see stale draft!
        draft_sync_path = os.path.join(REPORTS_DIR, f"{ticket}_draft.json")
        try:
            with open(draft_sync_path, "w", encoding="utf-8") as df:
                json.dump(data, df, ensure_ascii=False, indent=2)
        except Exception:
            pass

        # Wait for Google Drive PDF upload to finish so Drive is 100% updated immediately when submit returns!
        try:
            final_pdf_path = None
            if "ALL_MERGED" in generated_files:
                merged_filename = os.path.basename(generated_files["ALL_MERGED"])
                possible_path = os.path.join(ticket_out_dir, merged_filename)
                if os.path.exists(possible_path):
                    final_pdf_path = possible_path
            gas_res = gas_sync.sync_to_google_sheet(ticket, data, pdf_path=final_pdf_path, async_mode=False)
            if isinstance(gas_res, dict):
                gas_sync_ok = bool(gas_res.get("ok"))
                drive_pdf_url = str(gas_res.get("drive_pdf_url") or "")
        except Exception as ge:
            gas_sync_ok = False
            print(f"[GAS] Sync notification: {ge}")
    else:
        print(f"[Preview] Generated preview PDF(s) for {ticket} without modifying submitted state or Google Sheets")

    merged_dl_url = f"/api/download/{ticket}/ALL_{ticket}.pdf?download=1" if "ALL_MERGED" in generated_files else ""
    return {

        "ok": True,

        "ticket_no": ticket,

        "status": "ready",

        "named_filename": named_report_pdf,

        "submitted_at": data.get("_submitted_at") or _utc_now_iso(),

        "download_url": merged_dl_url,

        "drive_pdf_url": drive_pdf_url,

        "gas_sync_ok": gas_sync_ok,

        "generated_files": generated_files

    }



@app.get("/api/download/{ticket_no}/{filename}")

def download_pdf(ticket_no: str, filename: str, request: Request, download: int = 0):

    ticket = ticket_no.strip()

    ticket_out_dir = os.path.join(OUTPUT_PDF_DIR, ticket)

    os.makedirs(ticket_out_dir, exist_ok=True)

    file_path = os.path.join(ticket_out_dir, filename)



    if not os.path.exists(file_path):

        # Auto-generate Photo Report on the fly if requested before package submission

        if filename.startswith("PHOTO_"):

            try:

                t_data = {"ticket_no": ticket}

                # Lookup ticket in CRM cache

                crm_list = load_crm_cache()

                for c_item in crm_list:

                    if str(c_item.get("TicketNo", "")).strip() == ticket:

                        t_data.update({

                            "customer": c_item.get("Customer") or "-",

                            "plant": c_item.get("Site") or "-",

                            "pump_brand": c_item.get("Product") or "-",

                            "model": c_item.get("Model") or "-",

                            "serial_no": c_item.get("SerialNo") or "-",

                            "job_no": c_item.get("SalesOrder") or ticket,

                            "date": c_item.get("AppointmentDate") or c_item.get("CreatedDate") or "-",

                        })

                        break



                # Check saved draft or submitted

                for f_prefix in [f"{ticket}_draft.json", f"{ticket}_submitted.json"]:

                    df_path = os.path.join(REPORTS_DIR, f_prefix)

                    if os.path.exists(df_path):

                        try:

                            with open(df_path, "r", encoding="utf-8") as df:

                                t_data.update(json.load(df))

                        except:

                            pass



                # Load covers

                covers_file = os.path.join(PHOTOS_DIR, ticket, "covers.json")

                if os.path.exists(covers_file):

                    try:

                        with open(covers_file, "r", encoding="utf-8") as cf:

                            t_data["covers"] = json.load(cf)

                    except:

                        pass



                # Load photos

                photos = []

                meta_file = os.path.join(PHOTOS_DIR, ticket, "photos.json")

                if os.path.exists(meta_file):

                    try:

                        with open(meta_file, "r", encoding="utf-8") as pf:

                            photos = json.load(pf)

                    except:

                        pass



                # Load recommended

                rec_file = os.path.join(PHOTOS_DIR, ticket, "recommended.txt")

                if os.path.exists(rec_file):

                    try:

                        with open(rec_file, "r", encoding="utf-8") as rf:

                            t_data["recommended"] = rf.read().strip()

                    except:

                        pass



                pdf_out = os.path.join(ticket_out_dir, f"PHOTO_{ticket}.pdf")

                excel_out = os.path.join(ticket_out_dir, f"PHOTO_{ticket}.xlsx")



                pdf_engine.generate_photo_report(t_data, photos, pdf_out)

                try:

                    pdf_engine.generate_photo_report_excel(t_data, photos, excel_out)

                except Exception as ex:

                    print(f"[AutoGenerate] Excel export error: {ex}")

            except Exception as e:

                print(f"[AutoGenerate] Error on-demand generating {filename}: {e}")



    # 1. Fallback / alias resolution for full service report packages if exact filename not found
    if not os.path.exists(file_path):
        if filename.startswith("ALL_") or filename.startswith("FULL_PACKAGE_") or filename.startswith("SERVICE_REPORT_"):
            for cand in [f"ALL_{ticket}.pdf", f"FULL_PACKAGE_{ticket}.pdf"]:
                cand_path = os.path.join(ticket_out_dir, cand)
                if os.path.exists(cand_path):
                    file_path = cand_path
                    break
            if not os.path.exists(file_path) and os.path.exists(ticket_out_dir):
                for f in os.listdir(ticket_out_dir):
                    if (f.startswith(f"SERVICE_REPORT_{ticket}") or f.startswith(f"ALL_{ticket}") or f.startswith(f"FULL_PACKAGE_{ticket}")) and f.endswith(".pdf"):
                        file_path = os.path.join(ticket_out_dir, f)
                        break

    if not os.path.exists(file_path):
        # Self-healing fallback when Render ephemeral disk cleared temporary PDFs after sleep/restart:
        # Look up the permanent Google Drive PDF URL for this ticket from GAS Cloud!
        drive_pdf_url = ""
        try:
            cloud_info = gas_sync.list_reports_from_gas()
            for cr in (cloud_info.get("reports") or []):
                if str(cr.get("ticket_no") or "").strip() == ticket:
                    u = str(cr.get("drive_pdf_url") or "").strip()
                    if u.startswith("http"):
                        drive_pdf_url = u
                    break
        except Exception:
            pass

        is_full_pkg = filename.startswith("ALL_") or filename.startswith("FULL_PACKAGE_") or filename.startswith("SERVICE_REPORT_")
        if drive_pdf_url and is_full_pkg:
            return RedirectResponse(url=drive_pdf_url, status_code=302)

        accept_hdr = (request.headers.get("accept") or "").lower()
        if "text/html" in accept_hdr:
            import html as _html
            safe_ticket = _html.escape(ticket)
            drive_btn_html = ""
            if drive_pdf_url:
                safe_drive = _html.escape(drive_pdf_url, quote=True)
                drive_btn_html = f"""
                <a href="{safe_drive}" style="display:block;width:100%;box-sizing:border-box;background:#059669;color:#fff;text-decoration:none;font-weight:700;padding:13px 16px;border-radius:12px;margin-bottom:10px;font-size:15px;">
                  เปิดไฟล์ PDF ถาวรบน Google Drive
                </a>
                """
            html_body = f"""<!DOCTYPE html>
<html lang="th"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ไฟล์ PDF ชั่วคราวหมดอายุ — Siamraj Service Report</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:20px;box-sizing:border-box;">
  <div style="background:#fff;border-radius:20px;max-width:420px;width:100%;padding:28px 22px;text-align:center;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
    <div style="width:54px;height:54px;border-radius:50%;background:#fef2f2;color:#dc2626;display:flex;align-items:center;justify-content:center;margin:0 auto 14px;font-size:26px;font-weight:800;">!</div>
    <h1 style="margin:0 0 8px;font-size:18px;color:#0f172a;">ลิงก์ไฟล์ PDF ชั่วคราวหมดอายุแล้ว</h1>
    <p style="margin:0 0 18px;font-size:13.5px;line-height:1.6;color:#475569;">
      ไฟล์ชั่วคราวบนเซิร์ฟเวอร์ถูกเคลียร์อัตโนมัติเมื่อไม่ได้ใช้งานข้ามคืน<br>
      <strong style="color:#0f172a;">ข้อมูลใบงานเลขที่ {safe_ticket} ยังอยู่ครบปลอดภัยครับ</strong><br>
      สามารถเปิดจาก Google Drive หรือเข้าแอปเพื่อกดส่งออก PDF ใหม่ได้ทันที
    </p>
    {drive_btn_html}
    <a href="/" style="display:block;width:100%;box-sizing:border-box;background:#b91c1c;color:#fff;text-decoration:none;font-weight:700;padding:13px 16px;border-radius:12px;font-size:15px;">
      เปิดแอป Siamraj Service Report
    </a>
  </div>
</body></html>"""
            return HTMLResponse(content=html_body, status_code=404)

        raise HTTPException(status_code=404, detail="Requested file not found")

    # Determine safe and user-friendly download filename: "{RequestNo} {Customer} {Detail}.pdf"
    download_filename = filename
    if (filename.startswith("ALL_") or filename.startswith("FULL_PACKAGE_") or filename.startswith("SERVICE_REPORT_") or filename.startswith("CUSTOMER_")) and filename.endswith(".pdf"):
        s_data: Dict[str, Any] = {}
        for s_file in [f"{ticket}_submitted.json", f"{ticket}_draft.json"]:
            s_path = os.path.join(REPORTS_DIR, s_file)
            if os.path.exists(s_path):
                try:
                    with open(s_path, "r", encoding="utf-8") as sf:
                        s_data = json.load(sf)
                        break
                except Exception:
                    pass
        _, job_detail = _enrich_report_group_and_detail(ticket, s_data)
        cust_name = s_data.get("customer") or s_data.get("Customer") or s_data.get("exp_customer") or s_data.get("sat_customer") or ""
        download_filename = gas_sync.build_report_pdf_filename(ticket, cust_name, job_detail)

    is_xlsx = filename.endswith(".xlsx")
    force_download = (download == 1 or is_xlsx)
    # On Android Chrome/Samsung Internet, serving application/pdf with download=1 causes WPS Office
    # to hijack the file open intent instead of saving a .pdf file. Using application/octet-stream +
    # X-Content-Type-Options: nosniff + explicit RFC 5987 Content-Disposition attachment forces a clean .pdf save!
    if is_xlsx:
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    elif force_download:
        media_type = "application/octet-stream"
    else:
        media_type = "application/pdf"

    from urllib.parse import quote
    safe_ext = ".xlsx" if is_xlsx else ".pdf"
    ascii_fallback = f"REPORT_{ticket}{safe_ext}"
    encoded_utf8_name = quote(download_filename, safe="")
    disp_type = "attachment" if force_download else "inline"
    resp_headers = {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        "Pragma": "no-cache",
        "Expires": "0",
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": f"{disp_type}; filename=\"{ascii_fallback}\"; filename*=UTF-8''{encoded_utf8_name}",
    }
    return FileResponse(file_path, media_type=media_type, headers=resp_headers)



@app.post("/api/photos/{ticket_no}/generate")
async def generate_single_photo_report(ticket_no: str, payload: Dict[str, Any] = Body(...)):
    ticket = ticket_no.strip()
    ticket_out_dir = os.path.join(OUTPUT_PDF_DIR, ticket)
    os.makedirs(ticket_out_dir, exist_ok=True)

    # Populate any missing metadata from saved draft
    draft_file = os.path.join(REPORTS_DIR, f"{ticket}_draft.json")
    if os.path.exists(draft_file):
        try:
            with open(draft_file, "r", encoding="utf-8") as df:
                draft_d = json.load(df)
                for k in ["customer", "plant", "site", "job", "job_no", "pump_brand", "model", "serial_no"]:
                    if not payload.get(k) and draft_d.get(k):
                        payload[k] = draft_d[k]
        except Exception:
            pass

    photos = payload.get("photos", [])
    if not photos:
        for p_meta in [
            os.path.join(PHOTOS_DIR, ticket, "photos.json"),
            os.path.join(DATA_DIR, "photos", ticket, "photos.json"),
            os.path.join(PHOTOS_DIR, "DRAFT", "photos.json"),
            os.path.join(DATA_DIR, "photos", "DRAFT", "photos.json")
        ]:
            if os.path.exists(p_meta):
                try:
                    with open(p_meta, "r", encoding="utf-8") as pf:
                        photos = json.load(pf)
                        break
                except Exception:
                    pass

    # If ticket is a real ticket (not DRAFT), copy any photos from DRAFT folder into this ticket's directory
    if ticket and ticket != "DRAFT":
        draft_dir = os.path.join(PHOTOS_DIR, "DRAFT")
        target_dir = os.path.join(PHOTOS_DIR, ticket)
        if os.path.exists(draft_dir):
            os.makedirs(target_dir, exist_ok=True)
            for f in os.listdir(draft_dir):
                if f.startswith("photo_") and os.path.isfile(os.path.join(draft_dir, f)):
                    tf = os.path.join(target_dir, f)
                    if not os.path.exists(tf):
                        try:
                            shutil.copy2(os.path.join(draft_dir, f), tf)
                        except Exception:
                            pass

    if "covers" not in payload:
        for c_meta in [os.path.join(PHOTOS_DIR, ticket, "covers.json"), os.path.join(DATA_DIR, "photos", ticket, "covers.json")]:
            if os.path.exists(c_meta):
                try:
                    with open(c_meta, "r", encoding="utf-8") as cf:
                        payload["covers"] = json.load(cf)
                        break
                except Exception:
                    pass

    pdf_out = os.path.join(ticket_out_dir, f"PHOTO_{ticket}.pdf")
    excel_out = os.path.join(ticket_out_dir, f"PHOTO_{ticket}.xlsx")

    _enrich_report_group_and_detail(ticket, payload)
    if not str(payload.get("reported_by") or "").strip() or str(payload.get("reported_by") or "").strip() == "-":
        payload["reported_by"] = payload.get("serviced_by") or ""

    try:
        pdf_engine.generate_photo_report(payload, photos, pdf_out)
    except Exception as e:
        print(f"[PhotoReport] Error generating photo pdf: {e}")
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error generating photo report: {e}")

    excel_ok = False
    if not payload.get("preview_only"):
        try:
            pdf_engine.generate_photo_report_excel(payload, photos, excel_out)
            excel_ok = True
        except Exception as e:
            print(f"[PhotoReport] Error generating photo excel: {e}")

    return {
        "ok": True,
        "pdf_url": f"/api/download/{ticket}/PHOTO_{ticket}.pdf",
        "excel_url": f"/api/download/{ticket}/PHOTO_{ticket}.xlsx" if excel_ok else None
    }


@app.post("/api/photos/{ticket_no}/update_meta")

async def update_photo_meta(ticket_no: str, payload: Dict[str, Any] = Body(...)):

    ticket = ticket_no.strip()

    ticket_photos_dir = os.path.join(PHOTOS_DIR, ticket)

    os.makedirs(ticket_photos_dir, exist_ok=True)

    meta_file = os.path.join(ticket_photos_dir, "photos.json")



    updated_photos = payload.get("photos", [])

    with open(meta_file, "w", encoding="utf-8") as f:

        json.dump(updated_photos, f, ensure_ascii=False, indent=2)



    # Save covers if present

    if "covers" in payload:

        covers_file = os.path.join(ticket_photos_dir, "covers.json")

        with open(covers_file, "w", encoding="utf-8") as f:

            json.dump(payload["covers"], f, ensure_ascii=False, indent=2)



    # Save recommended text if present

    if "recommended" in payload:

        rec_file = os.path.join(ticket_photos_dir, "recommended.txt")

        with open(rec_file, "w", encoding="utf-8") as f:

            f.write(str(payload.get("recommended") or ""))

    # Sync updated photo metadata, covers, and recommended to Google Drive permanently
    try:
        p_ctx: Dict[str, Any] = {
            "customer": payload.get("customer") or "",
            "job_detail": payload.get("job_detail") or "",
        }
        p_grp, p_det = _enrich_report_group_and_detail(ticket, p_ctx)
        gas_sync.sync_photo_meta_to_drive(
            ticket,
            photos_meta=updated_photos,
            covers=payload.get("covers"),
            recommended=payload.get("recommended"),
            customer=p_ctx.get("customer") or "",
            job_detail=p_det or p_ctx.get("job_detail") or "",
            sales_group=p_grp,
            async_mode=True
        )
    except Exception as ge:
        print(f"[PhotoMeta] GAS sync notice: {ge}")

    return {"ok": True}



@app.get("/api/photos/{ticket_no}/covers")

def get_photo_covers(ticket_no: str):

    ticket = ticket_no.strip()

    covers_file = os.path.join(PHOTOS_DIR, ticket, "covers.json")

    if os.path.exists(covers_file):

        try:

            with open(covers_file, "r", encoding="utf-8") as cf:

                return json.load(cf)

        except:

            pass

    # Fallback: hydrate from Google Drive if Render disk was reset
    bundle = gas_sync.fetch_photos_bundle_from_drive(ticket)
    if bundle and bundle.get("covers"):
        try:
            os.makedirs(os.path.dirname(covers_file), exist_ok=True)
            with open(covers_file, "w", encoding="utf-8") as cf:
                json.dump(bundle["covers"], cf, ensure_ascii=False, indent=2)
        except Exception:
            pass
        return bundle["covers"]

    return []



@app.get("/api/photos/{ticket_no}/recommended")

def get_photo_recommended(ticket_no: str):

    ticket = ticket_no.strip()

    rec_file = os.path.join(PHOTOS_DIR, ticket, "recommended.txt")

    if os.path.exists(rec_file):

        try:

            with open(rec_file, "r", encoding="utf-8") as rf:

                return {"recommended": rf.read().strip()}

        except:

            pass

    bundle = gas_sync.fetch_photos_bundle_from_drive(ticket)
    if bundle and bundle.get("recommended"):
        try:
            os.makedirs(os.path.dirname(rec_file), exist_ok=True)
            with open(rec_file, "w", encoding="utf-8") as rf:
                rf.write(str(bundle["recommended"]))
        except Exception:
            pass
        return {"recommended": str(bundle["recommended"]).strip()}

    return {"recommended": ""}



# =============================================================================

# API ROUTES: SERVICE PHOTO MANAGEMENT

# =============================================================================

@app.post("/api/photos/upload")

async def upload_photo(

    ticket_no: str = Form(...),

    category: str = Form("General"),

    caption: str = Form(""),

    cover_id: Optional[str] = Form(None),

    file: UploadFile = File(...)

):

    ticket = ticket_no.strip()

    ticket_photos_dir = os.path.join(PHOTOS_DIR, ticket)

    os.makedirs(ticket_photos_dir, exist_ok=True)



    orig_ext = (os.path.splitext(file.filename or "")[1] or ".jpg").lower()
    # Always store normalized photos as .jpg (handles iPhone .heic/.heif seamlessly)
    file_ext = ".jpg" if orig_ext in [".heic", ".heif", ".jpeg", ".jpg", ".png", ".webp", ""] else orig_ext

    photo_id = f"photo_{int(datetime.now().timestamp())}_{uuid.uuid4().hex[:6]}"

    saved_filename = f"{photo_id}{file_ext}"

    saved_path = os.path.join(ticket_photos_dir, saved_filename)
    temp_raw_path = os.path.join(ticket_photos_dir, f"{photo_id}_raw{orig_ext or '.bin'}")

    with open(temp_raw_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # Auto-optimize uploaded photo (with iPhone HEIC/HEIF support) to prevent giant files & OOM
    try:
        try:
            import pillow_heif
            pillow_heif.register_heif_opener()
        except ImportError:
            pass
        from PIL import Image, ImageOps
        with Image.open(temp_raw_path) as img:
            img = ImageOps.exif_transpose(img)
            max_dim = 1600
            if max(img.size) > max_dim:
                img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
            if img.mode not in ("RGB",):
                img = img.convert("RGB")
            img.save(saved_path, "JPEG", quality=85, optimize=True)
        try:
            os.remove(temp_raw_path)
        except Exception:
            pass
    except Exception as ie:
        print(f"[PhotoUpload] Auto-optimize warning: {ie}")
        shutil.move(temp_raw_path, saved_path)



    # Read/Update photos metadata

    meta_file = os.path.join(ticket_photos_dir, "photos.json")

    photos_meta = []

    if os.path.exists(meta_file):

        try:

            with open(meta_file, "r", encoding="utf-8") as f:

                photos_meta = json.load(f)

        except:

            pass



    with open(saved_path, "rb") as bf:
        b64_raw = base64.b64encode(bf.read()).decode("utf-8")
    data_url = f"data:image/jpeg;base64,{b64_raw}"
    data_photos_dir = os.path.join(DATA_DIR, "photos", ticket)
    os.makedirs(data_photos_dir, exist_ok=True)
    try:
        shutil.copy2(saved_path, os.path.join(data_photos_dir, saved_filename))
    except Exception as e:
        print(f"[PhotoUpload] Mirror copy error: {e}")
    photo_entry = {
        "id": photo_id,
        "filename": saved_filename,
        "category": category,
        "caption": caption,
        "cover_id": cover_id or "cover_1",
        "uploaded_at": _utc_now_iso(),
        "url": f"/api/photos/view/{ticket}/{saved_filename}",
        "file_path": saved_path
    }

    photos_meta.append(photo_entry)



    with open(meta_file, "w", encoding="utf-8") as f:

        json.dump(photos_meta, f, ensure_ascii=False, indent=2)

    # Permanent cloud backup to Google Drive (02_Photos/{Group}/{RequestNo} {Customer} {Detail})
    try:
        p_ctx: Dict[str, Any] = {}
        p_grp, p_det = _enrich_report_group_and_detail(ticket, p_ctx)
        gas_sync.upload_photo_to_drive(
            ticket,
            saved_filename,
            saved_path,
            photos_meta=photos_meta,
            customer=p_ctx.get("customer") or "",
            job_detail=p_det or p_ctx.get("job_detail") or "",
            sales_group=p_grp,
            async_mode=True
        )
    except Exception as ge:
        print(f"[PhotoUpload] GAS backup notice: {ge}")

    return {"ok": True, "photo": photo_entry}



@app.get("/api/photos/{ticket_no}")

def get_ticket_photos(ticket_no: str):

    ticket = ticket_no.strip()

    meta_file = os.path.join(PHOTOS_DIR, ticket, "photos.json")
    if not os.path.exists(meta_file):
        meta_file = os.path.join(DATA_DIR, "photos", ticket, "photos.json")

    if os.path.exists(meta_file):

        try:

            with open(meta_file, "r", encoding="utf-8") as f:

                loaded = json.load(f)
                if isinstance(loaded, list) and len(loaded) > 0:
                    return loaded

        except:

            pass

    # Fallback: restore photo list (plus covers & recommended) from Google Drive if Render disk was reset
    bundle = gas_sync.fetch_photos_bundle_from_drive(ticket)
    if bundle and isinstance(bundle.get("photos"), list) and len(bundle["photos"]) > 0:
        ticket_dir = os.path.join(PHOTOS_DIR, ticket)
        os.makedirs(ticket_dir, exist_ok=True)
        try:
            with open(os.path.join(ticket_dir, "photos.json"), "w", encoding="utf-8") as pf:
                json.dump(bundle["photos"], pf, ensure_ascii=False, indent=2)
            if bundle.get("covers"):
                with open(os.path.join(ticket_dir, "covers.json"), "w", encoding="utf-8") as cf:
                    json.dump(bundle["covers"], cf, ensure_ascii=False, indent=2)
            if bundle.get("recommended"):
                with open(os.path.join(ticket_dir, "recommended.txt"), "w", encoding="utf-8") as rf:
                    rf.write(str(bundle["recommended"]))
        except Exception:
            pass
        return bundle["photos"]

    return []



@app.get("/api/photos/view/{ticket_no}/{filename}")

def view_photo(ticket_no: str, filename: str):

    file_path = os.path.join(PHOTOS_DIR, ticket_no, filename)
    if not os.path.exists(file_path):
        file_path = os.path.join(DATA_DIR, "photos", ticket_no, filename)

    if not os.path.exists(file_path):
        # Transparently hydrate missing photo from Google Drive on-demand!
        restore_target = os.path.join(PHOTOS_DIR, ticket_no, filename)
        if gas_sync.restore_photo_file_from_drive(ticket_no, filename, restore_target):
            file_path = restore_target

    if not os.path.exists(file_path):

        raise HTTPException(status_code=404, detail="Photo not found")

    return FileResponse(file_path)



@app.delete("/api/photos/{ticket_no}/{photo_id}")

def delete_photo(ticket_no: str, photo_id: str):

    ticket = ticket_no.strip()

    ticket_photos_dir = os.path.join(PHOTOS_DIR, ticket)

    meta_file = os.path.join(ticket_photos_dir, "photos.json")

    if os.path.exists(meta_file):

        try:

            with open(meta_file, "r", encoding="utf-8") as f:

                photos_meta = json.load(f)

            remaining = []

            deleted = False
            deleted_filename = ""

            for p in photos_meta:

                if p.get("id") == photo_id:

                    # Remove file from disk

                    deleted_filename = p.get("filename", "")
                    fpath = os.path.join(ticket_photos_dir, deleted_filename)

                    if os.path.exists(fpath):

                        os.remove(fpath)

                    deleted = True

                else:

                    remaining.append(p)

            with open(meta_file, "w", encoding="utf-8") as f:

                json.dump(remaining, f, ensure_ascii=False, indent=2)

            if deleted and deleted_filename:
                try:
                    gas_sync.delete_photo_from_drive(ticket, deleted_filename, photos_meta=remaining, async_mode=True)
                except Exception as ge:
                    print(f"[PhotoDelete] GAS delete notice: {ge}")

            return {"ok": True, "deleted": deleted}

        except Exception as e:

            raise HTTPException(status_code=500, detail=str(e))

    return {"ok": False, "message": "No photos found"}



# =============================================================================
# API ROUTES: GOOGLE APPS SCRIPT & GOOGLE SHEETS SYNC
# =============================================================================

class GasConfigPayload(BaseModel):
    webapp_url: str
    enabled: Optional[bool] = True

@app.get("/api/gas/config")
def get_gas_status():
    return gas_sync.get_gas_config()

@app.post("/api/gas/config")
def update_gas_status(payload: GasConfigPayload):
    saved = gas_sync.save_gas_config(payload.webapp_url, payload.enabled)
    return {"ok": True, "config": saved}

@app.post("/api/gas/test")
def test_gas_endpoint(payload: GasConfigPayload):
    res = gas_sync.test_gas_connection(payload.webapp_url)
    return res

@app.post("/api/gas/sync/{ticket_no}")
def manual_gas_sync(ticket_no: str):
    ticket = ticket_no.strip()
    file_path = os.path.join(REPORTS_DIR, f"{ticket}_submitted.json")
    if not os.path.exists(file_path):
        file_path = os.path.join(REPORTS_DIR, f"{ticket}_draft.json")
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Ticket data not found")
    with open(file_path, "r", encoding="utf-8") as f:
        data = json.load(f)
    _enrich_report_group_and_detail(ticket, data)
    pdf_path = os.path.join(OUTPUT_PDF_DIR, ticket, f"ALL_{ticket}.pdf")
    if not os.path.exists(pdf_path):
        pdf_path = os.path.join(OUTPUT_PDF_DIR, ticket, f"FULL_PACKAGE_{ticket}.pdf")
    res = gas_sync.sync_to_google_sheet(ticket, data, pdf_path=pdf_path if os.path.exists(pdf_path) else None, async_mode=False)
    return res




# =============================================================================

# MOUNT STATIC FRONTEND FILES

# =============================================================================

if os.path.exists(FRONTEND_DIR):

    @app.get("/")
    def serve_index_no_cache():
        index_path = os.path.join(FRONTEND_DIR, "index.html")
        return FileResponse(
            index_path,
            media_type="text/html",
            headers={
                "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
                "Pragma": "no-cache",
                "Expires": "0",
            },
        )

    @app.get("/v2")
    @app.get("/v2/")
    def serve_v2_redirect_to_prod():
        from fastapi.responses import RedirectResponse
        return RedirectResponse(url="/", status_code=302)

    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="static")



if __name__ == "__main__":

    import uvicorn

    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)



