const DEFAULT_TOTAL_STALLS = 200;
const MAX_STALLS = 2000;
const STORAGE_KEY = "au_organic_stalls_v1";
const TOTAL_STALLS_KEY = "au_organic_total_stalls_v1";
const SCOUT_NAME_KEY = "au_organic_scout_name";
const SYNC_CFG_KEY = "au_organic_sync_cfg";
const POLL_INTERVAL_MS = 6000;

const REQUIREMENTS = [
  { id: "web", label: "Web Application" },
  { id: "marketing", label: "Marketing" },
  { id: "both", label: "Both" }
];

const OUTCOMES = [
  { id: "agreed", label: "✓ Agreed", shortLabel: "Agreed" },
  { id: "reach_later", label: "⏰ Reach Later", shortLabel: "Reach Later" },
  { id: "not_needed", label: "✕ Not Needed", shortLabel: "Not Needed" }
];

const PLATFORMS = [
  { id: "amazon", label: "Amazon" },
  { id: "blinkit", label: "Blinkit" },
  { id: "bigbasket", label: "BigBasket" },
  { id: "other", label: "Other" }
];

let totalStalls = loadTotalStalls();
let stalls = loadLocalStalls();
let activeFilter = "all";
let searchQuery = "";
let editingStalls = new Set();
let pollTimer = null;
let supabaseClient = null;
let supabaseChannel = null;
let activeCameraStall = null;
let cameraStream = null;
let syncCfg = loadSyncConfig();

// DOM references
const stallsGrid = document.getElementById("stallsGrid");
const emptyState = document.getElementById("emptyState");
const scoutNameInput = document.getElementById("scoutNameInput");
const jumpInput = document.getElementById("jumpInput");
const jumpBtn = document.getElementById("jumpBtn");
const searchInput = document.getElementById("searchInput");
const totalStallsDisplay = document.getElementById("totalStallsDisplay");
const bottomTotalStalls = document.getElementById("bottomTotalStalls");
const tabAllLabel = document.getElementById("tabAllLabel");
const addOneStallBtn = document.getElementById("addOneStallBtn");
const addFiveStallsBtn = document.getElementById("addFiveStallsBtn");
const addTenStallsBtn = document.getElementById("addTenStallsBtn");
const openBinBtn = document.getElementById("openBinBtn");
const binCountTop = document.getElementById("binCountTop");
const openBinBottomBtn = document.getElementById("openBinBottomBtn");
const bottomAddOneBtn = document.getElementById("bottomAddOneBtn");
const bottomAddTenBtn = document.getElementById("bottomAddTenBtn");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const syncBanner = document.getElementById("syncBanner");
const syncBannerText = document.getElementById("syncBannerText");
const syncDot = document.getElementById("syncDot");
const syncStatusText = document.getElementById("syncStatusText");
const syncStatusBtn = document.getElementById("syncStatusBtn");
const openSyncFromBanner = document.getElementById("openSyncFromBanner");

const syncModal = document.getElementById("syncModal");
const closeSyncModal = document.getElementById("closeSyncModal");
const syncModeSelect = document.getElementById("syncModeSelect");
const supabaseFieldsWrap = document.getElementById("supabaseFieldsWrap");
const supabaseUrlInput = document.getElementById("supabaseUrlInput");
const supabaseKeyInput = document.getElementById("supabaseKeyInput");
const syncUrlWrap = document.getElementById("syncUrlWrap");
const syncUrlInput = document.getElementById("syncUrlInput");
const copyShareLinkBtn = document.getElementById("copyShareLinkBtn");
const saveSyncBtn = document.getElementById("saveSyncBtn");
const refreshNowBtn = document.getElementById("refreshNowBtn");

const cameraFileInput = document.getElementById("cameraFileInput");
const cameraModal = document.getElementById("cameraModal");
const cameraModalTitle = document.getElementById("cameraModalTitle");
const cameraFallbackMsg = document.getElementById("cameraFallbackMsg");
const cameraVideoWrap = document.getElementById("cameraVideoWrap");
const closeCameraModal = document.getElementById("closeCameraModal");
const cameraVideo = document.getElementById("cameraVideo");
const capturePhotoBtn = document.getElementById("capturePhotoBtn");
const modalFileInput = document.getElementById("modalFileInput");

const photoModal = document.getElementById("photoModal");
const photoModalTitle = document.getElementById("photoModalTitle");
const photoModalImg = document.getElementById("photoModalImg");
const closePhotoModal = document.getElementById("closePhotoModal");

const binModal = document.getElementById("binModal");
const binList = document.getElementById("binList");
const closeBinModal = document.getElementById("closeBinModal");
const closeBinFooterBtn = document.getElementById("closeBinFooterBtn");
const restoreAllBinBtn = document.getElementById("restoreAllBinBtn");

function loadTotalStalls() {
  try {
    const saved = Number(localStorage.getItem(TOTAL_STALLS_KEY));
    if (Number.isInteger(saved) && saved >= DEFAULT_TOTAL_STALLS && saved <= MAX_STALLS) {
      return saved;
    }
  } catch {
    // Ignore storage error
  }
  return DEFAULT_TOTAL_STALLS;
}

function saveTotalStalls() {
  try {
    localStorage.setItem(TOTAL_STALLS_KEY, String(totalStalls));
  } catch {
    // Ignore storage error
  }
}

function createEmptyStall(num) {
  return {
    stallNumber: num,
    checked: false,
    shopName: "",
    sellerName: "",
    mobile: "",
    email: "",
    notes: "",
    requirement: "",
    status: "",
    hasWebsite: false,
    platforms: [],
    otherPlatform: "",
    photo: "",
    deleted: false,
    attendedBy: "",
    updatedAt: ""
  };
}

function ensureStallsUpTo(count) {
  const capped = Math.min(MAX_STALLS, Math.max(DEFAULT_TOTAL_STALLS, count));
  if (capped > totalStalls) {
    totalStalls = capped;
    saveTotalStalls();
  }
  for (let i = 1; i <= totalStalls; i++) {
    if (!stalls[i]) {
      stalls[i] = createEmptyStall(i);
    }
  }
}

function loadLocalStalls() {
  const base = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      for (const key of Object.keys(parsed)) {
        const num = Number(key);
        if (Number.isInteger(num) && num >= 1 && num <= MAX_STALLS && parsed[key]) {
          if (num > totalStalls) totalStalls = num;
          base[num] = { ...createEmptyStall(num), ...parsed[key], stallNumber: num };
        }
      }
    }
  } catch {
    // Ignore corrupted storage
  }
  for (let i = 1; i <= totalStalls; i++) {
    if (!base[i]) base[i] = createEmptyStall(i);
  }
  return base;
}

function saveLocalStalls() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stalls));
  } catch {
    // Fallback if many photos fill browser ~5MB localStorage quota
    try {
      const compact = {};
      for (let i = 1; i <= totalStalls; i++) {
        if (stalls[i]) compact[i] = { ...stalls[i], photo: "" };
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage errors
    }
  }
}

