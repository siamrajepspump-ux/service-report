/**
 * =============================================================================
 * SIAMRAJ SERVICE REPORT — Google Apps Script (Backend Database & Google Drive)
 * Version: 2.2.0
 * =============================================================================
 *
 * หน้าที่ของสคริปต์นี้:
 * 1. บันทึกข้อมูลสรุปงานบริการลง Google Sheet แผ่น 'Service_Reports' และแยกแท็บตามกรุ๊ป (Group A, Group B, Group C, Group D, Group R, Group PD)
 * 2. อัปโหลดไฟล์ PDF ฉบับสมบูรณ์ไปเก็บใน Google Drive โฟลเดอร์ 'Service_Reports_PDF/{Group}' (ชื่อไฟล์: เลขRequest ชื่อบริษัท Detail.pdf)
 * 3. เก็บร่างเอกสาร (Draft JSON) ถาวรในโฟลเดอร์ 'Service_Reports_Data' เพื่อเปิดดู/แก้ไขข้ามเครื่องได้ตลอดไป
 * 4. เก็บไฟล์รูปถ่าย Photo Report ถาวรในโฟลเดอร์ 'Service_Reports_Photos/{RequestNo}' เพื่อเปิดดู/แก้ไขข้ามเครื่องได้แม้ Render รีสตาร์ท
 *
 * วิธีอัปเดต Deploy บน Google Apps Script:
 * 1. เปิดโปรเจกต์ Apps Script เดิม -> วางโค้ดนี้แทนที่ทั้งหมด -> กด Save (Ctrl+S)
 * 2. กดปุ่มสีน้ำเงิน "Deploy" (ทำให้ใช้งานได้) -> เลือก "Manage deployments" (จัดการการทำให้ใช้งานได้)
 * 3. กดไอคอนรูปดินสอ (Edit) ที่ Deployment เดิม -> ช่อง Version เลือก "New version" (เวอร์ชันใหม่) -> กด "Deploy"
 *    (*ใช้ URL เดิมได้เลย ไม่ต้องแก้ URL ในแอป!)
 */

const SPREADSHEET_ID_OR_URL = '';

const SHEET_NAME = 'Service_Reports';
const FOLDER_NAME = 'Service_Reports_PDF';
const DATA_FOLDER_NAME = 'Service_Reports_Data';
const PHOTOS_ROOT_FOLDER_NAME = 'Service_Reports_Photos';
const VALID_GROUPS = ['Group A', 'Group B', 'Group C', 'Group D', 'Group R', 'Group PD'];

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
  let s = String(val || '').replace(/[\r\n\t]+/g, ' ').replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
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
  return SpreadsheetApp.create('Siamraj Service Report Database');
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
    // Upgrade existing 14-column sheet smoothly by adding Column 15 header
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
  // Preserve existing Drive PDF link if this sync is only a Draft save without PDF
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
  const rootPdfFolder = getOrCreateFolder(FOLDER_NAME);
  const groupFolderUrls = {};
  for (let i = 0; i < VALID_GROUPS.length; i++) {
    const gName = VALID_GROUPS[i];
    setupSheet(gName);
    const gf = getOrCreateFolder(gName, rootPdfFolder);
    groupFolderUrls[gName] = gf.getUrl();
  }
  return {
    spreadsheet_url: ss.getUrl(),
    folder_url: rootPdfFolder.getUrl(),
    group_folders: groupFolderUrls
  };
}

function getOrCreateFolder(folderName, parentFolder) {
  const scope = parentFolder || DriveApp;
  const folders = scope.getFoldersByName(folderName);
  if (folders.hasNext()) return folders.next();
  return scope.createFolder(folderName);
}

