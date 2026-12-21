/**
 * Google Apps Script backend for AU Grounds Organic Expo (1-200 Stalls).
 *
 * Setup (takes ~2 minutes, completely free):
 * 1. Create a new Google Sheet (e.g. "AU Grounds Organic Expo Leads").
 * 2. Open Extensions -> Apps Script.
 * 3. Paste this entire file into Code.gs and save.
 * 4. Click Deploy -> New deployment -> Select type: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the Web App URL and paste it in the website's "Team Live Sync Settings"
 *    (or share https://your-hosted-site/?sync=YOUR_WEB_APP_URL with teammates).
 */

const SHEET_NAME = "Stalls";
const DEFAULT_TOTAL_STALLS = 200;
const MAX_STALLS = 2000;
const HEADERS = [
  "Stall Number",
  "Checked",
  "Status",
  "Shop Name",
  "Seller Name",
  "Mobile",
  "Email",
  "Has Website",
  "Platforms",
  "Other Platform",
  "Requirement",
  "Notes",
  "Photo",
  "Deleted",
  "Attended By",
  "Updated At"
];

function getOrInitSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() < 1) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    const rows = [];
    for (let i = 1; i <= DEFAULT_TOTAL_STALLS; i++) {
      rows.push([i, false, "", "", "", "", "", false, "", "", "", "", "", false, "", ""]);
    }
    sheet.getRange(2, 1, DEFAULT_TOTAL_STALLS, HEADERS.length).setValues(rows);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function rowToStall(row) {
  const rawPlats = String(row[8] || "");
  return {
    stallNumber: Number(row[0]),
    checked: row[1] === true || row[1] === "TRUE" || row[1] === "Yes",
    status: String(row[2] || ""),
    shopName: String(row[3] || ""),
    sellerName: String(row[4] || ""),
    mobile: String(row[5] || ""),
    email: String(row[6] || ""),
    hasWebsite: row[7] === true || row[7] === "TRUE" || row[7] === "Yes",
    platforms: rawPlats ? rawPlats.split(",").map(function(s) { return s.trim(); }).filter(Boolean) : [],
    otherPlatform: String(row[9] || ""),
    requirement: String(row[10] || ""),
    notes: String(row[11] || ""),
    photo: String(row[12] || ""),
    deleted: row[13] === true || row[13] === "TRUE" || row[13] === "Yes",
    attendedBy: String(row[14] || ""),
    updatedAt: String(row[15] || "")
  };
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  const sheet = getOrInitSheet();
  const lastRow = sheet.getLastRow();
  const count = Math.max(0, lastRow - 1);
  const values = count > 0 ? sheet.getRange(2, 1, count, HEADERS.length).getValues() : [];
  const stalls = {};
  for (let i = 0; i < values.length; i++) {
    const stall = rowToStall(values[i]);
    if (stall.stallNumber >= 1 && stall.stallNumber <= MAX_STALLS) {
      stalls[stall.stallNumber] = stall;
    }
  }
  return jsonResponse({ ok: true, stalls: stalls });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const payload = JSON.parse(e.postData.contents || "{}");
    const incoming = payload.stall || {};
    const num = Number(incoming.stallNumber);

    if (!num || num < 1 || num > MAX_STALLS) {
      return jsonResponse({ ok: false, error: "Invalid stall number" });
    }

    const sheet = getOrInitSheet();
    const rowIndex = num + 1;
    if (rowIndex > sheet.getLastRow()) {
      const startNum = sheet.getLastRow();
      const extraRows = [];
      for (let n = startNum; n <= num; n++) {
        extraRows.push([n, false, "", "", "", "", "", false, "", "", "", "", "", false, "", ""]);
      }
      sheet.getRange(startNum + 1, 1, extraRows.length, HEADERS.length).setValues(extraRows);
    }
    const currentRow = sheet.getRange(rowIndex, 1, 1, HEADERS.length).getValues()[0];
    const existing = rowToStall(currentRow);

    // Prevent duplicate check if another teammate already checked this stall
    if (
      existing.checked &&
      incoming.checked &&
      !payload.wasChecked &&
      !payload.forceUnlock
    ) {
      return jsonResponse({ ok: false, conflict: true, stall: existing });
    }

    const rawPhoto = String(incoming.photo || "");
    const safePhoto = rawPhoto.length <= 49000 ? rawPhoto : "";
    const plats = Array.isArray(incoming.platforms) ? incoming.platforms : [];

    const updated = {
      stallNumber: num,
      checked: Boolean(incoming.checked) && !Boolean(incoming.deleted),
      status: String(incoming.status || ""),
      shopName: String(incoming.shopName || ""),
      sellerName: String(incoming.sellerName || ""),
      mobile: String(incoming.mobile || ""),
      email: String(incoming.email || ""),
      hasWebsite: Boolean(incoming.hasWebsite),
      platforms: plats,
      otherPlatform: String(incoming.otherPlatform || ""),
      requirement: String(incoming.requirement || ""),
      notes: String(incoming.notes || ""),
      photo: safePhoto,
      deleted: Boolean(incoming.deleted),
      attendedBy: String(incoming.attendedBy || ""),
      updatedAt: new Date().toISOString()
    };

    sheet.getRange(rowIndex, 1, 1, HEADERS.length).setValues([[
      updated.stallNumber,
      updated.checked,
      updated.status,
      updated.shopName,
      updated.sellerName,
      updated.mobile,
      updated.email,
      updated.hasWebsite,
      plats.join(","),
      updated.otherPlatform,
      updated.requirement,
      updated.notes,
      updated.photo,
      updated.deleted,
      updated.attendedBy,
      updated.updatedAt
    ]]);

    return jsonResponse({ ok: true, stall: updated });
  } finally {
    lock.releaseLock();
  }
}