function loadSyncConfig() {
  const params = new URLSearchParams(window.location.search);
  const querySbUrl = params.get("sb_url");
  const querySbKey = params.get("sb_key");
  if (querySbUrl && querySbKey) {
    const cfg = {
      mode: "supabase",
      supabaseUrl: normalizeSupabaseUrl(querySbUrl),
      supabaseAnonKey: querySbKey.trim(),
      url: ""
    };
    localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(cfg));
    return cfg;
  }

  const querySyncUrl = params.get("sync");
  if (querySyncUrl) {
    const cfg = { mode: "apps_script", url: querySyncUrl.trim() };
    localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(cfg));
    return cfg;
  }

  try {
    const saved = JSON.parse(localStorage.getItem(SYNC_CFG_KEY) || "null");
    if (saved && saved.mode) return saved;
  } catch {
    // Ignore invalid JSON
  }

  // Auto-use built-in server when served over http(s) if available
  return {
    mode: window.location.protocol.startsWith("http") ? "auto" : "local",
    url: ""
  };
}

function saveSyncConfig(cfg) {
  syncCfg = cfg;
  localStorage.setItem(SYNC_CFG_KEY, JSON.stringify(cfg));
}

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.remove("hidden");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => toast.classList.add("hidden"), 2800);
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getScoutName() {
  return (scoutNameInput.value || "").trim() || "Teammate";
}

function matchesFilter(stall) {
  if (stall.deleted) return false;
  if (activeFilter === "unvisited" && stall.checked) return false;
  if (activeFilter === "visited" && !stall.checked) return false;
  if (activeFilter === "agreed" && stall.status !== "agreed") return false;
  if (activeFilter === "reach_later" && stall.status !== "reach_later") return false;
  if (activeFilter === "not_needed" && stall.status !== "not_needed") return false;
  if (activeFilter === "web" && stall.requirement !== "web") return false;
  if (activeFilter === "marketing" && stall.requirement !== "marketing") return false;
  if (activeFilter === "both" && stall.requirement !== "both") return false;

  if (searchQuery) {
    const q = searchQuery.toLowerCase();
    const numMatch = String(stall.stallNumber) === q || `#${stall.stallNumber}` === q;
    const textMatch =
      stall.shopName.toLowerCase().includes(q) ||
      stall.sellerName.toLowerCase().includes(q) ||
      stall.mobile.toLowerCase().includes(q) ||
      stall.email.toLowerCase().includes(q) ||
      (stall.otherPlatform || "").toLowerCase().includes(q) ||
      stall.attendedBy.toLowerCase().includes(q);
    if (!numMatch && !textMatch) return false;
  }
  return true;
}

function updateStats() {
  let activeTotal = 0;
  let deletedCount = 0;
  let visited = 0;
  let agreed = 0;
  let later = 0;
  let notNeeded = 0;
  let web = 0;
  let mkt = 0;
  let both = 0;

  for (let i = 1; i <= totalStalls; i++) {
    const s = stalls[i];
    if (!s) continue;
    if (s.deleted) {
      deletedCount++;
      continue;
    }
    activeTotal++;
    if (s.checked) visited++;
    if (s.status === "agreed") agreed++;
    if (s.status === "reach_later") later++;
    if (s.status === "not_needed") notNeeded++;
    if (s.requirement === "web") web++;
    if (s.requirement === "marketing") mkt++;
    if (s.requirement === "both") both++;
  }

  const pct = activeTotal > 0 ? Math.round((visited / activeTotal) * 100) : 0;
  document.getElementById("progressLabel").innerHTML = `<strong>${visited}</strong> / ${activeTotal} stalls visited`;
  document.getElementById("progressPercent").textContent = `${pct}%`;
  document.getElementById("progressFill").style.width = `${pct}%`;
  const progressBar = document.getElementById("progressBar");
  progressBar.setAttribute("aria-valuemax", String(activeTotal));
  progressBar.setAttribute("aria-valuenow", String(visited));

  document.getElementById("countAgreed").textContent = String(agreed);
  document.getElementById("countLater").textContent = String(later);
  document.getElementById("countNotNeeded").textContent = String(notNeeded);
  document.getElementById("countRemaining").textContent = String(activeTotal - visited);
  document.getElementById("countWeb").textContent = String(web);
  document.getElementById("countMkt").textContent = String(mkt);
  document.getElementById("countBoth").textContent = String(both);

  if (totalStallsDisplay) totalStallsDisplay.textContent = String(activeTotal);
  if (bottomTotalStalls) bottomTotalStalls.textContent = String(totalStalls);
  if (tabAllLabel) tabAllLabel.textContent = `All (${activeTotal})`;
  if (binCountTop) binCountTop.textContent = String(deletedCount);
  if (openBinBottomBtn) {
    openBinBottomBtn.classList.toggle("hidden", deletedCount === 0);
    openBinBottomBtn.textContent = `🗑 Open Bin (${deletedCount})`;
  }
  if (binModal && !binModal.classList.contains("hidden")) {
    renderBinList();
  }
  if (jumpInput) {
    jumpInput.max = String(totalStalls);
    jumpInput.placeholder = `1–${totalStalls}`;
  }
}

function getCardClassName(stall) {
  const classes = ["stall-card"];
  if (stall.checked) classes.push("is-checked");
  if (stall.status) classes.push(`status-${stall.status}`);
  return classes.join(" ");
}

