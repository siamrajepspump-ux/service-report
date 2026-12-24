"""
ISO Forms PDF Generator Engine for Siamraj Service Report
Supported Forms:
  - FM-EPS-21 Rev.08 Service Expense (04/01/70)
  - FM-EPS-22 Rev.06 Check Report (04/01/70)
  - FM-EPS-23 Rev.05 Service Report (04/01/70)
  - FM-EPS-25 Rev.07 Spare Parts Replacement (04/01/70)
  - FM-EPS-31 Rev.10 Inspection Report (04/01/70)
  - FM-EPS-45 Rev.01 Customer Satisfaction (04/01/70)
  - PHOTO_REPORT (A4 Photo Grid Layout)
"""

import os
import io
from datetime import datetime
import json
import base64
import textwrap
from typing import Dict, Any, List, Optional, Tuple
import pymupdf
from PIL import Image
try:
    from pythainlp.tokenize import word_tokenize as _thai_word_tokenize
    HAS_PYTHAINLP = True
except Exception:
    _thai_word_tokenize = None
    HAS_PYTHAINLP = False

BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DATA_DIR = os.path.join(BASE_DIR, "data")
TEMPLATES_DIR = os.path.join(DATA_DIR, "templates")
FROM_FM_DIR = os.path.join(BASE_DIR, "From FM")
STORAGE_DIR = os.path.join(BASE_DIR, "storage")
OUTPUT_PDF_DIR = os.path.join(STORAGE_DIR, "output_pdf")
PHOTOS_DIR = os.path.join(STORAGE_DIR, "photos")

# Fonts
FONTS_LOCAL_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts")
BUNDLED_FONT_TH = os.path.join(FONTS_LOCAL_DIR, "THSarabunNew.ttf")
BUNDLED_FONT_TH_B = os.path.join(FONTS_LOCAL_DIR, "THSarabunNew-Bold.ttf")

if os.path.exists(BUNDLED_FONT_TH):
    FONT_TH = BUNDLED_FONT_TH
    FONT_TH_B = BUNDLED_FONT_TH_B if os.path.exists(BUNDLED_FONT_TH_B) else BUNDLED_FONT_TH
else:
    FONT_TH = r"C:\Windows\Fonts\THSarabunNew.ttf"
    FONT_TH_B = r"C:\Windows\Fonts\THSarabunNew Bold.ttf"

