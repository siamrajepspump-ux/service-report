/**
 * =============================================================================
 * SIAMRAJ SERVICE REPORT — Google Apps Script (Backend Database & Google Drive)
 * Version: 2.3.1
 * =============================================================================
 *
 * โครงสร้างโฟลเดอร์ใน Google Drive (รวมเป็นระเบียบใต้โฟลเดอร์หลักเดียว):
 *   📁 Siamraj_Service_Report/
 *    ├── 📊 Siamraj Service Report Database       (Google Sheet แยกแท็บ Group A, B, C, D, R, PD)
 *    ├── 📁 01_Reports_PDF/                       (PDF ส่งลูกค้า แยกโฟลเดอร์ Group A..PD / Other)
 *    │    └── Group A / ... / "{RequestNo} {ชื่อบริษัท} {Detail}.pdf"
 *    ├── 📁 02_Photos/                            (รูป Photo Report แยกโฟลเดอร์ Group A..PD / Other)
 *    │    └── Group A / ... / "{RequestNo} {ชื่อบริษัท} {Detail}/"
 *    └── 📁 03_System_Data/                       (ไฟล์ร่างงาน JSON Backup ของระบบ)
 *
 * ฟีเจอร์ใหม่ v2.3.0:
 * - รวมทุกโฟลเดอร์และไฟล์ Sheet เข้าใต้โฟลเดอร์หลัก 'Siamraj_Service_Report' อัตโนมัติ (?action=reorganize_drive)
 * - ตั้งชื่อโฟลเดอร์รูปถ่ายเป็น "{RequestNo} {ชื่อบริษัท} {Detail of work}" (แปลง "/" เป็น "-" เช่น Job 1/69 -> Job 1-69)
 * - เปลี่ยนชื่อไฟล์ PDF และโฟลเดอร์รูปเดิมให้อัตโนมัติทันทีเมื่อแก้ไข Detail of work (ไม่สร้างซ้ำ)
 *
 * วิธีอัปเดต Deploy บน Google Apps Script:
 * 1. เปิดโปรเจกต์ Apps Script เดิม -> วางโค้ดนี้แทนที่ทั้งหมด -> กด Save (Ctrl+S)
 * 2. กดปุ่มสีน้ำเงิน "Deploy" -> "Manage deployments"
 * 3. กดรูปดินสอ (Edit) -> ช่อง Version เลือก "New version" -> กด "Deploy"
 *    (*ใช้ URL เดิมได้เลย ไม่ต้องแก้ URL ในแอป!)
 */

const SPREADSHEET_ID_OR_URL = '';

const APP_ROOT_FOLDER_NAME = 'Siamraj_Service_Report';
const SHEET_NAME = 'Service_Reports';
const PDF_SUBFOLDER_NAME = '01_Reports_PDF';
const PHOTOS_SUBFOLDER_NAME = '02_Photos';
const DATA_SUBFOLDER_NAME = '03_System_Data';

// Legacy top-level folder names (for seamless migration without losing any existing files)
const LEGACY_PDF_FOLDER_NAME = 'Service_Reports_PDF';
const LEGACY_PHOTOS_FOLDER_NAME = 'Service_Reports_Photos';
const LEGACY_DATA_FOLDER_NAME = 'Service_Reports_Data';

const VALID_GROUPS = ['Group A', 'Group B', 'Group C', 'Group D', 'Group R', 'Group PD'];
const ALL_GROUP_FOLDERS = ['Group A', 'Group B', 'Group C', 'Group D', 'Group R', 'Group PD', 'Other'];

function normalizeGroupName(rawGroup) {
  const s = String(rawGroup || '')
    .toUpperCase()
    .replace(/GROUP/g, '')
    .replace(/กลุ่ม/g, '')
    .replace(/[\s\-_:]+/g, '')
    .trim();
  const map = {
    'A': 'Group A',
    'B': 'Group B',
    'C': 'Group C',
    'D': 'Group D',
    'R': 'Group R',
    'PD': 'Group PD'
  };
  return map[s] || 'Other';
}