function buildStallCardHtml(stall) {
  const locked = stall.checked && !editingStalls.has(stall.stallNumber);
  const outcomeObj = OUTCOMES.find((o) => o.id === stall.status);
  const visitText = stall.checked
    ? `Visited${stall.attendedBy ? ` by ${escapeHtml(stall.attendedBy)}` : ""}`
    : "Pending visit";
  const statusText = outcomeObj ? `${outcomeObj.shortLabel} · ${visitText}` : visitText;

  const reqButtonsHtml = REQUIREMENTS.map((req) => {
    const selected = stall.requirement === req.id ? "selected" : "";
    return `
      <button
        type="button"
        class="req-btn ${selected}"
        data-action="select-req"
        data-req="${req.id}"
        ${locked ? "disabled" : ""}
      >${req.label}</button>
    `;
  }).join("");

  const outcomeButtonsHtml = OUTCOMES.map((out) => {
    const selected = stall.status === out.id ? "selected" : "";
    return `
      <button
        type="button"
        class="outcome-btn ${selected}"
        data-action="select-status"
        data-status="${out.id}"
        ${locked ? "disabled" : ""}
      >${out.label}</button>
    `;
  }).join("");

  const activePlatforms = Array.isArray(stall.platforms) ? stall.platforms : [];
  const platformChecksHtml = PLATFORMS.map((plat) => {
    const isChecked = activePlatforms.includes(plat.id);
    return `
      <label class="platform-pill${isChecked ? " selected" : ""}${locked ? " is-disabled" : ""}">
        <input
          type="checkbox"
          data-action="toggle-platform"
          data-platform="${plat.id}"
          ${isChecked ? "checked" : ""}
          ${locked ? "disabled" : ""}
        />
        <span>${plat.label}</span>
      </label>
    `;
  }).join("");

  const hasDraftData = Boolean(
    stall.shopName ||
    stall.sellerName ||
    stall.mobile ||
    stall.email ||
    stall.notes ||
    stall.requirement ||
    stall.status ||
    stall.hasWebsite ||
    activePlatforms.length ||
    stall.otherPlatform ||
    stall.photo
  );

  const miniActionsHtml = stall.checked
    ? editingStalls.has(stall.stallNumber)
      ? `<button type="button" class="mini-btn" data-action="done-edit">Done</button>
         <button type="button" class="mini-btn" data-action="uncheck">Uncheck</button>
         <button type="button" class="mini-btn danger" data-action="delete-stall" title="Delete Stall #${stall.stallNumber}">🗑 Delete</button>`
      : `<button type="button" class="mini-btn" data-action="edit">Edit</button>
         <button type="button" class="mini-btn danger" data-action="delete-stall" title="Delete Stall #${stall.stallNumber}">🗑 Delete</button>`
    : `${hasDraftData ? `<button type="button" class="mini-btn" data-action="clear-stall">Clear</button>` : ""}
       <button type="button" class="mini-btn danger" data-action="delete-stall" title="Delete Stall #${stall.stallNumber}">🗑 Delete</button>`;

  return `
    <div class="stall-layout">
      <div class="stall-check-col">
        <span class="stall-num">#${stall.stallNumber}</span>
        <label class="stall-checkbox-wrap" title="${stall.checked ? "Checked (locked to avoid duplicates)" : "Check stall as visited"}">
          <input
            type="checkbox"
            class="stall-checkbox"
            data-action="toggle-check"
            ${stall.checked ? "checked" : ""}
            ${locked ? "disabled" : ""}
          />
        </label>
        ${stall.checked ? `<span class="lock-tag">${locked ? "Locked" : "Editing"}</span>` : ""}
      </div>

      <div class="stall-body">
        <div class="stall-header-meta">
          <span class="status-pill">${statusText}</span>
          <div class="card-mini-actions">${miniActionsHtml}</div>
        </div>

        <div class="fields-grid">
          <div class="field-box">
            <label for="shop-${stall.stallNumber}">Shop Name</label>
            <input
              id="shop-${stall.stallNumber}"
              type="text"
              data-field="shopName"
              placeholder="e.g. Green Harvest"
              value="${escapeHtml(stall.shopName)}"
              ${locked ? "disabled" : ""}
            />
          </div>

          <div class="field-box">
            <label for="seller-${stall.stallNumber}">Seller Name</label>
            <input
              id="seller-${stall.stallNumber}"
              type="text"
              data-field="sellerName"
              placeholder="Farmer / owner name"
              value="${escapeHtml(stall.sellerName)}"
              ${locked ? "disabled" : ""}
            />
          </div>

          <div class="field-box">
            <label for="mobile-${stall.stallNumber}">Mobile Number</label>
            <input
              id="mobile-${stall.stallNumber}"
              type="tel"
              inputmode="tel"
              data-field="mobile"
              placeholder="10-digit mobile"
              value="${escapeHtml(stall.mobile)}"
              ${locked ? "disabled" : ""}
            />
          </div>

          <div class="field-box">
            <label for="email-${stall.stallNumber}">Email (Optional)</label>
            <input
              id="email-${stall.stallNumber}"
              type="email"
              data-field="email"
              placeholder="Optional email"
              value="${escapeHtml(stall.email)}"
              ${locked ? "disabled" : ""}
            />
          </div>

          <div class="field-box full">
            <label for="notes-${stall.stallNumber}">Requirement Notes / Remarks</label>
            <textarea
              id="notes-${stall.stallNumber}"
              data-field="notes"
              placeholder="Extra details (products sold, follow-up time, etc.)"
              ${locked ? "disabled" : ""}
            >${escapeHtml(stall.notes)}</textarea>
          </div>
        </div>

        <div class="presence-section">
          <label class="has-website-label">
            <input
              type="checkbox"
              data-action="toggle-has-website"
              ${stall.hasWebsite ? "checked" : ""}
              ${locked ? "disabled" : ""}
            />
            <span>Already has a Website</span>
          </label>

          <div>
            <div class="req-title">Selling on Other Platforms</div>
            <div class="platform-checks">
              ${platformChecksHtml}
            </div>
          </div>

          ${
            activePlatforms.includes("other")
              ? `<input
                   type="text"
                   class="other-platform-input"
                   data-field="otherPlatform"
                   placeholder="Enter other platform (e.g. Zepto, Flipkart, Swiggy Instamart)"
                   value="${escapeHtml(stall.otherPlatform)}"
                   ${locked ? "disabled" : ""}
                 />`
              : ""
          }
        </div>

        <div class="req-section">
          <div class="req-title">Requirement Option</div>
          <div class="req-options">
            ${reqButtonsHtml}
          </div>
        </div>

        <div class="req-section">
          <div class="req-title">Stall Response (Color Status)</div>
          <div class="status-options">
            ${outcomeButtonsHtml}
          </div>
        </div>

        <div class="photo-section">
          <div class="photo-actions-row">
            <label class="camera-btn${locked ? " is-disabled" : ""}" data-action="camera-label">
              📷 ${stall.photo ? "Retake Photo" : "Take Stall Photo"}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                class="sr-only-input"
                data-action="stall-file-input"
                ${locked ? "disabled" : ""}
              />
            </label>
            ${
              stall.photo && !locked
                ? `<button type="button" class="mini-btn danger" data-action="remove-photo">Remove Photo</button>`
                : ""
            }
          </div>
          ${
            stall.photo
              ? `<div class="photo-preview-wrap">
                   <img
                     class="stall-photo-preview"
                     src="${stall.photo}"
                     alt="Stall #${stall.stallNumber} photo"
                     data-action="view-photo"
                   />
                   <div class="photo-caption-bar">
                     <span>Stall #${stall.stallNumber} Photo</span>
                     <span>Tap image to zoom</span>
                   </div>
                 </div>`
              : ""
          }
        </div>

        <div class="card-footer">
          <button
            type="button"
            class="req-none-btn ${stall.requirement === "none" ? "selected" : ""}"
            data-action="select-req"
            data-req="none"
            ${locked ? "disabled" : ""}
          >${stall.requirement === "none" ? "✓ No Requirement" : "No Requirement"}</button>

          ${
            !stall.checked
              ? `<button type="button" class="save-check-btn" data-action="save-check">✓ Check &amp; Save Stall</button>`
              : editingStalls.has(stall.stallNumber)
              ? `<button type="button" class="save-check-btn" data-action="done-edit">Save Changes</button>`
              : ""
          }
        </div>
      </div>
    </div>
  `;
}

function renderAllStalls() {
  ensureStallsUpTo(totalStalls);
  const fragment = document.createDocumentFragment();
  let visibleCount = 0;

  for (let i = 1; i <= totalStalls; i++) {
    const stall = stalls[i];
    if (!matchesFilter(stall)) continue;
    visibleCount++;

    const card = document.createElement("article");
    card.id = `stall-${i}`;
    card.dataset.stall = String(i);
    card.className = getCardClassName(stall);
    card.innerHTML = buildStallCardHtml(stall);
    fragment.appendChild(card);
  }

  stallsGrid.innerHTML = "";
  stallsGrid.appendChild(fragment);
  emptyState.classList.toggle("hidden", visibleCount > 0);
  updateStats();
}