class IsoPdfEngine:
    def __init__(self):
        self.has_th_font = os.path.exists(FONT_TH)

    def _get_logo_path(self) -> Optional[str]:
        """Resolve Siamraj logo file from local repo or shared drive"""
        candidates = [
            os.path.join(os.path.dirname(os.path.abspath(__file__)), "logo_siamraj_mark.png"),
            os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "logo_siamraj_mark.png"),
            os.path.join(TEMPLATES_DIR, "logo_siamraj_mark.png"),
            os.path.join(r"g:\Shared drives\Service Report", "หลังบ้าน (Back Office)", "Inspection & Repair Parts", "โลโก้", "logo_siamraj_mark.png"),
            r"C:\Users\Ronnaporn\.gemini\antigravity\brain\10ceb1f1-8572-4640-baaf-c155a7ccd075\logo_siamraj_mark.png",
        ]
        for p in candidates:
            if os.path.exists(p):
                return p
        return None

    def _get_template_path(self, form_code: str) -> Optional[str]:
        # Priority mapping: Always use the latest Revised Masters in data/templates first
        mapping = {
            "FM-EPS-21": [
                os.path.join(TEMPLATES_DIR, "FM-EPS-21_Rev08_master.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-21_Rev07_master.pdf"),
                os.path.join(FROM_FM_DIR, "Form_FM-EPS-21 Rev.07  Service Expense.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-21.pdf")
            ],
            "FM-EPS-22": [
                os.path.join(TEMPLATES_DIR, "FM-EPS-22_Rev06_master.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-22_Rev05_master.pdf"),
                os.path.join(FROM_FM_DIR, "FM-EPS-22 Rev.05 Check Report.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-22_ฟอร์มกรอกได้.pdf")
            ],
            "FM-EPS-23": [
                os.path.join(TEMPLATES_DIR, "FM-EPS-23_Rev05_master.pdf"),
                os.path.join(FROM_FM_DIR, "FM-EPS-23 Rev.04  Service Report.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-23_ฟอร์มกรอกได้.pdf")
            ],
            "FM-EPS-25": [
                os.path.join(TEMPLATES_DIR, "FM-EPS-25_Rev07_master.pdf"),
                os.path.join(FROM_FM_DIR, "FM-EPS-25 Rev.06  รายการเปลี่ยนชิ้นส่วน.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-25_ฟอร์มกรอกได้.pdf")
            ],
            "FM-EPS-31": [
                os.path.join(TEMPLATES_DIR, "FM-EPS-31_Rev10_master.pdf"),
                os.path.join(FROM_FM_DIR, "FM-EPS-31 Rev.09  Inspection Report.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-31_ฟอร์มกรอกได้.pdf")
            ],
            "FM-EPS-33": [
                os.path.join(TEMPLATES_DIR, "FM-EPS-33_Rev07_master.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-33.pdf")
            ],
            "FM-EPS-45": [
                os.path.join(TEMPLATES_DIR, "FM-EPS-45_Rev01_master.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-45_Rev00_master.pdf"),
                os.path.join(FROM_FM_DIR, "FM-EPS-45 Rev.00 แบบประเมินความพึงพอใจ การให้บริการ.pdf"),
                os.path.join(TEMPLATES_DIR, "FM-EPS-45_ฟอร์มกรอกได้.pdf")
            ]
        }
        paths = mapping.get(form_code, [])
        for p in paths:
            if os.path.exists(p):
                return p
        return None

    def _insert_text(self, page, x: float, y: float, text: str, size: float = 10.0, bold: bool = False, color=(0, 0, 0), max_w: float = 0):
        if text is None:
            return
        text_str = str(text).strip()
        if not text_str or text_str.lower() in ["nan", "none", "null"]:
            return

        fontname = "thb" if bold else "th"
        if self.has_th_font:
            fontfile = FONT_TH_B if bold else FONT_TH
            page.insert_font(fontname=fontname, fontfile=fontfile)
            f = pymupdf.Font(fontfile=fontfile)
        else:
            fontname = "helv"
            f = pymupdf.Font("helv")

        # Auto shrink font size if max_w is set and text exceeds it
        if max_w > 0:
            w = f.text_length(text_str, fontsize=size)
            if w > max_w:
                ratio = max_w / w
                size = max(5.5, size * ratio)

        page.insert_text((x, y), text_str, fontsize=size, fontname=fontname, color=color)

    def _insert_centered_text(self, page, cx: float, y: float, text: str, size: float = 9.5, bold: bool = False, color=(0, 0, 0)):
        if text is None:
            return
        text_str = str(text).strip()
        if not text_str or text_str.lower() in ["nan", "none", "null"]:
            return

        fontname = "thb" if bold else "th"
        if self.has_th_font:
            fontfile = FONT_TH_B if bold else FONT_TH
            page.insert_font(fontname=fontname, fontfile=fontfile)
            f = pymupdf.Font(fontfile=fontfile)
        else:
            fontname = "helv"
            f = pymupdf.Font("helv")

        w = f.text_length(text_str, fontsize=size)
        x = cx - (w / 2.0)
        page.insert_text((x, y), text_str, fontsize=size, fontname=fontname, color=color)

    def _insert_tick(self, page, x: float, y: float, size: float = 8.5, color=(0.8, 0, 0), width: float = 1.35):
        """Draw a vector checkmark (เครื่องหมายถูก ✓) at given center coordinates"""
        p1 = pymupdf.Point(x - size * 0.38, y - size * 0.05)
        p2 = pymupdf.Point(x - size * 0.08, y + size * 0.38)
        p3 = pymupdf.Point(x + size * 0.45, y - size * 0.45)
        page.draw_polyline([p1, p2, p3], color=color, width=width, lineCap=1, lineJoin=1)

    def _insert_dash(self, page, x: float, y: float, size: float = 8.5, color=(0.15, 0.15, 0.15), width: float = 1.35):
        """Draw a clean vector dash (-) inside an unticked checkbox or bracket at given center coordinates"""
        p1 = pymupdf.Point(x - size * 0.35, y)
        p2 = pymupdf.Point(x + size * 0.35, y)
        page.draw_line(p1, p2, color=color, width=width, lineCap=1)

    def _insert_signature(self, page, rect: tuple, base64_data: str):
        """Insert signature image from base64 into a target rect (x0, y0, x1, y1).
        Automatically strips white/near-white canvas backgrounds to transparent alpha
        and trims empty margins so signatures never erase dotted lines beneath them!"""
        if not base64_data:
            return
        try:
            if "," in base64_data:
                base64_data = base64_data.split(",", 1)[1]
            img_bytes = base64.b64decode(base64_data)
            try:
                from PIL import Image
                import io
                with Image.open(io.BytesIO(img_bytes)) as im:
                    rgba = im.convert("RGBA")
                    px = rgba.getdata()
                    new_px = []
                    for r_c, g_c, b_c, a_c in px:
                        # Make white / near-white background pixels fully transparent
                        if a_c < 15 or (r_c >= 235 and g_c >= 235 and b_c >= 235):
                            new_px.append((255, 255, 255, 0))
                        else:
                            new_px.append((r_c, g_c, b_c, a_c))
                    rgba.putdata(new_px)
                    bbox = rgba.getbbox()
                    if not bbox:
                        return
                    # Tight crop around ink strokes with tiny padding
                    pad = 4
                    crop_box = (
                        max(0, bbox[0] - pad),
                        max(0, bbox[1] - pad),
                        min(rgba.width, bbox[2] + pad),
                        min(rgba.height, bbox[3] + pad),
                    )
                    cropped = rgba.crop(crop_box)
                    buf = io.BytesIO()
                    cropped.save(buf, format="PNG")
                    img_bytes = buf.getvalue()
            except Exception as pe:
                print(f"[IsoPdfEngine] Signature transparency notice: {pe}")
            r = pymupdf.Rect(*rect)
            page.insert_image(r, stream=img_bytes, keep_proportion=True)
        except Exception as e:
            print(f"[IsoPdfEngine] Error inserting signature: {e}")

    def _get_measure_font(self, bold: bool = False):
        attr = "_cached_font_b" if bold else "_cached_font_r"
        f_obj = getattr(self, attr, None)
        if f_obj is None:
            if self.has_th_font:
                f_obj = pymupdf.Font(fontfile=(FONT_TH_B if bold else FONT_TH))
            else:
                f_obj = pymupdf.Font("helv")
            setattr(self, attr, f_obj)
        return f_obj

    def _thai_clusters(self, s: str) -> List[str]:
        THAI_COMBINING = set(
            "\u0e31\u0e34\u0e35\u0e36\u0e37\u0e38\u0e39\u0e3a"
            "\u0e47\u0e48\u0e49\u0e4a\u0e4b\u0e4c\u0e4d\u0e4e"
        )
        out: List[str] = []
        for ch in s:
            if ch in THAI_COMBINING and out:
                out[-1] += ch
            else:
                out.append(ch)
        return out

    def _tokenize_thai_words(self, text: str) -> List[str]:
        """Tokenize Thai/English mixed text cleanly at real Thai dictionary word boundaries."""
        if not text:
            return []
        if HAS_PYTHAINLP and _thai_word_tokenize is not None:
            try:
                raw_tokens = _thai_word_tokenize(text, engine="newmm", keep_whitespace=True)
            except Exception:
                raw_tokens = [text]
        else:
            import re
            raw_tokens = re.findall(r"\s+|\S+", text)

        # Merge punctuation cleanly so closing punctuation never starts a new line and opening never strands at end
        closing_punct = set(".,:;!?)]}%\"'")
        opening_punct = set("([{")
        merged: List[str] = []
        i = 0
        while i < len(raw_tokens):
            tok = raw_tokens[i]
            if not tok:
                i += 1
                continue
            if tok.strip() and all(c in closing_punct for c in tok.strip()) and merged and not merged[-1].isspace():
                merged[-1] += tok
            elif tok.strip() and all(c in opening_punct for c in tok.strip()) and i + 1 < len(raw_tokens) and not raw_tokens[i + 1].isspace():
                merged.append(tok + raw_tokens[i + 1])
                i += 1
            else:
                merged.append(tok)
            i += 1
        return merged

    def _wrap_text_px(self, text: Any, max_w: float, size: float = 10.0, bold: bool = False, first_max_w: Optional[float] = None) -> List[str]:
        """Wrap Thai/English text strictly by measured pixel width at real word boundaries (never splits Thai words mid-word)."""
        txt = str(text or "").strip()
        if not txt:
            return []
        f_obj = self._get_measure_font(bold=bold)
        w0 = first_max_w if (first_max_w is not None and first_max_w > 0) else max_w

        lines: List[str] = []
        for para in txt.split("\n"):
            p_clean = para.strip()
            if not p_clean:
                continue
            tokens = self._tokenize_thai_words(p_clean)
            cur = ""
            for tok in tokens:
                limit = w0 if len(lines) == 0 else max_w
                # Ignore leading whitespace at start of a new line
                if not cur and tok.isspace():
                    continue
                cand = cur + tok
                if f_obj.text_length(cand.rstrip(), fontsize=size) <= limit:
                    cur = cand
                else:
                    if cur.strip():
                        lines.append(cur.strip())
                        cur = ""
                    tok_clean = tok.lstrip()
                    if not tok_clean:
                        continue
                    limit = w0 if len(lines) == 0 else max_w
                    if f_obj.text_length(tok_clean.rstrip(), fontsize=size) <= limit:
                        cur = tok_clean
                    else:
                        # Single unbroken token (e.g. very long code/URL) wider than column -> split by safe grapheme clusters
                        chunk = ""
                        for cl in self._thai_clusters(tok_clean):
                            limit = w0 if len(lines) == 0 else max_w
                            if f_obj.text_length(chunk + cl, fontsize=size) <= limit:
                                chunk += cl
                            else:
                                if chunk.strip():
                                    lines.append(chunk.strip())
                                chunk = cl
                        cur = chunk
            if cur.strip():
                lines.append(cur.strip())
        return lines

    def _wrap_text(self, text: str, width: int = 65) -> List[str]:
        """Wrap text into lines by character width using real Thai word boundaries."""
        if not text:
            return []
        paragraphs = str(text).split("\n")
        lines: List[str] = []
        for p in paragraphs:
            p_clean = p.strip()
            if not p_clean:
                continue
            tokens = self._tokenize_thai_words(p_clean)
            cur = ""
            for tok in tokens:
                if not cur and tok.isspace():
                    continue
                if len((cur + tok).rstrip()) <= width:
                    cur += tok
                else:
                    if cur.strip():
                        lines.append(cur.strip())
                    cur = tok.lstrip()
            if cur.strip():
                lines.append(cur.strip())
        return lines

    def _parse_date_dmy_parts(self, val: Any) -> tuple:
        """Parse date value into (day, month, year) strings in DD, MM, YYYY format (ว/ด/ป)."""
        if not val:
            return ("", "", "")
        s = str(val).strip()
        if not s or s == "-":
            return ("", "", "")
        d_part = s.split()[0].split("T")[0]
        
        if "-" in d_part:
            parts = d_part.split("-")
            if len(parts) == 3:
                if len(parts[0]) == 4:  # YYYY-MM-DD
                    return (parts[2].zfill(2), parts[1].zfill(2), parts[0])
                elif len(parts[2]) in [2, 4]:  # DD-MM-YYYY
                    return (parts[0].zfill(2), parts[1].zfill(2), parts[2])
        elif "/" in d_part:
            parts = d_part.split("/")
            if len(parts) == 3:
                if len(parts[0]) == 4:  # YYYY/MM/DD
                    return (parts[2].zfill(2), parts[1].zfill(2), parts[0])
                else:  # DD/MM/YYYY
                    return (parts[0].zfill(2), parts[1].zfill(2), parts[2])
        return ("", "", "")

    def _format_date_dmy(self, val: Any) -> str:
        """Format date to DD/MM/YYYY (ว/ด/ป) string."""
        if not val:
            return "-"
        s = str(val).strip()
        if not s or s == "-":
            return "-"
        day, mon, yr = self._parse_date_dmy_parts(s)
        if day and mon and yr:
            return f"{day}/{mon}/{yr}"
        return s

    # =========================================================================
    # FM-EPS-22: CHECK REPORT (REV.06, 04/01/70 - EXACT ALIGNMENT TO MASTER)
    # =========================================================================
    def fill_fm_eps_22(self, data: Dict[str, Any], output_path: str) -> str:
        template = self._get_template_path("FM-EPS-22")
        if not template:
            raise FileNotFoundError("FM-EPS-22 template not found")

        doc = pymupdf.open(template)
        page = doc[0]

        def _d(v):
            if v is None: return "-"
            s = str(v).strip()
            return "-" if (not s or s.lower() in ["nan", "none", "null", "undefined"]) else s

        # 1. Top Header (Rev.06 updated underlines: y=121.56, Request No x=356.8..417.9, Date x=481.5..546.7)
        self._insert_text(page, 360, 119.8, data.get("request_no", ""), size=11.5, bold=True, max_w=56)
        self._insert_text(page, 485, 119.8, self._format_date_dmy(data.get("date", "")), size=11.0, bold=True, max_w=60)

        # 2. General & Equipment Metadata (4 rows, updated Rev.06 exact underline coordinates)
        cust = _d(data.get("customer"))
        plant = _d(data.get("plant"))
        contact_person = _d(data.get("contact_person") or data.get("sr_contact_person"))
        contact_no = _d(data.get("contact_no") or data.get("sr_contact_no"))
        self._insert_text(page, 88, 162.5, cust, size=10.0, bold=True, max_w=75)
        self._insert_text(page, 209, 162.5, plant, size=10.5, bold=True, max_w=54)
        self._insert_text(page, 321, 162.5, contact_person, size=10.5, bold=True, max_w=87)
        self._insert_text(page, 448, 162.5, contact_no, size=10.5, bold=True, max_w=88)

        # Row 2: Pump brand | Model | Serial no. | Pump code (y=180.0 -> baseline 178.2)
        self._insert_text(page, 104, 178.2, _d(data.get("pump_brand")), size=10.5, bold=True, max_w=61)
        self._insert_text(page, 209, 178.2, _d(data.get("pump_model")), size=10.5, bold=True, max_w=53)
        self._insert_text(page, 316, 178.2, _d(data.get("serial_no")), size=10.5, bold=True, max_w=96)
        self._insert_text(page, 470, 178.2, _d(data.get("pump_code")), size=10.5, bold=True, max_w=69)

        # Row 3: Motor brand | KW | RPM | Max. amp (y=194.76 -> baseline 193.0)
        self._insert_text(page, 104, 193.0, _d(data.get("motor_brand")), size=10.5, bold=True, max_w=60)
        self._insert_text(page, 209, 193.0, _d(data.get("motor_kw")), size=10.5, bold=True, max_w=55)
        self._insert_text(page, 308, 193.0, _d(data.get("motor_rpm")), size=10.5, bold=True, max_w=93)
        self._insert_text(page, 470, 193.0, _d(data.get("motor_max_amp")), size=10.5, bold=True, max_w=70)

        # Row 4: Gear | Ratio | Model | Serial no. (y=208.67 -> baseline 207.0)
        self._insert_text(page, 80, 207.0, _d(data.get("gear_brand") or data.get("gear")), size=10.5, bold=True, max_w=52)
        self._insert_text(page, 209, 207.0, _d(data.get("gear_ratio")), size=10.5, bold=True, max_w=52)
        self._insert_text(page, 307, 207.0, _d(data.get("gear_model")), size=10.5, bold=True, max_w=94)
        self._insert_text(page, 471, 207.0, _d(data.get("gear_serial")), size=10.5, bold=True, max_w=71)

        # 3. Service Subject Checkboxes (updated Rev.06 exact rect centers)
        subj = str(data.get("service_subject", "")).lower()
        cr_subjs = data.get("cr_subjects")
        if isinstance(cr_subjs, list) and len(cr_subjs) > 0:
            subjs_list = [str(s).lower() for s in cr_subjs]
        else:
            subjs_list = [str(s).lower() for s in data.get("service_subjects", [])]
        is_start = "start" in subj or any("start" in s for s in subjs_list)
        is_align = "align" in subj or any("align" in s for s in subjs_list)
        is_pm = "pm" in subj or any("pm" in s for s in subjs_list)

        if is_start:
            self._insert_tick(page, 198.7, 221.6)
        else:
            self._insert_dash(page, 198.7, 221.6)

        if is_align:
            self._insert_tick(page, 343.1, 221.6)
        else:
            self._insert_dash(page, 343.1, 221.6)

        if is_pm:
            self._insert_tick(page, 436.8, 223.4)
        else:
            self._insert_dash(page, 436.8, 223.4)

        # 4. Visual Check Items (8 rows, updated Rev.06 exact column & row centers)
        vis_ticks_x = {"normal": 280.25, "adjusted": 310.74, "service": 341.23}
        y_centers = [273.8, 285.9, 298.1, 310.2, 322.3, 334.4, 346.5, 358.7]
        checklist = data.get("visual_checklist", [])
        for i, cy in enumerate(y_centers):
            y_txt = cy + 3.0
            item_data = checklist[i] if i < len(checklist) else {}
            status = str(item_data.get("status", "")).lower().strip()
            if status in vis_ticks_x:
                self._insert_tick(page, vis_ticks_x[status], cy)
            else:
                for sx in vis_ticks_x.values():
                    self._insert_centered_text(page, sx, y_txt, "-", size=8.5)

            # Remark column (x=356.47..447.94, cx=402.2)
            rem_val = _d(item_data.get("remark"))
            if rem_val == "-":
                self._insert_centered_text(page, 402.2, y_txt, "-", size=8.5)
            else:
                self._insert_text(page, 359, y_txt, rem_val, size=9.5, bold=True, max_w=86)

            # Note column (x=447.94..546.24, cx=497.1)
            note_val = _d(item_data.get("note"))
            if note_val == "-":
                self._insert_centered_text(page, 497.1, y_txt, "-", size=8.5)
            else:
                self._insert_text(page, 450, y_txt, note_val, size=9.5, bold=True, max_w=93)

        # 5. Alignment Check & Reset (updated Rev.06: Parallel, Angular, DBSE)
        al = data.get("alignment", {})
        if not isinstance(al, dict): al = {}
        al_cols_cx = [90.1, 121.2, 153.8, 185.8]  # 0, 90, 180, 270

        # Check: Parallel (y=509.0), Angular (y=522.0), DBSE (y=534.8)
        c_rad = al.get("check_radial", {})
        if not isinstance(c_rad, dict): c_rad = {}
        c_x = al.get("check_x", {})
        if not isinstance(c_x, dict): c_x = {}
        for idx, deg in enumerate(["0", "90", "180", "270"]):
            self._insert_centered_text(page, al_cols_cx[idx], 509.0, _d(c_rad.get(deg)), size=9.5, bold=True)
            self._insert_centered_text(page, al_cols_cx[idx], 522.0, _d(c_x.get(deg)), size=9.5, bold=True)
        self._insert_centered_text(page, 138.7, 534.8, _d(al.get("check_dbse")), size=9.5, bold=True)

        # Reset: Parallel (y=573.3), Angular (y=586.2), DBSE (y=599.0)
        r_rad = al.get("reset_radial", {})
        if not isinstance(r_rad, dict): r_rad = {}
        r_x = al.get("reset_x", {})
        if not isinstance(r_x, dict): r_x = {}
        for idx, deg in enumerate(["0", "90", "180", "270"]):
            self._insert_centered_text(page, al_cols_cx[idx], 573.3, _d(r_rad.get(deg)), size=9.5, bold=True)
            self._insert_centered_text(page, al_cols_cx[idx], 586.2, _d(r_x.get(deg)), size=9.5, bold=True)
        self._insert_centered_text(page, 138.7, 599.0, _d(al.get("reset_dbse")), size=9.5, bold=True)

        dial_sv = _d(al.get("sv_gauge"))
        self._insert_text(page, 164.0, 612.2, dial_sv, size=9.0, bold=True, max_w=36)

        # Alignment Note lines (4 lines: y=627.94, 640.78, 653.62, 666.46)
        al_note = str(al.get("note", "")).strip()
        if al_note and al_note.lower() not in ["-", "nan", "none"]:
            note_lines = self._wrap_text_px(al_note, max_w=146.0, size=8.5, bold=False, first_max_w=130.0)
            for l_idx, line_txt in enumerate(note_lines[:4]):
                self._insert_text(page, 68 if l_idx == 0 else 52, 625.8 + (l_idx * 12.84), line_txt, size=8.5, max_w=132 if l_idx == 0 else 148)
        else:
            self._insert_text(page, 68, 625.8, "-", size=8.5)

        # 6. Vibration & Bearing Temp Table (updated Rev.06 exact column centers)
        vib = data.get("vibration", {})
        if not isinstance(vib, dict): vib = {}
        vib_cols_cx = [280.25, 310.74, 341.23, 371.71, 402.19, 432.69, 472.76, 521.92]  # DE H,V,A, NDE H,V,A, Temp DE, NDE
        machine_y = {"pump": 560.3, "motor": 573.2, "gear": 586.1}
        for m_key, y_val in machine_y.items():
            m_data = vib.get(m_key, {})
            if not isinstance(m_data, dict): m_data = {}
            vals = [
                _d(m_data.get("dh")), _d(m_data.get("dv")), _d(m_data.get("da")),
                _d(m_data.get("nh")), _d(m_data.get("nv")), _d(m_data.get("na")),
                _d(m_data.get("t_de")), _d(m_data.get("t_nde"))
            ]
            for c_idx, val in enumerate(vals):
                self._insert_centered_text(page, vib_cols_cx[c_idx], y_val, val, size=9.5, bold=True)

        meter_sv = _d(vib.get("meter_sv"))
        therm_sv = _d(vib.get("thermometer_sv"))
        if meter_sv != "-" or therm_sv != "-":
            if meter_sv != "-":
                page.add_redact_annot(pymupdf.Rect(416.5, 512.5, 430.5, 522.5), fill=(1, 1, 1))
            if therm_sv != "-":
                page.add_redact_annot(pymupdf.Rect(529.8, 525.0, 543.5, 534.0), fill=(1, 1, 1))
            page.apply_redactions()
            if meter_sv != "-":
                self._insert_text(page, 417.5, 520.2, meter_sv, size=8.0, bold=True, max_w=29)
            if therm_sv != "-":
                self._insert_text(page, 530.5, 532.0, therm_sv, size=7.2, bold=True, max_w=16)

        # 7. Operation Condition (updated Rev.06 exact cell centers, right of U/V/W labels)
        op = data.get("operation", {})
        if not isinstance(op, dict): op = {}
        op_cx = [407.5, 438.0, 470.0]  # U, V, W
        # Insulation
        self._insert_centered_text(page, op_cx[0], 624.5, _d(op.get("ins_u")), size=9.5, bold=True)
        self._insert_centered_text(page, op_cx[1], 624.5, _d(op.get("ins_v")), size=9.5, bold=True)
        self._insert_centered_text(page, op_cx[2], 624.5, _d(op.get("ins_w")), size=9.5, bold=True)
        # Current
        self._insert_centered_text(page, op_cx[0], 637.4, _d(op.get("cur_u")), size=9.5, bold=True)
        self._insert_centered_text(page, op_cx[1], 637.4, _d(op.get("cur_v")), size=9.5, bold=True)
        self._insert_centered_text(page, op_cx[2], 637.4, _d(op.get("cur_w")), size=9.5, bold=True)
        # Voltage
        self._insert_centered_text(page, op_cx[0], 650.2, _d(op.get("vol_uv")), size=9.5, bold=True)
        self._insert_centered_text(page, op_cx[1], 650.2, _d(op.get("vol_uw")), size=9.5, bold=True)
        self._insert_centered_text(page, op_cx[2], 650.2, _d(op.get("vol_vw")), size=9.5, bold=True)
        # Speed (merged x=386.95..481.18 -> cx=434.1)
        self._insert_centered_text(page, 434.1, 663.1, _d(op.get("speed")), size=9.5, bold=True)

        # 8. Recommendation (4 lines: y=704.50, 718.06, 731.62, 743.02)
        rec_txt = str(data.get("recommendation", "")).strip()
        rec_ys = [702.5, 716.0, 729.6, 741.0]
        if rec_txt and rec_txt.lower() not in ["-", "nan", "none"]:
            rec_lines = self._wrap_text_px(rec_txt, max_w=490.0, size=10.5, bold=True)
            for r_idx, r_line in enumerate(rec_lines[:4]):
                self._insert_text(page, 52, rec_ys[r_idx], r_line, size=10.5, bold=True, max_w=492)
        else:
            self._insert_text(page, 52, rec_ys[0], "-", size=9.5)

        # 9. Signatures & Serviced Time (updated Rev.06: Technician prints Name only, Customer keeps signature pad)
        tech_name_22 = str(data.get("serviced_by") or data.get("tech_name") or data.get("techSignerName") or "").strip()
        if tech_name_22 in ["-", "nan", "none", "None"]: tech_name_22 = ""
        self._insert_centered_text(page, 154.3, 766.5, tech_name_22 or "-", size=10.5, bold=True)

        self._insert_centered_text(page, 154.3, 780.5, self._format_date_dmy(data.get("serviced_date", data.get("date", "-"))), size=10.0, bold=True)

        # Serviced Time: Start & Finished (x=265.0..386.5)
        self._insert_text(page, 300, 766.5, data.get("time_start", "-"), size=10.0, bold=True, max_w=84)
        self._insert_text(page, 300, 780.5, data.get("time_finished", "-"), size=10.0, bold=True, max_w=84)

        # Customer Box (x=447.9..549.5 -> cx=498.7)
        cust_name_val = str(data.get("customer_signer_name") or data.get("cust_name") or data.get("custSignerName") or data.get("contact_person") or data.get("sr_contact_person") or "").strip()
        if cust_name_val in ["-", "nan", "none", "None"]: cust_name_val = ""

        cust_sig = data.get("sign_customer") or data.get("signature_customer") or data.get("sig_customer")
        if cust_sig:
            self._insert_signature(page, (452, 757, 548, 770), cust_sig)
        elif cust_name_val:
            self._insert_centered_text(page, 498.7, 766.5, cust_name_val, size=10.5, bold=True)

        cust_dt = data.get("customer_sign_datetime")
        if not cust_dt:
            s_d = self._format_date_dmy(data.get("serviced_date") or data.get("date") or "")
            t_f = data.get("time_finished", "-")
            cust_dt = f"{s_d} {t_f}".strip()
        else:
            parts = cust_dt.split()
            if len(parts) >= 1:
                parts[0] = self._format_date_dmy(parts[0])
                cust_dt = " ".join(parts)
        if cust_dt and cust_dt != "-":
            self._insert_centered_text(page, 498.7, 780.5, cust_dt, size=9.5, bold=True)

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        doc.save(output_path)
        doc.close()
        return output_path

    # =========================================================================
    # FM-EPS-23: SERVICE REPORT (REV.05, 04/01/70)
    # =========================================================================
    def fill_fm_eps_23(self, data: Dict[str, Any], output_path: str) -> str:
        template = self._get_template_path("FM-EPS-23")
        if not template:
            raise FileNotFoundError("FM-EPS-23 template not found")

        doc = pymupdf.open(template)
        page = doc[0]

        def _dash(val: Any) -> str:
            if val is None:
                return "-"
            s = str(val).strip()
            if not s or s.lower() in ["nan", "none", "null", "undefined"]:
                return "-"
            return s

        # Redact the pre-printed "-" next to Tel.: if we have a phone number to write
        contact_no = _dash(data.get("contact_no") or data.get("sr_contact_no"))
        if contact_no != "-":
            page.add_redact_annot(pymupdf.Rect(442.0, 166.5, 449.0, 178.5), fill=(1, 1, 1))
            page.apply_redactions()

        # Header fields (Rev.05 underlines: y=130.94, Request No x=309..409, Date x=478.8..546.2)
        self._insert_text(page, 312, 129.0, _dash(data.get("request_no")), size=12, bold=True, max_w=95)
        raw_d = data.get("date") or data.get("serviced_date")
        d_str = self._format_date_dmy(raw_d) if raw_d else "-"
        self._insert_text(page, 481, 129.0, d_str, size=11, bold=True, max_w=64)

        # Equipment Info Row 1 (Underline y=179.55 -> baseline 177.5)
        cust = _dash(data.get("customer"))
        plant = _dash(data.get("plant"))
        contact_person = _dash(data.get("contact_person") or data.get("sr_contact_person"))
        self._insert_text(page, 61, 177.5, cust, size=10.5, bold=True, max_w=103)
        self._insert_text(page, 187, 177.5, plant, size=10.5, bold=True, max_w=83)
        self._insert_text(page, 322, 177.5, contact_person, size=10.5, bold=True, max_w=86)
        if contact_no != "-":
            self._insert_text(page, 444, 177.5, contact_no, size=10.5, bold=True, max_w=101)

        # Row 2 (Underline y=194.23 -> baseline 192.3)
        self._insert_text(page, 67, 192.3, _dash(data.get("pump_brand")), size=10.5, bold=True, max_w=96)
        self._insert_text(page, 192, 192.3, _dash(data.get("pump_model")), size=10.5, bold=True, max_w=78)
        self._insert_text(page, 306, 192.3, _dash(data.get("serial_no")), size=10.5, bold=True, max_w=103)
        self._insert_text(page, 466, 192.3, _dash(data.get("pump_code")), size=10.5, bold=True, max_w=79)

        # Row 3 (Underline y=208.92 -> baseline 207.2)
        self._insert_text(page, 68, 207.2, _dash(data.get("motor_brand")), size=10.5, bold=True, max_w=95)
        self._insert_text(page, 188, 207.2, _dash(data.get("motor_kw")), size=10.5, bold=True, max_w=82)
        self._insert_text(page, 297, 207.2, _dash(data.get("motor_rpm")), size=10.5, bold=True, max_w=114)
        self._insert_text(page, 464, 207.2, _dash(data.get("motor_max_amp")), size=10.5, bold=True, max_w=82)

        # Row 4 (Underline y=223.60 -> baseline 221.5)
        gear_brand = _dash(data.get("gear_brand") or data.get("gear"))
        self._insert_text(page, 51, 221.5, gear_brand, size=10.5, bold=True, max_w=100)
        self._insert_text(page, 190, 221.5, _dash(data.get("gear_ratio")), size=10.5, bold=True, max_w=80)
        self._insert_text(page, 297, 221.5, _dash(data.get("gear_model")), size=10.5, bold=True, max_w=112)
        self._insert_text(page, 461, 221.5, _dash(data.get("gear_serial")), size=10.5, bold=True, max_w=86)

        # Problem / Symptoms (Rev.05: 4 text rows: Pump, Motor, Coupling, Etc. at x=165..577)
        # Fallback: convert legacy problem_ticks into text if new free-text fields are empty
        legacy_ticks = data.get("problem_ticks", []) or []
        pump_map = {
            "seal_leak": "Seal รั่ว",
            "pump_noise": "เสียงดังผิดปกติ",
            "pump_heat": "ร้อนผิดปกติ",
            "pressure_drop": "Pressure drop",
            "flow_drop": "Flow ไม่ได้ตาม Spec.",
            "misalignment": "Misalignment"
        }
        motor_map = {"motor_noise": "เสียงดังผิดปกติ", "motor_heat": "ร้อนผิดปกติ"}
        coup_map = {"gear_ring_broken": "Gear ring แตก/ชำรุด", "hub_flange_damage": "Hub/Coupling Flange ชำรุด"}

        prob_pump = str(data.get("problem_pump") or "").strip()
        if not prob_pump:
            prob_pump = ", ".join(pump_map[k] for k in legacy_ticks if k in pump_map)
        prob_motor = str(data.get("problem_motor") or "").strip()
        if not prob_motor:
            prob_motor = ", ".join(motor_map[k] for k in legacy_ticks if k in motor_map)
        prob_coupling = str(data.get("problem_coupling") or "").strip()
        if not prob_coupling:
            prob_coupling = ", ".join(coup_map[k] for k in legacy_ticks if k in coup_map)
        prob_etc = str(data.get("problem_etc") or "").strip()

        self._insert_text(page, 170, 245.5, _dash(prob_pump), size=10.5, bold=True, max_w=402)
        self._insert_text(page, 170, 262.2, _dash(prob_motor), size=10.5, bold=True, max_w=402)
        self._insert_text(page, 170, 278.9, _dash(prob_coupling), size=10.5, bold=True, max_w=402)
        self._insert_text(page, 170, 295.5, _dash(prob_etc), size=10.5, bold=True, max_w=402)

        # Cause & Investigation (Rev.05: 7 full-width lines, Thai word-boundary wrapped)
        cause_text = data.get("cause", "")
        cause_y = [312.5, 329.2, 345.9, 362.5, 379.2, 396.5, 413.8]
        if cause_text and str(cause_text).strip() not in ["-", "nan", "none"]:
            c_lines = self._wrap_text_px(cause_text, max_w=480.0, size=10.5, bold=True)
            for i, line in enumerate(c_lines[:7]):
                self._insert_text(page, 90, cause_y[i], line, size=10.5, bold=True, max_w=482)
        else:
            self._insert_text(page, 90, cause_y[0], "-", size=10.5, bold=True)

        # Repairing (Rev.05: 7 full-width lines, Thai word-boundary wrapped)
        repair_text = data.get("repairing", "")
        rep_y = [430.5, 447.2, 463.9, 480.6, 497.2, 513.9, 531.2]
        if repair_text and str(repair_text).strip() not in ["-", "nan", "none"]:
            r_lines = self._wrap_text_px(repair_text, max_w=480.0, size=10.5, bold=True)
            for i, line in enumerate(r_lines[:7]):
                self._insert_text(page, 90, rep_y[i], line, size=10.5, bold=True, max_w=482)
        else:
            self._insert_text(page, 90, rep_y[0], "-", size=10.5, bold=True)

        # Prevention Checkboxes (Rev.05 exact rect centers: cx=155.53)
        prev = data.get("prevention_ticks", [])
        prev_checks = [
            ("no_run_dry", 155.53, 540.86),
            ("every_time_pump_motor_removed", 155.53, 558.25),
            ("alignment_3_months", 155.53, 574.69),
            ("oil_change_schedule", 155.53, 591.63),
            ("other", 155.53, 608.07)
        ]
        for pr_key, pr_x, pr_y in prev_checks:
            if pr_key == "every_time_pump_motor_removed":
                if "every_time_pump_motor_removed" in prev or "alignment_training" in prev:
                    self._insert_tick(page, pr_x, pr_y)
                else:
                    self._insert_dash(page, pr_x, pr_y)
            elif pr_key == "other":
                if "other" in prev or data.get("prevention_other"):
                    self._insert_tick(page, pr_x, pr_y)
                    p_other = data.get("prevention_other", "")
                    if p_other and p_other != "-":
                        po_lines = self._wrap_text_px(p_other, max_w=404.0, size=10.0, bold=True, first_max_w=376.0)
                        if len(po_lines) > 0: self._insert_text(page, 196, 615.5, po_lines[0], size=10.0, bold=True, max_w=378)
                        if len(po_lines) > 1: self._insert_text(page, 168, 632.0, po_lines[1], size=10.0, bold=True, max_w=406)
                        if len(po_lines) > 2: self._insert_text(page, 168, 648.7, po_lines[2], size=10.0, bold=True, max_w=406)
                    else:
                        self._insert_text(page, 196, 615.5, "-", size=8.5)
                else:
                    self._insert_dash(page, pr_x, pr_y)
                    self._insert_text(page, 196, 615.5, "-", size=8.5)
            else:
                if pr_key in prev:
                    self._insert_tick(page, pr_x, pr_y)
                else:
                    self._insert_dash(page, pr_x, pr_y)

        # Test Results Checkboxes (Rev.05 exact rect centers: cx=155.53; detail lines x=235..434)
        test_res = data.get("test_result", "")
        test_details = data.get("test_result_details", {})
        test_items = [
            ("test_run", 155.53, 681.09, 236, 688.0, data.get("test_run_detail") or test_details.get("test_run"), 198),
            ("no_test_run", 155.53, 698.18, 236, 704.7, data.get("no_test_run_detail") or test_details.get("no_test_run"), 198),
            ("service_again", 155.53, 714.47, 236, 721.4, data.get("service_again_detail") or test_details.get("service_again"), 198),
            ("return_shop", 155.53, 731.12, 236, 738.0, data.get("return_shop_detail") or test_details.get("return_shop"), 198),
            ("other", 155.53, 747.84, 236, 754.7, data.get("test_other_detail") or test_details.get("other"), 198)
        ]
        for t_key, t_x, t_y, txt_x, txt_y, detail_val, max_w in test_items:
            is_checked = (test_res == t_key) or (t_key in test_details) or (t_key == "other" and bool(data.get("test_other_detail")))
            if is_checked:
                self._insert_tick(page, t_x, t_y)
                self._insert_text(page, txt_x, txt_y, _dash(detail_val), size=9.0, bold=True, max_w=max_w)
            else:
                self._insert_dash(page, t_x, t_y)
                self._insert_text(page, txt_x, txt_y, "-", size=8.5, max_w=max_w)

        # Signatures & Timing Table (Rev.05: Technician prints Name only, Customer keeps signature pad)
        tech_name_val = str(data.get("serviced_by") or data.get("tech_name") or data.get("techSignerName") or "").strip()
        if tech_name_val in ["-", "nan", "none", "None"]: tech_name_val = ""
        if tech_name_val:
            self._insert_centered_text(page, 155.8, 791.5, tech_name_val, size=10.5, bold=True)
        else:
            self._insert_centered_text(page, 155.8, 791.5, "-", size=9.5)

        raw_sd = data.get("serviced_date") or data.get("date")
        s_date = self._format_date_dmy(raw_sd) if raw_sd else "-"
        self._insert_centered_text(page, 155.8, 806.2, s_date, size=10.0, bold=True)

        # Serviced Time (Start & Finished)
        self._insert_text(page, 305, 791.5, _dash(data.get("time_start")), size=10.0, bold=True, max_w=100)
        self._insert_text(page, 312, 806.2, _dash(data.get("time_finished")), size=10.0, bold=True, max_w=93)

        # Customer Sign Box (x=478.8..577.0 -> cx=527.9)
        cust_name_val = str(data.get("customer_signer_name") or data.get("cust_name") or data.get("custSignerName") or data.get("contact_person") or data.get("sr_contact_person") or data.get("sat_contact_person") or "").strip()
        if cust_name_val in ["-", "nan", "none", "None"]: cust_name_val = ""

        cust_sig = data.get("sign_customer") or data.get("signature_customer") or data.get("sig_customer")
        if cust_sig:
            self._insert_signature(page, (482, 781, 574, 794.5), cust_sig)
        elif cust_name_val:
            self._insert_centered_text(page, 527.9, 791.5, cust_name_val, size=10.5, bold=True)
        else:
            self._insert_centered_text(page, 527.9, 791.5, "-", size=9.5)

        raw_cd = data.get("customer_sign_date") or data.get("serviced_date") or data.get("date")
        c_date = self._format_date_dmy(raw_cd) if raw_cd else "-"
        self._insert_centered_text(page, 527.9, 806.2, c_date, size=10.0, bold=True)

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        doc.save(output_path)
        doc.close()
        return output_path
    # =========================================================================
    # FM-EPS-25: SPARE PARTS REPLACEMENT (REV.07, 04/01/70)
    # =========================================================================
    def fill_fm_eps_25(self, data: Dict[str, Any], output_path: str) -> str:
        template = self._get_template_path("FM-EPS-25")
        if not template:
            raise FileNotFoundError("FM-EPS-25 template not found")

        parts = data.get("parts", [])

        def _clean(v: Any) -> str:
            if v is None:
                return ""
            s = str(v).strip()
            return "" if s.lower() in ["nan", "none", "null", "undefined", "-"] else s

        # Use unified Thai word-boundary pixel wrapper (never splits Thai words mid-word)
        def _wrap_px(text_val: str, max_w: float, size: float, bold: bool = False) -> List[str]:
            return self._wrap_text_px(text_val, max_w=max_w, size=size, bold=bold)

        # Dynamic row layout: keep font size constant (9.5pt), ALWAYS preserve 16 rows per page like the template,
        # and expand smoothly into the unused ~95pt bottom whitespace (shifting the bottom report/signature block down
        # as crisp vectors from the template) whenever wrapped rows need extra height!
        TABLE_TOP = 210.22
        TABLE_BOTTOM_BASE = 490.64
        TABLE_MAX_H_BASE = TABLE_BOTTOM_BASE - TABLE_TOP  # 280.42 pt (16 * 17.526)
        MAX_BOTTOM_SHIFT = 92.0  # Safe shift above footer (692 + 92 = 784 < footer at 792.8)
        TABLE_MAX_H_EXPANDED = TABLE_MAX_H_BASE + MAX_BOTTOM_SHIFT  # 372.42 pt
        BASE_ROW_H = 17.526
        LINE_STEP = 11.2
        TARGET_ROWS_PER_PAGE = 16
        COL_XS = [50.36, 78.96, 223.74, 287.31, 315.91, 513.32, 541.92]

        prepared_rows = []
        for idx, p in enumerate(parts):
            desc = _clean(p.get("description") or p.get("part_name") or p.get("part_no"))
            # Leave ขนาดรุ่น blank unless explicitly entered (do NOT fall back to BOM part_no)
            size_model = _clean(p.get("size_model") or p.get("size"))
            qty = str(p.get("qty", "1")).strip() or "1"
            cause_txt = _clean(p.get("cause") or p.get("symptom") or p.get("reason") or p.get("remark"))
            nr_val = _clean(p.get("nr_status") or p.get("nr")).upper()
            if nr_val not in ["N", "R", "N/R"]:
                nr_val = "-"

            desc_lines = _wrap_px(desc, max_w=138.0, size=9.5, bold=True) or ["-"]
            size_lines = _wrap_px(size_model, max_w=56.0, size=9.0, bold=False) or ["-"]
            cause_lines = _wrap_px(cause_txt, max_w=190.0, size=9.5, bold=False) or ["-"]

            n_lines = max(1, len(desc_lines), len(size_lines), len(cause_lines))
            row_h = BASE_ROW_H if n_lines == 1 else (BASE_ROW_H + (n_lines - 1) * LINE_STEP)
            prepared_rows.append({
                "item_no": str(idx + 1),
                "desc_lines": desc_lines,
                "size_lines": size_lines,
                "qty": qty,
                "cause_lines": cause_lines,
                "nr_val": nr_val,
                "n_lines": n_lines,
                "row_h": row_h
            })

        # Paginate prepared rows cleanly up to 16 rows or expanded table height (372.42 pt)
        pages_rows: List[List[Dict[str, Any]]] = []
        cur_page_rows: List[Dict[str, Any]] = []
        cur_h = 0.0
        for row in prepared_rows:
            if cur_page_rows and (len(cur_page_rows) >= TARGET_ROWS_PER_PAGE or (cur_h + row["row_h"] > TABLE_MAX_H_EXPANDED + 0.5)):
                pages_rows.append(cur_page_rows)
                cur_page_rows = [row]
                cur_h = row["row_h"]
            else:
                cur_page_rows.append(row)
                cur_h += row["row_h"]
        if cur_page_rows or not pages_rows:
            pages_rows.append(cur_page_rows)

        total_pages = len(pages_rows)

        doc = pymupdf.open()
        template_doc = pymupdf.open(template)
        for _ in range(total_pages):
            doc.insert_pdf(template_doc, from_page=0, to_page=0)

        # Header fields (Rev.07: CUSTOMER, JOB No., PRODUCT, MODEL, Serial No.)
        req_no = _clean(data.get("request_no") or data.get("ticket_no"))
        cust = _clean(data.get("parts_customer") or data.get("customer"))
        job_no = _clean(data.get("parts_job_no") or data.get("job_no"))
        # PRODUCT = Pump Brand (prefer explicit custom brand -> pump_brand -> parts_brand -> brand)
        raw_pb_custom = _clean(data.get("parts_brand_custom"))
        raw_pb_pump = _clean(data.get("pump_brand") or data.get("brand"))
        raw_pb_sel = _clean(data.get("parts_brand"))
        if raw_pb_custom:
            p_brand = raw_pb_custom
        elif raw_pb_pump and raw_pb_pump.upper() != "OTHER":
            p_brand = raw_pb_pump
        elif raw_pb_sel and raw_pb_sel.upper() != "OTHER":
            p_brand = raw_pb_sel
        else:
            p_brand = ""
        p_model = _clean(data.get("parts_sheet_model") or data.get("sheet_model") or data.get("pump_model") or data.get("parts_model_input"))
        p_serial = _clean(data.get("parts_sheet_serial") or data.get("sheet_serial") or data.get("serial_no"))

        # Bottom reports & sign-offs (Rev.07: Incoming Check vs Final Check)
        inc_report = _clean(data.get("parts_incoming_report") or data.get("test_pump_note") or data.get("parts_note"))
        fin_report = _clean(data.get("parts_final_report"))

        inc_req = _clean(data.get("parts_incoming_req_no") or req_no)
        fin_req = _clean(data.get("parts_final_req_no"))

        inc_tech = _clean(data.get("parts_incoming_tech") or data.get("receiver_name") or data.get("serviced_by"))
        inc_date = self._format_date_dmy(data.get("parts_incoming_date") or data.get("receive_date") or data.get("parts_sheet_date") or data.get("date") or "")
        inc_approve = _clean(data.get("parts_incoming_approve"))
        inc_approve_date = self._format_date_dmy(data.get("parts_incoming_approve_date") or "")

        fin_tech = _clean(data.get("parts_final_tech"))
        fin_date = self._format_date_dmy(data.get("parts_final_date") or "")
        fin_approve = _clean(data.get("parts_final_approve"))
        fin_approve_date = self._format_date_dmy(data.get("parts_final_approve_date") or "")

        for page_idx in range(total_pages):
            page = doc[page_idx]
            page_rows = pages_rows[page_idx]
            has_multiline = any(r["n_lines"] > 1 for r in page_rows)

            # Calculate how much downward shift is needed so ALL 16 rows fit cleanly without empty bottom gap!
            filled_h = sum(r["row_h"] for r in page_rows)
            empty_rows_needed = max(0, TARGET_ROWS_PER_PAGE - len(page_rows))
            desired_total_h = filled_h + (empty_rows_needed * BASE_ROW_H)
            shift_y = 0.0
            if has_multiline and desired_total_h > TABLE_MAX_H_BASE + 0.5:
                shift_y = min(MAX_BOTTOM_SHIFT, desired_total_h - TABLE_MAX_H_BASE)
            TABLE_BOTTOM = TABLE_BOTTOM_BASE + shift_y

            # 0. Redact Page placeholder dots (and date placeholders if no shift; if shifted, we restamp bottom cleanly!)
            page.add_redact_annot(pymupdf.Rect(520.0, 21.0, 548.0, 36.5), fill=(1, 1, 1))
            if shift_y > 0.5:
                # White-out original table + original bottom block so we can expand table & restamp crisp vector bottom block
                page.add_redact_annot(pymupdf.Rect(0.0, TABLE_TOP + 0.3, page.rect.width, 694.0 + shift_y), fill=(1, 1, 1))
                page.apply_redactions()
                # Stamp authentic vector bottom block (y=503..693) shifted smoothly down by shift_y!
                src_clip = pymupdf.Rect(0.0, 503.0, page.rect.width, 693.0)
                dst_rect = pymupdf.Rect(0.0, 503.0 + shift_y, page.rect.width, 693.0 + shift_y)
                page.show_pdf_page(dst_rect, template_doc, 0, clip=src_clip)
            else:
                if inc_date:
                    page.add_redact_annot(pymupdf.Rect(142.0, 620.5, 210.0, 637.5), fill=(1, 1, 1))
                if inc_approve_date:
                    page.add_redact_annot(pymupdf.Rect(142.0, 655.5, 210.0, 672.5), fill=(1, 1, 1))
                if fin_date:
                    page.add_redact_annot(pymupdf.Rect(427.0, 620.5, 496.0, 637.5), fill=(1, 1, 1))
                if fin_approve_date:
                    page.add_redact_annot(pymupdf.Rect(427.0, 655.5, 496.0, 672.5), fill=(1, 1, 1))
                page.apply_redactions()

            # If shifted, cleanly mask date placeholder underscores on the newly stamped bottom section
            if shift_y > 0.5:
                if inc_date:
                    page.draw_rect(pymupdf.Rect(142.0, 620.5 + shift_y, 210.0, 637.5 + shift_y), color=None, fill=(1, 1, 1))
                if inc_approve_date:
                    page.draw_rect(pymupdf.Rect(142.0, 655.5 + shift_y, 210.0, 672.5 + shift_y), color=None, fill=(1, 1, 1))
                if fin_date:
                    page.draw_rect(pymupdf.Rect(427.0, 620.5 + shift_y, 496.0, 637.5 + shift_y), color=None, fill=(1, 1, 1))
                if fin_approve_date:
                    page.draw_rect(pymupdf.Rect(427.0, 655.5 + shift_y, 496.0, 672.5 + shift_y), color=None, fill=(1, 1, 1))

            # Redraw crisp underlines where date placeholders were masked
            if inc_date:
                page.draw_line(pymupdf.Point(143.0, 634.5 + shift_y), pymupdf.Point(208.0, 634.5 + shift_y), color=(0.0, 0.0, 0.0), width=0.5)
            if inc_approve_date:
                page.draw_line(pymupdf.Point(143.0, 669.5 + shift_y), pymupdf.Point(208.0, 669.5 + shift_y), color=(0.0, 0.0, 0.0), width=0.5)
            if fin_date:
                page.draw_line(pymupdf.Point(428.0, 634.5 + shift_y), pymupdf.Point(493.0, 634.5 + shift_y), color=(0.0, 0.0, 0.0), width=0.5)
            if fin_approve_date:
                page.draw_line(pymupdf.Point(428.0, 669.5 + shift_y), pymupdf.Point(493.0, 669.5 + shift_y), color=(0.0, 0.0, 0.0), width=0.5)

            # Page X / Y
            self._insert_text(page, 522, 33.0, f"{page_idx + 1} / {total_pages}", size=9.0, bold=True)

            # 1. Header fields (Rev.07 underlines: y=157.64, y=175.16)
            self._insert_text(page, 126, 155.5, cust or "-", size=10.5, bold=True, max_w=160)
            self._insert_text(page, 407, 155.5, job_no or "-", size=10.5, bold=True, max_w=133)
            self._insert_text(page, 126, 173.0, p_brand or "-", size=10.5, bold=True, max_w=96)
            self._insert_text(page, 290, 173.0, p_model or "-", size=10.5, bold=True, max_w=68)
            self._insert_text(page, 407, 173.0, p_serial or "-", size=10.5, bold=True, max_w=133)

            # 2. Parts Table — dynamically redrawn row heights with CONSTANT readable font size + FULL 16 rows!
            if has_multiline:
                # Cover grid interior with crisp white, then redraw exact column borders + expanded row lines down to TABLE_BOTTOM
                page.draw_rect(
                    pymupdf.Rect(COL_XS[0] + 0.3, TABLE_TOP + 0.3, COL_XS[-1] - 0.3, TABLE_BOTTOM - 0.3),
                    color=None,
                    fill=(1, 1, 1)
                )
                for vx in COL_XS:
                    page.draw_line(pymupdf.Point(vx, TABLE_TOP), pymupdf.Point(vx, TABLE_BOTTOM), color=(0, 0, 0), width=0.65)
                page.draw_line(pymupdf.Point(COL_XS[0], TABLE_TOP), pymupdf.Point(COL_XS[-1], TABLE_TOP), color=(0, 0, 0), width=0.65)
                page.draw_line(pymupdf.Point(COL_XS[0], TABLE_BOTTOM), pymupdf.Point(COL_XS[-1], TABLE_BOTTOM), color=(0, 0, 0), width=0.65)

            y_cursor = TABLE_TOP
            for r_idx, row in enumerate(page_rows):
                rh = row["row_h"]
                y_next = min(TABLE_BOTTOM, y_cursor + rh)
                is_last_row = (r_idx == len(page_rows) - 1)
                if has_multiline and is_last_row and (TABLE_BOTTOM - y_next) < 12.0:
                    y_next = TABLE_BOTTOM
                actual_rh = y_next - y_cursor
                mid_y = y_cursor + (actual_rh / 2.0) + 3.2

                # Col 1: ลำดับ (centered vertically)
                self._insert_centered_text(page, 64.66, mid_y, row["item_no"], size=9.5, bold=True)

                # Col 2: รายการที่เปลี่ยน/ซ่อม (constant 9.5pt, multi-line wrapped)
                d_lines = row["desc_lines"]
                d_start_y = y_cursor + (actual_rh - (len(d_lines) - 1) * LINE_STEP) / 2.0 + 3.2
                for li, ltxt in enumerate(d_lines):
                    self._insert_text(page, 82.5, d_start_y + li * LINE_STEP, ltxt, size=9.5, bold=True)

                # Col 3: ขนาดรุ่น (constant 9.0pt, centered)
                s_lines = row["size_lines"]
                s_start_y = y_cursor + (actual_rh - (len(s_lines) - 1) * LINE_STEP) / 2.0 + 3.0
                for li, ltxt in enumerate(s_lines):
                    self._insert_centered_text(page, 255.52, s_start_y + li * LINE_STEP, ltxt, size=9.0)

                # Col 4: จำนวน (centered vertically)
                self._insert_centered_text(page, 301.61, mid_y, row["qty"], size=9.5, bold=True)

                # Col 5: สาเหตุ/อาการ (constant 9.5pt, multi-line wrapped)
                c_lines = row["cause_lines"]
                c_start_y = y_cursor + (actual_rh - (len(c_lines) - 1) * LINE_STEP) / 2.0 + 3.2
                for li, ltxt in enumerate(c_lines):
                    self._insert_text(page, 319.5, c_start_y + li * LINE_STEP, ltxt, size=9.5)

                # Col 6: N / R (centered vertically)
                self._insert_centered_text(page, 527.62, mid_y, row["nr_val"], size=9.5 if row["nr_val"] != "-" else 9.0, bold=(row["nr_val"] != "-"))

                y_cursor = y_next
                if has_multiline and y_cursor < TABLE_BOTTOM - 0.5:
                    page.draw_line(pymupdf.Point(COL_XS[0], y_cursor), pymupdf.Point(COL_XS[-1], y_cursor), color=(0, 0, 0), width=0.55)

            # Fill remaining vertical height with clean blank rows (aiming for exact 16 total rows!) down to TABLE_BOTTOM
            if has_multiline:
                remaining_h = TABLE_BOTTOM - y_cursor
                if remaining_h > 12.0:
                    target_empty = max(1, TARGET_ROWS_PER_PAGE - len(page_rows))
                    max_fit_empty = max(1, int(remaining_h / 13.5))
                    n_empty = min(target_empty, max_fit_empty) if len(page_rows) < TARGET_ROWS_PER_PAGE else max(1, int(round(remaining_h / BASE_ROW_H)))
                    step_empty = remaining_h / n_empty
                    for ei in range(1, n_empty):
                        ey = y_cursor + ei * step_empty
                        page.draw_line(pymupdf.Point(COL_XS[0], ey), pymupdf.Point(COL_XS[-1], ey), color=(0, 0, 0), width=0.55)

            # 3. Bottom Two Report Boxes (4 lines each: shifted by shift_y)
            rep_ys = [539.5 + shift_y, 557.0 + shift_y, 574.5 + shift_y, 592.0 + shift_y]
            disp_inc = inc_report if inc_report else ("(มีต่อหน้าถัดไป...)" if page_idx < total_pages - 1 else "")
            if disp_inc:
                for idx, nline in enumerate(self._wrap_text_px(disp_inc, max_w=228.0, size=9.5, bold=True)[:4]):
                    self._insert_text(page, 54.0, rep_ys[idx], nline, size=9.5, bold=True, max_w=230)
            if fin_report:
                for idx, nline in enumerate(self._wrap_text_px(fin_report, max_w=245.0, size=9.5, bold=True)[:4]):
                    self._insert_text(page, 291.0, rep_ys[idx], nline, size=9.5, bold=True, max_w=247)

            # 4. Bottom Request No. & Sign-offs (Incoming Left / Final Right, shifted by shift_y)
            if inc_req:
                self._insert_centered_text(page, 173.15, 611.2 + shift_y, inc_req, size=10.0, bold=True)
            if fin_req:
                self._insert_centered_text(page, 407.62, 611.2 + shift_y, fin_req, size=10.0, bold=True)

            # Incoming Check By & Approve By (Left: name cx=86.5, date cx=176.0)
            if inc_tech:
                self._insert_centered_text(page, 86.5, 632.5 + shift_y, inc_tech, size=10.0, bold=True)
            if inc_date:
                self._insert_centered_text(page, 176.0, 632.5 + shift_y, inc_date, size=9.5, bold=True)
            if inc_approve:
                self._insert_centered_text(page, 86.5, 667.5 + shift_y, inc_approve, size=10.0, bold=True)
            if inc_approve_date:
                self._insert_centered_text(page, 176.0, 667.5 + shift_y, inc_approve_date, size=9.5, bold=True)

            # Final Check By & Approve By (Right: name cx=359.5, date cx=461.0)
            if fin_tech:
                self._insert_centered_text(page, 359.5, 632.5 + shift_y, fin_tech, size=10.0, bold=True)
            if fin_date:
                self._insert_centered_text(page, 461.0, 632.5 + shift_y, fin_date, size=9.5, bold=True)
            if fin_approve:
                self._insert_centered_text(page, 359.5, 667.5 + shift_y, fin_approve, size=10.0, bold=True)
            if fin_approve_date:
                self._insert_centered_text(page, 461.0, 667.5 + shift_y, fin_approve_date, size=9.5, bold=True)

        template_doc.close()

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        doc.save(output_path)
        doc.close()
        return output_path

    # =========================================================================
    # FM-EPS-31: INSPECTION REPORT (REV.10, 04/01/70 - EXACT ALIGNMENT TO MASTER)
    # =========================================================================
    def fill_fm_eps_31(self, data: Dict[str, Any], output_path: str) -> str:
        template = self._get_template_path("FM-EPS-31")
        if not template:
            raise FileNotFoundError("FM-EPS-31 template not found")

        doc = pymupdf.open(template)
        page = doc[0]

        def _clean(v: Any) -> str:
            if v is None:
                return ""
            s = str(v).strip()
            return "" if s.lower() in ["nan", "none", "null", "undefined", "-"] else s

        # Prepare dates for Incoming / Final sign-off blocks
        raw_sheet_date = data.get("insp_sheet_date") or data.get("serviced_date") or data.get("date") or ""
        in_tech = _clean(data.get("tech_incoming_name") or data.get("incoming_check_by") or data.get("serviced_by"))
        fi_tech = _clean(data.get("tech_final_name") or data.get("final_check_by"))
        appr_in = _clean(data.get("approve_incoming_name") or data.get("approve_by_incoming"))
        appr_fi = _clean(data.get("approve_final_name") or data.get("approve_by_final"))

        in_tech_date = self._format_date_dmy(data.get("insp_incoming_date") or (raw_sheet_date if in_tech else ""))
        fi_tech_date = self._format_date_dmy(data.get("insp_final_date") or (raw_sheet_date if fi_tech else ""))
        in_appr_date = self._format_date_dmy(data.get("insp_approve_incoming_date") or (raw_sheet_date if appr_in else ""))
        fi_appr_date = self._format_date_dmy(data.get("insp_approve_final_date") or (raw_sheet_date if appr_fi else ""))

        # Cleanly redact date placeholders (___/___/_____) only where we have a date to print
        date_boxes = [
            (in_tech_date, pymupdf.Rect(217.5, 713.0, 271.0, 730.5), 218.0, 269.5, 728.5, 244.0, 726.5),
            (fi_tech_date, pymupdf.Rect(488.5, 713.0, 542.0, 730.5), 489.0, 541.0, 728.5, 515.0, 726.5),
            (in_appr_date, pymupdf.Rect(217.5, 756.5, 271.0, 774.0), 218.0, 269.5, 772.0, 244.0, 770.0),
            (fi_appr_date, pymupdf.Rect(488.5, 756.5, 542.0, 774.0), 489.0, 541.0, 772.0, 515.0, 770.0),
        ]
        need_redact = any(d_val for d_val, *_ in date_boxes)
        if need_redact:
            for d_val, rect, *_ in date_boxes:
                if d_val:
                    page.add_redact_annot(rect, fill=(1, 1, 1))
            page.apply_redactions()
            for d_val, _, lx0, lx1, ly, cx, ty in date_boxes:
                if d_val:
                    page.draw_line(pymupdf.Point(lx0, ly), pymupdf.Point(lx1, ly), color=(0.0, 0.0, 0.0), width=0.5)
                    self._insert_centered_text(page, cx, ty, d_val, size=9.5, bold=True)

        # 1. Header fields (Rev.10: Customer line at y=247.2, Pump Brand/Model/S/N at y=264.8)
        cust = _clean(data.get("customer") or data.get("insp_customer"))
        if cust:
            self._insert_text(page, 110, 247.2, cust, size=11.0, bold=True, max_w=310)

        self._insert_text(page, 120, 264.8, _clean(data.get("pump_brand")), size=10.5, bold=True, max_w=74)
        self._insert_text(page, 232, 264.8, _clean(data.get("pump_model")), size=10.5, bold=True, max_w=92)
        self._insert_text(page, 351, 264.8, _clean(data.get("serial_no")), size=10.5, bold=True, max_w=72)

        # 2. Measurement Table Rows (11 Master Parts / 19 positions)
        # Format: (is_std_anchor, std_y, row_y, part_label, part_y_top, part_y_mid, part_y_bot, pair_lower_idx)
        row_mappings = [
            (True,  334.0, 326.5, "OD ROTOR",            315.12, 330.04, 344.96, 1),    # 0: ROTOR OD - UPPER
            (False, None,  341.4, "OD ROTOR (LOWER)",    315.12, 330.04, 344.96, None), # 1: ROTOR OD - LOWER
            (True,  363.8, 356.3, "ID ROTOR",            344.96, 359.88, 374.80, 3),    # 2: ROTOR ID - UPPER
            (False, None,  371.1, "ID ROTOR (LOWER)",    344.96, 359.88, 374.80, None), # 3: ROTOR ID - LOWER
            (True,  394.0, 386.5, "ROTOR TOOTH LENGTH",  374.80, 389.72, 404.65, None), # 4: ROTOR TOOTH LENGTH
            (True,  423.3, 415.8, "OD IDLER",            404.65, 419.57, 434.49, 6),    # 5: IDLER OD - UPPER
            (False, None,  430.7, "OD IDLER (LOWER)",    404.65, 419.57, 434.49, None), # 6: IDLER OD - LOWER
            (True,  453.0, 445.6, "ID IDLER BUSHING",    434.49, 449.41, 464.33, 8),    # 7: IDLER BUSHING ID - UPPER
            (False, None,  460.4, "ID IDLER BUSHING (L)",434.49, 449.41, 464.33, None), # 8: IDLER BUSHING ID - LOWER
            (True,  483.5, 476.0, "IDLER TOOTH LENGTH",  464.33, 479.25, 494.17, None), # 9: IDLER TOOTH LENGTH
            (True,  512.4, 505.0, "OD IDLER PIN",        494.17, 509.09, 524.01, 11),   # 10: IDLER PIN OD - UPPER
            (False, None,  519.8, "OD IDLER PIN (LOWER)",494.17, 509.09, 524.01, None), # 11: IDLER PIN OD - LOWER
            (True,  542.1, 534.7, "OD SHAFT",            524.01, 538.93, 553.85, 13),   # 12: SHAFT OD - UPPER
            (False, None,  549.6, "OD SHAFT (LOWER)",    524.01, 538.93, 553.85, None), # 13: SHAFT OD - LOWER
            (True,  572.0, 564.5, "ID SHAFT BUSHING",    553.85, 568.77, 583.69, 15),   # 14: SHAFT BUSHING ID - UPPER
            (False, None,  579.4, "ID SHAFT BUSHING (L)",553.85, 568.77, 583.69, None), # 15: SHAFT BUSHING ID - LOWER
            (True,  602.5, 595.0, "CRESCENT LENGTH",     583.69, 598.61, 613.53, None), # 16: CRESCENT LENGTH
            (True,  631.5, 624.0, "ID CASING",           613.53, 628.45, 643.37, 18),   # 17: CASING ID - UPPER
            (False, None,  638.9, "ID CASING (LOWER)",   613.53, 628.45, 643.37, None), # 18: CASING ID - LOWER
        ]

        # Use unified Thai word-boundary pixel wrapper for Smart Auto Remark (Option 3)
        def _wrap_insp_px(text_val: str, max_w: float, size: float, bold: bool = False) -> List[str]:
            return self._wrap_text_px(text_val, max_w=max_w, size=size, bold=bold)

        measurements = data.get("measurements", [])
        footnote_remarks: List[Tuple[str, str, str]] = []  # (marker, part_label, full_text)

        for idx, (is_std_anchor, std_y, row_y, part_label, py_top, py_mid, py_bot, pair_lower_idx) in enumerate(row_mappings):
            if idx >= len(measurements):
                break
            m = measurements[idx]
            if not m:
                continue

            # Standard Dimensions (Col 1: cx = 175.53)
            if is_std_anchor and std_y is not None:
                std_mm = str(m.get("std_mm", "")).strip()
                std_min = str(m.get("std_min", "")).strip()
                std_max = str(m.get("std_max", "")).strip()
                std_text = ""
                if std_mm and std_mm != "-":
                    std_text = std_mm
                elif std_min and std_max:
                    std_text = std_min if std_min == std_max else f"{std_min} - {std_max}"
                elif std_min:
                    std_text = std_min
                elif std_max:
                    std_text = std_max
                elif m.get("standard"):
                    std_text = str(m["standard"]).strip()

                if std_text and std_text != "-":
                    self._insert_centered_text(page, 175.53, std_y, std_text, size=9.5)

            def _val_dash(val):
                if val is None: return "-"
                s = str(val).strip()
                return "-" if (not s or s.lower() in ["nan", "none", "null", "undefined"]) else s
            in_a = _val_dash(m.get("in_a"))
            in_b = _val_dash(m.get("in_b"))
            fi_a = _val_dash(m.get("final_a", m.get("fi_a")))
            fi_b = _val_dash(m.get("final_b", m.get("fi_b")))

            self._insert_centered_text(page, 309.65, row_y, in_a, size=10.0, bold=True)
            self._insert_centered_text(page, 358.28, row_y, in_b, size=10.0, bold=True)
            self._insert_centered_text(page, 406.92, row_y, fi_a, size=10.0, bold=True)
            self._insert_centered_text(page, 455.55, row_y, fi_b, size=10.0, bold=True)

            # Smart Auto Remark (Col 7: x=479.69..550.20, width=70.51, safe inner width=64.0)
            rem = str(m.get("remark", "")).strip()
            if rem and rem != "-":
                color = (0, 0.5, 0) if rem.upper() == "PASS" else ((0.8, 0, 0) if rem.upper() == "FAIL" else (0, 0, 0))
                rem_1line = _wrap_insp_px(rem, max_w=64.0, size=9.0, bold=True)

                if len(rem_1line) <= 1:
                    # Case 1 (Short): fits on 1 crisp line inside REMARK cell
                    self._insert_centered_text(page, 514.95, row_y, rem, size=9.0, bold=True, color=color)
                else:
                    # Check if we can merge UPPER+LOWER Remark box for medium 2-3 line text
                    # Supports remarks typed on EITHER UPPER (when LOWER is blank) OR LOWER (when UPPER is blank, e.g. merged mobile card!)
                    can_use_merged_box = False
                    if is_std_anchor and pair_lower_idx is not None and pair_lower_idx < len(measurements):
                        lm = measurements[pair_lower_idx] or {}
                        lrem = str(lm.get("remark", "")).strip()
                        if not lrem or lrem == "-":
                            can_use_merged_box = True
                    elif (not is_std_anchor) and idx > 0 and idx - 1 < len(measurements):
                        um = measurements[idx - 1] or {}
                        urem = str(um.get("remark", "")).strip()
                        if not urem or urem == "-":
                            can_use_merged_box = True

                    rem_wrap_med = _wrap_insp_px(rem, max_w=64.0, size=8.0, bold=False)

                    if can_use_merged_box and len(rem_wrap_med) <= 3:
                        # Case 2 (Medium): merge UPPER+LOWER Remark box cleanly and draw 2-3 wrapped lines
                        page.draw_rect(
                            pymupdf.Rect(480.4, py_mid - 0.9, 549.5, py_mid + 0.9),
                            color=None,
                            fill=(1, 1, 1)
                        )
                        line_step = 9.0
                        box_h = py_bot - py_top
                        start_y = py_top + (box_h - (len(rem_wrap_med) - 1) * line_step) / 2.0 + 2.8
                        for li, ltxt in enumerate(rem_wrap_med):
                            self._insert_text(page, 482.8, start_y + li * line_step, ltxt, size=8.0, bold=False, color=color)
                    else:
                        # Case 3 (Extra-Long): show clean reference marker (*1, *2...) in REMARK & print full detail below
                        marker = f"*{len(footnote_remarks) + 1}"
                        footnote_remarks.append((marker, part_label, rem))
                        self._insert_centered_text(page, 514.95, row_y, f"หมายเหตุ {marker}", size=8.5, bold=True, color=(0.05, 0.25, 0.55))

        # Render full-width Remark Detail footnotes cleanly at bottom when any long remarks exist
        if footnote_remarks:
            # Primary clean space below Approve By (x=66..458, y=795..834 — clears FM-EPS-31 footer at x=464.5)
            fn_lines: List[Tuple[str, bool]] = []
            for marker, plabel, ftxt in footnote_remarks:
                full_entry = f"{marker} ({plabel}): {ftxt}"
                wrapped = _wrap_insp_px(full_entry, max_w=390.0, size=8.5, bold=False)
                for w_idx, wl in enumerate(wrapped):
                    fn_lines.append((wl, w_idx == 0))

            fn_size = 8.5 if len(fn_lines) <= 4 else 7.8
            fn_step = 9.8 if len(fn_lines) <= 4 else 8.6
            if fn_size < 8.5:
                fn_lines = []
                for marker, plabel, ftxt in footnote_remarks:
                    full_entry = f"{marker} ({plabel}): {ftxt}"
                    for w_idx, wl in enumerate(_wrap_insp_px(full_entry, max_w=390.0, size=fn_size, bold=False)):
                        fn_lines.append((wl, w_idx == 0))

            # Draw subtle top divider & full readable footnote text
            base_fn_y = 803.0
            page.draw_line(pymupdf.Point(66.0, base_fn_y - 8.0), pymupdf.Point(456.0, base_fn_y - 8.0), color=(0.75, 0.75, 0.75), width=0.4)
            self._insert_text(page, 66.0, base_fn_y, "หมายเหตุเพิ่มเติม (Remark Detail):", size=8.5, bold=True, color=(0.05, 0.25, 0.55))
            for fl_idx, (fl_txt, _) in enumerate(fn_lines[:4]):
                self._insert_text(page, 66.0, base_fn_y + 10.0 + fl_idx * fn_step, fl_txt, size=fn_size, bold=False, color=(0, 0, 0))
            # If more than 4 lines, continue neatly in the open left space below the table (x=66..280, y=654..683)
            if len(fn_lines) > 4:
                extra_lines: List[str] = []
                for fl_txt, _ in fn_lines[4:]:
                    extra_lines.extend(_wrap_insp_px(fl_txt, max_w=212.0, size=8.0, bold=False))
                for ex_idx, ex_txt in enumerate(extra_lines[:4]):
                    self._insert_text(page, 66.0, 654.0 + ex_idx * 9.0, ex_txt, size=8.0, bold=False, color=(0, 0, 0))

        # 3. Note : Measuring with ... (y=668.2, x=365..540)
        measuring_with = data.get("measuring_with", data.get("note_measuring_with", "Vernier Caliper"))
        if not measuring_with or "Bore Gauge" in str(measuring_with) or ("Micrometer" in str(measuring_with) and "Vernier" in str(measuring_with)):
            measuring_with = "Vernier Caliper"
        if measuring_with:
            self._insert_text(page, 365.0, 668.2, str(measuring_with), size=10.0, bold=True, max_w=172)

        # 4. Bottom Request No. (Rev.10: Left Incoming cx=147.8, Right Final cx=416.0, y=697.0)
        req_in = _clean(data.get("insp_incoming_req_no") or data.get("request_no"))
        req_fi = _clean(data.get("insp_final_req_no") or (data.get("request_no") if (fi_tech or appr_fi) else ""))
        if req_in:
            self._insert_centered_text(page, 147.8, 697.0, req_in, size=10.5, bold=True)
        if req_fi:
            self._insert_centered_text(page, 416.0, 697.0, req_fi, size=10.5, bold=True)

        # 5. Names & Dates (Rev.10: Technician prints Name only)
        if in_tech:
            self._insert_centered_text(page, 173.2, 724.0, in_tech, size=10.0, bold=True)

        if fi_tech:
            self._insert_centered_text(page, 439.1, 724.0, fi_tech, size=10.0, bold=True)

        if data.get("sign_approve_incoming"):
            self._insert_signature(page, (122, 750, 200, 770), data["sign_approve_incoming"])
        elif appr_in:
            self._insert_centered_text(page, 160.2, 767.5, appr_in, size=10.0, bold=True)

        if data.get("sign_approve_final"):
            self._insert_signature(page, (391, 750, 476, 770), data["sign_approve_final"])
        elif appr_fi:
            self._insert_centered_text(page, 432.8, 767.5, appr_fi, size=10.0, bold=True)

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        doc.save(output_path)
        doc.close()
        return output_path

    # =========================================================================
    # FM-EPS-45: CUSTOMER SATISFACTION (REV.01, 04/01/70)
    # =========================================================================
    def fill_fm_eps_33(self, data: Dict[str, Any], output_path: str) -> str:
        """
        Fills FM-EPS-33 Rev.07 (ใบส่งสินค้า Internal) — 2-up A4 layout (identical top & bottom halves).
        - Receiver ('ผู้รับ'): transparent handwritten signature (fallback to typed name if unsigned) + date
        - Sender ('ผู้ส่ง'): technician name + date
        - Senior Technician / Service Engineer: approver name + date
        - Remark: Thai word-wrapped cleanly across 3 dotted lines inside the black Remark box
        """
        template = self._get_template_path("FM-EPS-33")
        if not template:
            raise FileNotFoundError("FM-EPS-33 template not found")

        doc = pymupdf.open(template)
        page = doc[0]
        for w in list(page.widgets()):
            page.delete_widget(w)

        def _clean(v: Any) -> str:
            if v is None:
                return ""
            s = str(v).strip()
            return "" if s.lower() in ["nan", "none", "null", "undefined", "-"] else s

        req_no = _clean(data.get("del_request_no") or data.get("request_no") or data.get("ticket_no"))
        customer = _clean(data.get("del_customer") or data.get("customer"))
        raw_date = _clean(data.get("del_date") or data.get("serviced_date") or data.get("date"))
        io_no = _clean(data.get("del_io_no") or data.get("io_no") or data.get("exp_io"))
        job_no = _clean(data.get("del_job_no") or data.get("job_no") or data.get("parts_job_no"))
        pump_brand = _clean(data.get("del_pump_brand") or data.get("pump_brand") or data.get("brand"))
        pump_model = _clean(data.get("del_pump_model") or data.get("pump_model") or data.get("model"))
        serial_no = _clean(data.get("del_serial_no") or data.get("serial_no"))
        finish_date = _clean(data.get("del_finish_date"))

        receiver_sig = data.get("del_receiver_sig") or data.get("sign_receiver") or ""
        receiver_name = _clean(data.get("del_receiver_name"))
        receiver_date = _clean(data.get("del_receiver_date"))

        sender_name = _clean(data.get("del_sender_name"))
        sender_date = _clean(data.get("del_sender_date"))

        approver_name = _clean(data.get("del_approver_name"))
        approver_date = _clean(data.get("del_approver_date"))

        remark = _clean(data.get("del_remark"))

        def _draw_dmy_slots(raw_d: str, x_day: float, x_mon: float, x_yr: float, y_base: float, size: float = 13.0):
            if not raw_d:
                return
            d, m, y = self._parse_date_dmy_parts(raw_d)
            if d and m and y:
                self._insert_centered_text(page, x_day, y_base, d, size=size, bold=True)
                self._insert_centered_text(page, x_mon, y_base, m, size=size, bold=True)
                self._insert_centered_text(page, x_yr, y_base, y, size=size, bold=True)
            else:
                fmt = self._format_date_dmy(raw_d)
                if fmt and fmt != "-":
                    self._insert_centered_text(page, x_mon, y_base, fmt, size=size, bold=True)

        # Render both identical halves (Top Half = index 0, Bottom Half = index 1)
        halves = [
            {
                "req_cx": 543.5, "req_y": 49.0,
                "y_r1": 115.5, "y_r2": 152.7, "y_r3": 189.9, "y_r4": 227.1,
                "sn_x": 97.0, "fin_dx": 0.0,
                "y_sig": 266.8, "sig_rect": (86.0, 238.0, 234.0, 267.5),
                "y_sig_date": 299.2,
                "app_cx": 450.0, "y_app": 332.0, "y_app_date": 364.5,
                "rem_ys": (366.8, 384.6, 400.6),
            },
            {
                "req_cx": 539.5, "req_y": 470.3,
                "y_r1": 510.3, "y_r2": 547.5, "y_r3": 584.7, "y_r4": 621.9,
                "sn_x": 98.5, "fin_dx": 1.8,
                "y_sig": 655.8, "sig_rect": (86.0, 627.0, 234.0, 656.5),
                "y_sig_date": 688.2,
                "app_cx": 452.0, "y_app": 721.0, "y_app_date": 753.5,
                "rem_ys": (755.7, 773.5, 789.5),
            },
        ]

        rem_lines = self._wrap_text_px(remark, max_w=188.0, size=10.0, bold=True, first_max_w=160.0) if remark else []

        def _draw_centered_fit(cx: float, y_base: float, txt: str, size: float, max_w: float, bold: bool = True):
            s_str = str(txt or "").strip()
            if not s_str:
                return
            cur_sz = size
            try:
                f_obj = self._get_measure_font(bold=bold)
                while cur_sz > 6.5 and f_obj.text_length(s_str, fontsize=cur_sz) > max_w:
                    cur_sz -= 0.5
            except Exception:
                pass
            self._insert_centered_text(page, cx, y_base, s_str, size=cur_sz, bold=bold)

        for h in halves:
            if req_no:
                _draw_centered_fit(h["req_cx"], h["req_y"], req_no, size=11.0, max_w=58.0)

            # Row 1: ลูกค้า & Date
            if customer:
                self._insert_text(page, 124.0, h["y_r1"], customer, size=13.5, bold=True, max_w=208.0)
            _draw_dmy_slots(raw_date, 423.2, 468.5, 529.8, h["y_r1"], size=13.0)

            # Row 2: I/O & Job.
            if io_no:
                self._insert_text(page, 95.0, h["y_r2"], io_no, size=13.5, bold=True, max_w=226.0)
            if job_no:
                if "/" in job_no:
                    j_left, j_right = job_no.split("/", 1)
                    if j_left.strip():
                        _draw_centered_fit(427.0, h["y_r2"], j_left.strip(), size=13.5, max_w=60.0)
                    if j_right.strip():
                        _draw_centered_fit(496.0, h["y_r2"], j_right.strip(), size=13.5, max_w=60.0)
                else:
                    _draw_centered_fit(427.0, h["y_r2"], job_no, size=13.5, max_w=62.0)

            # Row 3: Pump Brand & Model
            if pump_brand:
                self._insert_text(page, 185.0, h["y_r3"], pump_brand, size=13.5, bold=True, max_w=154.0)
            if pump_model:
                self._insert_text(page, 424.0, h["y_r3"], pump_model, size=13.5, bold=True, max_w=128.0)

            # Row 4: S/N & ซ่อมเสร็จวันที่
            if serial_no:
                self._insert_text(page, h["sn_x"], h["y_r4"], serial_no, size=13.5, bold=True, max_w=174.0)
            _draw_dmy_slots(
                finish_date,
                437.0 + h["fin_dx"],
                490.0 + h["fin_dx"],
                546.0 + h["fin_dx"],
                h["y_r4"],
                size=13.0,
            )

            # Row 5: ผู้รับ (Transparent Signature) & ผู้ส่ง (Name)
            if receiver_sig:
                self._insert_signature(page, h["sig_rect"], receiver_sig)
            elif receiver_name:
                _draw_centered_fit(158.0, h["y_sig"], receiver_name, size=13.5, max_w=150.0)
            if sender_name:
                _draw_centered_fit(470.0, h["y_sig"], sender_name, size=13.5, max_w=192.0)

            # Row 6: ผู้รับ Date & ผู้ส่ง Date
            _draw_dmy_slots(receiver_date, 71.0, 133.6, 196.3, h["y_sig_date"], size=12.5)
            _draw_dmy_slots(sender_date, 417.3, 480.0, 542.6, h["y_sig_date"], size=12.5)

            # Row 7 & 8: Senior Technician / Service Engineer & Date
            if approver_name:
                _draw_centered_fit(h["app_cx"], h["y_app"], approver_name, size=13.0, max_w=132.0)
            _draw_dmy_slots(approver_date, 411.8, 460.7, 502.6, h["y_app_date"], size=11.5)

            # Remark (3 lines inside black Remark box)
            if rem_lines:
                ry1, ry2, ry3 = h["rem_ys"]
                if len(rem_lines) >= 1:
                    self._insert_text(page, 72.0, ry1, rem_lines[0], size=10.0, bold=True, max_w=162.0)
                if len(rem_lines) >= 2:
                    self._insert_text(page, 45.0, ry2, rem_lines[1], size=10.0, bold=True, max_w=190.0)
                if len(rem_lines) >= 3:
                    self._insert_text(page, 45.0, ry3, rem_lines[2], size=10.0, bold=True, max_w=190.0)

        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        doc.save(output_path, deflate=True, garbage=3)
        doc.close()
        return output_path

    def fill_fm_eps_45(self, data: Dict[str, Any], output_path: str) -> str:
        template = self._get_template_path("FM-EPS-45")
        if not template:
            raise FileNotFoundError("FM-EPS-45 template not found")

        doc = pymupdf.open(template)
        page = doc[0]

        for w in list(page.widgets()):
            page.delete_widget(w)

        # 1. Top Header: Request No. & Date (Rev.01 has pre-printed "Request No: ....................")
        req_no = str(data.get("request_no") or data.get("ticket_no") or "").strip()
        raw_date = data.get("sat_eval_date") or data.get("eval_date") or data.get("serviced_date") or data.get("date") or ""
        date_str = self._format_date_dmy(raw_date)

        # Request No centered cleanly above top-right dots (x=551.5..592.2 -> cx=571.8, y=38.8)
        if req_no and req_no != "-":
            self._insert_centered_text(page, 571.8, 38.8, req_no, size=9.5, bold=True)

        # Header Date: วันที่ประเมิน ........................เดือน..............................ปี พ.ศ. ...............
        # Exact dot centers: Day=255.1, Month=337.9, Year=418.0, baseline y=114.2 (cleanly above dots)
        day, mon, yr = self._parse_date_dmy_parts(raw_date)
        if day and mon and yr:
            try:
                yr_int = int(yr)
                yr_be = yr_int + 543 if yr_int < 2500 else yr_int
                thai_months = ["", "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
                               "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"]
                mon_int = int(mon)
                mon_name = thai_months[mon_int] if 1 <= mon_int <= 12 else mon
                day_str = str(int(day))
                self._insert_centered_text(page, 255.1, 114.2, day_str, size=10.0, bold=True)
                self._insert_centered_text(page, 337.9, 114.2, mon_name, size=10.0, bold=True)
                self._insert_centered_text(page, 418.0, 114.2, str(yr_be), size=10.0, bold=True)
            except Exception:
                self._insert_centered_text(page, 337.9, 114.2, date_str, size=10.0, bold=True)
        elif date_str and date_str != "-":
            self._insert_centered_text(page, 337.9, 114.2, date_str, size=10.0, bold=True)

        # 2. 14 Question Ratings (Rev.01 exact grid column & row centers)
        x_scores = {4: 344.44, 3: 393.83, 2: 443.22, 1: 492.62, 0: 542.01}
        y_centers = [
            250.5, 276.8, 313.2, 340.5,         # 1. ด้านเทคนิค (1.1 - 1.4)
            378.0, 395.2, 413.4, 440.7, 468.0,  # 2. ด้านคุณภาพ/เวลา/ความสะอาด/จำนวนผู้ปฏิบัติงาน (2.1 - 2.5)
            505.5, 531.8, 559.1,                # 3. ด้านบุคคลิกภาพส่วนตัวของพนักงาน (3.1 - 3.3)
            596.5, 613.7                        # 4. เครื่องมือ/อุปกรณ์ (4.1 - 4.2)
        ]

        question_keys = [
            "tech_1", "tech_2", "tech_3", "tech_4",
            "qual_1", "qual_2", "qual_3", "qual_4", "qual_5",
            "pers_1", "pers_2", "pers_3",
            "tool_1", "tool_2"
        ]

        ratings = data.get("ratings", {})
        total_score = 0
        has_any_rating = False

        for q_idx, q_key in enumerate(question_keys):
            score = ratings.get(q_key)
            if score is None:
                score = ratings.get(str(q_idx + 1), ratings.get(q_idx))

            if score is not None and str(score).strip() != "":
                try:
                    score_val = int(score)
                    score_val = max(0, min(4, score_val))
                    total_score += score_val
                    has_any_rating = True

                    x = x_scores.get(score_val, 344.44)
                    y = y_centers[q_idx]
                    self._insert_tick(page, x, y)
                except (ValueError, TypeError):
                    pass

        # 3. Total Score (ผลรวมคะแนน cell: y=622.8..641.0, x=319.7..566.7 -> cx=443.22, baseline 635.5)
        if has_any_rating:
            percent = round((total_score / 56.0) * 100) if total_score > 0 else 0
            score_text = f"{total_score} / 56  ({percent}%)"
            self._insert_centered_text(page, 443.22, 635.5, score_text, size=10.5, bold=True)

        # 4. Suggestions (4 lines: y=662.96, 684.91, 706.86, 728.82)
        raw_sugg = str(data.get("suggestions") or "").strip()
        if raw_sugg and raw_sugg != "-":
            lines = self._wrap_text_px(raw_sugg, max_w=514.0, size=9.5, bold=True, first_max_w=436.0)
            sugg_cfg = [
                (126.0, 660.5, 438.0),
                (48.0, 682.5, 516.0),
                (48.0, 704.5, 516.0),
                (48.0, 726.5, 516.0),
            ]
            for i, line in enumerate(lines[:4]):
                sx, sy, mw = sugg_cfg[i]
                self._insert_text(page, sx, sy, line, size=9.5, bold=True, max_w=mw)

        # 5. Bottom Metadata (y=756.2: cleanly above dotted lines)
        cust = str(data.get("sat_customer") or data.get("customer") or "-").strip() or "-"
        signer = str(data.get("sat_contact_person") or data.get("customer_signer_name") or data.get("contact_person") or "-").strip() or "-"
        tel = str(data.get("sat_contact_no") or data.get("contact_no") or "-").strip() or "-"

        cust_sig = data.get("sign_customer") or data.get("signature_customer") or data.get("sig_customer")
        if cust_sig:
            self._insert_signature(page, (90, 733, 194, 755.5), cust_sig)
        elif signer and signer != "-":
            self._insert_text(page, 90.0, 754.2, signer, size=9.5, bold=True, max_w=105.0)
        else:
            self._insert_text(page, 90.0, 754.2, "-", size=9.5)
        self._insert_text(page, 252.0, 754.2, cust, size=9.5, bold=True, max_w=162.0)
        self._insert_text(page, 471.0, 754.2, tel, size=9.5, bold=True, max_w=88.0)

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        doc.save(output_path)
        doc.close()
        return output_path
    def _resolve_photo_file(self, p_info: Optional[Dict[str, Any]], ticket: str) -> Tuple[Optional[str], Optional[str]]:
        """
        Resolves a photo entry to either a valid local file path or base64/data_url string.
        Returns: (file_path, base64_str)
        """
        if not p_info or not isinstance(p_info, dict):
            return None, None

        img_path = p_info.get("file_path") or p_info.get("path")
        b64 = p_info.get("base64") or p_info.get("data_url") or p_info.get("dataUrl")
        fn = p_info.get("filename") or ""
        url = p_info.get("url") or ""

        # If url is a data URL (e.g. data:image/jpeg;base64,...)
        if url and str(url).startswith("data:image/"):
            b64 = url

        if not fn and img_path:
            fn = str(img_path).replace("\\", "/").split("/")[-1].strip()

        # 1. If direct file_path exists on current disk
        if img_path and os.path.exists(img_path) and os.path.isfile(img_path):
            return img_path, b64

        # Extract ticket and filename from url if available (e.g. /api/photos/view/260710/photo_123.jpg)
        url_ticket = ""
        url_fn = ""
        if url and "/api/photos/view/" in url:
            parts = url.split("/api/photos/view/", 1)[1].split("/")
            if len(parts) >= 2:
                url_ticket = parts[0].strip()
                url_fn = parts[1].strip()
                if not fn:
                    fn = url_fn

        check_tickets = [ticket, url_ticket, "DRAFT"]
        check_tickets = [t for t in dict.fromkeys(check_tickets) if t and t != "-"]

        check_fns = [fn, url_fn]
        if img_path:
            check_fns.append(str(img_path).replace("\\", "/").split("/")[-1].strip())
        check_fns = [f for f in dict.fromkeys(check_fns) if f]

        for c_fn in check_fns:
            for c_t in check_tickets:
                candidates = [
                    os.path.join(PHOTOS_DIR, c_t, c_fn),
                    os.path.join(STORAGE_DIR, "photos", c_t, c_fn),
                    os.path.join(DATA_DIR, "photos", c_t, c_fn),
                    os.path.join(BASE_DIR, "storage", "photos", c_t, c_fn),
                    os.path.join(os.getcwd(), "storage", "photos", c_t, c_fn),
                    os.path.join(os.getcwd(), "backend", "data", "photos", c_t, c_fn),
                ]
                for cand in candidates:
                    if os.path.exists(cand) and os.path.isfile(cand):
                        return cand, b64

        # Deep search across all subdirectories of PHOTOS_DIR and DATA_DIR/photos
        for target_fn in check_fns:
            for search_dir in [PHOTOS_DIR, os.path.join(DATA_DIR, "photos"), STORAGE_DIR]:
                if os.path.exists(search_dir):
                    for root, _, files in os.walk(search_dir):
                        if target_fn in files:
                            found_p = os.path.join(root, target_fn)
                            if os.path.exists(found_p) and os.path.isfile(found_p):
                                return found_p, b64

        # Cloud fallback: restore missing photo from Google Drive (GAS v2.0 permanent photo storage)
        if not b64 and check_fns:
            try:
                from backend import gas_sync as _gs
            except ImportError:
                try:
                    import gas_sync as _gs
                except ImportError:
                    _gs = None
            if _gs is not None and hasattr(_gs, "restore_photo_file_from_drive"):
                for c_fn in check_fns:
                    for c_t in check_tickets:
                        restore_path = os.path.join(PHOTOS_DIR, c_t, c_fn)
                        if _gs.restore_photo_file_from_drive(c_t, c_fn, restore_path):
                            return restore_path, b64

        return None, b64

    def _render_cover_page(
        self,
        doc,
        cust: str,
        plant: str,
        pumps: List[Dict[str, str]],
        job: str,
        date_str: str,
        reported_by: str,
        cover_title: str = "SERVICE REPORT",
    ):
        """
        Draws the official Siamraj Photo Report-style cover page onto `doc`.
        - 1 pump: Classic CUSTOMER / SITE / PUMP / MODEL / S/N / JOB layout.
        - 2+ pumps: CUSTOMER / SITE / JOB + clean bordered Pump Equipment Table listing all pumps.
        """
        cover_page = doc.new_page(width=595.3, height=841.9)
        if self.has_th_font:
            cover_page.insert_font(fontname="th", fontfile=FONT_TH)
            cover_page.insert_font(fontname="thb", fontfile=FONT_TH_B)

        # Outer border
        cover_page.draw_rect(pymupdf.Rect(30, 30, 565, 812), color=(0, 0, 0), width=1.5)

        # Top Header: Official Siamraj Logo & Company Name
        logo_file = self._get_logo_path()
        if logo_file:
            lw = 100
            lh = 100 / 1.233
            lx = (595.3 - lw) / 2
            cover_page.insert_image(pymupdf.Rect(lx, 55, lx + lw, 55 + lh), filename=logo_file)

        def _center_cover_text(y_pos, txt, size=14, bold=False):
            try:
                f_obj = pymupdf.Font(fontfile=FONT_TH_B if bold else FONT_TH)
                tw = f_obj.text_length(txt, fontsize=size)
            except Exception:
                tw = len(txt) * size * 0.5
            cover_page.insert_text(
                pymupdf.Point(297.65 - tw / 2, y_pos),
                txt,
                fontsize=size,
                fontname="thb" if bold else "th",
                fontfile=FONT_TH_B if bold else FONT_TH,
            )

        _center_cover_text(160, "บริษัท สยามราช จำกัด (มหาชน)", size=17.5, bold=True)
        _center_cover_text(178, "SIAMRAJ PUBLIC COMPANY LIMITED", size=11.5, bold=True)

        # Title box
        cover_page.draw_rect(pymupdf.Rect(150, 195, 445, 235), color=(0, 0, 0), width=1.0)
        _center_cover_text(223, str(cover_title or "SERVICE REPORT"), size=20, bold=True)

        clean_pumps = [p for p in (pumps or []) if isinstance(p, dict)]
        if len(clean_pumps) <= 1:
            p0 = clean_pumps[0] if clean_pumps else {}
            pump = str(p0.get("pump_brand") or "-").strip() or "-"
            model = str(p0.get("model") or "-").strip() or "-"
            sn = str(p0.get("serial_no") or "-").strip() or "-"
            cover_items = [
                ("CUSTOMER", cust or "-"),
                ("SITE", plant or "-"),
                ("PUMP", pump),
                ("MODEL", model),
                ("S/N", sn),
                ("JOB", job if job else "-"),
            ]
            y_start = 285
            line_spacing = 42
            for i, (label, val) in enumerate(cover_items):
                y = y_start + (i * line_spacing)
                self._insert_text(cover_page, 110, y, label, size=18, bold=True)
                self._insert_text(cover_page, 205, y, ":", size=18, bold=True)
                self._insert_text(cover_page, 225, y, str(val), size=18, bold=True, max_w=310)
        else:
            # Multi-pump Cover Layout (2+ pumps): Job metadata + crisp Equipment Table
            top_items = [
                ("CUSTOMER", cust or "-"),
                ("SITE", plant or "-"),
                ("JOB", job if job else "-"),
            ]
            y_start = 278
            line_spacing = 34
            for i, (label, val) in enumerate(top_items):
                y = y_start + (i * line_spacing)
                self._insert_text(cover_page, 62, y, label, size=15.5, bold=True)
                self._insert_text(cover_page, 152, y, ":", size=15.5, bold=True)
                self._insert_text(cover_page, 168, y, str(val), size=15.5, bold=True, max_w=368)

            # Section title for Equipment List
            table_top = 382
            self._insert_text(
                cover_page,
                62,
                table_top - 8,
                f"EQUIPMENT LIST ({len(clean_pumps)} PUMPS)",
                size=12.5,
                bold=True,
            )

            # Table geometry: x = 60 .. 535 (total width 475)
            col_x = [60, 96, 226, 386, 535]
            col_headers = ["NO.", "PUMP", "MODEL", "S/N"]
            hdr_h = 26
            max_body_h = 732 - (table_top + hdr_h)
            num_rows = len(clean_pumps)
            row_h = min(32, max(20, max_body_h / max(1, num_rows)))
            cell_font = 12 if row_h >= 26 else (10.5 if row_h >= 22 else 9.5)

            # Draw header background & border
            hdr_rect = pymupdf.Rect(col_x[0], table_top, col_x[-1], table_top + hdr_h)
            cover_page.draw_rect(hdr_rect, color=(0, 0, 0), fill=(0.93, 0.93, 0.93), width=0.9)
            for cx in col_x[1:-1]:
                cover_page.draw_line(
                    pymupdf.Point(cx, table_top),
                    pymupdf.Point(cx, table_top + hdr_h),
                    color=(0, 0, 0),
                    width=0.7,
                )
            for c_i, h_txt in enumerate(col_headers):
                cx0, cx1 = col_x[c_i], col_x[c_i + 1]
                try:
                    f_obj = pymupdf.Font(fontfile=FONT_TH_B)
                    tw = f_obj.text_length(h_txt, fontsize=11.5)
                except Exception:
                    tw = len(h_txt) * 6
                tx = cx0 + max(4, (cx1 - cx0 - tw) / 2)
                self._insert_text(cover_page, tx, table_top + 17.5, h_txt, size=11.5, bold=True)

            # Draw pump rows (cap safely so nothing ever runs over the footer line at y=745)
            max_fit_rows = int(max_body_h // row_h)
            shown_pumps = clean_pumps[:max_fit_rows]
            for r_i, p_item in enumerate(shown_pumps):
                ry0 = table_top + hdr_h + (r_i * row_h)
                ry1 = ry0 + row_h
                cover_page.draw_rect(
                    pymupdf.Rect(col_x[0], ry0, col_x[-1], ry1),
                    color=(0, 0, 0),
                    width=0.7,
                )
                for cx in col_x[1:-1]:
                    cover_page.draw_line(
                        pymupdf.Point(cx, ry0),
                        pymupdf.Point(cx, ry1),
                        color=(0, 0, 0),
                        width=0.6,
                    )
                p_brand = str(p_item.get("pump_brand") or "-").strip() or "-"
                p_model = str(p_item.get("model") or "-").strip() or "-"
                p_sn = str(p_item.get("serial_no") or "-").strip() or "-"
                # Baseline vertically centered in row
                text_y = ry0 + (row_h / 2) + (cell_font * 0.32)

                # Column 0: Pump index centered
                num_str = str(r_i + 1)
                try:
                    f_obj = pymupdf.Font(fontfile=FONT_TH_B)
                    nw = f_obj.text_length(num_str, fontsize=cell_font)
                except Exception:
                    nw = len(num_str) * 6
                self._insert_text(
                    cover_page,
                    col_x[0] + max(4, (col_x[1] - col_x[0] - nw) / 2),
                    text_y,
                    num_str,
                    size=cell_font,
                    bold=True,
                )
                self._insert_text(cover_page, col_x[1] + 8, text_y, p_brand, size=cell_font, bold=True, max_w=(col_x[2] - col_x[1] - 14))
                self._insert_text(cover_page, col_x[2] + 8, text_y, p_model, size=cell_font, bold=True, max_w=(col_x[3] - col_x[2] - 14))
                self._insert_text(cover_page, col_x[3] + 8, text_y, p_sn, size=cell_font, bold=True, max_w=(col_x[4] - col_x[3] - 14))

        # Bottom footer on cover
        cover_page.draw_line(pymupdf.Point(50, 745), pymupdf.Point(545, 745), color=(0.7, 0.7, 0.7), width=0.8)
        if date_str and date_str != "-":
            self._insert_text(cover_page, 110, 770, f"DATE : {date_str}", size=12, bold=True)
        if reported_by and reported_by != "-":
            self._insert_text(cover_page, 340, 770, f"REPORTED BY : {reported_by}", size=12, bold=True, max_w=205)

    def generate_report_cover_pdf(
        self,
        data: Dict[str, Any],
        output_path: str,
        pumps: Optional[List[Dict[str, str]]] = None,
        cover_title: str = "SERVICE REPORT",
    ) -> str:
        """
        Generates a standalone Page-1 Cover PDF matching the official Siamraj Photo Report cover design,
        automatically populated with 1 or 2+ pumps from the filled job data.
        """
        doc = pymupdf.open()
        cust = str(data.get("customer") or data.get("customer_name") or "-").strip() or "-"
        plant = str(data.get("plant") or data.get("site") or "-").strip() or "-"
        job = str(data.get("job") or data.get("photo_job") or data.get("job_detail") or data.get("job_no") or "").strip()
        if job in ("nan", "none", "None"):
            job = ""
        raw_rep = (
            data.get("reported_by")
            or data.get("serviced_by")
            or data.get("tech_name")
            or data.get("exp_sr_tech_name")
            or ""
        )
        reported_by = str(raw_rep).strip()
        if reported_by in ("-", "nan", "none", "None"):
            reported_by = ""
        date_str = self._format_date_dmy(
            data.get("date_dmy")
            or data.get("serviced_date")
            or data.get("date")
            or data.get("cr_date")
            or data.get("issue_date")
            or "-"
        )
        pump_rows = pumps if (pumps and len(pumps) > 0) else [{
            "pump_brand": data.get("pump_brand") or data.get("product_code") or data.get("pump") or "-",
            "model": data.get("pump_model") or data.get("model") or "-",
            "serial_no": data.get("serial_no") or data.get("serial") or "-",
        }]
        self._render_cover_page(
            doc=doc,
            cust=cust,
            plant=plant,
            pumps=pump_rows,
            job=job,
            date_str=date_str,
            reported_by=reported_by,
            cover_title=cover_title,
        )
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        doc.save(output_path, deflate=True, garbage=3)
        doc.close()
        return output_path

    def generate_photo_report(
        self,
        data: Dict[str, Any],
        photos: List[Dict[str, Any]],
        output_path: str,
        include_cover: bool = True,
    ) -> str:
        """
        Generates authentic Siamraj Photo Report matching the company template:
          - Multiple Cover Sheets supported (1 Cover Sheet per pump in the job, optional via include_cover)
          - Photo Pages (4 photos/page arranged 2x2 with Figure & Description)
          - Recommended section and Signatures on EVERY photo page
          - Job No. and Reported By are user-specified (no hardcoded defaults)
        """
        doc = pymupdf.open()

        # Build list of covers (pumps)
        covers_list = data.get("covers")
        if not covers_list or not isinstance(covers_list, list) or len(covers_list) == 0:
            covers_list = [{
                "id": "cover_1",
                "name": "ปั๊มตัวที่ 1",
                "customer": data.get("customer") or data.get("customer_name") or "-",
                "plant": data.get("plant") or data.get("site") or "-",
                "job": data.get("job_no") or data.get("job") or "",
                "date": data.get("date") or data.get("date_dmy") or data.get("issue_date") or "-",
                "pump_brand": data.get("pump_brand") or data.get("product_code") or data.get("pump") or "-",
                "model": data.get("model") or data.get("pump_model") or "-",
                "serial_no": data.get("serial_no") or data.get("serial") or "-",
                "reported_by": data.get("reported_by") or "",
                "recommended": data.get("recommended") or data.get("photo_recommended") or "",
                "photos": photos
            }]

        ticket = data.get("ticket_no") or data.get("request_no") or "-"
        logo_file = self._get_logo_path()

        for c_idx, c_info in enumerate(covers_list):
            cust = c_info.get("customer") or data.get("customer") or "-"
            plant = c_info.get("plant") or data.get("plant") or "-"
            pump = c_info.get("pump_brand") or "-"
            model = c_info.get("model") or "-"
            sn = c_info.get("serial_no") or "-"
            job = c_info.get("job") or c_info.get("job_no") or ""
            raw_rep = (
                c_info.get("reported_by")
                or data.get("reported_by")
                or data.get("serviced_by")
                or data.get("tech_name")
                or ""
            )
            reported_by = str(raw_rep).strip()
            if reported_by in ("-", "nan", "none", "None"):
                reported_by = ""
            raw_sales = (
                c_info.get("sales_person")
                or data.get("sales_person")
                or data.get("exp_sales")
                or data.get("sales")
                or ""
            )
            sales_name = str(raw_sales).strip()
            if sales_name in ("-", "nan", "none", "None"):
                sales_name = ""
            cust_footer = str(cust).strip()
            if cust_footer in ("-", "nan", "none", "None"):
                cust_footer = ""
            date_str = self._format_date_dmy(c_info.get("date") or c_info.get("date_dmy") or data.get("date") or "-")
            rec_text = c_info.get("recommended") or ""
            cover_photos = c_info.get("photos")
            if cover_photos is None:
                # If cover_photos is not explicitly set, use global photos for cover 0
                cover_photos = photos if c_idx == 0 else []

            # -------------------------------------------------------------
            # COVER SHEET (Sheet1 style) FOR THIS PUMP (skipped if unified cover already prepended)
            # -------------------------------------------------------------
            if include_cover:
                self._render_cover_page(
                    doc=doc,
                    cust=cust,
                    plant=plant,
                    pumps=[{"pump_brand": pump, "model": model, "serial_no": sn}],
                    job=job,
                    date_str=date_str,
                    reported_by=reported_by,
                    cover_title="PHOTO REPORT",
                )

            # -------------------------------------------------------------
            # PHOTO REPORT PAGES (Sheet '1', '2'...) FOR THIS PUMP
            # -------------------------------------------------------------
            photos_per_page = 4
            num_chunks = max(1, (len(cover_photos) + photos_per_page - 1) // photos_per_page)
            page_recs = c_info.get("page_recommendations") or data.get("page_recommendations") or {}

            for p_idx in range(num_chunks):
                chunk_rec = ""
                if isinstance(page_recs, dict):
                    chunk_rec = page_recs.get(str(p_idx)) or page_recs.get(p_idx) or ""
                elif isinstance(page_recs, list) and p_idx < len(page_recs):
                    chunk_rec = page_recs[p_idx] or ""
                
                if not chunk_rec and p_idx == 0:
                    chunk_rec = c_info.get("recommended") or data.get("recommended") or data.get("photo_recommended") or ""
                page_photos = cover_photos[p_idx * photos_per_page:(p_idx + 1) * photos_per_page]

                page = doc.new_page(width=595.3, height=841.9)
                if self.has_th_font:
                    page.insert_font(fontname="th", fontfile=FONT_TH)
                    page.insert_font(fontname="thb", fontfile=FONT_TH_B)

                # Outer border
                page.draw_rect(pymupdf.Rect(30, 30, 565, 812), color=(0, 0, 0), width=1.5)

                # Header: Logo & SERVICE REPORT box
                if logo_file:
                    page.insert_image(pymupdf.Rect(50, 38, 125, 96), filename=logo_file)
                title_rect = pymupdf.Rect(150, 42, 445, 78)
                page.draw_rect(title_rect, color=(0, 0, 0), width=0.8)
                self._insert_text(page, 210, 68, "SERVICE REPORT", size=24, bold=True)

                # Request No on top right
                self._insert_text(page, 425, 92, f"Request :  {ticket}", size=12, bold=True)
                page.draw_line(pymupdf.Point(475, 95), pymupdf.Point(555, 95), color=(0, 0, 0), width=0.5)

                # Divider Line 1
                page.draw_line(pymupdf.Point(30, 102), pymupdf.Point(565, 102), color=(0, 0, 0), width=0.8)

                # Metadata Row 1
                self._insert_text(page, 38, 118, f"Customer :  {cust}", size=11, bold=True, max_w=200)
                self._insert_text(page, 250, 118, f"Job :  {job if job else '-'}", size=11, bold=True, max_w=160)
                self._insert_text(page, 425, 118, f"Date :  {date_str}", size=11, bold=True, max_w=130)

                # Metadata Row 2
                self._insert_text(page, 38, 134, f"Pump brand :  {pump}", size=11, bold=True, max_w=200)
                self._insert_text(page, 250, 134, f"Model :  {model}", size=11, bold=True, max_w=160)
                self._insert_text(page, 425, 134, f"Serial no :  {sn}", size=11, bold=True, max_w=130)

                # Divider Line 2
                page.draw_line(pymupdf.Point(30, 142), pymupdf.Point(565, 142), color=(0, 0, 0), width=0.8)

                # Use unified Thai word-boundary pixel wrapper (never splits Thai words mid-word)
                def _wrap_photo_px(text_val: str, first_max_w: float, next_max_w: float, size: float = 9.5, bold: bool = False) -> List[str]:
                    return self._wrap_text_px(text_val, max_w=next_max_w, size=size, bold=bold, first_max_w=first_max_w)

                # 4 Photo Slots: 2 cols x 2 rows (taller 186pt 4:3 frames so vertical & horizontal photos look full without cropping!)
                slots = [
                    {"img_rect": pymupdf.Rect(38, 146, 290, 332), "fig_y": 344, "desc_y": 356, "x": 38, "w": 252},
                    {"img_rect": pymupdf.Rect(305, 146, 557, 332), "fig_y": 344, "desc_y": 356, "x": 305, "w": 252},
                    {"img_rect": pymupdf.Rect(38, 386, 290, 572), "fig_y": 584, "desc_y": 596, "x": 38, "w": 252},
                    {"img_rect": pymupdf.Rect(305, 386, 557, 572), "fig_y": 584, "desc_y": 596, "x": 305, "w": 252},
                ]

                overflow_descriptions: List[Tuple[str, str]] = []  # (fig_label, full_caption)
                DESC_FONT_SIZE = 9.5
                DESC_LINE_STEP = 11.2
                DESC_LABEL_W = 47.0  # tight fit right after "Description : "

                for i in range(4):
                    slot = slots[i]
                    page.draw_rect(slot["img_rect"], color=(0.5, 0.5, 0.5), width=0.6)
                    fig_num = p_idx * photos_per_page + i + 1
                    p_info = page_photos[i] if i < len(page_photos) else None

                    if p_info:
                        img_path, b64 = self._resolve_photo_file(p_info, ticket)
                        inner = pymupdf.Rect(slot["img_rect"].x0 + 1, slot["img_rect"].y0 + 1, slot["img_rect"].x1 - 1, slot["img_rect"].y1 - 1)
                        fitted_bytes = self._prepare_fitted_photo_bytes(
                            img_path=img_path,
                            b64=b64,
                            target_w=inner.width,
                            target_h=inner.height,
                        )
                        if fitted_bytes:
                            try:
                                page.insert_image(inner, stream=fitted_bytes, keep_proportion=True)
                            except Exception as e:
                                print(f"[PhotoReport] Error inserting fitted image: {e}")
                        elif img_path and os.path.exists(img_path):
                            try:
                                page.insert_image(inner, filename=img_path, keep_proportion=True)
                            except Exception as e:
                                print(f"[PhotoReport] Error inserting image {img_path}: {e}")
                        elif b64:
                            try:
                                self._insert_signature(page, (inner.x0, inner.y0, inner.x1, inner.y1), b64)
                            except Exception as e:
                                print(f"[PhotoReport] Error inserting b64 image: {e}")

                        caption = str(p_info.get("caption", "") or "").strip()
                        fig_label = str(p_info.get("figure") or fig_num)
                    else:
                        fig_label = str(fig_num)
                        caption = ""

                    self._insert_text(page, slot["x"] + 6, slot["fig_y"], f"Figure :  {fig_label}", size=10.5, bold=True)
                    self._insert_text(page, slot["x"], slot["desc_y"], "Description :", size=9.5, bold=True)

                    if caption:
                        wrapped_desc = _wrap_photo_px(
                            caption,
                            first_max_w=slot["w"] - DESC_LABEL_W,
                            next_max_w=slot["w"],
                            size=DESC_FONT_SIZE,
                            bold=False
                        )
                        if len(wrapped_desc) <= 3:
                            for li, ltxt in enumerate(wrapped_desc):
                                lx = (slot["x"] + DESC_LABEL_W) if li == 0 else slot["x"]
                                ly = slot["desc_y"] + li * DESC_LINE_STEP
                                self._insert_text(page, lx, ly, ltxt, size=DESC_FONT_SIZE, bold=False)
                                page.draw_line(pymupdf.Point(lx, ly + 2), pymupdf.Point(slot["x"] + slot["w"], ly + 2), color=(0.82, 0.82, 0.82), width=0.4)
                        else:
                            # Option 2: Show 2.5 readable lines under photo + clean continuation link to bottom full-width note
                            overflow_descriptions.append((fig_label, caption))
                            self._insert_text(page, slot["x"] + DESC_LABEL_W, slot["desc_y"], wrapped_desc[0], size=DESC_FONT_SIZE, bold=False)
                            page.draw_line(pymupdf.Point(slot["x"] + DESC_LABEL_W, slot["desc_y"] + 2), pymupdf.Point(slot["x"] + slot["w"], slot["desc_y"] + 2), color=(0.82, 0.82, 0.82), width=0.4)

                            ly1 = slot["desc_y"] + DESC_LINE_STEP
                            self._insert_text(page, slot["x"], ly1, wrapped_desc[1], size=DESC_FONT_SIZE, bold=False)
                            page.draw_line(pymupdf.Point(slot["x"], ly1 + 2), pymupdf.Point(slot["x"] + slot["w"], ly1 + 2), color=(0.82, 0.82, 0.82), width=0.4)

                            ly2 = slot["desc_y"] + 2 * DESC_LINE_STEP
                            cont_tag = f"... (ต่อรายละเอียดด้านล่าง Figure {fig_label})"
                            f_obj = pymupdf.Font(fontfile=FONT_TH_B) if self.has_th_font else pymupdf.Font("helv")
                            tag_w = f_obj.text_length(cont_tag, fontsize=8.8)
                            avail_l3 = max(0.0, slot["w"] - tag_w - 4.0)
                            l3_prefix = ""
                            if avail_l3 > 20.0 and len(wrapped_desc) > 2:
                                prefix_lines = _wrap_photo_px(wrapped_desc[2], first_max_w=avail_l3, next_max_w=avail_l3, size=DESC_FONT_SIZE, bold=False)
                                if prefix_lines:
                                    l3_prefix = prefix_lines[0]
                            if l3_prefix:
                                f_norm = pymupdf.Font(fontfile=FONT_TH) if self.has_th_font else pymupdf.Font("helv")
                                pw = f_norm.text_length(l3_prefix, fontsize=DESC_FONT_SIZE)
                                self._insert_text(page, slot["x"], ly2, l3_prefix, size=DESC_FONT_SIZE, bold=False)
                                self._insert_text(page, slot["x"] + pw + 2, ly2, cont_tag, size=8.8, bold=True, color=(0.05, 0.25, 0.55))
                            else:
                                self._insert_text(page, slot["x"], ly2, cont_tag, size=8.8, bold=True, color=(0.05, 0.25, 0.55))
                            page.draw_line(pymupdf.Point(slot["x"], ly2 + 2), pymupdf.Point(slot["x"] + slot["w"], ly2 + 2), color=(0.82, 0.82, 0.82), width=0.4)
                    else:
                        page.draw_line(pymupdf.Point(slot["x"] + DESC_LABEL_W, slot["desc_y"] + 2), pymupdf.Point(slot["x"] + slot["w"], slot["desc_y"] + 2), color=(0.75, 0.75, 0.75), width=0.5)

                # Bottom Area (y=628..712): Overflow Full Descriptions (if any) + Recommended Section
                cur_bottom_y = 632.0
                if overflow_descriptions:
                    self._insert_text(page, 38, cur_bottom_y, "รายละเอียดเพิ่มเติม (Description Continued)", size=9.5, bold=True, color=(0.05, 0.25, 0.55))
                    cur_bottom_y += 11.5
                    ov_lines: List[str] = []
                    for flbl, full_cap in overflow_descriptions:
                        entry = f"Figure {flbl} : {full_cap}"
                        ov_lines.extend(_wrap_photo_px(entry, first_max_w=516.0, next_max_w=516.0, size=8.8, bold=False))
                    ov_step = 10.2
                    ov_size = 8.6
                    for ov_t in ov_lines[:3]:
                        self._insert_text(page, 38, cur_bottom_y, ov_t, size=ov_size, bold=False)
                        page.draw_line(pymupdf.Point(38, cur_bottom_y + 2), pymupdf.Point(557, cur_bottom_y + 2), color=(0.82, 0.82, 0.82), width=0.4)
                        cur_bottom_y += ov_step
                    cur_bottom_y += 4.5

                # Recommended Section (ON EVERY PHOTO PAGE — pixel-wrapped with Thai grapheme safety!)
                rec_header_y = max(cur_bottom_y, 636.0)
                self._insert_text(page, 38, rec_header_y, "Recommended", size=11.0, bold=True)
                avail_rec_h = 708.0 - (rec_header_y + 14.0)
                rec_step = 17.0 if avail_rec_h >= 52.0 else 13.5
                max_rec_lines = max(2, min(4, int(avail_rec_h // rec_step) + 1))
                rec_ys = [rec_header_y + 14.0 + idx_r * rec_step for idx_r in range(max_rec_lines)]
                for r_y in rec_ys:
                    if r_y <= 710.0:
                        page.draw_line(pymupdf.Point(38, r_y), pymupdf.Point(557, r_y), color=(0.7, 0.7, 0.7), width=0.5)
                if chunk_rec:
                    wrapped_rec = _wrap_photo_px(chunk_rec, first_max_w=516.0, next_max_w=516.0, size=10.5, bold=False)
                    for r_i, line_t in enumerate(wrapped_rec[:len(rec_ys)]):
                        if rec_ys[r_i] <= 710.0:
                            self._insert_text(page, 38, rec_ys[r_i] - 3, line_t, size=10.5, bold=False)

                # Footer Divider Line
                page.draw_line(pymupdf.Point(30, 715), pymupdf.Point(565, 715), color=(0, 0, 0), width=0.8)

                # Signatures (ON EVERY PHOTO PAGE)
                def _draw_footer_name(x0: float, x1: float, y_base: float, val: str, base_sz: float = 10.5):
                    s = str(val or "").strip()
                    if not s or s == "-":
                        return
                    max_w = (x1 - x0) - 4.0
                    f_obj = pymupdf.Font(fontfile=FONT_TH) if self.has_th_font else pymupdf.Font("helv")
                    sz = base_sz
                    while sz > 7.2 and f_obj.text_length(s, fontsize=sz) > max_w:
                        sz -= 0.4
                    cx = (x0 + x1) / 2.0
                    self._insert_centered_text(page, cx, y_base, s, size=sz, bold=False)

                # Customer sign -> Company name on line
                cust_sig = data.get("customer_signature")
                if cust_sig:
                    self._insert_signature(page, (45, 725, 175, 760), cust_sig)
                _draw_footer_name(38, 180, 770.5, cust_footer, base_sz=10.5)
                page.draw_line(pymupdf.Point(38, 775), pymupdf.Point(180, 775), color=(0.5, 0.5, 0.5), width=0.5)
                self._insert_text(page, 38, 792, "Customer sign ;", size=11, bold=False)

                # Sales -> Sales person name on line
                sales_sig = data.get("sales_signature")
                if sales_sig:
                    self._insert_signature(page, (215, 725, 345, 760), sales_sig)
                _draw_footer_name(210, 350, 770.5, sales_name, base_sz=10.5)
                page.draw_line(pymupdf.Point(210, 775), pymupdf.Point(350, 775), color=(0.5, 0.5, 0.5), width=0.5)
                self._insert_text(page, 210, 792, "Sales ;", size=11, bold=False)

                # Reported By -> Technician name on line
                tech_sig = data.get("technician_signature")
                if tech_sig:
                    self._insert_signature(page, (385, 725, 515, 760), tech_sig)
                _draw_footer_name(380, 555, 770.5, reported_by, base_sz=10.5)
                page.draw_line(pymupdf.Point(380, 775), pymupdf.Point(555, 775), color=(0.5, 0.5, 0.5), width=0.5)
                self._insert_text(page, 380, 792, "Reported By :", size=11, bold=False)

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        doc.save(output_path, garbage=4, deflate=True, clean=True)
        doc.close()
        return output_path

    def _prepare_fitted_photo_bytes(
        self,
        img_path: Optional[str] = None,
        b64: Optional[str] = None,
        target_w: float = 250.0,
        target_h: float = 184.0,
    ) -> Optional[bytes]:
        """
        Prepares a photo for the 4-up Photo Report box with ZERO CROPPING and ZERO DISTORTION:
          - Applies EXIF orientation so iPhone/Android photos are always right-side-up.
          - Preserves 100% of the photographed subject (never cuts top/bottom/sides, never stretches).
          - When the photo aspect ratio differs from the frame (e.g. vertical 3:4 / 9:16 phone photo
            in a 4:3 frame), fills the remaining frame edges cleanly with a soft light Gaussian-blurred
            backdrop of the same photo so the frame looks full, balanced, and publication-ready.
        """
        try:
            from PIL import Image, ImageOps, ImageFilter, ImageDraw
            import io

            im = None
            if img_path and os.path.exists(img_path):
                im = Image.open(img_path)
            elif b64:
                raw_b64 = b64.split(",", 1)[1] if "," in b64 else b64
                im = Image.open(io.BytesIO(base64.b64decode(raw_b64)))
            if im is None:
                return None

            im = ImageOps.exif_transpose(im)
            if im.mode in ("RGBA", "LA", "P"):
                bg_alpha = Image.new("RGB", im.size, (255, 255, 255))
                if im.mode == "P":
                    im = im.convert("RGBA")
                bg_alpha.paste(im, mask=im.split()[-1] if im.mode in ("RGBA", "LA") else None)
                im = bg_alpha
            elif im.mode != "RGB":
                im = im.convert("RGB")

            w, h = im.size
            if w <= 0 or h <= 0:
                return None

            dst_w = 1000
            dst_h = max(100, int(round(dst_w * float(target_h) / float(target_w))))
            src_ratio = w / float(h)
            dst_ratio = dst_w / float(dst_h)

            # 1. If already very close to frame ratio (e.g. 4:3 landscape), fit cleanly at full frame with no blur needed
            if 0.94 <= (src_ratio / dst_ratio) <= 1.06:
                fitted = ImageOps.fit(im, (dst_w, dst_h), method=Image.Resampling.LANCZOS, centering=(0.5, 0.5))
                out_buf = io.BytesIO()
                fitted.save(out_buf, format="JPEG", quality=88, optimize=True)
                return out_buf.getvalue()

            # 2. Soft blurred backdrop filling 100% of frame (airy & print-friendly)
            bg_small = ImageOps.fit(im, (250, max(50, int(round(250 * dst_h / dst_w)))), method=Image.Resampling.BILINEAR)
            bg_blurred = bg_small.filter(ImageFilter.GaussianBlur(radius=9)).resize((dst_w, dst_h), Image.Resampling.BILINEAR)
            white_veil = Image.new("RGB", (dst_w, dst_h), (248, 250, 252))
            canvas = Image.blend(bg_blurred, white_veil, 0.28)

            # 3. 100% UNCROPPED & UNDISTORTED foreground photo centered inside the frame
            scale = min(dst_w / float(w), dst_h / float(h))
            fg_w = max(1, int(round(w * scale)))
            fg_h = max(1, int(round(h * scale)))
            fg = im.resize((fg_w, fg_h), Image.Resampling.LANCZOS)

            ox = (dst_w - fg_w) // 2
            oy = (dst_h - fg_h) // 2
            canvas.paste(fg, (ox, oy))

            # Subtle clean hairline around the sharp foreground edges so it separates crisply from the soft backdrop
            draw = ImageDraw.Draw(canvas)
            if ox > 2:
                draw.line([(ox, 0), (ox, dst_h - 1)], fill=(255, 255, 255), width=2)
                draw.line([(ox + fg_w - 1, 0), (ox + fg_w - 1, dst_h - 1)], fill=(255, 255, 255), width=2)
            if oy > 2:
                draw.line([(0, oy), (dst_w - 1, oy)], fill=(255, 255, 255), width=2)
                draw.line([(0, oy + fg_h - 1), (dst_w - 1, oy + fg_h - 1)], fill=(255, 255, 255), width=2)

            out_buf = io.BytesIO()
            canvas.save(out_buf, format="JPEG", quality=88, optimize=True)
            return out_buf.getvalue()
        except Exception as e:
            print(f"[PhotoReport] Fit-to-frame notice: {e}")
            return None

    def generate_photo_report_excel(self, data: Dict[str, Any], photos: List[Dict[str, Any]], output_path: str) -> str:
        """
        Exports authentic Siamraj Photo Report matching the company Excel template (.xlsx):
          - Cover Page (Sheet1 style) for each pump
          - Photo Grid Pages (4 photos/page with images embedded)
          - Recommended notes on EVERY photo page
          - Job No. and Reported By user-specified
        """
        import openpyxl
        from openpyxl.drawing.image import Image as OpenpyxlImage

        master_template = os.path.join(TEMPLATES_DIR, "FORM_PHOTO_REPORT_master.xlsx")
        if not os.path.exists(master_template):
            master_template = os.path.join(FROM_FM_DIR, "FORM_PHOTO_REPORT_master.xlsx")

        wb = openpyxl.load_workbook(master_template)

        # Build list of covers (pumps)
        covers_list = data.get("covers")
        if not covers_list or not isinstance(covers_list, list) or len(covers_list) == 0:
            covers_list = [{
                "id": "cover_1",
                "name": "ปั๊มตัวที่ 1",
                "customer": data.get("customer") or data.get("customer_name") or "-",
                "plant": data.get("plant") or data.get("site") or "-",
                "job": data.get("job_no") or data.get("job") or "",
                "date": data.get("date") or data.get("date_dmy") or data.get("issue_date") or "-",
                "pump_brand": data.get("pump_brand") or data.get("product_code") or data.get("pump") or "-",
                "model": data.get("model") or data.get("pump_model") or "-",
                "serial_no": data.get("serial_no") or data.get("serial") or "-",
                "reported_by": data.get("reported_by") or "",
                "recommended": data.get("recommended") or data.get("photo_recommended") or "",
                "photos": photos
            }]

        ticket = data.get("ticket_no") or data.get("request_no") or "-"
        master_cover_ws = wb["Sheet1"] if "Sheet1" in wb.sheetnames else wb.active
        master_photo_ws = wb["1"] if "1" in wb.sheetnames else wb.worksheets[-1]

        # Keep track of created sheets
        first_cover_used = False
        first_photo_used = False

        for c_idx, c_info in enumerate(covers_list):
            cust = c_info.get("customer") or data.get("customer") or "-"
            plant = c_info.get("plant") or data.get("plant") or "-"
            pump = c_info.get("pump_brand") or "-"
            model = c_info.get("model") or "-"
            sn = c_info.get("serial_no") or "-"
            job = c_info.get("job") or c_info.get("job_no") or ""
            raw_rep = (
                c_info.get("reported_by")
                or data.get("reported_by")
                or data.get("serviced_by")
                or data.get("tech_name")
                or ""
            )
            reported_by = str(raw_rep).strip()
            if reported_by in ("-", "nan", "none", "None"):
                reported_by = ""
            raw_sales = (
                c_info.get("sales_person")
                or data.get("sales_person")
                or data.get("exp_sales")
                or data.get("sales")
                or ""
            )
            sales_name = str(raw_sales).strip()
            if sales_name in ("-", "nan", "none", "None"):
                sales_name = ""
            cust_footer = str(cust).strip()
            if cust_footer in ("-", "nan", "none", "None"):
                cust_footer = ""
            date_str = self._format_date_dmy(c_info.get("date") or c_info.get("date_dmy") or data.get("date") or "-")
            rec_text = c_info.get("recommended") or ""
            cover_photos = c_info.get("photos")
            if cover_photos is None:
                cover_photos = photos if c_idx == 0 else []

            # 1. Cover Sheet for this pump
            if not first_cover_used and "Sheet1" in wb.sheetnames:
                ws_c = master_cover_ws
                if len(covers_list) > 1:
                    ws_c.title = f"Cover {c_idx + 1}"
                first_cover_used = True
            else:
                ws_c = wb.copy_worksheet(master_cover_ws)
                ws_c.title = f"Cover {c_idx + 1}"

            ws_c["B17"] = f"CUSTOMER : {cust}"
            ws_c["B20"] = f"SITE               : {plant}"
            ws_c["B23"] = f"PUMP            : {pump}"
            ws_c["B26"] = f"MODEL        : {model}"
            ws_c["B29"] = f"S/N                 : {sn}"
            ws_c["B32"] = f"JOB               : {job if job else ''}"

            # 2. Photo Sheets for this pump
            photos_per_page = 4
            num_chunks = max(1, (len(cover_photos) + photos_per_page - 1) // photos_per_page)
            page_recs = c_info.get("page_recommendations") or data.get("page_recommendations") or {}

            for p_idx in range(num_chunks):
                chunk_rec = ""
                if isinstance(page_recs, dict):
                    chunk_rec = page_recs.get(str(p_idx)) or page_recs.get(p_idx) or ""
                elif isinstance(page_recs, list) and p_idx < len(page_recs):
                    chunk_rec = page_recs[p_idx] or ""
                
                if not chunk_rec and p_idx == 0:
                    chunk_rec = c_info.get("recommended") or data.get("recommended") or data.get("photo_recommended") or ""
                prefix = f"P{c_idx + 1}_" if len(covers_list) > 1 else ""
                sheet_title = f"{prefix}{p_idx + 1}"

                if not first_photo_used and "1" in wb.sheetnames:
                    ws = master_photo_ws
                    ws.title = sheet_title
                    first_photo_used = True
                else:
                    ws = wb.copy_worksheet(master_photo_ws)
                    ws.title = sheet_title

                page_photos = cover_photos[p_idx * photos_per_page:(p_idx + 1) * photos_per_page]

                # Header
                ws["H4"] = f"Request :  {ticket}"
                ws["A7"] = f"Customer :  {cust}"
                ws["E7"] = f"Job : {job if job else ''}"
                ws["H7"] = f"Date : {date_str}"
                ws["A8"] = f"Pump brand : {pump}"
                ws["E8"] = f"Model : {model}"
                ws["H8"] = f"Serial no : {sn}"

                slot_cells = [
                    {"cell": "A10", "fig_cell": "B23", "desc_cell": "B24"},
                    {"cell": "F10", "fig_cell": "G23", "desc_cell": "G24"},
                    {"cell": "A25", "fig_cell": "B38", "desc_cell": "B39"},
                    {"cell": "F25", "fig_cell": "G38", "desc_cell": "G39"},
                ]

                for i in range(4):
                    sc = slot_cells[i]
                    fig_num = p_idx * photos_per_page + i + 1
                    p_info = page_photos[i] if i < len(page_photos) else None

                    if p_info:
                        fig_label = p_info.get("figure") or str(fig_num)
                        caption = p_info.get("caption", "")
                        img_path, b64 = self._resolve_photo_file(p_info, ticket)
                        if img_path and os.path.exists(img_path):
                            try:
                                xl_img = OpenpyxlImage(img_path)
                                xl_img.width = 240
                                xl_img.height = 170
                                ws.add_image(xl_img, sc["cell"])
                            except Exception as e:
                                print(f"[PhotoExcel] Error adding image {img_path}: {e}")
                        elif b64:
                            try:
                                if "," in b64:
                                    b64_data = b64.split(",", 1)[1]
                                else:
                                    b64_data = b64
                                img_bytes = io.BytesIO(base64.b64decode(b64_data))
                                xl_img = OpenpyxlImage(img_bytes)
                                xl_img.width = 240
                                xl_img.height = 170
                                ws.add_image(xl_img, sc["cell"])
                            except Exception as e:
                                print(f"[PhotoExcel] Error adding b64 image: {e}")
                    else:
                        fig_label = str(fig_num)
                        caption = ""

                    ws[sc["fig_cell"]] = f"Figure : {fig_label}"
                    ws[sc["desc_cell"]] = caption

                # Recommended (ON EVERY PHOTO PAGE)
                if chunk_rec:
                    wrapped_rec = self._wrap_text(chunk_rec, width=80)
                    rec_rows = [41, 42, 43, 44]
                    for r_i, r_text in enumerate(wrapped_rec[:4]):
                        ws.cell(row=rec_rows[r_i], column=1, value=r_text)
                else:
                    ws["A41"] = ""
                    ws["A42"] = ""
                    ws["A43"] = ""
                    ws["A44"] = ""

                # Footer: Customer, Sales, Reported By (Technician)
                xl_cust = str(cust or "").strip()
                xl_sales = str(
                    c_info.get("sales_person")
                    or data.get("sales_person")
                    or data.get("exp_sales")
                    or data.get("sales")
                    or ""
                ).strip()
                xl_rep = str(
                    reported_by
                    or data.get("reported_by")
                    or data.get("serviced_by")
                    or data.get("tech_name")
                    or ""
                ).strip()
                ws["A45"] = "Customer sign ;"
                ws["B45"] = xl_cust if xl_cust not in ("-", "nan", "none", "None") else ""
                ws["E45"] = xl_sales if xl_sales not in ("-", "nan", "none", "None") else ""
                ws["I45"] = xl_rep if xl_rep not in ("-", "nan", "none", "None") else ""

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        wb.save(output_path)
        return output_path


    # =========================================================================
    # FM-EPS-21: SERVICE EXPENSE FORM (Rev.08, 04/01/70)
    # =========================================================================
    def fill_fm_eps_21(self, data: Dict[str, Any], output_path: str) -> str:
        template = self._get_template_path("FM-EPS-21")
        if not template:
            raise FileNotFoundError("FM-EPS-21 template not found")

        doc = pymupdf.open(template)
        page = doc[0]

        # 0. Cleanly redact template date placeholders (Rev.08 coordinates)
        date_placeholders = [
            pymupdf.Rect(465.0, 136.0, 553.0, 150.5),  # Top Date
            pymupdf.Rect(73.0, 669.5, 127.0, 683.5),   # Tech Date
            pymupdf.Rect(244.0, 669.5, 298.0, 683.5),  # Sr Tech Date
            pymupdf.Rect(420.0, 669.5, 474.0, 683.5),  # Sales Date
            pymupdf.Rect(389.0, 701.5, 505.0, 728.0)   # Manager block (line, title & date)
        ]
        for r in date_placeholders:
            page.add_redact_annot(r, fill=(1, 1, 1))
        page.apply_redactions()

        # Redraw clean crisp underlines for dates
        page.draw_line(pymupdf.Point(466.0, 149.2), pymupdf.Point(551.0, 149.2), color=(0.4, 0.4, 0.4), width=0.5)
        for x0, x1, y_line in [(73.9, 125.5, 681.5), (244.9, 296.5, 681.5), (420.8, 472.4, 681.5)]:
            page.draw_line(pymupdf.Point(x0, y_line), pymupdf.Point(x1, y_line), color=(0.4, 0.4, 0.4), width=0.5)

        # Manager section: Redraw crisp signature underline, title, and date underline
        page.draw_line(pymupdf.Point(390.39, 703.43), pymupdf.Point(502.79, 703.43), color=(0.0, 0.0, 0.0), width=0.73)
        self._insert_centered_text(page, 446.59, 712.5, "Asst. Service Manager / Service Manager", size=8.8, bold=True, color=(0.0, 0.0, 0.0))
        page.draw_line(pymupdf.Point(420.8, 725.5), pymupdf.Point(472.4, 725.5), color=(0.4, 0.4, 0.4), width=0.5)

        # 1. Header: Request No. & Date
        # Request No underline: x=455.9..548.8 (cx=502.4), baseline y=132.5
        # Date underline: x=466.0..551.0 (cx=508.5), baseline y=147.8
        req_no = str(data.get("exp_request_no") or data.get("ticket_no") or data.get("request_no") or "").strip()
        raw_date = data.get("exp_date") or data.get("serviced_date") or data.get("date") or datetime.now().strftime("%Y-%m-%d")
        date_str = self._format_date_dmy(raw_date)

        if req_no:
            self._insert_centered_text(page, 502.4, 132.5, req_no, size=11.5, bold=True)
        if date_str:
            self._insert_centered_text(page, 508.5, 147.8, date_str, size=10.5, bold=True)

        # 2. Box 1: Customer & Job Info (Underlines at y=170.72, 184.77, 198.82)
        cust = str(data.get("exp_customer") or data.get("customer") or "").strip()
        sales_person = str(data.get("exp_sales") or data.get("sales_person") or data.get("sales") or "").strip()
        sales_group = str(data.get("exp_group") or data.get("sales_group") or data.get("group") or "").strip()
        prod_model = str(data.get("exp_product") or data.get("pump_brand") or data.get("brand") or "").strip()
        if prod_model.upper() == "OTHER":
            prod_model = str(data.get("pump_brand") or "").strip()
        io_so = str(data.get("exp_io") or data.get("io_no") or data.get("sales_orders") or data.get("so") or "").strip()
        site_place = str(data.get("exp_place") or data.get("plant") or data.get("site") or "").strip()
        contact = str(data.get("exp_contact") or data.get("contact_person") or "").strip()
        tel = str(data.get("exp_tel") or data.get("contact_no") or "").strip()
        if tel and tel != "-":
            contact = f"{contact} ({tel})" if (contact and contact != "-") else tel

        # Line 1: y=170.72 -> text baseline at y=169.0
        self._insert_text(page, 103.0, 169.0, cust or "-", size=10.5, bold=True, max_w=143)
        self._insert_text(page, 344.0, 169.0, sales_person or "-", size=10.5, bold=True, max_w=94)
        self._insert_centered_text(page, 532.0, 169.0, sales_group or "-", size=9.5)

        # Line 2: y=184.77 -> text baseline at y=183.0
        self._insert_text(page, 103.0, 183.0, prod_model or "-", size=10.5, bold=True, max_w=143)
        self._insert_text(page, 344.0, 183.0, io_so or "-", size=10.5, bold=True, max_w=214)

        # Line 3: y=198.82 -> text baseline at y=197.0
        self._insert_text(page, 103.0, 197.0, site_place or "-", size=10.5, bold=True, max_w=143)
        if contact and contact != "-":
            self._insert_text(page, 364.0, 197.0, contact, size=10.5, bold=True, max_w=193)
        else:
            self._insert_centered_text(page, 460.65, 197.0, "-", size=9.5)

        # 3. Box 2: Job Checkboxes & Expenses (Rev.08 exact bracket centers: Left cx=74.35, Right cx=301.75)
        job_cys = [
            ("exp_job_install", 235.1),
            ("exp_job_startup", 247.4),
            ("exp_job_repair", 259.8),
            ("exp_job_alignment", 272.1),
            ("exp_job_other1", 284.5),
            ("exp_job_other2", 296.8),
            ("exp_job_other3", 309.2)
        ]
        for key, cy in job_cys:
            val = data.get(key)
            if val in [True, "true", "True", "1", 1, "yes", "Yes"]:
                self._insert_tick(page, 74.35, cy, size=8.5, color=(0, 0, 0))
            else:
                self._insert_dash(page, 74.35, cy, size=8.5)

        # Underlines for Other 1, 2, 3 text (x0=150.98..249.50)
        other_txt_map = [
            ("exp_job_other1_text", 289.4),
            ("exp_job_other2_text", 301.7),
            ("exp_job_other3_text", 314.1)
        ]
        for key_txt, y_baseline in other_txt_map:
            txt_val = str(data.get(key_txt) or "").strip()
            self._insert_text(page, 153.0, y_baseline, txt_val if txt_val else "-", size=9, max_w=94)

        # Expenses (Right column): cx = 301.75
        # Underlines for amounts: x0=439.22..561.14 (Center cx = 500.18)
        exp_cys = [
            ("exp_cost_labor", "exp_amt_labor", 235.1, 240.0),
            ("exp_cost_toll", "exp_amt_toll", 247.4, 252.3),
            ("exp_cost_gas", "exp_amt_gas", 259.8, 264.7),
            ("exp_cost_equip", "exp_amt_equip", 272.1, 277.0),
            ("exp_cost_allowance", "exp_amt_allowance", 284.5, 289.4),
            ("exp_cost_hotel", "exp_amt_hotel", 296.8, 301.7),
            ("exp_cost_other", "exp_amt_other", 309.2, 314.1)
        ]
        for chk_key, amt_key, cy, y_baseline in exp_cys:
            c_val = data.get(chk_key)
            a_val = str(data.get(amt_key) or "").strip()
            # Labor fee always defaults to SD-EPS-01 with checkmark
            if chk_key == "exp_cost_labor":
                if not a_val or a_val == "-":
                    a_val = "SD-EPS-01"
                c_val = True

            if c_val in [True, "true", "True", "1", 1, "yes", "Yes"] or (a_val and a_val != "-"):
                self._insert_tick(page, 301.75, cy, size=8.5, color=(0, 0, 0))
            else:
                self._insert_dash(page, 301.75, cy, size=8.5)
            self._insert_centered_text(page, 500.18, y_baseline, a_val if a_val else "-", size=9)

        # Gas distance annotation neatly right of label (x=406..437)
        gas_dist = str(data.get("exp_gas_distance") or data.get("exp_distance") or "").strip()
        if gas_dist and gas_dist != "-":
            self._insert_text(page, 406.0, 264.7, f"({gas_dist} กม.)", size=7.5, max_w=31)

        # 4. Box 3: Work Summary & Time (Rev.08 exact underscore centers: cx=228.9, 348.4, 497.4)
        def _calc_hours_fallback(s_str: str, e_str: str) -> str:
            import re
            def _to_min(val: str):
                t = val.strip().rstrip("น.").replace(" ", "")
                m = re.match(r"^(\d{1,2})[:.](\d{2})$", t)
                if m:
                    h, mn = int(m.group(1)), int(m.group(2))
                elif re.match(r"^(\d{1,2})[:.](\d)$", t):
                    m1 = re.match(r"^(\d{1,2})[:.](\d)$", t)
                    h = int(m1.group(1))
                    d1 = int(m1.group(2))
                    if d1 >= 6:
                        return None
                    mn = d1 * 10
                elif re.match(r"^\d{3,4}$", t):
                    h, mn = int(t[:-2]), int(t[-2:])
                elif re.match(r"^\d{1,2}$", t):
                    h, mn = int(t), 0
                else:
                    return None
                if h < 0 or h > 24 or mn < 0 or mn >= 60 or (h == 24 and mn > 0):
                    return None
                return h * 60 + mn
            sm, em = _to_min(s_str), _to_min(e_str)
            if sm is None or em is None:
                return ""
            diff = em - sm
            if diff < 0:
                diff += 24 * 60
            hh, mm = divmod(int(diff), 60)
            if hh > 0 and mm > 0:
                return f"{hh} ชม. {mm} น."
            if hh > 0:
                return f"{hh} ชม."
            return f"{mm} น."

        summary_rows = [
            ("exp_work_start", "exp_work_end", "exp_work_total", 358.2),
            ("exp_travel_to_start", "exp_travel_to_end", "exp_travel_to_total", 372.2),
            ("exp_travel_back_start", "exp_travel_back_end", "exp_travel_back_total", 386.2)
        ]
        for k_start, k_end, k_tot, y_baseline in summary_rows:
            v_start = str(data.get(k_start) or "").strip()
            v_end = str(data.get(k_end) or "").strip()
            v_tot = str(data.get(k_tot) or "").strip()
            if (not v_tot or v_tot == "-") and v_start and v_end:
                v_tot = _calc_hours_fallback(v_start, v_end)
            self._insert_centered_text(page, 228.9, y_baseline, v_start if v_start else "-", size=9.5)
            self._insert_centered_text(page, 348.4, y_baseline, v_end if v_end else "-", size=9.5)
            self._insert_centered_text(page, 497.4, y_baseline, v_tot if v_tot else "-", size=9.5)

        self._insert_centered_text(page, 150.2, 400.0, str(data.get("exp_distance") or data.get("exp_gas_distance") or "-"), size=9.5)
        self._insert_centered_text(page, 373.5, 400.0, str(data.get("exp_crew_tech") or "-"), size=9.5)
        self._insert_centered_text(page, 483.6, 400.0, str(data.get("exp_crew_sr_tech") or "-"), size=9.5)
        self._insert_centered_text(page, 414.3, 414.0, str(data.get("exp_crew_eng") or "-"), size=9.5)

        # 5. Box 4: ผลการปฏิบัติงาน (Rev.08: 2 rows x 3 cols; Charge To & Fund From removed!)
        result_items = [
            ("exp_res_completed", 74.35, 451.6),
            ("exp_res_in_progress", 224.25, 451.6),
            ("exp_res_pending_approval", 414.80, 451.6),
            ("exp_res_pending_parts", 74.35, 476.3),
            ("exp_res_no_repair", 224.25, 476.3)
        ]
        for key, cx, cy in result_items:
            if data.get(key) in [True, "true", "True", "1", 1, "yes", "Yes"]:
                self._insert_tick(page, cx, cy, size=8.5, color=(0, 0, 0))
            else:
                self._insert_dash(page, cx, cy, size=8.5)

        # 6. Box 5: Additional comments (8 lines in Rev.08, Thai word-boundary wrapped)
        comments = str(data.get("exp_comments") or data.get("comments") or "").strip()
        if comments and comments != "-":
            c_lines = self._wrap_text_px(comments, max_w=502.0, size=9.0, bold=False, first_max_w=402.0)
            line_configs = [
                (154.0, 534.5, 404),
                (52.0, 548.5, 505),
                (52.0, 562.5, 505),
                (52.0, 576.5, 505),
                (52.0, 590.5, 505),
                (52.0, 604.5, 505),
                (52.0, 618.5, 505),
                (52.0, 633.0, 505)
            ]
            for idx, cl in enumerate(c_lines[:8]):
                if cl.strip() and idx < len(line_configs):
                    x_c, y_c, max_wc = line_configs[idx]
                    self._insert_text(page, x_c, y_c, cl.strip(), size=9, max_w=max_wc)
        else:
            self._insert_text(page, 154.0, 534.5, "-", size=9)

        # 7. Names & Dates (Rev.08: Technician prints Name only)
        tech_name = str(data.get("exp_tech_name") or data.get("technician_name") or data.get("tech_name") or data.get("serviced_by") or "").strip()
        if tech_name and tech_name != "-":
            self._insert_centered_text(page, 99.73, 652.0, tech_name, size=11.0, bold=True)
        else:
            self._insert_centered_text(page, 99.73, 652.0, "-", size=9.5)
        tech_date = self._format_date_dmy(data.get("exp_tech_date") or raw_date)
        self._insert_centered_text(page, 99.73, 679.5, tech_date or "-", size=9)

        sr_sig = data.get("exp_sr_tech_sig")
        sr_name = str(data.get("exp_sr_tech_name") or "รณพร").strip()
        if not sr_name or sr_name == "-":
            sr_name = "รณพร"
        if sr_sig:
            self._insert_signature(page, (220, 622, 320, 653), sr_sig)
        elif sr_name and sr_name != "-":
            self._insert_centered_text(page, 270.69, 652.0, sr_name, size=11.0, bold=True)
        else:
            self._insert_centered_text(page, 270.69, 652.0, "-", size=9.5)
        sr_date = self._format_date_dmy(data.get("exp_sr_tech_date") or raw_date)
        self._insert_centered_text(page, 270.69, 679.5, sr_date or "-", size=9)

        sales_sig = data.get("exp_sales_sig") or data.get("signature_cust") or data.get("sig_customer")
        sales_n = str(data.get("exp_sales_name") or sales_person).strip()
        if sales_sig:
            self._insert_signature(page, (396, 622, 496, 653), sales_sig)
        elif sales_n and sales_n != "-":
            self._insert_centered_text(page, 446.59, 652.0, sales_n, size=11.0, bold=True)
        else:
            self._insert_centered_text(page, 446.59, 652.0, "-", size=9.5)
        sales_d = self._format_date_dmy(data.get("exp_sales_date") or raw_date)
        self._insert_centered_text(page, 446.59, 679.5, sales_d or "-", size=9)

        mgr_sig = data.get("exp_mgr_sig")
        mgr_n = str(data.get("exp_mgr_name") or "Paisan Sangawong").strip()
        if not mgr_n or mgr_n in ("-", "ไพศาล"):
            mgr_n = "Paisan Sangawong"
        if mgr_sig:
            self._insert_signature(page, (396, 672, 496, 702), mgr_sig)
        elif mgr_n and mgr_n != "-":
            self._insert_centered_text(page, 446.59, 701.0, mgr_n, size=10.0, bold=True)
        else:
            self._insert_centered_text(page, 446.59, 701.0, "-", size=9.5)
        mgr_d = self._format_date_dmy(data.get("exp_mgr_date") or raw_date)
        self._insert_centered_text(page, 446.59, 723.8, mgr_d or "-", size=9)

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        doc.save(output_path)
        doc.close()
        return output_path
    def generate_service_request_pdf(self, data: Dict[str, Any], output_path: str) -> str:
        """Render official ISO Service Request Form (FM-EPS-28) from pure CRM data matching authentic operational form"""
        doc = pymupdf.open()
        page = doc.new_page(width=595.08, height=841.68) # A4
        if self.has_th_font:
            page.insert_font(fontname="th", fontfile=FONT_TH)
            page.insert_font(fontname="thb", fontfile=FONT_TH_B)

        def _clean(val: Any) -> str:
            if val is None:
                return ""
            s = str(val).strip()
            if s.lower() in ["-", "nan", "none", "null"]:
                return ""
            return s

        def _txt(x, y, txt, size=13, bold=False, color=(0,0,0)):
            if txt is None or txt == "":
                return
            fn = "thb" if bold else "th"
            ff = FONT_TH_B if bold else FONT_TH
            page.insert_text(pymupdf.Point(x, y), str(txt), fontsize=size, fontname=fn, fontfile=ff, color=color)

        # 1. Title
        _txt(220, 80, "Service Request Form", size=18, bold=True)

        # 2. Top Right
        t_no = _clean(data.get("Title") or data.get("RequestNo") or data.get("TicketKey") or data.get("TicketNo") or data.get("ticket_no") or data.get("ticket"))
        raw_created = data.get("Created Time") or data.get("CreatedDate") or data.get("created_time") or ""
        issue_date = ""
        if raw_created and str(raw_created).strip().lower() not in ["-", "nan", "none", "null"]:
            try:
                from datetime import datetime
                raw_clean = str(raw_created).split(".")[0].strip()
                if " " in raw_clean:
                    dt = datetime.strptime(raw_clean, "%Y-%m-%d %H:%M:%S")
                    issue_date = dt.strftime("%Y-%m-%d %I:%M %p")
                else:
                    issue_date = raw_clean
            except Exception:
                issue_date = str(raw_created).strip()

        _txt(335, 108, f"Service Request No. : {t_no}", size=12.0)
        _txt(335, 124, f"Issue Date : {_clean(issue_date)}", size=12.0)

        def _dash_sr(val: Any) -> str:
            if val is None:
                return "-"
            s = str(val).strip()
            if not s or s.lower() in ["nan", "none", "null"]:
                return "-"
            return s

        # 3. Company & Site (wrapped cleanly within A4 margins so nothing ever clips right edge)
        cust = _dash_sr(data.get("Organization Name") or data.get("Customer") or data.get("customer")).replace("Accounts::::", "").strip() or "-"
        contact = _dash_sr(data.get("Site Contact Person") or data.get("ContactPerson") or data.get("contact_person"))
        phone = _dash_sr(data.get("Site Contact Phone") or data.get("ContactPhone") or data.get("contact_phone"))
        addr = _dash_sr(data.get("Address or Site") or data.get("Site") or data.get("site"))

        self._insert_text(page, 68, 155, f"Company name : {cust}", size=12.5, max_w=472.0)
        self._insert_text(page, 68, 175, f"Site Contact Person : {contact}", size=12.5, max_w=472.0)
        self._insert_text(page, 68, 195, f"Site Contact Phone : {phone}", size=12.5, max_w=472.0)
        self._insert_text(page, 68, 215, f"Address / Site : {addr}", size=12.5, max_w=472.0)

        # 4. Two Columns
        so = _dash_sr(data.get("Sales Orders") or data.get("SalesOrder") or data.get("sales_order"))
        prod = _dash_sr(data.get("pump_brand") or data.get("Product") or data.get("ProductCode") or data.get("product"))
        serial = _dash_sr(data.get("Serial Number") or data.get("SerialNo") or data.get("serial_no"))

        req_group = _clean(data.get("Request By Group") or data.get("Group") or data.get("group"))
        assigned_to = _clean(data.get("Assigned To") or data.get("AssignedTo") or data.get("assigned_to"))
        assigned_by = _clean(data.get("Assigned By") or data.get("assigned_by"))
        if req_group and assigned_to:
            req_by = f"{req_group} / {assigned_to.title()}"
        elif req_group:
            req_by = req_group
        elif assigned_to:
            req_by = assigned_to.title()
        elif assigned_by:
            req_by = assigned_by
        else:
            req_by = "-"

        model = _dash_sr(data.get("Model") or data.get("PumpModel") or data.get("pump_model") or data.get("model"))
        typ = _dash_sr(data.get("Type") or data.get("type"))

        _txt(68, 240, f"Sales Order : {so}", size=12.5)
        _txt(68, 256, f"Product : {prod}", size=12.5)
        _txt(68, 272, f"Serial No. : {serial}", size=12.5)

        self._insert_text(page, 275, 240, f"Request By : {req_by}", size=12.5, max_w=265.0)
        self._insert_text(page, 275, 256, f"Pump Model : {model}", size=12.5, max_w=265.0)
        self._insert_text(page, 275, 272, f"Type : {typ}", size=12.5, max_w=265.0)

        # 5. Problem / Detail of work (Thai word-boundary wrapped)
        desc = _clean(data.get("Description") or data.get("ProblemDetail") or data.get("problem_detail") or data.get("detail_of_work"))
        _txt(68, 300, "Problem / Detail of work :", size=12.5)
        
        y_curr = 300
        if desc:
            lines = self._wrap_text_px(desc, max_w=465.0, size=12.5, bold=False, first_max_w=338.0)
            if lines:
                _txt(195, y_curr, lines[0], size=12.5)
                y_curr += 18
                for extra_line in lines[1:]:
                    _txt(68, y_curr, extra_line, size=12.5)
                    y_curr += 18
        else:
            _txt(195, y_curr, "-", size=12.5)

        # 6. Work Require
        y_req_header = max(345, y_curr + 15)
        _txt(66, y_req_header, "Work Require :", size=12.5, bold=True)
        page.draw_line(pymupdf.Point(66, y_req_header + 2.5), pymupdf.Point(145, y_req_header + 2.5), color=(0,0,0), width=0.8)

        items = [
            ("Start up Commissioning :", data.get("Start up Commissioning") or data.get("work_req_startup")),
            ("Inspection :", data.get("Inspection") or data.get("work_req_inspection")),
            ("Reassembly :", data.get("Reassembly") or data.get("work_req_reassembly")),
            ("Spare part Changing or Modification :", data.get("Spare part Changing or Modification") or data.get("work_req_spare")),
            ("Repair :", data.get("Repair") or data.get("work_req_repair")),
            ("Other :", data.get("Other") or data.get("work_req_other"))
        ]
        y_r = y_req_header + 16
        for label, val in items:
            _txt(68, y_r, label, size=12.5)
            is_yes = str(val).strip() in ["1", "1.0", "True", "true", "Yes", "yes"]
            _txt(348, y_r, "Yes" if is_yes else "No", size=12.5)
            y_r += 16

        # 7. Documents & Appointments
        y_doc = y_r + 14
        _txt(67, y_doc, "Including Document :", size=12.5)
        y_doc += 16
        detail_val = _dash_sr(data.get("Detail") or data.get("detail"))
        _txt(67, y_doc, f"Detail : {detail_val}", size=12.5)

        y_app = y_doc + 24
        app_date = _dash_sr(data.get("Appointment Date") or data.get("AppointmentDate") or data.get("appointment_date"))
        if app_date and " " in app_date:
            app_date = app_date.split(" ")[0]
        app_time = _dash_sr(data.get("Appointment Time") or data.get("appointment_time"))
        _txt(66, y_app, f"Appointment Date : {app_date}", size=12.5)
        y_app += 16
        _txt(66, y_app, f"Appointment Time : {app_time}", size=12.5)

        # 8. Service & Assignment
        y_serv = y_app + 24
        serv_by = _dash_sr(data.get("Service By") or data.get("ServiceBy") or data.get("service_by")).replace("|##|", ", ").strip() or "-"
        assigned_by = _dash_sr(data.get("Assigned By") or data.get("AssignedTo") or data.get("assigned_by"))
        comp_d = _dash_sr(data.get("Completed Date") or data.get("CompletedDate") or data.get("completed_date"))
        if comp_d and " " in comp_d:
            comp_d = comp_d.split(" ")[0]

        _txt(67, y_serv, f"Service By : {serv_by}", size=12.5)
        y_serv += 16
        _txt(66, y_serv, f"Assigned By : {assigned_by}", size=12.5)
        y_serv += 16
        _txt(66, y_serv, f"Completed Date : {comp_d}", size=12.5)

        # 9. Footer
        _txt(390, 775, "FM-EPS-28, Rev.05, 21/09/63", size=10)

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        doc.save(output_path)
        doc.close()
        return output_path

    

    def get_or_create_service_request_pdf(self, ticket: str, data: Dict[str, Any], output_dir: str) -> Optional[str]:
        """Generate high-quality, perfectly-formatted A4 ISO Service Request Form (FM-EPS-28) from CRM data matching authentic operational form"""
        ticket_str = str(ticket).strip()
        out_req_pdf = os.path.join(output_dir, f"CRM_REQUEST_{ticket_str}.pdf")

        # Merge with CRM ticket caches if available to ensure all fields are complete
        merged_data = dict(data) if data else {}
        csv_candidates = [
            os.path.join(BASE_DIR, "data", "Tickets.csv"),
            os.path.join(DATA_DIR, "Tickets.csv"),
            r"G:\My Drive\Service_App_Data\Tickets.csv",
            os.path.join(BASE_DIR, "data", "crm_tickets_cache.csv"),
            os.path.join(DATA_DIR, "crm_tickets_cache.csv"),
            os.path.join(BASE_DIR, "data", "CRM Tickets Cache.csv"),
            os.path.join(DATA_DIR, "CRM Tickets Cache.csv"),
            os.path.join(r"g:\Shared drives\Service Report", "หลังบ้าน (Back Office)", "01 Service Report", "Data", "CRM Tickets Cache.csv"),
        ]
        import csv
        for c_path in csv_candidates:
            if os.path.exists(c_path):
                try:
                    with open(c_path, "r", encoding="utf-8-sig", errors="ignore") as cf:
                        reader = csv.DictReader(cf)
                        for r in reader:
                            t_key = str(r.get("TicketKey", "")).strip()
                            t_no = str(r.get("TicketNo", "")).strip()
                            t_title = str(r.get("Title", "")).strip()
                            t_crm = str(r.get("CRM ID", "")).strip()
                            t_num = str(r.get("Ticket Number", "")).strip()
                            if ticket_str in [t_key, t_no, t_title, t_crm, t_num]:
                                for k, v in r.items():
                                    curr = merged_data.get(k)
                                    if v and (curr is None or str(curr).strip().lower() in ["", "-", "nan", "none", "null"]):
                                        merged_data[k] = v
                                break
                except Exception as ex:
                    print(f"[CRM Cache] Error reading cache {c_path}: {ex}")

        # Ensure ticket number is present
        if not merged_data.get("Title") and not merged_data.get("ticket_no"):
            merged_data["Title"] = ticket_str

        # Always generate our crisp, official A4 Service Request Form matching authentic operational form
        try:
            return self.generate_service_request_pdf(merged_data, out_req_pdf)
        except Exception as e:
            print(f"[CRM PDF] Error generating CRM Request PDF: {e}")
            return None

    def merge_pdf_package(self, pdf_paths: List[str], output_path: str) -> str:
        merged_doc = pymupdf.open()
        for path in pdf_paths:
            if path and os.path.exists(path):
                try:
                    src_doc = pymupdf.open(path)
                    merged_doc.insert_pdf(src_doc)
                    src_doc.close()
                except Exception as e:
                    print(f"[MergePdf] Error merging {path}: {e}")

        out_dir = os.path.dirname(output_path)
        if out_dir:
            os.makedirs(out_dir, exist_ok=True)
        merged_doc.save(output_path, garbage=4, deflate=True, clean=True)
        merged_doc.close()
        return output_path