function getTicketPhotoFolder(ticketNo) {
  const root = getOrCreateFolder(PHOTOS_ROOT_FOLDER_NAME);
  return getOrCreateFolder(String(ticketNo).trim(), root);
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
    const requestNo = String(data.request_no || data.ticket_no || '').trim();

    if (!requestNo) {
      return jsonOut({ ok: false, error: 'Missing request_no / ticket_no' });
    }

    // -------------------------------------------------------------------------
    // ACTION: upload_photo (Permanent cloud backup of Photo Report JPEG)
    // -------------------------------------------------------------------------
    if (action === 'upload_photo') {
      const folder = getTicketPhotoFolder(requestNo);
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

      // Update photos.json metadata if provided
      if (data.photos_meta) {
        writeTextFile(folder, 'photos.json', JSON.stringify(data.photos_meta, null, 2), 'application/json');
      }

      return jsonOut({
        ok: true,
        action: 'upload_photo',
        ticket_no: requestNo,
        filename: filename,
        drive_file_id: file.getId(),
        drive_url: file.getUrl()
      });
    }

    // -------------------------------------------------------------------------
    // ACTION: save_photo_meta (Sync captions, order, covers, recommended)
    // -------------------------------------------------------------------------
    if (action === 'save_photo_meta') {
      const folder = getTicketPhotoFolder(requestNo);
      if (data.photos_meta !== undefined && data.photos_meta !== null) {
        writeTextFile(folder, 'photos.json', JSON.stringify(data.photos_meta, null, 2), 'application/json');
      }
      if (data.covers !== undefined && data.covers !== null) {
        writeTextFile(folder, 'covers.json', JSON.stringify(data.covers, null, 2), 'application/json');
      }
      if (data.recommended !== undefined && data.recommended !== null) {
        writeTextFile(folder, 'recommended.txt', String(data.recommended), 'text/plain');
      }
      return jsonOut({ ok: true, action: 'save_photo_meta', ticket_no: requestNo });
    }

    // -------------------------------------------------------------------------
    // ACTION: delete_photo (Remove photo from Drive folder & update meta)
    // -------------------------------------------------------------------------
    if (action === 'delete_photo') {
      const folder = getTicketPhotoFolder(requestNo);
      const filename = String(data.filename || '').trim();
      if (filename) {
        const oldFiles = folder.getFilesByName(filename);
        while (oldFiles.hasNext()) oldFiles.next().setTrashed(true);
      }
      if (data.photos_meta !== undefined && data.photos_meta !== null) {
        writeTextFile(folder, 'photos.json', JSON.stringify(data.photos_meta, null, 2), 'application/json');
      }
      return jsonOut({ ok: true, action: 'delete_photo', ticket_no: requestNo, filename: filename });
    }

    // -------------------------------------------------------------------------
    // ACTION: clear_draft (Remove saved draft JSON when user clears all forms)
    // -------------------------------------------------------------------------
    if (action === 'clear_draft') {
      const dataFolder = getOrCreateFolder(DATA_FOLDER_NAME);
      const oldJsonFiles = dataFolder.getFilesByName(`${requestNo}_data.json`);
      while (oldJsonFiles.hasNext()) oldJsonFiles.next().setTrashed(true);
      return jsonOut({ ok: true, action: 'clear_draft', ticket_no: requestNo });
    }

    // -------------------------------------------------------------------------
    // ACTION: sync_report (Default: Save draft/submitted JSON + PDF in Group Folder + Master & Group Sheet)
    // -------------------------------------------------------------------------
    const ss = getSpreadsheet();
    const sheet = setupSheet(SHEET_NAME);
    const groupName = normalizeGroupName(data.sales_group || data.group || '');
    const groupSheet = setupSheet(groupName);

    // 0. Save full draft/report JSON to Google Drive folder 'Service_Reports_Data'
    if (data.raw_json || data.raw_data || data.draft_json) {
      try {
        const dataFolder = getOrCreateFolder(DATA_FOLDER_NAME);
        let rawStr = data.raw_json;
        if (!rawStr) {
          rawStr = JSON.stringify(data.draft_json || data.raw_data || data);
        }
        writeTextFile(dataFolder, `${requestNo}_data.json`, rawStr, 'application/json');
      } catch (errJson) {
        // notice
      }
    }

    // 1. Upload PDF to Google Drive subfolder 'Service_Reports_PDF/{Group}' if base64 provided
    let drivePdfUrl = '';
    let groupFolderUrl = '';
    if (data.pdf_base64) {
      try {
        const rootFolder = getOrCreateFolder(FOLDER_NAME);
        const groupFolder = getOrCreateFolder(groupName, rootFolder);
        groupFolderUrl = groupFolder.getUrl();

        const cleanReq = sanitizeFilePart(requestNo);
        const cleanCust = sanitizeFilePart(data.customer || '', 80);
        const cleanDetail = sanitizeFilePart(data.job_detail || '', 70);
        const nameParts = [cleanReq, cleanCust, cleanDetail].filter(Boolean);
        const defaultName = (nameParts.length ? nameParts.join(' ') : requestNo) + '.pdf';
        const fileName = data.pdf_filename || defaultName;

        // Trash any older PDF for this same Request No. in the group folder to avoid duplicate versions
        const existingIt = groupFolder.getFiles();
        while (existingIt.hasNext()) {
          const ef = existingIt.next();
          const ename = ef.getName();
          if (
            ename === fileName ||
            ename.indexOf(`${requestNo} `) === 0 ||
            ename === `${requestNo}.pdf` ||
            ename.indexOf(`SERVICE_REPORT_${requestNo}`) === 0
          ) {
            ef.setTrashed(true);
          }
        }

        const decoded = Utilities.base64Decode(data.pdf_base64);
        const blob = Utilities.newBlob(decoded, 'application/pdf', fileName);
        const file = groupFolder.createFile(blob);
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        drivePdfUrl = file.getUrl();
      } catch (errUpload) {
        drivePdfUrl = 'Upload notice: ' + errUpload.toString();
      }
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

    // 2. Upsert into Master 'Service_Reports' sheet AND dedicated Group sheet (Group A/B/C/D/R/PD/Other)
    const rowIndex = upsertRowInSheet(sheet, requestNo, rowValues, hasNewPdf);
    const groupRowIndex = upsertRowInSheet(groupSheet, requestNo, rowValues, hasNewPdf);

    return jsonOut({
      ok: true,
      request_no: requestNo,
      group: groupName,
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
    // ACTION: get_draft (Recover full draft JSON from Google Drive)
    // -------------------------------------------------------------------------
    if (action === 'get_draft' && ticket) {
      const dataFolder = getOrCreateFolder(DATA_FOLDER_NAME);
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
      const root = getOrCreateFolder(PHOTOS_ROOT_FOLDER_NAME);
      const subFolders = root.getFoldersByName(ticket);
      if (!subFolders.hasNext()) {
        return jsonOut({ ok: true, ticket_no: ticket, photos: [], covers: null, recommended: '' });
      }
      const folder = subFolders.next();

      let photos = [];
      const metaStr = readTextFile(folder, 'photos.json');
      if (metaStr) {
        try { photos = JSON.parse(metaStr); } catch (pe) { photos = []; }
      } else {
        // Fallback: synthesize list from actual JPEG files in Drive folder
        const it = folder.getFiles();
        while (it.hasNext()) {
          const f = it.next();
          const fn = f.getName();
          if (/\.(jpg|jpeg|png)$/i.test(fn)) {
            photos.push({
              id: fn.replace(/\.[^.]+$/, ''),
              filename: fn,
              category: 'General',
              caption: '',
              cover_id: 'cover_1',
              url: `/api/photos/view/${ticket}/${fn}`
            });
          }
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
      const root = getOrCreateFolder(PHOTOS_ROOT_FOLDER_NAME);
      const subFolders = root.getFoldersByName(ticket);
      if (!subFolders.hasNext()) {
        return jsonOut({ ok: false, error: 'Ticket photo folder not found' });
      }
      const folder = subFolders.next();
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
    // ACTION: init_groups (Create all 6 Group tabs in Sheet + 6 Group folders in Drive)
    // -------------------------------------------------------------------------
    if (action === 'init_groups') {
      const info = ensureAllGroupStructures();
      return jsonOut({
        ok: true,
        groups: VALID_GROUPS,
        spreadsheet_url: info.spreadsheet_url,
        folder_url: info.folder_url,
        group_folders: info.group_folders
      });
    }

    // -------------------------------------------------------------------------
    // ACTION: list_reports (Return all saved/submitted reports from Google Sheet)
    // -------------------------------------------------------------------------
    if (action === 'list_reports') {
      const ss = getSpreadsheet();
      const sheet = setupSheet(SHEET_NAME);
      const pdfFolder = getOrCreateFolder(FOLDER_NAME);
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
            // Convert "dd/MM/yyyy HH:mm:ss" -> "yyyy-MM-dd HH:mm" for proper chronological sorting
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
        spreadsheet_url: ss.getUrl(),
        folder_url: pdfFolder.getUrl(),
        total_records: reports.length
      });
    }

    // Default health check
    const ss = getSpreadsheet();
    const sheet = setupSheet(SHEET_NAME);
    const pdfFolder = getOrCreateFolder(FOLDER_NAME);
    const count = Math.max(0, sheet.getLastRow() - 1);
    return jsonOut({
      ok: true,
      version: '2.2.0',
      service: 'Siamraj Service Report GAS Database API',
      status: 'online',
      groups: VALID_GROUPS,
      features: ['init_groups', 'group_folders', 'group_sheets', 'list_reports', 'get_draft', 'upload_photo', 'get_photos', 'get_photo_data', 'save_photo_meta', 'delete_photo', 'clear_draft'],
      spreadsheet_name: ss.getName(),
      spreadsheet_url: ss.getUrl(),
      folder_url: pdfFolder.getUrl(),
      sheet_name: SHEET_NAME,
      folder_name: FOLDER_NAME,
      total_records: count,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return jsonOut({ ok: false, error: err.toString() });
  }
}