function rerenderCard(num) {
  ensureStallsUpTo(num);
  const existing = document.getElementById(`stall-${num}`);
  const stall = stalls[num];
  if (!existing) {
    renderAllStalls();
    return;
  }
  if (!matchesFilter(stall)) {
    existing.remove();
    emptyState.classList.toggle("hidden", stallsGrid.children.length > 0);
    updateStats();
    return;
  }
  existing.className = getCardClassName(stall);
  existing.innerHTML = buildStallCardHtml(stall);
  updateStats();
}

function normalizeSupabaseUrl(url) {
  return String(url || "")
    .trim()
    .replace(/\/rest\/v1\/?$/i, "")
    .replace(/\/+$/, "");
}

function isRemoteNewer(remoteUpdatedAt, localUpdatedAt) {
  if (!remoteUpdatedAt) return false;
  if (!localUpdatedAt) return true;
  const rMs = Date.parse(remoteUpdatedAt);
  const lMs = Date.parse(localUpdatedAt);
  if (!Number.isNaN(rMs) && !Number.isNaN(lMs)) {
    return rMs > lMs;
  }
  return remoteUpdatedAt > localUpdatedAt;
}

function parsePlatformsField(val) {
  if (Array.isArray(val)) return val.filter(Boolean);
  if (typeof val === "string" && val.trim()) {
    return val.split(",").map((s) => s.trim()).filter(Boolean);
  }
  return [];
}

function supabaseRowToStall(row) {
  return {
    stallNumber: Number(row.stall_number),
    checked: Boolean(row.checked),
    shopName: row.shop_name || "",
    sellerName: row.seller_name || "",
    mobile: row.mobile || "",
    email: row.email || "",
    notes: row.notes || "",
    requirement: row.requirement || "",
    status: row.status || "",
    hasWebsite: Boolean(row.has_website),
    platforms: parsePlatformsField(row.platforms),
    otherPlatform: row.other_platform || "",
    photo: row.photo || "",
    deleted: Boolean(row.deleted),
    attendedBy: row.attended_by || "",
    updatedAt: row.updated_at || ""
  };
}

function getSupabaseHeaders() {
  const key = syncCfg.supabaseAnonKey || "";
  const headers = {
    "Content-Type": "application/json",
    apikey: key
  };
  // Legacy anon keys are JWTs; sb_publishable_ keys must only be sent in the apikey header
  if (key.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

function stopSupabaseRealtime() {
  if (supabaseClient && supabaseChannel) {
    supabaseClient.removeChannel(supabaseChannel);
  }
  supabaseChannel = null;
}

function ensureSupabaseClient() {
  const baseUrl = normalizeSupabaseUrl(syncCfg.supabaseUrl);
  if (!baseUrl || !syncCfg.supabaseAnonKey) return null;
  if (window.supabase && typeof window.supabase.createClient === "function") {
    supabaseClient = window.supabase.createClient(baseUrl, syncCfg.supabaseAnonKey);
  }
  return supabaseClient;
}

function startSupabaseRealtime() {
  stopSupabaseRealtime();
  const client = ensureSupabaseClient();
  if (!client) return;

  supabaseChannel = client
    .channel("stalls-live")
    .on(
      "postgres_changes",
      { event: "*", schema: "public", table: "stalls" },
      (payload) => {
        if (!payload.new) return;
        const incoming = supabaseRowToStall(payload.new);
        const num = incoming.stallNumber;
        if (!num || num < 1 || num > MAX_STALLS) return;
        ensureStallsUpTo(num);
        if (editingStalls.has(num)) return;

        const activeEl = document.activeElement;
        const activeCard = activeEl ? activeEl.closest(".stall-card") : null;
        const activeNum = activeCard ? Number(activeCard.dataset.stall) : null;
        if (num === activeNum && !incoming.checked) return;

        if (
          !stalls[num].pendingSync &&
          (isRemoteNewer(incoming.updatedAt, stalls[num].updatedAt) ||
            (incoming.checked && !stalls[num].checked && !stalls[num].deleted))
        ) {
          stalls[num] = { ...incoming, pendingSync: false };
          saveLocalStalls();
          rerenderCard(num);
        }
      }
    )
    .subscribe((status) => {
      if (status === "SUBSCRIBED") {
        setSyncBadge("online", "Supabase Live");
      }
    });
}

async function pushStallToSupabase(stall, { forceUnlock = false, wasChecked = false } = {}) {
  const baseUrl = normalizeSupabaseUrl(syncCfg.supabaseUrl);
  if (!baseUrl || !syncCfg.supabaseAnonKey) return { ok: false };

  try {
    const res = await fetch(`${baseUrl}/rest/v1/rpc/upsert_stall`, {
      method: "POST",
      headers: getSupabaseHeaders(),
      body: JSON.stringify({
        p_stall_number: stall.stallNumber,
        p_checked: Boolean(stall.checked),
        p_shop_name: stall.shopName || "",
        p_seller_name: stall.sellerName || "",
        p_mobile: stall.mobile || "",
        p_email: stall.email || "",
        p_notes: stall.notes || "",
        p_requirement: stall.requirement || "",
        p_status: stall.status || "",
        p_has_website: Boolean(stall.hasWebsite),
        p_platforms: Array.isArray(stall.platforms) ? stall.platforms.join(",") : "",
        p_other_platform: stall.otherPlatform || "",
        p_photo: stall.photo || "",
        p_deleted: Boolean(stall.deleted),
        p_attended_by: stall.attendedBy || "",
        p_was_checked: Boolean(wasChecked),
        p_force_unlock: Boolean(forceUnlock)
      })
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      if (res.status === 404 || errText.includes("upsert_stall") || errText.includes("p_deleted")) {
        showToast("Supabase schema needs update: run latest supabase-schema.sql in SQL Editor.");
      }
      throw new Error(`Supabase RPC error (${res.status})`);
    }
    const data = await res.json();

    if (data && data.conflict && data.stall) {
      const serverStall = supabaseRowToStall(data.stall);
      stalls[stall.stallNumber] = { ...serverStall, pendingSync: false };
      saveLocalStalls();
      rerenderCard(stall.stallNumber);
      showToast(`Stall #${stall.stallNumber} was already checked by ${serverStall.attendedBy || "a teammate"}!`);
      return { ok: false, conflict: true };
    }
    if (data && data.stall) {
      stalls[stall.stallNumber] = { ...supabaseRowToStall(data.stall), pendingSync: false };
      saveLocalStalls();
      rerenderCard(stall.stallNumber);
    }
    setSyncBadge("online", "Supabase Live");
    return { ok: true };
  } catch {
    stall.pendingSync = true;
    saveLocalStalls();
    setSyncBadge("error", "Sync Offline (Saved Locally)");
    return { ok: false };
  }
}

async function pullFromSupabase(silent = true) {
  const baseUrl = normalizeSupabaseUrl(syncCfg.supabaseUrl);
  if (!baseUrl || !syncCfg.supabaseAnonKey) return;

  try {
    const res = await fetch(`${baseUrl}/rest/v1/stalls?select=*&order=stall_number.asc`, {
      headers: getSupabaseHeaders(),
      cache: "no-store"
    });
    if (!res.ok) throw new Error("Supabase fetch failed");
    const rows = await res.json();
    const changedStalls = [];
    const activeEl = document.activeElement;
    const activeCard = activeEl ? activeEl.closest(".stall-card") : null;
    const activeStallNum = activeCard ? Number(activeCard.dataset.stall) : null;

    const pendingToPush = [];
    for (const row of rows) {
      const remote = supabaseRowToStall(row);
      const i = remote.stallNumber;
      if (i < 1 || i > MAX_STALLS) continue;
      ensureStallsUpTo(i);
      if (editingStalls.has(i)) continue;
      if (i === activeStallNum && !remote.checked) continue;

      const local = stalls[i];
      if (local.pendingSync && !isRemoteNewer(remote.updatedAt, local.updatedAt)) {
        pendingToPush.push(local);
        continue;
      }

      if (
        isRemoteNewer(remote.updatedAt, local.updatedAt) ||
        (remote.checked && !local.checked && !local.deleted)
      ) {
        stalls[i] = { ...remote, pendingSync: false };
        changedStalls.push(i);
      }
    }

    for (const pending of pendingToPush) {
      await pushStallToSupabase(pending, {
        forceUnlock: Boolean(pending.deleted || !pending.checked),
        wasChecked: Boolean(pending.checked)
      });
    }

    if (changedStalls.length > 0) {
      saveLocalStalls();
      if (changedStalls.length > 20) {
        renderAllStalls();
      } else {
        changedStalls.forEach((num) => rerenderCard(num));
      }
    }
    setSyncBadge("online", "Supabase Live");
    if (!silent) showToast("Synced latest stall updates from Supabase!");
  } catch {
    setSyncBadge("error", "Supabase Error (Local Backup)");
    if (!silent) showToast("Could not reach Supabase. Saved locally.");
  }
}

async function pushStallToRemote(stall, options = {}) {
  if (syncCfg.mode === "supabase") {
    return pushStallToSupabase(stall, options);
  }
  const { forceUnlock = false, wasChecked = false } = options;
  const endpoint = getActiveEndpoint();
  if (!endpoint) return { ok: true, local: true };

  try {
    // Use text/plain for Google Apps Script to avoid CORS preflight failures
    const isAppsScript = syncCfg.mode === "apps_script";
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": isAppsScript ? "text/plain;charset=utf-8" : "application/json"
      },
      body: JSON.stringify({
        action: "upsert",
        forceUnlock,
        wasChecked,
        stall
      })
    });
    const data = await res.json();
    if (data && data.conflict && data.stall) {
      stalls[stall.stallNumber] = { ...createEmptyStall(stall.stallNumber), ...data.stall, pendingSync: false };
      saveLocalStalls();
      rerenderCard(stall.stallNumber);
      showToast(`Stall #${stall.stallNumber} was already checked by ${data.stall.attendedBy || "a teammate"}!`);
      return { ok: false, conflict: true };
    }
    if (data && data.stall) {
      stalls[stall.stallNumber] = { ...createEmptyStall(stall.stallNumber), ...data.stall, pendingSync: false };
      saveLocalStalls();
    }
    setSyncBadge("online", syncCfg.mode === "apps_script" ? "Google Sheet Live" : "Team Server Live");
    return { ok: true };
  } catch {
    stall.pendingSync = true;
    saveLocalStalls();
    setSyncBadge("error", "Sync Offline (Saved Locally)");
    return { ok: false };
  }
}