function sanitizeFilePart(val, maxLen) {
  // Replace '/' and '\' with '-' so Job numbers like 'Job 1/69' stay readable as 'Job 1-69'
  let s = String(val || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\\/]+/g, '-')
    .replace(/[:*?"<>|]/g, '')
    .replace(/\s*-\s*/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  s = s.replace(/^[\s.\-]+|[\s.\-]+$/g, '');
  if (!s || s === '-' || s.toLowerCase() === 'nan' || s.toLowerCase() === 'none') return '';
  if (maxLen && s.length > maxLen) {
    let cut = s.substring(0, maxLen);
    const sp = cut.lastIndexOf(' ');
    if (sp > Math.floor(maxLen * 0.55)) cut = cut.substring(0, sp);
    s = cut.replace(/[\s.\-_]+$/g, '');
  }
  return s;
}

function buildDisplayName(requestNo, customer, jobDetail) {
  const cleanReq = sanitizeFilePart(requestNo);
  const cleanCust = sanitizeFilePart(customer || '', 80);
  const cleanDetail = sanitizeFilePart(jobDetail || '', 70);
  const parts = [cleanReq, cleanCust, cleanDetail].filter(Boolean);
  return parts.length ? parts.join(' ') : String(requestNo || '').trim();
}

function getOrCreateFolder(folderName, parentFolder) {
  const scope = parentFolder || DriveApp;
  const folders = scope.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return scope.createFolder(folderName);
}

function getAppRootFolder() {
  const root = DriveApp.getRootFolder();
  const existing = root.getFoldersByName(APP_ROOT_FOLDER_NAME);
  if (existing.hasNext()) return existing.next();
  const anywhere = DriveApp.getFoldersByName(APP_ROOT_FOLDER_NAME);
  if (anywhere.hasNext()) return anywhere.next();
  return root.createFolder(APP_ROOT_FOLDER_NAME);
}

function getManagedSubfolder(newName, legacyName) {
  const appRoot = getAppRootFolder();
  const inNew = appRoot.getFoldersByName(newName);
  if (inNew.hasNext()) return inNew.next();

  // Check if legacy folder exists inside appRoot or My Drive root -> adopt & move cleanly
  const inRootLegacy = appRoot.getFoldersByName(legacyName);
  if (inRootLegacy.hasNext()) {
    const lf = inRootLegacy.next();
    try { lf.setName(newName); } catch (e) {}
    return lf;
  }
  const topLegacy = DriveApp.getRootFolder().getFoldersByName(legacyName);
  if (topLegacy.hasNext()) {
    const lf = topLegacy.next();
    try {
      lf.moveTo(appRoot);
      lf.setName(newName);
    } catch (e) {}
    return lf;
  }
  return appRoot.createFolder(newName);
}

function getPdfRootFolder() {
  return getManagedSubfolder(PDF_SUBFOLDER_NAME, LEGACY_PDF_FOLDER_NAME);
}

function getPhotosRootFolder() {
  return getManagedSubfolder(PHOTOS_SUBFOLDER_NAME, LEGACY_PHOTOS_FOLDER_NAME);
}

function getDataRootFolder() {
  return getManagedSubfolder(DATA_SUBFOLDER_NAME, LEGACY_DATA_FOLDER_NAME);
}

function mergeFolderContentsInto(srcFolder, dstFolder) {
  let movedFiles = 0;
  let movedFolders = 0;
  const files = srcFolder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    try {
      f.moveTo(dstFolder);
      movedFiles++;
    } catch (e) {}
  }
  const subs = srcFolder.getFolders();
  while (subs.hasNext()) {
    const sf = subs.next();
    const sname = sf.getName();
    const existing = dstFolder.getFoldersByName(sname);
    if (existing.hasNext()) {
      const targetSub = existing.next();
      if (targetSub.getId() !== sf.getId()) {
        mergeFolderContentsInto(sf, targetSub);
        try { sf.setTrashed(true); } catch (e) {}
      }
    } else {
      try {
        sf.moveTo(dstFolder);
        movedFolders++;
      } catch (e) {}
    }
  }
  return { movedFiles: movedFiles, movedFolders: movedFolders };
}

function reorganizeDriveStructure() {
  const appRoot = getAppRootFolder();
  const pdfRoot = getPdfRootFolder();
  const photosRoot = getPhotosRootFolder();
  const dataRoot = getDataRootFolder();

  const summary = {
    app_root_name: appRoot.getName(),
    app_root_url: appRoot.getUrl(),
    pdf_folder_url: pdfRoot.getUrl(),
    photos_folder_url: photosRoot.getUrl(),
    data_folder_url: dataRoot.getUrl(),
    merged_legacy_folders: [],
    moved_spreadsheet: false,
    renamed_photo_folders: 0,
    moved_photo_folders_to_groups: 0
  };

  // Consolidate any duplicate legacy folders left in My Drive root
  const legacyPairs = [
    [LEGACY_PDF_FOLDER_NAME, pdfRoot],
    [LEGACY_PHOTOS_FOLDER_NAME, photosRoot],
    [LEGACY_DATA_FOLDER_NAME, dataRoot]
  ];
  for (let i = 0; i < legacyPairs.length; i++) {
    const lname = legacyPairs[i][0];
    const target = legacyPairs[i][1];
    const dupIt = DriveApp.getRootFolder().getFoldersByName(lname);
    while (dupIt.hasNext()) {
      const dup = dupIt.next();
      if (dup.getId() !== target.getId()) {
        const m = mergeFolderContentsInto(dup, target);
        try { dup.setTrashed(true); } catch (e) {}
        summary.merged_legacy_folders.push({ name: lname, movedFiles: m.movedFiles, movedFolders: m.movedFolders });
      }
    }
  }

  // Move Spreadsheet into appRoot if it's sitting loose in My Drive root
  try {
    const ss = getSpreadsheet();
    const ssFile = DriveApp.getFileById(ss.getId());
    let alreadyInside = false;
    const parents = ssFile.getParents();
    while (parents.hasNext()) {
      if (parents.next().getId() === appRoot.getId()) {
        alreadyInside = true;
        break;
      }
    }
    if (!alreadyInside) {
      ssFile.moveTo(appRoot);
      summary.moved_spreadsheet = true;
    }
    summary.spreadsheet_url = ss.getUrl();
  } catch (se) {}

  // Ensure all 6 Group sheets & Group subfolders exist inside BOTH 01_Reports_PDF and 02_Photos
  ensureAllGroupStructures();

  // Upgrade & organize existing photo folders into 02_Photos/{Group}/{RequestNo} {Customer} {Detail}
  try {
    const ss = getSpreadsheet();
    const sheet = setupSheet(SHEET_NAME);
    const metaByReq = {};
    const lastRow = sheet.getLastRow();
    const lastCol = Math.max(14, Math.min(15, sheet.getLastColumn()));
    if (lastRow > 1) {
      const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
      for (let r = 0; r < rows.length; r++) {
        const req = String(rows[r][2] || '').trim();
        const cust = String(rows[r][3] || '').trim();
        const grp = (rows[r].length >= 15) ? String(rows[r][14] || '').trim() : '';
        if (req) metaByReq[req] = { customer: cust, job_detail: '', group: grp };
      }
    }

    const pSubs = photosRoot.getFolders();
    const loosePhotoFolders = [];
    while (pSubs.hasNext()) {
      const pf = pSubs.next();
      const fname = pf.getName().trim();
      if (ALL_GROUP_FOLDERS.indexOf(fname) === -1) {
        loosePhotoFolders.push(pf);
      }
    }

    for (let k = 0; k < loosePhotoFolders.length; k++) {
      const pf = loosePhotoFolders[k];
      const curName = pf.getName().trim();
      const reqMatch = curName.match(/^([A-Za-z0-9\-_]+)/);
      const reqNo = reqMatch ? reqMatch[1] : curName;

      let cust = (metaByReq[reqNo] && metaByReq[reqNo].customer) ? metaByReq[reqNo].customer : '';
      let det = '';
      let rawGrp = (metaByReq[reqNo] && metaByReq[reqNo].group) ? metaByReq[reqNo].group : '';

      const draftStr = readTextFile(dataRoot, `${reqNo}_data.json`);
      if (draftStr) {
        try {
          const dj = JSON.parse(draftStr);
          cust = dj.customer || dj.Customer || cust;
          det = dj.job_detail || dj.Detail || dj.ProblemDetail || '';
          rawGrp = dj.sales_group || dj.exp_group || dj.group || rawGrp;
        } catch (je) {}
      }

      const normGrp = normalizeGroupName(rawGrp);
      const targetGrpFolder = getOrCreateFolder(normGrp, photosRoot);
      try {
        pf.moveTo(targetGrpFolder);
        summary.moved_photo_folders_to_groups++;
      } catch (me) {}

      if (/^[A-Za-z0-9\-_]+$/.test(curName)) {
        const newName = buildDisplayName(reqNo, cust, det);
        if (newName && newName !== curName) {
          try {
            pf.setName(newName);
            summary.renamed_photo_folders++;
          } catch (re) {}
        }
      }
    }
  } catch (e) {}

  return summary;
}

function getSpreadsheet() {
  if (SPREADSHEET_ID_OR_URL && SPREADSHEET_ID_OR_URL.trim() !== '') {
    let raw = SPREADSHEET_ID_OR_URL.trim();
    if (raw.indexOf('/d/') !== -1) {
      const parts = raw.split('/d/');
      raw = parts[1].split('/')[0];
    }
    return SpreadsheetApp.openById(raw);
  }
  try {
    const active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (e) {}
  try {
    const files = DriveApp.getFilesByName('Siamraj Service Report Database');
    if (files.hasNext()) {
      return SpreadsheetApp.open(files.next());
    }
  } catch (e) {}
  const created = SpreadsheetApp.create('Siamraj Service Report Database');
  try {
    DriveApp.getFileById(created.getId()).moveTo(getAppRootFolder());
  } catch (e) {}
  return created;
}

function setupSheet(targetSheetName) {
  const ss = getSpreadsheet();
  const sheetTitle = targetSheetName || SHEET_NAME;
  let sheet = ss.getSheetByName(sheetTitle);
  if (!sheet) {
    sheet = ss.insertSheet(sheetTitle);
  }

  const headers = [
    'Timestamp (วันเวลาบันทึก)',
    'Status (สถานะ)',
    'Request No. (เลขที่ตั๋ว)',
    'Customer (ชื่อลูกค้า)',
    'Site / Plant (สถานที่)',
    'Pump Model (รุ่นปั๊ม)',
    'Serial No. (หมายเลขเครื่อง)',
    'Serviced By (ช่างผู้จัดทำ)',
    'Serviced Date (วันที่เข้าบริการ)',
    'Forms in Package (ชุดใบงาน)',
    'Total Expense (รวมค่าใช้จ่าย)',
    'Satisfaction (คะแนนประเมิน)',
    'Drive PDF Link (ลิงก์เปิดดู PDF)',
    'Last Updated',
    'Group (กรุ๊ป)'
  ];

  const headerBg = (sheetTitle === SHEET_NAME) ? '#B91C1C' : '#1E3A8A';

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(headers);
    sheet.getRange(1, 1, 1, headers.length)
      .setBackground(headerBg)
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    sheet.setFrozenRows(1);

    sheet.setColumnWidth(1, 160);
    sheet.setColumnWidth(2, 90);
    sheet.setColumnWidth(3, 110);
    sheet.setColumnWidth(4, 220);
    sheet.setColumnWidth(5, 180);
    sheet.setColumnWidth(6, 120);
    sheet.setColumnWidth(7, 130);
    sheet.setColumnWidth(8, 150);
    sheet.setColumnWidth(9, 120);
    sheet.setColumnWidth(10, 240);
    sheet.setColumnWidth(11, 120);
    sheet.setColumnWidth(12, 120);
    sheet.setColumnWidth(13, 260);
    sheet.setColumnWidth(14, 160);
    sheet.setColumnWidth(15, 110);
  } else if (sheet.getLastColumn() < headers.length) {
    sheet.getRange(1, 15)
      .setValue(headers[14])
      .setBackground(headerBg)
      .setFontColor('#FFFFFF')
      .setFontWeight('bold')
      .setHorizontalAlignment('center');
    sheet.setColumnWidth(15, 110);
  }
  return sheet;
}

function upsertRowInSheet(sheet, requestNo, rowValues, hasNewPdf) {
  let rowIndex = -1;
  const lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    const values = sheet.getRange(2, 3, lastRow - 1, 1).getValues();
    for (let i = 0; i < values.length; i++) {
      if (String(values[i][0]).trim() === requestNo) {
        rowIndex = i + 2;
        break;
      }
    }
  }

  const finalRow = rowValues.slice();
  if (rowIndex > 1 && !hasNewPdf) {
    const existingPdfLink = sheet.getRange(rowIndex, 13).getValue();
    if (existingPdfLink) {
      finalRow[12] = existingPdfLink;
    }
  }

  if (rowIndex > 1) {
    sheet.getRange(rowIndex, 1, 1, finalRow.length).setValues([finalRow]);
  } else {
    sheet.appendRow(finalRow);
    rowIndex = sheet.getLastRow();
  }
  return rowIndex;
}

