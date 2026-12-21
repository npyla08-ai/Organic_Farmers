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
const TOTAL_STALLS = 200;
const HEADERS = [
  "Stall Number",
  "Checked",
  "Shop Name",
  "Seller Name",
  "Mobile",
  "Email",
  "Requirement",
  "Notes",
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
    for (let i = 1; i <= TOTAL_STALLS; i++) {
      rows.push([i, false, "", "", "", "", "", "", "", ""]);
    }
    sheet.getRange(2, 1, TOTAL_STALLS, HEADERS.length).setValues(rows);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function rowToStall(row) {
  return {
    stallNumber: Number(row[0]),
    checked: row[1] === true || row[1] === "TRUE" || row[1] === "Yes",
    shopName: String(row[2] || ""),
    sellerName: String(row[3] || ""),
    mobile: String(row[4] || ""),
    email: String(row[5] || ""),
    requirement: String(row[6] || ""),
    notes: String(row[7] || ""),
    attendedBy: String(row[8] || ""),
    updatedAt: String(row[9] || "")
  };
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  const sheet = getOrInitSheet();
  const values = sheet.getRange(2, 1, TOTAL_STALLS, HEADERS.length).getValues();
  const stalls = {};
  for (let i = 0; i < values.length; i++) {
    const stall = rowToStall(values[i]);
    if (stall.stallNumber >= 1 && stall.stallNumber <= TOTAL_STALLS) {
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

    if (!num || num < 1 || num > TOTAL_STALLS) {
      return jsonResponse({ ok: false, error: "Invalid stall number" });
    }

    const sheet = getOrInitSheet();
    const rowIndex = num + 1;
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

    const updated = {
      stallNumber: num,
      checked: Boolean(incoming.checked),
      shopName: String(incoming.shopName || ""),
      sellerName: String(incoming.sellerName || ""),
      mobile: String(incoming.mobile || ""),
      email: String(incoming.email || ""),
      requirement: String(incoming.requirement || ""),
      notes: String(incoming.notes || ""),
      attendedBy: String(incoming.attendedBy || ""),
      updatedAt: new Date().toISOString()
    };

    sheet.getRange(rowIndex, 1, 1, HEADERS.length).setValues([[
      updated.stallNumber,
      updated.checked,
      updated.shopName,
      updated.sellerName,
      updated.mobile,
      updated.email,
      updated.requirement,
      updated.notes,
      updated.attendedBy,
      updated.updatedAt
    ]]);

    return jsonResponse({ ok: true, stall: updated });
  } finally {
    lock.releaseLock();
  }
}