async function pullFromRemote(silent = true) {
  if (syncCfg.mode === "supabase") {
    return pullFromSupabase(silent);
  }
  const endpoint = getActiveEndpoint();
  if (!endpoint) return;

  try {
    const res = await fetch(endpoint, { cache: "no-store" });
    if (!res.ok) throw new Error("Sync fetch failed");
    const data = await res.json();
    const remoteMap = data.stalls || data;
    const changedStalls = [];
    const activeEl = document.activeElement;
    const activeCard = activeEl ? activeEl.closest(".stall-card") : null;
    const activeStallNum = activeCard ? Number(activeCard.dataset.stall) : null;

    const remoteMax = Math.max(
      totalStalls,
      ...Object.keys(remoteMap).map((k) => Number(k)).filter((n) => Number.isInteger(n) && n <= MAX_STALLS)
    );
    ensureStallsUpTo(remoteMax);

    const pendingToPush = [];
    for (let i = 1; i <= totalStalls; i++) {
      const remote = remoteMap[i] || remoteMap[String(i)];
      if (!remote) continue;
      if (editingStalls.has(i)) continue;
      if (i === activeStallNum && !remote.checked) continue;

      const local = stalls[i];
      const remoteTime = remote.updatedAt || "";
      const localTime = local.updatedAt || "";

      if (local.pendingSync && !isRemoteNewer(remoteTime, localTime)) {
        pendingToPush.push(local);
        continue;
      }

      if (
        isRemoteNewer(remoteTime, localTime) ||
        (remote.checked && !local.checked && !local.deleted)
      ) {
        stalls[i] = { ...createEmptyStall(i), ...remote, stallNumber: i, pendingSync: false };
        changedStalls.push(i);
      }
    }

    for (const pending of pendingToPush) {
      await pushStallToRemote(pending, {
        forceUnlock: Boolean(pending.deleted || !pending.checked),
        wasChecked: Boolean(pending.checked)
      });
    }

    if (changedStalls.length > 0) {
      saveLocalStalls();
      if (changedStalls.length > 20) {
        renderAllStalls();
      } else {
        changedStalls.forEach((num) => rerenderCard(num));
      }
    }
    setSyncBadge("online", syncCfg.mode === "apps_script" ? "Google Sheet Live" : "Team Server Live");
    if (!silent) showToast("Synced latest stall updates from team!");
  } catch {
    if (syncCfg.mode === "auto") {
      // No local python/node server running; stay cleanly in local mode
      syncCfg.mode = "local";
      setSyncBadge("local", "Local Only");
    } else {
      setSyncBadge("error", "Sync Error (Local Backup)");
      if (!silent) showToast("Could not reach sync server. Saved locally.");
    }
  }
}

function getActiveEndpoint() {
  if (syncCfg.mode === "supabase") return syncCfg.supabaseUrl || null;
  if (syncCfg.mode === "apps_script" && syncCfg.url) return syncCfg.url;
  if (syncCfg.mode === "server" || syncCfg.mode === "auto") return "/api/stalls";
  return null;
}

function setSyncBadge(state, label) {
  syncDot.className = "status-dot";
  if (state === "online") syncDot.classList.add("online");
  if (state === "error") syncDot.classList.add("error");
  syncStatusText.textContent = label;
  syncBanner.classList.toggle("hidden", state === "online");
  if (syncBannerText) {
    syncBannerText.innerHTML =
      state === "error"
        ? "<strong>Sync error:</strong> Could not reach Supabase/server. Check your Project URL, Key, and make sure <code>supabase-schema.sql</code> was run."
        : "<strong>Tip:</strong> Currently saving on this device. Connect <strong>Supabase</strong> (or your team server) in <strong>Local Only</strong> above so all teammates sync live and avoid duplicates.";
  }
}