function ensureAllGroupStructures() {
  const ss = getSpreadsheet();
  setupSheet(SHEET_NAME);
  const rootPdfFolder = getPdfRootFolder();
  const rootPhotosFolder = getPhotosRootFolder();
  const groupFolderUrls = {};
  const photoGroupFolderUrls = {};
  for (let i = 0; i < VALID_GROUPS.length; i++) {
    const gName = VALID_GROUPS[i];
    setupSheet(gName);
    const gf = getOrCreateFolder(gName, rootPdfFolder);
    groupFolderUrls[gName] = gf.getUrl();
    const pgf = getOrCreateFolder(gName, rootPhotosFolder);
    photoGroupFolderUrls[gName] = pgf.getUrl();
  }
  return {
    app_root_url: getAppRootFolder().getUrl(),
    spreadsheet_url: ss.getUrl(),
    folder_url: rootPdfFolder.getUrl(),
    photos_folder_url: rootPhotosFolder.getUrl(),
    group_folders: groupFolderUrls,
    photo_group_folders: photoGroupFolderUrls
  };
}

function _findPhotoFolderInScope(scopeFolder, cleanTicket) {
  const exact = scopeFolder.getFoldersByName(cleanTicket);
  if (exact.hasNext()) return exact.next();
  const prefix = cleanTicket + ' ';
  const all = scopeFolder.getFolders();
  while (all.hasNext()) {
    const f = all.next();
    if (f.getName().indexOf(prefix) === 0) {
      return f;
    }
  }
  return null;
}

