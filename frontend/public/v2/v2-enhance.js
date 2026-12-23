/* ============================================================================
   Siamraj Service Report — v2 Non-Intrusive Organization Enhancements
   Works cleanly on top of production /app.js without modifying any v1 logic.
   ============================================================================ */

(function () {
  function setCustomerCardOpen(isOpen) {
    const card = document.getElementById("customerInfoCard");
    const body = document.getElementById("v2CustomerInfoBody");
    const label = document.getElementById("v2CustomerToggleText");
    const chev = document.getElementById("v2CustomerChevron");
    if (!card || !body) return;

    if (isOpen) {
      body.classList.remove("hidden");
      card.classList.add("is-open");
      if (label) label.innerText = "พับเก็บ";
      if (chev) chev.style.transform = "rotate(180deg)";
    } else {
      body.classList.add("hidden");
      card.classList.remove("is-open");
      if (label) label.innerText = "แก้ไขข้อมูลลูกค้า";
      if (chev) chev.style.transform = "rotate(0deg)";
    }
  }

  window.toggleV2CustomerCard = function () {
    const body = document.getElementById("v2CustomerInfoBody");
    if (!body) return;
    setCustomerCardOpen(body.classList.contains("hidden"));
  };

  function refreshV2CustomerSummary() {
    const sumEl = document.getElementById("v2CustomerSummaryText");
    if (!sumEl) return;
    const req = (document.getElementById("sr_request_no")?.value || "").trim();
    const cust = (document.getElementById("sr_customer")?.value || "").trim();
    const contact = (document.getElementById("sr_contact_person")?.value || "").trim();
    const tel = (document.getElementById("sr_contact_no")?.value || "").trim();

    const parts = [];
    if (req) parts.push(`#${req}`);
    if (cust && cust !== "-") parts.push(cust);
    if (contact && contact !== "-") parts.push(`ผู้ติดต่อ: ${contact}`);
    if (tel && tel !== "-") parts.push(tel);

    sumEl.innerText = parts.length > 0
      ? parts.join("  •  ")
      : "ดึงข้อมูลลูกค้าอัตโนมัติจาก CRM (กดเพื่อกรอกหรือแก้ไข)";
  }

  function hookTicketSelectionForAutoCollapse() {
    const banner = document.getElementById("activeTicketBanner");
    if (!banner) return;

    // Watch when activeTicketBanner becomes visible (a CRM ticket was loaded)
    // and smoothly collapse the redundant Customer Info inputs so forms sit higher on screen!
    let lastBannerHidden = banner.classList.contains("hidden");
    const obs = new MutationObserver(() => {
      const nowHidden = banner.classList.contains("hidden");
      refreshV2CustomerSummary();
      if (lastBannerHidden && !nowHidden) {
        // Ticket just loaded from CRM: collapse Customer Info card automatically for tidy workspace!
        setTimeout(() => {
          refreshV2CustomerSummary();
          const custVal = (document.getElementById("sr_customer")?.value || "").trim();
          if (custVal && custVal !== "-") {
            setCustomerCardOpen(false);
          }
        }, 180);
      }
      lastBannerHidden = nowHidden;
    });
    obs.observe(banner, { attributes: true, attributeFilter: ["class", "style"] });

    // Keep summary live whenever user edits customer fields
    ["sr_request_no", "sr_customer", "sr_plant", "sr_contact_person", "sr_contact_no", "sr_date"].forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener("input", refreshV2CustomerSummary);
        el.addEventListener("change", refreshV2CustomerSummary);
      }
    });

    // If user clicks "Manual Draft" (skipToManualForm), keep Customer Info open so they can type!
    if (typeof window.skipToManualForm === "function") {
      const origSkip = window.skipToManualForm;
      window.skipToManualForm = function (...args) {
        const res = origSkip.apply(this, args);
        setCustomerCardOpen(true);
        refreshV2CustomerSummary();
        return res;
      };
    }
  }

  function hookBomPopupModal() {
    const bomModal = document.getElementById("bomPartsCatalogCard");
    if (!bomModal) return;

    const updateSelectedCount = () => {
      const cntEl = document.getElementById("v2BomSelectedCount");
      if (cntEl && window.state && Array.isArray(window.state.parts)) {
        cntEl.innerText = String(window.state.parts.length);
      }
    };

    const syncBodyScrollLock = () => {
      const isOpen = !bomModal.classList.contains("hidden");
      document.body.style.overflow = isOpen ? "hidden" : "";
      if (isOpen) {
        updateSelectedCount();
        if (typeof window.initIcons === "function") {
          setTimeout(() => window.initIcons(), 50);
        }
      }
    };

    const obs = new MutationObserver(syncBodyScrollLock);
    obs.observe(bomModal, { attributes: true, attributeFilter: ["class"] });

    // Keep selected count in sync whenever parts table updates
    if (typeof window.renderPartsTable === "function") {
      const origRenderParts = window.renderPartsTable;
      window.renderPartsTable = function (...args) {
        const res = origRenderParts.apply(this, args);
        updateSelectedCount();
        return res;
      };
    }

    // Close on Escape key for PC convenience
    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !bomModal.classList.contains("hidden")) {
        if (typeof window.closeBomCatalogCard === "function") {
          window.closeBomCatalogCard();
        }
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    refreshV2CustomerSummary();
    hookTicketSelectionForAutoCollapse();
    hookBomPopupModal();
    if (typeof window.initIcons === "function") {
      setTimeout(() => window.initIcons(), 150);
    }
  });
})();