function startPolling() {
  clearInterval(pollTimer);
  if (!getActiveEndpoint()) return;
  pollTimer = setInterval(() => pullFromRemote(true), POLL_INTERVAL_MS);
}

async function commitStall(num, markChecked, forceUnlock = false) {
  const stall = stalls[num];
  const wasChecked = Boolean(stall.checked);
  stall.checked = markChecked;
  stall.pendingSync = true;
  stall.attendedBy = markChecked ? getScoutName() : "";
  stall.updatedAt = new Date().toISOString();

  saveLocalStalls();
  rerenderCard(num);

  const result = await pushStallToRemote(stall, { forceUnlock, wasChecked });
  if (result.ok) {
    stall.pendingSync = false;
    saveLocalStalls();
  }
  if (result.ok && markChecked) {
    showToast(`Stall #${num} checked & saved!`);
  }
}

// Delegated input handling on stall cards
stallsGrid.addEventListener("input", (e) => {
  const card = e.target.closest(".stall-card");
  if (!card) return;
  const num = Number(card.dataset.stall);
  const field = e.target.dataset.field;
  if (!field) return;

  stalls[num][field] = e.target.value;
  saveLocalStalls();
});

stallsGrid.addEventListener("change", async (e) => {
  const websiteCb = e.target.closest('input[data-action="toggle-has-website"]');
  if (websiteCb) {
    const card = websiteCb.closest(".stall-card");
    if (!card) return;
    const num = Number(card.dataset.stall);
    stalls[num].hasWebsite = websiteCb.checked;
    saveLocalStalls();
    return;
  }

  const platformCb = e.target.closest('input[data-action="toggle-platform"]');
  if (platformCb) {
    const card = platformCb.closest(".stall-card");
    if (!card) return;
    const num = Number(card.dataset.stall);
    const platId = platformCb.dataset.platform;
    const list = Array.isArray(stalls[num].platforms) ? [...stalls[num].platforms] : [];
    const idx = list.indexOf(platId);
    if (platformCb.checked && idx === -1) {
      list.push(platId);
    } else if (!platformCb.checked && idx !== -1) {
      list.splice(idx, 1);
      if (platId === "other") stalls[num].otherPlatform = "";
    }
    stalls[num].platforms = list;
    saveLocalStalls();
    rerenderCard(num);
    return;
  }

  const input = e.target.closest('input[data-action="stall-file-input"]');
  if (!input) return;
  const card = input.closest(".stall-card");
  if (!card) return;
  const num = Number(card.dataset.stall);
  const file = input.files && input.files[0];
  if (!file || !num) return;

  try {
    const dataUrl = await compressImageFile(file);
    savePhotoToStall(num, dataUrl);
  } catch {
    showToast("Could not read that image. Please try again.");
  } finally {
    input.value = "";
  }
});

stallsGrid.addEventListener("click", async (e) => {
  const target = e.target.closest("[data-action]");
  if (!target) return;
  const card = target.closest(".stall-card");
  if (!card) return;
  const num = Number(card.dataset.stall);
  const action = target.dataset.action;
  const stall = stalls[num];

  // On desktop with webcam support, intercept label click to open live webcam modal;
  // on mobile or without getUserMedia, let native <label> -> <input capture="environment"> open the camera.
  if (action === "camera-label" || action === "stall-file-input") {
    if (!isMobileDevice() && navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      e.preventDefault();
      if (action === "camera-label") {
        await openWebcamModalForStall(num);
      }
    }
    return;
  }

  if (action === "select-req") {
    const req = target.dataset.req;
    stall.requirement = stall.requirement === req ? "" : req;
    if (req === "none" && stall.requirement === "none" && !stall.status) {
      stall.status = "not_needed";
    }
    saveLocalStalls();
    rerenderCard(num);
    return;
  }

  if (action === "select-status") {
    const nextStatus = target.dataset.status;
    stall.status = stall.status === nextStatus ? "" : nextStatus;
    if (stall.status === "not_needed" && !stall.requirement) {
      stall.requirement = "none";
    }
    saveLocalStalls();
    rerenderCard(num);
    return;
  }

  if (action === "remove-photo") {
    stall.photo = "";
    saveLocalStalls();
    rerenderCard(num);
    showToast(`Photo removed from Stall #${num}.`);
    return;
  }

  if (action === "view-photo") {
    if (!stall.photo) return;
    photoModalTitle.textContent = `Stall #${num}${stall.shopName ? ` · ${stall.shopName}` : ""}`;
    photoModalImg.src = stall.photo;
    photoModal.classList.remove("hidden");
    return;
  }

  if (action === "toggle-check") {
    if (!stall.checked) {
      await commitStall(num, true);
    }
    return;
  }

  if (action === "save-check") {
    await commitStall(num, true);
    return;
  }

  if (action === "edit") {
    editingStalls.add(num);
    rerenderCard(num);
    return;
  }

  if (action === "done-edit") {
    editingStalls.delete(num);
    await commitStall(num, true);
    return;
  }

  if (action === "uncheck") {
    const ok = window.confirm(`Uncheck Stall #${num}? Only do this if it was checked by mistake.`);
    if (!ok) return;
    editingStalls.delete(num);
    await commitStall(num, false, true);
    showToast(`Stall #${num} unchecked.`);
    return;
  }

  if (action === "clear-stall") {
    const ok = window.confirm(`Clear all details entered for Stall #${num}?`);
    if (!ok) return;
    editingStalls.delete(num);
    stalls[num] = createEmptyStall(num);
    stalls[num].pendingSync = true;
    stalls[num].updatedAt = new Date().toISOString();
    saveLocalStalls();
    rerenderCard(num);
    await pushStallToRemote(stalls[num], { forceUnlock: true, wasChecked: false });
    showToast(`Stall #${num} cleared.`);
    return;
  }

  if (action === "delete-stall") {
    const ok = window.confirm(`Move Stall #${num} to Bin? You can restore it anytime from Bin.`);
    if (!ok) return;
    editingStalls.delete(num);
    stalls[num] = {
      ...stalls[num],
      checked: false,
      deleted: true,
      pendingSync: true,
      updatedAt: new Date().toISOString()
    };
    saveLocalStalls();
    rerenderCard(num);
    await pushStallToRemote(stalls[num], { forceUnlock: true, wasChecked: false });
    showToast(`Stall #${num} moved to Bin.`);
  }
});

// Toolbar events
document.querySelectorAll(".filter-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".filter-tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    activeFilter = tab.dataset.filter;
    renderAllStalls();
  });
});

searchInput.addEventListener("input", () => {
  searchQuery = searchInput.value.trim();
  renderAllStalls();
});

function addMoreStalls(delta, scrollToNew = false) {
  const prevTotal = totalStalls;
  const nextTotal = Math.min(MAX_STALLS, prevTotal + delta);
  if (nextTotal === prevTotal) {
    showToast(`Maximum limit of ${MAX_STALLS} stalls reached.`);
    return;
  }
  ensureStallsUpTo(nextTotal);
  renderAllStalls();
  showToast(`Added stalls #${prevTotal + 1}–#${nextTotal} (Total: ${totalStalls})`);
  if (scrollToNew) {
    const firstNew = document.getElementById(`stall-${prevTotal + 1}`);
    if (firstNew) {
      firstNew.scrollIntoView({ behavior: "smooth", block: "center" });
      firstNew.classList.add("highlight");
      setTimeout(() => firstNew.classList.remove("highlight"), 2200);
    }
  }
}