function findTicketPhotoFolderWithParent(ticketNo) {
  const cleanTicket = String(ticketNo || '').trim();
  if (!cleanTicket) return null;
  const root = getPhotosRootFolder();

  // 1. Search inside every Group subfolder under 02_Photos/ (Group A..PD, Other)
  const subIt = root.getFolders();
  const groupSubfolders = [];
  while (subIt.hasNext()) {
    const sf = subIt.next();
    const sname = sf.getName();
    if (ALL_GROUP_FOLDERS.indexOf(sname) !== -1) {
      groupSubfolders.push(sf);
    } else if (sname === cleanTicket || sname.indexOf(cleanTicket + ' ') === 0) {
      // Legacy folder sitting directly under 02_Photos/
      return { folder: sf, parent: root };
    }
  }

  for (let i = 0; i < groupSubfolders.length; i++) {
    const found = _findPhotoFolderInScope(groupSubfolders[i], cleanTicket);
    if (found) {
      return { folder: found, parent: groupSubfolders[i] };
    }
  }
  return null;
}

function findTicketPhotoFolder(ticketNo) {
  const res = findTicketPhotoFolderWithParent(ticketNo);
  return res ? res.folder : null;
}

function getTicketPhotoFolder(ticketNo, customer, jobDetail, createIfMissing, groupName) {
  const cleanTicket = String(ticketNo || '').trim();
  const shouldCreate = (createIfMissing !== false);
  const root = getPhotosRootFolder();
  const foundObj = findTicketPhotoFolderWithParent(cleanTicket);

  const hasMeta = Boolean(sanitizeFilePart(customer || '') || sanitizeFilePart(jobDetail || ''));
  const targetName = hasMeta ? buildDisplayName(cleanTicket, customer, jobDetail) : cleanTicket;
  const hasGroup = Boolean(groupName && String(groupName).trim() !== '');
  const normGroup = hasGroup ? normalizeGroupName(groupName) : '';
  const targetParent = hasGroup ? getOrCreateFolder(normGroup, root) : getOrCreateFolder('Other', root);

  if (foundObj && foundObj.folder) {
    const existing = foundObj.folder;
    if (hasMeta && targetName && existing.getName() !== targetName) {
      try {
        existing.setName(targetName);
      } catch (e) {}
    }
    if (hasGroup && foundObj.parent.getId() !== targetParent.getId()) {
      try {
        existing.moveTo(targetParent);
      } catch (me) {}
    }
    return existing;
  }

  if (!shouldCreate) return null;
  return targetParent.createFolder(targetName || cleanTicket);
}

