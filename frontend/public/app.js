/**

 * Siamraj Service Report - Frontend Client Application

 */



// Global State

function stripDraftBloat(draft) {
  if (!draft || typeof draft !== "object") return draft;
  const cleanPhoto = (p) => {
    if (!p || typeof p !== "object") return p;
    const hasServerRef = p.file_path || (p.url && !p.url.startsWith("blob:") && !p.url.startsWith("data:"));
    if (hasServerRef) {
      const { base64, data_url, dataUrl, ...rest } = p;
      return rest;
    }
    return p;
  };
  const cleaned = { ...draft };
  if (Array.isArray(cleaned.photos)) {
    cleaned.photos = cleaned.photos.map(cleanPhoto);
  }
  if (Array.isArray(cleaned.form_instances)) {
    cleaned.form_instances = cleaned.form_instances.map(inst => {
      if (inst && inst.data && Array.isArray(inst.data.photos)) {
        return {
          ...inst,
          data: {
            ...inst.data,
            photos: inst.data.photos.map(cleanPhoto)
          }
        };
      }
      return inst;
    });
  }
  return cleaned;
}

function cleanupBloatedLocalStorage() {
  try {
    const keys = Object.keys(localStorage);
    for (const k of keys) {
      if (k && k.startsWith("siamraj_draft_") && !k.startsWith("siamraj_draft_time_")) {
        const raw = localStorage.getItem(k);
        if (raw && (raw.length > 50000 || raw.includes("data:image/jpeg;base64,"))) {
          try {
            const parsed = JSON.parse(raw);
            const cleaned = stripDraftBloat(parsed);
            localStorage.setItem(k, JSON.stringify(cleaned));
          } catch (_) {}
        }
      }
    }
  } catch (_) {}
}
cleanupBloatedLocalStorage();

const state = {

  currentTicket: null,

  techPad: null,

  custPad: null,
  savedTechSign: "",
  savedCustSign: "",
  savedTechPoints: null,
  savedCustPoints: null,

  photos: [],

  parts: [],

  vikingModels: [],

  gouldsGroups: [],

  currentInspRows: [],

  currentInspModel: "",

  currentInspPIR: "",

  bomPartsCatalog: [],

  currentBomModel: "",

  currentBomDiagram: "",

  photoCovers: [],

  activeCoverId: null,

  activePhotoReportPhotos: [],

  packageInstances: [],

  activeInstanceId: null,

  pumpSets: [],

  activePumpSetId: null,

  pumpProfileCollapsed: false,

  hasUnsavedEdits: false,

  loadedServerUpdatedAt: "",

  packageViewMode: "tab" // "tab" (focused) or "all" (show all forms)

};

const JOB_LEVEL_CODES = ["FM-EPS-21", "FM-EPS-45"];

const PUMP_SET_COLORS = [
  { dot: "bg-blue-400", active: "bg-blue-600 text-white border-blue-400 ring-2 ring-blue-400/50", inactive: "bg-slate-800/90 text-slate-200 border-slate-700 hover:border-blue-500/70", cardBorder: "border-l-4 border-l-blue-500", badge: "bg-blue-500/20 text-blue-200" },
  { dot: "bg-emerald-400", active: "bg-emerald-600 text-white border-emerald-400 ring-2 ring-emerald-400/50", inactive: "bg-slate-800/90 text-slate-200 border-slate-700 hover:border-emerald-500/70", cardBorder: "border-l-4 border-l-emerald-500", badge: "bg-emerald-500/20 text-emerald-200" },
  { dot: "bg-amber-400", active: "bg-amber-600 text-white border-amber-400 ring-2 ring-amber-400/50", inactive: "bg-slate-800/90 text-slate-200 border-slate-700 hover:border-amber-500/70", cardBorder: "border-l-4 border-l-amber-500", badge: "bg-amber-500/20 text-amber-200" },
  { dot: "bg-purple-400", active: "bg-purple-600 text-white border-purple-400 ring-2 ring-purple-400/50", inactive: "bg-slate-800/90 text-slate-200 border-slate-700 hover:border-purple-500/70", cardBorder: "border-l-4 border-l-purple-500", badge: "bg-purple-500/20 text-purple-200" },
  { dot: "bg-rose-400", active: "bg-rose-600 text-white border-rose-400 ring-2 ring-rose-400/50", inactive: "bg-slate-800/90 text-slate-200 border-slate-700 hover:border-rose-500/70", cardBorder: "border-l-4 border-l-rose-500", badge: "bg-rose-500/20 text-rose-200" },
  { dot: "bg-cyan-400", active: "bg-cyan-600 text-white border-cyan-400 ring-2 ring-cyan-400/50", inactive: "bg-slate-800/90 text-slate-200 border-slate-700 hover:border-cyan-500/70", cardBorder: "border-l-4 border-l-cyan-500", badge: "bg-cyan-500/20 text-cyan-200" }
];

function isJobLevelCode(code) {
  return JOB_LEVEL_CODES.includes(code);
}

function getPumpSetColor(ps) {
  const idx = Math.max(0, ((ps?.num || 1) - 1)) % PUMP_SET_COLORS.length;
  return PUMP_SET_COLORS[idx];
}

function createDefaultPumpSet(num = 1, seed = {}) {
  return {
    id: seed.id || `pump_${num}`,
    num: num,
    label: seed.label || `ปั๊มตัวที่ ${num}`,
    pump_brand: seed.pump_brand || "VIKING",
    pump_model: seed.pump_model || "",
    serial_no: seed.serial_no || "",
    pump_code: seed.pump_code || "",
    motor_brand: seed.motor_brand || "",
    motor_kw: seed.motor_kw || "",
    motor_rpm: seed.motor_rpm || "",
    motor_max_amp: seed.motor_max_amp || "",
    gear_brand: seed.gear_brand || "",
    gear_ratio: seed.gear_ratio || "",
    gear_model: seed.gear_model || "",
    gear_serial: seed.gear_serial || ""
  };
}

function ensurePumpSetsInitialized(seedData = null) {
  if (!Array.isArray(state.pumpSets) || state.pumpSets.length === 0) {
    let seed = {};
    if (seedData && typeof seedData === "object") {
      seed = {
        pump_brand: seedData.pump_brand || seedData.brand || "VIKING",
        pump_model: seedData.pump_model || seedData.model || "",
        serial_no: seedData.serial_no || "",
        pump_code: seedData.pump_code || "",
        motor_brand: seedData.motor_brand || "",
        motor_kw: seedData.motor_kw || "",
        motor_rpm: seedData.motor_rpm || "",
        motor_max_amp: seedData.motor_max_amp || "",
        gear_brand: seedData.gear_brand || "",
        gear_ratio: seedData.gear_ratio || "",
        gear_model: seedData.gear_model || "",
        gear_serial: seedData.gear_serial || ""
      };
    }
    // Also check existing pump-level instances for equipment seed (legacy migration)
    const firstPumpInst = (state.packageInstances || []).find(i => !isJobLevelCode(i.code) && i.data);
    if (firstPumpInst && firstPumpInst.data) {
      const idata = firstPumpInst.data;
      if (!seed.pump_brand || seed.pump_brand === "VIKING") seed.pump_brand = idata.pump_brand || idata.sheet_brand || idata.brand || seed.pump_brand || "VIKING";
      if (!seed.pump_model) seed.pump_model = idata.pump_model || idata.sheet_model || idata.model || "";
      if (!seed.serial_no) seed.serial_no = idata.serial_no || idata.sheet_serial || "";
      if (!seed.pump_code) seed.pump_code = idata.pump_code || idata.sheet_code || "";
      if (!seed.motor_brand) seed.motor_brand = idata.motor_brand || "";
      if (!seed.motor_kw) seed.motor_kw = idata.motor_kw || "";
      if (!seed.motor_rpm) seed.motor_rpm = idata.motor_rpm || "";
      if (!seed.motor_max_amp) seed.motor_max_amp = idata.motor_max_amp || "";
      if (!seed.gear_brand) seed.gear_brand = idata.gear_brand || "";
      if (!seed.gear_ratio) seed.gear_ratio = idata.gear_ratio || "";
      if (!seed.gear_model) seed.gear_model = idata.gear_model || "";
      if (!seed.gear_serial) seed.gear_serial = idata.gear_serial || "";
    }
    state.pumpSets = [createDefaultPumpSet(1, seed)];
  }

  const validIds = new Set(state.pumpSets.map(p => p.id));
  const defaultPsId = state.pumpSets[0].id;
  (state.packageInstances || []).forEach(inst => {
    if (isJobLevelCode(inst.code)) {
      inst.pumpSetId = null;
    } else if (!inst.pumpSetId || !validIds.has(inst.pumpSetId)) {
      inst.pumpSetId = defaultPsId;
    }
  });

  if (!state.activePumpSetId || !validIds.has(state.activePumpSetId)) {
    state.activePumpSetId = defaultPsId;
  }
  return state.pumpSets.find(p => p.id === state.activePumpSetId) || state.pumpSets[0];
}

function getActivePumpSet() {
  return ensurePumpSetsInitialized();
}

function getPhotoSetKey(inst) {
  return inst?.pumpSetId || state.activePumpSetId || "pump_1";
}

function filterPhotosForPumpSet(serverPhotos, pumpSetId) {
  if (!Array.isArray(serverPhotos) || serverPhotos.length === 0) return [];
  const firstPsId = (state.pumpSets && state.pumpSets[0]) ? state.pumpSets[0].id : "pump_1";
  const isFirstPump = (pumpSetId === firstPsId || pumpSetId === "pump_1");
  return serverPhotos.filter(p => {
    const cid = p.cover_id || "";
    if (cid === pumpSetId) return true;
    if (isFirstPump && (!cid || cid === "cover_1" || cid === "pump_1")) return true;
    return false;
  });
}

function applyPumpProfileToInstanceData(inst, ps) {
  if (!inst || !ps || isJobLevelCode(inst.code)) return;
  if (!inst.data) inst.data = {};
  const d = inst.data;
  const brand = ps.pump_brand_is_other ? (ps.pump_brand || "") : (ps.pump_brand || "VIKING");
  const brandUpper = brand.toUpperCase();
  const isKnownBrand = ["VIKING", "GOULDS"].includes(brandUpper);

  if (inst.code === "FM-EPS-23" || inst.code === "FM-EPS-22") {
    d.pump_brand = brand;
    d.pump_model = ps.pump_model || "";
    d.serial_no = ps.serial_no || "";
    d.pump_code = ps.pump_code || "";
    d.sheet_model = ps.pump_model || "";
    d.sheet_serial = ps.serial_no || "";
    d.sheet_code = ps.pump_code || "";
    d.motor_brand = ps.motor_brand || "";
    d.motor_kw = ps.motor_kw || "";
    d.motor_rpm = ps.motor_rpm || "";
    d.motor_max_amp = ps.motor_max_amp || "";
    d.gear_brand = ps.gear_brand || "";
    d.gear_ratio = ps.gear_ratio || "";
    d.gear_model = ps.gear_model || "";
    d.gear_serial = ps.gear_serial || "";
  } else if (inst.code === "FM-EPS-31") {
    d.pump_brand = brand;
    d.brand = brand;
    d.sheet_brand = brand;
    d.brand_select = isKnownBrand ? brandUpper : "OTHER";
    d.brand_custom = isKnownBrand ? "" : brand;
    d.pump_model = ps.pump_model || "";
    d.model = ps.pump_model || "";
    d.sheet_model = ps.pump_model || "";
    d.inspModelInput = ps.pump_model || "";
    d.serial_no = ps.serial_no || "";
    d.sheet_serial = ps.serial_no || "";
    d.pump_code = ps.pump_code || "";
    d.sheet_code = ps.pump_code || "";
  } else if (inst.code === "FM-EPS-25") {
    d.pump_brand = brand;
    d.parts_brand = isKnownBrand ? brandUpper : "OTHER";
    d.parts_brand_custom = isKnownBrand ? "" : brand;
    d.pump_model = ps.pump_model || "";
    d.sheet_model = ps.pump_model || "";
    d.parts_model_input = ps.pump_model || "";
    d.serial_no = ps.serial_no || "";
    d.sheet_serial = ps.serial_no || "";
    d.pump_code = ps.pump_code || "";
    d.sheet_code = ps.pump_code || "";
  } else if (inst.code === "PHOTO_REPORT") {
    d.pump_brand = brand;
    d.brand = brand;
    d.model = ps.pump_model || "";
    d.pump_model = ps.pump_model || "";
    d.serial_no = ps.serial_no || "";
  } else if (inst.code === "FM-EPS-33") {
    d.del_pump_brand = brand;
    d.pump_brand = brand;
    d.del_pump_model = ps.pump_model || "";
    d.pump_model = ps.pump_model || "";
    d.del_serial_no = ps.serial_no || "";
    d.serial_no = ps.serial_no || "";
  }
}

function applyPumpProfileToActiveDom(ps) {
  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
  if (!activeInst || !ps || isJobLevelCode(activeInst.code) || activeInst.pumpSetId !== ps.id) return;
  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) el.value = val || "";
  };
  const brand = ps.pump_brand_is_other ? (ps.pump_brand || "") : (ps.pump_brand || "VIKING");
  const brandUpper = brand.toUpperCase();
  const isKnownBrand = ["VIKING", "GOULDS"].includes(brandUpper);

  if (activeInst.code === "FM-EPS-23") {
    setVal("sr_pump_brand", brand);
    setVal("sr_pump_model", ps.pump_model);
    setVal("sr_serial_no", ps.serial_no);
    setVal("sr_pump_code", ps.pump_code);
    setVal("sr_motor_brand", ps.motor_brand);
    setVal("sr_motor_kw", ps.motor_kw);
    setVal("sr_motor_rpm", ps.motor_rpm);
    setVal("sr_motor_max_amp", ps.motor_max_amp);
    setVal("sr_gear_brand", ps.gear_brand);
    setVal("sr_gear_ratio", ps.gear_ratio);
    setVal("sr_gear_model", ps.gear_model);
    setVal("sr_gear_serial", ps.gear_serial);
  } else if (activeInst.code === "FM-EPS-22") {
    setVal("cr_pump_brand", brand);
    setVal("cr_sheet_model", ps.pump_model);
    setVal("cr_sheet_serial", ps.serial_no);
    setVal("cr_sheet_code", ps.pump_code);
    setVal("cr_motor_brand", ps.motor_brand);
    setVal("cr_motor_kw", ps.motor_kw);
    setVal("cr_motor_rpm", ps.motor_rpm);
    setVal("cr_motor_max_amp", ps.motor_max_amp);
    setVal("cr_gear_brand", ps.gear_brand);
    setVal("cr_gear_ratio", ps.gear_ratio);
    setVal("cr_gear_model", ps.gear_model);
    setVal("cr_gear_serial", ps.gear_serial);
  } else if (activeInst.code === "FM-EPS-31") {
    setVal("insp_sheet_brand", brand);
    setVal("insp_sheet_model", ps.pump_model);
    setVal("insp_sheet_serial", ps.serial_no);
    setVal("insp_sheet_code", ps.pump_code);
    setVal("inspModelInput", ps.pump_model);
    const bs = document.getElementById("inspBrandSelect");
    if (bs && document.activeElement !== bs) {
      bs.value = isKnownBrand ? brandUpper : "OTHER";
      setVal("inspBrandCustomInput", isKnownBrand ? "" : brand);
      if (typeof onBrandChange === "function") onBrandChange();
    }
  } else if (activeInst.code === "FM-EPS-25") {
    setVal("parts_sheet_model", ps.pump_model);
    setVal("parts_sheet_serial", ps.serial_no);
    setVal("parts_sheet_code", ps.pump_code);
    setVal("partsModelInput", ps.pump_model);
    const pbs = document.getElementById("partsBrandSelect");
    if (pbs && document.activeElement !== pbs) {
      pbs.value = isKnownBrand ? brandUpper : "OTHER";
      setVal("partsBrandCustomInput", isKnownBrand ? "" : brand);
      if (typeof onPartsBrandChange === "function") onPartsBrandChange();
    }
  } else if (activeInst.code === "PHOTO_REPORT") {
    setVal("photo_pump", brand);
    setVal("photo_model", ps.pump_model);
    setVal("photo_serial", ps.serial_no);
    const titleDisp = document.getElementById("currentCoverTitleDisplay");
    const upDisp = document.getElementById("uploadCoverTargetDisplay");
    const dispLabel = ps.serial_no ? `${ps.label} (S/N: ${ps.serial_no})` : ps.label;
    if (titleDisp) titleDisp.innerText = dispLabel;
    if (upDisp) upDisp.innerText = dispLabel;
  } else if (activeInst.code === "FM-EPS-33") {
    setVal("del_pump_brand", brand);
    setVal("del_pump_model", ps.pump_model);
    setVal("del_serial_no", ps.serial_no);
  }
}

function syncEquipmentFromFormToPumpSet(inst) {
  if (!inst || !inst.data || isJobLevelCode(inst.code) || !inst.pumpSetId) return;
  const ps = state.pumpSets.find(p => p.id === inst.pumpSetId);
  if (!ps) return;
  const d = inst.data;
  let changed = false;
  const pull = (psKey, val) => {
    if (val !== undefined && val !== null && String(val).trim() !== "" && ps[psKey] !== String(val).trim()) {
      ps[psKey] = String(val).trim();
      changed = true;
    }
  };
  if (inst.code === "FM-EPS-23" || inst.code === "FM-EPS-22") {
    pull("pump_brand", d.pump_brand);
    pull("pump_model", d.pump_model || d.sheet_model);
    pull("serial_no", d.serial_no || d.sheet_serial);
    pull("pump_code", d.pump_code || d.sheet_code);
    pull("motor_brand", d.motor_brand);
    pull("motor_kw", d.motor_kw);
    pull("motor_rpm", d.motor_rpm);
    pull("motor_max_amp", d.motor_max_amp);
    pull("gear_brand", d.gear_brand);
    pull("gear_ratio", d.gear_ratio);
    pull("gear_model", d.gear_model);
    pull("gear_serial", d.gear_serial);
  } else if (inst.code === "FM-EPS-31") {
    pull("pump_brand", d.sheet_brand || d.pump_brand || d.brand);
    pull("pump_model", d.sheet_model || d.pump_model || d.model);
    pull("serial_no", d.sheet_serial || d.serial_no);
    pull("pump_code", d.sheet_code || d.pump_code);
  } else if (inst.code === "FM-EPS-25") {
    pull("pump_brand", d.pump_brand || d.parts_brand_custom || d.parts_brand);
    pull("pump_model", d.sheet_model || d.pump_model);
    pull("serial_no", d.sheet_serial || d.serial_no);
    pull("pump_code", d.sheet_code || d.pump_code);
  } else if (inst.code === "PHOTO_REPORT") {
    pull("pump_brand", d.pump_brand || d.brand);
    pull("pump_model", d.model || d.pump_model);
    pull("serial_no", d.serial_no);
  } else if (inst.code === "FM-EPS-33") {
    pull("pump_brand", d.del_pump_brand || d.pump_brand);
    pull("pump_model", d.del_pump_model || d.pump_model);
    pull("serial_no", d.del_serial_no || d.serial_no);
  }
  if (changed) {
    // Propagate updated equipment profile to sibling forms in the SAME pump set
    state.packageInstances.forEach(sib => {
      if (sib.id !== inst.id && !isJobLevelCode(sib.code) && sib.pumpSetId === ps.id) {
        applyPumpProfileToInstanceData(sib, ps);
      }
    });
    renderPumpProfileCard();
  }
}

// Bidirectional sign-off field mapping between FM-EPS-25 (รายการเปลี่ยนชิ้นส่วน) and FM-EPS-31 (Inspection)
// Strictly isolated within the SAME Pump Set (pumpSetId)
const PARTS_INSP_SIGNOFF_PAIRS = [
  // Incoming Check
  ["parts_incoming_req_no", "insp_incoming_req_no"],
  ["parts_incoming_tech", "tech_incoming_name"],
  ["parts_incoming_date", "insp_incoming_date"],
  ["parts_incoming_approve", "approve_incoming_name"],
  ["parts_incoming_approve_date", "insp_approve_incoming_date"],
  // Final Check
  ["parts_final_req_no", "insp_final_req_no"],
  ["parts_final_tech", "tech_final_name"],
  ["parts_final_date", "insp_final_date"],
  ["parts_final_approve", "approve_final_name"],
  ["parts_final_approve_date", "insp_approve_final_date"]
];

function syncSignoffsBetweenPartsAndInspection(inst, prevData) {
  if (!inst || !inst.data || !inst.pumpSetId) return;
  if (inst.code !== "FM-EPS-25" && inst.code !== "FM-EPS-31") return;
  const isParts = inst.code === "FM-EPS-25";
  const siblings = (state.packageInstances || []).filter(
    s => s && s.id !== inst.id && (s.code === "FM-EPS-25" || s.code === "FM-EPS-31") && s.pumpSetId === inst.pumpSetId
  );
  if (siblings.length === 0) return;

  siblings.forEach(sib => {
    if (!sib.data) sib.data = {};
    const sibIsParts = sib.code === "FM-EPS-25";
    PARTS_INSP_SIGNOFF_PAIRS.forEach(([k25, k31]) => {
      const srcKey = isParts ? k25 : k31;
      const dstKey = sibIsParts ? k25 : k31;
      const prevVal = String(prevData?.[srcKey] ?? "").trim();
      const newVal = String(inst.data?.[srcKey] ?? "").trim();
      const sibVal = String(sib.data?.[dstKey] ?? "").trim();

      if (newVal !== prevVal) {
        // Explicit user edit or clear -> propagate directly to sibling
        sib.data[dstKey] = newVal;
      } else if (newVal !== "" && sibVal === "") {
        // Backfill blank sibling field from already-filled source
        sib.data[dstKey] = newVal;
      }
    });
  });
}

function backfillEmptySignoffsFromSibling(inst, preferSiblingNonEmpty = false) {
  if (!inst || !inst.pumpSetId) return;
  if (inst.code !== "FM-EPS-25" && inst.code !== "FM-EPS-31") return;
  const isParts = inst.code === "FM-EPS-25";
  const sibCode = isParts ? "FM-EPS-31" : "FM-EPS-25";
  const sib = (state.packageInstances || []).find(
    s => s && s.id !== inst.id && s.code === sibCode && s.pumpSetId === inst.pumpSetId && s.data
  );
  if (!sib) return;
  if (!inst.data) inst.data = {};

  PARTS_INSP_SIGNOFF_PAIRS.forEach(([k25, k31]) => {
    const dstKey = isParts ? k25 : k31;
    const srcKey = isParts ? k31 : k25;
    const sibVal = String(sib.data?.[srcKey] ?? "").trim();
    const curVal = String(inst.data?.[dstKey] ?? "").trim();
    if (sibVal !== "" && (preferSiblingNonEmpty || curVal === "")) {
      inst.data[dstKey] = sibVal;
    }
  });
}

function togglePumpProfileCard() {
  state.pumpProfileCollapsed = !state.pumpProfileCollapsed;
  renderPumpProfileCard();
}

function renderPumpProfileCard() {
  const card = document.getElementById("pumpSetProfileCard");
  if (!card) return;
  const activePs = ensurePumpSetsInitialized();
  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);

  // Hide Pump Profile Card when viewing Job-Level forms (Service Expense / Satisfaction)
  if (activeInst && isJobLevelCode(activeInst.code)) {
    card.classList.add("hidden");
    return;
  }
  card.classList.remove("hidden");

  const color = getPumpSetColor(activePs);
  card.className = `bg-white rounded-xl shadow-sm border border-slate-200 ${color.cardBorder} overflow-hidden transition-all`;

  const dot = document.getElementById("pumpProfileColorDot");
  if (dot) dot.className = `w-3 h-3 rounded-full ${color.dot} shrink-0`;

  const titleEl = document.getElementById("pumpProfileTitle");
  if (titleEl) titleEl.innerText = `ข้อมูลอุปกรณ์ประจำ${activePs.label} (กรอกครั้งเดียว ซิงค์ทุกใบในชุดนี้)`;

  const summaryParts = [];
  if (activePs.pump_brand) summaryParts.push(activePs.pump_brand);
  if (activePs.pump_model) summaryParts.push(activePs.pump_model);
  if (activePs.serial_no) summaryParts.push(`S/N: ${activePs.serial_no}`);
  if (activePs.pump_code) summaryParts.push(`Code: ${activePs.pump_code}`);
  const summaryEl = document.getElementById("pumpProfileSummary");
  if (summaryEl) {
    summaryEl.innerText = summaryParts.length > 0 ? summaryParts.join(" • ") : "ยังไม่ได้ระบุรุ่นปั๊ม";
  }

  const PRESET_BRANDS = ["VIKING", "GOULDS", "ROBUSCHI", "SUNDYNE"];
  const brandSelEl = document.getElementById("ps_pump_brand");
  const brandCustomEl = document.getElementById("ps_pump_brand_custom");
  const rawBrand = String(activePs.pump_brand || "").trim();
  const isCustomBrand = Boolean(activePs.pump_brand_is_other) || (rawBrand !== "" && !PRESET_BRANDS.includes(rawBrand.toUpperCase()));

  if (brandSelEl && document.activeElement !== brandSelEl) {
    if (isCustomBrand) {
      brandSelEl.value = "Other";
    } else if (rawBrand) {
      brandSelEl.value = rawBrand.toUpperCase();
    } else {
      brandSelEl.value = "VIKING";
    }
  }
  if (brandCustomEl) {
    if (isCustomBrand) {
      brandCustomEl.classList.remove("hidden");
      if (document.activeElement !== brandCustomEl) {
        brandCustomEl.value = (rawBrand && rawBrand.toLowerCase() !== "other") ? rawBrand : "";
      }
    } else {
      brandCustomEl.classList.add("hidden");
      if (document.activeElement !== brandCustomEl) brandCustomEl.value = "";
    }
  }

  const fields = [
    ["ps_pump_model", activePs.pump_model || ""],
    ["ps_serial_no", activePs.serial_no || ""],
    ["ps_pump_code", activePs.pump_code || ""],
    ["ps_motor_brand", activePs.motor_brand || ""],
    ["ps_motor_kw", activePs.motor_kw || ""],
    ["ps_motor_rpm", activePs.motor_rpm || ""],
    ["ps_motor_max_amp", activePs.motor_max_amp || ""],
    ["ps_gear_brand", activePs.gear_brand || ""],
    ["ps_gear_ratio", activePs.gear_ratio || ""],
    ["ps_gear_model", activePs.gear_model || ""],
    ["ps_gear_serial", activePs.gear_serial || ""]
  ];
  fields.forEach(([id, val]) => {
    const el = document.getElementById(id);
    if (el && document.activeElement !== el) el.value = val;
  });

  const body = document.getElementById("pumpProfileBody");
  const toggleText = document.getElementById("pumpProfileToggleText");
  const chevron = document.getElementById("pumpProfileChevron");
  if (body) body.classList.toggle("hidden", !!state.pumpProfileCollapsed);
  if (toggleText) toggleText.innerText = state.pumpProfileCollapsed ? "แสดง" : "ซ่อน";
  if (chevron) chevron.style.transform = state.pumpProfileCollapsed ? "rotate(180deg)" : "rotate(0deg)";
}

function onPumpProfileBrandChange() {
  const sel = document.getElementById("ps_pump_brand");
  const customEl = document.getElementById("ps_pump_brand_custom");
  if (sel && customEl) {
    if (sel.value === "Other") {
      customEl.classList.remove("hidden");
      setTimeout(() => customEl.focus(), 30);
    } else {
      customEl.classList.add("hidden");
      customEl.value = "";
    }
  }
  onPumpProfileInput();
}

function onPumpProfileInput() {
  const activePs = getActivePumpSet();
  if (!activePs) return;
  const selVal = document.getElementById("ps_pump_brand")?.value?.trim() || "";
  const customEl = document.getElementById("ps_pump_brand_custom");
  if (selVal === "Other") {
    activePs.pump_brand_is_other = true;
    if (customEl) customEl.classList.remove("hidden");
    activePs.pump_brand = customEl?.value?.trim() || "";
  } else {
    activePs.pump_brand_is_other = false;
    if (customEl) customEl.classList.add("hidden");
    activePs.pump_brand = selVal || "VIKING";
  }
  activePs.pump_model = document.getElementById("ps_pump_model")?.value?.trim() || "";
  activePs.serial_no = document.getElementById("ps_serial_no")?.value?.trim() || "";
  activePs.pump_code = document.getElementById("ps_pump_code")?.value?.trim() || "";
  activePs.motor_brand = document.getElementById("ps_motor_brand")?.value?.trim() || "";
  activePs.motor_kw = document.getElementById("ps_motor_kw")?.value?.trim() || "";
  activePs.motor_rpm = document.getElementById("ps_motor_rpm")?.value?.trim() || "";
  activePs.motor_max_amp = document.getElementById("ps_motor_max_amp")?.value?.trim() || "";
  activePs.gear_brand = document.getElementById("ps_gear_brand")?.value?.trim() || "";
  activePs.gear_ratio = document.getElementById("ps_gear_ratio")?.value?.trim() || "";
  activePs.gear_model = document.getElementById("ps_gear_model")?.value?.trim() || "";
  activePs.gear_serial = document.getElementById("ps_gear_serial")?.value?.trim() || "";

  // Live propagate to all forms inside THIS Pump Set
  state.packageInstances.forEach(inst => {
    if (!isJobLevelCode(inst.code) && inst.pumpSetId === activePs.id) {
      applyPumpProfileToInstanceData(inst, activePs);
    }
  });
  applyPumpProfileToActiveDom(activePs);

  // Update summary & Pump Set tab label without stealing focus
  const summaryParts = [];
  if (activePs.pump_brand) summaryParts.push(activePs.pump_brand);
  if (activePs.pump_model) summaryParts.push(activePs.pump_model);
  if (activePs.serial_no) summaryParts.push(`S/N: ${activePs.serial_no}`);
  if (activePs.pump_code) summaryParts.push(`Code: ${activePs.pump_code}`);
  const summaryEl = document.getElementById("pumpProfileSummary");
  if (summaryEl) summaryEl.innerText = summaryParts.length > 0 ? summaryParts.join(" • ") : "ยังไม่ได้ระบุรุ่นปั๊ม";
  if (window._pumpBarRenderTimer) clearTimeout(window._pumpBarRenderTimer);
  window._pumpBarRenderTimer = setTimeout(() => {
    renderPumpSetsBarOnly();
  }, 220);
  state.hasUnsavedEdits = true;
  if (typeof scheduleAutoSaveDraft === "function") scheduleAutoSaveDraft();
}

function addPumpSet() {
  saveCurrentActiveInstanceData(true);
  ensurePumpSetsInitialized();
  let nextNum = Math.max(0, ...state.pumpSets.map(p => p.num || 1)) + 1;
  let newId = `pump_${nextNum}`;
  while (state.pumpSets.some(p => p.id === newId)) {
    nextNum++;
    newId = `pump_${nextNum}`;
  }
  const newPs = createDefaultPumpSet(nextNum, { id: newId });
  state.pumpSets.push(newPs);
  state.activePumpSetId = newPs.id;
  state.pumpProfileCollapsed = false;
  state.activeInstanceId = null;
  state.hasUnsavedEdits = true;
  renderPackageTabs();
  applyPackageViewMode();
  syncDraftAfterFormChange();
  setTimeout(() => {
    const mEl = document.getElementById("ps_pump_model");
    if (mEl) mEl.focus();
  }, 50);
  showToast(`เพิ่มชุด "${newPs.label}" เรียบร้อยแล้ว กรอกรุ่นปั๊มด้านบนแล้วเลือกใบงานที่ต้องการได้เลย`);
}

function selectPumpSet(pumpSetId) {
  if (!pumpSetId) return;
  saveCurrentActiveInstanceData(true);
  ensurePumpSetsInitialized();
  const targetPs = state.pumpSets.find(p => p.id === pumpSetId);
  if (!targetPs) return;
  state.activePumpSetId = pumpSetId;
  const firstFormInSet = state.packageInstances.find(i => !isJobLevelCode(i.code) && i.pumpSetId === pumpSetId);
  if (firstFormInSet) {
    selectPackageInstance(firstFormInSet.id);
  } else {
    state.activeInstanceId = null;
    renderPackageTabs();
    applyPackageViewMode();
  }
}

function removePumpSet(pumpSetId) {
  ensurePumpSetsInitialized();
  const ps = state.pumpSets.find(p => p.id === pumpSetId);
  if (!ps) return;
  const formsInSet = state.packageInstances.filter(i => !isJobLevelCode(i.code) && i.pumpSetId === pumpSetId);
  if (state.pumpSets.length <= 1) {
    if (formsInSet.length === 0) {
      showToast("ต้องมีชุดปั๊มอย่างน้อย 1 ชุดในรายงานนี้");
      return;
    }
    if (!confirm(`ต้องการล้างใบงานทั้งหมดใน "${ps.label}" (${formsInSet.length} ใบงาน) ใช่หรือไม่?`)) return;
    state.packageInstances = state.packageInstances.filter(i => i.pumpSetId !== pumpSetId);
    state.activeInstanceId = null;
    renderPackageTabs();
    applyPackageViewMode();
    syncDraftAfterFormChange();
    showToast(`ล้างใบงานใน "${ps.label}" เรียบร้อยแล้ว`);
    return;
  }
  if (!confirm(`ต้องการลบชุด "${ps.label}" พร้อมใบงานทั้งหมดในชุดนี้ (${formsInSet.length} ใบงาน) ใช่หรือไม่?`)) return;
  state.packageInstances = state.packageInstances.filter(i => i.pumpSetId !== pumpSetId);
  state.pumpSets = state.pumpSets.filter(p => p.id !== pumpSetId);
  if (state.activePumpSetId === pumpSetId) {
    state.activePumpSetId = state.pumpSets[0].id;
  }
  const stillActive = state.packageInstances.find(i => i.id === state.activeInstanceId);
  if (!stillActive) {
    const nextInActiveSet = state.packageInstances.find(i => !isJobLevelCode(i.code) && i.pumpSetId === state.activePumpSetId);
    state.activeInstanceId = nextInActiveSet ? nextInActiveSet.id : null;
  }
  renderPackageTabs();
  if (state.activeInstanceId) {
    selectPackageInstance(state.activeInstanceId);
  } else {
    applyPackageViewMode();
  }
  syncDraftAfterFormChange();
  showToast(`ลบชุด "${ps.label}" เรียบร้อยแล้ว`);
}

function renderPumpSetsBarOnly() {
  const bar = document.getElementById("pumpSetsBar");
  if (!bar) return;
  const activePs = ensurePumpSetsInitialized();
  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
  const isJobLevelActive = !!(activeInst && isJobLevelCode(activeInst.code));

  const pillsHtml = state.pumpSets.map(ps => {
    const color = getPumpSetColor(ps);
    const formsCount = state.packageInstances.filter(i => !isJobLevelCode(i.code) && i.pumpSetId === ps.id).length;
    const isActive = !isJobLevelActive && ps.id === activePs.id;
    const snTag = ps.serial_no ? ` <span class="opacity-90 font-normal">(S/N: ${ps.serial_no})</span>` : "";
    return `
      <div onclick="selectPumpSet('${ps.id}')"
           class="group cursor-pointer px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold border flex items-center space-x-2 transition shrink-0 whitespace-nowrap ${isActive ? color.active + ' shadow-md' : color.inactive}">
        <span class="w-2.5 h-2.5 rounded-full ${isActive ? 'bg-white' : color.dot} shrink-0"></span>
        <span>${ps.label}${snTag}</span>
        <span class="text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${isActive ? 'bg-black/20 text-white' : color.badge}">${formsCount} ใบ</span>
        ${state.pumpSets.length > 1 ? `
          <button type="button" onclick="event.stopPropagation(); removePumpSet('${ps.id}')" title="ลบชุด${ps.label}" class="ml-0.5 p-0.5 rounded-full hover:bg-black/25 text-white/80 hover:text-white transition cursor-pointer">
            <i data-lucide="x" class="w-3 h-3"></i>
          </button>
        ` : ""}
      </div>
    `;
  }).join("");

  const nextNum = Math.max(0, ...state.pumpSets.map(p => p.num || 1)) + 1;
  bar.innerHTML = pillsHtml + `
    <button type="button" onclick="addPumpSet()" class="px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-blue-600/30 border border-dashed border-slate-600 hover:border-blue-400 text-blue-300 hover:text-white text-xs font-semibold flex items-center space-x-1 transition cursor-pointer shrink-0 whitespace-nowrap">
      <i data-lucide="plus" class="w-3.5 h-3.5"></i>
      <span>เพิ่มปั๊มตัวที่ ${nextNum}</span>
    </button>
  `;
  const activeFormsLbl = document.getElementById("activePumpSetFormsLabel");
  if (activeFormsLbl) {
    activeFormsLbl.innerText = `ใบงานในชุด ${activePs.label}${activePs.serial_no ? ' (S/N: ' + activePs.serial_no + ')' : ''}:`;
  }
  initIcons();
}



function appendProblemTag(inputId, tag) {
  const el = document.getElementById(inputId);
  if (!el) return;
  const cur = el.value.trim();
  if (!cur) {
    el.value = tag;
  } else if (!cur.includes(tag)) {
    el.value = cur + ", " + tag;
  }
  el.dispatchEvent(new Event("input", { bubbles: true }));
  if (typeof saveCurrentActiveInstanceData === "function") saveCurrentActiveInstanceData();
}

// 8 Standard items for FM-EPS-22 Check Report (Rev.06, 04/01/70)

const VISUAL_ITEMS = [

  "1. การรั่วซึมของปั๊ม (Pump leakage)",

  "2. การรั่วซึมของน้ำมันหล่อลื่น (Lubrication oil leakage)",

  "3. ระดับของน้ำมันหล่อลื่น (Lubrication oil level)",

  "4. สภาพทั่วไปของจารบี (Greasing condition)",

  "5. ทดสอบการหมุนของปั๊มด้วยมือ (Pump rotation by hand)",

  "6. สภาพทั่วไปของ coupling (Coupling condition)",

  "7. สภาพของหน้าแปลนด้านดูด (Suction Flange Condition)",

  "8. สภาพของหน้าแปลนด้านจ่าย (Discharge Flange Condition)"

];



// 14 Evaluation items in 4 categories for FM-EPS-45 Rev.00 (03/03/59)

const SATISFACTION_SECTIONS = [

  {

    category: "1. ด้านเทคนิค",

    items: [

      { id: "tech_1", no: "1.1", text: "พนักงานมีความรู้ความสามารถในการแก้ไขปัญหาให้กับท่าน" },

      { id: "tech_2", no: "1.2", text: "พนักงานอธิบายถึงสาเหตุหรือวิธีการแก้ไขป้องกัน ไม่ให้เกิดปัญหากับปั๊ม หรือ อุปกรณ์ของท่าน" },

      { id: "tech_3", no: "1.3", text: "พนักงานมีความรู้เกี่ยวกับระบบและการทำงานของอุปกรณ์ ที่เกี่ยวข้องกัน" },

      { id: "tech_4", no: "1.4", text: "ความสามารถทางด้านเทคนิคที่เกี่ยวกับสินค้า" }

    ]

  },

  {

    category: "2. ด้านคุณภาพ/เวลา/ความสะอาด/จำนวนผู้ปฏิบัติงาน",

    items: [

      { id: "qual_1", no: "2.1", text: "คุณภาพ/ผลงานในการปฏิบัติงาน กับปั๊มหรืออุปกรณ์ของท่าน" },

      { id: "qual_2", no: "2.2", text: "ความรวดเร็วในการตรวจ/ซ่อม ปั๊มหรือ อุปกรณ์ของท่าน" },

      { id: "qual_3", no: "2.3", text: "พนักงานมาตามกำหนดเวลานัดหมายกับท่าน" },

      { id: "qual_4", no: "2.4", text: "เมื่อพนักงานปฏิบัติงานในการตรวจ/ซ่อมเรียบร้อยแล้ว ความสะอาดของปั๊ม/อุปกรณ์ และพื้นที่ปฏิบัติงาน" },

      { id: "qual_5", no: "2.5", text: "ความเหมาะสมของ จำนวนพนักงานที่เข้าไปปฏิบัติงาน" }

    ]

  },

  {

    category: "3. ด้านบุคคลิกภาพส่วนตัวของพนักงาน",

    items: [

      { id: "pers_1", no: "3.1", text: "กริยามารยาทในการพูดคุย/ประสานงานหรือการตอบข้อซักถาม" },

      { id: "pers_2", no: "3.2", text: "สภาพ/ความเรียบร้อยและความถูกต้อง ในการแต่งกาย ขณะเข้าปฏิบัติงานในพื้นที่ปฏิบัติงาน" },

      { id: "pers_3", no: "3.3", text: "ความพร้อมก่อนการปฏิบัติงาน" }

    ]

  },

  {

    category: "4. เครื่องมือ/อุปกรณ์",

    items: [

      { id: "tool_1", no: "4.1", text: "เครื่องมือ/อุปกรณ์ ที่ต้องใช้งานในการตรวจซ่อม" },

      { id: "tool_2", no: "4.2", text: "สภาพของเครื่องมือที่พนักงานใช้ในการตรวจซ่อม" }

    ]

  }

];



const ALL_SAT_ITEMS = SATISFACTION_SECTIONS.flatMap(s => s.items);

// Backward compatibility alias

const SATISFACTION_ITEMS = ALL_SAT_ITEMS;



// Standard 19 Inspection dimensions for FM-EPS-31

const INSP_DEFAULT_ROWS = [

  { part: "ROTOR OD", pos: "UPPER" },

  { part: "ROTOR OD", pos: "LOWER" },

  { part: "ROTOR ID", pos: "UPPER" },

  { part: "ROTOR ID", pos: "LOWER" },

  { part: "ROTOR TOOTH LENGTH", pos: "-" },

  { part: "IDLER OD", pos: "UPPER" },

  { part: "IDLER OD", pos: "LOWER" },

  { part: "IDLER BUSHING ID", pos: "UPPER" },

  { part: "IDLER BUSHING ID", pos: "LOWER" },

  { part: "IDLER TOOTH LENGTH", pos: "-" },

  { part: "IDLER PIN OD", pos: "UPPER" },

  { part: "IDLER PIN OD", pos: "LOWER" },

  { part: "SHAFT OD", pos: "UPPER" },

  { part: "SHAFT OD", pos: "LOWER" },

  { part: "SHAFT BUSHING ID", pos: "UPPER" },

  { part: "SHAFT BUSHING ID", pos: "LOWER" },

  { part: "CRESCENT LENGTH", pos: "-" },

  { part: "CASING ID", pos: "UPPER" },

  { part: "CASING ID", pos: "LOWER" }

];



function formatIsoToDmy(isoStr) {

  if (!isoStr) return "";

  const s = String(isoStr).trim();

  const dPart = s.split(" ")[0].split("T")[0];

  if (dPart.includes("-")) {

    const p = dPart.split("-");

    if (p.length === 3 && p[0].length === 4) {

      return `${p[2]}/${p[1]}/${p[0]}`;

    }

  }

  return s;

}




// =============================================================================
// TECHNICIAN DROPDOWNS (MULTI-SELECT BADGES & FIRST NAME ONLY) & SALES RESOLVER
// =============================================================================
const ACTIVE_TECHNICIANS = [
  { name: "โชคชัย", fullName: "นาย โชคชัย เป็นอัน", position: "Senior Technician" },
  { name: "พูลศักดิ์", fullName: "นาย พูลศักดิ์ จำปาบุรี", position: "Senior Technician" },
  { name: "พิชิตชัย", fullName: "นาย พิชิตชัย แสดใหม่", position: "Senior Technician" },
  { name: "ธนพล", fullName: "นาย ธนพล สุภิษะ", position: "Senior Technician" },
  { name: "ฉัตรชัย", fullName: "นาย ฉัตรชัย เที่ยงเกตุ", position: "Technician" },
  { name: "ธีริทธิ์", fullName: "นาย ธีริทธิ์ ตาลพุดซา", position: "Technician" },
  { name: "ภาศกร", fullName: "นาย ภาศกร ธรรมประชา", position: "Technician" },
  { name: "โชคอำนวย", fullName: "นาย โชคอำนวย ดอนแก้ว", position: "Technician" },
  { name: "วีรวัฒน์", fullName: "นาย วีรวัฒน์ คุประตกุล", position: "Technician" },
  { name: "สนั่น", fullName: "นาย สนั่น จอมทรักษ์", position: "Engineer" },
  { name: "รณพร", fullName: "นาย รณพร หยวกใจธรรม", position: "Planner" },
  { name: "Paisan Sangawong", fullName: "Paisan Sangawong", position: "Assist. Manager" }
];

let globalTechList = [...ACTIVE_TECHNICIANS];

const TECH_FIELD_CONFIG = [
  // Technician fields: keep ALL staff available as requested
  { id: "techSignerName", placeholder: "➕ เพิ่มชื่อช่างผู้บริการ (เลือกได้หลายคน)...", isMaster: true },
  { id: "exp_tech_name", placeholder: "➕ เพิ่มช่างบริการ (เลือกได้หลายคน)..." },
  { id: "insp_tech_incoming", placeholder: "➕ เพิ่มช่างตรวจรับเข้า..." },
  { id: "insp_tech_final", placeholder: "➕ เพิ่มช่างตรวจส่งมอบ..." },
  { id: "parts_incoming_tech", placeholder: "➕ เลือกช่างตรวจรับเข้า..." },
  { id: "parts_final_tech", placeholder: "➕ เลือกช่างตรวจส่งมอบ..." },
  { id: "parts_receiver_name", placeholder: "➕ เพิ่มผู้รับงาน / ช่าง..." },
  { id: "photo_reported_by", placeholder: "➕ เพิ่มวิศวกร/ช่างผู้จัดทำ..." },
  { id: "del_sender_name", placeholder: "➕ เลือกชื่อผู้ส่ง (ช่างทั้งหมด)..." },
  // Position-specific fields: show ONLY personnel matching that exact role
  {
    id: "exp_sr_tech_name",
    placeholder: "➕ เลือก Senior Technician / Engineer...",
    allowedRoles: ["Senior Technician", "Engineer", "Planner"],
    singleSelect: true
  },
  {
    id: "exp_mgr_name",
    placeholder: "➕ เลือก ผช. / ผจก. แผนกบริการ...",
    allowedRoles: ["Assist. Manager", "Manager"],
    singleSelect: true
  },
  {
    id: "insp_approve_incoming",
    placeholder: "➕ เลือกผู้อนุมัติรับเข้า (Service Engineer / Senior Tech)...",
    allowedRoles: ["Engineer", "Senior Technician"],
    isApprover: true
  },
  {
    id: "insp_approve_final",
    placeholder: "➕ เลือกผู้อนุมัติส่งมอบ (Service Engineer / Senior Tech)...",
    allowedRoles: ["Engineer", "Senior Technician"],
    isApprover: true
  },
  {
    id: "parts_incoming_approve",
    placeholder: "➕ เลือกผู้อนุมัติ (Service Engineer / Senior Tech)...",
    allowedRoles: ["Engineer", "Senior Technician"],
    isApprover: true
  },
  {
    id: "parts_final_approve",
    placeholder: "➕ เลือกผู้อนุมัติ (Service Engineer / Senior Tech)...",
    allowedRoles: ["Engineer", "Senior Technician"],
    isApprover: true
  },
  {
    id: "del_approver_name",
    placeholder: "➕ เลือก Senior Tech / Service Engineer...",
    allowedRoles: ["Engineer", "Senior Technician"],
    isApprover: true
  }
];

const SALES_PERSON_MAP = {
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
};

function resolveSalesPersonName(val) {
  if (!val) return "";
  const s = String(val).trim();
  if (!s || ["-", "nan", "none", "null"].includes(s.toLowerCase())) return "";
  const lower = s.toLowerCase();
  if (SALES_PERSON_MAP[lower]) return SALES_PERSON_MAP[lower];
  if (s.includes(" ")) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function resolveSalesGroupName(t) {
  if (!t) return "";
  return String(t.sales_group || t["Request By Group"] || t.RequestByGroup || t.Group || "").trim();
}

// Clean Thai full names to FIRST NAME ONLY; preserve English full names (e.g. Paisan Sangawong)
function cleanToFirstName(str) {
  if (!str) return "";
  let s = String(str).replace(/\u00a0/g, " ").trim();
  if (/^paisan\s+sangawong$/i.test(s) || s === "ไพศาล" || s === "นาย ไพศาล สง่าวงษ์") {
    return "Paisan Sangawong";
  }
  s = s.replace(/^(นาย|นางสาว|นาง)\s*/, "").trim();
  if (/^[A-Za-z][A-Za-z.\s-]+$/.test(s)) {
    return s;
  }
  const parts = s.split(/\s+/);
  return parts[0] || s;
}

// Parse comma/delimiter string into array of clean first names
function parseTechNames(str) {
  if (!str || str === "-") return [];
  const rawList = String(str).split(/,|\|##\||\/|\n/);
  const result = [];
  rawList.forEach(item => {
    const fn = cleanToFirstName(item);
    if (fn && fn !== "-" && !result.includes(fn)) {
      result.push(fn);
    }
  });
  return result;
}

async function initAllTechDropdowns() {
  refreshTechDropdownOptions();

  try {
    const res = await fetch("/api/technicians");
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.technicians) && data.technicians.length > 0) {
        globalTechList = data.technicians;
        refreshTechDropdownOptions();
      }
    }
  } catch (err) {
    console.warn("Using active technician list:", err);
  }

  const savedTech = localStorage.getItem("siamraj_saved_technician");
  const masterInput = document.getElementById("techSignerName");
  if (savedTech && masterInput && !masterInput.value) {
    syncTechField("techSignerName", savedTech);
  }
}

function refreshTechDropdownOptions() {
  TECH_FIELD_CONFIG.forEach(cfg => {
    const sel = document.getElementById(`techSelect_${cfg.id}`);
    if (!sel) return;

    sel.innerHTML = "";

    const optDefault = document.createElement("option");
    optDefault.value = "";
    optDefault.textContent = cfg.placeholder;
    sel.appendChild(optDefault);

    const isApprover = !!cfg.isApprover;
    const allowedRoles = Array.isArray(cfg.allowedRoles) ? cfg.allowedRoles : null;

    // Filter staff strictly by role for position-specific dropdowns; keep full list for Technician fields
    const matchesAllowedRole = (posStr) => {
      if (!allowedRoles) return true;
      const pLower = String(posStr || "").trim().toLowerCase();
      return allowedRoles.some(r => {
        const rLower = r.toLowerCase();
        if (rLower === "senior technician") return pLower.includes("senior");
        if (rLower === "technician") return pLower.includes("technician") && !pLower.includes("senior");
        if (rLower === "engineer") return pLower.includes("engineer");
        if (rLower === "planner") return pLower.includes("planner");
        if (rLower === "assist. manager" || rLower === "manager") return pLower.includes("manager");
        return pLower === rLower;
      });
    };

    const groups = isApprover ? {
      "Service Engineer": [],
      "Senior Technician": []
    } : allowedRoles ? {
      "ผู้จัดการ / ผช. ผจก. (Management)": [],
      "Service Engineer / Planner": [],
      "Senior Technician": []
    } : {
      "Senior Technician": [],
      "Technician": [],
      "Engineer / Management": []
    };

    globalTechList.forEach(t => {
      const item = typeof t === "string" ? { name: cleanToFirstName(t), position: "" } : t;
      const pos = item.position || "";
      if (!matchesAllowedRole(pos)) return;

      if (pos.includes("Senior")) {
        groups["Senior Technician"]?.push(item);
      } else if (pos.includes("Technician")) {
        groups["Technician"]?.push(item);
      } else if (isApprover) {
        groups["Service Engineer"]?.push(item);
      } else if (allowedRoles) {
        if (pos.toLowerCase().includes("manager")) {
          groups["ผู้จัดการ / ผช. ผจก. (Management)"]?.push(item);
        } else {
          groups["Service Engineer / Planner"]?.push(item);
        }
      } else {
        groups["Engineer / Management"]?.push(item);
      }
    });

    if (isApprover && groups["Service Engineer"]) {
      groups["Service Engineer"].sort((a, b) => {
        const prio = { "สนั่น": 1, "รณพร": 2 };
        return (prio[a.name] || 99) - (prio[b.name] || 99);
      });
    }

    Object.entries(groups).forEach(([groupName, items]) => {
      if (items.length === 0) return;
      const optGroup = document.createElement("optgroup");
      optGroup.label = groupName;
      items.forEach(item => {
        const opt = document.createElement("option");
        opt.value = item.name;
        opt.textContent = item.position ? `${item.name} (${item.position})` : item.name;
        optGroup.appendChild(opt);
      });
      sel.appendChild(optGroup);
    });

    const optManual = document.createElement("option");
    optManual.value = "__custom__";
    optManual.textContent = "✏️ พิมพ์ชื่ออื่นเพิ่ม...";
    sel.appendChild(optManual);

    renderTechBadges(cfg.id);
  });
}

function onTechSelectAdd(inputId, selectedVal) {
  const sel = document.getElementById(`techSelect_${inputId}`);
  if (!selectedVal) return;

  if (selectedVal === "__custom__") {
    const customName = prompt("พิมพ์ชื่อช่างผู้ปฏิบัติงานที่ต้องการเพิ่ม (ชื่อเท่านั้น ไม่ต้องมี นาย/นามสกุล):");
    if (customName && customName.trim()) {
      addTechNameToField(inputId, cleanToFirstName(customName.trim()));
    }
    if (sel) sel.value = "";
    return;
  }

  addTechNameToField(inputId, selectedVal);
  if (sel) sel.value = "";
}

function syncSignoffApprovalDate(srcDateId, approveDateId) {
  const srcEl = document.getElementById(srcDateId);
  const appEl = document.getElementById(approveDateId);
  if (srcEl && appEl) {
    appEl.value = srcEl.value || "";
  }
  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
}

function addTechNameToField(inputId, nameToAdd) {
  const input = document.getElementById(inputId);
  if (!input) return;

  const cfg = TECH_FIELD_CONFIG.find(c => c.id === inputId);
  const isSingleSelect = cfg && (cfg.isApprover || cfg.singleSelect);

  let currentNames = parseTechNames(input.value);
  if (isSingleSelect) {
    // Single-select for role-specific approver / manager / senior tech fields
    currentNames = [nameToAdd];
  } else {
    if (!currentNames.includes(nameToAdd)) {
      currentNames.push(nameToAdd);
    }
  }

  const newJoinedVal = currentNames.join(", ");
  input.value = newJoinedVal;
  input.dispatchEvent(new Event("input", { bubbles: true }));

  renderTechBadges(inputId);

  // Auto-fill matching date + approval date when picking Final technician/approver so user only picks name!
  const todayIsoNow = new Date().toISOString().split("T")[0];
  if (inputId === "parts_final_tech" || inputId === "parts_final_approve") {
    const fd = document.getElementById("parts_final_date");
    const fad = document.getElementById("parts_final_approve_date");
    const useDate = fd?.value || todayIsoNow;
    if (fd && !fd.value) fd.value = useDate;
    if (fad && !fad.value) fad.value = useDate;
  } else if (inputId === "insp_tech_final" || inputId === "insp_approve_final") {
    const fd = document.getElementById("insp_final_date");
    const fad = document.getElementById("insp_approve_final_date");
    const useDate = fd?.value || todayIsoNow;
    if (fd && !fd.value) fd.value = useDate;
    if (fad && !fad.value) fad.value = useDate;
  } else if (inputId === "parts_incoming_tech" || inputId === "parts_incoming_approve") {
    const idEl = document.getElementById("parts_incoming_date");
    const iadEl = document.getElementById("parts_incoming_approve_date");
    const useDate = idEl?.value || todayIsoNow;
    if (idEl && !idEl.value) idEl.value = useDate;
    if (iadEl && !iadEl.value) iadEl.value = useDate;
  } else if (inputId === "insp_tech_incoming" || inputId === "insp_approve_incoming") {
    const idEl = document.getElementById("insp_incoming_date");
    const iadEl = document.getElementById("insp_approve_incoming_date");
    const useDate = idEl?.value || todayIsoNow;
    if (idEl && !idEl.value) idEl.value = useDate;
    if (iadEl && !iadEl.value) iadEl.value = useDate;
  }

  if (inputId === "techSignerName") {
    updateTechBanner(newJoinedVal);
    if (newJoinedVal) {
      localStorage.setItem("siamraj_saved_technician", newJoinedVal);
      ["exp_tech_name", "insp_tech_incoming", "parts_receiver_name", "photo_reported_by"].forEach(otherId => {
        const otherInput = document.getElementById(otherId);
        if (otherInput && (!otherInput.value || otherInput.value === "-")) {
          syncTechField(otherId, newJoinedVal);
        }
      });
    }
  }
}

function removeTechBadge(inputId, nameToRemove) {
  const input = document.getElementById(inputId);
  if (!input) return;

  let currentNames = parseTechNames(input.value);
  currentNames = currentNames.filter(n => n !== nameToRemove);

  const newJoinedVal = currentNames.join(", ");
  input.value = newJoinedVal;
  input.dispatchEvent(new Event("input", { bubbles: true }));

  renderTechBadges(inputId);

  if (inputId === "techSignerName") {
    updateTechBanner(newJoinedVal);
    localStorage.setItem("siamraj_saved_technician", newJoinedVal);
  }
}

function clearTechBadges(inputId) {
  const input = document.getElementById(inputId);
  if (input) {
    input.value = "";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }
  renderTechBadges(inputId);

  if (inputId === "techSignerName") {
    updateTechBanner("");
    localStorage.removeItem("siamraj_saved_technician");
  }
}

function renderTechBadges(inputId) {
  const input = document.getElementById(inputId);
  const container = document.getElementById(`techBadges_${inputId}`);
  if (!container || !input) return;

  const names = parseTechNames(input.value);
  container.innerHTML = "";

  if (names.length === 0) {
    const cfg = TECH_FIELD_CONFIG.find(c => c.id === inputId);
    const isApprover = cfg && cfg.isApprover;
    const emptyMsg = isApprover
      ? "ยังไม่ได้เลือกผู้อนุมัติ (แตะ Dropdown เพื่อเลือก)"
      : "ยังไม่ได้เลือกช่าง (แตะ Dropdown เพื่อเพิ่ม)";
    container.innerHTML = `<span class="text-[11px] text-slate-400 italic">${emptyMsg}</span>`;
    return;
  }

  names.forEach(name => {
    const badge = document.createElement("span");
    badge.className = "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 border border-red-300 shadow-xs";
    badge.innerHTML = `<span>${name}</span>
      <button type="button" onclick="removeTechBadge('${inputId}', '${name}')" class="text-red-500 hover:text-red-900 font-bold ml-1 cursor-pointer leading-none">&times;</button>`;
    container.appendChild(badge);
  });
}

function syncTechField(inputId, val) {
  const input = document.getElementById(inputId);
  if (!input) return;

  const names = parseTechNames(val);
  input.value = names.join(", ");

  renderTechBadges(inputId);

  if (inputId === "techSignerName") {
    updateTechBanner(input.value);
  }
}

function updateTechBanner(val) {
  const bannerTechEl = document.getElementById("bannerTech");
  if (!bannerTechEl) return;
  bannerTechEl.innerHTML = val && val !== "-"
    ? `<span class="text-slate-800 font-bold">${val}</span>`
    : `<span class="text-amber-700 font-medium text-xs bg-amber-50 px-2 py-0.5 rounded border border-amber-200">กรอกเอง</span>`;
}

function toggleTechCustom(inputId) {
  const input = document.getElementById(inputId);
  const toggleBtn = document.getElementById(`techToggle_${inputId}`);
  if (!input) return;

  const isHidden = input.classList.contains("hidden");
  if (isHidden) {
    input.classList.remove("hidden");
    input.focus();
    if (toggleBtn) toggleBtn.innerHTML = "📋 ปิดช่องพิมพ์";
  } else {
    input.classList.add("hidden");
    if (toggleBtn) toggleBtn.innerHTML = "✏️ พิมพ์เอง";
    syncTechField(inputId, input.value);
  }
}

function onTechInputManual(inputId, val) {
  renderTechBadges(inputId);
  if (inputId === "techSignerName") {
    updateTechBanner(val.trim());
    if (val.trim()) {
      localStorage.setItem("siamraj_saved_technician", val.trim());
    }
  }
}

window.initAllTechDropdowns = initAllTechDropdowns;
window.refreshTechDropdownOptions = refreshTechDropdownOptions;
window.onTechSelectAdd = onTechSelectAdd;
window.removeTechBadge = removeTechBadge;
window.clearTechBadges = clearTechBadges;
window.onTechInputManual = onTechInputManual;
window.toggleTechCustom = toggleTechCustom;
window.syncTechField = syncTechField;
window.resolveSalesPersonName = resolveSalesPersonName;

document.addEventListener("DOMContentLoaded", () => {

  initIcons();
  initAllTechDropdowns();

  initSignaturePads();

  renderVisualChecklist();

  renderSatisfactionTable();

  renderInspectionTable();

  renderPartsTable();

  setupQuickSearch();

  setupHeroSearch();

  loadRecentJobsPills();

  setupPhotoDropzone();

  loadBOMOptions();

  loadReportsList();

  // Initialize Service Expense defaults (รณพร, ไพศาล)
  if (document.getElementById("exp_sr_tech_name") && !document.getElementById("exp_sr_tech_name").value) {
    if (typeof syncTechField === "function") syncTechField("exp_sr_tech_name", "รณพร");
    else document.getElementById("exp_sr_tech_name").value = "รณพร";
  }
  if (document.getElementById("exp_mgr_name") && !document.getElementById("exp_mgr_name").value) {
    if (typeof syncTechField === "function") syncTechField("exp_mgr_name", "Paisan Sangawong");
    else document.getElementById("exp_mgr_name").value = "Paisan Sangawong";
  }
  if (document.getElementById("exp_cost_labor")) document.getElementById("exp_cost_labor").checked = true;
  if (document.getElementById("exp_amt_labor") && (!document.getElementById("exp_amt_labor").value || document.getElementById("exp_amt_labor").value === "-")) {
    document.getElementById("exp_amt_labor").value = "SD-EPS-01";
  }
  // Initialize default document creation dates to today
  const initToday = new Date().toISOString().split("T")[0];
  ["sr_date", "sr_serviced_date", "exp_date", "exp_tech_date", "exp_sr_tech_date", "exp_sales_date", "exp_mgr_date", "parts_receive_date", "sat_eval_date"].forEach(dId => {
    const el = document.getElementById(dId);
    if (el && !el.value) el.value = initToday;
  });



  // Initialize Dynamic Form Package

  initAutoLeadingZeroDecimals();

  renderPackageTabs();

  if (state.packageInstances.length > 0 && state.activeInstanceId) {

    selectPackageInstance(state.activeInstanceId);

  } else {

    applyPackageViewMode();

  }



  // Set default service date to today

  const today = new Date().toISOString().split("T")[0];

  const dateInput = document.getElementById("sr_date");

  if (dateInput) dateInput.value = today;



  // Sync techSignerName with Top Banner

  const techInput = document.getElementById("techSignerName");

  if (techInput) {

    techInput.addEventListener("input", () => {

      const bannerTechEl = document.getElementById("bannerTech");

      if (bannerTechEl) {

        const val = techInput.value.trim();

        bannerTechEl.innerHTML = val ? `<span class="text-slate-800 font-bold">${val}</span>` : `<span class="text-amber-700 font-medium text-xs bg-amber-50 px-2 py-0.5 rounded border border-amber-200">กรอกเอง</span>`;

      }

    });

  }

  // Global auto-save & background cloud sync whenever ANY form field changes
  const editorRoot = document.getElementById("tab-service-report");
  const IGNORE_AUTOSAVE_IDS = new Set(["sr_request_no", "bomSearchInput", "quickTicketInput", "heroRequestInput", "photoFileInput", "photoCameraInput", "hiddenReplacePhotoInput"]);
  if (editorRoot) {
    const _onAnyFormEdit = (ev) => {
      const t = ev.target;
      if (!t || !t.matches || !t.matches("input, textarea, select")) return;
      if (t.type === "file" || IGNORE_AUTOSAVE_IDS.has(t.id)) return;
      if (!state.packageInstances || state.packageInstances.length === 0) return;
      state.hasUnsavedEdits = true;
      scheduleAutoSaveDraft();
    };
    editorRoot.addEventListener("input", _onAnyFormEdit, true);
    editorRoot.addEventListener("change", _onAnyFormEdit, true);
  }

  // Flush pending draft to server immediately ONLY when user actually made edits before hiding tab
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && state.hasUnsavedEdits && _autoCloudSyncTimer && !_busyActive) {
      clearTimeout(_autoCloudSyncTimer);
      _autoCloudSyncTimer = null;
      try {
        if (!state.packageInstances || state.packageInstances.length === 0) return;
        const autoTicket = document.getElementById("sr_request_no")?.value?.trim() || state.currentTicket?.TicketNo;
        if (!autoTicket || autoTicket === "DRAFT") return;
        const liveData = stripDraftBloat(collectReportData(true));
        const bodyStr = JSON.stringify({
          ticket_no: autoTicket,
          data: liveData,
          is_auto_sync: true,
          base_updated_at: state.loadedServerUpdatedAt || ""
        });
        if (navigator.sendBeacon) {
          navigator.sendBeacon("/api/reports/save-draft", new Blob([bodyStr], { type: "application/json" }));
        } else {
          fetch("/api/reports/save-draft", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: bodyStr,
            keepalive: true
          }).catch(() => {});
        }
      } catch (_) {}
    }
  });

});



let _iconRaf = null;
function initIcons() {
  if (!window.lucide) return;
  if (_iconRaf) cancelAnimationFrame(_iconRaf);
  _iconRaf = requestAnimationFrame(() => {
    try {
      // Skip expensive full-DOM Lucide scan if all icons are already rendered as <svg>
      if (document.querySelector("i[data-lucide]")) {
        window.lucide.createIcons();
      }
    } catch (_) {}
    _iconRaf = null;
  });
}

// Global Busy / Progress Overlay Controller (clear real-time feedback + double-click guard)
let _busyTimerInterval = null;
let _busyStartTs = 0;
let _busyActive = false;

function showBusyOverlay(title, sub, pct = 20) {
  _busyActive = true;
  _busyStartTs = Date.now();
  const overlay = document.getElementById("globalLoadingOverlay");
  const titleEl = document.getElementById("loadingOverlayTitle");
  const subEl = document.getElementById("loadingOverlaySub");
  const barEl = document.getElementById("loadingOverlayBar");
  const pctEl = document.getElementById("loadingOverlayPct");
  const timerEl = document.getElementById("loadingOverlayTimer");

  if (titleEl) titleEl.innerText = title || "กำลังดำเนินการ...";
  if (subEl) subEl.innerText = sub || "กรุณารอสักครู่ ระบบกำลังประมวลผลข้อมูล";
  if (barEl) barEl.style.width = `${Math.max(8, Math.min(98, pct))}%`;
  if (pctEl) pctEl.innerText = `${Math.round(pct)}%`;
  if (timerEl) timerEl.innerText = "กำลังทำงาน... 0 วินาที (แอปไม่ได้ค้าง)";
  if (overlay) overlay.classList.remove("hidden");

  if (_busyTimerInterval) clearInterval(_busyTimerInterval);
  let curPct = pct;
  _busyTimerInterval = setInterval(() => {
    const sec = Math.floor((Date.now() - _busyStartTs) / 1000);
    // Smoothly creep progress bar up to 92% while waiting for server so user sees active motion
    if (curPct < 92) {
      curPct = Math.min(92, curPct + (curPct < 60 ? 4 : 1.5));
      if (barEl) barEl.style.width = `${Math.round(curPct)}%`;
      if (pctEl) pctEl.innerText = `${Math.round(curPct)}%`;
    }
    if (timerEl) {
      if (sec >= 12) {
        timerEl.innerText = `กำลังเรนเดอร์รูป/PDF บนเซิร์ฟเวอร์... ${sec} วินาที`;
      } else {
        timerEl.innerText = `กำลังทำงาน... ${sec} วินาที (แอปไม่ได้ค้าง)`;
      }
    }
  }, 500);
}

function updateBusyOverlay(sub, pct) {
  const subEl = document.getElementById("loadingOverlaySub");
  const barEl = document.getElementById("loadingOverlayBar");
  const pctEl = document.getElementById("loadingOverlayPct");
  if (subEl && sub) subEl.innerText = sub;
  if (typeof pct === "number") {
    if (barEl) barEl.style.width = `${Math.max(8, Math.min(100, pct))}%`;
    if (pctEl) pctEl.innerText = `${Math.round(pct)}%`;
  }
}

function hideBusyOverlay() {
  _busyActive = false;
  if (_busyTimerInterval) {
    clearInterval(_busyTimerInterval);
    _busyTimerInterval = null;
  }
  const overlay = document.getElementById("globalLoadingOverlay");
  if (overlay) overlay.classList.add("hidden");
}

let _autoSaveTimer = null;
let _autoCloudSyncTimer = null;
function scheduleAutoSaveDraft() {
  if (_autoSaveTimer) clearTimeout(_autoSaveTimer);
  _autoSaveTimer = setTimeout(() => {
    try {
      const autoTicket = document.getElementById("sr_request_no")?.value?.trim() || state.currentTicket?.TicketNo;
      if (autoTicket && autoTicket !== "DRAFT") {
        if (typeof collectReportData === "function" && typeof stripDraftBloat === "function") {
          const nowIso = new Date().toISOString();
          const liveData = stripDraftBloat(collectReportData(true));
          liveData._updated_at = nowIso;
          localStorage.setItem(`siamraj_draft_${autoTicket}`, JSON.stringify(liveData));
          localStorage.setItem(`siamraj_draft_time_${autoTicket}`, nowIso);
        }
      }
    } catch (_) {}
  }, 1200);

  // Silent background cloud auto-sync ONLY if user actually edited a field (never on read-only viewing!)
  if (_autoCloudSyncTimer) clearTimeout(_autoCloudSyncTimer);
  if (!state.hasUnsavedEdits) return;
  _autoCloudSyncTimer = setTimeout(() => {
    try {
      if (_busyActive || !state.hasUnsavedEdits) return;
      if (!state.packageInstances || state.packageInstances.length === 0) return;
      const autoTicket = document.getElementById("sr_request_no")?.value?.trim() || state.currentTicket?.TicketNo;
      if (!autoTicket || autoTicket === "DRAFT") return;
      const liveData = stripDraftBloat(collectReportData(true));
      fetch("/api/reports/save-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticket_no: autoTicket,
          data: liveData,
          is_auto_sync: true,
          base_updated_at: state.loadedServerUpdatedAt || ""
        })
      }).then(r => r.ok ? r.json() : null).then(res => {
        if (res && res.stale) {
          showToast("⚠️ พบข้อมูลใหม่กว่าบนคลาวด์ (จากอีกอุปกรณ์) กรุณากดปุ่ม 'ดึงข้อมูลล่าสุด' ด้านบนเพื่อซิงค์", "info");
          return;
        }
        if (res && res.saved_at) {
          state.loadedServerUpdatedAt = res.saved_at;
          state.hasUnsavedEdits = false;
          liveData._updated_at = res.saved_at;
          try {
            localStorage.setItem(`siamraj_draft_${autoTicket}`, JSON.stringify(liveData));
            localStorage.setItem(`siamraj_draft_time_${autoTicket}`, res.saved_at);
          } catch (_) {}
        }
      }).catch(() => {});
    } catch (_) {}
  }, 3500);
}



// =============================================================================

// TAB NAVIGATION (TOP MODULE TABS)

// =============================================================================

function updateTopNavHighlight(type) {

  const btnReport = document.getElementById("nav-service-report");

  const btnPhoto = document.getElementById("nav-photo");

  const activeClasses = ["bg-white", "text-red-800", "font-semibold", "shadow-sm"];

  const inactiveClasses = ["text-red-100", "hover:bg-red-700/60"];



  if (type === "photo") {

    if (btnPhoto) {

      btnPhoto.classList.remove(...inactiveClasses);

      btnPhoto.classList.add(...activeClasses);

    }

    if (btnReport) {

      btnReport.classList.remove(...activeClasses);

      btnReport.classList.add(...inactiveClasses);

    }

  } else {

    if (btnReport) {

      btnReport.classList.remove(...inactiveClasses);

      btnReport.classList.add(...activeClasses);

    }

    if (btnPhoto) {

      btnPhoto.classList.remove(...activeClasses);

      btnPhoto.classList.add(...inactiveClasses);

    }

  }

}



function goToServiceReports() {

  switchTab("tab-service-report");

  // If active is PHOTO_REPORT, switch to a report form

  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);

  if (activeInst && activeInst.code === "PHOTO_REPORT") {

    const reportInst = state.packageInstances.find(i => i.code !== "PHOTO_REPORT");

    if (reportInst) {

      selectPackageInstance(reportInst.id);

    }

  } else if (!activeInst && state.packageInstances.length > 0) {

    selectPackageInstance(state.packageInstances[0].id);

  }

  updateTopNavHighlight("report");

}



function goToPhotoReport() {

  switchTab("tab-service-report");

  const activePs = getActivePumpSet();

  let photoInst = state.packageInstances.find(i => i.code === "PHOTO_REPORT" && i.pumpSetId === activePs.id);

  if (!photoInst) {

    addFormToPackage("PHOTO_REPORT");

  } else {

    selectPackageInstance(photoInst.id);

  }

  updateTopNavHighlight("photo");

}



function switchTab(tabId) {

  if (tabId === "tab-photo") {

    goToPhotoReport();

    return;

  }

  if (tabId === "tab-inspection") {

    selectPackageFormByCode("FM-EPS-31");

    return;

  }



  document.querySelectorAll(".tab-content").forEach(el => el.classList.add("hidden"));

  const target = document.getElementById(tabId);

  if (target) target.classList.remove("hidden");



  if (tabId === "tab-service-report") {

    resizeSignPads();

    renderPackageTabs();

    const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);

    updateTopNavHighlight(activeInst?.code === "PHOTO_REPORT" ? "photo" : "report");

  }

  initIcons();

}



function toggleSection(secId) {

  const sec = document.getElementById(secId);

  const icon = document.getElementById(`${secId}-icon`);

  if (!sec) return;

  sec.classList.toggle("hidden");

  if (icon) {

    icon.classList.toggle("rotate-180");

  }

}



// =============================================================================

// DYNAMIC WORK ORDER PACKAGE & MULTI-FORM CONTROLLER

// =============================================================================

const FORM_DEFS = {
  "FM-EPS-21": {
    code: "FM-EPS-21",
    title: "Service Expense",
    shortTitle: "Service Expense",
    badgeBg: "bg-amber-600",
    icon: "receipt",
    panelId: "panel-FM-EPS-21"
  },

  "FM-EPS-23": {

    code: "FM-EPS-23",

    title: "Service Report",

    shortTitle: "Service Report",

    badgeBg: "bg-red-600",

    icon: "clipboard-list",

    panelId: "panel-FM-EPS-23"

  },

  "FM-EPS-22": {

    code: "FM-EPS-22",

    title: "Check Report",

    shortTitle: "Check Report",

    badgeBg: "bg-blue-600",

    icon: "check-circle-2",

    panelId: "panel-FM-EPS-22"

  },

  "FM-EPS-31": {

    code: "FM-EPS-31",

    title: "Inspection Report",

    shortTitle: "Inspection Report",

    badgeBg: "bg-emerald-600",

    icon: "ruler",

    panelId: "panel-FM-EPS-31"

  },

  "FM-EPS-25": {

    code: "FM-EPS-25",

    title: "รายการเปลี่ยนชิ้นส่วน",

    shortTitle: "รายการเปลี่ยนชิ้นส่วน",

    badgeBg: "bg-amber-600",

    icon: "package",

    panelId: "panel-FM-EPS-25"

  },

  "PHOTO_REPORT": {

    code: "PHOTO_REPORT",

    title: "Photo Report",

    shortTitle: "Photo Report",

    badgeBg: "bg-purple-600",

    icon: "camera",

    panelId: "panel-PHOTO_REPORT"

  },

  "FM-EPS-33": {
    code: "FM-EPS-33",
    title: "ใบส่งสินค้า Internal",
    shortTitle: "ใบส่งสินค้า Internal",
    badgeBg: "bg-teal-600",
    icon: "truck",
    panelId: "panel-FM-EPS-33"
  },

  "FM-EPS-45": {

    code: "FM-EPS-45",

    title: "แบบประเมินความพึงพอใจ",

    shortTitle: "แบบประเมินความพึงพอใจ",

    badgeBg: "bg-rose-600",

    icon: "star",

    panelId: "panel-FM-EPS-45"

  }

};



function renderPackageTabs() {
  const container = document.getElementById("packageTabsContainer");
  const countBadge = document.getElementById("packageCountBadge");
  const jobLevelBar = document.getElementById("jobLevelFormsBar");
  if (!container) return;

  const activePs = ensurePumpSetsInitialized();

  if (countBadge) {
    const pumpCountText = state.pumpSets.length > 1 ? ` • ${state.pumpSets.length} ปั๊ม` : "";
    countBadge.innerText = `${state.packageInstances.length} ใบงาน${pumpCountText}`;
  }

  // Update modal count badges
  updateAddFormModalBadges();

  // ZONE 1: Job-Level Singleton Forms (FM-EPS-21, FM-EPS-45)
  if (jobLevelBar) {
    jobLevelBar.innerHTML = JOB_LEVEL_CODES.map(code => {
      const def = FORM_DEFS[code] || { shortTitle: code, icon: "file", badgeBg: "bg-slate-600" };
      const existingInst = state.packageInstances.find(i => i.code === code);
      const isActive = existingInst && existingInst.id === state.activeInstanceId;
      if (existingInst) {
        return `
          <div onclick="selectPackageInstance('${existingInst.id}')"
               class="group cursor-pointer ${isActive ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white font-bold ring-2 ring-amber-300/80 shadow-md' : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700'} px-3 py-1.5 rounded-xl text-xs sm:text-sm flex items-center space-x-2 transition shrink-0 whitespace-nowrap">
            <span class="w-2 h-2 rounded-full ${isActive ? 'bg-white' : def.badgeBg} shrink-0"></span>
            <i data-lucide="${def.icon}" class="w-3.5 h-3.5 ${isActive ? 'text-yellow-100' : 'text-amber-300'} shrink-0"></i>
            <span class="font-semibold">${def.shortTitle}</span>
            <span class="text-[10px] px-1.5 py-0.5 rounded-full ${isActive ? 'bg-black/20 text-white' : 'bg-emerald-500/20 text-emerald-300'}">มีแล้ว</span>
            <button type="button" onclick="event.stopPropagation(); removeFormFromPackage('${existingInst.id}')" title="ลบใบงานนี้" class="ml-0.5 p-0.5 rounded-full hover:bg-black/25 text-white/80 hover:text-white transition cursor-pointer">
              <i data-lucide="x" class="w-3 h-3"></i>
            </button>
          </div>
        `;
      } else {
        return `
          <button type="button" onclick="addFormToPackage('${code}')"
                  class="px-3 py-1.5 rounded-xl bg-slate-800/60 hover:bg-slate-700 border border-dashed border-slate-600 hover:border-amber-400 text-slate-300 hover:text-white text-xs sm:text-sm flex items-center space-x-1.5 transition cursor-pointer shrink-0 whitespace-nowrap">
            <i data-lucide="plus-circle" class="w-3.5 h-3.5 text-amber-400"></i>
            <span>${def.shortTitle}</span>
          </button>
        `;
      }
    }).join("");
  }

  // ZONE 2: Pump Sets Tabs Bar
  renderPumpSetsBarOnly();

  // ZONE 3: Forms inside the active Pump Set
  const pumpForms = state.packageInstances.filter(i => !isJobLevelCode(i.code) && i.pumpSetId === activePs.id);

  if (pumpForms.length === 0) {
    container.innerHTML = `
      <div class="flex flex-wrap items-center gap-2 py-1 text-xs">
        <span class="text-slate-400 italic">ยังไม่มีใบงานในชุด ${activePs.label}</span>
        <button type="button" onclick="openAddFormModal()" class="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold transition flex items-center space-x-1.5 shadow-md cursor-pointer">
          <i data-lucide="plus-circle" class="w-4 h-4 shrink-0"></i>
          <span>เพิ่มใบงาน</span>
        </button>
      </div>
    `;
    renderPumpProfileCard();
    initIcons();
    return;
  }

  const html = pumpForms.map((inst, idx) => {
    const def = FORM_DEFS[inst.code] || { badgeBg: "bg-slate-600", icon: "file", shortTitle: inst.code };
    const isActive = inst.id === state.activeInstanceId;
    const sameCodeInSet = pumpForms.filter(i => i.code === inst.code);
    const sameIdx = sameCodeInSet.findIndex(i => i.id === inst.id) + 1;
    const numTag = sameCodeInSet.length > 1 ? ` #${sameIdx}` : "";
    const showCustom = inst.customLabel && inst.customLabel !== activePs.label && !inst.customLabel.startsWith("ปั๊มตัวที่");
    const customTag = showCustom ? ` <span class="opacity-90 font-normal">(${inst.customLabel})</span>` : "";

    if (isActive) {
      return `
        <div onclick="selectPackageInstance('${inst.id}')" 
             class="group cursor-pointer bg-gradient-to-r from-red-600 to-rose-600 text-white font-bold px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm shadow-md ring-2 ring-red-400/80 flex items-center space-x-1.5 sm:space-x-2 transition transform hover:scale-[1.01] shrink-0 whitespace-nowrap">
          <i data-lucide="${def.icon}" class="w-4 h-4 text-yellow-300 shrink-0"></i>
          <span>${def.shortTitle}${numTag}</span>
          ${customTag}
          <button type="button" onclick="event.stopPropagation(); removeFormFromPackage('${inst.id}')" title="ลบใบงานนี้" class="ml-1 p-1 rounded-full hover:bg-black/20 text-white/90 hover:text-white transition cursor-pointer">
            <i data-lucide="x" class="w-3.5 h-3.5"></i>
          </button>
        </div>
      `;
    } else {
      return `
        <div onclick="selectPackageInstance('${inst.id}')" 
             class="group cursor-pointer bg-slate-800 hover:bg-slate-700 hover:border-slate-600 text-slate-200 px-3 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm border border-slate-700/80 flex items-center space-x-1.5 sm:space-x-2 transition shrink-0 whitespace-nowrap">
          <span class="w-2 h-2 rounded-full ${def.badgeBg} shrink-0"></span>
          <i data-lucide="${def.icon}" class="w-3.5 h-3.5 text-slate-400 group-hover:text-white shrink-0"></i>
          <span class="font-medium">${def.shortTitle}${numTag}</span>
          ${customTag}
          <button type="button" onclick="event.stopPropagation(); removeFormFromPackage('${inst.id}')" title="ลบใบงานนี้" class="ml-1 p-1 rounded-full hover:bg-red-500/30 text-slate-400 hover:text-red-300 transition opacity-70 hover:opacity-100 cursor-pointer">
            <i data-lucide="x" class="w-3 h-3"></i>
          </button>
        </div>
      `;
    }
  }).join("");

  container.innerHTML = html + `
    <button type="button" onclick="openAddFormModal()" title="เพิ่มใบงานในชุด ${activePs.label}" class="px-3 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-bold shadow-md transition flex items-center space-x-1.5 text-xs cursor-pointer shrink-0 whitespace-nowrap">
      <i data-lucide="plus-circle" class="w-4 h-4 shrink-0"></i>
      <span>เพิ่มใบงาน</span>
    </button>
    <button type="button" onclick="clearAllFormsInPackage()" title="ลบใบงานทั้งหมดในชุดรายงานนี้" class="p-2 rounded-xl bg-slate-800/80 hover:bg-rose-900/60 border border-slate-700/80 hover:border-rose-600 text-slate-400 hover:text-rose-200 transition flex items-center space-x-1 text-xs cursor-pointer ml-1 shrink-0">
      <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
      <span class="hidden md:inline">ล้างทั้งหมด</span>
    </button>
  `;

  renderPumpProfileCard();
  initIcons();
}

function updateAddFormModalBadges() {
  if (typeof FORM_DEFS === "undefined") return;
  const activePs = ensurePumpSetsInitialized();
  Object.keys(FORM_DEFS).forEach(code => {
    const isJob = isJobLevelCode(code);
    const cnt = state.packageInstances
      ? state.packageInstances.filter(i => i.code === code && (isJob || i.pumpSetId === activePs.id)).length
      : 0;
    const el = document.getElementById(`badge-count-${code}`);
    if (el) {
      if (isJob) {
        if (cnt > 0) {
          el.innerText = "มีแล้ว (1 ใบต่อเลขงาน)";
          el.className = "text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200";
        } else {
          el.innerText = "ใบงานระดับงาน (สูงสุด 1 ใบ)";
          el.className = "text-[11px] font-semibold text-slate-500";
        }
      } else {
        if (cnt > 0) {
          el.innerText = `มีใน${activePs.label} ${cnt} ใบ`;
          el.className = "text-[11px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200";
        } else {
          el.innerText = `ยังไม่มีใน${activePs.label}`;
          el.className = "text-[11px] font-semibold text-slate-400";
        }
      }
    }
  });
}

function openAddFormModal() {
  const modal = document.getElementById("modalAddForm");
  if (!modal) return;
  updateAddFormModalBadges();
  modal.classList.remove("hidden");
}



function closeAddFormModal() {

  const modal = document.getElementById("modalAddForm");

  if (modal) modal.classList.add("hidden");

}



function addFormToPackage(code, customLabel = "") {
  // Flush active form edits into memory before reading sibling data for the new form
  if (state.activeInstanceId && typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData(true);
  }
  const activePs = ensurePumpSetsInitialized();
  const isJob = isJobLevelCode(code);

  // Enforce max 1 singleton for Job-Level forms (FM-EPS-21, FM-EPS-45)
  if (isJob) {
    const existingJob = state.packageInstances.find(i => i.code === code);
    if (existingJob) {
      closeAddFormModal();
      selectPackageInstance(existingJob.id);
      showToast(`เปิดใบงาน ${FORM_DEFS[code]?.shortTitle || code} ที่มีอยู่แล้ว (จำกัด 1 ใบต่อเลขงาน)`);
      return;
    }
  }

  const existing = state.packageInstances.filter(i => i.code === code);
  const num = existing.length + 1;
  const def = FORM_DEFS[code] || { title: code, shortTitle: code };
  const newId = "inst_" + Date.now() + "_" + Math.floor(Math.random() * 1000).toString();

  const custVal = document.getElementById("sr_customer")?.value?.trim() || (state.currentTicket?.Customer || state.currentTicket?.["Organization Name"] || "").trim() || "-";
  const plantVal = document.getElementById("sr_plant")?.value?.trim() || (state.currentTicket?.Site || state.currentTicket?.["Address or Site"] || "").trim() || "-";
  const contactVal = document.getElementById("sr_contact_person")?.value?.trim() || (state.currentTicket?.ContactPerson || state.currentTicket?.["Site Contact Person"] || "").trim() || "-";
  const telVal = document.getElementById("sr_contact_no")?.value?.trim() || (state.currentTicket?.ContactPhone || state.currentTicket?.["Site Contact Phone"] || "").trim() || "-";

  let initialData = {};

  // Always use current creation date (วันนี้ ณ วันที่จัดทำเอกสาร) for new forms
  const todayIso = new Date().toISOString().split("T")[0];
  const dateVal = todayIso;
  const servDateVal = dateVal;

  const startVal = document.getElementById("sr_time_start")?.value || "";
  const finishVal = document.getElementById("sr_time_finished")?.value || "";

  if (code === "FM-EPS-21") {
    const spVal = state.currentTicket?.sales_person || resolveSalesPersonName(state.currentTicket?.AssignedTo || state.currentTicket?.["Assigned To"] || state.currentTicket?.Sales) || "";
    const sgVal = resolveSalesGroupName(state.currentTicket);
    const reqVal = state.currentTicket?.TicketNo || state.currentTicket?.RequestNo || document.getElementById("sr_request_no")?.value || "";
    const prodBrands = (state.pumpSets || []).map(p => String(p?.pump_brand || "").trim()).filter(b => b && b !== "-" && b.toUpperCase() !== "OTHER");
    const uniqueBrands = Array.from(new Set(prodBrands));
    const prodVal = uniqueBrands.join(" / ") || activePs?.pump_brand || document.getElementById("sr_pump_brand")?.value || state.currentTicket?.Product || "";
    const ioVal = state.currentTicket?.SalesOrders || "";

    initialData = {
      exp_request_no: reqVal,
      exp_date: dateVal,
      exp_customer: custVal,
      exp_sales: spVal,
      exp_sales_name: spVal,
      exp_group: sgVal,
      exp_product: prodVal,
      exp_io: ioVal,
      exp_place: plantVal,
      exp_contact: contactVal,
      exp_tel: telVal,
      exp_cost_labor: true,
      exp_amt_labor: "SD-EPS-01",
      exp_sr_tech_name: "รณพร",
      exp_mgr_name: "Paisan Sangawong",
      exp_tech_date: dateVal,
      exp_sr_tech_date: dateVal,
      exp_sales_date: dateVal,
      exp_mgr_date: dateVal
    };
  } else if (code === "FM-EPS-23") {
    initialData = {
      sr_serviced_date: servDateVal,
      serviced_date: servDateVal,
      sr_time_start: startVal,
      time_start: startVal,
      sr_time_finished: finishVal,
      time_finished: finishVal,
      service_subjects: [],
      problem_ticks: [],
      prevention_ticks: [],
      cause: "",
      repairing: ""
    };
  } else if (code === "FM-EPS-22") {
    initialData = {
      cr_date: dateVal,
      date: dateVal,
      cr_serviced_date: servDateVal,
      serviced_date: servDateVal,
      cr_time_start: startVal,
      time_start: startVal,
      cr_time_finished: finishVal,
      time_finished: finishVal
    };
  } else if (code === "FM-EPS-31") {
    initialData = {
      insp_sheet_date: typeof formatIsoToDmy === "function" ? formatIsoToDmy(dateVal) : dateVal,
      insp_incoming_date: dateVal,
      insp_approve_incoming_date: dateVal,
      measuring_with: "Vernier Caliper"
    };
  } else if (code === "FM-EPS-25") {
    initialData = {
      parts: [],
      parts_customer: custVal,
      parts_plant: plantVal,
      parts_contact_person: contactVal,
      parts_contact_no: telVal,
      customer: custVal,
      plant: plantVal,
      contact_person: contactVal,
      contact_no: telVal,
      parts_sheet_date: dateVal,
      parts_incoming_date: dateVal,
      parts_incoming_approve_date: dateVal
    };
  } else if (code === "PHOTO_REPORT") {
    const defaultTechRep = document.getElementById("techSignerName")?.value?.trim() || "";
    initialData = {
      customer: custVal,
      plant: plantVal,
      job: "",
      date: formatIsoToDmy(dateVal),
      date_dmy: formatIsoToDmy(dateVal),
      reported_by: defaultTechRep,
      recommended: "",
      cover_id: activePs.id,
      photos: []
    };
  } else if (code === "FM-EPS-33") {
    const reqVal = document.getElementById("sr_request_no")?.value?.trim() || state.currentTicket?.TicketNo || "";
    const existingPartsInst = state.packageInstances.find(i => i.code === "FM-EPS-25" && i.pumpSetId === activePs.id);
    const existingExpInst = state.packageInstances.find(i => i.code === "FM-EPS-21");
    const ioVal = existingExpInst?.data?.exp_io || existingPartsInst?.data?.parts_io_no || state.currentTicket?.SalesOrders || state.currentTicket?.SalesOrder || "";
    const curDetailStr = String(state.currentTicket?.ProblemDetail || state.currentTicket?.Description || state.currentTicket?.Detail || state.currentTicket?.["Detail of work"] || "").trim();
    const crmJobHint = typeof extractClientJobHint === "function" ? extractClientJobHint(curDetailStr) : "";
    const jobVal = existingPartsInst?.data?.parts_job_no || crmJobHint || "";
    initialData = {
      del_request_no: reqVal,
      del_customer: custVal,
      del_date: dateVal,
      del_io_no: ioVal,
      del_job_no: jobVal,
      del_finish_date: dateVal,
      del_receiver_sig: "",
      del_receiver_points: null,
      del_receiver_name: "",
      del_receiver_date: dateVal,
      del_sender_name: "",
      del_sender_date: dateVal,
      del_approver_name: "",
      del_approver_date: dateVal,
      del_remark: ""
    };
  } else if (code === "FM-EPS-45") {
    initialData = {
      sat_customer: custVal,
      sat_contact_person: contactVal,
      sat_contact_no: telVal,
      sat_eval_date: dateVal,
      ratings: {},
      total_score: 0,
      max_score: 56,
      suggestions: ""
    };
  }

  const defaultLabel = isJob ? "" : activePs.label;

  const newInst = {
    id: newId,
    code: code,
    title: def.title,
    num: num,
    pumpSetId: isJob ? null : activePs.id,
    customLabel: customLabel || defaultLabel,
    data: initialData
  };

  // Pre-fill all Pump/Motor/Gear data automatically from the active Pump Set!
  if (!isJob) {
    applyPumpProfileToInstanceData(newInst, activePs);
    if (code === "FM-EPS-25" || code === "FM-EPS-31") {
      backfillEmptySignoffsFromSibling(newInst, true);
    }
  }

  state.packageInstances.push(newInst);
  closeAddFormModal();
  selectPackageInstance(newId);
  syncDraftAfterFormChange();

  const whereText = isJob ? "" : ` ในชุด ${activePs.label}`;
  showToast(`เพิ่มใบงาน ${def.shortTitle}${whereText} เรียบร้อยแล้ว`);
}

function removeFormFromPackage(instId) {
  const inst = state.packageInstances.find(i => i.id === instId);
  const def = FORM_DEFS[inst?.code] || { shortTitle: inst?.code || "ใบงาน" };
  const label = inst?.customLabel || (inst?.num > 1 ? `#${inst.num}` : def.shortTitle);

  if (!confirm(`ต้องการลบใบงาน "${def.shortTitle} ${label}" ออกจากรายงานนี้ใช่หรือไม่?`)) return;

  state.packageInstances = state.packageInstances.filter(i => i.id !== instId);

  if (state.activeInstanceId === instId) {
    const activePsId = state.activePumpSetId;
    const sameSetNext = state.packageInstances.find(i => !isJobLevelCode(i.code) && i.pumpSetId === activePsId);
    state.activeInstanceId = sameSetNext ? sameSetNext.id : null;
  }

  renderPackageTabs();

  if (state.activeInstanceId) {
    selectPackageInstance(state.activeInstanceId);
  } else {
    applyPackageViewMode();
  }

  syncDraftAfterFormChange();
  showToast("ลบใบงานออกจากชุดรายงานแล้ว");
}

function clearAllFormsInPackage() {
  if (!state.packageInstances || state.packageInstances.length === 0) return;
  if (!confirm(`ต้องการลบใบงานทั้งหมด (${state.packageInstances.length} ใบงาน) ออกจากรายงานนี้ใช่หรือไม่?

ข้อมูลใบงานที่ลบจะถูกล้างออกจากระบบและร่างงานทั้งหมด`)) return;

  state.packageInstances = [];
  state.activeInstanceId = null;
  state.pumpSets = [createDefaultPumpSet(1)];
  state.activePumpSetId = state.pumpSets[0].id;
  state.activePhotoReportPhotos = [];

  const ticketNo = document.getElementById("sr_request_no")?.value.trim() 
    || document.getElementById("heroRequestInput")?.value.trim()
    || state.currentTicket?.TicketNo;

  if (ticketNo && ticketNo !== "DRAFT") {
    try {
      localStorage.removeItem(`siamraj_draft_${ticketNo}`);
      localStorage.removeItem(`siamraj_draft_time_${ticketNo}`);
      fetch(`/api/reports/clear-draft/${encodeURIComponent(ticketNo)}`, { method: "POST" }).catch(() => {});
    } catch (_) {}
  }

  renderPackageTabs();
  applyPackageViewMode();
  showToast("ลบใบงานทั้งหมดออกจากรายงานนี้แล้ว");
}

function syncDraftAfterFormChange() {
  const ticketNo = document.getElementById("sr_request_no")?.value.trim() 
    || document.getElementById("heroRequestInput")?.value.trim()
    || state.currentTicket?.TicketNo;

  if (!ticketNo || ticketNo === "DRAFT") return;

  try {
    if (state.packageInstances.length === 0) {
      localStorage.removeItem(`siamraj_draft_${ticketNo}`);
      localStorage.removeItem(`siamraj_draft_time_${ticketNo}`);
      localStorage.setItem(`siamraj_draft_cleared_${ticketNo}`, "true");
      fetch(`/api/reports/clear-draft/${encodeURIComponent(ticketNo)}`, { method: "POST" }).catch(() => {});
    } else {
      localStorage.removeItem(`siamraj_draft_cleared_${ticketNo}`);
      const rawData = collectReportData();
      const cleanData = stripDraftBloat(rawData);
      cleanData.form_instances = JSON.parse(JSON.stringify(state.packageInstances));
      cleanData.active_instance_id = state.activeInstanceId;
      cleanData.pump_sets = JSON.parse(JSON.stringify(state.pumpSets || []));
      cleanData.active_pump_set_id = state.activePumpSetId;
      localStorage.setItem(`siamraj_draft_${ticketNo}`, JSON.stringify(cleanData));
      localStorage.setItem(`siamraj_draft_time_${ticketNo}`, new Date().toISOString());
      fetch("/api/reports/save-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_no: ticketNo, data: cleanData })
      }).then(r => r.ok ? r.json() : null).then(res => {
        if (res && res.saved_at) {
          state.loadedServerUpdatedAt = res.saved_at;
          state.hasUnsavedEdits = false;
          cleanData._updated_at = res.saved_at;
          try {
            localStorage.setItem(`siamraj_draft_${ticketNo}`, JSON.stringify(cleanData));
            localStorage.setItem(`siamraj_draft_time_${ticketNo}`, res.saved_at);
          } catch (_) {}
        }
      }).catch(() => {});
    }
  } catch (err) {
    console.warn("syncDraftAfterFormChange notice:", err);
  }
}



function selectPackageInstance(instId) {
  if (!instId) {
    state.activeInstanceId = null;
    applyPackageViewMode();
    return;
  }

  // 1. Save data of previous active instance in memory ONLY (do NOT trigger cloud auto-save just for switching tabs!)
  if (state.activeInstanceId && state.activeInstanceId !== instId) {
    saveCurrentActiveInstanceData(true);
  }

  // 2. Set active instance
  state.activeInstanceId = instId;

  const inst = state.packageInstances.find(i => i.id === instId);

  if (!inst) {
    state.activeInstanceId = null;
    applyPackageViewMode();
    return;
  }

  // Keep active Pump Set synced with selected pump-level form
  if (!isJobLevelCode(inst.code) && inst.pumpSetId) {
    state.activePumpSetId = inst.pumpSetId;
  }



  const def = FORM_DEFS[inst.code] || { 

    badgeBg: "bg-red-600", 

    title: inst.code, 

    shortTitle: inst.code, 

    panelId: `panel-${inst.code}` 

  };



  // 3. Update Indicator Bar

  const badgeEl = document.getElementById("activeFormBadge");

  const titleEl = document.getElementById("activeFormTitle");

  const subEl = document.getElementById("activeFormSubtitle");

  const custLabelInput = document.getElementById("activeFormCustomLabel");



  if (badgeEl) {

    badgeEl.innerText = inst.code;

    badgeEl.className = `${def.badgeBg} text-white text-xs font-bold px-2 py-0.5 rounded`;

  }

  if (titleEl) titleEl.innerText = def.title;

  if (subEl) subEl.innerText = (inst.num > 1) ? `ชุดที่ ${inst.num}` : (inst.customLabel || "ใบที่ 1");

  if (custLabelInput) custLabelInput.value = inst.customLabel || "";



  // Quick Photo Add Button toggle

  const btnAddPhoto = document.getElementById("btnHeaderAddPhotoReport");

  if (btnAddPhoto) {

    if (inst.code === "PHOTO_REPORT") {

      btnAddPhoto.classList.remove("hidden");

    } else {

      btnAddPhoto.classList.add("hidden");

    }

  }



  // 4. Show/Hide Panels according to view mode

  applyPackageViewMode();



  // 5. Load instance data into DOM

  loadInstanceDataIntoDom(inst);



  // 6. Highlight active tab

  renderPackageTabs();



  // 7. If FM-EPS-23 or FM-EPS-22 (signatures enabled), resize pads and restore signatures
  if (inst.code === "FM-EPS-23" || inst.code === "FM-EPS-22") {
    setTimeout(resizeSignPads, 50);
  }



  // 8. Sync Top Navbar highlight (Report vs Photo)

  updateTopNavHighlight(inst.code === "PHOTO_REPORT" ? "photo" : "report");

  initIcons();

}



function updateActiveFormCustomLabel(val) {

  const inst = state.packageInstances.find(i => i.id === state.activeInstanceId);

  if (inst) {

    inst.customLabel = val.trim();

    const subEl = document.getElementById("activeFormSubtitle");

    if (subEl) subEl.innerText = inst.customLabel || (inst.num > 1 ? `ชุดที่ ${inst.num}` : "ใบที่ 1");

    renderPackageTabs();

  }

}



function togglePackageViewMode() {

  // Always enforce strict focused tab view

  state.packageViewMode = "tab";

  applyPackageViewMode();

}



function applyPackageViewMode() {

  const noFormEl = document.getElementById("noFormPlaceholder");

  const indicatorEl = document.getElementById("activeFormHeaderIndicator");



  // All known form panel IDs

  const ALL_PANEL_IDS = [
    "panel-FM-EPS-21",

    "panel-FM-EPS-23",

    "panel-FM-EPS-22",

    "panel-FM-EPS-31",

    "panel-FM-EPS-25",

    "panel-PHOTO_REPORT",

    "panel-FM-EPS-33",

    "panel-FM-EPS-45"

  ];



  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);

  if (!activeInst) {
    ALL_PANEL_IDS.forEach(pid => {
      const p = document.getElementById(pid);
      if (p) {
        p.classList.add("hidden");
        p.style.display = "none";
      }
    });
    const sigPanel = document.getElementById("panel-signatures");
    if (sigPanel) {
      sigPanel.classList.add("hidden");
      sigPanel.style.display = "none";
    }
    if (indicatorEl) indicatorEl.classList.add("hidden");
    if (noFormEl) {
      noFormEl.classList.remove("hidden");
      const activePs = ensurePumpSetsInitialized();
      const h3 = noFormEl.querySelector("h3");
      if (h3) {
        h3.innerText = state.packageInstances.length === 0
          ? "ยังไม่มีใบงานในรายงานนี้"
          : `ยังไม่มีใบงานในชุด ${activePs.label}`;
      }
    }
    initIcons();
    return;
  }

  if (noFormEl) noFormEl.classList.add("hidden");
  if (indicatorEl) indicatorEl.classList.remove("hidden");



  // 1. Strictly hide ALL form panels both via CSS class and inline display: none

  ALL_PANEL_IDS.forEach(pid => {

    const p = document.getElementById(pid);

    if (p) {

      p.classList.add("hidden");

      p.style.display = "none";

    }

  });



  // 2. Reveal ONLY the active form panel

  const activePanelId = FORM_DEFS[activeInst.code]?.panelId || `panel-${activeInst.code}`;

  const targetPanel = document.getElementById(activePanelId);

  if (targetPanel) {

    targetPanel.classList.remove("hidden");

    targetPanel.style.display = "block";

  }



  // 3. Digital Signatures: Show when Service Report (FM-EPS-23) or Check Report (FM-EPS-22) is active

  const sigPanel = document.getElementById("panel-signatures");

  if (sigPanel) {

    if (activeInst.code === "FM-EPS-23" || activeInst.code === "FM-EPS-22") {

      sigPanel.classList.remove("hidden");

      sigPanel.style.display = "block";

    } else {

      sigPanel.classList.add("hidden");

      sigPanel.style.display = "none";

    }

  }



  initIcons();

}



function saveCurrentActiveInstanceData(skipAutoSchedule = false) {

  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);

  if (!activeInst) return;

  const prevActiveData = activeInst.data ? { ...activeInst.data } : {};



  if (activeInst.code === "FM-EPS-21") {
    activeInst.data = {
      exp_request_no: document.getElementById("exp_request_no")?.value || "",
      exp_date: document.getElementById("exp_date")?.value || "",
      exp_customer: document.getElementById("exp_customer")?.value || "",
      exp_sales: document.getElementById("exp_sales")?.value || "",
      exp_group: document.getElementById("exp_group")?.value || "",
      exp_product: document.getElementById("exp_product")?.value || "",
      exp_io: document.getElementById("exp_io")?.value || "",
      exp_place: document.getElementById("exp_place")?.value || "",
      exp_contact: document.getElementById("exp_contact")?.value || "",
      exp_tel: document.getElementById("exp_tel")?.value || "",
      // Jobs
      exp_job_install: document.getElementById("exp_job_install")?.checked || false,
      exp_job_startup: document.getElementById("exp_job_startup")?.checked || false,
      exp_job_repair: document.getElementById("exp_job_repair")?.checked || false,
      exp_job_alignment: document.getElementById("exp_job_alignment")?.checked || false,
      exp_job_other1: document.getElementById("exp_job_other1")?.checked || false,
      exp_job_other1_text: document.getElementById("exp_job_other1_text")?.value || "",
      exp_job_other2: document.getElementById("exp_job_other2")?.checked || false,
      exp_job_other2_text: document.getElementById("exp_job_other2_text")?.value || "",
      exp_job_other3: document.getElementById("exp_job_other3")?.checked || false,
      exp_job_other3_text: document.getElementById("exp_job_other3_text")?.value || "",
      // Costs
      exp_cost_labor: document.getElementById("exp_cost_labor")?.checked || false,
      exp_amt_labor: document.getElementById("exp_amt_labor")?.value || "",
      exp_cost_toll: document.getElementById("exp_cost_toll")?.checked || false,
      exp_amt_toll: document.getElementById("exp_amt_toll")?.value || "",
      exp_cost_gas: document.getElementById("exp_cost_gas")?.checked || false,
      exp_amt_gas: document.getElementById("exp_amt_gas")?.value || "",
      exp_gas_distance: document.getElementById("exp_gas_distance")?.value || "",
      exp_cost_equip: document.getElementById("exp_cost_equip")?.checked || false,
      exp_amt_equip: document.getElementById("exp_amt_equip")?.value || "",
      exp_cost_allowance: document.getElementById("exp_cost_allowance")?.checked || false,
      exp_amt_allowance: document.getElementById("exp_amt_allowance")?.value || "",
      exp_cost_hotel: document.getElementById("exp_cost_hotel")?.checked || false,
      exp_amt_hotel: document.getElementById("exp_amt_hotel")?.value || "",
      exp_cost_other: document.getElementById("exp_cost_other")?.checked || false,
      exp_amt_other: document.getElementById("exp_amt_other")?.value || "",
      // Work summary
      exp_work_start: document.getElementById("exp_work_start")?.value || "",
      exp_work_end: document.getElementById("exp_work_end")?.value || "",
      exp_work_total: document.getElementById("exp_work_total")?.value || "",
      exp_travel_to_start: document.getElementById("exp_travel_to_start")?.value || "",
      exp_travel_to_end: document.getElementById("exp_travel_to_end")?.value || "",
      exp_travel_to_total: document.getElementById("exp_travel_to_total")?.value || "",
      exp_travel_back_start: document.getElementById("exp_travel_back_start")?.value || "",
      exp_travel_back_end: document.getElementById("exp_travel_back_end")?.value || "",
      exp_travel_back_total: document.getElementById("exp_travel_back_total")?.value || "",
      exp_distance: document.getElementById("exp_distance")?.value || "",
      exp_crew_tech: document.getElementById("exp_crew_tech")?.value || "",
      exp_crew_sr_tech: document.getElementById("exp_crew_sr_tech")?.value || "",
      exp_crew_eng: document.getElementById("exp_crew_eng")?.value || "",
      // Charge to
      exp_charge_sales: document.getElementById("exp_charge_sales")?.checked || false,
      exp_charge_sales_amt: document.getElementById("exp_charge_sales_amt")?.value || "",
      exp_charge_service: document.getElementById("exp_charge_service")?.checked || false,
      exp_charge_service_amt: document.getElementById("exp_charge_service_amt")?.value || "",
      exp_charge_company: document.getElementById("exp_charge_company")?.checked || false,
      exp_charge_company_amt: document.getElementById("exp_charge_company_amt")?.value || "",
      // Results
      exp_res_completed: document.getElementById("exp_res_completed")?.checked || false,
      exp_res_in_progress: document.getElementById("exp_res_in_progress")?.checked || false,
      exp_res_pending_approval: document.getElementById("exp_res_pending_approval")?.checked || false,
      exp_res_pending_parts: document.getElementById("exp_res_pending_parts")?.checked || false,
      exp_res_no_repair: document.getElementById("exp_res_no_repair")?.checked || false,
      // Fund from
      exp_fund_io_job: document.getElementById("exp_fund_io_job")?.checked || false,
      exp_fund_io_orderer: document.getElementById("exp_fund_io_orderer")?.checked || false,
      exp_fund_budget: document.getElementById("exp_fund_budget")?.checked || false,
      exp_fund_other: document.getElementById("exp_fund_other")?.checked || false,
      // Comments
      exp_comments: document.getElementById("exp_comments")?.value || "",
      // Signatures
      exp_tech_name: document.getElementById("exp_tech_name")?.value || "",
      exp_tech_date: document.getElementById("exp_tech_date")?.value || "",
      exp_sr_tech_name: document.getElementById("exp_sr_tech_name")?.value || "",
      exp_sr_tech_date: document.getElementById("exp_sr_tech_date")?.value || "",
      exp_sales_name: document.getElementById("exp_sales_name")?.value || "",
      exp_sales_date: document.getElementById("exp_sales_date")?.value || "",
      exp_mgr_name: document.getElementById("exp_mgr_name")?.value || "",
      exp_mgr_date: document.getElementById("exp_mgr_date")?.value || ""
    };
  } else if (activeInst.code === "FM-EPS-31") {

    const rows = (state.currentInspRows && state.currentInspRows.length > 0) ? state.currentInspRows : INSP_DEFAULT_ROWS;

    const measurements = rows.map((row, idx) => ({

      part_name: row.part,

      position: row.pos,

      std_in: row.std_in || "-",

      std_mm: row.std_mm || "-",

      std_min: row.min || (row.val_mm ? row.val_mm.toString() : "-"),

      std_max: row.max || (row.val_mm ? row.val_mm.toString() : "-"),

      cmp: row.cmp || "",

      val_mm: row.val_mm || null,

      val_in: row.val_in || null,

      in_a: document.getElementById(`insp_in_a_${idx}`)?.value || "-",

      in_b: document.getElementById(`insp_in_b_${idx}`)?.value || "-",

      final_a: document.getElementById(`insp_fi_a_${idx}`)?.value || "-",

      final_b: document.getElementById(`insp_fi_b_${idx}`)?.value || "-",

      result: document.getElementById(`insp_badge_${idx}`)?.innerText || "PASS",

      remark: document.getElementById(`insp_rem_${idx}`)?.value || ""

    }));



    const sheetBrand = document.getElementById("insp_sheet_brand")?.value?.trim() || 

                       document.getElementById("inspBrandCustomInput")?.value?.trim() || 

                       document.getElementById("inspBrandSelect")?.value || "VIKING";

    const brandSelect = document.getElementById("inspBrandSelect")?.value || "VIKING";

    const brandCustom = document.getElementById("inspBrandCustomInput")?.value?.trim() || "";

    const sheetModel = document.getElementById("insp_sheet_model")?.value?.trim() || "";

    const sheetSerial = document.getElementById("insp_sheet_serial")?.value?.trim() || "";

    const sheetCode = document.getElementById("insp_sheet_code")?.value?.trim() || "";

    const sheetDate = document.getElementById("insp_sheet_date")?.value?.trim() || "";

    const inspModelInput = document.getElementById("inspModelInput")?.value?.trim() || "";



    let mw = document.getElementById("insp_measuring_with")?.value || "Vernier Caliper";

    if (!mw || mw.includes("Bore Gauge")) mw = "Vernier Caliper";



    activeInst.data = {

      measurements: measurements,

      currentInspRows: state.currentInspRows,

      currentInspModel: state.currentInspModel,

      currentInspPIR: state.currentInspPIR,

      inspModelInput: inspModelInput,

      brand_select: brandSelect,

      brand_custom: brandCustom,

      measuring_with: mw,

      insp_sheet_date: sheetDate,

      date: sheetDate || formatIsoToDmy(document.getElementById("sr_date")?.value) || "",

      tech_incoming_name: document.getElementById("insp_tech_incoming")?.value || "",

      tech_final_name: document.getElementById("insp_tech_final")?.value || "",

      approve_incoming_name: document.getElementById("insp_approve_incoming")?.value || "",

      approve_final_name: document.getElementById("insp_approve_final")?.value || "",

      insp_incoming_req_no: document.getElementById("insp_incoming_req_no")?.value || "",

      insp_final_req_no: document.getElementById("insp_final_req_no")?.value || "",

      insp_incoming_date: document.getElementById("insp_incoming_date")?.value || "",

      insp_final_date: document.getElementById("insp_final_date")?.value || "",

      insp_approve_incoming_date: document.getElementById("insp_approve_incoming_date")?.value || "",

      insp_approve_final_date: document.getElementById("insp_approve_final_date")?.value || "",

      brand: sheetBrand,

      model: sheetModel || state.currentInspModel || inspModelInput || "",

      sheet_brand: sheetBrand,

      sheet_model: sheetModel,

      sheet_serial: sheetSerial,

      sheet_code: sheetCode,

      sheet_date: sheetDate

    };

    if (sheetModel) activeInst.data.pump_model = sheetModel;

    if (sheetSerial) activeInst.data.serial_no = sheetSerial;

    if (sheetCode) activeInst.data.pump_code = sheetCode;

    if (sheetBrand) activeInst.data.pump_brand = sheetBrand;



  } else if (activeInst.code === "FM-EPS-25") {

    const sheetModel = document.getElementById("parts_sheet_model")?.value?.trim() || "";

    const sheetSerial = document.getElementById("parts_sheet_serial")?.value?.trim() || "";

    const sheetCode = document.getElementById("parts_sheet_code")?.value?.trim() || "";

    const partsBrand = document.getElementById("partsBrandSelect")?.value || "VIKING";

    const partsBrandCustom = document.getElementById("partsBrandCustomInput")?.value?.trim() || "";

    const partsModelInput = document.getElementById("partsModelInput")?.value?.trim() || "";



    const partsJobNo = document.getElementById("parts_job_no")?.value?.trim() || "";

    const partsIoNo = document.getElementById("parts_io_no")?.value?.trim() || "";

    const partsCustomer = document.getElementById("parts_customer")?.value?.trim() || "";

    const partsPlant = document.getElementById("parts_plant")?.value?.trim() || "";

    const partsContactPerson = document.getElementById("parts_contact_person")?.value?.trim() || "";

    const partsContactNo = document.getElementById("parts_contact_no")?.value?.trim() || "";

    const partsSheetDate = document.getElementById("parts_sheet_date")?.value?.trim() || "";



    activeInst.data = {

      parts: JSON.parse(JSON.stringify(state.parts)),

      sale_name: document.getElementById("parts_sale_name")?.value || "",

      receiver_name: document.getElementById("parts_receiver_name")?.value || "",

      receive_date: document.getElementById("parts_receive_date")?.value || "",

      due_date: document.getElementById("parts_due_date")?.value || "",

      delivery_date: document.getElementById("parts_delivery_date")?.value || "",

      test_pump_note: document.getElementById("parts_test_pump_note")?.value || "",

      parts_incoming_report: document.getElementById("parts_incoming_report")?.value || "",

      parts_final_report: document.getElementById("parts_final_report")?.value || "",

      parts_incoming_req_no: document.getElementById("parts_incoming_req_no")?.value || "",

      parts_final_req_no: document.getElementById("parts_final_req_no")?.value || "",

      parts_incoming_tech: document.getElementById("parts_incoming_tech")?.value || "",

      parts_incoming_date: document.getElementById("parts_incoming_date")?.value || "",

      parts_incoming_approve: document.getElementById("parts_incoming_approve")?.value || "",

      parts_incoming_approve_date: document.getElementById("parts_incoming_approve_date")?.value || "",

      parts_final_tech: document.getElementById("parts_final_tech")?.value || "",

      parts_final_date: document.getElementById("parts_final_date")?.value || "",

      parts_final_approve: document.getElementById("parts_final_approve")?.value || "",

      parts_final_approve_date: document.getElementById("parts_final_approve_date")?.value || "",

      show_prices: document.getElementById("toggleShowPrices")?.checked || false,

      sheet_model: sheetModel,

      sheet_serial: sheetSerial,

      sheet_code: sheetCode,

      parts_brand: partsBrand,

      parts_brand_custom: partsBrandCustom,

      parts_model_input: partsModelInput,

      job_no: partsJobNo,

      io_no: partsIoNo,

      customer: partsCustomer,

      plant: partsPlant,

      contact_person: partsContactPerson,

      contact_no: partsContactNo,

      sheet_date: partsSheetDate,

      parts_job_no: partsJobNo,

      parts_io_no: partsIoNo,

      parts_customer: partsCustomer,

      parts_plant: partsPlant,

      parts_contact_person: partsContactPerson,

      parts_contact_no: partsContactNo,

      parts_sheet_date: partsSheetDate,

      bom_catalog: state.bomPartsCatalog,

      current_bom_model: state.currentBomModel,

      current_bom_diagram: state.currentBomDiagram

    };

    if (sheetModel) activeInst.data.pump_model = sheetModel;

    if (sheetSerial) activeInst.data.serial_no = sheetSerial;

    if (sheetCode) activeInst.data.pump_code = sheetCode;

    if (partsBrandCustom || partsBrand) activeInst.data.pump_brand = partsBrandCustom || partsBrand;



  } else if (activeInst.code === "FM-EPS-22") {

    const sheetModel = document.getElementById("cr_sheet_model")?.value?.trim() || "";

    const sheetSerial = document.getElementById("cr_sheet_serial")?.value?.trim() || "";

    const sheetCode = document.getElementById("cr_sheet_code")?.value?.trim() || "";

    const sheetBrand = document.getElementById("cr_pump_brand")?.value || "VIKING";

    const crDate = document.getElementById("cr_date")?.value || "";

    const crServDate = document.getElementById("cr_serviced_date")?.value || "";

    const crStart = document.getElementById("cr_time_start")?.value || "";

    const crFinish = document.getElementById("cr_time_finished")?.value || "";



    const prevData = activeInst.data || {};

    activeInst.data = {

      ...prevData,

      pump_brand: sheetBrand,

      pump_model: sheetModel,

      serial_no: sheetSerial,

      pump_code: sheetCode,

      cr_date: crDate,

      date: crDate || prevData.date || formatIsoToDmy(document.getElementById("sr_date")?.value) || "",

      cr_serviced_date: crServDate,

      serviced_date: crServDate || prevData.serviced_date || formatIsoToDmy(document.getElementById("sr_serviced_date")?.value) || "",

      cr_time_start: crStart,

      time_start: crStart || prevData.time_start || document.getElementById("sr_time_start")?.value || "",

      cr_time_finished: crFinish,

      time_finished: crFinish || prevData.time_finished || document.getElementById("sr_time_finished")?.value || "",

      motor_brand: document.getElementById("cr_motor_brand")?.value || "",

      motor_kw: document.getElementById("cr_motor_kw")?.value || "",

      motor_rpm: document.getElementById("cr_motor_rpm")?.value || "",

      motor_max_amp: document.getElementById("cr_motor_max_amp")?.value || "",

      gear_brand: document.getElementById("cr_gear_brand")?.value || "",

      gear_ratio: document.getElementById("cr_gear_ratio")?.value || "",

      gear_model: document.getElementById("cr_gear_model")?.value || "",

      gear_serial: document.getElementById("cr_gear_serial")?.value || "",

      recommendation: document.getElementById("cr_recommendation")?.value || "",

      sheet_model: sheetModel,

      sheet_serial: sheetSerial,

      sheet_code: sheetCode

    };
    const visList = VISUAL_ITEMS.map((item, idx) => {
      const selected = document.querySelector(`input[name="vis_check_${idx}"]:checked`)?.value || "";
      const remark = document.getElementById(`vis_rem_${idx}`)?.value || "";
      const note = document.getElementById(`vis_note_${idx}`)?.value || "";
      return { item, status: selected, remark, note };
    });
    activeInst.data.visual_checklist = visList;
    activeInst.data.cr_subjects = Array.from(document.querySelectorAll('input[name="cr_subject"]:checked')).map(c => c.value);

    // Alignment
    activeInst.data.alignment = {
      check_radial: {
        "0": document.getElementById("al_c_r_0")?.value || "",
        "90": document.getElementById("al_c_r_90")?.value || "",
        "180": document.getElementById("al_c_r_180")?.value || "",
        "270": document.getElementById("al_c_r_270")?.value || ""
      },
      check_x: {
        "0": document.getElementById("al_c_x_0")?.value || "",
        "90": document.getElementById("al_c_x_90")?.value || "",
        "180": document.getElementById("al_c_x_180")?.value || "",
        "270": document.getElementById("al_c_x_270")?.value || ""
      },
      check_dbse: document.getElementById("al_c_dbse")?.value || "",
      reset_radial: {
        "0": document.getElementById("al_r_r_0")?.value || "",
        "90": document.getElementById("al_r_r_90")?.value || "",
        "180": document.getElementById("al_r_r_180")?.value || "",
        "270": document.getElementById("al_r_r_270")?.value || ""
      },
      reset_x: {
        "0": document.getElementById("al_r_x_0")?.value || "",
        "90": document.getElementById("al_r_x_90")?.value || "",
        "180": document.getElementById("al_r_x_180")?.value || "",
        "270": document.getElementById("al_r_x_270")?.value || ""
      },
      reset_dbse: document.getElementById("al_r_dbse")?.value || "",
      sv_gauge: document.getElementById("al_sv_gauge")?.value || "",
      note: document.getElementById("al_note")?.value || ""
    };

    // Vibration
    activeInst.data.vibration = {
      meter_sv: document.getElementById("vb_meter_sv")?.value || "",
      thermometer_sv: document.getElementById("vb_thermometer_sv")?.value || "",
      pump: {
        dh: document.getElementById("vb_p_dh")?.value || "",
        dv: document.getElementById("vb_p_dv")?.value || "",
        da: document.getElementById("vb_p_da")?.value || "",
        nh: document.getElementById("vb_p_nh")?.value || "",
        nv: document.getElementById("vb_p_nv")?.value || "",
        na: document.getElementById("vb_p_na")?.value || "",
        t_de: document.getElementById("vb_p_tde")?.value || "",
        t_nde: document.getElementById("vb_p_tnde")?.value || ""
      },
      motor: {
        dh: document.getElementById("vb_m_dh")?.value || "",
        dv: document.getElementById("vb_m_dv")?.value || "",
        da: document.getElementById("vb_m_da")?.value || "",
        nh: document.getElementById("vb_m_nh")?.value || "",
        nv: document.getElementById("vb_m_nv")?.value || "",
        na: document.getElementById("vb_m_na")?.value || "",
        t_de: document.getElementById("vb_m_tde")?.value || "",
        t_nde: document.getElementById("vb_m_tnde")?.value || ""
      },
      gear: {
        dh: document.getElementById("vb_g_dh")?.value || "",
        dv: document.getElementById("vb_g_dv")?.value || "",
        da: document.getElementById("vb_g_da")?.value || "",
        nh: document.getElementById("vb_g_nh")?.value || "",
        nv: document.getElementById("vb_g_nv")?.value || "",
        na: document.getElementById("vb_g_na")?.value || "",
        t_de: document.getElementById("vb_g_tde")?.value || "",
        t_nde: document.getElementById("vb_g_tnde")?.value || ""
      }
    };

    // Operation
    activeInst.data.operation = {
      ins_u: document.getElementById("op_ins_u")?.value || "",
      ins_v: document.getElementById("op_ins_v")?.value || "",
      ins_w: document.getElementById("op_ins_w")?.value || "",
      cur_u: document.getElementById("op_cur_u")?.value || "",
      cur_v: document.getElementById("op_cur_v")?.value || "",
      cur_w: document.getElementById("op_cur_w")?.value || "",
      vol_uv: document.getElementById("op_vol_uv")?.value || "",
      vol_uw: document.getElementById("op_vol_uw")?.value || "",
      vol_vw: document.getElementById("op_vol_vw")?.value || "",
      speed: document.getElementById("op_speed")?.value || ""
    };

    if (sheetModel) activeInst.data.pump_model = sheetModel;

    if (sheetSerial) activeInst.data.serial_no = sheetSerial;

    if (sheetCode) activeInst.data.pump_code = sheetCode;

    if (sheetBrand) activeInst.data.pump_brand = sheetBrand;



  } else if (activeInst.code === "FM-EPS-23") {
    const sheetModel = document.getElementById("sr_pump_model")?.value?.trim() || "";
    const sheetSerial = document.getElementById("sr_serial_no")?.value?.trim() || "";
    const sheetCode = document.getElementById("sr_pump_code")?.value?.trim() || "";
    const sheetBrand = document.getElementById("sr_pump_brand")?.value || "VIKING";

    const srServDate = document.getElementById("sr_serviced_date")?.value || "";
    const srStart = document.getElementById("sr_time_start")?.value || "";
    const srFinish = document.getElementById("sr_time_finished")?.value || "";

    const prevData = activeInst.data || {};

    const subjects = [];
    document.querySelectorAll('input[name="sr_subject"]:checked').forEach(el => subjects.push(el.value));
    const problems = [];
    document.querySelectorAll('input[name="sr_problem"]:checked').forEach(el => problems.push(el.value));
    const prevs = [];
    document.querySelectorAll('input[name="sr_prev"]:checked').forEach(el => prevs.push(el.value));
    const testResEl = document.querySelector('input[name="sr_test_result"]:checked');

    activeInst.data = {
      ...prevData,
      pump_brand: sheetBrand,
      pump_model: sheetModel,
      serial_no: sheetSerial,
      pump_code: sheetCode,
      sr_serviced_date: srServDate,
      serviced_date: srServDate || prevData.serviced_date || (typeof formatIsoToDmy === "function" ? formatIsoToDmy(document.getElementById("sr_date")?.value) : "") || "",
      sr_time_start: srStart,
      time_start: srStart || prevData.time_start || "",
      sr_time_finished: srFinish,
      time_finished: srFinish || prevData.time_finished || "",
      motor_brand: document.getElementById("sr_motor_brand")?.value || "",
      motor_kw: document.getElementById("sr_motor_kw")?.value || "",
      motor_rpm: document.getElementById("sr_motor_rpm")?.value || "",
      motor_max_amp: document.getElementById("sr_motor_max_amp")?.value || "",
      gear_brand: document.getElementById("sr_gear_brand")?.value || "",
      gear_ratio: document.getElementById("sr_gear_ratio")?.value || "",
      gear_model: document.getElementById("sr_gear_model")?.value || "",
      gear_serial: document.getElementById("sr_gear_serial")?.value || "",
      service_subjects: subjects,
      subject_other: document.getElementById("sr_subject_other")?.value || "",
      problem_ticks: problems,
      problem_pump: document.getElementById("sr_problem_pump")?.value || "",
      problem_motor: document.getElementById("sr_problem_motor")?.value || "",
      problem_coupling: document.getElementById("sr_problem_coupling")?.value || "",
      problem_etc: document.getElementById("sr_problem_etc")?.value || "",
      cause: document.getElementById("sr_cause")?.value || "",
      cause_ref_check: document.getElementById("sr_cause_ref_check")?.checked || false,
      cause_ref: document.getElementById("sr_cause_ref")?.value || "",
      repairing: document.getElementById("sr_repairing")?.value || "",
      repairing_ref_check: document.getElementById("sr_repairing_ref_check")?.checked || false,
      repairing_ref: document.getElementById("sr_repairing_ref")?.value || "",
      prevention_ticks: prevs,
      prevention_other: document.getElementById("sr_prevention_other")?.value || "",
      prev_ref_check: document.getElementById("sr_prev_ref_check")?.checked || false,
      prev_ref: document.getElementById("sr_prev_ref")?.value || "",
      test_result: testResEl ? testResEl.value : "",
      test_run_detail: document.getElementById("sr_test_run_detail")?.value || "",
      no_test_run_detail: document.getElementById("sr_no_test_run_detail")?.value || "",
      service_again_detail: document.getElementById("sr_service_again_detail")?.value || "",
      return_shop_detail: document.getElementById("sr_return_shop_detail")?.value || "",
      test_other_detail: document.getElementById("sr_test_other_detail")?.value || "",
      test_ref_check: document.getElementById("sr_test_ref_check")?.checked || false,
      test_ref: document.getElementById("sr_test_ref")?.value || "",
      sheet_model: sheetModel,
      sheet_serial: sheetSerial,
      sheet_code: sheetCode
    };

    if (sheetModel) activeInst.data.pump_model = sheetModel;

    if (sheetSerial) activeInst.data.serial_no = sheetSerial;

    if (sheetCode) activeInst.data.pump_code = sheetCode;

    if (sheetBrand) activeInst.data.pump_brand = sheetBrand;



} else if (activeInst.code === "PHOTO_REPORT") {
    const prevData = activeInst.data || {};
    const pageRecs = prevData.page_recommendations ? JSON.parse(JSON.stringify(prevData.page_recommendations)) : {};
    const photos = state.activePhotoReportPhotos || [];
    // Flush live DOM values of EVERY photo's Figure & Description so mobile edits are NEVER lost!
    photos.forEach(p => {
      if (!p || !p.id) return;
      const capEl = document.getElementById(`photo_caption_${p.id}`);
      if (capEl) p.caption = capEl.value;
      const figEl = document.getElementById(`photo_fig_${p.id}`);
      if (figEl) p.figure = figEl.value.trim();
    });
    const numPages = Math.max(1, Math.ceil(photos.length / 4));
    for (let p = 0; p < numPages; p++) {
      const el = document.getElementById(`photo_rec_page_${p}`);
      if (el) {
        pageRecs[String(p)] = el.value.trim();
      }
    }
    const legacyRec = document.getElementById("photo_recommended");
    const rec0 = pageRecs["0"] !== undefined ? pageRecs["0"] : (legacyRec ? legacyRec.value.trim() : (prevData.recommended || ""));
    pageRecs["0"] = rec0;
    activeInst.data = {
      customer: document.getElementById("photo_customer")?.value.trim() || "",
      plant: document.getElementById("photo_plant")?.value.trim() || "",
      job: document.getElementById("photo_job")?.value.trim() || "",
      date: document.getElementById("photo_date")?.value.trim() || "",
      date_dmy: document.getElementById("photo_date")?.value.trim() || "",
      pump_brand: document.getElementById("photo_pump")?.value.trim() || "",
      model: document.getElementById("photo_model")?.value.trim() || "",
      serial_no: document.getElementById("photo_serial")?.value.trim() || "",
      reported_by: document.getElementById("photo_reported_by")?.value.trim() || "",
      recommended: rec0,
      page_recommendations: pageRecs,
      photos: state.activePhotoReportPhotos ? JSON.parse(JSON.stringify(state.activePhotoReportPhotos)) : []
    };

    if (activeInst.data.pump_brand) activeInst.data.brand = activeInst.data.pump_brand;

    if (activeInst.data.model) activeInst.data.pump_model = activeInst.data.model;

  } else if (activeInst.code === "FM-EPS-45") {

    const ratings = {};

    let total = 0;

    ALL_SAT_ITEMS.forEach(it => {

      const checked = document.querySelector(`input[name="sat_${it.id}"]:checked`);

      const val = checked ? parseInt(checked.value, 10) : null;

      ratings[it.id] = val;

      if (val !== null) {
        ratings[it.id] = val;
        total += val;
      }

    });

    activeInst.data = {

      sat_customer: document.getElementById("sat_customer")?.value || "",

      sat_contact_person: document.getElementById("sat_contact_person")?.value || "",

      sat_contact_no: document.getElementById("sat_contact_no")?.value || "",

      sat_eval_date: document.getElementById("sat_eval_date")?.value || "",

      ratings: ratings,

      total_score: total,

      max_score: 56,

      suggestions: document.getElementById("sat_suggestions")?.value || ""

    };

  } else if (activeInst.code === "FM-EPS-33") {
    let recSig = activeInst.data?.del_receiver_sig || "";
    let recPts = activeInst.data?.del_receiver_points || null;
    if (state.delReceiverPad) {
      if (!state.delReceiverPad.isEmpty()) {
        try {
          recSig = state.delReceiverPad.toDataURL();
          recPts = state.delReceiverPad.toData();
        } catch (_) {}
      } else if (state._delReceiverCleared) {
        recSig = "";
        recPts = null;
      }
    }
    const delBrand = document.getElementById("del_pump_brand")?.value?.trim() || "";
    const delModel = document.getElementById("del_pump_model")?.value?.trim() || "";
    const delSerial = document.getElementById("del_serial_no")?.value?.trim() || "";
    activeInst.data = {
      del_request_no: document.getElementById("del_request_no")?.value?.trim() || "",
      del_customer: document.getElementById("del_customer")?.value?.trim() || "",
      del_date: document.getElementById("del_date")?.value || "",
      del_io_no: document.getElementById("del_io_no")?.value?.trim() || "",
      del_job_no: document.getElementById("del_job_no")?.value?.trim() || "",
      del_pump_brand: delBrand,
      pump_brand: delBrand,
      del_pump_model: delModel,
      pump_model: delModel,
      del_serial_no: delSerial,
      serial_no: delSerial,
      del_finish_date: document.getElementById("del_finish_date")?.value || "",
      del_receiver_sig: recSig,
      del_receiver_points: recPts,
      del_receiver_name: document.getElementById("del_receiver_name")?.value?.trim() || "",
      del_receiver_date: document.getElementById("del_receiver_date")?.value || "",
      del_sender_name: document.getElementById("del_sender_name")?.value?.trim() || "",
      del_sender_date: document.getElementById("del_sender_date")?.value || "",
      del_approver_name: document.getElementById("del_approver_name")?.value?.trim() || "",
      del_approver_date: document.getElementById("del_approver_date")?.value || "",
      del_remark: document.getElementById("del_remark")?.value || ""
    };
  }


  // Sync edited equipment fields back to the active Pump Set & its sibling forms
  syncEquipmentFromFormToPumpSet(activeInst);

  // Sync Incoming & Final technician/approver sign-offs bidirectionally between FM-EPS-25 and FM-EPS-31 in the same Pump Set
  syncSignoffsBetweenPartsAndInspection(activeInst, prevActiveData);

  // Debounced auto-sync to localStorage so UI clicks and tab switches remain instant (0ms)
  if (!skipAutoSchedule) {
    scheduleAutoSaveDraft();
  }
}



function loadInstanceDataIntoDom(inst) {

  if (!inst) return;

  if (inst.code === "FM-EPS-21") {
    const d = inst.data || {};
    const defaultCust = document.getElementById("sr_customer")?.value?.trim() || (state.currentTicket?.Customer || state.currentTicket?.["Organization Name"] || "").trim() || "-";
    const defaultPlant = document.getElementById("sr_plant")?.value?.trim() || (state.currentTicket?.Site || state.currentTicket?.["Address or Site"] || "").trim() || "-";
    const defaultContact = document.getElementById("sr_contact_person")?.value?.trim() || (state.currentTicket?.ContactPerson || state.currentTicket?.["Site Contact Person"] || "").trim() || "-";
    const defaultTel = document.getElementById("sr_contact_no")?.value?.trim() || (state.currentTicket?.ContactPhone || state.currentTicket?.["Site Contact Phone"] || "").trim() || "-";
    const defaultReq = state.currentTicket?.TicketNo || document.getElementById("sr_request_no")?.value || "";
    const defaultSales = state.currentTicket?.sales_person || resolveSalesPersonName(state.currentTicket?.AssignedTo || state.currentTicket?.["Assigned To"] || state.currentTicket?.Sales) || "";
    const defaultGroup = resolveSalesGroupName(state.currentTicket);
    const defaultIo = state.currentTicket?.SalesOrders || "";
    const prodBrands = (state.pumpSets || []).map(p => String(p?.pump_brand || "").trim()).filter(b => b && b !== "-" && b.toUpperCase() !== "OTHER");
    const uniqueBrands = Array.from(new Set(prodBrands));
    const defaultProd = uniqueBrands.join(" / ") || document.getElementById("sr_pump_brand")?.value || state.currentTicket?.Product || "";
    const todayIso = new Date().toISOString().split("T")[0];
    const defaultDate = (d.exp_date && d.exp_date !== "-") ? d.exp_date : todayIso;
    const defaultTech = document.getElementById("techSignerName")?.value || "";

    if (document.getElementById("exp_request_no")) document.getElementById("exp_request_no").value = d.exp_request_no !== undefined ? d.exp_request_no : defaultReq;
    if (document.getElementById("exp_date")) document.getElementById("exp_date").value = (d.exp_date && d.exp_date !== "-") ? d.exp_date : defaultDate;
    if (document.getElementById("exp_customer")) document.getElementById("exp_customer").value = d.exp_customer !== undefined ? d.exp_customer : defaultCust;
    if (document.getElementById("exp_sales")) document.getElementById("exp_sales").value = (d.exp_sales && d.exp_sales !== "-") ? d.exp_sales : defaultSales;
    if (document.getElementById("exp_group")) document.getElementById("exp_group").value = (d.exp_group && d.exp_group !== "-") ? d.exp_group : defaultGroup;
    if (document.getElementById("exp_product")) document.getElementById("exp_product").value = d.exp_product !== undefined ? d.exp_product : defaultProd;
    if (document.getElementById("exp_io")) document.getElementById("exp_io").value = d.exp_io !== undefined ? d.exp_io : defaultIo;
    if (document.getElementById("exp_place")) document.getElementById("exp_place").value = d.exp_place !== undefined ? d.exp_place : defaultPlant;
    if (document.getElementById("exp_contact")) document.getElementById("exp_contact").value = d.exp_contact !== undefined ? d.exp_contact : defaultContact;
    if (document.getElementById("exp_tel")) document.getElementById("exp_tel").value = d.exp_tel !== undefined ? d.exp_tel : defaultTel;

    // Jobs
    const jobKeys = ["exp_job_install", "exp_job_startup", "exp_job_repair", "exp_job_alignment", "exp_job_other1", "exp_job_other2", "exp_job_other3"];
    jobKeys.forEach(k => {
      const el = document.getElementById(k);
      if (el) el.checked = !!d[k];
    });
    ["exp_job_other1_text", "exp_job_other2_text", "exp_job_other3_text"].forEach(k => {
      const el = document.getElementById(k);
      if (el) el.value = d[k] || "";
    });

    // Costs
    const costPairs = [
      ["exp_cost_labor", "exp_amt_labor"],
      ["exp_cost_toll", "exp_amt_toll"],
      ["exp_cost_gas", "exp_amt_gas"],
      ["exp_cost_equip", "exp_amt_equip"],
      ["exp_cost_allowance", "exp_amt_allowance"],
      ["exp_cost_hotel", "exp_amt_hotel"],
      ["exp_cost_other", "exp_amt_other"]
    ];
    costPairs.forEach(([ck, ak]) => {
      const cel = document.getElementById(ck);
      const ael = document.getElementById(ak);
      if (ck === "exp_cost_labor") {
        if (cel) cel.checked = (d[ck] !== undefined) ? !!d[ck] : true;
        if (ael) ael.value = (d[ak] && d[ak] !== "-") ? d[ak] : "SD-EPS-01";
      } else {
        if (cel) cel.checked = !!d[ck];
        if (ael) ael.value = d[ak] || "";
      }
    });
    // Two-way sync distance on load
    const activeDist = d.exp_gas_distance || d.exp_distance || "";
    if (document.getElementById("exp_gas_distance")) document.getElementById("exp_gas_distance").value = activeDist;
    if (document.getElementById("exp_distance")) document.getElementById("exp_distance").value = activeDist;

    // Work summary
    const sumFields = [
      "exp_work_start", "exp_work_end", "exp_work_total",
      "exp_travel_to_start", "exp_travel_to_end", "exp_travel_to_total",
      "exp_travel_back_start", "exp_travel_back_end", "exp_travel_back_total",
      "exp_distance", "exp_crew_tech", "exp_crew_sr_tech", "exp_crew_eng"
    ];
    sumFields.forEach(k => {
      const el = document.getElementById(k);
      if (el) el.value = d[k] || "";
    });
    // Auto-calculate total hours if start & end are present but total is empty
    ["exp_work", "exp_travel_to", "exp_travel_back"].forEach(prefix => {
      const totEl = document.getElementById(`${prefix}_total`);
      if (totEl && (!totEl.value || totEl.value.trim() === "-")) {
        calcExpTimeRow(prefix);
      }
    });

    // Charge to
    [["exp_charge_sales", "exp_charge_sales_amt"], ["exp_charge_service", "exp_charge_service_amt"], ["exp_charge_company", "exp_charge_company_amt"]].forEach(([ck, ak]) => {
      const cel = document.getElementById(ck);
      const ael = document.getElementById(ak);
      if (cel) cel.checked = !!d[ck];
      if (ael) ael.value = d[ak] || "";
    });

    // Results
    ["exp_res_completed", "exp_res_in_progress", "exp_res_pending_approval", "exp_res_pending_parts", "exp_res_no_repair"].forEach(k => {
      const el = document.getElementById(k);
      if (el) el.checked = !!d[k];
    });

    // Fund from
    ["exp_fund_io_job", "exp_fund_io_orderer", "exp_fund_budget", "exp_fund_other"].forEach(k => {
      const el = document.getElementById(k);
      if (el) el.checked = !!d[k];
    });

    if (document.getElementById("exp_comments")) document.getElementById("exp_comments").value = d.exp_comments || "";

    // Signatures
    const expT = (d.exp_tech_name !== undefined && d.exp_tech_name !== "") ? d.exp_tech_name : defaultTech;
    const expSrTech = (d.exp_sr_tech_name && d.exp_sr_tech_name !== "-") ? d.exp_sr_tech_name : "รณพร";
    const expSales = (d.exp_sales_name && d.exp_sales_name !== "-") ? d.exp_sales_name : defaultSales;
    const expMgr = (d.exp_mgr_name && d.exp_mgr_name !== "-" && d.exp_mgr_name !== "ไพศาล") ? d.exp_mgr_name : "Paisan Sangawong";

    if (typeof syncTechField === "function") {
      syncTechField("exp_tech_name", expT);
      syncTechField("exp_sr_tech_name", expSrTech);
      syncTechField("exp_mgr_name", expMgr);
    } else {
      if (document.getElementById("exp_tech_name")) document.getElementById("exp_tech_name").value = expT;
      if (document.getElementById("exp_sr_tech_name")) document.getElementById("exp_sr_tech_name").value = expSrTech;
      if (document.getElementById("exp_mgr_name")) document.getElementById("exp_mgr_name").value = expMgr;
    }
    if (document.getElementById("exp_tech_date")) document.getElementById("exp_tech_date").value = (d.exp_tech_date && d.exp_tech_date !== "-") ? d.exp_tech_date : defaultDate;
    if (document.getElementById("exp_sr_tech_date")) document.getElementById("exp_sr_tech_date").value = (d.exp_sr_tech_date && d.exp_sr_tech_date !== "-") ? d.exp_sr_tech_date : defaultDate;
    if (document.getElementById("exp_sales_name")) document.getElementById("exp_sales_name").value = expSales;
    if (document.getElementById("exp_sales_date")) document.getElementById("exp_sales_date").value = (d.exp_sales_date && d.exp_sales_date !== "-") ? d.exp_sales_date : defaultDate;
    if (document.getElementById("exp_mgr_date")) document.getElementById("exp_mgr_date").value = (d.exp_mgr_date && d.exp_mgr_date !== "-") ? d.exp_mgr_date : defaultDate;
  } else 


  if (inst.code === "FM-EPS-31") {
    backfillEmptySignoffsFromSibling(inst, false);

    const sheetBrandInput = document.getElementById("insp_sheet_brand");

    const sheetModelInput = document.getElementById("insp_sheet_model");

    const sheetSerialInput = document.getElementById("insp_sheet_serial");

    const sheetCodeInput = document.getElementById("insp_sheet_code");

    const sheetDateInput = document.getElementById("insp_sheet_date");

    if (sheetBrandInput) sheetBrandInput.value = inst.data?.sheet_brand || inst.data?.pump_brand || inst.data?.brand || "";

    if (sheetModelInput) sheetModelInput.value = inst.data?.sheet_model || inst.data?.pump_model || "";

    if (sheetSerialInput) sheetSerialInput.value = inst.data?.sheet_serial || inst.data?.serial_no || "";

    if (sheetCodeInput) sheetCodeInput.value = inst.data?.sheet_code || inst.data?.pump_code || "";

    if (sheetDateInput) {
      const todayIso = new Date().toISOString().split("T")[0];
      const todayDmy = (typeof formatIsoToDmy === "function" ? formatIsoToDmy(todayIso) : "") || todayIso;
      sheetDateInput.value = inst.data?.insp_sheet_date || inst.data?.sheet_date || inst.data?.date || todayDmy;
    }



    const brandSelect = document.getElementById("inspBrandSelect");

    const brandCustomInput = document.getElementById("inspBrandCustomInput");

    if (inst.data && inst.data.brand_select) {

      if (brandSelect) brandSelect.value = inst.data.brand_select;

      if (brandCustomInput) brandCustomInput.value = inst.data.brand_custom || "";

      onBrandChange();

    } else if (inst.data && inst.data.brand) {

      const bUpper = inst.data.brand.toUpperCase();

      if (["VIKING", "GOULDS"].includes(bUpper)) {

        if (brandSelect) brandSelect.value = bUpper;

      } else {

        if (brandSelect) brandSelect.value = "OTHER";

        if (brandCustomInput) brandCustomInput.value = inst.data.brand;

      }

      onBrandChange();

    }



    if (inst.data && inst.data.currentInspRows && inst.data.currentInspRows.length > 0) {

      state.currentInspRows = inst.data.currentInspRows;

      state.currentInspModel = inst.data.currentInspModel || "";

      state.currentInspPIR = inst.data.currentInspPIR || "";

    } else if (inst.data && inst.data.measurements && inst.data.measurements.length > 0) {

      state.currentInspRows = inst.data.measurements.map(m => ({

        part: m.part_name,

        pos: m.position,

        std_in: m.std_in || "-",

        std_mm: m.std_mm || (m.std_min ? `${m.std_min} - ${m.std_max}` : "-"),

        cmp: m.cmp || "",

        val_mm: m.val_mm || (parseFloat(m.std_min) || null),

        val_in: m.val_in || null,

        remark: m.remark || ""

      }));

      state.currentInspModel = inst.data.model || "";

      state.currentInspPIR = inst.data.currentInspPIR || "";

    } else {

      state.currentInspRows = [];

      state.currentInspModel = "";

      state.currentInspPIR = "";

    }



    const modelInput = document.getElementById("inspModelInput");

    if (modelInput) modelInput.value = inst.data?.inspModelInput || state.currentInspModel || "";



    const lblModel = document.getElementById("lblActiveInspModel");

    const lblPIR = document.getElementById("lblActiveInspPIR");

    if (lblModel) lblModel.innerText = state.currentInspModel || "-";

    if (lblPIR) lblPIR.innerText = state.currentInspPIR || "-";



    renderInspectionTable();



    if (inst.data && inst.data.measurements) {

      inst.data.measurements.forEach((row, idx) => {

        const inA = document.getElementById(`insp_in_a_${idx}`);

        const inB = document.getElementById(`insp_in_b_${idx}`);

        const fiA = document.getElementById(`insp_fi_a_${idx}`);

        const fiB = document.getElementById(`insp_fi_b_${idx}`);

        const rem = document.getElementById(`insp_rem_${idx}`);

        if (inA) inA.value = (row.in_a !== undefined && row.in_a !== "") ? row.in_a : "-";

        if (inB) inB.value = (row.in_b !== undefined && row.in_b !== "") ? row.in_b : "-";

        if (fiA) fiA.value = (row.final_a !== undefined && row.final_a !== "") ? row.final_a : "-";

        if (fiB) fiB.value = (row.final_b !== undefined && row.final_b !== "") ? row.final_b : "-";

        if (rem) rem.value = row.remark || "";

        evaluateInspectionRow(idx);

      });

      const el = document.getElementById("insp_measuring_with");

      if (el) {

        let mw = inst.data?.measuring_with || "Vernier Caliper";

        if (mw.includes("Bore Gauge")) mw = "Vernier Caliper";

        el.value = mw;

      }

      if (typeof syncTechField === "function") {
        syncTechField("insp_tech_incoming", inst.data.tech_incoming_name || "");
        syncTechField("insp_tech_final", inst.data.tech_final_name || "");
        syncTechField("insp_approve_incoming", inst.data.approve_incoming_name || "");
        syncTechField("insp_approve_final", inst.data.approve_final_name || "");
      } else {
        const elIn = document.getElementById("insp_tech_incoming"); if (elIn) elIn.value = inst.data.tech_incoming_name || "";
        const elFi = document.getElementById("insp_tech_final"); if (elFi) elFi.value = inst.data.tech_final_name || "";
        const elApIn = document.getElementById("insp_approve_incoming"); if (elApIn) elApIn.value = inst.data.approve_incoming_name || "";
        const elApFi = document.getElementById("insp_approve_final"); if (elApFi) elApFi.value = inst.data.approve_final_name || "";
      }

      const defInspReq = state.currentTicket?.TicketNo || document.getElementById("sr_request_no")?.value || "";
      const todayInspIso = new Date().toISOString().split("T")[0];
      const inspInDate = inst.data.insp_incoming_date || todayInspIso;
      const inspFiDate = inst.data.insp_final_date || "";
      if (document.getElementById("insp_incoming_req_no")) document.getElementById("insp_incoming_req_no").value = inst.data.insp_incoming_req_no !== undefined ? inst.data.insp_incoming_req_no : defInspReq;
      if (document.getElementById("insp_final_req_no")) document.getElementById("insp_final_req_no").value = inst.data.insp_final_req_no || "";
      if (document.getElementById("insp_incoming_date")) document.getElementById("insp_incoming_date").value = inspInDate;
      if (document.getElementById("insp_final_date")) document.getElementById("insp_final_date").value = inspFiDate;
      if (document.getElementById("insp_approve_incoming_date")) document.getElementById("insp_approve_incoming_date").value = inst.data.insp_approve_incoming_date || inspInDate;
      if (document.getElementById("insp_approve_final_date")) document.getElementById("insp_approve_final_date").value = inst.data.insp_approve_final_date || inspFiDate;

    } else {
      const defInspReq = state.currentTicket?.TicketNo || document.getElementById("sr_request_no")?.value || "";
      const todayInspIso = new Date().toISOString().split("T")[0];
      const inspInDate = inst.data?.insp_incoming_date || todayInspIso;
      const inspFiDate = inst.data?.insp_final_date || "";
      if (typeof syncTechField === "function") {
        syncTechField("insp_tech_incoming", inst.data?.tech_incoming_name || "");
        syncTechField("insp_tech_final", inst.data?.tech_final_name || "");
        syncTechField("insp_approve_incoming", inst.data?.approve_incoming_name || "");
        syncTechField("insp_approve_final", inst.data?.approve_final_name || "");
      } else {
        const elIn = document.getElementById("insp_tech_incoming"); if (elIn) elIn.value = inst.data?.tech_incoming_name || "";
        const elFi = document.getElementById("insp_tech_final"); if (elFi) elFi.value = inst.data?.tech_final_name || "";
        const elApIn = document.getElementById("insp_approve_incoming"); if (elApIn) elApIn.value = inst.data?.approve_incoming_name || "";
        const elApFi = document.getElementById("insp_approve_final"); if (elApFi) elApFi.value = inst.data?.approve_final_name || "";
      }
      if (document.getElementById("insp_incoming_req_no")) document.getElementById("insp_incoming_req_no").value = inst.data?.insp_incoming_req_no || defInspReq;
      if (document.getElementById("insp_final_req_no")) document.getElementById("insp_final_req_no").value = inst.data?.insp_final_req_no || "";
      if (document.getElementById("insp_incoming_date")) document.getElementById("insp_incoming_date").value = inspInDate;
      if (document.getElementById("insp_final_date")) document.getElementById("insp_final_date").value = inspFiDate;
      if (document.getElementById("insp_approve_incoming_date")) document.getElementById("insp_approve_incoming_date").value = inst.data?.insp_approve_incoming_date || inspInDate;
      if (document.getElementById("insp_approve_final_date")) document.getElementById("insp_approve_final_date").value = inst.data?.insp_approve_final_date || inspFiDate;

      // Clean inputs for fresh instance - default to '-' as requested by technician

      const mwEl = document.getElementById("insp_measuring_with");

      if (mwEl) mwEl.value = "Vernier Caliper";

      if (sheetDateInput && !sheetDateInput.value) {

        sheetDateInput.value = formatIsoToDmy(document.getElementById("sr_date")?.value) || "";

      }

      const rows = (state.currentInspRows && state.currentInspRows.length > 0) ? state.currentInspRows : INSP_DEFAULT_ROWS;

      rows.forEach((_, idx) => {

        const inA = document.getElementById(`insp_in_a_${idx}`);

        const inB = document.getElementById(`insp_in_b_${idx}`);

        const fiA = document.getElementById(`insp_fi_a_${idx}`);

        const fiB = document.getElementById(`insp_fi_b_${idx}`);

        const rem = document.getElementById(`insp_rem_${idx}`);

        if (inA) inA.value = "-";

        if (inB) inB.value = "-";

        if (fiA) fiA.value = "-";

        if (fiB) fiB.value = "-";

        if (rem) rem.value = "";

        evaluateInspectionRow(idx);

      });

    }

  } else if (inst.code === "FM-EPS-25") {
    backfillEmptySignoffsFromSibling(inst, false);

    const sheetModelInput = document.getElementById("parts_sheet_model");

    const sheetSerialInput = document.getElementById("parts_sheet_serial");

    const sheetCodeInput = document.getElementById("parts_sheet_code");

    if (sheetModelInput) sheetModelInput.value = inst.data?.sheet_model || inst.data?.pump_model || "";

    if (sheetSerialInput) sheetSerialInput.value = inst.data?.sheet_serial || inst.data?.serial_no || "";

    if (sheetCodeInput) sheetCodeInput.value = inst.data?.sheet_code || inst.data?.pump_code || "";



    const jobInput = document.getElementById("parts_job_no");

    const ioInput = document.getElementById("parts_io_no");

    const custInput = document.getElementById("parts_customer");

    const plantInput = document.getElementById("parts_plant");

    const contactInput = document.getElementById("parts_contact_person");

    const telInput = document.getElementById("parts_contact_no");

    const dateInput = document.getElementById("parts_sheet_date");



    const ticketCust = state.currentTicket?.Customer || state.currentTicket?.["Organization Name"] || "";

    const ticketPlant = state.currentTicket?.Site || state.currentTicket?.["Address or Site"] || "";

    const ticketContact = state.currentTicket?.ContactPerson || state.currentTicket?.["Site Contact Person"] || "";

    const ticketTel = state.currentTicket?.ContactPhone || state.currentTicket?.["Site Contact Phone"] || "";



    const defaultCust = document.getElementById("sr_customer")?.value?.trim() || ticketCust.trim() || "-";

    const defaultPlant = document.getElementById("sr_plant")?.value?.trim() || ticketPlant.trim() || "-";

    const defaultContact = document.getElementById("sr_contact_person")?.value?.trim() || ticketContact.trim() || "-";

    const defaultTel = document.getElementById("sr_contact_no")?.value?.trim() || ticketTel.trim() || "-";



    const savedCust = inst.data?.parts_customer ?? inst.data?.customer;

    const savedPlant = inst.data?.parts_plant ?? inst.data?.plant;

    const savedContact = inst.data?.parts_contact_person ?? inst.data?.contact_person;

    const savedTel = inst.data?.parts_contact_no ?? inst.data?.contact_no;



    if (jobInput) jobInput.value = inst.data?.parts_job_no || inst.data?.job_no || "";

    if (ioInput) ioInput.value = inst.data?.parts_io_no || inst.data?.io_no || "";

    if (custInput) custInput.value = (savedCust !== undefined && savedCust !== "" ? savedCust : defaultCust);

    if (plantInput) plantInput.value = (savedPlant !== undefined && savedPlant !== "" ? savedPlant : defaultPlant);

    if (contactInput) contactInput.value = (savedContact !== undefined && savedContact !== "" ? savedContact : defaultContact);

    if (telInput) telInput.value = (savedTel !== undefined && savedTel !== "" ? savedTel : defaultTel);

    const todayIso = new Date().toISOString().split("T")[0];
    const defaultPartsDate = inst.data?.parts_sheet_date || inst.data?.sheet_date || inst.data?.date || todayIso;
    if (dateInput) dateInput.value = defaultPartsDate;



    const brandSelect = document.getElementById("partsBrandSelect");

    const customInput = document.getElementById("partsBrandCustomInput");

    const modelInput = document.getElementById("partsModelInput");



    if (inst.data && inst.data.parts_brand) {

      if (brandSelect) brandSelect.value = inst.data.parts_brand;

      if (customInput) customInput.value = inst.data.parts_brand_custom || "";

      if (modelInput) modelInput.value = inst.data.parts_model_input || inst.data.sheet_model || "";

      onPartsBrandChange();

    } else {

      if (brandSelect) brandSelect.value = "VIKING";

      if (modelInput && !modelInput.value && sheetModelInput && sheetModelInput.value) {

        modelInput.value = sheetModelInput.value;

      }

      onPartsBrandChange();

    }



    // Hydrate state.parts FIRST so getPumpSetPartsSummary() & renderBomPartsTable() always see the new active sheet's parts!
    if (inst.data && inst.data.parts) {
      state.parts = JSON.parse(JSON.stringify(inst.data.parts));
    } else if (!inst.data) {
      state.parts = [];
    }

    if (inst.data && inst.data.bom_catalog && inst.data.bom_catalog.length > 0) {

      state.bomPartsCatalog = inst.data.bom_catalog;

      state.currentBomModel = inst.data.current_bom_model || "";

      state.currentBomDiagram = inst.data.current_bom_diagram || "";

      const titleEl = document.getElementById("lblBomCatalogTitle");

      if (titleEl) titleEl.innerText = `${brandSelect?.value || 'VIKING'} ${state.currentBomModel}`;

      const countEl = document.getElementById("lblBomPartsCountBadge");

      if (countEl) countEl.innerText = `${state.bomPartsCatalog.length} รายการ`;

      const btnDiag = document.getElementById("btnToggleBomDiagram");

      if (btnDiag) {

        if (state.currentBomDiagram) btnDiag.classList.remove("hidden");

        else btnDiag.classList.add("hidden");

      }

      const bomSearchEl = document.getElementById("bomSearchInput");
      renderBomPartsTable(bomSearchEl ? bomSearchEl.value : "");

    } else {

      closeBomCatalogCard();

    }



    if (inst.data && inst.data.parts) {

      renderPartsTable();

      if (inst.data.sale_name) document.getElementById("parts_sale_name").value = inst.data.sale_name;

      if (inst.data.receiver_name) {
        if (typeof syncTechField === "function") syncTechField("parts_receiver_name", inst.data.receiver_name);
        else document.getElementById("parts_receiver_name").value = inst.data.receiver_name;
      }

      if (inst.data.receive_date) document.getElementById("parts_receive_date").value = inst.data.receive_date;

      if (inst.data.due_date) document.getElementById("parts_due_date").value = inst.data.due_date;

      if (inst.data.delivery_date) document.getElementById("parts_delivery_date").value = inst.data.delivery_date;

      if (inst.data.test_pump_note) document.getElementById("parts_test_pump_note").value = inst.data.test_pump_note;

      // FM-EPS-25 Rev.07 Incoming / Final reports & sign-offs
      const defReqNo = state.currentTicket?.TicketNo || document.getElementById("sr_request_no")?.value || "";
      if (document.getElementById("parts_incoming_report")) document.getElementById("parts_incoming_report").value = inst.data.parts_incoming_report || inst.data.test_pump_note || "";
      if (document.getElementById("parts_final_report")) document.getElementById("parts_final_report").value = inst.data.parts_final_report || "";
      if (document.getElementById("parts_incoming_req_no")) document.getElementById("parts_incoming_req_no").value = inst.data.parts_incoming_req_no !== undefined ? inst.data.parts_incoming_req_no : defReqNo;
      if (document.getElementById("parts_final_req_no")) document.getElementById("parts_final_req_no").value = inst.data.parts_final_req_no || "";
      if (typeof syncTechField === "function") {
        syncTechField("parts_incoming_tech", inst.data.parts_incoming_tech || inst.data.receiver_name || "");
        syncTechField("parts_final_tech", inst.data.parts_final_tech || "");
        syncTechField("parts_incoming_approve", inst.data.parts_incoming_approve || "");
        syncTechField("parts_final_approve", inst.data.parts_final_approve || "");
      }
      const partsInDate = inst.data.parts_incoming_date || inst.data.receive_date || todayIso;
      const partsFiDate = inst.data.parts_final_date || "";
      if (document.getElementById("parts_incoming_date")) document.getElementById("parts_incoming_date").value = partsInDate;
      if (document.getElementById("parts_incoming_approve_date")) document.getElementById("parts_incoming_approve_date").value = inst.data.parts_incoming_approve_date || partsInDate;
      if (document.getElementById("parts_final_date")) document.getElementById("parts_final_date").value = partsFiDate;
      if (document.getElementById("parts_final_approve_date")) document.getElementById("parts_final_approve_date").value = inst.data.parts_final_approve_date || partsFiDate;

      if (document.getElementById("toggleShowPrices") && inst.data.show_prices !== undefined) {

        document.getElementById("toggleShowPrices").checked = inst.data.show_prices;

      }

    } else {
      const defReqNo = state.currentTicket?.TicketNo || document.getElementById("sr_request_no")?.value || "";
      const partsInDate = inst.data?.parts_incoming_date || todayIso;
      const partsFiDate = inst.data?.parts_final_date || "";
      if (document.getElementById("parts_incoming_req_no")) document.getElementById("parts_incoming_req_no").value = inst.data?.parts_incoming_req_no || defReqNo;
      if (document.getElementById("parts_incoming_date")) document.getElementById("parts_incoming_date").value = partsInDate;
      if (document.getElementById("parts_incoming_approve_date")) document.getElementById("parts_incoming_approve_date").value = inst.data?.parts_incoming_approve_date || partsInDate;
      if (document.getElementById("parts_final_date")) document.getElementById("parts_final_date").value = partsFiDate;
      if (document.getElementById("parts_final_approve_date")) document.getElementById("parts_final_approve_date").value = inst.data?.parts_final_approve_date || partsFiDate;
      if (document.getElementById("parts_incoming_report")) document.getElementById("parts_incoming_report").value = inst.data?.parts_incoming_report || "";
      if (document.getElementById("parts_final_report")) document.getElementById("parts_final_report").value = inst.data?.parts_final_report || "";
      if (document.getElementById("parts_final_req_no")) document.getElementById("parts_final_req_no").value = inst.data?.parts_final_req_no || "";
      if (typeof syncTechField === "function") {
        syncTechField("parts_incoming_tech", inst.data?.parts_incoming_tech || "");
        syncTechField("parts_final_tech", inst.data?.parts_final_tech || "");
        syncTechField("parts_incoming_approve", inst.data?.parts_incoming_approve || "");
        syncTechField("parts_final_approve", inst.data?.parts_final_approve || "");
      }

      if (!inst.data) {

        state.parts = [];

        renderPartsTable();

      }

    }

  } else if (inst.code === "FM-EPS-22") {

    const sheetModelInput = document.getElementById("cr_sheet_model");

    const sheetSerialInput = document.getElementById("cr_sheet_serial");

    const sheetCodeInput = document.getElementById("cr_sheet_code");

    const sheetBrandInput = document.getElementById("cr_pump_brand");

    const motorBrandInput = document.getElementById("cr_motor_brand");

    const motorKwInput = document.getElementById("cr_motor_kw");

    const motorRpmInput = document.getElementById("cr_motor_rpm");

    const motorAmpInput = document.getElementById("cr_motor_max_amp");

    const gearBrandInput = document.getElementById("cr_gear_brand");

    const gearRatioInput = document.getElementById("cr_gear_ratio");

    const gearModelInput = document.getElementById("cr_gear_model");

    const gearSerialInput = document.getElementById("cr_gear_serial");

    const crDateInput = document.getElementById("cr_date");

    const crServDateInput = document.getElementById("cr_serviced_date");

    const crStartInput = document.getElementById("cr_time_start");

    const crFinishInput = document.getElementById("cr_time_finished");



    const todayIso = new Date().toISOString().split("T")[0];
    const defaultCrDate = (inst.data?.cr_date || inst.data?.date) ? (inst.data?.cr_date || inst.data?.date) : todayIso;
    const defaultCrServDate = (inst.data?.cr_serviced_date || inst.data?.serviced_date) ? (inst.data?.cr_serviced_date || inst.data?.serviced_date) : defaultCrDate;

    const defaultCrStart = document.getElementById("sr_time_start")?.value || "";

    const defaultCrFinish = document.getElementById("sr_time_finished")?.value || "";



    if (crDateInput) crDateInput.value = inst.data?.cr_date || inst.data?.date || defaultCrDate;

    if (crServDateInput) crServDateInput.value = inst.data?.cr_serviced_date || inst.data?.serviced_date || defaultCrServDate;

    if (crStartInput) crStartInput.value = inst.data?.cr_time_start || inst.data?.time_start || defaultCrStart;

    if (crFinishInput) crFinishInput.value = inst.data?.cr_time_finished || inst.data?.time_finished || defaultCrFinish;



    if (inst.data) {

      if (sheetBrandInput) sheetBrandInput.value = inst.data.pump_brand || "VIKING";

      if (sheetModelInput) sheetModelInput.value = inst.data.sheet_model || inst.data.pump_model || "";

      if (sheetSerialInput) sheetSerialInput.value = inst.data.sheet_serial || inst.data.serial_no || "";

      if (sheetCodeInput) sheetCodeInput.value = inst.data.sheet_code || inst.data.pump_code || "";

      if (motorBrandInput) motorBrandInput.value = inst.data.motor_brand || "";

      if (motorKwInput) motorKwInput.value = inst.data.motor_kw || "";

      if (motorRpmInput) motorRpmInput.value = inst.data.motor_rpm || "";

      if (motorAmpInput) motorAmpInput.value = inst.data.motor_max_amp || "";

      if (gearBrandInput) gearBrandInput.value = inst.data.gear_brand || "";

      if (gearRatioInput) gearRatioInput.value = inst.data.gear_ratio || "";

      if (gearModelInput) gearModelInput.value = inst.data.gear_model || "";

      if (gearSerialInput) gearSerialInput.value = inst.data.gear_serial || "";

      if (document.getElementById("cr_recommendation")) {
        document.getElementById("cr_recommendation").value = inst.data.recommendation || "";
      }

      // Service Subjects (FM-EPS-22 Rev.06)
      const crSubjs = Array.isArray(inst.data?.cr_subjects) ? inst.data.cr_subjects : [];
      document.querySelectorAll('input[name="cr_subject"]').forEach(cb => {
        cb.checked = crSubjs.includes(cb.value);
      });

      // Alignment
      const alData = inst.data?.alignment || state.loadedReportData?.alignment;
      if (alData) {
        if (document.getElementById("al_sv_gauge")) document.getElementById("al_sv_gauge").value = alData.sv_gauge || "";
        if (document.getElementById("al_note")) document.getElementById("al_note").value = alData.note || "";
        if (document.getElementById("al_c_dbse")) document.getElementById("al_c_dbse").value = alData.check_dbse || "";
        if (document.getElementById("al_r_dbse")) document.getElementById("al_r_dbse").value = alData.reset_dbse || "";
        ['0', '90', '180', '270'].forEach(deg => {
          if (alData.check_radial && document.getElementById(`al_c_r_${deg}`)) document.getElementById(`al_c_r_${deg}`).value = alData.check_radial[deg] || "";
          if (alData.check_x && document.getElementById(`al_c_x_${deg}`)) document.getElementById(`al_c_x_${deg}`).value = alData.check_x[deg] || "";
          if (alData.reset_radial && document.getElementById(`al_r_r_${deg}`)) document.getElementById(`al_r_r_${deg}`).value = alData.reset_radial[deg] || "";
          if (alData.reset_x && document.getElementById(`al_r_x_${deg}`)) document.getElementById(`al_r_x_${deg}`).value = alData.reset_x[deg] || "";
        });
      }

      // Vibration
      const vbData = inst.data?.vibration || state.loadedReportData?.vibration;
      if (vbData) {
        if (document.getElementById("vb_meter_sv")) document.getElementById("vb_meter_sv").value = vbData.meter_sv || "";
        if (document.getElementById("vb_thermometer_sv")) document.getElementById("vb_thermometer_sv").value = vbData.thermometer_sv || "";
        ['pump', 'motor', 'gear'].forEach(m => {
          const mData = vbData[m] || {};
          const pfx = m === 'pump' ? 'vb_p_' : (m === 'motor' ? 'vb_m_' : 'vb_g_');
          ['dh', 'dv', 'da', 'nh', 'nv', 'na', 't_de', 't_nde'].forEach(k => {
            const domId = pfx + (k === 't_de' ? 'tde' : (k === 't_nde' ? 'tnde' : k));
            const el = document.getElementById(domId);
            if (el && mData[k] !== undefined) el.value = mData[k];
          });
        });
      }

      // Operation
      const opData = inst.data?.operation || state.loadedReportData?.operation;
      if (opData) {
        if (document.getElementById("op_ins_u")) document.getElementById("op_ins_u").value = opData.ins_u || "";
        if (document.getElementById("op_ins_v")) document.getElementById("op_ins_v").value = opData.ins_v || "";
        if (document.getElementById("op_ins_w")) document.getElementById("op_ins_w").value = opData.ins_w || "";
        if (document.getElementById("op_cur_u")) document.getElementById("op_cur_u").value = opData.cur_u || "";
        if (document.getElementById("op_cur_v")) document.getElementById("op_cur_v").value = opData.cur_v || "";
        if (document.getElementById("op_cur_w")) document.getElementById("op_cur_w").value = opData.cur_w || "";
        if (document.getElementById("op_vol_uv")) document.getElementById("op_vol_uv").value = opData.vol_uv || "";
        if (document.getElementById("op_vol_uw")) document.getElementById("op_vol_uw").value = opData.vol_uw || "";
        if (document.getElementById("op_vol_vw")) document.getElementById("op_vol_vw").value = opData.vol_vw || "";
        if (document.getElementById("op_speed")) document.getElementById("op_speed").value = opData.speed || "";
      }

      if (inst.data.visual_checklist && Array.isArray(inst.data.visual_checklist)) {
        inst.data.visual_checklist.forEach((item, idx) => {
          const radios = document.querySelectorAll(`input[name="vis_check_${idx}"]`);
          radios.forEach(r => {
            if (item.status && r.value === item.status) {
              r.checked = true;
              r.dataset.wasChecked = "true";
            } else {
              r.checked = false;
              r.dataset.wasChecked = "false";
            }
          });
          const remEl = document.getElementById(`vis_rem_${idx}`);
          if (remEl) remEl.value = item.remark || "";
          const noteEl = document.getElementById(`vis_note_${idx}`);
          if (noteEl) noteEl.value = item.note || "";
        });
      } else {
        VISUAL_ITEMS.forEach((_, idx) => {
          const radios = document.querySelectorAll(`input[name="vis_check_${idx}"]`);
          radios.forEach(r => {
            r.checked = false;
            r.dataset.wasChecked = "false";
          });
          const remEl = document.getElementById(`vis_rem_${idx}`);
          if (remEl) remEl.value = "";
          const noteEl = document.getElementById(`vis_note_${idx}`);
          if (noteEl) noteEl.value = "";
        });
      }
    } else {
      VISUAL_ITEMS.forEach((_, idx) => {
        const radios = document.querySelectorAll(`input[name="vis_check_${idx}"]`);
        radios.forEach(r => {
          r.checked = false;
          r.dataset.wasChecked = "false";
        });
        const remEl = document.getElementById(`vis_rem_${idx}`);
        if (remEl) remEl.value = "";
        const noteEl = document.getElementById(`vis_note_${idx}`);
        if (noteEl) noteEl.value = "";
      });
      if (sheetBrandInput) sheetBrandInput.value = "VIKING";

      if (sheetModelInput) sheetModelInput.value = "";

      if (sheetSerialInput) sheetSerialInput.value = "";

      if (sheetCodeInput) sheetCodeInput.value = "";

      if (motorBrandInput) motorBrandInput.value = "";

      if (motorKwInput) motorKwInput.value = "";

      if (motorRpmInput) motorRpmInput.value = "";

      if (motorAmpInput) motorAmpInput.value = "";

      if (gearBrandInput) gearBrandInput.value = "";

      if (gearRatioInput) gearRatioInput.value = "";

      if (gearModelInput) gearModelInput.value = "";

      if (gearSerialInput) gearSerialInput.value = "";

      if (document.getElementById("cr_recommendation")) document.getElementById("cr_recommendation").value = "";

    }

  } else if (inst.code === "FM-EPS-23") {
    if (inst.data) {
      if (inst.data.serviced_date !== undefined && document.getElementById("sr_serviced_date")) document.getElementById("sr_serviced_date").value = inst.data.serviced_date;
      if (inst.data.time_start !== undefined && document.getElementById("sr_time_start")) document.getElementById("sr_time_start").value = inst.data.time_start;
      if (inst.data.time_finished !== undefined && document.getElementById("sr_time_finished")) document.getElementById("sr_time_finished").value = inst.data.time_finished;

      if (inst.data.pump_brand !== undefined && document.getElementById("sr_pump_brand")) document.getElementById("sr_pump_brand").value = inst.data.pump_brand;
      if (inst.data.pump_model !== undefined && document.getElementById("sr_pump_model")) document.getElementById("sr_pump_model").value = inst.data.pump_model;
      if (inst.data.serial_no !== undefined && document.getElementById("sr_serial_no")) document.getElementById("sr_serial_no").value = inst.data.serial_no;
      if (inst.data.pump_code !== undefined && document.getElementById("sr_pump_code")) document.getElementById("sr_pump_code").value = inst.data.pump_code;
      if (inst.data.motor_brand !== undefined && document.getElementById("sr_motor_brand")) document.getElementById("sr_motor_brand").value = inst.data.motor_brand;
      if (inst.data.motor_kw !== undefined && document.getElementById("sr_motor_kw")) document.getElementById("sr_motor_kw").value = inst.data.motor_kw;
      if (inst.data.motor_rpm !== undefined && document.getElementById("sr_motor_rpm")) document.getElementById("sr_motor_rpm").value = inst.data.motor_rpm;
      if (inst.data.motor_max_amp !== undefined && document.getElementById("sr_motor_max_amp")) document.getElementById("sr_motor_max_amp").value = inst.data.motor_max_amp;
      if (inst.data.gear_brand !== undefined && document.getElementById("sr_gear_brand")) document.getElementById("sr_gear_brand").value = inst.data.gear_brand;
      if (inst.data.gear_ratio !== undefined && document.getElementById("sr_gear_ratio")) document.getElementById("sr_gear_ratio").value = inst.data.gear_ratio;
      if (inst.data.gear_model !== undefined && document.getElementById("sr_gear_model")) document.getElementById("sr_gear_model").value = inst.data.gear_model;
      if (inst.data.gear_serial !== undefined && document.getElementById("sr_gear_serial")) document.getElementById("sr_gear_serial").value = inst.data.gear_serial;

      if (inst.data.service_subjects && Array.isArray(inst.data.service_subjects)) {
        document.querySelectorAll('input[name="sr_subject"]').forEach(el => {
          el.checked = inst.data.service_subjects.includes(el.value);
        });
      }
      if (inst.data.subject_other !== undefined && document.getElementById("sr_subject_other")) document.getElementById("sr_subject_other").value = inst.data.subject_other;

      if (inst.data.problem_ticks && Array.isArray(inst.data.problem_ticks)) {
        document.querySelectorAll('input[name="sr_problem"]').forEach(el => {
          el.checked = inst.data.problem_ticks.includes(el.value);
        });
      }
      if (inst.data.problem_pump !== undefined && document.getElementById("sr_problem_pump")) document.getElementById("sr_problem_pump").value = inst.data.problem_pump;
      if (inst.data.problem_motor !== undefined && document.getElementById("sr_problem_motor")) document.getElementById("sr_problem_motor").value = inst.data.problem_motor;
      if (inst.data.problem_coupling !== undefined && document.getElementById("sr_problem_coupling")) document.getElementById("sr_problem_coupling").value = inst.data.problem_coupling;
      if (inst.data.problem_etc !== undefined && document.getElementById("sr_problem_etc")) document.getElementById("sr_problem_etc").value = inst.data.problem_etc;

      if (inst.data.cause !== undefined && document.getElementById("sr_cause")) document.getElementById("sr_cause").value = inst.data.cause;
      if (inst.data.cause_ref_check !== undefined && document.getElementById("sr_cause_ref_check")) document.getElementById("sr_cause_ref_check").checked = !!inst.data.cause_ref_check;
      if (inst.data.cause_ref !== undefined && document.getElementById("sr_cause_ref")) document.getElementById("sr_cause_ref").value = inst.data.cause_ref;

      if (inst.data.repairing !== undefined && document.getElementById("sr_repairing")) document.getElementById("sr_repairing").value = inst.data.repairing;
      if (inst.data.repairing_ref_check !== undefined && document.getElementById("sr_repairing_ref_check")) document.getElementById("sr_repairing_ref_check").checked = !!inst.data.repairing_ref_check;
      if (inst.data.repairing_ref !== undefined && document.getElementById("sr_repairing_ref")) document.getElementById("sr_repairing_ref").value = inst.data.repairing_ref;

      if (inst.data.prevention_ticks && Array.isArray(inst.data.prevention_ticks)) {
        document.querySelectorAll('input[name="sr_prev"]').forEach(el => {
          el.checked = inst.data.prevention_ticks.includes(el.value);
        });
      }
      if (inst.data.prevention_other !== undefined && document.getElementById("sr_prevention_other")) document.getElementById("sr_prevention_other").value = inst.data.prevention_other;
      if (inst.data.prev_ref_check !== undefined && document.getElementById("sr_prev_ref_check")) document.getElementById("sr_prev_ref_check").checked = !!inst.data.prev_ref_check;
      if (inst.data.prev_ref !== undefined && document.getElementById("sr_prev_ref")) document.getElementById("sr_prev_ref").value = inst.data.prev_ref;

      if (inst.data.test_result) {
        const r = document.querySelector(`input[name="sr_test_result"][value="${inst.data.test_result}"]`);
        if (r) r.checked = true;
      }
      if (inst.data.test_run_detail !== undefined && document.getElementById("sr_test_run_detail")) document.getElementById("sr_test_run_detail").value = inst.data.test_run_detail;
      if (inst.data.no_test_run_detail !== undefined && document.getElementById("sr_no_test_run_detail")) document.getElementById("sr_no_test_run_detail").value = inst.data.no_test_run_detail;
      if (inst.data.service_again_detail !== undefined && document.getElementById("sr_service_again_detail")) document.getElementById("sr_service_again_detail").value = inst.data.service_again_detail;
      if (inst.data.return_shop_detail !== undefined && document.getElementById("sr_return_shop_detail")) document.getElementById("sr_return_shop_detail").value = inst.data.return_shop_detail;
      if (inst.data.test_other_detail !== undefined && document.getElementById("sr_test_other_detail")) document.getElementById("sr_test_other_detail").value = inst.data.test_other_detail;
      if (inst.data.test_ref_check !== undefined && document.getElementById("sr_test_ref_check")) document.getElementById("sr_test_ref_check").checked = !!inst.data.test_ref_check;
      if (inst.data.test_ref !== undefined && document.getElementById("sr_test_ref")) document.getElementById("sr_test_ref").value = inst.data.test_ref;

    } else {

      if (document.getElementById("sr_pump_model")) document.getElementById("sr_pump_model").value = "";

      if (document.getElementById("sr_serial_no")) document.getElementById("sr_serial_no").value = "";

      if (document.getElementById("sr_pump_code")) document.getElementById("sr_pump_code").value = "";

    }

  } else if (inst.code === "PHOTO_REPORT") {

    const d = inst.data || {};

    const defaultCust = document.getElementById("sr_customer")?.value?.trim() || (state.currentTicket?.Customer || "").trim() || "-";

    const defaultPlant = document.getElementById("sr_plant")?.value?.trim() || (state.currentTicket?.Site || "").trim() || "-";

    const nowD = new Date();

    const dd = String(nowD.getDate()).padStart(2, "0");

    const mm = String(nowD.getMonth() + 1).padStart(2, "0");

    const yyyy = nowD.getFullYear();

    const defaultDate = `${dd}/${mm}/${yyyy}`;



    if (document.getElementById("photo_customer")) {

      document.getElementById("photo_customer").value = d.customer !== undefined ? d.customer : defaultCust;

    }

    if (document.getElementById("photo_plant")) {

      document.getElementById("photo_plant").value = d.plant !== undefined ? d.plant : defaultPlant;

    }

    if (document.getElementById("photo_job")) {
      syncPhotoJobUiFromValue(d.job || "");
    }

    if (document.getElementById("photo_date")) {

      document.getElementById("photo_date").value = d.date || d.date_dmy || defaultDate;

    }

    if (document.getElementById("photo_pump")) {

      document.getElementById("photo_pump").value = d.pump_brand || "";

    }

    if (document.getElementById("photo_model")) {

      document.getElementById("photo_model").value = d.model || "";

    }

    if (document.getElementById("photo_serial")) {

      document.getElementById("photo_serial").value = d.serial_no || "";

    }

    if (document.getElementById("photo_reported_by")) {
      const defTech = document.getElementById("techSignerName")?.value?.trim() || "";
      const repVal = (d.reported_by && d.reported_by !== "-") ? d.reported_by : defTech;
      if (typeof syncTechField === "function") syncTechField("photo_reported_by", repVal);
      else document.getElementById("photo_reported_by").value = repVal;
    }

    if (document.getElementById("photo_recommended")) {

      if (d.page_recommendations) {
        if (!inst.data) inst.data = {};
        inst.data.page_recommendations = d.page_recommendations;
      } else if (d.recommended) {
        if (!inst.data) inst.data = {};
        inst.data.page_recommendations = { "0": d.recommended };
      }
      if (document.getElementById("photo_recommended")) {
        document.getElementById("photo_recommended").value = d.recommended || "";
      }

    }



    const titleDisp = document.getElementById("currentCoverTitleDisplay");

    const ps = state.pumpSets.find(p => p.id === inst.pumpSetId);
    const labelText = ps
      ? (ps.serial_no ? `${ps.label} (S/N: ${ps.serial_no})` : ps.label)
      : (inst.customLabel || (inst.num > 1 ? `ปั๊มตัวที่ ${inst.num}` : "ปั๊มตัวที่ 1"));

    if (titleDisp) titleDisp.innerText = labelText;

    const upDisp = document.getElementById("uploadCoverTargetDisplay");

    if (upDisp) upDisp.innerText = labelText;



    // Strictly isolate photos per Pump Set (never leak previous pump's photos)
    if (Array.isArray(d.photos)) {
      state.activePhotoReportPhotos = JSON.parse(JSON.stringify(d.photos));
    } else {
      state.activePhotoReportPhotos = [];
    }

    renderPhotoGallery();

  } else if (inst.code === "FM-EPS-45") {

    const d = inst.data || {};

    const defaultCust = document.getElementById("sr_customer")?.value?.trim() || (state.currentTicket?.Customer || "").trim() || "-";

    const defaultContact = document.getElementById("sr_contact_person")?.value?.trim() || (state.currentTicket?.ContactPerson || "").trim() || "-";

    const defaultTel = document.getElementById("sr_contact_no")?.value?.trim() || (state.currentTicket?.ContactPhone || "").trim() || "-";

    const todayIso = new Date().toISOString().split("T")[0];
    const defaultDate = (d.sat_eval_date || d.eval_date) ? (d.sat_eval_date || d.eval_date) : todayIso;



    if (document.getElementById("sat_customer")) {

      document.getElementById("sat_customer").value = d.sat_customer || d.customer || defaultCust;

    }

    if (document.getElementById("sat_contact_person")) {

      document.getElementById("sat_contact_person").value = d.sat_contact_person || d.contact_person || defaultContact;

    }

    if (document.getElementById("sat_contact_no")) {

      document.getElementById("sat_contact_no").value = d.sat_contact_no || d.contact_no || defaultTel;

    }

    if (document.getElementById("sat_eval_date")) {

      document.getElementById("sat_eval_date").value = d.sat_eval_date || d.eval_date || defaultDate;

    }

    if (document.getElementById("sat_suggestions")) {

      document.getElementById("sat_suggestions").value = d.suggestions !== undefined ? d.suggestions : "";

    }

    // Clear all radios first before applying saved ratings
    ALL_SAT_ITEMS.forEach(it => {
      const checkedRad = document.querySelector(`input[name="sat_${it.id}"]:checked`);
      if (checkedRad) checkedRad.checked = false;
    });

    // Check saved ratings from inst.data or fallback to root loadedReportData
    const effectiveRatings = (d.ratings && Object.keys(d.ratings).length > 0) ? d.ratings : (state.loadedReportData?.ratings || {});

    if (effectiveRatings && Object.keys(effectiveRatings).length > 0) {
      Object.keys(effectiveRatings).forEach(id => {
        const val = effectiveRatings[id];
        if (val !== null && val !== undefined) {
          const rad = document.querySelector(`input[name="sat_${id}"][value="${val}"]`);
          if (rad) rad.checked = true;
        }
      });
    }

    updateTotalSatScore();

  } else if (inst.code === "FM-EPS-33") {
    const d = inst.data || {};
    const todayIso = new Date().toISOString().split("T")[0];
    const reqDef = document.getElementById("sr_request_no")?.value?.trim() || state.currentTicket?.TicketNo || "";
    const custDef = document.getElementById("sr_customer")?.value?.trim() || (state.currentTicket?.Customer || state.currentTicket?.["Organization Name"] || "").trim() || "";
    const existingExpInst = state.packageInstances.find(i => i.code === "FM-EPS-21");
    const existingPartsInst = state.packageInstances.find(i => i.code === "FM-EPS-25" && i.pumpSetId === inst.pumpSetId);
    const ioDef = existingExpInst?.data?.exp_io || existingPartsInst?.data?.parts_io_no || state.currentTicket?.SalesOrders || state.currentTicket?.SalesOrder || "";
    const senderDateDef = d.del_sender_date || d.del_date || todayIso;

    const setEl = (id, v) => { const el = document.getElementById(id); if (el) el.value = v ?? ""; };
    setEl("del_request_no", d.del_request_no !== undefined ? d.del_request_no : reqDef);
    setEl("del_customer", d.del_customer !== undefined ? d.del_customer : custDef);
    setEl("del_date", d.del_date || senderDateDef);
    setEl("del_io_no", d.del_io_no !== undefined ? d.del_io_no : ioDef);
    setEl("del_job_no", d.del_job_no || "");
    setEl("del_pump_brand", d.del_pump_brand || d.pump_brand || "");
    setEl("del_pump_model", d.del_pump_model || d.pump_model || "");
    setEl("del_serial_no", d.del_serial_no || d.serial_no || "");
    setEl("del_finish_date", d.del_finish_date || senderDateDef);
    setEl("del_receiver_name", d.del_receiver_name || "");
    setEl("del_receiver_date", d.del_receiver_date || senderDateDef);
    setEl("del_sender_date", senderDateDef);
    setEl("del_approver_date", d.del_approver_date || senderDateDef);
    setEl("del_remark", d.del_remark || "");

    if (typeof syncTechField === "function") {
      syncTechField("del_sender_name", d.del_sender_name || "");
      syncTechField("del_approver_name", d.del_approver_name || "");
    } else {
      setEl("del_sender_name", d.del_sender_name || "");
      setEl("del_approver_name", d.del_approver_name || "");
    }

    state.savedDelReceiverSign = d.del_receiver_sig || "";
    state.savedDelReceiverPoints = d.del_receiver_points || null;
    state._delReceiverCleared = false;
    setTimeout(() => {
      if (state.delReceiverPad) {
        state.delReceiverPad.clear();
        restoreSignatureToPad("del_receiver");
      }
    }, 60);
  }

}

function syncDeliveryDatesFromSender(senderDateVal) {
  if (!senderDateVal) return;
  ["del_date", "del_finish_date", "del_receiver_date", "del_approver_date"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = senderDateVal;
  });
  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
}



function syncDateTimeFromServiceReport() {
  const srInst = state.packageInstances.find(i => i.code === "FM-EPS-23");
  const srData = srInst?.data || {};
  const srRawDate = document.getElementById("sr_date")?.value || "";
  const srDate = (typeof formatIsoToDmy === "function" ? formatIsoToDmy(srRawDate) : "") || srRawDate;
  const srServDate = document.getElementById("sr_serviced_date")?.value || srData.serviced_date || srDate;
  const srStart = document.getElementById("sr_time_start")?.value || srData.time_start || "";
  const srFinish = document.getElementById("sr_time_finished")?.value || srData.time_finished || "";
  const finalDate = srDate || srServDate;
  if (document.getElementById("cr_date")) document.getElementById("cr_date").value = finalDate;
  if (document.getElementById("cr_serviced_date")) document.getElementById("cr_serviced_date").value = finalDate;
  if (document.getElementById("cr_time_start")) document.getElementById("cr_time_start").value = srStart;
  if (document.getElementById("cr_time_finished")) document.getElementById("cr_time_finished").value = srFinish;
  saveCurrentActiveInstanceData();
  showToast("คัดลอกวันที่และเวลาจาก Service Report เรียบร้อย", "success");
}



function copyEquipmentFromServiceReport(targetFormCode) {

  const srInst = state.packageInstances.find(i => i.code === "FM-EPS-23");

  const srData = srInst?.data || {};



  const brand = srData.pump_brand || document.getElementById("sr_pump_brand")?.value || "VIKING";

  const model = srData.pump_model || document.getElementById("sr_pump_model")?.value || "";

  const serial = srData.serial_no || document.getElementById("sr_serial_no")?.value || "";

  const code = srData.pump_code || document.getElementById("sr_pump_code")?.value || "";

  const mBrand = srData.motor_brand || document.getElementById("sr_motor_brand")?.value || "";

  const mKw = srData.motor_kw || document.getElementById("sr_motor_kw")?.value || "";

  const mRpm = srData.motor_rpm || document.getElementById("sr_motor_rpm")?.value || "";

  const mAmp = srData.motor_max_amp || document.getElementById("sr_motor_max_amp")?.value || "";

  const gBrand = srData.gear_brand || document.getElementById("sr_gear_brand")?.value || "";

  const gRatio = srData.gear_ratio || document.getElementById("sr_gear_ratio")?.value || "";

  const gModel = srData.gear_model || document.getElementById("sr_gear_model")?.value || "";

  const gSerial = srData.gear_serial || document.getElementById("sr_gear_serial")?.value || "";



  if (targetFormCode === "FM-EPS-22") {

    if (document.getElementById("cr_pump_brand")) document.getElementById("cr_pump_brand").value = brand;

    if (document.getElementById("cr_sheet_model")) document.getElementById("cr_sheet_model").value = model;

    if (document.getElementById("cr_sheet_serial")) document.getElementById("cr_sheet_serial").value = serial;

    if (document.getElementById("cr_sheet_code")) document.getElementById("cr_sheet_code").value = code;

    if (document.getElementById("cr_motor_brand")) document.getElementById("cr_motor_brand").value = mBrand;

    if (document.getElementById("cr_motor_kw")) document.getElementById("cr_motor_kw").value = mKw;

    if (document.getElementById("cr_motor_rpm")) document.getElementById("cr_motor_rpm").value = mRpm;

    if (document.getElementById("cr_motor_max_amp")) document.getElementById("cr_motor_max_amp").value = mAmp;

    if (document.getElementById("cr_gear_brand")) document.getElementById("cr_gear_brand").value = gBrand;

    if (document.getElementById("cr_gear_ratio")) document.getElementById("cr_gear_ratio").value = gRatio;

    if (document.getElementById("cr_gear_model")) document.getElementById("cr_gear_model").value = gModel;

    if (document.getElementById("cr_gear_serial")) document.getElementById("cr_gear_serial").value = gSerial;



    showToast("คัดลอกข้อมูล ปั๊ม, มอเตอร์ และเกียร์ จาก Service Report เรียบร้อยแล้ว");

  }

}



function loadPackagePreset(presetName) {

  if (presetName === "all") {

    const allCodes = ["FM-EPS-23", "FM-EPS-22", "FM-EPS-25", "FM-EPS-31", "PHOTO_REPORT", "FM-EPS-45"];

    allCodes.forEach(c => {

      if (!state.packageInstances.some(i => i.code === c)) {

        addFormToPackage(c);

      }

    });

    showToast("เพิ่มฟอร์มมาตรฐานครบ 6 ใบงานเรียบร้อยแล้ว");

  } else if (presetName === "disassembly") {

    const disCodes = ["FM-EPS-21", "FM-EPS-25", "FM-EPS-31", "FM-EPS-45"];

    disCodes.forEach(c => {

      if (!state.packageInstances.some(i => i.code === c)) {

        addFormToPackage(c);

      }

    });

    showToast("สร้างชุดงานถอดตรวจเช็คครบชุดแล้ว (Expense + รายการเปลี่ยนชิ้นส่วน + Inspection + แบบประเมิน)");

  } else if (presetName === "standard") {

    state.packageInstances = [

      { id: "inst_1", code: "FM-EPS-23", title: "รายงานการบริการ", num: 1, customLabel: "", data: null },

      { id: "inst_2", code: "FM-EPS-22", title: "รายงานการตรวจสภาพเครื่องจักร", num: 1, customLabel: "", data: null },

      { id: "inst_3", code: "FM-EPS-31", title: "ตารางวัดขนาดสึกหรอชิ้นส่วน", num: 1, customLabel: "ชุดที่ 1", data: null }
      , { id: "inst_4", code: "FM-EPS-45", title: "แบบประเมินความพึงพอใจลูกค้า", num: 1, customLabel: "", data: null }

    ];

    state.activeInstanceId = "inst_1";

    renderPackageTabs();

    selectPackageInstance("inst_1");

    showToast("ตั้งค่าชุดใบงานมาตรฐาน (SR + Check + Insp) แล้ว");

  }

  closeAddFormModal();

}



function selectPackageFormByCode(code) {

  switchTab("tab-service-report");

  const found = state.packageInstances.find(i => i.code === code);

  if (found) {

    selectPackageInstance(found.id);

  } else {

    addFormToPackage(code);

  }

}



// =============================================================================

// SIGNATURE PADS

// =============================================================================

function initSignaturePads() {
  const techCanvas = document.getElementById("techSignPad");
  const custCanvas = document.getElementById("custSignPad");

  if (techCanvas && window.SignaturePad) {
    state.techPad = new SignaturePad(techCanvas, { backgroundColor: "rgb(255, 255, 255)", penColor: "rgb(0, 0, 140)" });
    state.techPad.addEventListener("endStroke", () => {
      try {
        state.savedTechSign = state.techPad.toDataURL();
        state.savedTechPoints = state.techPad.toData();
      } catch (_) {}
    });
  }
  if (custCanvas && window.SignaturePad) {
    state.custPad = new SignaturePad(custCanvas, { backgroundColor: "rgb(255, 255, 255)", penColor: "rgb(0, 0, 140)" });
    state.custPad.addEventListener("endStroke", () => {
      try {
        state.savedCustSign = state.custPad.toDataURL();
        state.savedCustPoints = state.custPad.toData();
      } catch (_) {}
    });
  }
  const delRecCanvas = document.getElementById("delReceiverSigCanvas");
  if (delRecCanvas && window.SignaturePad) {
    state.delReceiverPad = new SignaturePad(delRecCanvas, { backgroundColor: "rgba(255, 255, 255, 0)", penColor: "rgb(0, 0, 140)" });
    state.delReceiverPad.addEventListener("endStroke", () => {
      try {
        state._delReceiverCleared = false;
        state.savedDelReceiverSign = state.delReceiverPad.toDataURL();
        state.savedDelReceiverPoints = state.delReceiverPad.toData();
        if (typeof saveCurrentActiveInstanceData === "function") {
          saveCurrentActiveInstanceData();
        }
      } catch (_) {}
    });
  }
  window.addEventListener("resize", resizeSignPads);
  window.addEventListener("orientationchange", () => setTimeout(resizeSignPads, 250));
  setTimeout(resizeSignPads, 200);
}

function restoreSignatureToPad(type) {
  const pad = type === "tech" ? state.techPad : (type === "del_receiver" ? state.delReceiverPad : state.custPad);
  const b64 = type === "tech" ? state.savedTechSign : (type === "del_receiver" ? state.savedDelReceiverSign : state.savedCustSign);
  const pts = type === "tech" ? state.savedTechPoints : (type === "del_receiver" ? state.savedDelReceiverPoints : state.savedCustPoints);

  if (!pad) return;
  const canvas = pad.canvas;
  if (!canvas) return;

  const ratio = Math.max(window.devicePixelRatio || 1, 1);
  const w = canvas.offsetWidth || 400;
  const h = canvas.offsetHeight || 160;

  const targetWidth = Math.round(w * ratio);
  const targetHeight = Math.round(h * ratio);

  if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    ctx.scale(ratio, ratio);
  }

  if (Array.isArray(pts) && pts.length > 0) {
    pad.fromData(pts);
  } else if (b64 && typeof b64 === "string" && b64.startsWith("data:image/")) {
    const ctx = canvas.getContext("2d");
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      pad._isEmpty = false;
    };
    img.src = b64;
  }
}

function resizeSignPads() {
  [
    { pad: state.techPad, type: "tech" },
    { pad: state.custPad, type: "cust" },
    { pad: state.delReceiverPad, type: "del_receiver" }
  ].forEach(({ pad, type }) => {
    if (!pad) return;
    const canvas = pad.canvas;
    if (!canvas || canvas.offsetWidth === 0 || canvas.offsetHeight === 0) return;

    const pts = pad.toData();
    if (Array.isArray(pts) && pts.length > 0) {
      if (type === "tech") state.savedTechPoints = pts;
      else if (type === "del_receiver") state.savedDelReceiverPoints = pts;
      else state.savedCustPoints = pts;
    } else if (!pad.isEmpty()) {
      try {
        const b64 = pad.toDataURL();
        if (type === "tech") state.savedTechSign = b64;
        else if (type === "del_receiver") state.savedDelReceiverSign = b64;
        else state.savedCustSign = b64;
      } catch (_) {}
    }

    restoreSignatureToPad(type);
  });
}

function clearTechSignature() {
  if (state.techPad) state.techPad.clear();
  state.savedTechSign = "";
  state.savedTechPoints = null;
}

function clearCustSignature() {
  if (state.custPad) state.custPad.clear();
  state.savedCustSign = "";
  state.savedCustPoints = null;
}

function clearDelReceiverSignature() {
  if (state.delReceiverPad) state.delReceiverPad.clear();
  state.savedDelReceiverSign = "";
  state.savedDelReceiverPoints = null;
  state._delReceiverCleared = true;
  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
}



// =============================================================================

// RENDERERS (CHECKLISTS, TABLES)

// =============================================================================

function handleRadioClick(radio) {
  if (radio.dataset.wasChecked === "true") {
    radio.checked = false;
    radio.dataset.wasChecked = "false";
  } else {
    const row = radio.closest("tr") || document;
    const group = row.querySelectorAll(`input[name="${radio.name}"]`);
    group.forEach(r => r.dataset.wasChecked = "false");
    radio.dataset.wasChecked = "true";
  }
  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
}

function setAllVisualChecklist(status) {
  VISUAL_ITEMS.forEach((_, idx) => {
    const group = document.querySelectorAll(`input[name="vis_check_${idx}"]`);
    group.forEach(r => {
      if (r.value === status) {
        r.checked = true;
        r.dataset.wasChecked = "true";
      } else {
        r.checked = false;
        r.dataset.wasChecked = "false";
      }
    });
  });
  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
  showToast("ติ๊ก " + status + " ทั้งหมดเรียบร้อย", "success");
}

function clearAllVisualChecklist() {
  VISUAL_ITEMS.forEach((_, idx) => {
    const group = document.querySelectorAll(`input[name="vis_check_${idx}"]`);
    group.forEach(r => {
      r.checked = false;
      r.dataset.wasChecked = "false";
    });
  });
  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
  showToast("ล้างการติ๊กทั้งหมดเรียบร้อย", "info");
}

function renderVisualChecklist() {
  const tbody = document.getElementById("visualChecklistTbody");
  if (!tbody) return;

  tbody.innerHTML = VISUAL_ITEMS.map((item, idx) => `
    <tr class="hover:bg-slate-50 transition">
      <td class="p-2.5 font-medium text-slate-700">${item}</td>
      <td class="p-2.5 text-center">
        <input type="radio" name="vis_check_${idx}" value="normal"
          onpointerdown="this.dataset.wasChecked = this.checked ? 'true' : 'false'"
          onclick="handleRadioClick(this)"
          class="text-green-600 focus:ring-green-500 cursor-pointer w-4 h-4">
      </td>
      <td class="p-2.5 text-center">
        <input type="radio" name="vis_check_${idx}" value="adjusted"
          onpointerdown="this.dataset.wasChecked = this.checked ? 'true' : 'false'"
          onclick="handleRadioClick(this)"
          class="text-yellow-500 focus:ring-yellow-400 cursor-pointer w-4 h-4">
      </td>
      <td class="p-2.5 text-center">
        <input type="radio" name="vis_check_${idx}" value="service"
          onpointerdown="this.dataset.wasChecked = this.checked ? 'true' : 'false'"
          onclick="handleRadioClick(this)"
          class="text-red-600 focus:ring-red-500 cursor-pointer w-4 h-4">
      </td>
      <td class="p-2.5">
        <input type="text" id="vis_rem_${idx}" placeholder="Remark..." onchange="if(typeof saveCurrentActiveInstanceData==='function')saveCurrentActiveInstanceData()" class="w-full px-2 py-1 border rounded text-xs">
      </td>
      <td class="p-2.5">
        <input type="text" id="vis_note_${idx}" placeholder="Note..." onchange="if(typeof saveCurrentActiveInstanceData==='function')saveCurrentActiveInstanceData()" class="w-full px-2 py-1 border rounded text-xs">
      </td>
    </tr>
  `).join("");
}



function renderSatisfactionTable() {
  const tbody = document.getElementById("satTableTbody");
  const mobileContainer = document.getElementById("satMobileCards");

  let tableHtml = "";
  let mobileHtml = "";

  SATISFACTION_SECTIONS.forEach(sec => {
    // Desktop Category Header Row
    tableHtml += `
      <tr class="bg-slate-100/90 border-t border-b border-slate-300">
        <td colspan="6" class="p-2.5 font-bold text-slate-800 text-xs text-left tracking-wide">${sec.category}</td>
      </tr>
    `;

    // Mobile Category Header Badge
    mobileHtml += `
      <div class="bg-gradient-to-r from-slate-800 to-slate-900 text-white font-bold text-xs px-3.5 py-2 rounded-xl shadow-sm tracking-wide flex items-center space-x-1.5 mt-2">
        <i data-lucide="check-square" class="w-3.5 h-3.5 text-rose-400"></i>
        <span>${sec.category}</span>
      </div>
    `;

    sec.items.forEach(item => {
      // Desktop Table Row
      tableHtml += `
        <tr class="hover:bg-slate-50 transition border-b border-slate-100">
          <td class="p-2.5 text-left font-medium text-slate-700 text-xs">
            <span class="font-bold text-slate-900 mr-1.5">${item.no}</span>${item.text}
          </td>
          ${[4, 3, 2, 1, 0].map(score => `
            <td class="p-2 text-center cursor-pointer" onclick="selectSatScore('${item.id}', ${score})">
              <input type="radio" name="sat_${item.id}" value="${score}"
                onchange="updateTotalSatScore(); if(typeof saveCurrentActiveInstanceData==='function')saveCurrentActiveInstanceData();"
                class="w-4 h-4 text-emerald-600 focus:ring-emerald-500 cursor-pointer">
            </td>
          `).join("")}
        </tr>
      `;

      // Mobile Touch-Friendly Card
      mobileHtml += `
        <div class="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-sm space-y-2.5">
          <div class="flex items-start space-x-2">
            <span class="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 font-extrabold text-xs border border-rose-200 shrink-0">${item.no}</span>
            <p class="text-xs sm:text-sm font-semibold text-slate-800 leading-snug">${item.text}</p>
          </div>
          <div class="grid grid-cols-5 gap-1.5 pt-1">
            <button type="button" onclick="selectSatScore('${item.id}', 4)" id="btn_sat_${item.id}_4"
              class="sat-score-btn py-2 px-1 rounded-xl text-center border text-[11px] font-medium transition flex flex-col items-center justify-center bg-slate-50 border-slate-200 text-slate-600 hover:bg-emerald-50 hover:border-emerald-300 cursor-pointer">
              <span class="text-xs font-extrabold">4</span>
              <span class="text-[9px] mt-0.5 leading-tight">ดีมาก</span>
            </button>
            <button type="button" onclick="selectSatScore('${item.id}', 3)" id="btn_sat_${item.id}_3"
              class="sat-score-btn py-2 px-1 rounded-xl text-center border text-[11px] font-medium transition flex flex-col items-center justify-center bg-slate-50 border-slate-200 text-slate-600 hover:bg-blue-50 hover:border-blue-300 cursor-pointer">
              <span class="text-xs font-extrabold">3</span>
              <span class="text-[9px] mt-0.5 leading-tight">ดี</span>
            </button>
            <button type="button" onclick="selectSatScore('${item.id}', 2)" id="btn_sat_${item.id}_2"
              class="sat-score-btn py-2 px-1 rounded-xl text-center border text-[11px] font-medium transition flex flex-col items-center justify-center bg-slate-50 border-slate-200 text-slate-600 hover:bg-amber-50 hover:border-amber-300 cursor-pointer">
              <span class="text-xs font-extrabold">2</span>
              <span class="text-[9px] mt-0.5 leading-tight">ปานกลาง</span>
            </button>
            <button type="button" onclick="selectSatScore('${item.id}', 1)" id="btn_sat_${item.id}_1"
              class="sat-score-btn py-2 px-1 rounded-xl text-center border text-[11px] font-medium transition flex flex-col items-center justify-center bg-slate-50 border-slate-200 text-slate-600 hover:bg-orange-50 hover:border-orange-300 cursor-pointer">
              <span class="text-xs font-extrabold">1</span>
              <span class="text-[9px] mt-0.5 leading-tight">พอใช้</span>
            </button>
            <button type="button" onclick="selectSatScore('${item.id}', 0)" id="btn_sat_${item.id}_0"
              class="sat-score-btn py-2 px-1 rounded-xl text-center border text-[11px] font-medium transition flex flex-col items-center justify-center bg-slate-50 border-slate-200 text-slate-600 hover:bg-rose-50 hover:border-rose-300 cursor-pointer">
              <span class="text-xs font-extrabold">0</span>
              <span class="text-[9px] mt-0.5 leading-tight">ปรับปรุง</span>
            </button>
          </div>
        </div>
      `;
    });
  });

  if (tbody) tbody.innerHTML = tableHtml;
  if (mobileContainer) mobileContainer.innerHTML = mobileHtml;
  updateTotalSatScore();
  initIcons();
}

function selectSatScore(itemId, score) {
  const rad = document.querySelector(`input[name="sat_${itemId}"][value="${score}"]`);
  if (rad) {
    rad.checked = true;
  }
  updateTotalSatScore();
  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
}

function setAllSatScores(score = 4) {
  ALL_SAT_ITEMS.forEach(it => {
    const rad = document.querySelector(`input[name="sat_${it.id}"][value="${score}"]`);
    if (rad) rad.checked = true;
  });
  updateTotalSatScore();
  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
  showToast(`ตั้งค่าระดับคะแนนทุกข้อเป็น ${score} คะแนนเรียบร้อย`);
}

function clearAllSatScores() {
  ALL_SAT_ITEMS.forEach(it => {
    const checked = document.querySelector(`input[name="sat_${it.id}"]:checked`);
    if (checked) checked.checked = false;
  });
  updateTotalSatScore();
  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
  showToast("ล้างคะแนนประเมินเรียบร้อย ให้ลูกค้าเป็นผู้ประเมิน", "info");
}

function updateTotalSatScore() {
  let total = 0;
  let hasChecked = false;
  ALL_SAT_ITEMS.forEach(it => {
    const checked = document.querySelector(`input[name="sat_${it.id}"]:checked`);
    const val = checked ? parseInt(checked.value, 10) : null;
    if (val !== null) {
      total += val;
      hasChecked = true;
    }

    // Sync active styling on mobile rating buttons
    [4, 3, 2, 1, 0].forEach(score => {
      const btn = document.getElementById(`btn_sat_${it.id}_${score}`);
      if (!btn) return;
      if (val === score) {
        let activeClass = "bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-400";
        if (score === 3) activeClass = "bg-blue-600 text-white border-blue-600 shadow-sm ring-2 ring-blue-400";
        if (score === 2) activeClass = "bg-amber-500 text-white border-amber-500 shadow-sm ring-2 ring-amber-300";
        if (score === 1) activeClass = "bg-orange-500 text-white border-orange-500 shadow-sm ring-2 ring-orange-300";
        if (score === 0) activeClass = "bg-rose-600 text-white border-rose-600 shadow-sm ring-2 ring-rose-400";
        btn.className = `sat-score-btn py-2 px-1 rounded-xl text-center border text-[11px] font-bold transition flex flex-col items-center justify-center cursor-pointer ${activeClass}`;
      } else {
        btn.className = "sat-score-btn py-2 px-1 rounded-xl text-center border text-[11px] font-medium transition flex flex-col items-center justify-center bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer";
      }
    });
  });

  const max = 56;
  const pct = hasChecked ? Math.round((total / max) * 100) : 0;

  const lblTotal = document.getElementById("lblTotalSatScore");
  const lblPct = document.getElementById("lblPercentSatScore");
  const lblTableTotal = document.getElementById("lblTableTotalSatScore");
  const lblMobileTotal = document.getElementById("lblMobileTotalSatScore");

  if (lblTotal) lblTotal.innerText = hasChecked ? total : "-";
  if (lblPct) {
    lblPct.innerText = hasChecked ? `${pct}%` : "รอประเมิน";
    lblPct.className = hasChecked 
      ? "bg-emerald-100 text-emerald-800 text-[11px] font-bold px-2 py-0.5 rounded-full border border-emerald-200"
      : "bg-slate-100 text-slate-600 text-[11px] font-bold px-2 py-0.5 rounded-full border border-slate-200";
  }
  if (lblTableTotal) {
    lblTableTotal.innerText = hasChecked 
      ? `${total} / ${max} คะแนน (${pct}%)`
      : `ยังไม่มีการประเมิน (0 / ${max} คะแนน)`;
  }
  if (lblMobileTotal) {
    lblMobileTotal.innerText = hasChecked 
      ? `${total} / ${max} คะแนน (${pct}%)`
      : `ยังไม่มีการประเมิน (0 / ${max})`;
  }
}



function renderInspectionTable() {

  const tbody = document.getElementById("inspMeasurementsTbody");

  if (!tbody) return;



  const rows = (state.currentInspRows && state.currentInspRows.length > 0)

    ? state.currentInspRows

    : INSP_DEFAULT_ROWS.map(r => ({

        part: r.part,

        pos: r.pos,

        std_in: "-",

        std_mm: "-",

        cmp: "",

        val_min: null,

        val_max: null

      }));



  tbody.innerHTML = rows.map((row, idx) => {

    const stdInText = row.std_in || "-";

    const stdMmText = row.std_mm || "-";

    

    // Existing values in DOM if already rendered

    const existingInA = document.getElementById(`insp_in_a_${idx}`)?.value;

    const existingInB = document.getElementById(`insp_in_b_${idx}`)?.value;

    const existingFiA = document.getElementById(`insp_fi_a_${idx}`)?.value;

    const existingFiB = document.getElementById(`insp_fi_b_${idx}`)?.value;

    const existingRem = document.getElementById(`insp_rem_${idx}`)?.value;



    let defPlaceholder = "";

    if (row.val_mm && !isNaN(row.val_mm)) {

      defPlaceholder = row.val_mm.toFixed(2);

    } else if (row.min) {

      defPlaceholder = row.min;

    }



    const inA = (existingInA !== undefined && existingInA !== "") ? existingInA : (row.in_a || "-");

    const inB = (existingInB !== undefined && existingInB !== "") ? existingInB : (row.in_b || "-");

    const fiA = (existingFiA !== undefined && existingFiA !== "") ? existingFiA : (row.final_a || "-");

    const fiB = (existingFiB !== undefined && existingFiB !== "") ? existingFiB : (row.final_b || "-");

    const rem = (existingRem !== undefined && existingRem !== "") ? existingRem : (row.remark || "");

    const prevRow = idx > 0 ? rows[idx - 1] : null;
    const nextRow = idx < rows.length - 1 ? rows[idx + 1] : null;
    const posUp = String(row.pos || "").trim().toUpperCase();
    const isPairTop = !!(nextRow && nextRow.part === row.part && posUp === "UPPER" && String(nextRow.pos || "").trim().toUpperCase() === "LOWER");
    const isPairBottom = !!(prevRow && prevRow.part === row.part && posUp === "LOWER" && String(prevRow.pos || "").trim().toUpperCase() === "UPPER");
    const pairCls = isPairTop ? " insp-pair-top" : (isPairBottom ? " insp-pair-bottom" : " insp-single-row");
    const remEmptyCls = (!rem || rem === "-") ? " insp-rem-empty" : "";

    return `

      <tr class="hover:bg-slate-50 text-center transition${pairCls}" id="insp_row_${idx}">

        <td class="p-2.5 text-left font-semibold text-slate-800 in-part">${row.part}</td>

        <td class="p-2 text-slate-600 font-medium in-pos">${row.pos}</td>

        <td class="p-2 text-amber-900 font-mono font-bold bg-amber-50/70 border-x text-xs whitespace-nowrap in-std-in" data-label="เกณฑ์ (in)">${stdInText}</td>

        <td class="p-2 text-emerald-900 font-mono font-bold bg-emerald-50/70 border-x text-xs whitespace-nowrap in-std-mm" data-label="ISO (mm)">${stdMmText}</td>

        <td class="p-1 bg-blue-50/30 in-in-a" data-label="In A">

          <input type="text" id="insp_in_a_${idx}" value="${inA}" placeholder="-" 

                 onfocus="if(this.value==='-')this.value=''" onblur="if(!this.value.trim()){this.value='-';}else{propagateInspIncoming(${idx}, 'a');}"

                 onchange="propagateInspIncoming(${idx}, 'a')"

                 oninput="evaluateInspectionRow(${idx})" class="w-16 p-1 text-center border rounded font-mono text-xs focus:ring-2 focus:ring-red-500 bg-white shadow-sm">

        </td>

        <td class="p-1 bg-blue-50/30 in-in-b" data-label="In B">

          <input type="text" id="insp_in_b_${idx}" value="${inB}" placeholder="-" 

                 onfocus="if(this.value==='-')this.value=''" onblur="if(!this.value.trim()){this.value='-';}else{propagateInspIncoming(${idx}, 'b');}"

                 onchange="propagateInspIncoming(${idx}, 'b')"

                 oninput="evaluateInspectionRow(${idx})" class="w-16 p-1 text-center border rounded font-mono text-xs focus:ring-2 focus:ring-red-500 bg-white shadow-sm">

        </td>

        <td class="p-1 bg-green-50/30 in-fi-a" data-label="Fin A">

          <input type="text" id="insp_fi_a_${idx}" value="${fiA}" placeholder="-" 

                 onfocus="if(this.value==='-')this.value=''" onblur="if(!this.value.trim())this.value='-'"

                 oninput="evaluateInspectionRow(${idx})" class="w-16 p-1 text-center border rounded font-mono text-xs focus:ring-2 focus:ring-red-500 bg-white shadow-sm">

        </td>

        <td class="p-1 bg-green-50/30 in-fi-b" data-label="Fin B">

          <input type="text" id="insp_fi_b_${idx}" value="${fiB}" placeholder="-" 

                 onfocus="if(this.value==='-')this.value=''" onblur="if(!this.value.trim())this.value='-'"

                 oninput="evaluateInspectionRow(${idx})" class="w-16 p-1 text-center border rounded font-mono text-xs focus:ring-2 focus:ring-red-500 bg-white shadow-sm">

        </td>

        <td class="p-1 in-rem${remEmptyCls}" data-label="หมายเหตุ (Remark)">

          <input type="text" id="insp_rem_${idx}" value="${rem}" placeholder="-" class="w-40 p-1 text-center border rounded text-xs focus:ring-2 focus:ring-red-500 bg-white shadow-sm">

        </td>

      </tr>

    `;

  }).join("");



  rows.forEach((_, idx) => evaluateInspectionRow(idx));

}



function propagateInspIncoming(srcIdx, srcCol) {
  const srcEl = document.getElementById(`insp_in_${srcCol}_${srcIdx}`);
  if (!srcEl) return;

  const raw = srcEl.value.trim();
  if (!raw || raw === "-") {
    evaluateInspectionRow(srcIdx);
    return;
  }
  const val = typeof normalizeLeadingDecimalString === "function" ? normalizeLeadingDecimalString(raw) : raw;
  if (srcEl.value !== val) srcEl.value = val;

  const rows = (state.currentInspRows && state.currentInspRows.length > 0)
    ? state.currentInspRows
    : INSP_DEFAULT_ROWS;
  const targetPart = rows[srcIdx]?.part;
  if (!targetPart) {
    evaluateInspectionRow(srcIdx);
    return;
  }

  // Copy value to the other empty / "-" Incoming cells (A & B) of the same part (UPPER & LOWER)
  rows.forEach((r, rIdx) => {
    if (r.part !== targetPart) return;
    ["a", "b"].forEach(col => {
      if (rIdx === srcIdx && col === srcCol) return;
      const el = document.getElementById(`insp_in_${col}_${rIdx}`);
      if (el) {
        const cur = el.value.trim();
        if (!cur || cur === "-") {
          el.value = val;
        }
      }
    });
    evaluateInspectionRow(rIdx);
  });
}

function evaluateInspectionRow(idx) {

  const rows = (state.currentInspRows && state.currentInspRows.length > 0)

    ? state.currentInspRows

    : INSP_DEFAULT_ROWS;

  const row = rows[idx];

  if (!row) return;



  const badge = document.getElementById(`insp_badge_${idx}`);

  if (!badge) return;



  const fiA = parseFloat(document.getElementById(`insp_fi_a_${idx}`)?.value || "NaN");

  const fiB = parseFloat(document.getElementById(`insp_fi_b_${idx}`)?.value || "NaN");

  const inA = parseFloat(document.getElementById(`insp_in_a_${idx}`)?.value || "NaN");

  const inB = parseFloat(document.getElementById(`insp_in_b_${idx}`)?.value || "NaN");



  // Determine which measurements to evaluate: prefer Final measurements if available, else Incoming

  let testVals = [fiA, fiB].filter(v => !isNaN(v));

  if (testVals.length === 0) {

    testVals = [inA, inB].filter(v => !isNaN(v));

  }



  if (testVals.length === 0 || row.std_mm === "-" || (!row.val_mm && !row.min)) {

    badge.className = "px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500";

    badge.innerText = "-";

    return;

  }



  let pass = true;

  if (row.cmp === "≥" || row.cmp === ">=") {

    pass = testVals.every(v => v >= (row.val_mm - 0.05));

  } else if (row.cmp === "≤" || row.cmp === "<=") {

    pass = testVals.every(v => v <= (row.val_mm + 0.05));

  } else if (row.min !== undefined && row.max !== undefined) {

    const min = parseFloat(row.min);

    const max = parseFloat(row.max);

    pass = testVals.every(v => v >= min && v <= max);

  }



  if (pass) {

    badge.className = "px-2 py-0.5 rounded text-[10px] font-bold bg-green-100 text-green-700";

    badge.innerText = "PASS";

  } else {

    badge.className = "px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700";

    badge.innerText = "FAIL";

  }

}








const MAX_PARTS_PER_SHEET = 16;

function renderPartsTable() {

  const tbody = document.getElementById("partsTableTbody");

  const showPrices = document.getElementById("toggleShowPrices")?.checked;

  const thPrice = document.getElementById("thPrice");

  const thTotal = document.getElementById("thTotal");



  if (thPrice) thPrice.classList.toggle("hidden", !showPrices);

  if (thTotal) thTotal.classList.toggle("hidden", !showPrices);



  const count = state.parts ? state.parts.length : 0;

  const pageBadge = document.getElementById("lblPartsTotalPagesBadge");

  if (pageBadge) {

    if (count > MAX_PARTS_PER_SHEET) {

      pageBadge.innerHTML = `
        <span class="inline-flex flex-wrap items-center gap-1.5">
          <span class="text-amber-800 font-bold bg-amber-100 border border-amber-300 px-2 py-0.5 rounded text-[11px]">เกิน ${MAX_PARTS_PER_SHEET} ช่อง (${count} รายการ)</span>
          <button type="button" onclick="splitOverflowPartsIntoNextSheet()" class="px-2.5 py-0.5 rounded bg-red-600 hover:bg-red-700 text-white font-bold text-[11px] shadow-xs cursor-pointer transition">✂️ แยกเกิน 16 รายการเป็นใบใหม่</button>
        </span>`;

    } else if (count === MAX_PARTS_PER_SHEET) {

      pageBadge.innerHTML = `<span class="text-emerald-800 font-bold bg-emerald-100 border border-emerald-300 px-2 py-0.5 rounded text-[11px]">ครบ ${count} / ${MAX_PARTS_PER_SHEET} ช่อง (เพิ่มแถวถัดไปจะขึ้นใบใหม่)</span>`;

    } else {

      pageBadge.innerHTML = `<span class="text-slate-600 font-medium bg-slate-100 px-2 py-0.5 rounded text-[11px]">รวม ${count} / ${MAX_PARTS_PER_SHEET} รายการ</span>`;

    }

  }

  const addLbl = document.getElementById("lblAddPartRowBottom");
  if (addLbl) {
    addLbl.innerText = count >= MAX_PARTS_PER_SHEET
      ? "+ เพิ่มรายการที่ 17 (ตัดขึ้นใบรายการเปลี่ยนชิ้นส่วนใบใหม่อัตโนมัติ)"
      : "+ เพิ่มแถวอะไหล่ (ต่อแถวถัดไป)";
  }



  if (!tbody) return;

  tbody.innerHTML = state.parts.map((p, idx) => `

    <tr class="hover:bg-slate-50">

      <td class="p-1.5 text-center text-slate-500 font-mono text-xs pt-idx">${idx + 1}</td>

      <td class="p-1 pt-desc" data-label="รายการที่เปลี่ยน/ซ่อม"><input type="text" value="${p.description || ''}" placeholder="รายการที่เปลี่ยน/ซ่อม" onchange="updatePart(${idx}, 'description', this.value)" class="w-full p-1 border rounded text-xs"></td>

      <td class="p-1 pt-size" data-label="ขนาดรุ่น"><input type="text" value="${p.size_model || ''}" placeholder="เช่น ขนาดเพลา / เบอร์ Bearing" onchange="updatePart(${idx}, 'size_model', this.value)" class="w-full p-1 border rounded text-xs font-mono"></td>

      <td class="p-1 text-center pt-qty" data-label="จำนวน"><input type="number" value="${p.qty || 1}" min="1" onchange="updatePart(${idx}, 'qty', this.value)" class="w-12 p-1 text-center border rounded text-xs font-mono"></td>

      ${showPrices ? `

        <td class="p-1 text-right pt-price" data-label="ราคา/ชิ้น"><input type="text" value="${(p.price !== undefined && p.price !== null && p.price !== 0 && p.price !== '0') ? p.price : ''}" placeholder="ระบุราคา" onchange="updatePart(${idx}, 'price', this.value)" class="w-20 p-1 text-right border rounded text-xs font-mono"></td>

        <td class="p-1 text-right font-mono font-semibold text-slate-800 text-xs pt-total" data-label="รวม (บาท)">${(p.price && Number(p.price) > 0) ? (Number(p.price) * Number(p.qty || 1)).toLocaleString() + ' ฿' : '-'}</td>

      ` : ""}

      <td class="p-1 pt-cause" data-label="สาเหตุ/อาการ"><input type="text" value="${p.cause || p.symptom || ''}" placeholder="สาเหตุ/อาการ เช่น สึกหรอ, รั่วซึม..." onchange="updatePart(${idx}, 'cause', this.value)" class="w-full p-1 border rounded text-xs"></td>

      <td class="p-1 text-center pt-nr" data-label="N / R">
        <select onchange="updatePart(${idx}, 'nr_status', this.value)" class="w-full p-1 border rounded text-xs font-bold text-center bg-white">
          <option value="" ${!p.nr_status ? 'selected' : ''}>-</option>
          <option value="N" ${p.nr_status === 'N' ? 'selected' : ''}>N</option>
          <option value="R" ${p.nr_status === 'R' ? 'selected' : ''}>R</option>
        </select>
      </td>

      <td class="p-1 text-center pt-del">

        <button onclick="removePartRow(${idx})" class="text-red-500 hover:text-red-700 p-1" title="ลบรายการนี้"><i data-lucide="trash-2" class="w-4 h-4"></i></button>

      </td>

    </tr>

  `).join("");



  if (typeof updateBomSelectedCountBadge === "function") updateBomSelectedCountBadge();
  initIcons();

}

function createOverflowPartsSheet(initialParts = [], opts = {}) {
  saveCurrentActiveInstanceData(true);
  const srcInst = state.packageInstances.find(i => i.id === state.activeInstanceId && i.code === "FM-EPS-25");
  const activePs = (srcInst && state.pumpSets.find(p => p.id === srcInst.pumpSetId)) || ensurePumpSetsInitialized();
  const srcData = srcInst?.data ? JSON.parse(JSON.stringify(srcInst.data)) : {};
  const def = FORM_DEFS["FM-EPS-25"] || { title: "FM-EPS-25", shortTitle: "รายการเปลี่ยนชิ้นส่วน" };

  // If NOT forceNew, check if a later FM-EPS-25 sheet in the SAME pump set already has room (< 16 rows)
  if (!opts.forceNew && initialParts.length > 0) {
    const sameSetSheets = state.packageInstances.filter(i => i.code === "FM-EPS-25" && i.pumpSetId === activePs.id);
    const curIdx = srcInst ? sameSetSheets.findIndex(s => s.id === srcInst.id) : -1;
    const nextWithRoom = sameSetSheets.find((s, sIdx) => {
      if (sIdx <= curIdx) return false;
      const curLen = Array.isArray(s.data?.parts) ? s.data.parts.length : 0;
      return curLen + initialParts.length <= MAX_PARTS_PER_SHEET;
    });
    if (nextWithRoom) {
      if (!nextWithRoom.data) nextWithRoom.data = {};
      if (!Array.isArray(nextWithRoom.data.parts)) nextWithRoom.data.parts = [];
      nextWithRoom.data.parts.push(...JSON.parse(JSON.stringify(initialParts)));
      const sheetNo = sameSetSheets.indexOf(nextWithRoom) + 1;
      renderPackageTabs();
      if (!opts.stayOnCurrent) selectPackageInstance(nextWithRoom.id);
      syncDraftAfterFormChange();
      if (!opts.silent) {
        showToast(`ใบนี้เต็ม 16 ช่องแล้ว! เพิ่มรายการต่อใน "${def.shortTitle} #${sheetNo}" ให้เรียบร้อยครับ`, 4000);
      }
      return nextWithRoom;
    }
  }

  // Inherit header, pump/BOM metadata & sign-offs, but keep Incoming/Final detail report boxes INDEPENDENT on the new sheet!
  const newSheetData = {
    ...srcData,
    parts: JSON.parse(JSON.stringify(initialParts)),
    parts_incoming_report: "",
    parts_final_report: "",
    test_pump_note: ""
  };

  const existingAll = state.packageInstances.filter(i => i.code === "FM-EPS-25");
  const sameSetList = state.packageInstances.filter(i => i.code === "FM-EPS-25" && i.pumpSetId === activePs.id);
  const nextSheetNo = sameSetList.length + 1;

  const newId = "inst_" + Date.now() + "_" + Math.floor(Math.random() * 1000).toString();
  const newInst = {
    id: newId,
    code: "FM-EPS-25",
    title: def.title,
    num: existingAll.length + 1,
    pumpSetId: activePs.id,
    customLabel: activePs.label,
    data: newSheetData
  };

  // Insert right after the last FM-EPS-25 of this Pump Set so #1, #2, #3 stay grouped cleanly
  let insertIdx = state.packageInstances.length;
  for (let i = state.packageInstances.length - 1; i >= 0; i--) {
    if (state.packageInstances[i].code === "FM-EPS-25" && state.packageInstances[i].pumpSetId === activePs.id) {
      insertIdx = i + 1;
      break;
    }
  }
  state.packageInstances.splice(insertIdx, 0, newInst);

  renderPackageTabs();
  if (!opts.stayOnCurrent) {
    selectPackageInstance(newId);
  }
  syncDraftAfterFormChange();

  if (!opts.silent) {
    showToast(`ครบ 16 ช่องแล้ว! สร้าง "${def.shortTitle} #${nextSheetNo}" ให้อัตโนมัติ (ระบุรายละเอียดด้านล่างแยกใบได้อิสระ)`, 4500);
  }
  return newInst;
}

function splitOverflowPartsIntoNextSheet() {
  if (!state.parts || state.parts.length <= MAX_PARTS_PER_SHEET) return;
  const allParts = JSON.parse(JSON.stringify(state.parts));
  state.parts = allParts.slice(0, MAX_PARTS_PER_SHEET);
  renderPartsTable();
  saveCurrentActiveInstanceData(true);

  let remaining = allParts.slice(MAX_PARTS_PER_SHEET);
  let lastCreated = null;
  let sheetsCreated = 0;
  while (remaining.length > 0) {
    const chunk = remaining.slice(0, MAX_PARTS_PER_SHEET);
    remaining = remaining.slice(MAX_PARTS_PER_SHEET);
    lastCreated = createOverflowPartsSheet(chunk, { stayOnCurrent: true, silent: true });
    sheetsCreated++;
  }
  if (lastCreated) {
    selectPackageInstance(lastCreated.id);
    showToast(`แยกรายการเกิน 16 ช่องออกไปสร้างใบใหม่เพิ่มอีก ${sheetsCreated} ใบเรียบร้อยแล้วครับ!`, 4500);
  }
}

function addPartRow() {
  const blankPart = {
    part_no: "",
    size_model: "",
    description: "",
    qty: 1,
    cause: "",
    nr_status: "",
    price: "",
    supplier: "-",
    sent_date: "-",
    finished_date: "-"
  };

  if (state.parts && state.parts.length >= MAX_PARTS_PER_SHEET) {
    createOverflowPartsSheet([blankPart]);
    return;
  }

  state.parts.push(blankPart);
  renderPartsTable();
  if (typeof saveCurrentActiveInstanceData === "function") saveCurrentActiveInstanceData();
}



function removePartRow(idx) {

  state.parts.splice(idx, 1);

  renderPartsTable();

  const searchInput = document.getElementById("bomSearchInput");

  renderBomPartsTable(searchInput ? searchInput.value : "");

}



function updatePart(idx, key, val) {

  if (state.parts[idx]) {

    state.parts[idx][key] = val;

    if (key === "qty" || key === "price") {

      renderPartsTable();

    }

  }

}



// =============================================================================

// STEP 1 & 2: HERO REQUEST SEARCH & AUTO-POPULATE

// =============================================================================

let _heroSearchReqSeq = 0;

function escapeHtmlSearch(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function highlightSearchMatch(text, rawQuery) {
  const safe = escapeHtmlSearch(text || "");
  const tokens = String(rawQuery || "").trim().split(/\s+/).filter(tok => tok.length >= 2);
  if (!safe || tokens.length === 0) return safe;
  try {
    const escapedToks = tokens.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    const re = new RegExp(`(${escapedToks.join("|")})`, "gi");
    return safe.replace(re, '<mark class="bg-yellow-200 text-slate-900 px-0.5 rounded-xs font-bold">$1</mark>');
  } catch (_) {
    return safe;
  }
}

function clearHeroSearch() {
  const heroInput = document.getElementById("heroRequestInput");
  const heroSuggestions = document.getElementById("heroSuggestions");
  const clearBtn = document.getElementById("btnClearHeroSearch");
  if (heroInput) {
    heroInput.value = "";
    heroInput.focus();
  }
  if (heroSuggestions) heroSuggestions.classList.add("hidden");
  if (clearBtn) clearBtn.classList.add("hidden");
}

function closeHeroSuggestions() {
  const heroSuggestions = document.getElementById("heroSuggestions");
  if (heroSuggestions) heroSuggestions.classList.add("hidden");
}

async function runHeroSearchNow(q, opts = {}) {
  const heroInput = document.getElementById("heroRequestInput");
  const heroSuggestions = document.getElementById("heroSuggestions");
  if (!heroSuggestions) return;

  const query = String(q || "").trim();
  if (query.length < 2) {
    heroSuggestions.classList.add("hidden");
    return;
  }

  const seq = ++_heroSearchReqSeq;
  heroSuggestions.classList.remove("hidden");
  if (!heroSuggestions.innerHTML || opts.showLoading) {
    heroSuggestions.innerHTML = `<div class="p-4 text-xs text-slate-500 text-center">กำลังค้นหา "${escapeHtmlSearch(query)}"...</div>`;
  }

  try {
    const res = await fetch(`/api/tickets?q=${encodeURIComponent(query)}&limit=30`, { cache: "no-store" });
    if (seq !== _heroSearchReqSeq) return; // Ignore stale response
    const data = await res.json();
    const items = Array.isArray(data.items) ? data.items : [];
    const total = Number(data.total || items.length);

    if (opts.autoOpenIfSingle && items.length === 1) {
      const onlyReq = items[0].RequestNo || items[0].TicketNo;
      if (onlyReq) {
        selectTicket(onlyReq);
        return;
      }
    }

    if (opts.blurInput && heroInput) {
      heroInput.blur();
    }

    if (items.length > 0) {
      const countText = total > items.length
        ? `พบทั้งหมด ${total} รายการ (แสดง ${items.length} ล่าสุด — พิมพ์คำเพิ่มเพื่อกรองให้แคบลง)`
        : `พบ ${items.length} รายการ — แตะเพื่อเลือกใบงาน`;

      const headerHtml = `
        <div class="sticky top-0 z-10 bg-slate-100/95 backdrop-blur-xs border-b border-slate-200 px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-600">
          <span>${countText}</span>
          <button type="button" onclick="closeHeroSuggestions()" class="px-2 py-0.5 rounded bg-white border border-slate-300 text-slate-600 hover:bg-red-50 hover:text-red-700 cursor-pointer shrink-0">✕ ปิด</button>
        </div>
      `;

      const rowsHtml = items.map(t => {
        const reqNo = t.RequestNo || t.TicketNo || "";
        const vtiger = t.VtigerTicket && t.VtigerTicket !== reqNo ? `(${t.VtigerTicket})` : "";
        const detailStr = String(t.ProblemDetail || t.Description || t.Detail || "").trim();
        const groupStr = t.sales_group || t.Group || "";
        const siteStr = String(t.Site || "").trim();
        const modelStr = String(t.Model || "").trim();
        const metaParts = [];
        if (modelStr && modelStr !== "-") metaParts.push(`รุ่น: ${modelStr}`);
        if (siteStr && siteStr !== "-") metaParts.push(siteStr);
        const metaLine = metaParts.join(" • ");

        return `
        <div onclick="selectTicket('${escapeHtmlSearch(reqNo)}')" class="p-3 sm:p-3.5 hover:bg-red-50/80 active:bg-red-100/80 cursor-pointer transition border-b border-slate-100 last:border-b-0 flex items-start justify-between gap-2.5">
          <div class="min-w-0 flex-1 space-y-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="font-extrabold text-red-700 font-mono text-sm">${highlightSearchMatch(reqNo, query)}</span>
              ${vtiger ? `<span class="text-[11px] text-slate-400 font-mono">${escapeHtmlSearch(vtiger)}</span>` : ""}
              ${groupStr ? `<span class="text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded">${escapeHtmlSearch(groupStr)}</span>` : ""}
              ${t.Product ? `<span class="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">${escapeHtmlSearch(t.Product)}</span>` : ""}
            </div>
            <div class="text-xs sm:text-[13px] font-bold text-slate-900 leading-snug break-words">${highlightSearchMatch(t.Customer || "-", query)}</div>
            ${detailStr ? `<div class="text-[11px] sm:text-xs font-semibold text-indigo-700 bg-indigo-50/70 border border-indigo-100 rounded-md px-2 py-1 leading-snug break-words">${highlightSearchMatch(detailStr, query)}</div>` : ""}
            ${metaLine ? `<div class="text-[11px] text-slate-500 truncate">${highlightSearchMatch(metaLine, query)}</div>` : ""}
          </div>
          <div class="text-right text-[11px] text-slate-400 shrink-0 pt-0.5 space-y-1">
            <span class="inline-block px-2 py-0.5 rounded text-[10px] font-semibold ${t.Status === 'Closed' ? 'bg-slate-100 text-slate-600' : 'bg-emerald-100 text-emerald-700'}">${escapeHtmlSearch(t.Status || 'Open')}</span>
            <div class="font-mono text-[10px] text-slate-500">${escapeHtmlSearch(t.AppointmentDate || t.CreatedDate || '')}</div>
          </div>
        </div>`;
      }).join("");

      heroSuggestions.innerHTML = headerHtml + `<div>${rowsHtml}</div>`;
      heroSuggestions.classList.remove("hidden");
    } else {
      heroSuggestions.innerHTML = `
        <div class="p-4 text-xs text-slate-500 text-center space-y-1">
          <div class="font-bold text-slate-700">ไม่พบใบงานที่ตรงกับ "${escapeHtmlSearch(query)}"</div>
          <div class="text-[11px] text-slate-400">ลองพิมพ์เฉพาะบางส่วนของชื่อบริษัท เลข Request No. หรือเลข Job ครับ</div>
        </div>`;
      heroSuggestions.classList.remove("hidden");
    }
  } catch (e) {
    console.error(e);
  }
}

function setupHeroSearch() {

  const heroInput = document.getElementById("heroRequestInput");

  const heroSuggestions = document.getElementById("heroSuggestions");

  const clearBtn = document.getElementById("btnClearHeroSearch");

  if (!heroInput || !heroSuggestions) return;

  let timer = null;

  heroInput.addEventListener("input", () => {
    clearTimeout(timer);
    const q = heroInput.value.trim();
    if (clearBtn) {
      if (q.length > 0) clearBtn.classList.remove("hidden");
      else clearBtn.classList.add("hidden");
    }
    if (q.length < 2) {
      heroSuggestions.classList.add("hidden");
      return;
    }
    timer = setTimeout(() => {
      runHeroSearchNow(q);
    }, 180);
  });

  heroInput.addEventListener("focus", () => {
    const q = heroInput.value.trim();
    if (q.length >= 2 && heroSuggestions.classList.contains("hidden")) {
      runHeroSearchNow(q);
    }
  });

}



async function loadRecentJobsPills() {

  const container = document.getElementById("heroRecentPills");
  const labelEl = document.getElementById("heroRecentLabel");

  if (!container) return;

  try {
    // Compute today's local date (YYYY-MM-DD and DD/MM/YYYY)
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const dd = String(now.getDate()).padStart(2, "0");
    const todayIso = `${yyyy}-${mm}-${dd}`;
    const todayDmy = `${dd}/${mm}/${yyyy}`;

    // 1. Fetch today's scheduled jobs by Appointment Date first
    let items = [];
    let isTodayMode = false;
    const resToday = await fetch(`/api/tickets?appointment_date=${encodeURIComponent(todayIso)}&limit=30&sort=asc&_t=${Date.now()}`, { cache: "no-store" });
    if (resToday.ok) {
      const todayData = await resToday.json();
      if (Array.isArray(todayData.items) && todayData.items.length > 0) {
        items = todayData.items;
        isTodayMode = true;
      }
    }

    // 2. Fallback to latest 5 tickets only if there are no appointments scheduled today
    if (items.length === 0) {
      const resRecent = await fetch(`/api/tickets?limit=5&sort=desc&_t=${Date.now()}`, { cache: "no-store" });
      if (resRecent.ok) {
        const recentData = await resRecent.json();
        items = Array.isArray(recentData.items) ? recentData.items : [];
      }
    }

    if (labelEl) {
      labelEl.textContent = isTodayMode
        ? `งานนัดหมายวันนี้ (${todayDmy}) — ${items.length} งาน:`
        : `ไม่มีงานนัดหมายวันนี้ (${todayDmy}) — แสดงงานล่าสุดในระบบ:`;
    }

    if (items.length > 0) {
      container.innerHTML = items.map(t => {
        const reqNo = t.RequestNo || t.TicketNo || "";
        const rawCust = t.Customer || "-";
        const shortCust = rawCust.length > 18 ? rawCust.slice(0, 18) + "..." : rawCust;
        const rawTechs = parseTechNames(t.ServiceBy || t["Service By"] || "");
        const techBadge = rawTechs.length > 0
          ? `<span class="text-emerald-200/95 bg-emerald-950/50 border border-emerald-400/30 px-1.5 py-0.5 rounded text-[10px] font-medium">${rawTechs.join(", ")}</span>`
          : "";

        return `
          <button type="button" onclick="quickSelectRequest('${reqNo}')"
                  title="${reqNo} - ${rawCust}${rawTechs.length ? ' | ช่าง: ' + rawTechs.join(', ') : ''}"
                  class="shrink-0 whitespace-nowrap bg-white/10 hover:bg-white/20 active:bg-white/30 text-white border border-white/20 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium flex items-center space-x-1.5 transition cursor-pointer">
            <span class="font-bold font-mono text-yellow-300">${reqNo}</span>
            <span class="text-slate-200 text-[11px]">(${shortCust})</span>
            ${techBadge}
          </button>
        `;
      }).join("");
    }

  } catch (e) {

    console.error("Error loading appointment/recent jobs:", e);

  }

}



async function submitHeroSearch() {

  const input = document.getElementById("heroRequestInput");

  if (!input) return;

  const val = input.value.trim();

  if (!val) {

    input.focus();

    showToast("กรุณาระบุเลข Request No. หรือชื่อลูกค้า");

    return;

  }

  // If user typed a pure Request/Ticket number (e.g. 260830 or TT1234), open directly!
  if (/^(TT)?\d{4,}$/i.test(val)) {
    lookupRequestNo(val);
    return;
  }

  // Otherwise (company name / job keyword), show the full scrollable list so user can pick the right job cleanly (and close mobile keyboard)
  await runHeroSearchNow(val, { autoOpenIfSingle: true, blurInput: true, showLoading: true });
}



function quickSelectRequest(ticketNo) {

  const heroInput = document.getElementById("heroRequestInput");

  if (heroInput) heroInput.value = ticketNo;

  lookupRequestNo(ticketNo);

}



function showTicketSelector() {

  const hero = document.getElementById("step1RequestHero");

  if (hero) {

    hero.classList.remove("hidden");

    hero.scrollIntoView({ behavior: "smooth", block: "start" });

  }

  const input = document.getElementById("heroRequestInput");

  if (input) {

    input.focus();

    input.select();

  }

}



function skipToManualForm() {

  const hero = document.getElementById("step1RequestHero");

  if (hero) hero.classList.add("hidden");

  const banner = document.getElementById("activeTicketBanner");

  if (banner) banner.classList.remove("hidden");

  document.getElementById("bannerTicketNo").innerText = "MANUAL";

  document.getElementById("bannerCustomer").innerText = "งานสร้างใหม่แบบกำหนดเอง (Manual Draft)";
  const manualDetailWrap = document.getElementById("bannerDetailWrap");
  if (manualDetailWrap) manualDetailWrap.classList.add("hidden");

  document.getElementById("sr_request_no").focus();

  showToast("เข้าสู่โหมดกรอกข้อมูลด้วยตนเอง");

}



async function lookupRequestNo(query) {

  if (!query) return;

  const q = String(query).trim();

  if (!q) return;



  showToast(`กำลังค้นหาข้อมูลงาน ${q}...`);

  try {

    // 1. Direct match by TicketNo / Title

    const directRes = await fetch(`/api/tickets/${encodeURIComponent(q)}`);

    if (directRes.ok) {

      const t = await directRes.json();

      selectTicket(t.RequestNo || t.TicketNo);

      return;

    }



    // 2. Search query match

    const searchRes = await fetch(`/api/tickets?q=${encodeURIComponent(q)}&limit=1`);

    if (searchRes.ok) {

      const data = await searchRes.json();

      if (data.items && data.items.length > 0) {

        selectTicket(data.items[0].RequestNo || data.items[0].TicketNo);

        return;

      }

    }



    showToast(`ไม่พบข้อมูลงานสำหรับ "${q}" ในระบบ Google Drive`);

  } catch (e) {

    showToast("เกิดข้อผิดพลาดในการค้นหา: " + e.message);

  }

}



function setupQuickSearch() {

  const input = document.getElementById("quickTicketInput");

  const suggestions = document.getElementById("ticketSuggestions");

  if (!input || !suggestions) return;



  input.addEventListener("keydown", (e) => {

    if (e.key === "Enter") {

      e.preventDefault();

      lookupRequestNo(input.value);

    }

  });



  let timer = null;

  input.addEventListener("input", () => {

    clearTimeout(timer);

    const q = input.value.trim();

    if (q.length < 2) {

      suggestions.classList.add("hidden");

      return;

    }

    timer = setTimeout(async () => {

      try {

        const res = await fetch(`/api/tickets?q=${encodeURIComponent(q)}&limit=8`);

        const data = await res.json();

        if (data.items && data.items.length > 0) {

          suggestions.innerHTML = data.items.map(t => {
            const reqNo = t.RequestNo || t.TicketNo || "";
            const vtiger = t.VtigerTicket && t.VtigerTicket !== reqNo ? `(${t.VtigerTicket})` : "";
            return `
            <div onclick="selectTicket('${reqNo}')" class="p-2.5 hover:bg-red-50 cursor-pointer border-b last:border-none transition">
              <div class="flex items-center justify-between">
                <span class="font-bold text-red-700 text-xs">${reqNo} ${vtiger}</span>
                <span class="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">${t.Product || ""}</span>
              </div>
              <div class="text-xs text-slate-800 font-medium truncate mt-0.5">${t.Customer || "-"}</div>
              <div class="text-[11px] text-slate-500 truncate">${t.Model || "-"} | S/N: ${t.SerialNo || "-"}</div>
            </div>`;
          }).join("");

          suggestions.classList.remove("hidden");

        } else {

          suggestions.innerHTML = `<div class="p-3 text-xs text-slate-400 text-center">ไม่พบเลขงานที่ค้นหา</div>`;

          suggestions.classList.remove("hidden");

        }

      } catch (e) {

        console.error(e);

      }

    }, 250);

  });



  document.addEventListener("click", (e) => {

    if (!input.contains(e.target) && !suggestions.contains(e.target)) {

      suggestions.classList.add("hidden");

    }

  });

}



async function selectTicket(ticketNo) {

  showToast("กำลังดึงข้อมูลงาน...");

  try {

    const res = await fetch(`/api/tickets/${encodeURIComponent(ticketNo)}`);

    if (!res.ok) throw new Error("Ticket not found");

    const t = await res.json();

    state.currentTicket = t;



    // Transition from Step 1 (or History tab) to Step 2 Workspace
    switchTab("tab-service-report");

    const hero = document.getElementById("step1RequestHero");

    if (hero) hero.classList.add("hidden");

    const banner = document.getElementById("activeTicketBanner");

    if (banner) banner.classList.remove("hidden");

    const heroSuggestions = document.getElementById("heroSuggestions");

    if (heroSuggestions) heroSuggestions.classList.add("hidden");

    const topSuggestions = document.getElementById("ticketSuggestions");

    if (topSuggestions) topSuggestions.classList.add("hidden");



    // Populate Fields on Header (Customer, Plant, Contact Person, Tel - default to '-' if empty)

    const custVal = String(t.Customer || t["Organization Name"] || "").trim() || "";

    const siteVal = String(t.Site || t["Address or Site"] || "").trim() || "";

    const contactPersonVal = String(t.ContactPerson || t["Site Contact Person"] || "").trim() || "";

    const contactPhoneVal = String(t.ContactPhone || t["Site Contact Phone"] || "").trim() || "";



    const activeReqNo = t.RequestNo || t.TicketNo || ticketNo;
    document.getElementById("sr_request_no").value = activeReqNo;

    // Clear stale ticket-specific hidden DOM inputs & receiver signature before loading new ticket
    ["parts_job_no", "parts_io_no", "exp_io", "del_job_no", "del_io_no", "del_receiver_name", "del_remark"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    state.savedDelReceiverSign = "";
    state.savedDelReceiverPoints = null;
    state._delReceiverCleared = false;
    if (state.delReceiverPad) {
      try { state.delReceiverPad.clear(); } catch (_) {}
    }

    document.getElementById("sr_customer").value = custVal;

    // Auto-populate Sales Person & Sales Group from Request No. CRM data
    const salesPersonVal = t.sales_person || resolveSalesPersonName(t.AssignedTo || t["Assigned To"] || t.Sales) || "";
    const salesGroupVal = resolveSalesGroupName(t);

    if (salesPersonVal) {
      if (document.getElementById("exp_sales")) document.getElementById("exp_sales").value = salesPersonVal;
      if (document.getElementById("exp_sales_name")) document.getElementById("exp_sales_name").value = salesPersonVal;
      if (document.getElementById("parts_sale_name")) document.getElementById("parts_sale_name").value = salesPersonVal;
    }
    if (salesGroupVal) {
      if (document.getElementById("exp_group")) document.getElementById("exp_group").value = salesGroupVal;
    }

    // Default Sr Tech to รณพร, Mgr to ไพศาล, and dates to today in DOM if currently empty
    const docToday = new Date().toISOString().split("T")[0];
    if (document.getElementById("exp_sr_tech_name")) {
      const curSr = document.getElementById("exp_sr_tech_name").value.trim();
      if (!curSr || curSr === "-") {
        if (typeof syncTechField === "function") syncTechField("exp_sr_tech_name", "รณพร");
        else document.getElementById("exp_sr_tech_name").value = "รณพร";
      }
    }
    if (document.getElementById("exp_mgr_name")) {
      const curMgr = document.getElementById("exp_mgr_name").value.trim();
      if (!curMgr || curMgr === "-" || curMgr === "ไพศาล") {
        if (typeof syncTechField === "function") syncTechField("exp_mgr_name", "Paisan Sangawong");
        else document.getElementById("exp_mgr_name").value = "Paisan Sangawong";
      }
    }
    ["exp_date", "exp_tech_date", "exp_sr_tech_date", "exp_sales_date", "exp_mgr_date", "sat_eval_date"].forEach(dId => {
      const el = document.getElementById(dId);
      if (el && !el.value) el.value = docToday;
    });

    document.getElementById("sr_plant").value = siteVal;

    document.getElementById("sr_contact_person").value = contactPersonVal;

    document.getElementById("sr_contact_no").value = contactPhoneVal;



    if (document.getElementById("parts_customer")) document.getElementById("parts_customer").value = custVal;

    if (document.getElementById("parts_plant")) document.getElementById("parts_plant").value = siteVal;

    if (document.getElementById("parts_contact_person")) document.getElementById("parts_contact_person").value = contactPersonVal;

    if (document.getElementById("parts_contact_no")) document.getElementById("parts_contact_no").value = contactPhoneVal;



    if (document.getElementById("sat_customer")) document.getElementById("sat_customer").value = custVal;

    if (document.getElementById("sat_contact_person")) document.getElementById("sat_contact_person").value = contactPersonVal;

    if (document.getElementById("sat_contact_no")) document.getElementById("sat_contact_no").value = contactPhoneVal;



    // Auto-populate Photo Report fields

    if (document.getElementById("photo_customer")) document.getElementById("photo_customer").value = custVal;

    if (document.getElementById("photo_plant")) document.getElementById("photo_plant").value = siteVal;

    // Leave Photo Report Job blank by default (user selects from 4-option dropdown)
    if (typeof syncPhotoJobUiFromValue === "function") syncPhotoJobUiFromValue("");
    else if (document.getElementById("photo_job")) document.getElementById("photo_job").value = "";

    if (document.getElementById("photo_date")) {

      const nowD = new Date();

      const dd = String(nowD.getDate()).padStart(2, "0");

      const mm = String(nowD.getMonth() + 1).padStart(2, "0");

      const yyyy = nowD.getFullYear();

      document.getElementById("photo_date").value = `${dd}/${mm}/${yyyy}`;

    }

    if (document.getElementById("photo_pump")) document.getElementById("photo_pump").value = t.ProductCode || t.PumpBrand || "";

    if (document.getElementById("photo_model")) document.getElementById("photo_model").value = t.PumpModel || "";

    if (document.getElementById("photo_serial")) document.getElementById("photo_serial").value = t.SerialNo || "";

    if (document.getElementById("photo_reported_by")) document.getElementById("photo_reported_by").value = "";



    // Sync into package instances so newly switched tabs already contain these values

    if (state.packageInstances && state.packageInstances.length > 0) {

      state.packageInstances.forEach(inst => {

        if (!inst.data) inst.data = {};

        if (!inst.data.parts_customer || inst.data.parts_customer === "-") inst.data.parts_customer = custVal;

        if (!inst.data.parts_plant || inst.data.parts_plant === "-") inst.data.parts_plant = siteVal;

        if (!inst.data.parts_contact_person || inst.data.parts_contact_person === "-") inst.data.parts_contact_person = contactPersonVal;

        if (!inst.data.parts_contact_no || inst.data.parts_contact_no === "-") inst.data.parts_contact_no = contactPhoneVal;

        if (!inst.data.customer || inst.data.customer === "-") inst.data.customer = custVal;

        if (!inst.data.plant || inst.data.plant === "-") inst.data.plant = siteVal;

        if (!inst.data.contact_person || inst.data.contact_person === "-") inst.data.contact_person = contactPersonVal;

        if (!inst.data.contact_no || inst.data.contact_no === "-") inst.data.contact_no = contactPhoneVal;

        if (inst.code === "FM-EPS-21") {
          if (salesPersonVal) {
            if (!inst.data.exp_sales || inst.data.exp_sales === "-") inst.data.exp_sales = salesPersonVal;
            if (!inst.data.exp_sales_name || inst.data.exp_sales_name === "-") inst.data.exp_sales_name = salesPersonVal;
          }
          if (salesGroupVal) {
            if (!inst.data.exp_group || inst.data.exp_group === "-") inst.data.exp_group = salesGroupVal;
          }
          if (!inst.data.exp_sr_tech_name || inst.data.exp_sr_tech_name === "-") inst.data.exp_sr_tech_name = "รณพร";
          if (!inst.data.exp_mgr_name || inst.data.exp_mgr_name === "-" || inst.data.exp_mgr_name === "ไพศาล") inst.data.exp_mgr_name = "Paisan Sangawong";
        }
        if (salesPersonVal) {
          if (!inst.data.exp_sales || inst.data.exp_sales === "-") inst.data.exp_sales = salesPersonVal;
          if (!inst.data.exp_sales_name || inst.data.exp_sales_name === "-") inst.data.exp_sales_name = salesPersonVal;
          if (!inst.data.sale_name || inst.data.sale_name === "-") inst.data.sale_name = salesPersonVal;
          if (!inst.data.parts_sale_name || inst.data.parts_sale_name === "-") inst.data.parts_sale_name = salesPersonVal;
        }
        if (salesGroupVal) {
          if (!inst.data.exp_group || inst.data.exp_group === "-") inst.data.exp_group = salesGroupVal;
        }

      });

    }



    // Auto-populate Problem Detail & Solution from CRM if present
    const crmDesc = t.ProblemDetail || t.Description || "";
    if (crmDesc) {
      const srCauseEl = document.getElementById("sr_cause");
      if (srCauseEl && (!srCauseEl.value.trim() || srCauseEl.value.trim() === "-")) {
        srCauseEl.value = crmDesc;
      }
      const crRecEl = document.getElementById("cr_recommendation");
      if (crRecEl && (!crRecEl.value.trim() || crRecEl.value.trim() === "-")) {
        crRecEl.value = crmDesc;
      }
    }
    const crmSol = t.Solution || "";
    if (crmSol) {
      const srRepEl = document.getElementById("sr_repairing");
      if (srRepEl && (!srRepEl.value.trim() || srRepEl.value.trim() === "-")) {
        srRepEl.value = crmSol;
      }
    }

    // Auto-populate Technician from CRM ServiceBy (extract clean first name without นาย/นาง)
    const rawServiceBy = t.ServiceBy || t["Service By"] || "";
    let cleanTechName = "";
    if (rawServiceBy) {
      cleanTechName = rawServiceBy.replace(/^นาย\s*/, "").replace(/^นางสาว\s*/, "").replace(/^นาง\s*/, "").trim().split(/\s+/)[0];
    }

    // Clear Pump & Equipment fields for manual input per pump
    document.getElementById("sr_pump_model").value = "";
    document.getElementById("sr_serial_no").value = "";
    document.getElementById("sr_pump_code").value = "";
    document.getElementById("sr_motor_brand").value = "";
    document.getElementById("sr_motor_kw").value = "";
    document.getElementById("sr_motor_rpm").value = "";
    document.getElementById("sr_motor_max_amp").value = "";
    document.getElementById("sr_gear_brand").value = "";
    document.getElementById("sr_gear_ratio").value = "";
    document.getElementById("sr_gear_model").value = "";
    document.getElementById("sr_gear_serial").value = "";



    // Sync input boxes

    const quickInput = document.getElementById("quickTicketInput");

    if (quickInput) quickInput.value = t.TicketNo;

    const heroInput = document.getElementById("heroRequestInput");

    if (heroInput) heroInput.value = t.TicketNo;



    // Document Date: Always default to today's date (วันที่จัดทำเอกสาร/วันที่กรอกข้อมูล) if not already set
    const today = new Date().toISOString().split("T")[0];
    if (!document.getElementById("sr_date").value) {
      document.getElementById("sr_date").value = today;
    }
    if (document.getElementById("sr_serviced_date") && !document.getElementById("sr_serviced_date").value) {
      document.getElementById("sr_serviced_date").value = today;
    }



    // Technician fields: populate from CRM if available, maintain defaults for Sr Tech and Mgr
    ["techSignerName", "exp_tech_name", "insp_tech_incoming", "insp_tech_final", "parts_receiver_name", "photo_reported_by"].forEach(id => {
      if (typeof syncTechField === "function") syncTechField(id, "");
      else if (document.getElementById(id)) document.getElementById(id).value = "";
    });
    if (cleanTechName) {
      if (typeof syncTechField === "function") {
        syncTechField("techSignerName", cleanTechName);
        syncTechField("exp_tech_name", cleanTechName);
      } else {
        if (document.getElementById("techSignerName")) document.getElementById("techSignerName").value = cleanTechName;
        if (document.getElementById("exp_tech_name")) document.getElementById("exp_tech_name").value = cleanTechName;
      }
    } else {
      const savedTech = localStorage.getItem("siamraj_saved_technician");
      if (savedTech && typeof syncTechField === "function") syncTechField("techSignerName", savedTech);
    }
    // Maintain Service Expense defaults
    if (typeof syncTechField === "function") syncTechField("exp_sr_tech_name", "รณพร");
    else if (document.getElementById("exp_sr_tech_name")) document.getElementById("exp_sr_tech_name").value = "รณพร";
    if (typeof syncTechField === "function") syncTechField("exp_mgr_name", "Paisan Sangawong");
    else if (document.getElementById("exp_mgr_name")) document.getElementById("exp_mgr_name").value = "Paisan Sangawong";



    if (document.getElementById("parts_receive_date") && !document.getElementById("parts_receive_date").value) {

      document.getElementById("parts_receive_date").value = today;

    }



    // Update Top Banner

    document.getElementById("bannerTicketNo").innerText = activeReqNo;

    document.getElementById("bannerCustomer").innerText = custVal;

    if (document.getElementById("bannerSite")) {

      document.getElementById("bannerSite").innerText = siteVal;

    }

    const bannerDetailWrap = document.getElementById("bannerDetailWrap");
    const bannerDetailEl = document.getElementById("bannerDetail");
    const detailVal = String(t.ProblemDetail || t.Description || t.Detail || t["Detail of work"] || "").trim();
    if (bannerDetailWrap && bannerDetailEl) {
      if (detailVal && detailVal !== "-") {
        bannerDetailEl.innerText = detailVal;
        bannerDetailWrap.classList.remove("hidden");
      } else {
        bannerDetailEl.innerText = "-";
        bannerDetailWrap.classList.add("hidden");
      }
    }

    const bannerModelEl = document.getElementById("bannerModel");

    if (bannerModelEl) {

      bannerModelEl.innerHTML = `<span class="text-amber-700 font-semibold text-xs bg-amber-50 px-2 py-0.5 rounded border border-amber-200">กรอกเองตามปั๊มแต่ละตัว</span>`;

    }

    const bannerTechEl = document.getElementById("bannerTech");

    if (bannerTechEl) {

      bannerTechEl.innerHTML = `<span class="text-amber-700 font-medium text-xs bg-amber-50 px-2 py-0.5 rounded border border-amber-200">กรอกเอง</span>`;

    }

    if (document.getElementById("bannerStatus")) {

      document.getElementById("bannerStatus").innerText = t.Status || "Open";

    }



    // Ensure icons updated

    initIcons();



    // Reset package instances & Pump Sets when switching tickets so no previous ticket forms persist
    state.packageInstances = [];
    state.activeInstanceId = null;
    state.pumpSets = [createDefaultPumpSet(1)];
    state.activePumpSetId = state.pumpSets[0].id;
    state.activePhotoReportPhotos = [];
    state.photos = [];
    clearTechSignature();
    clearCustSignature();
    if (typeof dismissDisassemblyBanner === "function") dismissDisassemblyBanner();

    // Load existing draft if present
    const hasDraft = await loadTicketDraft(ticketNo);

    // If draft has instances, select active instance or first one; otherwise leave empty for user to choose
    if (state.packageInstances && state.packageInstances.length > 0) {
      const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId) || state.packageInstances[0];
      state.activeInstanceId = null;
      renderPackageTabs();
      selectPackageInstance(activeInst.id);
    } else {
      selectPackageInstance(null);
      renderPackageTabs();
      applyPackageViewMode();
    }

    loadTicketPhotos(ticketNo);

    if (hasDraft) {
      showToast(`โหลดร่างงานที่บันทึกของ ${activeReqNo} สำเร็จแล้ว (${state.packageInstances.length} ใบงาน)`);
      if (document.getElementById("bannerStatus")) {
        document.getElementById("bannerStatus").innerHTML = `<span class="bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-semibold">ร่างงาน (${state.packageInstances.length} ใบ)</span>`;
      }
    } else {
      showToast(`ดึงข้อมูลลูกค้า Request No: ${activeReqNo} เรียบร้อยแล้ว (ข้อมูลปั๊มและชื่อช่างกรอกด้วยตนเอง)`);
    }

    // Auto-detect matching Disassembly job when opening an Assembly (ประกอบซ่อม / ประกอบคืน) ticket
    if (typeof checkAutoDisassemblyCarryOver === "function") {
      checkAutoDisassemblyCarryOver(t, activeReqNo);
    }

  } catch (e) {

    showToast("เกิดข้อผิดพลาดในการโหลดงาน: " + e.message);

  }

}



function parseIsoUtcMs(ts) {
  if (!ts) return 0;
  let s = String(ts).trim();
  if (!s) return 0;
  // Treat naive ISO strings from Python/Render (without Z or +/-offset) as UTC!
  if (s.includes("T") && !s.endsWith("Z") && !/[+-]\d{2}:?\d{2}$/.test(s)) {
    s += "Z";
  }
  const ms = new Date(s).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

async function loadTicketDraft(ticketNo) {
  // Cancel any pending auto-save timers so stale form values never overwrite the incoming server draft
  if (_autoSaveTimer) { clearTimeout(_autoSaveTimer); _autoSaveTimer = null; }
  if (_autoCloudSyncTimer) { clearTimeout(_autoCloudSyncTimer); _autoCloudSyncTimer = null; }

  let serverDraft = null;
  let localDraft = null;

  // 1. Fetch latest server/Google Drive draft FIRST (single source of truth across iOS / Android / PC)
  try {
    const res = await fetch(`/api/reports/load-draft/${encodeURIComponent(ticketNo)}?_t=${Date.now()}`, {
      cache: "no-store"
    });
    if (res.ok) {
      const draft = await res.json();
      serverDraft = stripDraftBloat(draft);
    }
  } catch (e) {
    console.warn("Server draft load notice:", e);
  }

  // If user cleared this ticket on this device and server has nothing, honor cleared state
  if (localStorage.getItem(`siamraj_draft_cleared_${ticketNo}`) === "true") {
    if (!serverDraft) return false;
    localStorage.removeItem(`siamraj_draft_cleared_${ticketNo}`);
  }

  // 2. Read localStorage ONLY as offline fallback (when server has no draft or is offline)
  if (!serverDraft) {
    try {
      const localStr = localStorage.getItem(`siamraj_draft_${ticketNo}`);
      if (localStr) {
        localDraft = stripDraftBloat(JSON.parse(localStr));
      }
    } catch (le) {
      console.warn("LocalStorage read warning:", le);
    }
  }

  // 3. Server/Cloud ALWAYS wins over stale device localStorage so cross-device updates appear immediately!
  const chosenDraft = serverDraft || localDraft;

  if (chosenDraft) {
    applyDraftData(chosenDraft);
    const chosenTs = chosenDraft._updated_at || chosenDraft._submitted_at || new Date().toISOString();
    state.loadedServerUpdatedAt = chosenTs;
    state.hasUnsavedEdits = false;
    try {
      localStorage.setItem(`siamraj_draft_${ticketNo}`, JSON.stringify(chosenDraft));
      localStorage.setItem(`siamraj_draft_time_${ticketNo}`, chosenTs);
    } catch (_) {}
    return true;
  }

  state.loadedServerUpdatedAt = "";
  state.hasUnsavedEdits = false;
  return false;
}

async function reloadCurrentTicketFromCloud() {
  const ticketNo = document.getElementById("sr_request_no")?.value?.trim()
    || state.currentTicket?.TicketNo
    || "";
  if (!ticketNo || ticketNo === "DRAFT") {
    showToast("กรุณาเลือกเลข Request No. ก่อนครับ");
    return;
  }
  if (_autoSaveTimer) { clearTimeout(_autoSaveTimer); _autoSaveTimer = null; }
  if (_autoCloudSyncTimer) { clearTimeout(_autoCloudSyncTimer); _autoCloudSyncTimer = null; }
  state.hasUnsavedEdits = false;
  try {
    localStorage.removeItem(`siamraj_draft_${ticketNo}`);
    localStorage.removeItem(`siamraj_draft_time_${ticketNo}`);
    localStorage.removeItem(`siamraj_draft_cleared_${ticketNo}`);
  } catch (_) {}
  showBusyOverlay(`กำลังดึงข้อมูลล่าสุดของ ${ticketNo}`, "กำลังโหลดข้อมูลล่าสุดจากเซิร์ฟเวอร์และ Google Drive...", 40);
  try {
    await selectTicket(ticketNo);
    updateBusyOverlay("อัปเดตข้อมูลล่าสุดเรียบร้อยแล้ว!", 100);
    hideBusyOverlay();
    showToast(`ดึงข้อมูลล่าสุดของ ${ticketNo} จากคลาวด์เรียบร้อยแล้ว`);
  } catch (e) {
    hideBusyOverlay();
    showToast("เกิดข้อผิดพลาดในการดึงข้อมูล: " + e.message);
  }
}

function applyDraftData(d) {
  if (!d || typeof d !== "object") return;
  const hasExplicitInstances = Array.isArray(d.form_instances);
  if (!hasExplicitInstances) {
    d.form_instances = [];
  }

  // Auto-restore FM-EPS-45 ONLY for legacy single-form drafts without form_instances
  // Do NOT re-inject if draft explicitly had form_instances array (user may have intentionally removed it)
  if (!hasExplicitInstances) {
    const hasSatData = (d.ratings && Object.keys(d.ratings).length > 0) || 
                       (d.sat_total_score !== undefined && d.sat_total_score > 0) || 
                       (d.suggestions && d.suggestions.trim().length > 0);
    if (hasSatData && !d._instances_cleared) {
      d.form_instances.push({
        id: `inst_sat_${Date.now()}`,
        code: "FM-EPS-45",
        title: FORM_DEFS["FM-EPS-45"]?.title || "แบบประเมินความพึงพอใจลูกค้า (Customer Satisfaction)",
        num: 1,
        customLabel: "",
        data: {
          sat_customer: d.sat_customer || d.customer || "",
          sat_contact_person: d.sat_contact_person || d.contact_person || "",
          sat_contact_no: d.sat_contact_no || d.contact_no || "",
          sat_eval_date: d.sat_eval_date || d.date || "",
          ratings: d.ratings || {},
          total_score: d.sat_total_score || 0,
          max_score: 56,
          suggestions: d.suggestions || d.sat_suggestions || ""
        }
      });
    }

    // Synthesize legacy forms if form_instances is empty
    if (d.form_instances.length === 0) {
      if (d.cause || d.repairing || (d.service_subjects && d.service_subjects.length > 0) || d.pump_model) {
        d.form_instances.push({
          id: `inst_sr_${Date.now()}`,
          code: "FM-EPS-23",
          title: FORM_DEFS["FM-EPS-23"]?.title || "รายงานการบริการ (Service Report)",
          num: 1,
          customLabel: "",
          data: {
            pump_brand: d.pump_brand || "VIKING",
            pump_model: d.pump_model || "",
            serial_no: d.serial_no || "",
            cause: d.cause || "",
            repairing: d.repairing || "",
            service_subjects: d.service_subjects || []
          }
        });
      }
      if (d.visual_checklist || d.alignment || d.vibration) {
        d.form_instances.push({
          id: `inst_cr_${Date.now()}`,
          code: "FM-EPS-22",
          title: FORM_DEFS["FM-EPS-22"]?.title || "รายงานการตรวจสภาพเครื่องจักร (Check Report)",
          num: 1,
          customLabel: "",
          data: {
            visual_checklist: d.visual_checklist || [],
            alignment: d.alignment || {},
            vibration: d.vibration || {}
          }
        });
      }
      if (d.photos && d.photos.length > 0) {
        d.form_instances.push({
          id: `inst_photo_${Date.now()}`,
          code: "PHOTO_REPORT",
          title: FORM_DEFS["PHOTO_REPORT"]?.title || "รายงานภาพถ่ายประกอบ (Service Photo Report)",
          num: 1,
          customLabel: "",
          data: {
            photos: d.photos
          }
        });
      }
    }
  }

  if (d.form_instances && d.form_instances.length > 0) {
    // Backfill any root fields into instances if missing
    d.form_instances.forEach(fi => {
      if (fi.code === "FM-EPS-23") {
        if (!fi.data) fi.data = {};
        if (!fi.data.cause && d.cause) fi.data.cause = d.cause;
        if (!fi.data.repairing && d.repairing) fi.data.repairing = d.repairing;
        if (!fi.data.pump_brand && d.pump_brand) fi.data.pump_brand = d.pump_brand;
        if (!fi.data.pump_model && d.pump_model) fi.data.pump_model = d.pump_model;
        if (!fi.data.serial_no && d.serial_no) fi.data.serial_no = d.serial_no;
        if (!fi.data.service_subjects && d.service_subjects) fi.data.service_subjects = d.service_subjects;
        if (!fi.data.problem_ticks && d.problem_ticks) fi.data.problem_ticks = d.problem_ticks;
        if (!fi.data.prevention_ticks && d.prevention_ticks) fi.data.prevention_ticks = d.prevention_ticks;
        if (!fi.data.test_result && d.test_result) fi.data.test_result = d.test_result;
        if (!fi.data.test_other_detail && d.test_other_detail) fi.data.test_other_detail = d.test_other_detail;
      }
      if (fi.code === "FM-EPS-22") {
        if (!fi.data) fi.data = {};
        if (!fi.data.pump_model && d.pump_model) fi.data.pump_model = d.pump_model;
        if (!fi.data.sheet_model && d.pump_model) fi.data.sheet_model = d.pump_model;
        if (!fi.data.serial_no && d.serial_no) fi.data.serial_no = d.serial_no;
        if (!fi.data.sheet_serial && d.serial_no) fi.data.sheet_serial = d.serial_no;
        if (!fi.data.visual_checklist && d.visual_checklist) fi.data.visual_checklist = d.visual_checklist;
      }
      if (fi.code === "FM-EPS-45") {
        if (!fi.data) fi.data = {};
        if ((!fi.data.ratings || Object.keys(fi.data.ratings).length === 0) && d.ratings) {
          fi.data.ratings = d.ratings;
        }
        if (!fi.data.suggestions && d.suggestions) fi.data.suggestions = d.suggestions;
        if (!fi.data.sat_customer && (d.sat_customer || d.customer)) fi.data.sat_customer = d.sat_customer || d.customer;
        if (!fi.data.sat_contact_person && (d.sat_contact_person || d.contact_person)) fi.data.sat_contact_person = d.sat_contact_person || d.contact_person;
        if (!fi.data.sat_contact_no && (d.sat_contact_no || d.contact_no)) fi.data.sat_contact_no = d.sat_contact_no || d.contact_no;
        if (!fi.data.sat_eval_date && (d.sat_eval_date || d.date)) fi.data.sat_eval_date = d.sat_eval_date || d.date;
        if (fi.data.total_score === undefined && d.sat_total_score !== undefined) fi.data.total_score = d.sat_total_score;
      }
    });

    state.packageInstances = d.form_instances;

    // Restore saved Pump Sets (or auto-migrate legacy drafts cleanly into Pump Set 1)
    if (Array.isArray(d.pump_sets) && d.pump_sets.length > 0) {
      state.pumpSets = JSON.parse(JSON.stringify(d.pump_sets));
      state.activePumpSetId = d.active_pump_set_id || state.pumpSets[0].id;
    } else {
      state.pumpSets = [];
      state.activePumpSetId = null;
    }
    ensurePumpSetsInitialized(d);

    // Restore active instance: prefer previously active form if saved, or first form
    let targetInst = null;
    if (d.active_instance_id) {
      targetInst = state.packageInstances.find(i => i.id === d.active_instance_id);
    }
    if (!targetInst) {
      targetInst = state.packageInstances[0];
    }
    state.activeInstanceId = null;
    renderPackageTabs();
    selectPackageInstance(targetInst.id);
  }

  const isValidDraftVal = (v) => v && v !== "-" && !String(v).includes("should not") && !String(v).includes("from web");

  if (isValidDraftVal(d.customer) && document.getElementById("sr_customer")) document.getElementById("sr_customer").value = d.customer;
  if (isValidDraftVal(d.plant) && document.getElementById("sr_plant")) document.getElementById("sr_plant").value = d.plant;
  if (isValidDraftVal(d.contact_person) && document.getElementById("sr_contact_person")) document.getElementById("sr_contact_person").value = d.contact_person;
  if (isValidDraftVal(d.contact_no) && document.getElementById("sr_contact_no")) document.getElementById("sr_contact_no").value = d.contact_no;




  // Legacy top-level form field backfill ONLY when draft has NO form_instances (prevents overwriting Pump 2+ forms!)
  if (!d.form_instances || d.form_instances.length === 0) {
    if (d.cause && document.getElementById("sr_cause")) document.getElementById("sr_cause").value = d.cause;
    if (d.repairing && document.getElementById("sr_repairing")) document.getElementById("sr_repairing").value = d.repairing;
    if (d.recommendation && document.getElementById("cr_recommendation")) document.getElementById("cr_recommendation").value = d.recommendation;
  }

  if (d.tech_name || d.serviced_by) {
    const val = d.tech_name || d.serviced_by;
    syncTechField("techSignerName", val);
  }

  if ((d.cust_name || d.customer_signer_name) && document.getElementById("custSignerName")) document.getElementById("custSignerName").value = d.cust_name || d.customer_signer_name;

  if ((d.cust_position || d.customer_signer_position) && document.getElementById("custSignerPosition")) document.getElementById("custSignerPosition").value = d.cust_position || d.customer_signer_position;

  if (!d.form_instances || d.form_instances.length === 0) {
  // Equipment & Motor & Gear (Legacy single-form drafts only)

  if (d.pump_brand) {

    if (document.getElementById("sr_pump_brand")) document.getElementById("sr_pump_brand").value = d.pump_brand;

    if (document.getElementById("cr_pump_brand")) document.getElementById("cr_pump_brand").value = d.pump_brand;

  }

  if (d.pump_model) {

    if (document.getElementById("sr_pump_model")) document.getElementById("sr_pump_model").value = d.pump_model;

    if (document.getElementById("cr_sheet_model")) document.getElementById("cr_sheet_model").value = d.pump_model;

  }

  if (d.serial_no) {

    if (document.getElementById("sr_serial_no")) document.getElementById("sr_serial_no").value = d.serial_no;

    if (document.getElementById("cr_sheet_serial")) document.getElementById("cr_sheet_serial").value = d.serial_no;

  }

  if (d.pump_code) {

    if (document.getElementById("sr_pump_code")) document.getElementById("sr_pump_code").value = d.pump_code;

    if (document.getElementById("cr_sheet_code")) document.getElementById("cr_sheet_code").value = d.pump_code;

  }

  if (d.motor_brand) {

    if (document.getElementById("sr_motor_brand")) document.getElementById("sr_motor_brand").value = d.motor_brand;

    if (document.getElementById("cr_motor_brand")) document.getElementById("cr_motor_brand").value = d.motor_brand;

  }

  if (d.motor_kw) {

    if (document.getElementById("sr_motor_kw")) document.getElementById("sr_motor_kw").value = d.motor_kw;

    if (document.getElementById("cr_motor_kw")) document.getElementById("cr_motor_kw").value = d.motor_kw;

  }

  if (d.motor_rpm) {

    if (document.getElementById("sr_motor_rpm")) document.getElementById("sr_motor_rpm").value = d.motor_rpm;

    if (document.getElementById("cr_motor_rpm")) document.getElementById("cr_motor_rpm").value = d.motor_rpm;

  }

  if (d.motor_max_amp) {

    if (document.getElementById("sr_motor_max_amp")) document.getElementById("sr_motor_max_amp").value = d.motor_max_amp;

    if (document.getElementById("cr_motor_max_amp")) document.getElementById("cr_motor_max_amp").value = d.motor_max_amp;

  }

  if (d.gear_brand) {

    if (document.getElementById("sr_gear_brand")) document.getElementById("sr_gear_brand").value = d.gear_brand;

    if (document.getElementById("cr_gear_brand")) document.getElementById("cr_gear_brand").value = d.gear_brand;

  }

  if (d.gear_ratio) {

    if (document.getElementById("sr_gear_ratio")) document.getElementById("sr_gear_ratio").value = d.gear_ratio;

    if (document.getElementById("cr_gear_ratio")) document.getElementById("cr_gear_ratio").value = d.gear_ratio;

  }

  if (d.gear_model) {

    if (document.getElementById("sr_gear_model")) document.getElementById("sr_gear_model").value = d.gear_model;

    if (document.getElementById("cr_gear_model")) document.getElementById("cr_gear_model").value = d.gear_model;

  }

  if (d.gear_serial) {

    if (document.getElementById("sr_gear_serial")) document.getElementById("sr_gear_serial").value = d.gear_serial;

    if (document.getElementById("cr_gear_serial")) document.getElementById("cr_gear_serial").value = d.gear_serial;

  }



  // FM-EPS-23: Service Subjects

  if (d.service_subjects && Array.isArray(d.service_subjects)) {

    document.querySelectorAll('input[name="sr_subject"]').forEach(el => {

      el.checked = d.service_subjects.includes(el.value);

    });

  }

  if (d.subject_other) document.getElementById("sr_subject_other").value = d.subject_other;



  // FM-EPS-23: Problems & Symptoms

  if (d.problem_ticks && Array.isArray(d.problem_ticks)) {

    document.querySelectorAll('input[name="sr_problem"]').forEach(el => {

      el.checked = d.problem_ticks.includes(el.value);

    });

  }

  if (d.problem_pump && document.getElementById("sr_problem_pump")) document.getElementById("sr_problem_pump").value = d.problem_pump;
  if (d.problem_motor && document.getElementById("sr_problem_motor")) document.getElementById("sr_problem_motor").value = d.problem_motor;
  if (d.problem_coupling && document.getElementById("sr_problem_coupling")) document.getElementById("sr_problem_coupling").value = d.problem_coupling;
  if (d.problem_etc && document.getElementById("sr_problem_etc")) document.getElementById("sr_problem_etc").value = d.problem_etc;



  // FM-EPS-23: Cause & Ref

  if (d.cause) document.getElementById("sr_cause").value = d.cause;

  if (d.cause_ref_check !== undefined) document.getElementById("sr_cause_ref_check").checked = d.cause_ref_check;

  if (d.cause_ref) document.getElementById("sr_cause_ref").value = d.cause_ref;



  // FM-EPS-23: Repairing & Ref

  if (d.repairing) document.getElementById("sr_repairing").value = d.repairing;

  if (d.repairing_ref_check !== undefined) document.getElementById("sr_repairing_ref_check").checked = d.repairing_ref_check;

  if (d.repairing_ref) document.getElementById("sr_repairing_ref").value = d.repairing_ref;



  // FM-EPS-23: Prevention & Ref

  if (d.prevention_ticks && Array.isArray(d.prevention_ticks)) {

    document.querySelectorAll('input[name="sr_prev"]').forEach(el => {

      el.checked = d.prevention_ticks.includes(el.value);

    });

  }

  if (d.prevention_other) document.getElementById("sr_prevention_other").value = d.prevention_other;

  if (d.prev_ref_check !== undefined) document.getElementById("sr_prev_ref_check").checked = d.prev_ref_check;

  if (d.prev_ref) document.getElementById("sr_prev_ref").value = d.prev_ref;



  // FM-EPS-23: Test Result & Ref

  if (d.test_result) {

    const r = document.querySelector(`input[name="sr_test_result"][value="${d.test_result}"]`);

    if (r) r.checked = true;

  }

  if (d.test_run_detail) document.getElementById("sr_test_run_detail").value = d.test_run_detail;

  if (d.no_test_run_detail) document.getElementById("sr_no_test_run_detail").value = d.no_test_run_detail;

  if (d.service_again_detail) document.getElementById("sr_service_again_detail").value = d.service_again_detail;

  if (d.return_shop_detail) document.getElementById("sr_return_shop_detail").value = d.return_shop_detail;

  if (d.test_other_detail) document.getElementById("sr_test_other_detail").value = d.test_other_detail;

  if (d.test_ref_check !== undefined) document.getElementById("sr_test_ref_check").checked = d.test_ref_check;

  if (d.test_ref) document.getElementById("sr_test_ref").value = d.test_ref;



  // FM-EPS-23: Signatures & Timing (Legacy single-form drafts only)
  if (d.serviced_date && document.getElementById("sr_serviced_date")) document.getElementById("sr_serviced_date").value = d.serviced_date;
  if (d.time_start && document.getElementById("sr_time_start")) document.getElementById("sr_time_start").value = d.time_start;
  if (d.time_finished && document.getElementById("sr_time_finished")) document.getElementById("sr_time_finished").value = d.time_finished;
  } // end legacy top-level backfill
  if (d.customer_sign_date && document.getElementById("cust_sign_date")) document.getElementById("cust_sign_date").value = d.customer_sign_date;

  // Restore Customer Digital Signature only (Technician uses name only, no signature pad)
  state.savedTechSign = "";
  state.savedTechPoints = null;
  const loadedCustSign = d.sign_customer || d.signature_customer || d.sig_customer || "";
  const loadedCustPoints = d.sign_customer_points || null;

  if (loadedCustSign || loadedCustPoints) {
    state.savedCustSign = loadedCustSign;
    state.savedCustPoints = loadedCustPoints;
    setTimeout(() => restoreSignatureToPad("cust"), 100);
    setTimeout(() => restoreSignatureToPad("cust"), 350);
  }



  // Visual Checklist

  if (d.visual_checklist && Array.isArray(d.visual_checklist)) {

    d.visual_checklist.forEach((item, idx) => {
      const radios = document.querySelectorAll(`input[name="vis_check_${idx}"]`);
      radios.forEach(r => {
        if (item.status && r.value === item.status) {
          r.checked = true;
          r.dataset.wasChecked = "true";
        } else {
          r.checked = false;
          r.dataset.wasChecked = "false";
        }
      });

      if (item.remark) {

        const remEl = document.getElementById(`vis_rem_${idx}`);

        if (remEl) remEl.value = item.remark;

      }

      if (item.note) {

        const noteEl = document.getElementById(`vis_note_${idx}`);

        if (noteEl) noteEl.value = item.note;

      }

    });

  }



  // Alignment

  if (d.alignment) {

    const al = d.alignment;

    if (al.sv_gauge) document.getElementById("al_sv_gauge").value = al.sv_gauge;

    if (al.note) document.getElementById("al_note").value = al.note;

    if (al.check_dbse && document.getElementById("al_c_dbse")) document.getElementById("al_c_dbse").value = al.check_dbse;

    if (al.reset_dbse && document.getElementById("al_r_dbse")) document.getElementById("al_r_dbse").value = al.reset_dbse;

    ['0', '90', '180', '270'].forEach(deg => {

      if (al.check_radial && al.check_radial[deg]) document.getElementById(`al_c_r_${deg}`).value = al.check_radial[deg];

      if (al.check_x && al.check_x[deg]) document.getElementById(`al_c_x_${deg}`).value = al.check_x[deg];

      if (al.reset_radial && al.reset_radial[deg]) document.getElementById(`al_r_r_${deg}`).value = al.reset_radial[deg];

      if (al.reset_x && al.reset_x[deg]) document.getElementById(`al_r_x_${deg}`).value = al.reset_x[deg];

    });

  }



  // Vibration

  if (d.vibration) {

    const vb = d.vibration;

    if (vb.meter_sv) document.getElementById("vb_meter_sv").value = vb.meter_sv;

    if (vb.thermometer_sv) document.getElementById("vb_thermometer_sv").value = vb.thermometer_sv;

    ['pump', 'motor', 'gear'].forEach(m => {

      const pfx = m[0];

      const mData = vb[m] || {};

      ['dh', 'dv', 'da', 'nh', 'nv', 'na', 't_de', 't_nde'].forEach(k => {

        const el = document.getElementById(`vb_${pfx}_${k.replace('_', '')}`);

        if (el && mData[k]) el.value = mData[k];

      });

    });

  }



  // Operation

  if (d.operation) {

    const op = d.operation;

    if (op.ins_u) document.getElementById("op_ins_u").value = op.ins_u;

    if (op.ins_v) document.getElementById("op_ins_v").value = op.ins_v;

    if (op.ins_w) document.getElementById("op_ins_w").value = op.ins_w;

    if (op.cur_u) document.getElementById("op_cur_u").value = op.cur_u;

    if (op.cur_v) document.getElementById("op_cur_v").value = op.cur_v;

    if (op.cur_w) document.getElementById("op_cur_w").value = op.cur_w;

    if (op.vol_uv) document.getElementById("op_vol_uv").value = op.vol_uv;

    if (op.vol_uw) document.getElementById("op_vol_uw").value = op.vol_uw;

    if (op.vol_vw) document.getElementById("op_vol_vw").value = op.vol_vw;

    if (op.speed) document.getElementById("op_speed").value = op.speed;

  }



  if (d.parts && Array.isArray(d.parts)) {

    state.parts = d.parts;

    renderPartsTable();

  }



  // FM-EPS-31: Inspection Report

  if (d.measuring_with && document.getElementById("insp_measuring_with")) document.getElementById("insp_measuring_with").value = d.measuring_with;

  if (d.tech_incoming_name) {
    if (typeof syncTechField === "function") syncTechField("insp_tech_incoming", d.tech_incoming_name);
    else if (document.getElementById("insp_tech_incoming")) document.getElementById("insp_tech_incoming").value = d.tech_incoming_name;
  }
  if (d.tech_final_name) {
    if (typeof syncTechField === "function") syncTechField("insp_tech_final", d.tech_final_name);
    else if (document.getElementById("insp_tech_final")) document.getElementById("insp_tech_final").value = d.tech_final_name;
  }

  if (d.approve_incoming_name) {
    if (typeof syncTechField === "function") syncTechField("insp_approve_incoming", d.approve_incoming_name);
    else if (document.getElementById("insp_approve_incoming")) document.getElementById("insp_approve_incoming").value = d.approve_incoming_name;
  }

  if (d.approve_final_name) {
    if (typeof syncTechField === "function") syncTechField("insp_approve_final", d.approve_final_name);
    else if (document.getElementById("insp_approve_final")) document.getElementById("insp_approve_final").value = d.approve_final_name;
  }



  if (d.measurements && Array.isArray(d.measurements)) {

    d.measurements.forEach((m, idx) => {

      if (document.getElementById(`insp_in_a_${idx}`)) document.getElementById(`insp_in_a_${idx}`).value = m.in_a || "";

      if (document.getElementById(`insp_in_b_${idx}`)) document.getElementById(`insp_in_b_${idx}`).value = m.in_b || "";

      if (document.getElementById(`insp_fi_a_${idx}`)) document.getElementById(`insp_fi_a_${idx}`).value = (m.final_a !== undefined && m.final_a !== "-") ? m.final_a : (m.fi_a || "");

      if (document.getElementById(`insp_fi_b_${idx}`)) document.getElementById(`insp_fi_b_${idx}`).value = (m.final_b !== undefined && m.final_b !== "-") ? m.final_b : (m.fi_b || "");

      if (document.getElementById(`insp_rem_${idx}`)) document.getElementById(`insp_rem_${idx}`).value = m.remark || "";

      evaluateInspectionRow(idx);

    });

  }



  // FM-EPS-25: Spare Parts Fields

  if (d.parts_job_no && document.getElementById("parts_job_no")) document.getElementById("parts_job_no").value = d.parts_job_no;

  if (d.parts_io_no && document.getElementById("parts_io_no")) document.getElementById("parts_io_no").value = d.parts_io_no;

  if (d.parts_customer && document.getElementById("parts_customer")) document.getElementById("parts_customer").value = d.parts_customer;

  if (d.parts_plant && document.getElementById("parts_plant")) document.getElementById("parts_plant").value = d.parts_plant;

  if (d.parts_contact_person && document.getElementById("parts_contact_person")) document.getElementById("parts_contact_person").value = d.parts_contact_person;

  if (d.parts_contact_no && document.getElementById("parts_contact_no")) document.getElementById("parts_contact_no").value = d.parts_contact_no;

  if (d.parts_sheet_date && document.getElementById("parts_sheet_date")) document.getElementById("parts_sheet_date").value = d.parts_sheet_date;

  if (d.parts_sheet_model && document.getElementById("parts_sheet_model")) document.getElementById("parts_sheet_model").value = d.parts_sheet_model;

  if (d.parts_sheet_serial && document.getElementById("parts_sheet_serial")) document.getElementById("parts_sheet_serial").value = d.parts_sheet_serial;

  if (d.parts_sheet_code && document.getElementById("parts_sheet_code")) document.getElementById("parts_sheet_code").value = d.parts_sheet_code;

  if (d.sale_name && document.getElementById("parts_sale_name")) document.getElementById("parts_sale_name").value = d.sale_name;

  if (d.receiver_name) {
    if (typeof syncTechField === "function") syncTechField("parts_receiver_name", d.receiver_name);
    else if (document.getElementById("parts_receiver_name")) document.getElementById("parts_receiver_name").value = d.receiver_name;
  }

  if (d.receive_date && document.getElementById("parts_receive_date")) document.getElementById("parts_receive_date").value = d.receive_date;

  if (d.due_date && document.getElementById("parts_due_date")) document.getElementById("parts_due_date").value = d.due_date;

  if (d.delivery_date && document.getElementById("parts_delivery_date")) document.getElementById("parts_delivery_date").value = d.delivery_date;

  if (d.test_pump_note && document.getElementById("parts_test_pump_note")) document.getElementById("parts_test_pump_note").value = d.test_pump_note;

}



// =============================================================================

// PHOTO DROPZONE & GALLERY

// =============================================================================

async function compressImageFile(file, maxDimension = 1600, quality = 0.82) {
  if (!file) return file;
  const fname = (file.name || "").toLowerCase();
  const isHeic = fname.endsWith(".heic") || fname.endsWith(".heif") || (file.type || "").toLowerCase().includes("heic") || (file.type || "").toLowerCase().includes("heif");
  if (isHeic) {
    // Let backend convert iPhone HEIC/HEIF -> optimized JPEG via pillow-heif
    return file;
  }
  if (!file.type || !file.type.startsWith("image/") || file.size < 350 * 1024) {
    return file;
  }
  return new Promise((resolve) => {
    let resolved = false;
    const safeResolve = (res) => {
      if (!resolved) {
        resolved = true;
        resolve(res);
      }
    };
    // 4-second timeout safeguard for high-res mobile camera capture
    const timer = setTimeout(() => {
      console.warn("Image compression timeout - using original file");
      safeResolve(file);
    }, 4000);

    try {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const img = new Image();
          img.onload = () => {
            try {
              let width = img.width;
              let height = img.height;
              if (!width || !height) {
                clearTimeout(timer);
                return safeResolve(file);
              }
              if (width > maxDimension || height > maxDimension) {
                if (width > height) {
                  height = Math.round((height * maxDimension) / width);
                  width = maxDimension;
                } else {
                  width = Math.round((width * maxDimension) / height);
                  height = maxDimension;
                }
              }
              const canvas = document.createElement("canvas");
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext("2d");
              if (!ctx) {
                clearTimeout(timer);
                return safeResolve(file);
              }
              ctx.drawImage(img, 0, 0, width, height);
              canvas.toBlob(
                (blob) => {
                  clearTimeout(timer);
                  if (blob && blob.size < file.size) {
                    try {
                      const compFile = new File([blob], file.name ? file.name.replace(/\.[^.]+$/, ".jpg") : "photo.jpg", {
                        type: "image/jpeg",
                        lastModified: Date.now()
                      });
                      safeResolve(compFile);
                    } catch (fe) {
                      blob.name = file.name || "photo.jpg";
                      safeResolve(blob);
                    }
                  } else {
                    safeResolve(file);
                  }
                },
                "image/jpeg",
                quality
              );
            } catch (err) {
              clearTimeout(timer);
              safeResolve(file);
            }
          };
          img.onerror = () => {
            clearTimeout(timer);
            safeResolve(file);
          };
          img.src = e.target.result;
        } catch (err2) {
          clearTimeout(timer);
          safeResolve(file);
        }
      };
      reader.onerror = () => {
        clearTimeout(timer);
        safeResolve(file);
      };
      reader.readAsDataURL(file);
    } catch (e) {
      clearTimeout(timer);
      safeResolve(file);
    }
  });
}

function setupPhotoDropzone() {
  const dropZone = document.getElementById("dropZone");
  const fileInput = document.getElementById("filePhotoInput");
  const cameraInput = document.getElementById("cameraPhotoInput");

  // 1. Android / Mobile Live Camera Capture listener
  if (cameraInput) {
    cameraInput.addEventListener("change", async () => {
      if (cameraInput.files && cameraInput.files.length > 0) {
        await handlePhotoUpload(cameraInput.files);
        // Reset so subsequent snaps with camera trigger change cleanly
        cameraInput.value = "";
      }
    });
  }

  // 2. Multi-image Gallery Picker listener
  if (fileInput) {
    fileInput.addEventListener("change", async () => {
      if (fileInput.files && fileInput.files.length > 0) {
        await handlePhotoUpload(fileInput.files);
        fileInput.value = "";
      }
    });
  }

  // 3. Desktop Drag & Drop Zone
  if (dropZone) {
    dropZone.addEventListener("click", () => {
      if (fileInput) fileInput.click();
    });

    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropZone.classList.add("border-purple-600", "bg-purple-100/50");
    });

    dropZone.addEventListener("dragleave", () => {
      dropZone.classList.remove("border-purple-600", "bg-purple-100/50");
    });

    dropZone.addEventListener("drop", async (e) => {
      e.preventDefault();
      dropZone.classList.remove("border-purple-600", "bg-purple-100/50");
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        await handlePhotoUpload(e.dataTransfer.files);
      }
    });
  }
}

async function handlePhotoUpload(files) {
  if (!files || files.length === 0) return;

  // Use real Request No. / Ticket No. for photo storage folder (never photo_job label text)
  let ticketNo = document.getElementById("sr_request_no")?.value?.trim()
    || (state.currentTicket && (state.currentTicket.RequestNo || state.currentTicket.TicketNo))
    || document.getElementById("heroRequestInput")?.value?.trim()
    || document.getElementById("bannerTicketNo")?.textContent.replace(/[^0-9a-zA-Z]/g, "").trim()
    || "";

  if (!ticketNo) {
    ticketNo = prompt("กรุณาระบุเลขที่ Request No. สำหรับรูปภาพนี้:", "DRAFT") || "DRAFT";
    ticketNo = ticketNo.trim() || "DRAFT";
  }

  const category = document.getElementById("photoCategory")?.value || "ทั่วไป / ก่อนทำ";
  const caption = document.getElementById("photoCaption")?.value || "";

  showToast(`กำลังประมวลผลและอัปโหลดรูปภาพ ${files.length} รูป...`);

  if (!state.activePhotoReportPhotos) {
    state.activePhotoReportPhotos = [];
  }

  const activePsForUpload = getActivePumpSet();
  const targetCoverId = activePsForUpload ? activePsForUpload.id : "pump_1";

  // Ensure a PHOTO_REPORT instance exists for THIS active Pump Set BEFORE pushing photos
  let activePhotoInst = state.packageInstances.find(i => i.id === state.activeInstanceId && i.code === "PHOTO_REPORT");
  if (!activePhotoInst) {
    activePhotoInst = state.packageInstances.find(i => i.code === "PHOTO_REPORT" && i.pumpSetId === targetCoverId);
  }
  if (!activePhotoInst) {
    addFormToPackage("PHOTO_REPORT");
    activePhotoInst = state.packageInstances.find(i => i.code === "PHOTO_REPORT" && i.pumpSetId === targetCoverId);
  }
  if (activePhotoInst && state.activeInstanceId !== activePhotoInst.id) {
    selectPackageInstance(activePhotoInst.id);
  }

  for (let file of files) {
    let fileToUpload = file;
    try {
      fileToUpload = await compressImageFile(file);
    } catch (ce) {
      console.warn("Client compression warning:", ce);
    }

    // Capture base64 / dataUrl backup for standard browser-renderable images (skip raw HEIC since backend converts to JPEG)
    const upName = (fileToUpload.name || "").toLowerCase();
    const isHeicFile = upName.endsWith(".heic") || upName.endsWith(".heif") || (fileToUpload.type || "").toLowerCase().includes("heic") || (fileToUpload.type || "").toLowerCase().includes("heif");
    let dataUrlBackup = "";
    if (!isHeicFile) {
      try {
        dataUrlBackup = await new Promise((res) => {
          const fr = new FileReader();
          fr.onload = (ev) => res(ev.target.result);
          fr.onerror = () => res("");
          fr.readAsDataURL(fileToUpload);
        });
      } catch (_) {}
    }

    const formData = new FormData();
    formData.append("ticket_no", ticketNo);
    formData.append("cover_id", targetCoverId);
    formData.append("category", category);
    formData.append("caption", caption);
    formData.append("file", fileToUpload);

    try {
      const res = await fetch("/api/photos/upload", {
        method: "POST",
        body: formData
      });
      if (res.ok) {
        const data = await res.json();
        if (data.photo) {
          data.photo.cover_id = data.photo.cover_id || targetCoverId;
          if (!data.photo.base64 && dataUrlBackup) {
            data.photo.data_url = dataUrlBackup;
            data.photo.base64 = dataUrlBackup;
          }
          state.activePhotoReportPhotos.push(data.photo);
        }
      } else {
        console.error("[PhotoUpload] Server returned HTTP", res.status);
        showToast(`⚠️ อัปโหลดรูปขึ้นเซิร์ฟเวอร์ไม่สำเร็จ (HTTP ${res.status}) กรุณาลองอัปโหลดใหม่อีกครั้ง`, "error");
        const objectUrl = URL.createObjectURL(fileToUpload);
        state.activePhotoReportPhotos.push({
          id: "local_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
          cover_id: targetCoverId,
          filename: file.name || "photo.jpg",
          category: category,
          caption: caption,
          url: objectUrl,
          data_url: dataUrlBackup,
          base64: dataUrlBackup
        });
      }
    } catch (e) {
      console.error(e);
      showToast("⚠️ เชื่อมต่อเซิร์ฟเวอร์อัปโหลดรูปไม่สำเร็จ กรุณาลองใหม่อีกครั้ง", "error");
      const objectUrl = URL.createObjectURL(fileToUpload);
      state.activePhotoReportPhotos.push({
        id: "local_" + Date.now() + "_" + Math.random().toString(36).substr(2, 5),
        cover_id: targetCoverId,
        filename: file.name || "photo.jpg",
        category: category,
        caption: caption,
        url: objectUrl,
        data_url: dataUrlBackup,
        base64: dataUrlBackup
      });
    }
  }

  // Sync strictly into ONLY the target Pump Set's PHOTO_REPORT instance (isolated per Pump Set)
  if (activePhotoInst) {
    if (!activePhotoInst.data) activePhotoInst.data = {};
    activePhotoInst.data.cover_id = targetCoverId;
    activePhotoInst.data.photos = JSON.parse(JSON.stringify(state.activePhotoReportPhotos));
  }

  // Jump automatically to the page containing the newly uploaded photo(s) unless user is in "all" view
  if (state.activePhotoPageView !== "all" && state.activePhotoReportPhotos.length > 0) {
    state.activePhotoPageView = Math.max(0, Math.ceil(state.activePhotoReportPhotos.length / 4) - 1);
  }

  renderPhotoGallery();
  if (typeof syncDraftAfterFormChange === "function") syncDraftAfterFormChange();
  else if (typeof scheduleAutoSaveDraft === "function") scheduleAutoSaveDraft();
  showToast(`อัปโหลดรูปภาพเข้าชุด ${activePsForUpload?.label || "ปั๊มตัวที่ 1"} และบันทึกขึ้นคลาวด์เรียบร้อยแล้ว`);
}

let _cloudPhotoSyncTimer = null;
function scheduleCloudPhotoSync() {
  if (_cloudPhotoSyncTimer) clearTimeout(_cloudPhotoSyncTimer);
  _cloudPhotoSyncTimer = setTimeout(() => {
    try {
      const ticketNo = document.getElementById("sr_request_no")?.value?.trim()
        || state.currentTicket?.TicketNo
        || "";
      if (!ticketNo || ticketNo === "DRAFT") return;

      // Aggregate all photos across all Pump Sets' PHOTO_REPORT instances
      const allPhotos = [];
      const seen = new Set();
      (state.packageInstances || []).forEach(inst => {
        if (inst.code !== "PHOTO_REPORT") return;
        const psId = getPhotoSetKey(inst);
        const list = (inst.id === state.activeInstanceId)
          ? (state.activePhotoReportPhotos || [])
          : (inst.data?.photos || []);
        list.forEach(p => {
          if (!p) return;
          const key = p.id || p.filename;
          if (key && seen.has(key)) return;
          if (key) seen.add(key);
          const { base64, data_url, dataUrl, ...clean } = p;
          clean.cover_id = clean.cover_id || psId;
          allPhotos.push(clean);
        });
      });

      const activeInst = state.packageInstances?.find(i => i.id === state.activeInstanceId);
      const recText = activeInst?.data?.recommended || document.getElementById("photo_recommended")?.value || "";

      fetch(`/api/photos/${encodeURIComponent(ticketNo)}/update_meta`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          photos: allPhotos,
          recommended: recText,
          customer: document.getElementById("sr_customer")?.value?.trim() || ""
        })
      }).catch(() => {});

      // Route draft persistence through single unified debounced cloud auto-sync (avoid double /save-draft calls!)
      state.hasUnsavedEdits = true;
      if (typeof scheduleAutoSaveDraft === "function") {
        scheduleAutoSaveDraft();
      }
    } catch (e) {
      console.warn("scheduleCloudPhotoSync notice:", e);
    }
  }, 2000);
}

async function loadTicketPhotos(ticketNo) {
  if (!ticketNo) return;
  try {
    const res = await fetch(`/api/photos/${encodeURIComponent(ticketNo)}?_t=${Date.now()}`, { cache: "no-store" });
    let serverPhotos = [];
    if (res.ok) {
      serverPhotos = await res.json();
    }
    state.photos = Array.isArray(serverPhotos) ? serverPhotos : [];
    ensurePumpSetsInitialized();

    const firstPsId = (state.pumpSets && state.pumpSets[0]) ? state.pumpSets[0].id : "pump_1";
    let recoveredNewForm = false;
    let mergedMissingCount = 0;

    // 1. Auto-recover PHOTO_REPORT instance(s) if photos exist in Google Drive but aren't in draft yet
    if (state.photos.length > 0) {
      const photosByPs = {};
      state.photos.forEach(p => {
        if (!p) return;
        const rawCid = (p.cover_id || "").trim();
        const targetPsId = (!rawCid || rawCid === "cover_1" || rawCid === "pump_1") ? firstPsId : rawCid;
        if (!photosByPs[targetPsId]) photosByPs[targetPsId] = [];
        photosByPs[targetPsId].push(p);
      });

      Object.keys(photosByPs).forEach(psId => {
        // Ensure target Pump Set exists
        let psObj = state.pumpSets.find(ps => ps.id === psId);
        if (!psObj) {
          const mNum = psId.match(/(\d+)$/);
          const nextNum = mNum ? parseInt(mNum[1], 10) : (state.pumpSets.length + 1);
          psObj = createDefaultPumpSet(nextNum, { id: psId });
          state.pumpSets.push(psObj);
        }

        let photoInst = state.packageInstances.find(i => i.code === "PHOTO_REPORT" && i.pumpSetId === psId);
        if (!photoInst) {
          const todayIso = new Date().toISOString().split("T")[0];
          const custVal = document.getElementById("sr_customer")?.value?.trim() || (state.currentTicket?.Customer || "").trim() || "-";
          const plantVal = document.getElementById("sr_plant")?.value?.trim() || (state.currentTicket?.Site || "").trim() || "-";
          const def = FORM_DEFS["PHOTO_REPORT"] || { title: "Photo Report" };
          photoInst = {
            id: "inst_photo_rec_" + Date.now() + "_" + Math.floor(Math.random() * 1000),
            code: "PHOTO_REPORT",
            title: def.title,
            num: state.packageInstances.filter(i => i.code === "PHOTO_REPORT").length + 1,
            pumpSetId: psId,
            customLabel: psObj.label,
            data: {
              customer: custVal,
              plant: plantVal,
              job: "",
              date: typeof formatIsoToDmy === "function" ? formatIsoToDmy(todayIso) : todayIso,
              date_dmy: typeof formatIsoToDmy === "function" ? formatIsoToDmy(todayIso) : todayIso,
              reported_by: "",
              recommended: "",
              cover_id: psId,
              photos: JSON.parse(JSON.stringify(photosByPs[psId]))
            }
          };
          applyPumpProfileToInstanceData(photoInst, psObj);
          state.packageInstances.push(photoInst);
          recoveredNewForm = true;
          mergedMissingCount += photosByPs[psId].length;
        }
      });
    }

    // 2. Reconcile & smart-merge Drive photos into every PHOTO_REPORT instance (isolated per Pump Set)
    state.packageInstances.forEach(inst => {
      if (inst.code !== "PHOTO_REPORT") return;
      if (!inst.data) inst.data = {};
      const psId = getPhotoSetKey(inst);
      const matched = filterPhotosForPumpSet(state.photos, psId);
      if ((!inst.data.photos || inst.data.photos.length === 0) && matched.length > 0) {
        inst.data.photos = JSON.parse(JSON.stringify(matched));
        mergedMissingCount += matched.length;
      } else if (Array.isArray(inst.data.photos) && matched.length > 0) {
        const existingKeys = new Set();
        inst.data.photos.forEach(lp => {
          if (lp.id) existingKeys.add(lp.id);
          if (lp.filename) existingKeys.add(lp.filename);
          const sp = matched.find(s => (lp.id && s.id === lp.id) || (lp.filename && s.filename === lp.filename));
          if (sp) {
            if (!lp.url && sp.url) lp.url = sp.url;
            if (!lp.cover_id) lp.cover_id = sp.cover_id || psId;
            if ((!lp.caption || lp.caption === "") && sp.caption) lp.caption = sp.caption;
            delete lp.base64;
            delete lp.data_url;
          }
        });
        // Append any photos present in Google Drive that are missing from this draft
        matched.forEach(sp => {
          const hasId = sp.id && existingKeys.has(sp.id);
          const hasFn = sp.filename && existingKeys.has(sp.filename);
          if (!hasId && !hasFn) {
            inst.data.photos.push(JSON.parse(JSON.stringify(sp)));
            mergedMissingCount++;
          }
        });
      }
    });

    if (recoveredNewForm || mergedMissingCount > 0) {
      renderPackageTabs();
      if (!state.activeInstanceId) {
        const firstPhotoInst = state.packageInstances.find(i => i.code === "PHOTO_REPORT");
        if (firstPhotoInst) selectPackageInstance(firstPhotoInst.id);
      }
    }

    const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
    if (activeInst && activeInst.code === "PHOTO_REPORT") {
      state.activePhotoReportPhotos = Array.isArray(activeInst.data?.photos)
        ? JSON.parse(JSON.stringify(activeInst.data.photos))
        : [];
    }

    renderPhotoGallery();

    if (recoveredNewForm) {
      showToast(`กู้คืน Photo Report จาก Google Drive กลับมาให้อัตโนมัติแล้ว (${mergedMissingCount} รูป)`);
    } else if (mergedMissingCount > 0) {
      showToast(`ดึงรูปภาพเพิ่มเติมจาก Google Drive เข้ามาซิงค์แล้ว (+${mergedMissingCount} รูป)`);
    }
  } catch (e) {
    console.error(e);
  }
}



function selectPhotoGalleryPage(pageKey) {
  state.activePhotoPageView = pageKey;
  renderPhotoGallery();
}

function renderPhotoGallery() {
  const gallery = document.getElementById("photoGallery");
  if (!gallery) return;

  const photos = state.activePhotoReportPhotos || [];
  const countEl = document.getElementById("photoCount");
  if (countEl) countEl.innerText = photos.length;

  if (photos.length === 0) {
    state.activePhotoPageView = 0;
    gallery.innerHTML = `
      <div class="py-12 text-center text-xs text-slate-400 bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
        <i data-lucide="image" class="w-8 h-8 text-slate-300 mx-auto mb-2"></i>
        <p class="font-medium text-slate-600">ยังไม่มีรูปภาพในใบงานนี้</p>
        <p class="text-[11px] text-slate-400 mt-0.5">(ถ่ายภาพหรือลากรูปภาพใส่กล่องด้านบนเพื่ออัปโหลด)</p>
      </div>`;
    initIcons();
    return;
  }

  const activeInst = state.packageInstances?.find(i => i.id === state.activeInstanceId);
  const pageRecs = (activeInst && activeInst.data && activeInst.data.page_recommendations) ? activeInst.data.page_recommendations : {};
  if (activeInst && activeInst.data && activeInst.data.recommended && !pageRecs["0"]) {
    pageRecs["0"] = activeInst.data.recommended;
  }

  const photosPerPage = 4;
  const numPages = Math.max(1, Math.ceil(photos.length / photosPerPage));

  // Normalize active page selection (0..numPages-1 or "all")
  if (state.activePhotoPageView === undefined || state.activePhotoPageView === null) {
    state.activePhotoPageView = 0;
  }
  if (state.activePhotoPageView !== "all") {
    const pv = Number(state.activePhotoPageView);
    if (isNaN(pv) || pv < 0) state.activePhotoPageView = 0;
    else if (pv >= numPages) state.activePhotoPageView = numPages - 1;
  }
  const activeView = state.activePhotoPageView;

  // Compact Page Tabs Bar when there are 2+ pages so users never get lost scrolling 10-20+ photos
  let html = "";
  if (numPages > 1) {
    const tabBtns = [];
    for (let p = 0; p < numPages; p++) {
      const sNum = p * photosPerPage + 1;
      const eNum = Math.min((p + 1) * photosPerPage, photos.length);
      const isAct = activeView === p;
      tabBtns.push(`
        <button type="button" onclick="selectPhotoGalleryPage(${p})" class="px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 whitespace-nowrap flex items-center space-x-1.5 ${isAct ? 'bg-amber-600 text-white shadow-sm ring-2 ring-amber-300' : 'bg-white hover:bg-amber-50 text-slate-700 border border-slate-200'}">
          <span>แผ่นที่ ${p + 1}</span>
          <span class="text-[10px] ${isAct ? 'bg-amber-700/70 text-amber-50' : 'bg-slate-100 text-slate-500'} px-1.5 py-0.5 rounded-full">รูป ${sNum}-${eNum}</span>
        </button>
      `);
    }
    const isAllAct = activeView === "all";
    tabBtns.push(`
      <button type="button" onclick="selectPhotoGalleryPage('all')" class="px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 whitespace-nowrap ${isAllAct ? 'bg-slate-800 text-white shadow-sm' : 'bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200'}">
        ดูทั้งหมด (${photos.length} รูป)
      </button>
    `);
    html += `
      <div class="mb-3 p-2 bg-amber-50/70 border border-amber-200/80 rounded-2xl flex items-center gap-1.5 overflow-x-auto touch-scroll scrollbar-none">
        ${tabBtns.join("")}
      </div>
    `;
  }

  for (let pIdx = 0; pIdx < numPages; pIdx++) {
    if (activeView !== "all" && activeView !== pIdx) continue;
    const chunk = photos.slice(pIdx * photosPerPage, (pIdx + 1) * photosPerPage);
    const startNum = pIdx * photosPerPage + 1;
    const endNum = Math.min((pIdx + 1) * photosPerPage, photos.length);
    const recVal = pageRecs[String(pIdx)] || (pIdx === 0 ? (activeInst?.data?.recommended || document.getElementById("photo_recommended")?.value || "") : "");

    const chunkHtml = chunk.map((p, cIdx) => {
      const globalIdx = pIdx * photosPerPage + cIdx;
      const isFirst = globalIdx === 0;
      const isLast = globalIdx === photos.length - 1;
      return `
        <div class="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-sm flex flex-row sm:flex-col group hover:border-purple-400 transition">
          <div class="w-32 sm:w-full h-auto sm:h-40 aspect-[4/3] bg-slate-200/80 relative overflow-hidden flex items-center justify-center shrink-0">
            <img src="${p.url || (p.data_url && p.data_url.startsWith('data:') ? p.data_url : '')}" alt="${p.caption || ''}" class="w-full h-full object-contain">
            <span class="hidden sm:inline-block absolute top-2 left-2 bg-slate-900/75 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full backdrop-blur-xs">
              ${p.category || 'ทั่วไป'}
            </span>
            <div class="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 flex items-center space-x-1 opacity-95 sm:opacity-85 sm:group-hover:opacity-100 transition">
              <button type="button" onclick="triggerReplacePhoto('${p.id}')" title="เปลี่ยนเฉพาะภาพนี้ (คงตำแหน่งและคำอธิบายเดิม)" class="p-1.5 sm:px-2 sm:py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold flex items-center space-x-1 shadow cursor-pointer">
                <i data-lucide="refresh-cw" class="w-3 h-3"></i>
                <span class="hidden sm:inline">เปลี่ยนรูป</span>
              </button>
              <button type="button" onclick="deletePhoto('${p.id}')" title="ลบภาพนี้" class="p-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg shadow cursor-pointer">
                <i data-lucide="trash-2" class="w-3 h-3 sm:w-3.5 sm:h-3.5"></i>
              </button>
            </div>
          </div>
          <div class="p-2 sm:p-3 flex-1 min-w-0 flex flex-col justify-between space-y-1.5 sm:space-y-2 bg-slate-50/50">
            <div class="flex items-center justify-between gap-1">
              <div class="flex items-center space-x-1">
                <span class="text-[11px] font-bold text-slate-700 whitespace-nowrap">Fig :</span>
                <input type="text" id="photo_fig_${p.id}" value="${p.figure || (globalIdx + 1)}" oninput="updatePhotoField('${p.id}', 'figure', this.value)" onchange="updatePhotoField('${p.id}', 'figure', this.value)" class="w-11 sm:w-14 p-1 border rounded text-xs font-bold text-center bg-white border-slate-300 focus:border-purple-500">
              </div>
              <div class="flex items-center space-x-1" title="สลับลำดับรูปภาพ">
                <button type="button" onclick="movePhoto('${p.id}', -1)" ${isFirst ? 'disabled' : ''} title="เลื่อนไปก่อนหน้า" class="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition">
                  <i data-lucide="chevron-left" class="w-3.5 h-3.5"></i>
                </button>
                <button type="button" onclick="movePhoto('${p.id}', 1)" ${isLast ? 'disabled' : ''} title="เลื่อนไปถัดไป" class="p-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-slate-700 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition">
                  <i data-lucide="chevron-right" class="w-3.5 h-3.5"></i>
                </button>
              </div>
            </div>
            <div>
              <textarea id="photo_caption_${p.id}" rows="2" oninput="updatePhotoField('${p.id}', 'caption', this.value)" onchange="updatePhotoField('${p.id}', 'caption', this.value)" placeholder="คำอธิบายภาพ (Description)..." class="w-full p-1.5 border rounded text-xs bg-white border-slate-300 focus:border-purple-500 resize-none leading-tight">${p.caption || ""}</textarea>
            </div>
          </div>
        </div>
      `;
    }).join("");

    html += `
      <div class="border border-slate-200 rounded-2xl bg-white shadow-sm overflow-hidden mb-4">
        <!-- Page Header -->
        <div class="flex items-center justify-between px-3.5 sm:px-4 py-2.5 sm:py-3 bg-gradient-to-r from-slate-50 to-amber-50/40 border-b border-slate-200">
          <div class="flex items-center space-x-2">
            <span class="px-2.5 py-1 bg-amber-600 text-white font-bold text-xs rounded-lg flex items-center shadow-xs">
              <i data-lucide="file-text" class="w-3.5 h-3.5 mr-1"></i>
              แผ่นที่ ${pIdx + 1} / ${numPages}
            </span>
            <span class="text-xs font-semibold text-slate-700">รูปที่ ${startNum} - ${endNum}</span>
          </div>
          <span class="text-[11px] font-medium text-slate-500 bg-white px-2.5 py-0.5 rounded-full border border-slate-200">
            ${chunk.length} / 4 รูป
          </span>
        </div>

        <!-- 4-photo Grid (compact horizontal cards on mobile, 2/4-col grid on tablet/PC) -->
        <div class="p-2.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4">
          ${chunkHtml}
        </div>

        <!-- Dedicated Recommended for this page -->
        <div class="px-3.5 sm:px-4 py-3 bg-amber-50/50 border-t border-amber-200/60">
          <label class="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span class="flex items-center space-x-1.5 text-amber-900">
              <i data-lucide="clipboard-check" class="w-4 h-4 text-amber-600"></i>
              <span>RECOMMENDED (คำแนะนำสำหรับแผ่นที่ ${pIdx + 1})</span>
            </span>
            <span class="text-[10.5px] font-normal text-slate-500 hidden sm:inline">พิมพ์ลงในช่อง Recommended ของแผ่นที่ ${pIdx + 1}</span>
          </label>
          <textarea id="photo_rec_page_${pIdx}" rows="2" 
            oninput="updatePhotoPageRec(${pIdx}, this.value)"
            onchange="updatePhotoPageRec(${pIdx}, this.value)"
            placeholder="ระบุคำแนะนำหรือข้อเสนอแนะสำหรับรูปภาพในแผ่นที่ ${pIdx + 1}..."
            class="w-full p-2 border border-slate-300 rounded-lg text-xs sm:text-sm bg-white focus:bg-white focus:border-amber-500 focus:ring-2 focus:ring-amber-200 transition resize-y">${recVal}</textarea>
        </div>
      </div>
    `;
  }

  gallery.innerHTML = html;
  initIcons();
}

function updatePhotoPageRec(pIdx, val) {
  const activeInst = state.packageInstances?.find(i => i.id === state.activeInstanceId);
  if (!activeInst) return;
  if (!activeInst.data) activeInst.data = {};
  if (!activeInst.data.page_recommendations) activeInst.data.page_recommendations = {};
  activeInst.data.page_recommendations[String(pIdx)] = val;
  if (pIdx === 0) {
    activeInst.data.recommended = val;
    const legacyEl = document.getElementById("photo_recommended");
    if (legacyEl) legacyEl.value = val;
  }
  state.hasUnsavedEdits = true;
  scheduleCloudPhotoSync();
}

function updatePhotoField(photoId, field, val) {
  if (!state.activePhotoReportPhotos) return;
  const p = state.activePhotoReportPhotos.find(item => item.id === photoId);
  if (p) {
    p[field] = val;
  }
  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
  if (activeInst && activeInst.data) {
    activeInst.data.photos = JSON.parse(JSON.stringify(state.activePhotoReportPhotos));
  }
  state.hasUnsavedEdits = true;
  scheduleCloudPhotoSync();
}

async function deletePhoto(photoId) {
  if (!confirm("ยืนยันลบรูปภาพนี้ใช่หรือไม่?")) return;

  state.activePhotoReportPhotos = (state.activePhotoReportPhotos || []).filter(p => p.id !== photoId);
  state.photos = (state.photos || []).filter(p => p.id !== photoId);

  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
  if (activeInst && activeInst.data) {
    activeInst.data.photos = JSON.parse(JSON.stringify(state.activePhotoReportPhotos));
  }

  renderPhotoGallery();

  const ticketNo = document.getElementById("sr_request_no")?.value?.trim() || state.currentTicket?.TicketNo || "";
  if (ticketNo && ticketNo !== "DRAFT" && photoId && !String(photoId).startsWith("local_")) {
    fetch(`/api/photos/${encodeURIComponent(ticketNo)}/${encodeURIComponent(photoId)}`, { method: "DELETE" }).catch(() => {});
  }
  scheduleCloudPhotoSync();
  showToast("ลบรูปภาพออกจากใบงานและซิงค์ขึ้นคลาวด์แล้ว");
}

function triggerReplacePhoto(photoId) {
  let input = document.getElementById("hiddenReplacePhotoInput");
  if (!input) {
    input = document.createElement("input");
    input.type = "file";
    input.id = "hiddenReplacePhotoInput";
    input.accept = "image/*,.heic,.heif";
    input.className = "hidden";
    document.body.appendChild(input);
  }
  input.value = "";
  input.onchange = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    await replacePhotoInPlace(photoId, file);
    input.value = "";
  };
  input.click();
}

async function replacePhotoInPlace(oldPhotoId, file) {
  const arr = state.activePhotoReportPhotos || [];
  const idx = arr.findIndex(p => p.id === oldPhotoId);
  if (idx === -1) return;

  const oldPhoto = arr[idx];
  const ticketNo = document.getElementById("sr_request_no")?.value?.trim()
    || (state.currentTicket && (state.currentTicket.RequestNo || state.currentTicket.TicketNo))
    || document.getElementById("heroRequestInput")?.value?.trim()
    || "DRAFT";

  const activePs = getActivePumpSet();
  const targetCoverId = oldPhoto.cover_id || (activePs ? activePs.id : "pump_1");
  const preservedCaption = document.getElementById(`photo_caption_${oldPhotoId}`)?.value ?? (oldPhoto.caption || "");
  const preservedFigure = oldPhoto.figure || "";
  const preservedCategory = oldPhoto.category || "ทั่วไป / ก่อนทำ";

  showToast(`กำลังเปลี่ยนรูปภาพตำแหน่งที่ ${idx + 1}...`);

  let fileToUpload = file;
  try {
    fileToUpload = await compressImageFile(file);
  } catch (ce) {
    console.warn("Replace photo compression warning:", ce);
  }

  const upName = (fileToUpload.name || "").toLowerCase();
  const isHeicFile = upName.endsWith(".heic") || upName.endsWith(".heif") || (fileToUpload.type || "").toLowerCase().includes("heic") || (fileToUpload.type || "").toLowerCase().includes("heif");
  let dataUrlBackup = "";
  if (!isHeicFile) {
    try {
      dataUrlBackup = await new Promise((res) => {
        const fr = new FileReader();
        fr.onload = (ev) => res(ev.target.result);
        fr.onerror = () => res("");
        fr.readAsDataURL(fileToUpload);
      });
    } catch (_) {}
  }

  const formData = new FormData();
  formData.append("ticket_no", ticketNo);
  formData.append("cover_id", targetCoverId);
  formData.append("category", preservedCategory);
  formData.append("caption", preservedCaption);
  formData.append("file", fileToUpload);

  let newPhoto = null;
  try {
    const res = await fetch("/api/photos/upload", { method: "POST", body: formData });
    if (res.ok) {
      const data = await res.json();
      if (data.photo) {
        newPhoto = data.photo;
        if (!newPhoto.base64 && dataUrlBackup) {
          newPhoto.data_url = dataUrlBackup;
          newPhoto.base64 = dataUrlBackup;
        }
      }
    }
  } catch (e) {
    console.error("[ReplacePhoto] Upload error:", e);
  }

  if (!newPhoto) {
    showToast("⚠️ อัปโหลดรูปใหม่ไม่สำเร็จ กรุณาลองอีกครั้ง", "error");
    return;
  }

  // Preserve original position, figure, caption, category & Pump Set cover_id
  newPhoto.cover_id = targetCoverId;
  newPhoto.caption = preservedCaption;
  newPhoto.category = preservedCategory;
  if (preservedFigure) newPhoto.figure = preservedFigure;

  // Replace strictly in-place at index `idx`
  state.activePhotoReportPhotos[idx] = newPhoto;

  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
  if (activeInst && activeInst.code === "PHOTO_REPORT") {
    if (!activeInst.data) activeInst.data = {};
    activeInst.data.photos = JSON.parse(JSON.stringify(state.activePhotoReportPhotos));
  }

  // Clean up replaced old photo from server & Google Drive
  if (ticketNo && ticketNo !== "DRAFT" && oldPhotoId && !String(oldPhotoId).startsWith("local_")) {
    fetch(`/api/photos/${encodeURIComponent(ticketNo)}/${encodeURIComponent(oldPhotoId)}`, { method: "DELETE" }).catch(() => {});
  }
  state.photos = (state.photos || []).filter(p => p.id !== oldPhotoId);
  state.photos.push(newPhoto);

  renderPhotoGallery();
  scheduleCloudPhotoSync();
  showToast(`เปลี่ยนรูปตำแหน่งที่ ${idx + 1} เรียบร้อยแล้ว (คงลำดับและคำอธิบายเดิมไว้ครบ)`);
}

function movePhoto(photoId, delta) {
  const arr = state.activePhotoReportPhotos || [];
  const idx = arr.findIndex(p => p.id === photoId);
  if (idx === -1) return;
  const targetIdx = idx + delta;
  if (targetIdx < 0 || targetIdx >= arr.length) return;

  const a = arr[idx];
  const b = arr[targetIdx];

  // If figure numbers were auto-sequential (empty or matching their old position), keep them sequential
  const aIsAuto = !a.figure || String(a.figure).trim() === String(idx + 1);
  const bIsAuto = !b.figure || String(b.figure).trim() === String(targetIdx + 1);
  if (aIsAuto && bIsAuto) {
    a.figure = "";
    b.figure = "";
  }

  arr[idx] = b;
  arr[targetIdx] = a;

  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
  if (activeInst && activeInst.code === "PHOTO_REPORT") {
    if (!activeInst.data) activeInst.data = {};
    activeInst.data.photos = JSON.parse(JSON.stringify(arr));
  }

  renderPhotoGallery();
  scheduleCloudPhotoSync();
}



// =============================================================================

// BOM & INSPECTION SPEC SELECTION

// =============================================================================

async function loadBOMOptions() {

  try {

    const inspRes = await fetch("/api/bom/inspection/models");

    if (inspRes.ok) {

      const inspData = await inspRes.json();

      state.vikingModels = inspData.all_models || [];

      const datalist = document.getElementById("vikingModelDatalist");

      if (datalist) {

        const uniqueModels = Array.from(new Set([...(inspData.popular_models || []), ...(inspData.all_models || [])]));

        datalist.innerHTML = uniqueModels.map(m => `<option value="${m}">`).join("");

      }

      const partsDatalist = document.getElementById("partsModelDatalist");

      if (partsDatalist) {

        const uniqueModels = Array.from(new Set([...(inspData.popular_models || []), ...(inspData.all_models || [])]));

        partsDatalist.innerHTML = uniqueModels.map(m => `<option value="${m}">`).join("");

      }

    }

  } catch (e) {

    console.error("Error loading inspection models:", e);

  }



  try {

    const res = await fetch("/api/bom/goulds/groups");

    if (res.ok) {

      state.gouldsGroups = await res.json();

    }

  } catch (e) {

    console.error("Error loading Goulds groups:", e);

  }



  onPartsBrandChange();

}



function onBrandChange() {

  const brand = document.getElementById("inspBrandSelect")?.value || "VIKING";

  const customContainer = document.getElementById("inspCustomBrandContainer");

  const customInput = document.getElementById("inspBrandCustomInput");

  const modelInput = document.getElementById("inspModelInput");

  const helpText = document.getElementById("inspModelHelpText");

  const sheetBrandInput = document.getElementById("insp_sheet_brand");

  const btnText = document.getElementById("btnLoadInspText");



  if (brand === "OTHER") {

    if (customContainer) customContainer.classList.remove("hidden");

    if (modelInput) {

      modelInput.placeholder = "กรอกรุ่นปั๊มเอง (Model / Type)...";

      modelInput.removeAttribute("list");

    }

    if (helpText) helpText.innerText = "ปั๊มไม่มีข้อมูลในระบบ สามารถกรอกยี่ห้อ รุ่น และลงขนาดวัดเองได้ตามต้องการ";

    if (sheetBrandInput && customInput) sheetBrandInput.value = customInput.value.trim() || "";

    if (btnText) btnText.innerText = "เปิดฟอร์มลงขนาดเอง";

  } else if (brand === "VIKING") {

    if (customContainer) customContainer.classList.add("hidden");

    if (modelInput) {

      modelInput.placeholder = "พิมพ์หรือเลือกรุ่น เช่น H4124A, LL124A, KS157B...";

      modelInput.setAttribute("list", "vikingModelDatalist");

    }

    if (helpText) helpText.innerText = "พิมพ์เลือกรุ่นจากฐานข้อมูล 260+ PIR Models";

    if (sheetBrandInput) sheetBrandInput.value = "VIKING";

    if (btnText) btnText.innerText = "ดึงเกณฑ์มาตรฐาน";

  } else if (brand === "GOULDS") {

    if (customContainer) customContainer.classList.add("hidden");

    if (modelInput) {

      modelInput.placeholder = "เช่น 3196 Small, 3196 Medium...";

      modelInput.removeAttribute("list");

    }

    if (helpText) helpText.innerText = "Goulds 3196 i-FRAME";

    if (sheetBrandInput) sheetBrandInput.value = "GOULDS";

    if (btnText) btnText.innerText = "ดึงเกณฑ์มาตรฐาน";

  }

}



function onCustomBrandInput(val) {

  const sheetBrandInput = document.getElementById("insp_sheet_brand");

  if (sheetBrandInput) {

    sheetBrandInput.value = val.trim();

  }

}



function onInspSheetBrandChange(val) {

  const brandSelect = document.getElementById("inspBrandSelect");

  const customInput = document.getElementById("inspBrandCustomInput");

  if (!val) return;

  const upper = val.trim().toUpperCase();

  if (upper === "VIKING") {

    if (brandSelect) { brandSelect.value = "VIKING"; onBrandChange(); }

  } else if (upper === "GOULDS") {

    if (brandSelect) { brandSelect.value = "GOULDS"; onBrandChange(); }

  } else {

    if (brandSelect) { brandSelect.value = "OTHER"; onBrandChange(); }

    if (customInput) customInput.value = val.trim();

  }

}



function onModelInputChange(val) {

  const brand = document.getElementById("inspBrandSelect")?.value || "VIKING";

  if (val && val.trim() && brand !== "OTHER") {

    loadInspectionSpecsForCurrentModel(val.trim());

  }

}



function onInspSheetModelChange(val) {

  if (val && val.trim()) {

    const modelInput = document.getElementById("inspModelInput");

    if (modelInput && !modelInput.value) {

      modelInput.value = val.trim();

    }

  }

}



async function loadInspectionSpecsForCurrentModel(modelName) {

  const brand = document.getElementById("inspBrandSelect")?.value || "VIKING";

  const customBrand = document.getElementById("inspBrandCustomInput")?.value?.trim() || "";

  let m = modelName;

  if (!m) {

    m = document.getElementById("inspModelInput")?.value?.trim() || 

        document.getElementById("insp_sheet_model")?.value?.trim() || 

        "";

  }



  // If brand is OTHER or user has a custom pump without DB

  if (brand === "OTHER") {

    const dispBrand = customBrand || "ปั๊มระบุเอง";

    const dispModel = m || "-";

    state.currentInspRows = INSP_DEFAULT_ROWS.map(r => ({

      part: r.part,

      pos: r.pos,

      std_in: "-",

      std_mm: "-",

      cmp: "",

      val_mm: null,

      val_in: null,

      in_a: "-",

      in_b: "-",

      final_a: "-",

      final_b: "-",

      remark: ""

    }));

    state.currentInspModel = dispModel;

    state.currentInspPIR = `ปั๊ม ${dispBrand} (ไม่มีในฐานข้อมูล - บันทึกขนาดเอง)`;



    const lblModel = document.getElementById("lblActiveInspModel");

    const lblPIR = document.getElementById("lblActiveInspPIR");

    if (lblModel) lblModel.innerText = state.currentInspModel;

    if (lblPIR) lblPIR.innerText = state.currentInspPIR;



    const sheetBrandInput = document.getElementById("insp_sheet_brand");

    if (sheetBrandInput && !sheetBrandInput.value) sheetBrandInput.value = dispBrand;

    const sheetModelInput = document.getElementById("insp_sheet_model");

    if (sheetModelInput && m && !sheetModelInput.value) sheetModelInput.value = m;



    renderInspectionTable();

    showToast(`เปิดฟอร์มสำหรับ ${dispBrand} เรียบร้อย (ลงขนาดวัดเอง)`, "info");

    return;

  }



  if (!m) {

    showToast("กรุณาระบุหรือเลือกรุ่นปั๊มก่อนดึงเกณฑ์มาตรฐาน", "error");

    return;

  }



  try {

    showToast("กำลังดึงเกณฑ์มาตรฐาน...", "info");

    const res = await fetch(`/api/bom/inspection/specs?model=${encodeURIComponent(m)}`);

    const data = await res.json();

    if (!data.ok || !data.rows || data.rows.length === 0) {

      // Pump not found in Viking DB: fallback cleanly to manual measurement

      state.currentInspRows = INSP_DEFAULT_ROWS.map(r => ({

        part: r.part,

        pos: r.pos,

        std_in: "-",

        std_mm: "-",

        cmp: "",

        val_mm: null,

        val_in: null,

        in_a: "-",

        in_b: "-",

        final_a: "-",

        final_b: "-",

        remark: ""

      }));

      state.currentInspModel = m;

      state.currentInspPIR = "ไม่มีข้อมูลในระบบ (บันทึกขนาดวัดเอง)";



      const lblModel = document.getElementById("lblActiveInspModel");

      const lblPIR = document.getElementById("lblActiveInspPIR");

      if (lblModel) lblModel.innerText = state.currentInspModel;

      if (lblPIR) lblPIR.innerText = state.currentInspPIR;



      const modelInput = document.getElementById("inspModelInput");

      if (modelInput) modelInput.value = m;

      const sheetModelInput = document.getElementById("insp_sheet_model");

      if (sheetModelInput && !sheetModelInput.value) sheetModelInput.value = m;



      renderInspectionTable();

      showToast(`ไม่พบข้อมูลมาตรฐานของ '${m}' — เปิดตารางให้ลงขนาดวัดเอง`, "info");

      return;

    }



    state.currentInspRows = data.rows;

    state.currentInspModel = data.model || m;

    state.currentInspPIR = data.pir_file || "-";



    // Update UI status banner

    const lblModel = document.getElementById("lblActiveInspModel");

    const lblPIR = document.getElementById("lblActiveInspPIR");

    if (lblModel) lblModel.innerText = state.currentInspModel;

    if (lblPIR) lblPIR.innerText = state.currentInspPIR;



    const modelInput = document.getElementById("inspModelInput");

    if (modelInput) modelInput.value = state.currentInspModel;



    const sheetModelInput = document.getElementById("insp_sheet_model");

    if (sheetModelInput && !sheetModelInput.value) {

      sheetModelInput.value = state.currentInspModel;

    }



    renderInspectionTable();

    showToast(`ดึงเกณฑ์มาตรฐานรุ่น ${state.currentInspModel} (${state.currentInspPIR}) สำเร็จแล้ว`);

  } catch (e) {

    console.error("Error fetching inspection specs:", e);

    showToast("เกิดข้อผิดพลาดในการดึงข้อมูลมาตรฐาน", "error");

  }

}



function syncModelFromServiceReport() {

  const srModel = document.getElementById("sr_pump_model")?.value?.trim();

  const crModel = document.getElementById("cr_sheet_model")?.value?.trim();

  const srBrand = document.getElementById("sr_pump_brand")?.value?.trim();

  const crBrand = document.getElementById("cr_pump_brand")?.value?.trim();



  const targetModel = srModel || crModel || "";

  const targetBrand = srBrand || crBrand || "";



  if (targetBrand) {

    const brandSelect = document.getElementById("inspBrandSelect");

    const customInput = document.getElementById("inspBrandCustomInput");

    const sheetBrandInput = document.getElementById("insp_sheet_brand");

    if (sheetBrandInput) sheetBrandInput.value = targetBrand;



    const upper = targetBrand.toUpperCase();

    if (upper === "VIKING") {

      if (brandSelect) { brandSelect.value = "VIKING"; onBrandChange(); }

    } else if (upper === "GOULDS") {

      if (brandSelect) { brandSelect.value = "GOULDS"; onBrandChange(); }

    } else {

      if (brandSelect) { brandSelect.value = "OTHER"; onBrandChange(); }

      if (customInput) customInput.value = targetBrand;

    }

  }



  if (!targetModel) {

    showToast(targetBrand ? `ดึงยี่ห้อ ${targetBrand} เรียบร้อย (ยังไม่มีการระบุรุ่นปั๊ม)` : "ยังไม่มีการระบุรุ่นปั๊มใน Service Report หรือ Check Report", "info");

    return;

  }

  const modelInput = document.getElementById("inspModelInput");

  if (modelInput) modelInput.value = targetModel;

  const sheetModel = document.getElementById("insp_sheet_model");

  if (sheetModel) sheetModel.value = targetModel;

  loadInspectionSpecsForCurrentModel(targetModel);

}



function loadDefaultSpecs() {

  renderInspectionTable();

  showToast("โหลดเกณฑ์มาตรฐานเรียบร้อย");

}



// =============================================================================

// FM-EPS-25: BOM PARTS CATALOG & INTERACTIVE PICKER

// =============================================================================

function onPartsBrandChange() {

  const brand = document.getElementById("partsBrandSelect")?.value || "VIKING";

  const customContainer = document.getElementById("partsCustomBrandContainer");

  const customInput = document.getElementById("partsBrandCustomInput");

  const modelInput = document.getElementById("partsModelInput");

  const helpText = document.getElementById("partsModelHelpText");

  const btnText = document.getElementById("btnLoadPartsBomText");

  const datalist = document.getElementById("partsModelDatalist");



  if (brand === "OTHER") {

    if (customContainer) customContainer.classList.remove("hidden");

    if (modelInput) {

      modelInput.placeholder = "กรอกรุ่นปั๊มเอง (Model / Type)...";

      modelInput.removeAttribute("list");

    }

    if (helpText) helpText.innerText = "ปั๊มไม่มีในฐานข้อมูล BOM สามารถระบุรายการอะไหล่ในตารางด้านล่างได้เองโดยตรง";

    if (btnText) btnText.innerText = "เปิดตารางลงรายการเอง";

  } else if (brand === "VIKING") {

    if (customContainer) customContainer.classList.add("hidden");

    if (modelInput) {

      modelInput.placeholder = "พิมพ์หรือเลือกรุ่น เช่น H4124A, KK124A, L125...";

      modelInput.setAttribute("list", "partsModelDatalist");

    }

    if (datalist && state.vikingModels && state.vikingModels.length > 0) {

      datalist.innerHTML = state.vikingModels.map(m => `<option value="${m}">`).join("");

    }

    if (helpText) helpText.innerText = "มีฐานข้อมูลอะไหล่แท้ 500+ Viking Models พร้อม Exploded View Diagram";

    if (btnText) btnText.innerText = "ดึงรายการอะไหล่ BOM";

  } else if (brand === "GOULDS") {

    if (customContainer) customContainer.classList.add("hidden");

    if (modelInput) {

      modelInput.placeholder = "เช่น 3196 STi, 3196 MTi, 3196 LTi...";

      modelInput.setAttribute("list", "partsModelDatalist");

    }

    const gouldsModels = ["3196 STi", "3196 MTi", "3196 LTi", "3196 XLT-i", "3196 i-17"];

    if (datalist) {

      datalist.innerHTML = gouldsModels.map(m => `<option value="${m}">`).join("");

    }

    if (helpText) helpText.innerText = "ฐานข้อมูลชิ้นส่วน Goulds Pumps 3196 Series";

    if (btnText) btnText.innerText = "ดึงรายการอะไหล่ BOM";

  }

}



function onPartsModelInputChange(val) {

  const sheetModel = document.getElementById("parts_sheet_model");

  if (sheetModel && !sheetModel.value && val) {

    sheetModel.value = val.trim();

  }

}



function copyHeaderToPartsFromSR() {

  const srJob = document.getElementById("sr_job_no")?.value?.trim() || "";

  const srIo = document.getElementById("sr_io_no")?.value?.trim() || "";

  const srCust = document.getElementById("sr_customer")?.value?.trim() || "-";

  const srPlant = document.getElementById("sr_plant")?.value?.trim() || "-";

  const srContact = document.getElementById("sr_contact_person")?.value?.trim() || "-";

  const srTel = document.getElementById("sr_contact_no")?.value?.trim() || "-";

  const srDate = formatIsoToDmy(document.getElementById("sr_date")?.value) || "";

  const srModel = document.getElementById("sr_pump_model")?.value?.trim() || "";

  const srSerial = document.getElementById("sr_serial_no")?.value?.trim() || "";

  const srCode = document.getElementById("sr_pump_code")?.value?.trim() || "";



  if (srJob && document.getElementById("parts_job_no") && !document.getElementById("parts_job_no").value) {

    document.getElementById("parts_job_no").value = srJob;

  }

  if (srIo && document.getElementById("parts_io_no") && !document.getElementById("parts_io_no").value) {

    document.getElementById("parts_io_no").value = srIo;

  }

  if (document.getElementById("parts_customer")) document.getElementById("parts_customer").value = srCust || "-";

  if (document.getElementById("parts_plant")) document.getElementById("parts_plant").value = srPlant || "-";

  if (document.getElementById("parts_contact_person")) document.getElementById("parts_contact_person").value = srContact || "-";

  if (document.getElementById("parts_contact_no")) document.getElementById("parts_contact_no").value = srTel || "-";



  if (document.getElementById("sat_customer") && !document.getElementById("sat_customer").value) document.getElementById("sat_customer").value = srCust || "-";

  if (document.getElementById("sat_contact_person") && !document.getElementById("sat_contact_person").value) document.getElementById("sat_contact_person").value = srContact || "-";

  if (document.getElementById("sat_contact_no") && !document.getElementById("sat_contact_no").value) document.getElementById("sat_contact_no").value = srTel || "-";

  if (document.getElementById("sat_eval_date") && !document.getElementById("sat_eval_date").value) document.getElementById("sat_eval_date").value = document.getElementById("sr_date")?.value || "";

  if (srDate && document.getElementById("parts_sheet_date") && !document.getElementById("parts_sheet_date").value) {

    document.getElementById("parts_sheet_date").value = srDate;

  }

  if (srModel && document.getElementById("parts_sheet_model") && !document.getElementById("parts_sheet_model").value) {

    document.getElementById("parts_sheet_model").value = srModel;

  }

  if (srSerial && document.getElementById("parts_sheet_serial") && !document.getElementById("parts_sheet_serial").value) {

    document.getElementById("parts_sheet_serial").value = srSerial;

  }

  if (srCode && document.getElementById("parts_sheet_code") && !document.getElementById("parts_sheet_code").value) {

    document.getElementById("parts_sheet_code").value = srCode;

  }

  showToast("คัดลอกข้อมูลหัวกระดาษจาก Service Report เรียบร้อยแล้ว (สามารถแก้ไขได้ตามต้องการ)");

}



function syncModelToPartsFromSR() {

  const srModel = document.getElementById("sr_pump_model")?.value?.trim() || "";

  const crModel = document.getElementById("cr_sheet_model")?.value?.trim() || "";

  const inspModel = document.getElementById("insp_sheet_model")?.value?.trim() || "";



  const srBrand = document.getElementById("sr_pump_brand")?.value?.trim() || "";

  const crBrand = document.getElementById("cr_pump_brand")?.value?.trim() || "";

  const inspBrand = document.getElementById("insp_sheet_brand")?.value?.trim() || "";



  const srSerial = document.getElementById("sr_serial_no")?.value?.trim() || "";

  const crSerial = document.getElementById("cr_sheet_serial")?.value?.trim() || "";

  const inspSerial = document.getElementById("insp_sheet_serial")?.value?.trim() || "";



  const srCode = document.getElementById("sr_pump_code")?.value?.trim() || "";

  const crCode = document.getElementById("cr_sheet_code")?.value?.trim() || "";

  const inspCode = document.getElementById("insp_sheet_code")?.value?.trim() || "";



  const targetModel = srModel || crModel || inspModel || "";

  const targetBrand = srBrand || crBrand || inspBrand || "";

  const targetSerial = srSerial || crSerial || inspSerial || "";

  const targetCode = srCode || crCode || inspCode || "";



  if (targetSerial && document.getElementById("parts_sheet_serial")) {

    document.getElementById("parts_sheet_serial").value = targetSerial;

  }

  if (targetCode && document.getElementById("parts_sheet_code")) {

    document.getElementById("parts_sheet_code").value = targetCode;

  }

  if (targetModel && document.getElementById("parts_sheet_model")) {

    document.getElementById("parts_sheet_model").value = targetModel;

  }



  if (targetBrand) {

    const brandSelect = document.getElementById("partsBrandSelect");

    const customInput = document.getElementById("partsBrandCustomInput");

    const upper = targetBrand.toUpperCase();

    if (upper === "VIKING") {

      if (brandSelect) { brandSelect.value = "VIKING"; onPartsBrandChange(); }

    } else if (upper === "GOULDS") {

      if (brandSelect) { brandSelect.value = "GOULDS"; onPartsBrandChange(); }

    } else {

      if (brandSelect) { brandSelect.value = "OTHER"; onPartsBrandChange(); }

      if (customInput) customInput.value = targetBrand;

    }

  }



  if (targetModel) {

    const modelInput = document.getElementById("partsModelInput");

    if (modelInput) modelInput.value = targetModel;

    loadBomPartsForCurrentModel(targetModel);

  } else {

    showToast(targetBrand ? `ดึงข้อมูลยี่ห้อ ${targetBrand} เรียบร้อย (กรุณาระบุรุ่นปั๊ม)` : "ยังไม่มีข้อมูลปั๊มในรายงานหน้าหลัก", "info");

  }

}



async function loadBomPartsForCurrentModel(modelName) {

  const brand = document.getElementById("partsBrandSelect")?.value || "VIKING";

  const customBrand = document.getElementById("partsBrandCustomInput")?.value?.trim() || "";

  let m = modelName;

  if (!m) {

    m = document.getElementById("partsModelInput")?.value?.trim() || 

        document.getElementById("parts_sheet_model")?.value?.trim() || 

        "";

  }



  if (brand === "OTHER") {

    closeBomCatalogCard();

    const sheetModelInput = document.getElementById("parts_sheet_model");

    if (sheetModelInput && m && !sheetModelInput.value) sheetModelInput.value = m;

    showToast(`โหมดระบุเอง: ท่านสามารถพิมพ์รายการอะไหล่ในตารางด้านล่างได้ทันที`, "info");

    return;

  }



  if (!m) {

    showToast("กรุณาระบุหรือเลือกรุ่นปั๊มก่อนดึงรายการอะไหล่ BOM", "error");

    return;

  }



  try {

    showToast(`กำลังดึงรายการอะไหล่ BOM สำหรับ ${m}...`, "info");

    const res = await fetch(`/api/bom/parts?brand=${encodeURIComponent(brand)}&model=${encodeURIComponent(m)}`);

    const data = await res.json();



    if (!data.ok || !data.parts || data.parts.length === 0) {

      showToast(`ไม่พบข้อมูล BOM ของรุ่น '${m}' สามารถพิมพ์รายการอะไหล่ในตารางเองได้`, "error");

      closeBomCatalogCard();

      return;

    }



    state.bomPartsCatalog = data.parts || [];

    state.currentBomModel = data.model || m;

    state.currentBomDiagram = data.diagram || "";



    const card = document.getElementById("bomPartsCatalogCard");

    if (card) card.classList.remove("hidden");



    const titleEl = document.getElementById("lblBomCatalogTitle");

    if (titleEl) titleEl.innerText = `${brand} ${state.currentBomModel}` + (data.source ? ` (${data.source})` : "");



    const countEl = document.getElementById("lblBomPartsCountBadge");

    if (countEl) countEl.innerText = `${state.bomPartsCatalog.length} รายการ`;



    const btnDiag = document.getElementById("btnToggleBomDiagram");

    if (btnDiag) {

      if (state.currentBomDiagram) {

        btnDiag.classList.remove("hidden");

      } else {

        btnDiag.classList.add("hidden");

      }

    }



    const sheetModelInput = document.getElementById("parts_sheet_model");

    if (sheetModelInput && !sheetModelInput.value) {

      sheetModelInput.value = state.currentBomModel;

    }



    const searchInput = document.getElementById("bomSearchInput");

    if (searchInput) searchInput.value = "";



    renderBomPartsTable();

    initIcons();

    showToast(`ดึงรายการ BOM สำเร็จ (${state.bomPartsCatalog.length} รายการ)`, "success");



  } catch (e) {

    console.error("Error loading BOM parts:", e);

    showToast("เกิดข้อผิดพลาดในการโหลดรายการ BOM", "error");

  }

}



function closeBomCatalogCard() {

  const card = document.getElementById("bomPartsCatalogCard");

  if (card) card.classList.add("hidden");

}



function filterBomPartsList(filterText) {

  renderBomPartsTable(filterText);

}



function getPumpSetPartsSummary() {
  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
  const psId = activeInst?.pumpSetId || state.activePumpSetId || null;
  const sheets = (state.packageInstances || []).filter(
    i => i && i.code === "FM-EPS-25" && (!psId || i.pumpSetId === psId)
  );
  const entries = [];
  sheets.forEach((sh, sIdx) => {
    const list = (sh.id === state.activeInstanceId)
      ? (state.parts || [])
      : (Array.isArray(sh.data?.parts) ? sh.data.parts : []);
    list.forEach((p, pIdx) => {
      entries.push({ sheetNo: sIdx + 1, inst: sh, partIdx: pIdx, part: p });
    });
  });

  const findMatch = (canonicalPartNo, fullDesc, altDesc) => {
    const cpn = String(canonicalPartNo || "").trim();
    const fd = String(fullDesc || "").trim();
    const ad = String(altDesc || "").trim();
    return entries.find(e => {
      const p = e.part || {};
      const ppn = String(p.part_no || "").trim();
      if (cpn && ppn && ppn === cpn) return true;
      const pd = String(p.description || "").trim();
      if (pd && ((fd && pd === fd) || (ad && pd === ad))) return true;
      return false;
    }) || null;
  };

  return {
    totalCount: entries.length,
    sheetsCount: Math.max(1, sheets.length),
    findMatch
  };
}

function updateBomSelectedCountBadge() {
  const cntEl = document.getElementById("v2BomSelectedCount");
  if (!cntEl) return;
  const summary = getPumpSetPartsSummary();
  cntEl.innerText = summary.sheetsCount > 1
    ? `${summary.totalCount} (${summary.sheetsCount} ใบ)`
    : String(summary.totalCount);
}

function renderBomPartsTable(filterText = "") {

  const tbody = document.getElementById("bomPartsTbody");

  if (!tbody) return;

  const partsSummary = getPumpSetPartsSummary();
  updateBomSelectedCountBadge();

  const q = (filterText || "").trim().toLowerCase();

  // Hide empty-description sub-rows (e.g. Viking alternate-material rows whose desc is blank/"-")
  const validParts = state.bomPartsCatalog.filter(p => {
    const d = String(p.desc || p.description || "").trim();
    return d.length > 0 && d !== "-";
  });

  const countBadge = document.getElementById("lblBomPartsCountBadge");
  if (countBadge && !q) {
    countBadge.innerText = `${validParts.length} รายการ`;
  }

  const filtered = validParts.filter(p => {

    if (!q) return true;

    const itemNo = String(p.item || p.item_no || "").toLowerCase();

    const partNo = String(p.part_no || "").toLowerCase();

    const desc = String(p.desc || p.description || "").toLowerCase();

    const mat = String(p.material || "").toLowerCase();

    return itemNo.includes(q) || partNo.includes(q) || desc.includes(q) || mat.includes(q);

  });



  if (filtered.length === 0) {

    tbody.innerHTML = `

      <tr>

        <td colspan="4" class="p-6 text-center text-slate-400 italic">

          ไม่พบรายการชิ้นส่วนที่ตรงกับ "${filterText}"

        </td>

      </tr>

    `;

    return;

  }



  tbody.innerHTML = filtered.map(item => {

    const realIndex = state.bomPartsCatalog.indexOf(item);

    const itemNo = item.item || item.item_no || "-";

    const rawPartNo = item.part_no || "-";
    const canonicalPartNo = (rawPartNo && rawPartNo !== "-") ? rawPartNo : (itemNo && itemNo !== "-" ? `ITEM-${itemNo}` : "");

    const desc = item.desc || item.description || "-";

    const mat = item.material || "";

    const qty = item.qty || 1;

    const fullDesc = (desc && desc !== "-") ? desc : mat;
    const altDesc = mat ? `${desc} (${mat})` : desc;

    const matched = partsSummary.findMatch(canonicalPartNo, fullDesc, altDesc);
    const isAdded = !!matched;
    const addedQty = matched ? (Number(matched.part?.qty) || 1) : 0;
    const sheetTag = (matched && partsSummary.sheetsCount > 1) ? `ใบ#${matched.sheetNo}` : "เลือกแล้ว";

    return `

      <tr class="${isAdded ? 'bg-emerald-50/75 hover:bg-emerald-100/70' : 'hover:bg-red-50/30'} transition border-b border-slate-100">

        <td class="p-2 text-center font-mono font-bold ${isAdded ? 'text-emerald-700' : 'text-slate-600'} text-xs align-middle">${itemNo}</td>

        <td class="p-2 ${isAdded ? 'text-emerald-950 font-semibold' : 'text-slate-800 font-medium'} text-xs break-words leading-snug align-middle">
          ${desc}
          ${isAdded ? `<span class="inline-block ml-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold align-middle">✓ ${sheetTag}${addedQty > 1 ? ` ×${addedQty}` : ''}</span>` : ''}
        </td>

        <td class="p-2 text-center font-mono text-xs align-middle">${qty}</td>

        <td class="p-1.5 text-center align-middle">

          ${isAdded ? `

            <button type="button" onclick="addPartFromBom(${realIndex})" class="px-2 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-[11px] transition shadow-xs cursor-pointer inline-flex items-center justify-center space-x-0.5 whitespace-nowrap" title="เลือกไว้แล้ว (${sheetTag}) — กดอีกครั้งเพื่อเพิ่มจำนวน">

              <span>✓ ${sheetTag}</span>

              <span class="text-[10px] text-emerald-100 font-bold">+1</span>

            </button>

          ` : `

            <button type="button" onclick="addPartFromBom(${realIndex})" class="px-2.5 py-1.5 bg-red-600 hover:bg-red-500 text-white rounded-lg font-bold text-[11px] transition shadow-sm cursor-pointer inline-flex items-center justify-center whitespace-nowrap">

              <span>+ เลือก</span>

            </button>

          `}

        </td>

      </tr>

    `;

  }).join("");



  initIcons();

}



function addPartFromBom(bomIndex) {

  const item = state.bomPartsCatalog[bomIndex];

  if (!item) return;



  const itemNo = item.item || item.item_no || "";

  const partNo = (item.part_no && item.part_no !== "-") ? item.part_no : (itemNo ? `ITEM-${itemNo}` : "");

  const desc = (item.desc || item.description || "").trim();

  const mat = (item.material || "").trim();

  // Keep part description clean (do NOT append giant multi-option material lists like Goulds alloy catalogs)
  const fullDesc = desc || mat;
  const altDesc = mat ? `${desc} (${mat})` : desc;

  // Check across ALL FM-EPS-25 sheets in this Pump Set so items already chosen on Sheet #1 are never duplicated onto Sheet #2!
  const summary = getPumpSetPartsSummary();
  const matched = summary.findMatch(partNo, fullDesc, altDesc);

  if (matched) {
    matched.part.qty = (Number(matched.part.qty) || 1) + 1;
    const sheetNote = summary.sheetsCount > 1 ? ` (ใบ #${matched.sheetNo})` : "";
    showToast(`เพิ่มจำนวน "${desc}"${sheetNote} เป็น ${matched.part.qty} ชิ้น`, "info");
    if (matched.inst.id === state.activeInstanceId) {
      renderPartsTable();
    } else if (typeof scheduleAutoSaveDraft === "function") {
      scheduleAutoSaveDraft();
    }
    const searchInput = document.getElementById("bomSearchInput");
    renderBomPartsTable(searchInput ? searchInput.value : "");
    return;
  }

  const newBomPart = {
    part_no: partNo,
    size_model: "",
    description: fullDesc,
    qty: item.qty || 1,
    cause: "",
    nr_status: "",
    price: (item.price && Number(item.price) > 0) ? item.price : "",
    supplier: "-",
    sent_date: "-",
    finished_date: "-"
  };

  if (state.parts && state.parts.length >= MAX_PARTS_PER_SHEET) {
    const bomModalCard = document.getElementById("bomPartsCatalogCard");
    const wasBomOpen = bomModalCard && !bomModalCard.classList.contains("hidden");
    createOverflowPartsSheet([newBomPart]);
    if (wasBomOpen && bomModalCard) bomModalCard.classList.remove("hidden");
    const searchInput = document.getElementById("bomSearchInput");
    renderBomPartsTable(searchInput ? searchInput.value : "");
    return;
  }

  state.parts.push(newBomPart);
  showToast(`เพิ่ม "${desc}" ลงในรายการเปลี่ยนชิ้นส่วนแล้ว`, "success");

  renderPartsTable();
  if (typeof saveCurrentActiveInstanceData === "function") saveCurrentActiveInstanceData();
  const searchInput = document.getElementById("bomSearchInput");
  renderBomPartsTable(searchInput ? searchInput.value : "");
}



function toggleBomDiagramModal() {

  const modal = document.getElementById("bomDiagramModal");

  if (!modal) return;



  if (modal.classList.contains("hidden")) {

    if (!state.currentBomDiagram) {

      showToast("ไม่มีรูป Diagram ผังประกอบสำหรับรุ่นนี้", "info");

      return;

    }

    const img = document.getElementById("bomDiagramModalImg");

    const title = document.getElementById("bomDiagramModalTitle");

    const diagramUrl = state.currentBomDiagram.startsWith("/") ? state.currentBomDiagram : `/api/bom/diagram/${state.currentBomDiagram}`;

    if (img) img.src = diagramUrl;

    if (title) title.innerText = `ผังประกอบอะไหล่ (Exploded View): ${state.currentBomModel}`;

    modal.classList.remove("hidden");

    initIcons();

  } else {

    modal.classList.add("hidden");

  }

}



// =============================================================================

// COLLECT FORM PAYLOAD

// =============================================================================

function collectReportData(skipAutoSchedule = true) {
  normalizeAllLeadingDecimalInputs();
  // Sync active photos strictly to the currently active PHOTO_REPORT instance only (never cross-pollute Pump Sets)
  if (Array.isArray(state.packageInstances)) {
    const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
    if (activeInst && activeInst.code === "PHOTO_REPORT") {
      if (!activeInst.data) activeInst.data = {};
      activeInst.data.photos = JSON.parse(JSON.stringify(state.activePhotoReportPhotos || []));
    }
  }


  saveCurrentActiveInstanceData(skipAutoSchedule);

  const ticketNo = document.getElementById("sr_request_no")?.value.trim() || "DRAFT";



  // Visual Checklist

  const visualChecklist = VISUAL_ITEMS.map((item, idx) => {

    const selected = document.querySelector(`input[name="vis_check_${idx}"]:checked`)?.value || "";

    const remark = document.getElementById(`vis_rem_${idx}`)?.value || "";

    const note = document.getElementById(`vis_note_${idx}`)?.value || "";

    return { item, status: selected, remark, note };

  });



  // Alignment

  const alignment = {

    check_radial: {

      "0": document.getElementById("al_c_r_0")?.value || "",

      "90": document.getElementById("al_c_r_90")?.value || "",

      "180": document.getElementById("al_c_r_180")?.value || "",

      "270": document.getElementById("al_c_r_270")?.value || ""

    },

    check_x: {

      "0": document.getElementById("al_c_x_0")?.value || "",

      "90": document.getElementById("al_c_x_90")?.value || "",

      "180": document.getElementById("al_c_x_180")?.value || "",

      "270": document.getElementById("al_c_x_270")?.value || ""

    },

    reset_radial: {

      "0": document.getElementById("al_r_r_0")?.value || "",

      "90": document.getElementById("al_r_r_90")?.value || "",

      "180": document.getElementById("al_r_r_180")?.value || "",

      "270": document.getElementById("al_r_r_270")?.value || ""

    },

    reset_x: {

      "0": document.getElementById("al_r_x_0")?.value || "",

      "90": document.getElementById("al_r_x_90")?.value || "",

      "180": document.getElementById("al_r_x_180")?.value || "",

      "270": document.getElementById("al_r_x_270")?.value || ""

    },

    check_dbse: document.getElementById("al_c_dbse")?.value || "",

    reset_dbse: document.getElementById("al_r_dbse")?.value || "",

    sv_gauge: document.getElementById("al_sv_gauge")?.value || "",

    note: document.getElementById("al_note")?.value || ""

  };



  // Vibration

  const vibration = {

    meter_sv: document.getElementById("vb_meter_sv")?.value || "",

    thermometer_sv: document.getElementById("vb_thermometer_sv")?.value || "",

    pump: {

      dh: document.getElementById("vb_p_dh")?.value || "",

      dv: document.getElementById("vb_p_dv")?.value || "",

      da: document.getElementById("vb_p_da")?.value || "",

      nh: document.getElementById("vb_p_nh")?.value || "",

      nv: document.getElementById("vb_p_nv")?.value || "",

      na: document.getElementById("vb_p_na")?.value || "",

      t_de: document.getElementById("vb_p_tde")?.value || "",

      t_nde: document.getElementById("vb_p_tnde")?.value || ""

    },

    motor: {

      dh: document.getElementById("vb_m_dh")?.value || "",

      dv: document.getElementById("vb_m_dv")?.value || "",

      da: document.getElementById("vb_m_da")?.value || "",

      nh: document.getElementById("vb_m_nh")?.value || "",

      nv: document.getElementById("vb_m_nv")?.value || "",

      na: document.getElementById("vb_m_na")?.value || "",

      t_de: document.getElementById("vb_m_tde")?.value || "",

      t_nde: document.getElementById("vb_m_tnde")?.value || ""

    },

    gear: {

      dh: document.getElementById("vb_g_dh")?.value || "",

      dv: document.getElementById("vb_g_dv")?.value || "",

      da: document.getElementById("vb_g_da")?.value || "",

      nh: document.getElementById("vb_g_nh")?.value || "",

      nv: document.getElementById("vb_g_nv")?.value || "",

      na: document.getElementById("vb_g_na")?.value || "",

      t_de: document.getElementById("vb_g_tde")?.value || "",

      t_nde: document.getElementById("vb_g_tnde")?.value || ""

    }

  };



  // Operation

  const operation = {

    ins_u: document.getElementById("op_ins_u")?.value || "",

    ins_v: document.getElementById("op_ins_v")?.value || "",

    ins_w: document.getElementById("op_ins_w")?.value || "",

    cur_u: document.getElementById("op_cur_u")?.value || "",

    cur_v: document.getElementById("op_cur_v")?.value || "",

    cur_w: document.getElementById("op_cur_w")?.value || "",

    vol_uv: document.getElementById("op_vol_uv")?.value || "",

    vol_uw: document.getElementById("op_vol_uw")?.value || "",

    vol_vw: document.getElementById("op_vol_vw")?.value || "",

    speed: document.getElementById("op_speed")?.value || ""

  };



  // FM-EPS-45 Satisfaction Ratings

  const ratings = {};

  let satTotal = 0;

  ALL_SAT_ITEMS.forEach(it => {

    const checked = document.querySelector(`input[name="sat_${it.id}"]:checked`);

    const val = checked ? parseInt(checked.value, 10) : null;

    ratings[it.id] = val;

    if (val !== null) {
      ratings[it.id] = val;
      satTotal += val;
    }

  });

  // Explicitly persist FM-EPS-45 data into state.packageInstances so it is never lost on save/reopen
  const satInst = (state.packageInstances || []).find(i => i.code === "FM-EPS-45");
  if (satInst) {
    if (!satInst.data) satInst.data = {};
    satInst.data.sat_customer = document.getElementById("sat_customer")?.value?.trim() || satInst.data.sat_customer || document.getElementById("sr_customer")?.value?.trim() || "-";
    satInst.data.sat_contact_person = document.getElementById("sat_contact_person")?.value?.trim() || satInst.data.sat_contact_person || document.getElementById("sr_contact_person")?.value?.trim() || "-";
    satInst.data.sat_contact_no = document.getElementById("sat_contact_no")?.value?.trim() || satInst.data.sat_contact_no || document.getElementById("sr_contact_no")?.value?.trim() || "-";
    satInst.data.sat_eval_date = document.getElementById("sat_eval_date")?.value?.trim() || satInst.data.sat_eval_date || document.getElementById("sr_date")?.value?.trim() || "";
    satInst.data.ratings = ratings;
    satInst.data.total_score = satTotal;
    satInst.data.max_score = 56;
    satInst.data.suggestions = document.getElementById("sat_suggestions")?.value || satInst.data.suggestions || "";
  }



  // Inspection measurements

  const rows = (state.currentInspRows && state.currentInspRows.length > 0) ? state.currentInspRows : INSP_DEFAULT_ROWS;

  const measurements = rows.map((row, idx) => ({

    part_name: row.part,

    position: row.pos,

    std_in: row.std_in || "",

    std_mm: row.std_mm || "",

    std_min: row.min || (row.val_mm ? row.val_mm.toString() : "-"),

    std_max: row.max || (row.val_mm ? row.val_mm.toString() : "-"),

    cmp: row.cmp || "",

    val_mm: row.val_mm || null,

    val_in: row.val_in || null,

    in_a: document.getElementById(`insp_in_a_${idx}`)?.value || "",

    in_b: document.getElementById(`insp_in_b_${idx}`)?.value || "",

    final_a: document.getElementById(`insp_fi_a_${idx}`)?.value || "",

    final_b: document.getElementById(`insp_fi_b_${idx}`)?.value || "",

    result: document.getElementById(`insp_badge_${idx}`)?.innerText || "PASS",

    remark: document.getElementById(`insp_rem_${idx}`)?.value || ""

  }));



  // Signatures (Customer only — Technician uses name only, no signature pad)
  const techSignB64 = "";
  const techPoints = null;
  let custSignB64 = "";
  let custPoints = state.savedCustPoints || null;

  if (state.custPad && !state.custPad.isEmpty()) {
    try {
      custSignB64 = state.custPad.toDataURL();
      custPoints = state.custPad.toData();
      state.savedCustSign = custSignB64;
      state.savedCustPoints = custPoints;
    } catch (_) {}
  } else if (state.savedCustSign) {
    custSignB64 = state.savedCustSign;
  }



  return {

    request_no: ticketNo,

    date: document.getElementById("sr_date")?.value || "",

    customer: document.getElementById("sr_customer")?.value?.trim() || "-",

    plant: document.getElementById("sr_plant")?.value?.trim() || "-",

    contact_person: document.getElementById("sr_contact_person")?.value?.trim() || "-",

    contact_no: document.getElementById("sr_contact_no")?.value?.trim() || "-",

    pump_brand: document.getElementById("sr_pump_brand")?.value || document.getElementById("cr_pump_brand")?.value || "VIKING",

    pump_model: document.getElementById("sr_pump_model")?.value || document.getElementById("cr_sheet_model")?.value || "",

    serial_no: document.getElementById("sr_serial_no")?.value || document.getElementById("cr_sheet_serial")?.value || "",

    pump_code: document.getElementById("sr_pump_code")?.value || document.getElementById("cr_sheet_code")?.value || "",

    motor_brand: document.getElementById("sr_motor_brand")?.value || document.getElementById("cr_motor_brand")?.value || "",

    motor_kw: document.getElementById("sr_motor_kw")?.value || document.getElementById("cr_motor_kw")?.value || "",

    motor_rpm: document.getElementById("sr_motor_rpm")?.value || document.getElementById("cr_motor_rpm")?.value || "",

    motor_max_amp: document.getElementById("sr_motor_max_amp")?.value || document.getElementById("cr_motor_max_amp")?.value || "",

    gear_brand: document.getElementById("sr_gear_brand")?.value || document.getElementById("cr_gear_brand")?.value || "",

    gear_ratio: document.getElementById("sr_gear_ratio")?.value || document.getElementById("cr_gear_ratio")?.value || "",

    gear_model: document.getElementById("sr_gear_model")?.value || document.getElementById("cr_gear_model")?.value || "",

    gear_serial: document.getElementById("sr_gear_serial")?.value || document.getElementById("cr_gear_serial")?.value || "",

    

    // FM-EPS-23 Service Report

    service_subjects: Array.from(document.querySelectorAll('input[name="sr_subject"]:checked')).map(el => el.value),

    subject_other: document.getElementById("sr_subject_other")?.value || "",

    problem_ticks: Array.from(document.querySelectorAll('input[name="sr_problem"]:checked')).map(el => el.value),

    problem_pump: document.getElementById("sr_problem_pump")?.value || "",

    problem_motor: document.getElementById("sr_problem_motor")?.value || "",

    problem_coupling: document.getElementById("sr_problem_coupling")?.value || "",

    problem_etc: document.getElementById("sr_problem_etc")?.value || "",

    cr_subjects: Array.from(document.querySelectorAll('input[name="cr_subject"]:checked')).map(el => el.value),

    cause: document.getElementById("sr_cause")?.value || "",

    cause_ref_check: document.getElementById("sr_cause_ref_check")?.checked || false,

    cause_ref: document.getElementById("sr_cause_ref")?.value || "",

    repairing: document.getElementById("sr_repairing")?.value || "",

    repairing_ref_check: document.getElementById("sr_repairing_ref_check")?.checked || false,

    repairing_ref: document.getElementById("sr_repairing_ref")?.value || "",

    prevention_ticks: Array.from(document.querySelectorAll('input[name="sr_prev"]:checked')).map(el => el.value),

    prevention_other: document.getElementById("sr_prevention_other")?.value || "",

    prev_ref_check: document.getElementById("sr_prev_ref_check")?.checked || false,

    prev_ref: document.getElementById("sr_prev_ref")?.value || "",

    test_result: document.querySelector('input[name="sr_test_result"]:checked')?.value || "test_run",

    test_run_detail: document.getElementById("sr_test_run_detail")?.value || "",

    no_test_run_detail: document.getElementById("sr_no_test_run_detail")?.value || "",

    service_again_detail: document.getElementById("sr_service_again_detail")?.value || "",

    return_shop_detail: document.getElementById("sr_return_shop_detail")?.value || "",

    test_other_detail: document.getElementById("sr_test_other_detail")?.value || "",

    test_ref_check: document.getElementById("sr_test_ref_check")?.checked || false,

    test_ref: document.getElementById("sr_test_ref")?.value || "",



    // Signatures & Timing

    cr_date: document.getElementById("cr_date")?.value || "",

    cr_serviced_date: document.getElementById("cr_serviced_date")?.value || "",

    cr_time_start: document.getElementById("cr_time_start")?.value || "",

    cr_time_finished: document.getElementById("cr_time_finished")?.value || "",

    recommendation: document.getElementById("cr_recommendation")?.value || "",

    serviced_by: document.getElementById("techSignerName")?.value || "-",

    sales_person: document.getElementById("exp_sales")?.value?.trim() || state.currentTicket?.sales_person || (typeof resolveSalesPersonName === "function" ? resolveSalesPersonName(state.currentTicket?.AssignedTo || state.currentTicket?.["Assigned To"] || state.currentTicket?.Sales) : "") || "",

    serviced_date: document.getElementById("sr_serviced_date")?.value || formatIsoToDmy(document.getElementById("sr_date")?.value) || "",

    time_start: document.getElementById("sr_time_start")?.value || "",

    time_finished: document.getElementById("sr_time_finished")?.value || "",

    customer_signer_name: document.getElementById("custSignerName")?.value || "",

    customer_signer_position: document.getElementById("custSignerPosition")?.value || "",

    customer_sign_date: document.getElementById("cust_sign_date")?.value || "",

    sign_tech: techSignB64,
    sign_customer: custSignB64,
    signature_tech: techSignB64,
    signature_customer: custSignB64,
    sign_tech_points: techPoints,
    sign_customer_points: custPoints,

    visual_checklist: visualChecklist,

    alignment: alignment,

    vibration: vibration,

    operation: operation,

    ratings: ratings,

    sat_total_score: satTotal,

    sat_max_score: 56,

    sat_customer: document.getElementById("sat_customer")?.value?.trim() || document.getElementById("sr_customer")?.value?.trim() || "-",

    sat_contact_person: document.getElementById("sat_contact_person")?.value?.trim() || document.getElementById("sr_contact_person")?.value?.trim() || "-",

    sat_contact_no: document.getElementById("sat_contact_no")?.value?.trim() || document.getElementById("sr_contact_no")?.value?.trim() || "-",

    sat_eval_date: document.getElementById("sat_eval_date")?.value?.trim() || document.getElementById("sr_date")?.value?.trim() || "",

    suggestions: document.getElementById("sat_suggestions")?.value || "",

    measurements: measurements,

    measuring_with: (() => {

      let mw = document.getElementById("insp_measuring_with")?.value || "Vernier Caliper";

      if (!mw || mw.includes("Bore Gauge")) mw = "Vernier Caliper";

      return mw;

    })(),

    tech_incoming_name: document.getElementById("insp_tech_incoming")?.value || "",

    tech_final_name: document.getElementById("insp_tech_final")?.value || "",

    approve_incoming_name: document.getElementById("insp_approve_incoming")?.value || "",

    approve_final_name: document.getElementById("insp_approve_final")?.value || "",

    insp_incoming_req_no: document.getElementById("insp_incoming_req_no")?.value || "",

    insp_final_req_no: document.getElementById("insp_final_req_no")?.value || "",

    insp_incoming_date: document.getElementById("insp_incoming_date")?.value || "",

    insp_final_date: document.getElementById("insp_final_date")?.value || "",

    insp_approve_incoming_date: document.getElementById("insp_approve_incoming_date")?.value || "",

    insp_approve_final_date: document.getElementById("insp_approve_final_date")?.value || "",

    parts: state.parts,

    parts_job_no: document.getElementById("parts_job_no")?.value?.trim() || "",

    parts_io_no: document.getElementById("parts_io_no")?.value?.trim() || "",

    parts_customer: document.getElementById("parts_customer")?.value?.trim() || document.getElementById("sr_customer")?.value?.trim() || "-",

    parts_plant: document.getElementById("parts_plant")?.value?.trim() || document.getElementById("sr_plant")?.value?.trim() || "-",

    parts_contact_person: document.getElementById("parts_contact_person")?.value?.trim() || document.getElementById("sr_contact_person")?.value?.trim() || "-",

    parts_contact_no: document.getElementById("parts_contact_no")?.value?.trim() || document.getElementById("sr_contact_no")?.value?.trim() || "-",

    parts_sheet_date: document.getElementById("parts_sheet_date")?.value?.trim() || "",

    parts_sheet_model: document.getElementById("parts_sheet_model")?.value?.trim() || "",

    parts_sheet_serial: document.getElementById("parts_sheet_serial")?.value?.trim() || "",

    parts_sheet_code: document.getElementById("parts_sheet_code")?.value?.trim() || "",

    sale_name: document.getElementById("parts_sale_name")?.value || "",

    receiver_name: document.getElementById("parts_receiver_name")?.value || "",

    receive_date: document.getElementById("parts_receive_date")?.value || "",

    due_date: document.getElementById("parts_due_date")?.value || "",

    delivery_date: document.getElementById("parts_delivery_date")?.value || "",

    test_pump_note: document.getElementById("parts_test_pump_note")?.value || "",

    parts_incoming_report: document.getElementById("parts_incoming_report")?.value || "",

    parts_final_report: document.getElementById("parts_final_report")?.value || "",

    parts_incoming_req_no: document.getElementById("parts_incoming_req_no")?.value || "",

    parts_final_req_no: document.getElementById("parts_final_req_no")?.value || "",

    parts_incoming_tech: document.getElementById("parts_incoming_tech")?.value || "",

    parts_incoming_date: document.getElementById("parts_incoming_date")?.value || "",

    parts_incoming_approve: document.getElementById("parts_incoming_approve")?.value || "",

    parts_incoming_approve_date: document.getElementById("parts_incoming_approve_date")?.value || "",

    parts_final_tech: document.getElementById("parts_final_tech")?.value || "",

    parts_final_date: document.getElementById("parts_final_date")?.value || "",

    parts_final_approve: document.getElementById("parts_final_approve")?.value || "",

    parts_final_approve_date: document.getElementById("parts_final_approve_date")?.value || "",

    show_prices: document.getElementById("toggleShowPrices")?.checked || false,

    photos: (state.activePhotoReportPhotos && state.activePhotoReportPhotos.length > 0) ? state.activePhotoReportPhotos : (state.photos || []),

    pump_sets: state.pumpSets || [],

    active_pump_set_id: state.activePumpSetId || null,

    form_instances: state.packageInstances,

    active_instance_id: state.activeInstanceId

  };

}



// =============================================================================

// SAVE DRAFT & SUBMIT & PREVIEWS

// =============================================================================

async function previewCurrentActiveForm() {
  if (_busyActive) return;

  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);

  if (!activeInst) {
    showToast("กรุณากด '+ เพิ่มใบงาน' หรือเลือกแบบฟอร์มที่ต้องการใช้งานก่อนครับ");
    if (typeof openAddFormModal === "function") openAddFormModal();
    return;
  }

  const ticketNo = document.getElementById("sr_request_no")?.value.trim() || state.currentTicket?.TicketNo;

  if (!ticketNo) {
    alert("กรุณาระบุเลขที่ใบงาน (Ticket No.)");
    return;
  }

  if (activeInst.code === "PHOTO_REPORT") {
    await previewPhotoReportPdf();
    return;
  }

  showBusyOverlay(
    `กำลังสร้างพรีวิว ${activeInst.title || activeInst.code}`,
    "ขั้นตอน 1/2: รวบรวมข้อมูลและส่งไปยังเซิร์ฟเวอร์สร้าง PDF...",
    25
  );

  try {
    const data = stripDraftBloat(collectReportData(true));
    updateBusyOverlay("ขั้นตอน 2/2: กำลังเรนเดอร์หน้าเอกสาร PDF...", 55);

    const res = await fetch("/api/reports/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticket_no: ticketNo,
        data: data,
        generate_forms: [activeInst.code],
        form_instances: [activeInst],
        preview_only: true
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      let errMsg = errText;
      try { const errJson = JSON.parse(errText); errMsg = errJson.detail || errText; } catch (_) {}
      throw new Error(errMsg || `Server Error ${res.status}`);
    }
    const result = await res.json();
    updateBusyOverlay("สร้างพรีวิวเรียบร้อยแล้ว!", 100);
    hideBusyOverlay();

    if (result.ok && result.generated_files) {
      const formKey = Object.keys(result.generated_files).find(k => k.startsWith(activeInst.code));
      const url = result.generated_files[formKey] || Object.values(result.generated_files)[0];
      if (url) {
        openPdfModal(`พรีวิว: ${activeInst.title || activeInst.code} - ${ticketNo}`, url);
      } else {
        showToast("ไม่พบไฟล์พรีวิว");
      }
    }
  } catch (e) {
    hideBusyOverlay();
    showToast("เกิดข้อผิดพลาดในการพรีวิว: " + e.message);
  }
}

async function previewFullPackagePdf() {
  if (_busyActive) return;
  if (!state.packageInstances || state.packageInstances.length === 0) {
    showToast("กรุณากด '+ เพิ่มใบงาน' หรือเลือกแบบฟอร์มที่ต้องการใช้งานก่อนพรีวิวชุดรายงานครับ");
    if (typeof openAddFormModal === "function") openAddFormModal();
    return;
  }

  const data = stripDraftBloat(collectReportData(true));
  const ticketNo = data.request_no || document.getElementById("sr_request_no")?.value?.trim() || (state.currentTicket && (state.currentTicket.RequestNo || state.currentTicket.TicketNo || state.currentTicket.TicketKey || state.currentTicket.Title));
  if (!ticketNo || ticketNo === "DRAFT") {
    alert("กรุณาระบุเลขที่งาน (Ticket No.)");
    return;
  }

  const totalForms = state.packageInstances.length;
  showBusyOverlay(
    `กำลังสร้างรายงานรวมฉบับเต็ม (${totalForms} ใบงาน)`,
    "ขั้นตอน 1/2: กำลังสร้าง PDF ทีละใบและรวมเล่มตามลำดับชุดปั๊ม...",
    22
  );

  try {
    const res = await fetch("/api/reports/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticket_no: ticketNo,
        data: data,
        generate_forms: state.packageInstances.map(i => i.code),
        form_instances: state.packageInstances,
        preview_only: true
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      let errMsg = errText;
      try { const errJson = JSON.parse(errText); errMsg = errJson.detail || errText; } catch (_) {}
      throw new Error(errMsg || `Server Error ${res.status}`);
    }
    const result = await res.json();
    updateBusyOverlay("รวมเล่ม PDF เรียบร้อยแล้ว!", 100);
    hideBusyOverlay();

    if (result.ok && result.generated_files) {
      const fullUrl = result.generated_files["ALL_MERGED"] || `/api/download/${ticketNo}/ALL_${ticketNo}.pdf`;
      openPdfModal(`รายงานรวมฉบับเต็ม (Full Package) - ${ticketNo}`, fullUrl);
    } else {
      showToast("สร้างรายงานรวมไม่สำเร็จ");
    }
  } catch (e) {
    hideBusyOverlay();
    showToast("เกิดข้อผิดพลาด: " + e.message);
  }
}

async function saveDraft() {
  if (_busyActive) return;
  const rawData = collectReportData(true);
  const ticketNo = rawData.request_no;
  if (!ticketNo || ticketNo === "DRAFT") {
    alert("กรุณาระบุเลขใบงาน (Ticket No.) ก่อนบันทึก");
    return;
  }

  const data = stripDraftBloat(rawData);

  showBusyOverlay(
    `กำลังบันทึกร่างใบงาน ${ticketNo}`,
    "ขั้นตอน 1/2: บันทึกข้อมูลในเครื่องและส่งซิงค์ขึ้น Google Drive...",
    35
  );

  // 1. Immediately backup to browser localStorage
  try {
    localStorage.setItem(`siamraj_draft_${ticketNo}`, JSON.stringify(data));
    localStorage.setItem(`siamraj_draft_time_${ticketNo}`, new Date().toISOString());
  } catch (le) {
    console.warn("LocalStorage save warning:", le);
  }

  try {
    const res = await fetch("/api/reports/save-draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticket_no: ticketNo, data })
    });
    if (!res.ok) {
      const errText = await res.text();
      let errMsg = errText;
      try { const errJson = JSON.parse(errText); errMsg = errJson.detail || errText; } catch (_) {}
      throw new Error(errMsg || `Server Error ${res.status}`);
    }
    const result = await res.json();
    updateBusyOverlay("บันทึกข้อมูลเรียบร้อยแล้ว!", 100);
    hideBusyOverlay();
    if (result.ok) {
      if (result.saved_at) {
        data._updated_at = result.saved_at;
        state.loadedServerUpdatedAt = result.saved_at;
        state.hasUnsavedEdits = false;
        try {
          localStorage.setItem(`siamraj_draft_${ticketNo}`, JSON.stringify(data));
          localStorage.setItem(`siamraj_draft_time_${ticketNo}`, result.saved_at);
        } catch (_) {}
      }
      showToast(`บันทึกร่างใบงาน ${ticketNo} เรียบร้อยแล้ว (เซฟทั้งเครื่องและคลาวด์)`);
      setTimeout(() => loadReportsList(), 400);
      showSaveSuccessModal(ticketNo);
    }
  } catch (e) {
    hideBusyOverlay();
    showToast(`บันทึกร่างในเครื่องเรียบร้อยแล้ว (เซิร์ฟเวอร์: ${e.message})`);
    showSaveSuccessModal(ticketNo);
  }
}

async function savePhotoReportData() {
  await saveDraft();
}

function showSaveSuccessModal(ticketNo) {
  const modal = document.getElementById("modalSaveSuccess");
  const txt = document.getElementById("saveSuccessTicketText");
  if (txt) {
    txt.innerText = `ระบบบันทึกข้อมูลทุกใบงานของเลขที่ ${ticketNo} เรียบร้อยแล้ว ท่านสามารถกดดูรายงานรวมฉบับเต็มได้ทันที หรือปิดเพื่อกลับมาแก้ไขต่อได้ตลอดเวลา`;
  }
  if (modal) modal.classList.remove("hidden");
  initIcons();
}

function closeSaveSuccessModal() {
  const modal = document.getElementById("modalSaveSuccess");
  if (modal) modal.classList.add("hidden");
}

async function submitAndGenerate() {
  if (_busyActive) return;
  if (!state.packageInstances || state.packageInstances.length === 0) {
    showToast("กรุณากด '+ เพิ่มใบงาน' หรือเลือกแบบฟอร์มที่ต้องการใช้งานก่อนส่งงานออกเอกสาร PDF ครับ");
    if (typeof openAddFormModal === "function") openAddFormModal();
    return;
  }

  // Cancel any pending auto-save timers so a trailing draft sync never reverts SUBMITTED back to DRAFT!
  if (_autoSaveTimer) { clearTimeout(_autoSaveTimer); _autoSaveTimer = null; }
  if (_autoCloudSyncTimer) { clearTimeout(_autoCloudSyncTimer); _autoCloudSyncTimer = null; }
  if (_cloudPhotoSyncTimer) { clearTimeout(_cloudPhotoSyncTimer); _cloudPhotoSyncTimer = null; }

  const data = stripDraftBloat(collectReportData(true));
  const ticketNo = data.request_no || document.getElementById("sr_request_no")?.value?.trim() || (state.currentTicket && (state.currentTicket.RequestNo || state.currentTicket.TicketNo || state.currentTicket.TicketKey || state.currentTicket.Title));
  if (!ticketNo || ticketNo === "DRAFT") {
    alert("กรุณาระบุเลขที่งาน (Ticket No.)");
    return;
  }

  const totalForms = state.packageInstances.length;
  showBusyOverlay(
    `กำลังสร้างและส่งออกเอกสาร ${ticketNo}`,
    `กำลังสร้าง PDF ครบ ${totalForms} ใบงาน รวมเล่ม และอัปโหลดขึ้น Google Drive...`,
    20
  );

  try {
    const res = await fetch("/api/reports/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticket_no: ticketNo,
        data: data,
        generate_forms: state.packageInstances.map(i => i.code),
        form_instances: state.packageInstances,
        preview_only: false
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      let errMsg = errText;
      try { const errJson = JSON.parse(errText); errMsg = errJson.detail || errText; } catch (_) {}
      throw new Error(errMsg || `Server Error ${res.status}`);
    }
    const result = await res.json();
    updateBusyOverlay("สร้างเอกสารและอัปโหลดเรียบร้อยแล้ว!", 100);
    hideBusyOverlay();

    if (result.ok && result.generated_files) {
      const subTs = result.submitted_at || new Date().toISOString();
      state.hasUnsavedEdits = false;
      state.loadedServerUpdatedAt = subTs;
      data._status = "submitted";
      data._updated_at = subTs;
      try {
        localStorage.setItem(`siamraj_draft_${ticketNo}`, JSON.stringify(data));
        localStorage.setItem(`siamraj_draft_time_${ticketNo}`, subTs);
      } catch (_) {}

      if (result.gas_sync_ok === false) {
        showToast("สร้าง PDF บนเซิร์ฟเวอร์แล้ว แต่การอัปโหลดขึ้น Google Drive ขัดข้อง กรุณากดส่งอีกครั้ง", "error");
      } else {
        showToast("บันทึกและอัปเดตไฟล์ PDF ฉบับล่าสุดครบทุกใบขึ้น Google Drive เรียบร้อยแล้ว!");
      }
      setTimeout(() => loadReportsList(), 500);
      const mergedUrl = result.generated_files["ALL_MERGED"] || result.generated_files["FM-EPS-23"];
      const dlName = result.named_filename || `SERVICE_REPORT_${ticketNo}.pdf`;
      if (mergedUrl) {
        openPdfModal(`บันทึกขึ้น Google Drive แล้ว (ครบทุกใบ): ${dlName}`, mergedUrl, dlName);
      }
    }
  } catch (e) {
    hideBusyOverlay();
    showToast("เกิดข้อผิดพลาดในการออก PDF: " + e.message);
  }
}

window._readyExportPdf = null;
window._modalPdfReady = null;

function isMobileBrowser() {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent || "");
}

function triggerRealPdfDownload(downloadUrl, suggestedName, preloadedBlob = null) {
  const safeName = (suggestedName || "service_report.pdf").endsWith(".pdf")
    ? (suggestedName || "service_report.pdf")
    : `${suggestedName}.pdf`;

  if (preloadedBlob instanceof Blob && preloadedBlob.size > 0) {
    try {
      // Force application/octet-stream so Android Chrome saves a real .pdf file into Downloads
      // instead of handing application/pdf straight to WPS Office!
      const octetBlob = new Blob([preloadedBlob], { type: "application/octet-stream" });
      const blobUrl = URL.createObjectURL(octetBlob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = safeName;
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        try { document.body.removeChild(a); } catch (_) {}
        try { URL.revokeObjectURL(blobUrl); } catch (_) {}
      }, 60000);
      return;
    } catch (e) {
      console.warn("Blob download fallback to direct URL:", e);
    }
  }

  if (!downloadUrl) return;
  const sep = downloadUrl.includes("?") ? "&" : "?";
  const hasDl = /[?&]download=1\b/.test(downloadUrl);
  const finalUrl = encodeURI(downloadUrl) + `${sep}${hasDl ? "" : "download=1&"}_t=${Date.now()}`;
  const a = document.createElement("a");
  a.href = finalUrl;
  a.download = safeName;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    try { document.body.removeChild(a); } catch (_) {}
  }, 1500);
}

function openReadyPdfModal(readyObj) {
  window._readyExportPdf = readyObj;
  const modal = document.getElementById("modalCustomerPdfReady");
  if (!modal) return;
  const nameEl = document.getElementById("readyPdfFileName");
  const metaEl = document.getElementById("readyPdfFileMeta");
  const subEl = document.getElementById("readyPdfSubText");
  const shareBtn = document.getElementById("btnReadyPdfShare");

  if (nameEl) nameEl.innerText = readyObj.fileName || "service_report.pdf";
  const sizeKb = readyObj.blob ? Math.max(1, Math.round(readyObj.blob.size / 1024)) : 0;
  const sizeText = sizeKb >= 1024 ? `${(sizeKb / 1024).toFixed(2)} MB` : `${sizeKb} KB`;
  const pumpNote = readyObj.coverPumpsCount > 1 ? ` • หน้าปก ${readyObj.coverPumpsCount} ปั๊ม` : " • รวมหน้าปกหน้า 1";
  if (metaEl) metaEl.innerText = `ไฟล์เอกสาร PDF (${sizeText}) • ${readyObj.countTotal || 1} ใบงาน${pumpNote}`;
  if (subEl) subEl.innerText = "พร้อมส่งต่อเป็นไฟล์ .pdf จริงผ่าน LINE / Email หรือบันทึกลงเครื่อง";

  if (shareBtn) {
    const canNativeShare = Boolean(
      readyObj.file &&
      navigator.share &&
      (!navigator.canShare || navigator.canShare({ files: [readyObj.file] }))
    );
    shareBtn.classList.toggle("hidden", !canNativeShare);
  }

  modal.classList.remove("hidden");
  initIcons();
}

function closeReadyPdfModal() {
  const modal = document.getElementById("modalCustomerPdfReady");
  if (modal) modal.classList.add("hidden");
}

function triggerReadyPdfShare() {
  const ready = window._readyExportPdf;
  if (!ready) return;
  if (ready.file && navigator.share) {
    // CRITICAL FOR ANDROID CHROME: call navigator.share() synchronously inside click handler (0ms delay!)
    // so transient user-gesture activation is 100% valid!
    try {
      const sharePromise = navigator.share({
        title: ready.fileName,
        text: `เอกสารรายงานการบริการ ${ready.fileName}`,
        files: [ready.file]
      });
      sharePromise
        .then(() => {
          showToast("เปิดหน้าต่างส่งไฟล์ PDF เรียบร้อยแล้ว!");
        })
        .catch((err) => {
          if (err && err.name === "AbortError") return;
          console.warn("Native share error:", err);
          showToast("ไม่สามารถเปิดแชร์ตรงได้ กำลังดาวน์โหลดเป็นไฟล์ .pdf แทนครับ");
          triggerReadyPdfDownload();
        });
      return;
    } catch (e) {
      console.warn("Sync share error:", e);
    }
  }
  showToast("เบราว์เซอร์นี้ไม่รองรับการแชร์ไฟล์ตรง กำลังดาวน์โหลดไฟล์ .pdf ให้แทนครับ");
  triggerReadyPdfDownload();
}

function triggerReadyPdfDownload() {
  const ready = window._readyExportPdf;
  if (!ready) return;
  // On Android Chrome, hitting backend ?download=1 (application/octet-stream + Content-Disposition: attachment)
  // OR octet-stream Blob URL saves a clean .pdf file into Downloads without WPS hijacking.
  if (isMobileBrowser() && ready.downloadUrl) {
    triggerRealPdfDownload(ready.downloadUrl, ready.fileName, null);
  } else {
    triggerRealPdfDownload(ready.downloadUrl, ready.fileName, ready.blob || null);
  }
  showToast(`กำลังดาวน์โหลดไฟล์ "${ready.fileName}" ลงเครื่อง (โฟลเดอร์ Downloads)...`, 4000);
}

function previewReadyPdf() {
  const ready = window._readyExportPdf;
  if (!ready) return;
  closeReadyPdfModal();
  openPdfModal(`พรีวิวส่งลูกค้า (${ready.countTotal || 1} ใบ): ${ready.fileName}`, ready.previewUrl, ready.fileName, ready.blob || null);
}

function openCustomerExportModal() {
  if (!state.packageInstances || state.packageInstances.length === 0) {
    showToast("ยังไม่มีใบงานในรายงานนี้ กรุณาเลือกเพิ่มใบงานก่อนครับ");
    if (typeof openAddFormModal === "function") openAddFormModal();
    return;
  }
  saveCurrentActiveInstanceData(true);
  ensurePumpSetsInitialized();

  const listEl = document.getElementById("customerExportChecklist");
  const modal = document.getElementById("modalExportCustomerPdf");
  if (!listEl || !modal) return;

  let html = "";

  // Section 1: Internal / Job-Level documents (default UNCHECKED for customer)
  const expInst = state.packageInstances.find(i => i.code === "FM-EPS-21");
  html += `
    <div class="rounded-xl border border-amber-200 bg-amber-50/40 p-3 space-y-2">
      <div class="text-[11px] font-bold text-amber-800 uppercase tracking-wider flex items-center justify-between">
        <span>เอกสารภายในบริษัท (ปกติไม่ส่งลูกค้า)</span>
        <span class="text-[10px] font-normal text-amber-700">ติ๊กเลือกเพิ่มได้ถ้าต้องการ</span>
      </div>
      <label class="flex items-center space-x-2.5 p-2 rounded-lg bg-white border border-slate-200 hover:border-amber-400 cursor-pointer">
        <input type="checkbox" id="chkExportServiceRequest" data-export-role="internal" onchange="updateCustomerExportCount()" class="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500">
        <span class="px-1.5 py-0.5 rounded bg-slate-700 text-white font-bold text-[10px]">FM-EPS-28</span>
        <span class="font-semibold text-slate-800 flex-1">ใบแจ้งขอรับบริการ (Service Request จาก CRM)</span>
      </label>
      ${expInst ? `
        <label class="flex items-center space-x-2.5 p-2 rounded-lg bg-white border border-slate-200 hover:border-amber-400 cursor-pointer">
          <input type="checkbox" name="chkExportInst" value="${expInst.id}" data-export-role="internal" onchange="updateCustomerExportCount()" class="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500">
          <span class="px-1.5 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px]">FM-EPS-21</span>
          <span class="font-semibold text-slate-800 flex-1">Service Expense (ใบสรุปค่าใช้จ่าย)</span>
        </label>
      ` : ""}
    </div>
  `;

  // Section 2: Pump Sets technical forms & Photo Reports (default CHECKED for customer)
  state.pumpSets.forEach(ps => {
    const formsInSet = state.packageInstances.filter(i => !isJobLevelCode(i.code) && i.pumpSetId === ps.id);
    if (formsInSet.length === 0) return;
    const color = getPumpSetColor(ps);
    const titleExtra = ps.serial_no
      ? ` — S/N: ${ps.serial_no}${ps.pump_model ? ' (' + ps.pump_model + ')' : ''}`
      : (ps.pump_model ? ` — ${ps.pump_brand ? ps.pump_brand + ' ' : ''}${ps.pump_model}` : "");
    const itemsHtml = formsInSet.map(inst => {
      const def = FORM_DEFS[inst.code] || { shortTitle: inst.code, badgeBg: "bg-slate-600" };
      const isInternalPumpForm = (inst.code === "FM-EPS-33");
      const photoNote = (inst.code === "PHOTO_REPORT")
        ? ` <span class="text-[10px] text-purple-600 font-medium">(${(inst.data?.photos || []).length} รูป)</span>`
        : (isInternalPumpForm ? ` <span class="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded font-semibold">เอกสารภายใน</span>` : "");
      return `
        <label class="flex items-center space-x-2.5 p-2 rounded-lg bg-white border border-slate-200 hover:border-emerald-400 cursor-pointer">
          <input type="checkbox" name="chkExportInst" value="${inst.id}" data-export-role="${isInternalPumpForm ? 'internal' : 'customer'}" ${isInternalPumpForm ? '' : 'checked'} onchange="updateCustomerExportCount()" class="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500">
          <span class="px-1.5 py-0.5 rounded ${def.badgeBg} text-white font-bold text-[10px]">${inst.code}</span>
          <span class="font-semibold text-slate-800 flex-1">${def.shortTitle}${photoNote}</span>
        </label>
      `;
    }).join("");

    html += `
      <div class="rounded-xl border border-slate-200 ${color.cardBorder} bg-slate-50/70 p-3 space-y-2">
        <div class="flex items-center space-x-2 text-xs font-bold text-slate-800">
          <span class="w-2.5 h-2.5 rounded-full ${color.dot}"></span>
          <span>${ps.label}${titleExtra}</span>
          <span class="text-[10px] font-normal text-slate-500">(${formsInSet.length} ใบงาน)</span>
        </div>
        <div class="space-y-1.5">${itemsHtml}</div>
      </div>
    `;
  });

  // Section 3: Customer Satisfaction (optional)
  const satInst = state.packageInstances.find(i => i.code === "FM-EPS-45");
  if (satInst) {
    html += `
      <div class="rounded-xl border border-rose-200 bg-rose-50/40 p-3 space-y-2">
        <div class="text-[11px] font-bold text-rose-800 uppercase tracking-wider">แบบประเมินความพึงพอใจ</div>
        <label class="flex items-center space-x-2.5 p-2 rounded-lg bg-white border border-slate-200 hover:border-rose-400 cursor-pointer">
          <input type="checkbox" name="chkExportInst" value="${satInst.id}" data-export-role="satisfaction" onchange="updateCustomerExportCount()" class="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500">
          <span class="px-1.5 py-0.5 rounded bg-rose-600 text-white font-bold text-[10px]">FM-EPS-45</span>
          <span class="font-semibold text-slate-800 flex-1">แบบประเมินความพึงพอใจ</span>
        </label>
      </div>
    `;
  }

  listEl.innerHTML = html;
  updateCustomerExportCount();
  modal.classList.remove("hidden");
  initIcons();
}

function closeCustomerExportModal() {
  const modal = document.getElementById("modalExportCustomerPdf");
  if (modal) modal.classList.add("hidden");
}

function selectCustomerExportPreset(mode) {
  const srChk = document.getElementById("chkExportServiceRequest");
  const instChks = document.querySelectorAll('input[name="chkExportInst"]');
  if (mode === "all") {
    if (srChk) srChk.checked = true;
    instChks.forEach(c => { c.checked = true; });
  } else if (mode === "none") {
    if (srChk) srChk.checked = false;
    instChks.forEach(c => { c.checked = false; });
  } else {
    if (srChk) srChk.checked = false;
    instChks.forEach(c => {
      c.checked = (c.dataset.exportRole === "customer");
    });
  }
  updateCustomerExportCount();
}

function updateCustomerExportCount() {
  const srChk = document.getElementById("chkExportServiceRequest");
  const instChks = Array.from(document.querySelectorAll('input[name="chkExportInst"]:checked'));
  const total = instChks.length + (srChk && srChk.checked ? 1 : 0);
  const badge = document.getElementById("customerExportSelectedCount");
  if (badge) badge.innerText = `เลือกแล้ว ${total} ใบ`;
}

async function shareOrDownloadPdf(pdfUrl, fileName) {
  try {
    const sep = pdfUrl.includes("?") ? "&" : "?";
    const fetchUrl = encodeURI(pdfUrl) + `${sep}_t=${Date.now()}`;
    if (navigator.share && navigator.canShare) {
      const resp = await fetch(fetchUrl);
      if (resp.ok) {
        const blob = await resp.blob();
        const pdfFile = new File([blob], fileName, { type: "application/pdf" });
        if (navigator.canShare({ files: [pdfFile] })) {
          await navigator.share({
            title: fileName,
            text: `เอกสารรายงานการบริการ ${fileName}`,
            files: [pdfFile]
          });
          showToast("เปิดหน้าต่างแชร์ไฟล์ PDF เรียบร้อยแล้ว");
          return true;
        }
      }
    }
  } catch (err) {
    if (err && err.name === "AbortError") return true;
    console.warn("Web Share notice:", err);
  }
  // Fallback on desktop browsers without native file share: open in PDF modal or download
  return false;
}

async function exportCustomerSelectedPdf(mode = "download") {
  if (_busyActive) return;

  const tapStartMs = Date.now();
  const isPreview = (mode === true || mode === "preview");
  const isShare = (mode === "share");

  const includeSrReq = Boolean(document.getElementById("chkExportServiceRequest")?.checked);
  const selectedIds = new Set(Array.from(document.querySelectorAll('input[name="chkExportInst"]:checked')).map(c => c.value));
  const selectedInstances = state.packageInstances.filter(i => selectedIds.has(i.id));

  if (!includeSrReq && selectedInstances.length === 0) {
    alert("กรุณาติ๊กเลือกใบงานอย่างน้อย 1 ใบก่อนส่งออก PDF ครับ");
    return;
  }

  const data = stripDraftBloat(collectReportData(true));
  const ticketNo = data.request_no || document.getElementById("sr_request_no")?.value?.trim() || (state.currentTicket && (state.currentTicket.RequestNo || state.currentTicket.TicketNo));
  if (!ticketNo || ticketNo === "DRAFT") {
    alert("กรุณาระบุเลขที่งาน (Ticket No.)");
    return;
  }

  closeCustomerExportModal();
  const countTotal = selectedInstances.length + (includeSrReq ? 1 : 0);
  showBusyOverlay(
    isPreview
      ? `กำลังสร้างพรีวิวสำหรับลูกค้า (${countTotal} ใบ + หน้าปก)`
      : (isShare ? `กำลังเตรียมไฟล์ PDF เพื่อส่ง/แชร์ (${countTotal} ใบ + หน้าปก)` : `กำลังสร้างไฟล์ PDF ส่งลูกค้า (${countTotal} ใบ + หน้าปก)`),
    "กำลังจัดทำหน้าปกรายงาน (หน้า 1) และรวมเฉพาะใบงานที่เลือก...",
    25
  );

  try {
    const res = await fetch("/api/reports/submit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticket_no: ticketNo,
        data: data,
        generate_forms: selectedInstances.map(i => i.code),
        form_instances: selectedInstances,
        preview_only: true,
        custom_export: true,
        include_service_request: includeSrReq
      })
    });

    if (!res.ok) {
      const errText = await res.text();
      let errMsg = errText;
      try { const errJson = JSON.parse(errText); errMsg = errJson.detail || errText; } catch (_) {}
      throw new Error(errMsg || `Server Error ${res.status}`);
    }
    const result = await res.json();

    if (result.ok) {
      const dlName = result.named_filename || `${ticketNo}.pdf`;
      const previewUrl = result.preview_url || result.generated_files?.CUSTOMER_MERGED;
      const dlUrl = result.download_url || (previewUrl ? `${previewUrl}?download=1` : "");

      // Pre-fetch PDF bytes while overlay is still visible so Share/Download works at 0ms gesture latency on Android!
      let pdfBlob = null;
      let pdfFile = null;
      if (previewUrl) {
        updateBusyOverlay("กำลังเตรียมไฟล์ .pdf ให้พร้อมส่ง...", 85);
        try {
          const sep = previewUrl.includes("?") ? "&" : "?";
          const fResp = await fetch(encodeURI(previewUrl) + `${sep}_t=${Date.now()}`, { cache: "no-store" });
          if (fResp.ok) {
            pdfBlob = await fResp.blob();
            pdfFile = new File([pdfBlob], dlName, { type: "application/pdf" });
          }
        } catch (fe) {
          console.warn("Pre-fetch PDF blob warning:", fe);
        }
      }

      updateBusyOverlay("สร้างไฟล์ PDF ส่งลูกค้าเรียบร้อยแล้ว!", 100);
      hideBusyOverlay();

      const readyObj = {
        blob: pdfBlob,
        file: pdfFile,
        fileName: dlName,
        previewUrl: previewUrl,
        downloadUrl: dlUrl,
        countTotal: countTotal,
        coverPumpsCount: result.cover_pumps_count || 1
      };

      if (isPreview) {
        openPdfModal(`พรีวิวส่งลูกค้า (${countTotal} ใบ + หน้าปก): ${dlName}`, previewUrl, dlName, pdfBlob);
      } else if (isShare) {
        const elapsedMs = Date.now() - tapStartMs;
        // Try immediate share ONLY if still within Android Chrome's transient user-activation window (~3s)
        if (elapsedMs < 3000 && pdfFile && navigator.share && (!navigator.canShare || navigator.canShare({ files: [pdfFile] }))) {
          try {
            await navigator.share({
              title: dlName,
              text: `เอกสารรายงานการบริการ ${dlName}`,
              files: [pdfFile]
            });
            showToast("เปิดหน้าต่างแชร์ไฟล์ PDF เรียบร้อยแล้ว");
            return;
          } catch (sErr) {
            if (sErr && sErr.name === "AbortError") return;
            console.warn("Immediate share expired/blocked, opening 1-tap Ready Modal:", sErr);
          }
        }
        // Open 1-tap Ready Modal so user's fresh tap invokes navigator.share at 0ms (works 100% on Android Chrome!)
        openReadyPdfModal(readyObj);
      } else {
        if (isMobileBrowser()) {
          // On Android/iOS, present the 1-tap Ready Modal (Direct Share to LINE/Email + Safe .pdf Download without WPS)
          openReadyPdfModal(readyObj);
        } else {
          triggerRealPdfDownload(dlUrl, dlName, pdfBlob);
          showToast(`ดาวน์โหลดไฟล์ PDF ส่งลูกค้า "${dlName}" (${countTotal} ใบ + หน้าปก) เรียบร้อยแล้ว!`);
        }
      }
    } else {
      hideBusyOverlay();
    }
  } catch (e) {
    hideBusyOverlay();
    showToast("เกิดข้อผิดพลาดในการส่งออก PDF: " + e.message);
  }
}



// =============================================================================

// DASHBOARD & REPORTS HISTORY

// =============================================================================

async function loadReportsList() {

  const tbody = document.getElementById("reportsHistoryTbody");

  if (!tbody) return;

  // Populate Google Sheet & Google Drive PDF Folder quick-links (non-blocking)
  fetch(`/api/reports/cloud-links?_t=${Date.now()}`, { cache: "no-store" })
    .then(r => r.ok ? r.json() : null)
    .then(info => {
      if (!info) return;
      const sheetBtn = document.getElementById("btnOpenCloudSheet");
      const driveBtn = document.getElementById("btnOpenCloudDriveFolder");
      if (sheetBtn && info.spreadsheet_url) {
        sheetBtn.href = info.spreadsheet_url;
        sheetBtn.classList.remove("hidden");
      }
      if (driveBtn && info.folder_url) {
        driveBtn.href = info.folder_url;
        driveBtn.classList.remove("hidden");
      }
    })
    .catch(() => {});

  try {

    const res = await fetch(`/api/reports?_t=${Date.now()}`, { cache: "no-store" });

    const reports = await res.json();



    const draftsCount = reports.filter(r => r.status === "draft").length;

    const readyCount = reports.filter(r => r.status === "ready" || r.status === "submitted").length;



    // Merge any localStorage drafts that may not be on server (e.g. after container restart)
    try {
      const serverTicketSet = new Set(reports.map(r => String(r.ticket_no)));
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith("siamraj_draft_") && !k.startsWith("siamraj_draft_time_") && !k.startsWith("siamraj_draft_cleared_")) {
          const tNo = k.replace("siamraj_draft_", "");
          if (!serverTicketSet.has(tNo)) {
            const raw = localStorage.getItem(k);
            if (raw) {
              const parsed = JSON.parse(raw);
              const savedTime = localStorage.getItem(`siamraj_draft_time_${tNo}`) || "";
              reports.unshift({
                ticket_no: tNo,
                customer: parsed.customer || "-",
                serviced_by: parsed.tech_name || parsed.serviced_by || "-",
                updated_at: savedTime,
                status: "draft",
                _is_local: true
              });
            }
          }
        }
      }
    } catch (_) {}

    const draftEl = document.getElementById("metricDrafts");
    const readyEl = document.getElementById("metricReady");
    if (draftEl) draftEl.innerText = reports.filter(r => r.status === "draft").length;
    if (readyEl) readyEl.innerText = reports.filter(r => r.status === "ready" || r.status === "submitted").length;



    if (reports.length === 0) {

      tbody.innerHTML = `<tr><td colspan="7" class="p-6 text-center text-slate-400">ยังไม่มีประวัติการส่งรายงาน</td></tr>`;

      return;

    }



    tbody.innerHTML = reports.map(r => `

      <tr class="hover:bg-slate-50">

        <td class="p-3 font-bold text-red-700">${r.ticket_no}</td>

        <td class="p-3 font-medium text-slate-800">${r.customer}</td>

        <td class="p-3 text-slate-600">${r.serviced_by}</td>

        <td class="p-3 text-slate-400">${r.updated_at?.slice(0, 16).replace("T", " ") || "-"}</td>

        <td class="p-3 text-center">

          <span class="px-2 py-0.5 rounded-full font-semibold ${r.status === 'draft' ? 'bg-yellow-100 text-yellow-800' : 'bg-green-100 text-green-800'}">

            ${r.status === 'draft' ? 'ร่าง' : 'พร้อมส่ง'}

          </span>

        </td>

        <td class="p-3 text-center">

          <div class="flex flex-wrap items-center justify-center gap-1">

            ${renderPdfLinks(r.ticket_no, r.generated_files, r.drive_pdf_url)}

          </div>

        </td>

        <td class="p-3 text-center">

          <button onclick="selectTicket('${r.ticket_no}')" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-medium text-xs">

            เปิดดู/แก้ไข

          </button>

        </td>

      </tr>

    `).join("");



    initIcons();

  } catch (e) {

    console.error(e);

  }

}



function renderPdfLinks(ticketNo, files, drivePdfUrl) {

  const links = [];

  if (drivePdfUrl && String(drivePdfUrl).startsWith("http")) {

    links.push(`

      <a href="${drivePdfUrl}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[10px] font-bold inline-flex items-center" title="เปิดไฟล์ PDF ถาวรจาก Google Drive">

        PDF (Drive)

      </a>

    `);

  }

  if (files && Object.keys(files).length > 0) {

    Object.entries(files).forEach(([key, url]) => {

      links.push(`

        <button onclick="openPdfModal('${key} - ${ticketNo}', '${url}')" class="px-1.5 py-0.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded text-[10px] font-bold">

          ${key}

        </button>

      `);

    });

  }

  if (links.length === 0) {

    return `<span class="text-slate-400 text-[11px]">-</span>`;

  }

  return links.join("");

}



// =============================================================================

// MODAL & TOAST

// =============================================================================

let _pdfJsLoadPromise = null;
function ensurePdfJsLoaded() {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (_pdfJsLoadPromise) return _pdfJsLoadPromise;
  _pdfJsLoadPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
    s.onload = () => {
      if (window.pdfjsLib) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(window.pdfjsLib);
      } else {
        reject(new Error("pdfjsLib unavailable"));
      }
    };
    s.onerror = () => reject(new Error("Failed to load PDF.js"));
    document.head.appendChild(s);
  });
  return _pdfJsLoadPromise;
}

let _mobilePdfRenderSeq = 0;
async function renderMobilePdfPreview(safeUrl, preloadedBlob = null) {
  const viewer = document.getElementById("pdfModalMobileViewer");
  const iframe = document.getElementById("pdfModalIframe");
  if (!viewer) return;

  const seq = ++_mobilePdfRenderSeq;
  if (iframe) iframe.classList.add("hidden");
  viewer.classList.remove("hidden");
  viewer.innerHTML = `
    <div class="py-12 text-center text-xs text-slate-600 space-y-2">
      <div class="w-7 h-7 border-3 border-red-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
      <div class="font-semibold">กำลังแสดงตัวอย่าง PDF พอดีจอมือถือ...</div>
    </div>
  `;

  try {
    const pdfjsLib = await ensurePdfJsLoaded();
    if (seq !== _mobilePdfRenderSeq) return;

    let arrayBuf = null;
    if (preloadedBlob instanceof Blob) {
      arrayBuf = await preloadedBlob.arrayBuffer();
    } else {
      const resp = await fetch(safeUrl, { cache: "no-store" });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      arrayBuf = await resp.arrayBuffer();
    }
    if (seq !== _mobilePdfRenderSeq) return;

    const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuf }).promise;
    if (seq !== _mobilePdfRenderSeq) return;

    viewer.innerHTML = "";
    const containerW = Math.max(280, (viewer.clientWidth || window.innerWidth) - 20);
    const dpr = Math.min(window.devicePixelRatio || 2, 2.5);

    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      if (seq !== _mobilePdfRenderSeq) return;
      const page = await pdfDoc.getPage(pageNum);
      const baseVp = page.getViewport({ scale: 1.0 });
      const fitScale = containerW / baseVp.width;
      const vp = page.getViewport({ scale: fitScale * dpr });

      const wrap = document.createElement("div");
      wrap.className = "bg-white rounded-xl shadow-md border border-slate-300 overflow-hidden";

      const badge = document.createElement("div");
      badge.className = "px-3 py-1 bg-slate-100 border-b border-slate-200 text-[10px] font-bold text-slate-500 flex items-center justify-between";
      badge.innerHTML = `<span>หน้า ${pageNum} จาก ${pdfDoc.numPages}</span><span>พอดีหน้าจอ 100%</span>`;

      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      canvas.style.width = "100%";
      canvas.style.height = "auto";
      canvas.style.display = "block";

      wrap.appendChild(badge);
      wrap.appendChild(canvas);
      viewer.appendChild(wrap);

      const ctx = canvas.getContext("2d");
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
    }
  } catch (err) {
    console.warn("[MobilePdfPreview] fallback to iframe:", err);
    if (seq !== _mobilePdfRenderSeq) return;
    viewer.classList.add("hidden");
    if (iframe) {
      iframe.classList.remove("hidden");
      iframe.src = safeUrl;
    }
  }
}

function openPdfModal(title, url, customDownloadFilename = "", preloadedBlob = null) {
  const sep = url.includes("?") ? "&" : "?";
  const safeUrl = encodeURI(url) + `${sep}_t=${Date.now()}`;
  const safeDownloadUrl = encodeURI(url) + `${sep}download=1&_t=${Date.now()}`;
  const titleEl = document.getElementById("pdfModalTitle");
  if (titleEl) titleEl.innerText = title;

  const iframe = document.getElementById("pdfModalIframe");
  const mobileViewer = document.getElementById("pdfModalMobileViewer");
  const useMobileCanvas = (typeof isMobileBrowser === "function" && isMobileBrowser()) || window.innerWidth < 768;
  if (useMobileCanvas && mobileViewer) {
    if (iframe) iframe.src = "about:blank";
    renderMobilePdfPreview(safeUrl, preloadedBlob);
  } else {
    if (mobileViewer) mobileViewer.classList.add("hidden");
    if (iframe) {
      iframe.classList.remove("hidden");
      iframe.src = safeUrl;
    }
  }

  const dlBtn = document.getElementById("pdfModalDownloadBtn");
  if (dlBtn) dlBtn.href = safeDownloadUrl;

  const openTabBtn = document.getElementById("pdfModalOpenTabBtn");
  if (openTabBtn) openTabBtn.href = safeUrl;

  const mobileDlBtn = document.getElementById("pdfModalMobileDlBtn");
  if (mobileDlBtn) mobileDlBtn.href = safeDownloadUrl;

  const mobileTabBtn = document.getElementById("pdfModalMobileTabBtn");
  if (mobileTabBtn) mobileTabBtn.href = safeUrl;

  // Set suggested download filename with Customer name
  const ticketNo = (window.state && window.state.currentTicket && (window.state.currentTicket.RequestNo || window.state.currentTicket.TicketNo)) || document.getElementById("sr_request_no")?.value?.trim() || "";
  const customer = (window.state && window.state.currentTicket && (window.state.currentTicket.Customer || window.state.currentTicket["Organization Name"])) || document.getElementById("sr_customer")?.value?.trim() || "";
  const cleanCust = String(customer).replace(/[\\/:*?"<>|]/g, '').trim();

  let suggestedName = customDownloadFilename || `DOCUMENT_${ticketNo}.pdf`;
  if (!customDownloadFilename && url && (url.includes("ALL_") || url.includes("FULL_PACKAGE_") || url.includes("SERVICE_REPORT_") || url.includes("CUSTOMER_"))) {
    suggestedName = cleanCust ? `${ticketNo} ${cleanCust}.pdf` : `${ticketNo}.pdf`;
  } else if (!customDownloadFilename && url && url.includes("CRM_REQUEST_")) {
    suggestedName = `SERVICE_REQUEST_FORM_${ticketNo}.pdf`;
  } else if (url && url.includes("PHOTO_")) {
    suggestedName = `PHOTO_REPORT_${ticketNo}.pdf`;
  } else if (url && url.includes("SAT_")) {
    suggestedName = `SATISFACTION_${ticketNo}.pdf`;
  }

  if (dlBtn) dlBtn.setAttribute("download", suggestedName);
  if (mobileDlBtn) mobileDlBtn.setAttribute("download", suggestedName);

  // Preload PDF Blob + File in memory so tapping "แชร์ / ส่ง" inside preview modal triggers navigator.share at 0ms!
  window._modalPdfReady = {
    url: url,
    safeUrl: safeUrl,
    downloadUrl: safeDownloadUrl,
    fileName: suggestedName,
    blob: preloadedBlob || null,
    file: (preloadedBlob instanceof Blob) ? new File([preloadedBlob], suggestedName, { type: "application/pdf" }) : null
  };
  if (!preloadedBlob) {
    fetch(safeUrl, { cache: "no-store" })
      .then(r => r.ok ? r.blob() : null)
      .then(b => {
        if (b && window._modalPdfReady && window._modalPdfReady.safeUrl === safeUrl) {
          window._modalPdfReady.blob = b;
          window._modalPdfReady.file = new File([b], suggestedName, { type: "application/pdf" });
        }
      })
      .catch(() => {});
  }

  document.getElementById("pdfModal").classList.remove("hidden");
  initIcons();
  // NOTE: Removed legacy mobile auto-click target="_blank" because it caused Android OS
  // to hijack the screen and open WPS Office instead of letting the user share/save a real .pdf file!
}

function shareCurrentModalPdf() {
  const m = window._modalPdfReady;
  if (!m) return;
  if (m.file && navigator.share && (!navigator.canShare || navigator.canShare({ files: [m.file] }))) {
    try {
      navigator.share({
        title: m.fileName,
        text: `เอกสารรายงานการบริการ ${m.fileName}`,
        files: [m.file]
      })
        .then(() => showToast("เปิดหน้าต่างแชร์ไฟล์ PDF เรียบร้อยแล้ว"))
        .catch(err => {
          if (err && err.name === "AbortError") return;
          console.warn("Modal share fallback:", err);
          triggerRealPdfDownload(m.downloadUrl, m.fileName, isMobileBrowser() ? null : m.blob);
          showToast("ไม่สามารถเปิดแชร์ตรงได้ กำลังดาวน์โหลดเป็นไฟล์ .pdf แทนครับ");
        });
      return;
    } catch (e) {
      console.warn("Modal sync share error:", e);
    }
  }
  // Fallback if blob not yet loaded or browser doesn't support native file share
  shareOrDownloadPdf(m.url, m.fileName).then(ok => {
    if (!ok) {
      triggerRealPdfDownload(m.downloadUrl, m.fileName, isMobileBrowser() ? null : m.blob);
      showToast("กำลังดาวน์โหลดไฟล์ .pdf ลงเครื่องครับ");
    }
  });
}

function downloadCurrentModalPdf(ev) {
  const m = window._modalPdfReady;
  if (!m) return true;
  if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
  triggerRealPdfDownload(m.downloadUrl, m.fileName, isMobileBrowser() ? null : m.blob);
  showToast(`กำลังดาวน์โหลดไฟล์ "${m.fileName}"...`, 3500);
  return false;
}

function closePdfModal() {
  const iframe = document.getElementById("pdfModalIframe");
  if (iframe) iframe.src = "about:blank";
  document.getElementById("pdfModal").classList.add("hidden");
}



function onPhotoJobTypeChange() {
  const sel = document.getElementById("photo_job_type");
  const extra = document.getElementById("photo_job_extra");
  if (!sel || !extra) return;

  const val = sel.value;
  if (val === "ถอดตรวจเช็ค") {
    extra.placeholder = "ระบุเลข Job ถอดตรวจเช็ค (เช่น 215/69)...";
    extra.classList.remove("hidden");
    extra.focus();
  } else if (val === "ประกอบซ่อม") {
    extra.placeholder = "ระบุเลข Job ประกอบซ่อม (เช่น 215/69)...";
    extra.classList.remove("hidden");
    extra.focus();
  } else if (val === "__other__") {
    extra.placeholder = "ระบุประเภทงาน / เลขที่ Job เอง...";
    extra.classList.remove("hidden");
    extra.focus();
  } else {
    extra.value = "";
    extra.classList.add("hidden");
  }
  updatePhotoJobValue();
}

function updatePhotoJobValue() {
  const sel = document.getElementById("photo_job_type");
  const extra = document.getElementById("photo_job_extra");
  const hidden = document.getElementById("photo_job");
  if (!hidden) return;

  const selVal = sel ? sel.value : "";
  const extraVal = extra ? extra.value.trim() : "";

  let combined = "";
  if (selVal === "Start up Commissioning") {
    combined = "Start up Commissioning";
  } else if (selVal === "ถอดตรวจเช็ค" || selVal === "ประกอบซ่อม") {
    combined = extraVal ? `${selVal} ${extraVal}` : selVal;
  } else if (selVal === "__other__") {
    combined = extraVal;
  } else {
    combined = "";
  }

  hidden.value = combined;
  hidden.dispatchEvent(new Event("input", { bubbles: true }));
}

function syncPhotoJobUiFromValue(rawVal) {
  const sel = document.getElementById("photo_job_type");
  const extra = document.getElementById("photo_job_extra");
  const hidden = document.getElementById("photo_job");
  const s = String(rawVal || "").trim();

  if (hidden) hidden.value = s;
  if (!sel || !extra) return;

  if (!s || s === "-") {
    sel.value = "";
    extra.value = "";
    extra.classList.add("hidden");
  } else if (s.toLowerCase() === "start up commissioning") {
    sel.value = "Start up Commissioning";
    extra.value = "";
    extra.classList.add("hidden");
  } else if (s.startsWith("ถอดตรวจเช็ค")) {
    sel.value = "ถอดตรวจเช็ค";
    extra.value = s.slice("ถอดตรวจเช็ค".length).trim();
    extra.placeholder = "ระบุเลข Job ถอดตรวจเช็ค (เช่น 215/69)...";
    extra.classList.remove("hidden");
  } else if (s.startsWith("ประกอบซ่อม")) {
    sel.value = "ประกอบซ่อม";
    extra.value = s.slice("ประกอบซ่อม".length).trim();
    extra.placeholder = "ระบุเลข Job ประกอบซ่อม (เช่น 215/69)...";
    extra.classList.remove("hidden");
  } else {
    sel.value = "__other__";
    extra.value = s;
    extra.placeholder = "ระบุประเภทงาน / เลขที่ Job เอง...";
    extra.classList.remove("hidden");
  }
}

async function previewPhotoReportPdf() {
  if (_busyActive) return;
  const ticketNo = document.getElementById("sr_request_no")?.value.trim() || (state.currentTicket && (state.currentTicket.RequestNo || state.currentTicket.TicketNo)) || document.getElementById("heroRequestInput")?.value.trim() || "DRAFT";
  if (!ticketNo) {
    alert("กรุณาระบุเลขที่ใบงาน (Ticket No.)");
    return;
  }

  saveCurrentActiveInstanceData(true);

  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);
  const instData = (activeInst && activeInst.code === "PHOTO_REPORT" && activeInst.data) ? activeInst.data : {
    customer: document.getElementById("photo_customer")?.value.trim(),
    plant: document.getElementById("photo_plant")?.value.trim(),
    job: document.getElementById("photo_job")?.value.trim() || "",
    date_dmy: document.getElementById("photo_date")?.value.trim(),
    pump_brand: document.getElementById("photo_pump")?.value.trim(),
    model: document.getElementById("photo_model")?.value.trim(),
    serial_no: document.getElementById("photo_serial")?.value.trim(),
    reported_by: document.getElementById("photo_reported_by")?.value.trim() || "",
    recommended: document.getElementById("photo_recommended")?.value.trim() || "",
    page_recommendations: (activeInst && activeInst.data && activeInst.data.page_recommendations) ? activeInst.data.page_recommendations : {},
    photos: state.activePhotoReportPhotos || []
  };

  const activePhotos = (instData.photos && instData.photos.length > 0)
    ? instData.photos
    : ((state.activePhotoReportPhotos && state.activePhotoReportPhotos.length > 0) ? state.activePhotoReportPhotos : []);

  const payload = {
    ...instData,
    ticket_no: ticketNo,
    preview_only: true,
    photos: activePhotos
  };

  showBusyOverlay(
    `กำลังสร้างพรีวิว Photo Report (${activePhotos.length} รูป)`,
    "กำลังจัดหน้ารูปภาพ 4 รูปต่อหน้าและสร้างเอกสาร PDF...",
    25
  );

  try {
    const res = await fetch(`/api/photos/${ticketNo}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      const errText = await res.text();
      let errMsg = errText;
      try { const errJson = JSON.parse(errText); errMsg = errJson.detail || errText; } catch (_) {}
      throw new Error(errMsg || `Server Error ${res.status}`);
    }
    const result = await res.json();
    updateBusyOverlay("สร้าง Photo Report เรียบร้อยแล้ว!", 100);
    hideBusyOverlay();

    if (result.ok && result.pdf_url) {
      const label = activeInst?.customLabel ? ` (${activeInst.customLabel})` : "";
      openPdfModal(`Photo Report${label} - ${ticketNo}`, result.pdf_url);
    } else {
      showToast("สร้างรายงานไม่สำเร็จ");
    }
  } catch (e) {
    hideBusyOverlay();
    console.error(e);
    showToast("เกิดข้อผิดพลาด: " + e.message);
  }
}



async function downloadPhotoReportExcel() {
  const ticketNo = document.getElementById("sr_request_no")?.value.trim() || (state.currentTicket && (state.currentTicket.RequestNo || state.currentTicket.TicketNo)) || document.getElementById("heroRequestInput")?.value.trim() || "DRAFT";
  if (!ticketNo) {
    alert("กรุณาระบุเลขที่ใบงาน (Ticket No.)");
    return;
  }

  saveCurrentActiveInstanceData();



  const activeInst = state.packageInstances.find(i => i.id === state.activeInstanceId);

  const instData = (activeInst && activeInst.code === "PHOTO_REPORT" && activeInst.data) ? activeInst.data : {

    customer: document.getElementById("photo_customer")?.value.trim(),

    plant: document.getElementById("photo_plant")?.value.trim(),

    job: document.getElementById("photo_job")?.value.trim() || "",

    date_dmy: document.getElementById("photo_date")?.value.trim(),

    pump_brand: document.getElementById("photo_pump")?.value.trim(),

    model: document.getElementById("photo_model")?.value.trim(),

    serial_no: document.getElementById("photo_serial")?.value.trim(),

    reported_by: document.getElementById("photo_reported_by")?.value.trim() || "",

    recommended: document.getElementById("photo_recommended")?.value.trim() || "",
    page_recommendations: (activeInst && activeInst.data && activeInst.data.page_recommendations) ? activeInst.data.page_recommendations : {},

    photos: state.activePhotoReportPhotos || []

  };



  showToast("กำลังส่งออกไฟล์ Excel (.xlsx)...");



  const activePhotos = (instData.photos && instData.photos.length > 0)
    ? instData.photos
    : ((state.activePhotoReportPhotos && state.activePhotoReportPhotos.length > 0) ? state.activePhotoReportPhotos : []);

  const payload = {
    ...instData,
    ticket_no: ticketNo,
    photos: activePhotos
  };



  try {

    const res = await fetch(`/api/photos/${ticketNo}/generate`, {

      method: "POST",

      headers: { "Content-Type": "application/json" },

      body: JSON.stringify(payload)

    });

    if (!res.ok) {
      const errText = await res.text();
      let errMsg = errText;
      try { const errJson = JSON.parse(errText); errMsg = errJson.detail || errText; } catch (_) {}
      throw new Error(errMsg || `Server Error ${res.status}`);
    }
    const result = await res.json();

    if (result.ok && result.excel_url) {

      const a = document.createElement("a");

      a.href = result.excel_url + `?t=${Date.now()}`;

      const suffix = activeInst?.customLabel ? `_${activeInst.customLabel}` : (activeInst?.num > 1 ? `_${activeInst.num}` : "");

      a.download = `PHOTO_${ticketNo}${suffix}.xlsx`;

      document.body.appendChild(a);

      a.click();

      document.body.removeChild(a);

      showToast("ดาวน์โหลดไฟล์ Excel เรียบร้อยแล้ว!");

    } else {

      showToast("ส่งออก Excel ไม่สำเร็จ");

    }

  } catch (e) {

    console.error(e);

    showToast("เกิดข้อผิดพลาด: " + e.message);

  }

}



function showToast(text, duration = 3000) {

  const toast = document.getElementById("loadingToast");

  const toastText = document.getElementById("loadingToastText");

  if (!toast || !toastText) return;

  toastText.innerText = text;

  toast.classList.remove("hidden");

  setTimeout(() => {

    toast.classList.add("hidden");

  }, duration);

}



function syncDistance(sourceId, val) {
  const targetId = (sourceId === "exp_gas_distance") ? "exp_distance" : "exp_gas_distance";
  const targetEl = document.getElementById(targetId);
  if (targetEl && targetEl.value !== val) {
    targetEl.value = val;
  }

  // Calculate gas cost: distance * 5
  const dist = parseFloat(val || 0);
  const gasAmt = document.getElementById("exp_amt_gas");
  const chk = document.getElementById("exp_cost_gas");
  if (dist > 0) {
    const cost = dist * 5;
    if (gasAmt && (!gasAmt.value || gasAmt.dataset.auto === "1")) {
      gasAmt.value = cost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      gasAmt.dataset.auto = "1";
    }
    if (chk) chk.checked = true;
  } else {
    if (gasAmt && gasAmt.dataset.auto === "1") {
      gasAmt.value = "";
    }
    if (chk && !dist) chk.checked = false;
  }

  if (typeof saveCurrentActiveInstanceData === "function") {
    saveCurrentActiveInstanceData();
  }
}

function calcExpGas() {
  const distVal = document.getElementById("exp_gas_distance")?.value || document.getElementById("exp_distance")?.value || "";
  syncDistance("exp_gas_distance", distVal);
}

function parseExpTimeToMinutes(rawStr) {
  if (!rawStr) return null;
  let s = String(rawStr).trim().replace(/น\.?$/i, "").replace(/\s+/g, "");
  if (!s || s === "-") return null;
  let h = null, m = null;
  // Formats: 08:30, 8:30, 08.30, 8.30
  let match = s.match(/^(\d{1,2})[:.](\d{2})$/);
  if (match) {
    h = parseInt(match[1], 10);
    m = parseInt(match[2], 10);
  } else if (/^(\d{1,2})[:.](\d)$/.test(s)) {
    // Shorthand 1-digit minute: e.g. 8.3 -> 08:30, 9.4 -> 09:40 (digits 0-5 = tens of minutes)
    const sm = s.match(/^(\d{1,2})[:.](\d)$/);
    h = parseInt(sm[1], 10);
    const d1 = parseInt(sm[2], 10);
    if (d1 >= 6) return null;
    m = d1 * 10;
  } else if (/^\d{3,4}$/.test(s)) {
    // Formats: 0830, 830, 1700
    h = parseInt(s.slice(0, -2), 10);
    m = parseInt(s.slice(-2), 10);
  } else if (/^\d{1,2}$/.test(s)) {
    // Format: 8, 17
    h = parseInt(s, 10);
    m = 0;
  } else {
    return null;
  }
  if (isNaN(h) || isNaN(m) || h < 0 || h > 24 || m < 0 || m >= 60) return null;
  if (h === 24 && m > 0) return null;
  return h * 60 + m;
}

function formatExpDurationThai(diffMin) {
  if (diffMin === null || diffMin === undefined || isNaN(diffMin)) return "";
  const total = Math.max(0, Math.round(diffMin));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h > 0 && m > 0) return `${h} ชม. ${m} น.`;
  if (h > 0) return `${h} ชม.`;
  return `${m} น.`;
}

function calcExpTimeRow(prefix) {
  const startEl = document.getElementById(`${prefix}_start`);
  const endEl = document.getElementById(`${prefix}_end`);
  const totEl = document.getElementById(`${prefix}_total`);
  if (!startEl || !endEl || !totEl) return;

  const startMin = parseExpTimeToMinutes(startEl.value);
  const endMin = parseExpTimeToMinutes(endEl.value);
  if (startMin === null || endMin === null) return;

  let diffMin = endMin - startMin;
  if (diffMin < 0) diffMin += 24 * 60; // Support overnight shifts (e.g. 22:00 -> 02:00)

  totEl.value = formatExpDurationThai(diffMin);
  totEl.dispatchEvent(new Event("input", { bubbles: true }));
}

function normalizeLeadingDecimalString(val) {
  if (val === null || val === undefined) return val;
  const s = String(val).trim();
  // Auto-prepend 0 for leading-decimal numbers like .5, .3., .2, .7, .05, -.5, +.02
  const m = s.match(/^([+-]?)\.(\d+)\.?$/);
  if (m) {
    return `${m[1]}0.${m[2]}`;
  }
  return val;
}

function normalizeInputLeadingDecimal(el, dispatchEvents = true) {
  if (!el || el.tagName !== "INPUT" || el._normalizingDecimal) return;
  const t = (el.type || "text").toLowerCase();
  if (!["text", "number", "search", "tel"].includes(t)) return;
  const cur = el.value;
  if (!cur || !cur.includes(".")) return;
  const fixed = normalizeLeadingDecimalString(cur);
  if (fixed !== cur) {
    el._normalizingDecimal = true;
    try {
      el.value = fixed;
      if (dispatchEvents) {
        el.dispatchEvent(new Event("input", { bubbles: true }));
      }
    } finally {
      el._normalizingDecimal = false;
    }
  }
}

function normalizeAllLeadingDecimalInputs() {
  document.querySelectorAll("input").forEach(el => normalizeInputLeadingDecimal(el, false));
}

function initAutoLeadingZeroDecimals() {
  if (window._autoLeadingZeroInit) return;
  window._autoLeadingZeroInit = true;
  const handler = (e) => {
    if (e && e.target) normalizeInputLeadingDecimal(e.target, true);
  };
  document.addEventListener("blur", handler, true);
  document.addEventListener("change", handler, true);
}

// =============================================================================
// GOOGLE SHEETS & APPS SCRIPT SETTINGS (HYBRID DATABASE)
// =============================================================================

async function openGasModal() {
  const modal = document.getElementById("modalGasSettings");
  if (modal) modal.classList.remove("hidden");
  await loadGasConfig();
  initIcons();
}

function closeGasModal() {
  const modal = document.getElementById("modalGasSettings");
  if (modal) modal.classList.add("hidden");
}

async function loadGasConfig() {
  try {
    const res = await fetch("/api/gas/config");
    if (!res.ok) return;
    const cfg = await res.json();
    const input = document.getElementById("inputGasWebappUrl");
    const chk = document.getElementById("chkGasEnabled");
    const dot = document.getElementById("gasStatusDot");
    const text = document.getElementById("gasStatusText");
    const last = document.getElementById("gasLastSyncText");
    
    if (input) input.value = cfg.webapp_url || "";
    if (chk) chk.checked = !!cfg.enabled;
    
    if (cfg.enabled && cfg.webapp_url) {
      if (dot) dot.className = "w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse";
      if (text) {
        text.innerText = "เชื่อมต่อ Google Sheets แล้ว (พร้อมซิงค์อัตโนมัติ)";
        text.className = "font-semibold text-emerald-700";
      }
    } else {
      if (dot) dot.className = "w-2.5 h-2.5 rounded-full bg-slate-400";
      if (text) {
        text.innerText = "ยังไม่ได้เชื่อมต่อ (วาง Web App URL ด้านล่าง)";
        text.className = "font-semibold text-slate-600";
      }
    }
    
    if (last && cfg.last_synced) {
      const d = new Date(cfg.last_synced);
      last.innerText = "ซิงค์ล่าสุด: " + d.toLocaleTimeString('th-TH');
    }
  } catch (e) {
    console.error("loadGasConfig error:", e);
  }
}

async function testGasUrl() {
  const input = document.getElementById("inputGasWebappUrl");
  const url = input ? input.value.trim() : "";
  if (!url) {
    alert("กรุณากรอก Google Apps Script Web App URL ก่อนกดทดสอบครับ");
    return;
  }
  const btn = document.getElementById("btnGasTest");
  if (btn) btn.innerText = "กำลังทดสอบ...";
  try {
    const res = await fetch("/api/gas/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ webapp_url: url })
    });
    const result = await res.json();
    if (result.ok) {
      alert("เชื่อมต่อสำเร็จ! Google Apps Script ตอบรับเป็นปกติ\nจำนวนข้อมูลในแผ่นงาน: " + (result.response?.total_records || 0) + " รายการ");
      const dot = document.getElementById("gasStatusDot");
      const text = document.getElementById("gasStatusText");
      if (dot) dot.className = "w-2.5 h-2.5 rounded-full bg-emerald-500";
      if (text) text.innerText = "เชื่อมต่อสำเร็จ (ออนไลน์)";
    } else {
      alert("ไม่สามารถเชื่อมต่อได้: " + (result.error || result.text || "Status " + result.status_code) + "\n\nคำแนะนำ: กรุณาตรวจสอบว่าเลือก Who has access เป็น Anyone ในขั้นตอน Deploy หรือยังครับ");
    }
  } catch (err) {
    alert("เกิดข้อผิดพลาดในการทดสอบ: " + err);
  } finally {
    if (btn) btn.innerText = "🔍 ทดสอบการเชื่อมต่อ (Test)";
  }
}

async function saveGasSettings() {
  const input = document.getElementById("inputGasWebappUrl");
  const chk = document.getElementById("chkGasEnabled");
  const url = input ? input.value.trim() : "";
  const enabled = chk ? chk.checked : true;
  
  const btn = document.getElementById("btnGasSave");
  if (btn) btn.innerText = "กำลังบันทึก...";
  try {
    const res = await fetch("/api/gas/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ webapp_url: url, enabled: enabled })
    });
    const result = await res.json();
    if (result.ok) {
      showToast("บันทึกการตั้งค่า Google Sheets เรียบร้อยแล้ว", 3000);
      closeGasModal();
    } else {
      alert("บันทึกไม่สำเร็จ: " + (result.detail || "Error"));
    }
  } catch (err) {
    alert("เกิดข้อผิดพลาด: " + err);
  } finally {
    if (btn) btn.innerText = "บันทึกการตั้งค่า";
  }
}

// =============================================================================
// DISASSEMBLY -> ASSEMBLY CARRY-OVER (FM-EPS-25 + FM-EPS-31 ONLY)
// =============================================================================

window._detectedDisassemblyMatch = null;
window._modalDisassemblyCandidates = [];

function dismissDisassemblyBanner() {
  window._detectedDisassemblyMatch = null;
  const b = document.getElementById("disassemblyCarryOverBanner");
  if (b) b.classList.add("hidden");
}

function extractClientJobHint(detailStr) {
  const s = String(detailStr || "").trim();
  let m = s.match(/job\.?\s*[:#\-]?\s*0*(\d{1,5})\s*[/\-]\s*(\d{2,4})/i);
  if (!m) {
    m = s.match(/(?:^|[^\d/\-])0*(\d{1,4})\s*[/\-]\s*(6[5-9]|7\d|25\d{2})(?:$|[^\d/\-])/);
  }
  if (m) return `${parseInt(m[1], 10)}-${m[2]}`;
  return "";
}

async function checkAutoDisassemblyCarryOver(ticketObj, activeReqNo) {
  try {
    const det = String(ticketObj?.ProblemDetail || ticketObj?.Description || ticketObj?.Detail || ticketObj?.["Detail of work"] || "").trim();
    const jobHint = extractClientJobHint(det);
    const isAssembly = det.includes("ประกอบ");
    if (!jobHint || !isAssembly) return;

    // Skip banner if user already imported both FM-EPS-25 and FM-EPS-31 with Incoming data from another ticket
    const hasCarried25 = state.packageInstances.some(i => i.code === "FM-EPS-25" && i.data?.parts_incoming_req_no && i.data.parts_incoming_req_no !== activeReqNo);
    const hasCarried31 = state.packageInstances.some(i => i.code === "FM-EPS-31" && i.data?.insp_incoming_req_no && i.data.insp_incoming_req_no !== activeReqNo);
    if (hasCarried25 && hasCarried31) return;

    const cust = String(ticketObj?.Customer || ticketObj?.["Organization Name"] || "").trim();
    const qs = new URLSearchParams({
      job_no: jobHint,
      detail: det,
      exclude_ticket: activeReqNo || "",
      customer: cust
    });
    const res = await fetch(`/api/reports/lookup-disassembly?${qs.toString()}`, { cache: "no-store" });
    if (!res.ok) return;
    const json = await res.json();
    if (!json.ok || !json.found || !json.match) return;

    const m = json.match;
    window._detectedDisassemblyMatch = m;

    const banner = document.getElementById("disassemblyCarryOverBanner");
    const titleEl = document.getElementById("carryOverBannerTitle");
    const descEl = document.getElementById("carryOverBannerDesc");
    if (!banner || !titleEl || !descEl) return;

    const jobLabel = m.job_no ? `Job ${m.job_no}` : "";
    titleEl.innerText = `Request ${m.source_ticket_no}${jobLabel ? " (" + jobLabel + ")" : ""} — ${m.source_customer}`;

    const badges = [];
    if (m.has_fm25) badges.push(`รายการเปลี่ยนชิ้นส่วน (${m.parts_count} รายการ)`);
    if (m.has_fm31) badges.push(`Inspection Report (${m.insp_rows_count || 19} จุด)`);
    const pumpStr = [m.pump_profile?.pump_brand, m.pump_profile?.pump_model].filter(Boolean).join(" ");
    descEl.innerText = `พบเอกสารต้นทาง: ${badges.join(" + ")}${pumpStr ? " • ปั๊ม: " + pumpStr : ""} — กดดึงมากรอกช่อง Final ต่อได้เลย (ไม่แก้ไขไฟล์ต้นฉบับ)`;

    banner.classList.remove("hidden");
    initIcons();
  } catch (e) {
    console.warn("[DisassemblyAutoCheck] notice:", e);
  }
}

function applyDetectedDisassemblyCarryOver() {
  if (!window._detectedDisassemblyMatch) return;
  applyDisassemblyCarryOver(window._detectedDisassemblyMatch);
}

function openImportDisassemblyModal() {
  const modal = document.getElementById("modalImportDisassembly");
  const input = document.getElementById("inputImportDisassemblyQuery");
  const resBox = document.getElementById("importDisassemblyResultBox");
  if (!modal) return;

  if (resBox) {
    resBox.innerHTML = "";
    resBox.classList.add("hidden");
  }
  const curDetail = String(state.currentTicket?.ProblemDetail || state.currentTicket?.Description || state.currentTicket?.Detail || state.currentTicket?.["Detail of work"] || "").trim();
  const hint = extractClientJobHint(curDetail);
  if (input) {
    input.value = hint || "";
  }
  modal.classList.remove("hidden");
  initIcons();
  if (hint) {
    searchDisassemblyJob();
  } else if (input) {
    setTimeout(() => input.focus(), 80);
  }
}

function closeImportDisassemblyModal() {
  const modal = document.getElementById("modalImportDisassembly");
  if (modal) modal.classList.add("hidden");
}

async function searchDisassemblyJob() {
  const input = document.getElementById("inputImportDisassemblyQuery");
  const resBox = document.getElementById("importDisassemblyResultBox");
  const btn = document.getElementById("btnSearchDisassembly");
  if (!input || !resBox) return;

  const q = input.value.trim();
  if (!q) {
    alert("กรุณากรอกเลข Job (เช่น 1-69) หรือเลข Request งานถอดเดิมครับ");
    input.focus();
    return;
  }

  const curTicket = document.getElementById("sr_request_no")?.value?.trim() || state.currentTicket?.TicketNo || "";
  const curCust = document.getElementById("sr_customer")?.value?.trim() || state.currentTicket?.Customer || "";

  if (btn) btn.disabled = true;
  resBox.classList.remove("hidden");
  resBox.innerHTML = `<div class="p-4 text-center text-slate-500 font-medium">กำลังค้นหางานถอดตรวจเช็คจากเซิร์ฟเวอร์และ Google Drive...</div>`;

  try {
    const qs = new URLSearchParams({
      job_no: q,
      exclude_ticket: curTicket,
      customer: curCust
    });
    const res = await fetch(`/api/reports/lookup-disassembly?${qs.toString()}`, { cache: "no-store" });
    const json = await res.json();

    if (!json.ok || !json.found || !json.candidates || json.candidates.length === 0) {
      resBox.innerHTML = `
        <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 space-y-1">
          <div class="font-bold">ไม่พบงานถอดตรวจเช็คที่ตรงกัน</div>
          <div class="text-[11px] text-amber-800">${json.reason || "ลองตรวจสอบเลข Job (เช่น 1-69) หรือกรอกเลข Request ของงานถอดโดยตรงครับ"}</div>
        </div>
      `;
      return;
    }

    window._modalDisassemblyCandidates = json.candidates;
    resBox.innerHTML = json.candidates.map((m, idx) => {
      const pumpLabel = [m.pump_profile?.pump_brand, m.pump_profile?.pump_model, m.pump_profile?.serial_no ? `S/N: ${m.pump_profile.serial_no}` : ""].filter(Boolean).join(" • ") || "-";
      const formBadges = [
        m.has_fm25 ? `<span class="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold border border-amber-200">FM-EPS-25 (${m.parts_count} รายการ)</span>` : "",
        m.has_fm31 ? `<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">FM-EPS-31 (${m.insp_rows_count || 19} จุด)</span>` : ""
      ].filter(Boolean).join(" ");

      return `
        <div class="p-4 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-2.5 ${idx > 0 ? 'mt-2.5' : ''}">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <div class="flex items-center space-x-2">
              <span class="font-mono font-bold text-sm text-indigo-800">Request ${m.source_ticket_no}</span>
              ${m.job_no ? `<span class="px-2 py-0.5 rounded bg-indigo-600 text-white font-bold text-[10px]">Job ${m.job_no}</span>` : ""}
            </div>
            <span class="text-[10px] text-slate-500">${m.source_updated_at ? m.source_updated_at.slice(0, 10) : ""}</span>
          </div>
          <div class="text-xs font-bold text-slate-800">${m.source_customer}</div>
          <div class="text-[11px] text-slate-600">งานเดิม: ${m.source_detail}</div>
          <div class="text-[11px] text-slate-700 font-medium">ปั๊ม: ${pumpLabel}</div>
          <div class="flex flex-wrap items-center gap-1.5 pt-0.5">${formBadges}</div>
          <button type="button" onclick="applyDisassemblyCarryOver(window._modalDisassemblyCandidates[${idx}])" class="w-full py-2.5 px-4 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 shadow-sm transition cursor-pointer">
            <i data-lucide="download" class="w-4 h-4"></i>
            <span>ดึง 2 ใบนี้ (FM-EPS-25 + FM-EPS-31) มากรอก Final ต่อ</span>
          </button>
        </div>
      `;
    }).join("");
    initIcons();
  } catch (e) {
    resBox.innerHTML = `<div class="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700">เกิดข้อผิดพลาดในการค้นหา: ${e.message}</div>`;
  } finally {
    if (btn) btn.disabled = false;
  }
}

function applyDisassemblyCarryOver(matchObj) {
  if (!matchObj) return;
  saveCurrentActiveInstanceData(true);
  const activePs = ensurePumpSetsInitialized();
  const currentReqNo = document.getElementById("sr_request_no")?.value?.trim() || state.currentTicket?.TicketNo || "";
  const todayIso = new Date().toISOString().split("T")[0];

  // 1. Carry over Pump Profile into the active Pump Set (without clobbering already-typed non-empty fields unless empty)
  const pp = matchObj.pump_profile || {};
  const setPsIfPresent = (key, val) => {
    const s = String(val || "").trim();
    if (s && s !== "-") activePs[key] = s;
  };
  setPsIfPresent("pump_brand", pp.pump_brand);
  setPsIfPresent("pump_model", pp.pump_model);
  setPsIfPresent("serial_no", pp.serial_no);
  setPsIfPresent("pump_code", pp.pump_code);
  setPsIfPresent("motor_brand", pp.motor_brand);
  setPsIfPresent("motor_kw", pp.motor_kw);
  setPsIfPresent("motor_rpm", pp.motor_rpm);
  setPsIfPresent("motor_max_amp", pp.motor_max_amp);
  setPsIfPresent("gear_brand", pp.gear_brand);
  setPsIfPresent("gear_ratio", pp.gear_ratio);
  setPsIfPresent("gear_model", pp.gear_model);
  setPsIfPresent("gear_serial", pp.gear_serial);
  const knownBrands = ["VIKING", "GOULDS", "ROBUSCHI", "SUNDYNE"];
  if (activePs.pump_brand) {
    activePs.pump_brand_is_other = !knownBrands.includes(activePs.pump_brand.toUpperCase());
  }

  let focusInstId = null;
  const importedNames = [];

  // 2. Carry over FM-EPS-25 (รายการเปลี่ยนชิ้นส่วน): preserve ALL Incoming + Parts, pre-fill Final Request No. & Date!
  if (matchObj.has_fm25 && matchObj.fm25_data) {
    const d25 = JSON.parse(JSON.stringify(matchObj.fm25_data));
    d25.parts_incoming_req_no = d25.parts_incoming_req_no || matchObj.source_ticket_no;
    d25.parts_final_req_no = currentReqNo;
    d25.parts_final_date = todayIso;
    d25.parts_final_approve_date = todayIso;
    if (!d25.parts_job_no && matchObj.job_no) d25.parts_job_no = matchObj.job_no;
    d25._carried_from_ticket = matchObj.source_ticket_no;

    let inst25 = state.packageInstances.find(i => i.code === "FM-EPS-25" && i.pumpSetId === activePs.id);
    if (inst25) {
      inst25.data = d25;
    } else {
      const def = FORM_DEFS["FM-EPS-25"];
      inst25 = {
        id: "inst_" + Date.now() + "_25",
        code: "FM-EPS-25",
        title: def.title,
        num: state.packageInstances.filter(i => i.code === "FM-EPS-25").length + 1,
        pumpSetId: activePs.id,
        customLabel: activePs.label,
        data: d25
      };
      state.packageInstances.push(inst25);
    }
    focusInstId = inst25.id;
    importedNames.push("รายการเปลี่ยนชิ้นส่วน");
  }

  // 3. Carry over FM-EPS-31 (Inspection Report): preserve ALL Incoming A/B + Specs + Sign-offs, pre-fill Final Request No. & Date!
  if (matchObj.has_fm31 && matchObj.fm31_data) {
    const d31 = JSON.parse(JSON.stringify(matchObj.fm31_data));
    d31.insp_incoming_req_no = d31.insp_incoming_req_no || matchObj.source_ticket_no;
    d31.insp_final_req_no = currentReqNo;
    d31.insp_final_date = todayIso;
    d31.insp_approve_final_date = todayIso;
    d31._carried_from_ticket = matchObj.source_ticket_no;

    let inst31 = state.packageInstances.find(i => i.code === "FM-EPS-31" && i.pumpSetId === activePs.id);
    if (inst31) {
      inst31.data = d31;
    } else {
      const def = FORM_DEFS["FM-EPS-31"];
      inst31 = {
        id: "inst_" + (Date.now() + 1) + "_31",
        code: "FM-EPS-31",
        title: def.title,
        num: state.packageInstances.filter(i => i.code === "FM-EPS-31").length + 1,
        pumpSetId: activePs.id,
        customLabel: activePs.label,
        data: d31
      };
      state.packageInstances.push(inst31);
    }
    if (!focusInstId) focusInstId = inst31.id;
    importedNames.push("Inspection Report");
  }

  closeImportDisassemblyModal();
  dismissDisassemblyBanner();
  renderPackageTabs();
  renderPumpProfileCard();

  if (focusInstId) {
    state.activeInstanceId = null;
    selectPackageInstance(focusInstId);
  }
  syncDraftAfterFormChange();

  const jobTxt = matchObj.job_no ? ` (Job ${matchObj.job_no})` : "";
  showToast(`ดึง ${importedNames.join(" + ")} จากงานถอด ${matchObj.source_ticket_no}${jobTxt} เรียบร้อย! เติมเลข Request ฝั่ง Final (${currentReqNo}) ให้แล้วครับ`, 5000);
}