addOneStallBtn.addEventListener("click", () => addMoreStalls(1, true));
addFiveStallsBtn.addEventListener("click", () => addMoreStalls(5, true));
addTenStallsBtn.addEventListener("click", () => addMoreStalls(10, true));
bottomAddOneBtn.addEventListener("click", () => addMoreStalls(1, true));
bottomAddTenBtn.addEventListener("click", () => addMoreStalls(10, true));

function getDeletedStallsList() {
  const list = [];
  for (let i = 1; i <= totalStalls; i++) {
    if (stalls[i] && stalls[i].deleted) list.push(stalls[i]);
  }
  return list;
}

function renderBinList() {
  const deletedList = getDeletedStallsList();
  restoreAllBinBtn.classList.toggle("hidden", deletedList.length === 0);

  if (deletedList.length === 0) {
    binList.innerHTML = `<div class="bin-empty">Bin is empty. Deleted stalls will appear here.</div>`;
    return;
  }

  binList.innerHTML = deletedList
    .map((s) => {
      const details = [s.shopName, s.sellerName, s.mobile].filter(Boolean).join(" · ");
      return `
        <div class="bin-item" data-stall="${s.stallNumber}">
          <div class="bin-item-info">
            <div class="bin-item-title">Stall #${s.stallNumber}</div>
            <div class="bin-item-meta">${details ? escapeHtml(details) : "No details entered"}</div>
          </div>
          <button type="button" class="btn-primary" data-action="restore-one" data-stall="${s.stallNumber}">
            Restore
          </button>
        </div>
      `;
    })
    .join("");
}

function openBinModal() {
  renderBinList();
  binModal.classList.remove("hidden");
}

function closeBinDialog() {
  binModal.classList.add("hidden");
}

async function restoreSingleStall(num) {
  if (!stalls[num]) return;
  stalls[num] = {
    ...stalls[num],
    deleted: false,
    pendingSync: true,
    updatedAt: new Date().toISOString()
  };
  saveLocalStalls();
  renderAllStalls();
  renderBinList();
  await pushStallToRemote(stalls[num], { forceUnlock: true, wasChecked: false });
  showToast(`Stall #${num} restored!`);
}

async function restoreAllDeletedStalls() {
  const deletedList = getDeletedStallsList();
  if (deletedList.length === 0) return;
  const ok = window.confirm(`Restore all ${deletedList.length} deleted stall(s)?`);
  if (!ok) return;

  for (const s of deletedList) {
    stalls[s.stallNumber] = {
      ...s,
      deleted: false,
      pendingSync: true,
      updatedAt: new Date().toISOString()
    };
  }
  saveLocalStalls();
  renderAllStalls();
  renderBinList();
  for (const s of deletedList) {
    await pushStallToRemote(stalls[s.stallNumber], { forceUnlock: true, wasChecked: false });
  }
  showToast(`Restored ${deletedList.length} stall(s).`);
}

if (openBinBtn) openBinBtn.addEventListener("click", openBinModal);
if (openBinBottomBtn) openBinBottomBtn.addEventListener("click", openBinModal);
if (closeBinModal) closeBinModal.addEventListener("click", closeBinDialog);
if (closeBinFooterBtn) closeBinFooterBtn.addEventListener("click", closeBinDialog);
if (restoreAllBinBtn) restoreAllBinBtn.addEventListener("click", restoreAllDeletedStalls);
if (binModal) {
  binModal.addEventListener("click", (e) => {
    if (e.target === binModal) closeBinDialog();
  });
}
if (binList) {
  binList.addEventListener("click", async (e) => {
    const btn = e.target.closest('[data-action="restore-one"]');
    if (!btn) return;
    const num = Number(btn.dataset.stall);
    await restoreSingleStall(num);
  });
}

function jumpToStall() {
  const num = Number(jumpInput.value);
  if (!Number.isInteger(num) || num < 1 || num > totalStalls) {
    showToast(`Enter a stall number between 1 and ${totalStalls}.`);
    return;
  }
  if (stalls[num] && stalls[num].deleted) {
    showToast(`Stall #${num} is in the Bin. Open Bin to restore it.`);
    return;
  }
  activeFilter = "all";
  searchQuery = "";
  searchInput.value = "";
  document.querySelectorAll(".filter-tab").forEach((t) => {
    t.classList.toggle("active", t.dataset.filter === "all");
  });
  renderAllStalls();

  const card = document.getElementById(`stall-${num}`);
  if (card) {
    card.scrollIntoView({ behavior: "smooth", block: "center" });
    card.classList.add("highlight");
    setTimeout(() => card.classList.remove("highlight"), 2200);
  }
}

jumpBtn.addEventListener("click", jumpToStall);
jumpInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") jumpToStall();
});

// Scout name persistence
scoutNameInput.value = localStorage.getItem(SCOUT_NAME_KEY) || "";
scoutNameInput.addEventListener("input", () => {
  localStorage.setItem(SCOUT_NAME_KEY, scoutNameInput.value);
});

// CSV Export
exportCsvBtn.addEventListener("click", () => {
  const headers = [
    "Stall Number",
    "Visited",
    "Status",
    "Shop Name",
    "Seller Name",
    "Mobile Number",
    "Email",
    "Already Has Website",
    "Platforms",
    "Other Platform",
    "Requirement",
    "Notes",
    "Has Photo",
    "Attended By",
    "Updated At"
  ];

  const rows = [headers.join(",")];
  for (let i = 1; i <= totalStalls; i++) {
    const s = stalls[i];
    if (
      !s ||
      s.deleted ||
      (!s.checked && !s.status && !s.photo && !s.hasWebsite && !(s.platforms && s.platforms.length) && !s.shopName && !s.sellerName && !s.mobile && !s.notes)
    ) {
      continue;
    }
    const cols = [
      s.stallNumber,
      s.checked ? "Yes" : "No",
      s.status,
      s.shopName,
      s.sellerName,
      s.mobile,
      s.email,
      s.hasWebsite ? "Yes" : "No",
      Array.isArray(s.platforms) ? s.platforms.join(", ") : "",
      s.otherPlatform,
      s.requirement,
      s.notes,
      s.photo ? "Yes" : "No",
      s.attendedBy,
      s.updatedAt
    ].map((val) => `"${String(val || "").replace(/"/g, '""')}"`);
    rows.push(cols.join(","));
  }

  const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `au-grounds-organic-stalls-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("CSV downloaded!");
});

// Camera & Photo Compression
function stopCameraStream() {
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => track.stop());
    cameraStream = null;
  }
  if (cameraVideo) {
    cameraVideo.srcObject = null;
  }
}

function closeCameraCaptureModal() {
  stopCameraStream();
  cameraModal.classList.add("hidden");
}

function compressCanvasSource(source, width, height, maxDim = 640, quality = 0.6) {
  const scale = Math.min(1, maxDim / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(source, 0, 0, targetW, targetH);
  return canvas.toDataURL("image/jpeg", quality);
}

function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          resolve(compressCanvasSource(img, img.naturalWidth, img.naturalHeight));
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function savePhotoToStall(num, dataUrl) {
  if (!num || !stalls[num]) return;
  stalls[num].photo = dataUrl;
  saveLocalStalls();
  rerenderCard(num);
  showToast(`Photo added to Stall #${num}!`);
}

function isMobileDevice() {
  return /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) ||
    window.matchMedia("(pointer: coarse)").matches;
}