function isMatchingRequestPdf(fileName, requestNo) {
  const name = String(fileName || '');
  return (
    name.indexOf(`${requestNo} `) === 0 ||
    name === `${requestNo}.pdf` ||
    name.indexOf(`SERVICE_REPORT_${requestNo}`) === 0
  );
}

function findExistingPdfFilesForRequest(requestNo) {
  const pdfRoot = getPdfRootFolder();
  const matches = [];
  const checkFolder = function(folder) {
    const it = folder.getFiles();
    while (it.hasNext()) {
      const f = it.next();
      if (isMatchingRequestPdf(f.getName(), requestNo)) {
        matches.push({ file: f, folder: folder });
      }
    }
  };
  checkFolder(pdfRoot);
  const subIt = pdfRoot.getFolders();
  while (subIt.hasNext()) {
    checkFolder(subIt.next());
  }
  return matches;
}

function renameExistingPdfAndPhotoFolder(requestNo, customer, jobDetail, groupName) {
  const cleanTicket = String(requestNo || '').trim();
  if (!cleanTicket) return { pdfRenamed: false, photoFolderRenamed: false };

  const displayName = buildDisplayName(cleanTicket, customer, jobDetail);
  const targetPdfName = displayName + '.pdf';
  let pdfRenamed = false;
  let photoFolderRenamed = false;

  // 1. Rename existing PDF (and move into target group folder if group changed)
  if (displayName && displayName !== cleanTicket) {
    const pdfRoot = getPdfRootFolder();
    const targetGroupFolder = groupName ? getOrCreateFolder(normalizeGroupName(groupName), pdfRoot) : null;
    const existingPdfs = findExistingPdfFilesForRequest(cleanTicket);
    for (let i = 0; i < existingPdfs.length; i++) {
      const ef = existingPdfs[i].file;
      const curFolder = existingPdfs[i].folder;
      try {
        if (ef.getName() !== targetPdfName) {
          ef.setName(targetPdfName);
          pdfRenamed = true;
        }
        if (targetGroupFolder && curFolder.getId() !== targetGroupFolder.getId()) {
          ef.moveTo(targetGroupFolder);
        }
      } catch (e) {}
    }

    // 2. Rename & move existing Photo folder into its Group subfolder (02_Photos/{Group}/)
    const pFound = findTicketPhotoFolderWithParent(cleanTicket);
    if (pFound && pFound.folder) {
      const pFolder = pFound.folder;
      if (pFolder.getName() !== displayName) {
        try {
          pFolder.setName(displayName);
          photoFolderRenamed = true;
        } catch (e) {}
      }
      if (groupName) {
        const photosRoot = getPhotosRootFolder();
        const targetPhotoGrp = getOrCreateFolder(normalizeGroupName(groupName), photosRoot);
        if (pFound.parent.getId() !== targetPhotoGrp.getId()) {
          try {
            pFolder.moveTo(targetPhotoGrp);
            photoFolderRenamed = true;
          } catch (me) {}
        }
      }
    }
  }

  return {
    pdfRenamed: pdfRenamed,
    photoFolderRenamed: photoFolderRenamed,
    new_name: displayName
  };
}

function writeTextFile(folder, fileName, contentStr, mimeType) {
  const oldFiles = folder.getFilesByName(fileName);
  while (oldFiles.hasNext()) oldFiles.next().setTrashed(true);
  return folder.createFile(fileName, contentStr, mimeType || 'application/json');
}