async function openWebcamModalForStall(num) {
  activeCameraStall = num;
  cameraModalTitle.textContent = `Take Photo · Stall #${num}`;
  cameraFallbackMsg.classList.add("hidden");
  cameraVideoWrap.classList.remove("hidden");
  capturePhotoBtn.classList.remove("hidden");
  cameraModal.classList.remove("hidden");

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment" },
      audio: false
    });
    cameraVideo.srcObject = cameraStream;
    await cameraVideo.play().catch(() => {});
  } catch {
    stopCameraStream();
    cameraFallbackMsg.classList.remove("hidden");
    cameraVideoWrap.classList.add("hidden");
    capturePhotoBtn.classList.add("hidden");
  }
}

async function handleFileInputSelection(file) {
  const num = activeCameraStall;
  if (!file || !num) return;

  try {
    const dataUrl = await compressImageFile(file);
    closeCameraCaptureModal();
    savePhotoToStall(num, dataUrl);
  } catch {
    showToast("Could not read that image. Please try again.");
  }
}

cameraFileInput.addEventListener("change", async () => {
  const file = cameraFileInput.files && cameraFileInput.files[0];
  await handleFileInputSelection(file);
  cameraFileInput.value = "";
});

modalFileInput.addEventListener("change", async () => {
  const file = modalFileInput.files && modalFileInput.files[0];
  await handleFileInputSelection(file);
  modalFileInput.value = "";
});

capturePhotoBtn.addEventListener("click", () => {
  const num = activeCameraStall;
  if (!num || !cameraVideo.videoWidth) {
    showToast("Camera is still loading. Try again or click Choose Photo.");
    return;
  }
  const dataUrl = compressCanvasSource(cameraVideo, cameraVideo.videoWidth, cameraVideo.videoHeight);
  closeCameraCaptureModal();
  savePhotoToStall(num, dataUrl);
});

closeCameraModal.addEventListener("click", closeCameraCaptureModal);
cameraModal.addEventListener("click", (e) => {
  if (e.target === cameraModal) closeCameraCaptureModal();
});

closePhotoModal.addEventListener("click", () => photoModal.classList.add("hidden"));
photoModal.addEventListener("click", (e) => {
  if (e.target === photoModal) photoModal.classList.add("hidden");
});

// Sync Modal logic
function updateSyncModalFields() {
  const mode = syncModeSelect.value;
  supabaseFieldsWrap.classList.toggle("hidden", mode !== "supabase");
  syncUrlWrap.classList.toggle("hidden", mode !== "apps_script");
  copyShareLinkBtn.classList.toggle("hidden", mode !== "supabase" && mode !== "apps_script");
}

copyShareLinkBtn.addEventListener("click", async () => {
  const mode = syncModeSelect.value;
  const shareUrl = new URL(window.location.origin + window.location.pathname);

  if (mode === "supabase") {
    const sbUrl = normalizeSupabaseUrl(supabaseUrlInput.value);
    const sbKey = supabaseKeyInput.value.trim();
    if (!sbUrl || !sbKey) {
      showToast("Enter your Supabase URL and Key first.");
      return;
    }
    shareUrl.searchParams.set("sb_url", sbUrl);
    shareUrl.searchParams.set("sb_key", sbKey);
  } else if (mode === "apps_script") {
    const scriptUrl = syncUrlInput.value.trim();
    if (!scriptUrl) {
      showToast("Enter your Google Apps Script URL first.");
      return;
    }
    shareUrl.searchParams.set("sync", scriptUrl);
  }

  try {
    await navigator.clipboard.writeText(shareUrl.toString());
    showToast("Team link copied! Send it to your teammates.");
  } catch {
    window.prompt("Copy and share this link with your teammates:", shareUrl.toString());
  }
});

function openSyncModal() {
  syncModeSelect.value = syncCfg.mode === "auto" ? "server" : syncCfg.mode;
  supabaseUrlInput.value = syncCfg.supabaseUrl || "";
  supabaseKeyInput.value = syncCfg.supabaseAnonKey || "";
  syncUrlInput.value = syncCfg.url || "";
  updateSyncModalFields();
  syncModal.classList.remove("hidden");
}

syncModeSelect.addEventListener("change", updateSyncModalFields);

syncStatusBtn.addEventListener("click", openSyncModal);
openSyncFromBanner.addEventListener("click", openSyncModal);
closeSyncModal.addEventListener("click", () => syncModal.classList.add("hidden"));
syncModal.addEventListener("click", (e) => {
  if (e.target === syncModal) syncModal.classList.add("hidden");
});

saveSyncBtn.addEventListener("click", async () => {
  const mode = syncModeSelect.value;
  const supabaseUrl = normalizeSupabaseUrl(supabaseUrlInput.value);
  const supabaseAnonKey = supabaseKeyInput.value.trim();
  const url = syncUrlInput.value.trim();

  if (mode === "supabase" && (!supabaseUrl.startsWith("https://") || !supabaseAnonKey)) {
    showToast("Please enter both your Supabase Project URL and Anon Key.");
    return;
  }
  if (mode === "apps_script" && !url.startsWith("https://script.google.com/")) {
    showToast("Please paste a valid Google Apps Script Web App URL.");
    return;
  }

  stopSupabaseRealtime();
  saveSyncConfig({ mode, url, supabaseUrl, supabaseAnonKey });
  syncModal.classList.add("hidden");

  if (mode === "local") {
    clearInterval(pollTimer);
    setSyncBadge("local", "Local Only");
    showToast("Switched to local browser storage.");
  } else {
    await pullFromRemote(false);
    if (mode === "supabase") startSupabaseRealtime();
    startPolling();
  }
});

refreshNowBtn.addEventListener("click", () => pullFromRemote(false));

// Initialize
async function initApp() {
  renderAllStalls();

  // Auto-discover Supabase env vars from Vercel (/api/config) when available
  if (window.location.protocol.startsWith("http") && syncCfg.mode !== "apps_script") {
    try {
      const res = await fetch("/api/config", { cache: "no-store" });
      if (res.ok) {
        const remoteCfg = await res.json();
        if (remoteCfg.supabaseUrl && remoteCfg.supabaseAnonKey) {
          syncCfg = {
            ...syncCfg,
            mode: "supabase",
            supabaseUrl: normalizeSupabaseUrl(remoteCfg.supabaseUrl),
            supabaseAnonKey: remoteCfg.supabaseAnonKey
          };
        }
      }
    } catch {
      // Ignore if /api/config is not hosted
    }
  }

  if (syncCfg.mode === "local") {
    setSyncBadge("local", "Local Only");
    return;
  }

  await pullFromRemote(true);
  if (syncCfg.mode === "supabase") {
    startSupabaseRealtime();
  }
  startPolling();
}

initApp();