function readTextFile(folder, fileName) {
  const files = folder.getFilesByName(fileName);
  if (files.hasNext()) {
    return files.next().getBlob().getDataAsString();
  }
  return null;
}

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonOut({ ok: false, error: 'No POST data' });
    }

    const data = JSON.parse(e.postData.contents);
    const action = String(data.action || 'sync_report').trim();

    // -------------------------------------------------------------------------
    // ACTION: batch_rename_from_crm (Auto-rename existing PDFs & Photo folders when CRM Detail updates)
    // -------------------------------------------------------------------------
    if (action === 'batch_rename_from_crm') {
      const items = Array.isArray(data.items) ? data.items : [];
      let renamedPdfs = 0;
      let renamedPhotoFolders = 0;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it || !it.request_no) continue;
        const r = renameExistingPdfAndPhotoFolder(it.request_no, it.customer || '', it.job_detail || '', it.sales_group || '');
        if (r.pdfRenamed) renamedPdfs++;
        if (r.photoFolderRenamed) renamedPhotoFolders++;
      }
      return jsonOut({
        ok: true,
        action: 'batch_rename_from_crm',
        checked: items.length,
        renamed_pdfs: renamedPdfs,
        renamed_photo_folders: renamedPhotoFolders
      });
    }

    const requestNo = String(data.request_no || data.ticket_no || '').trim();
    if (!requestNo) {
      return jsonOut({ ok: false, error: 'Missing request_no / ticket_no' });
    }

    // -------------------------------------------------------------------------
    // ACTION: upload_photo (Permanent cloud backup in 02_Photos/{Group}/{Req} {Customer} {Detail})
    // -------------------------------------------------------------------------
    if (action === 'upload_photo') {
      const photoGroup = data.sales_group || data.group || '';
      const folder = getTicketPhotoFolder(requestNo, data.customer || '', data.job_detail || '', true, photoGroup);
      const filename = String(data.filename || '').trim();
      const b64 = String(data.image_base64 || '').trim();
      if (!filename || !b64) {
        return jsonOut({ ok: false, error: 'Missing filename or image_base64' });
      }

      const oldFiles = folder.getFilesByName(filename);
      while (oldFiles.hasNext()) oldFiles.next().setTrashed(true);

      const decoded = Utilities.base64Decode(b64);
      const blob = Utilities.newBlob(decoded, 'image/jpeg', filename);
      const file = folder.createFile(blob);
      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (se) {}

      if (data.photos_meta) {
        writeTextFile(folder, 'photos.json', JSON.stringify(data.photos_meta, null, 2), 'application/json');
      }

      return jsonOut({
        ok: true,
        action: 'upload_photo',
        ticket_no: requestNo,
        group: photoGroup ? normalizeGroupName(photoGroup) : 'Other',
        folder_name: folder.getName(),
        folder_url: folder.getUrl(),
        filename: filename,
        drive_file_id: file.getId(),
        drive_url: file.getUrl()
      });
    }

    // -------------------------------------------------------------------------
    // ACTION: save_photo_meta (Sync captions, order, covers, recommended & folder name/group)
    // -------------------------------------------------------------------------
    if (action === 'save_photo_meta') {
      const photoGroup = data.sales_group || data.group || '';
      const folder = getTicketPhotoFolder(requestNo, data.customer || '', data.job_detail || '', true, photoGroup);
      if (data.photos_meta !== undefined && data.photos_meta !== null) {
        writeTextFile(folder, 'photos.json', JSON.stringify(data.photos_meta, null, 2), 'application/json');
      }
      if (data.covers !== undefined && data.covers !== null) {
        writeTextFile(folder, 'covers.json', JSON.stringify(data.covers, null, 2), 'application/json');
      }
      if (data.recommended !== undefined && data.recommended !== null) {
        writeTextFile(folder, 'recommended.txt', String(data.recommended), 'text/plain');
      }
      return jsonOut({ ok: true, action: 'save_photo_meta', ticket_no: requestNo, folder_name: folder.getName() });
    }

    // -------------------------------------------------------------------------
    // ACTION: delete_photo (Remove photo from Drive folder & update meta)
    // -------------------------------------------------------------------------
    if (action === 'delete_photo') {
      const folder = getTicketPhotoFolder(requestNo, data.customer || '', data.job_detail || '', false);
      if (folder) {
        const filename = String(data.filename || '').trim();
        if (filename) {
          const oldFiles = folder.getFilesByName(filename);
          while (oldFiles.hasNext()) oldFiles.next().setTrashed(true);
        }
        if (data.photos_meta !== undefined && data.photos_meta !== null) {
          writeTextFile(folder, 'photos.json', JSON.stringify(data.photos_meta, null, 2), 'application/json');
        }
      }
      return jsonOut({ ok: true, action: 'delete_photo', ticket_no: requestNo, filename: data.filename || '' });
    }

    // -------------------------------------------------------------------------
    // ACTION: clear_draft (Remove saved draft JSON when user clears all forms)
    // -------------------------------------------------------------------------
    if (action === 'clear_draft') {
      const dataFolder = getDataRootFolder();
      const oldJsonFiles = dataFolder.getFilesByName(`${requestNo}_data.json`);
      while (oldJsonFiles.hasNext()) oldJsonFiles.next().setTrashed(true);
      return jsonOut({ ok: true, action: 'clear_draft', ticket_no: requestNo });
    }

    // -------------------------------------------------------------------------
    // ACTION: sync_report (Save draft/submitted JSON + PDF in 01_Reports_PDF/{Group} + Auto-rename!)
    // -------------------------------------------------------------------------
    const ss = getSpreadsheet();
    const sheet = setupSheet(SHEET_NAME);
    const groupName = normalizeGroupName(data.sales_group || data.group || '');
    const groupSheet = setupSheet(groupName);

    // 0. Save full draft/report JSON to '03_System_Data'
    if (data.raw_json || data.raw_data || data.draft_json) {
      try {
        const dataFolder = getDataRootFolder();
        let rawStr = data.raw_json;
        if (!rawStr) {
          rawStr = JSON.stringify(data.draft_json || data.raw_data || data);
        }
        writeTextFile(dataFolder, `${requestNo}_data.json`, rawStr, 'application/json');
      } catch (errJson) {}
    }

    const displayName = buildDisplayName(requestNo, data.customer || '', data.job_detail || '');
    const defaultName = displayName + '.pdf';
    const fileName = data.pdf_filename || defaultName;

    // 1. Upload new PDF OR auto-rename existing PDF & Photo folder when Detail/Customer changes
    let drivePdfUrl = '';
    let groupFolderUrl = '';
    let renameInfo = { pdfRenamed: false, photoFolderRenamed: false };

    if (data.pdf_base64) {
      try {
        const rootFolder = getPdfRootFolder();
        const groupFolder = getOrCreateFolder(groupName, rootFolder);
        groupFolderUrl = groupFolder.getUrl();

        // Trash any older PDF for this Request No. across ALL group folders so no duplicate remains
        const oldMatches = findExistingPdfFilesForRequest(requestNo);
        for (let i = 0; i < oldMatches.length; i++) {
          try { oldMatches[i].file.setTrashed(true); } catch (te) {}
        }

        const decoded = Utilities.base64Decode(data.pdf_base64);
        const blob = Utilities.newBlob(decoded, 'application/pdf', fileName);
        const file = groupFolder.createFile(blob);
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        drivePdfUrl = file.getUrl();

        // Also keep the Photo folder name & Group folder synced with the latest Customer + Detail + Group
        const pFound = findTicketPhotoFolderWithParent(requestNo);
        if (pFound && pFound.folder) {
          const pFolder = pFound.folder;
          if (displayName && pFolder.getName() !== displayName) {
            try {
              pFolder.setName(displayName);
              renameInfo.photoFolderRenamed = true;
            } catch (pe) {}
          }
          const targetPhotoGrp = getOrCreateFolder(groupName, getPhotosRootFolder());
          if (pFound.parent.getId() !== targetPhotoGrp.getId()) {
            try {
              pFolder.moveTo(targetPhotoGrp);
              renameInfo.photoFolderRenamed = true;
            } catch (me) {}
          }
        }
      } catch (errUpload) {
        drivePdfUrl = 'Upload notice: ' + errUpload.toString();
      }
    } else {
      // Draft save / detail update without new PDF -> still auto-rename existing PDF & Photo folder!
      renameInfo = renameExistingPdfAndPhotoFolder(requestNo, data.customer || '', data.job_detail || '', groupName);
    }

    const nowStr = Utilities.formatDate(new Date(), 'Asia/Bangkok', 'dd/MM/yyyy HH:mm:ss');
    const rowValues = [
      nowStr,
      String(data.status || 'submitted').toUpperCase(),
      requestNo,
      data.customer || '',
      data.plant || '',
      data.model || '',
      data.serial || '',
      data.serviced_by || '',
      data.serviced_date || '',
      data.forms_included || '',
      data.total_expense || '-',
      data.sat_score || '-',
      drivePdfUrl || data.pdf_url || '',
      nowStr,
      groupName
    ];

    const hasNewPdf = Boolean(drivePdfUrl || data.pdf_url);

    // 2. Upsert into Master 'Service_Reports' sheet AND dedicated Group sheet
    const rowIndex = upsertRowInSheet(sheet, requestNo, rowValues, hasNewPdf);
    const groupRowIndex = upsertRowInSheet(groupSheet, requestNo, rowValues, hasNewPdf);

    return jsonOut({
      ok: true,
      request_no: requestNo,
      group: groupName,
      display_name: displayName,
      pdf_renamed: renameInfo.pdfRenamed,
      photo_folder_renamed: renameInfo.photoFolderRenamed,
      row: rowIndex,
      group_row: groupRowIndex,
      drive_pdf_url: drivePdfUrl,
      group_folder_url: groupFolderUrl,
      spreadsheet_url: ss.getUrl(),
      updated_at: nowStr
    });

  } catch (err) {
    return jsonOut({ ok: false, error: err.toString() });
  }
}

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = String(params.action || '').trim();
    const ticket = String(params.ticket_no || params.request_no || '').trim();

    // -------------------------------------------------------------------------
    // ACTION: reorganize_drive (One-click migration of all loose folders into Siamraj_Service_Report/)
    // -------------------------------------------------------------------------
    if (action === 'reorganize_drive') {
      const summary = reorganizeDriveStructure();
      return jsonOut({ ok: true, action: 'reorganize_drive', summary: summary });
    }

    // -------------------------------------------------------------------------
    // ACTION: get_draft (Recover full draft JSON from Google Drive)
    // -------------------------------------------------------------------------
    if (action === 'get_draft' && ticket) {
      const dataFolder = getDataRootFolder();
      const content = readTextFile(dataFolder, `${ticket}_data.json`);
      if (content) {
        return ContentService.createTextOutput(content).setMimeType(ContentService.MimeType.JSON);
      }
      return jsonOut({ ok: false, error: 'Draft not found in Drive' });
    }

    // -------------------------------------------------------------------------
    // ACTION: get_photos (Recover Photo Report metadata, covers & recommended)
    // -------------------------------------------------------------------------
    if (action === 'get_photos' && ticket) {
      const folder = findTicketPhotoFolder(ticket);
      if (!folder) {
        return jsonOut({ ok: true, ticket_no: ticket, photos: [], covers: null, recommended: '' });
      }

      let photos = [];
      const metaStr = readTextFile(folder, 'photos.json');
      if (metaStr) {
        try { photos = JSON.parse(metaStr); } catch (pe) { photos = []; }
      }

      // Also scan actual image files in Drive folder so even photos missing from photos.json are recovered!
      const knownFiles = {};
      for (let i = 0; i < photos.length; i++) {
        if (photos[i] && photos[i].filename) knownFiles[photos[i].filename] = true;
      }
      const it = folder.getFiles();
      while (it.hasNext()) {
        const f = it.next();
        const fn = f.getName();
        if (/\.(jpg|jpeg|png)$/i.test(fn) && !knownFiles[fn]) {
          photos.push({
            id: fn.replace(/\.[^.]+$/, ''),
            filename: fn,
            category: 'General',
            caption: '',
            cover_id: 'pump_1',
            url: `/api/photos/view/${ticket}/${fn}`
          });
          knownFiles[fn] = true;
        }
      }

      let covers = null;
      const coversStr = readTextFile(folder, 'covers.json');
      if (coversStr) {
        try { covers = JSON.parse(coversStr); } catch (ce) { covers = null; }
      }

      const recStr = readTextFile(folder, 'recommended.txt') || '';

      return jsonOut({
        ok: true,
        ticket_no: ticket,
        folder_name: folder.getName(),
        folder_url: folder.getUrl(),
        photos: photos,
        covers: covers,
        recommended: recStr
      });
    }

    // -------------------------------------------------------------------------
    // ACTION: get_photo_data (Download single photo JPEG as base64)
    // -------------------------------------------------------------------------
    if (action === 'get_photo_data' && ticket && params.filename) {
      const filename = String(params.filename).trim();
      const folder = findTicketPhotoFolder(ticket);
      if (!folder) {
        return jsonOut({ ok: false, error: 'Ticket photo folder not found' });
      }
      const files = folder.getFilesByName(filename);
      if (!files.hasNext()) {
        return jsonOut({ ok: false, error: 'Photo file not found in Drive' });
      }
      const file = files.next();
      const blob = file.getBlob();
      const b64 = Utilities.base64Encode(blob.getBytes());
      return jsonOut({
        ok: true,
        ticket_no: ticket,
        filename: filename,
        mime: blob.getContentType() || 'image/jpeg',
        base64: b64
      });
    }

    // -------------------------------------------------------------------------
    // ACTION: init_groups (Create unified root + all 6 Group tabs & folders)
    // -------------------------------------------------------------------------
    if (action === 'init_groups') {
      const info = ensureAllGroupStructures();
      return jsonOut({
        ok: true,
        groups: VALID_GROUPS,
        app_root_url: info.app_root_url,
        spreadsheet_url: info.spreadsheet_url,
        folder_url: info.folder_url,
        photos_folder_url: info.photos_folder_url,
        group_folders: info.group_folders
      });
    }

    // -------------------------------------------------------------------------
    // ACTION: list_reports (Return all saved/submitted reports from Google Sheet)
    // -------------------------------------------------------------------------
    if (action === 'list_reports') {
      const ss = getSpreadsheet();
      const sheet = setupSheet(SHEET_NAME);
      const pdfFolder = getPdfRootFolder();
      const lastRow = sheet.getLastRow();
      const lastCol = Math.max(14, Math.min(15, sheet.getLastColumn()));
      const reports = [];
      if (lastRow > 1) {
        const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
        for (let i = rows.length - 1; i >= 0; i--) {
          const r = rows[i];
          const tNo = String(r[2] || '').trim();
          if (!tNo) continue;
          const rawStatus = String(r[1] || 'submitted').trim().toLowerCase();
          const pdfLink = String(r[12] || '').trim();
          const rawDateCell = r[13] || r[0] || '';
          let lastUpd = '';
          if (rawDateCell instanceof Date) {
            lastUpd = Utilities.formatDate(rawDateCell, 'Asia/Bangkok', 'yyyy-MM-dd HH:mm');
          } else {
            const s = String(rawDateCell).trim();
            const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
            if (m) {
              const dd = ('0' + m[1]).slice(-2);
              const mm = ('0' + m[2]).slice(-2);
              const yyyy = m[3];
              const hh = m[4] ? ('0' + m[4]).slice(-2) : '00';
              const mi = m[5] ? m[5] : '00';
              lastUpd = `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
            } else {
              lastUpd = s;
            }
          }
          reports.push({
            ticket_no: tNo,
            status: rawStatus === 'draft' ? 'draft' : 'submitted',
            customer: String(r[3] || '-').trim() || '-',
            plant: String(r[4] || '').trim(),
            model: String(r[5] || '').trim(),
            serial: String(r[6] || '').trim(),
            serviced_by: String(r[7] || '-').trim() || '-',
            serviced_date: String(r[8] || '').trim(),
            forms_included: String(r[9] || '').trim(),
            drive_pdf_url: pdfLink.indexOf('http') === 0 ? pdfLink : '',
            updated_at: lastUpd,
            group: String(r[14] || '').trim(),
            source: 'google_drive'
          });
        }
      }
      return jsonOut({
        ok: true,
        reports: reports,
        app_root_url: getAppRootFolder().getUrl(),
        spreadsheet_url: ss.getUrl(),
        folder_url: pdfFolder.getUrl(),
        total_records: reports.length
      });
    }

    // Default health check
    const ss = getSpreadsheet();
    const sheet = setupSheet(SHEET_NAME);
    const appRoot = getAppRootFolder();
    const pdfFolder = getPdfRootFolder();
    const photosFolder = getPhotosRootFolder();
    const count = Math.max(0, sheet.getLastRow() - 1);
    return jsonOut({
      ok: true,
      version: '2.3.1',
      service: 'Siamraj Service Report GAS Database API',
      status: 'online',
      groups: VALID_GROUPS,
      features: [
        'unified_app_root', 'reorganize_drive', 'auto_rename_on_detail_update',
        'batch_rename_from_crm', 'named_photo_folders', 'photo_group_folders', 'init_groups',
        'group_folders', 'group_sheets', 'list_reports', 'get_draft',
        'upload_photo', 'get_photos', 'get_photo_data', 'save_photo_meta',
        'delete_photo', 'clear_draft'
      ],
      app_root_name: appRoot.getName(),
      app_root_url: appRoot.getUrl(),
      spreadsheet_name: ss.getName(),
      spreadsheet_url: ss.getUrl(),
      folder_url: pdfFolder.getUrl(),
      photos_folder_url: photosFolder.getUrl(),
      sheet_name: SHEET_NAME,
      folder_name: PDF_SUBFOLDER_NAME,
      total_records: count,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return jsonOut({ ok: false, error: err.toString() });
  }
}
