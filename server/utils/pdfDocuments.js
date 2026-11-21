// Server-side PDF rendering. Every exported document follows the same
// header/table/totals layout as the old print views, but downloads as a file.
const PDFDocument = require('pdfkit');

const BRAND = '#5b21b6';
const INK = '#1f2937';
const MUTED = '#6b7280';
const LINE = '#e5e7eb';
const SOFT = '#f5f3ff';

const left = (doc) => doc.page.margins.left;
const right = (doc) => doc.page.width - doc.page.margins.right;
const contentWidth = (doc) => right(doc) - left(doc);
const bottom = (doc) => doc.page.height - doc.page.margins.bottom;

function money(value) {
  return `PHP ${Number(value || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function longDate(value) {
  const date = value ? new Date(value) : new Date();
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' });
}

function dateStamp() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function exportFilename(base) {
  return `${base}_${dateStamp()}.pdf`;
}

function finish(doc, resolve, reject) {
  const chunks = [];
  doc.on('data', (chunk) => chunks.push(chunk));
  doc.on('end', () => resolve(Buffer.concat(chunks)));
  doc.on('error', reject);
}

function footer(doc, page, pages) {
  doc.switchToPage(page);
  const y = doc.page.height - doc.page.margins.bottom + 22;
  doc.save();
  doc.strokeColor(LINE).lineWidth(0.7).moveTo(left(doc), y - 10).lineTo(right(doc), y - 10).stroke();
  doc.fillColor(MUTED).font('Helvetica').fontSize(8);
  doc.text("Emerita Ladies' Boarding House · System-generated document", left(doc), y, {
    width: contentWidth(doc) - 90,
    align: 'left',
  });
  doc.text(`Page ${page + 1} of ${pages}`, left(doc) + contentWidth(doc) - 90, y, {
    width: 90,
    align: 'right',
  });
  doc.restore();
}

function buildPdf(draw) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margins: { top: 48, left: 50, right: 50, bottom: 62 },
      bufferPages: true,
    });
    finish(doc, resolve, reject);
    draw(doc);
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i += 1) footer(doc, range.start + i, range.count);
    doc.end();
  });
}

function ensureSpace(doc, height) {
  if (doc.y + height > bottom(doc)) {
    doc.addPage();
    doc.y = doc.page.margins.top;
  }
}

function heading(doc, title, subtitle) {
  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(17).text("EMERITA LADIES' BOARDING HOUSE", {
    align: 'center',
  });
  doc.fillColor(MUTED).font('Helvetica').fontSize(9).text('Malaybalay City, Bukidnon, Philippines', {
    align: 'center',
  });
  doc.moveDown(0.7);
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(14).text(title, { align: 'center' });
  if (subtitle) {
    doc.fillColor(MUTED).font('Helvetica').fontSize(9.5).text(subtitle, { align: 'center' });
  }
  doc.moveDown(0.8);
  doc.strokeColor(BRAND).lineWidth(1.4).moveTo(left(doc), doc.y).lineTo(right(doc), doc.y).stroke();
  doc.moveDown(1);
}

function metaGrid(doc, pairs, columns = 2) {
  const gap = 18;
  const colWidth = (contentWidth(doc) - gap * (columns - 1)) / columns;
  for (let i = 0; i < pairs.length; i += columns) {
    ensureSpace(doc, 34);
    const y = doc.y;
    for (let j = 0; j < columns && i + j < pairs.length; j += 1) {
      const [label, value] = pairs[i + j];
      const x = left(doc) + j * (colWidth + gap);
      doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(String(label).toUpperCase(), x, y, { width: colWidth });
      doc.fillColor(INK).font('Helvetica-Bold').fontSize(10).text(String(value ?? '—'), x, y + 11, { width: colWidth });
    }
    doc.y = y + 33;
  }
  doc.moveDown(0.4);
}

function sectionTitle(doc, text) {
  ensureSpace(doc, 30);
  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(10.5).text(text);
  doc.moveDown(0.3);
  doc.strokeColor(LINE).lineWidth(0.7).moveTo(left(doc), doc.y).lineTo(right(doc), doc.y).stroke();
  doc.moveDown(0.5);
}

function table(doc, columns, rows) {
  const total = contentWidth(doc);
  const widths = columns.map((column) => total * (column.width || 1 / columns.length));
  const pad = 6;
  const headerHeight = 22;

  const drawHeader = () => {
    const y = doc.y;
    doc.rect(left(doc), y, total, headerHeight).fill(SOFT);
    let x = left(doc);
    columns.forEach((column, index) => {
      doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(8.5).text(column.label, x + pad, y + 7, {
        width: widths[index] - pad * 2,
        align: column.align || 'left',
      });
      x += widths[index];
    });
    doc.y = y + headerHeight;
  };

  drawHeader();

  rows.forEach((row, rowIndex) => {
    doc.font('Helvetica').fontSize(9);
    const cellHeights = row.map((cell, index) =>
      doc.heightOfString(String(cell ?? '—'), { width: widths[index] - pad * 2 })
    );
    const height = Math.max(...cellHeights) + pad * 2;

    if (doc.y + height > bottom(doc)) {
      doc.addPage();
      doc.y = doc.page.margins.top;
      drawHeader();
    }

    const y = doc.y;
    if (rowIndex % 2 === 1) doc.rect(left(doc), y, total, height).fill('#fafafa');
    let x = left(doc);
    row.forEach((cell, index) => {
      doc.fillColor(INK).font('Helvetica').fontSize(9).text(String(cell ?? '—'), x + pad, y + pad, {
        width: widths[index] - pad * 2,
        align: columns[index].align || 'left',
      });
      x += widths[index];
    });
    doc.strokeColor(LINE).lineWidth(0.6).moveTo(left(doc), y + height).lineTo(right(doc), y + height).stroke();
    doc.y = y + height;
  });

  doc.moveDown(0.8);
}

function totalBox(doc, label, value) {
  ensureSpace(doc, 48);
  const y = doc.y;
  doc.rect(left(doc), y, contentWidth(doc), 40).fill(SOFT);
  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(10.5).text(label, left(doc) + 12, y + 14, {
    width: contentWidth(doc) - 150,
  });
  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(15).text(value, left(doc) + 12, y + 10, {
    width: contentWidth(doc) - 24,
    align: 'right',
  });
  doc.y = y + 52;
}

function paragraph(doc, text) {
  ensureSpace(doc, 40);
  doc.fillColor(INK).font('Helvetica').fontSize(9.5).text(text, { align: 'left', lineGap: 2 });
  doc.moveDown(0.8);
}

function note(doc, text) {
  ensureSpace(doc, 28);
  doc.fillColor(MUTED).font('Helvetica-Oblique').fontSize(8.5).text(text);
  doc.moveDown(0.5);
}

function signatures(doc, leftLabel, rightLabel) {
  ensureSpace(doc, 70);
  const y = doc.y + 26;
  const half = contentWidth(doc) / 2;
  doc.strokeColor(MUTED).lineWidth(0.8);
  doc.moveTo(left(doc), y).lineTo(left(doc) + half - 30, y).stroke();
  doc.moveTo(left(doc) + half + 30, y).lineTo(right(doc), y).stroke();
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(9);
  doc.text(leftLabel, left(doc), y + 6, { width: half - 30, align: 'center' });
  doc.text(rightLabel, left(doc) + half + 30, y + 6, { width: half - 30, align: 'center' });
  doc.moveDown(2);
}

function generatedOn(doc) {
  doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(`Generated on ${longDate(new Date())}`, {
    align: 'right',
  });
}

function receiptPdf(receipt) {
  return buildPdf((doc) => {
    heading(doc, 'OFFICIAL PAYMENT RECEIPT', receipt.receiptNumber);
    metaGrid(doc, [
      ['Receipt No.', receipt.receiptNumber],
      ['Reference No.', receipt.referenceNumber],
      ['Date & Time', `${receipt.date} · ${receipt.time}`],
      ['Tenant', receipt.tenant.name],
      ['Unit / Room', `Unit ${receipt.unit}`],
      ['Billing Coverage', receipt.billingMonth],
      ['Payment Purpose', receipt.type],
      ['Payment Method', receipt.method],
    ]);
    sectionTitle(doc, 'Amount Paid');
    table(
      doc,
      [
        { label: 'Description', width: 0.7 },
        { label: 'Amount', width: 0.3, align: 'right' },
      ],
      [[`${receipt.type} payment · ${receipt.method}`, money(receipt.amount)]]
    );
    totalBox(doc, 'Total Amount Paid', money(receipt.amount));
    paragraph(doc, 'Thank you for your payment. This is a system-generated official acknowledgment of payment.');
    signatures(doc, receipt.tenant.name, receipt.issuedBy);
    generatedOn(doc);
  });
}

function statementPdf(statement) {
  const lines = [
    ['Monthly room rent', 'Rent', money(statement.lines.rent)],
    ...(statement.lines.applianceFees || []).map((fee) => [fee.name, 'Appliance', money(fee.amount)]),
    ...(statement.lines.utilities || []).map((utility) => [utility.label, 'Utility', money(utility.amount)]),
  ];
  if (statement.lines.penalty && statement.lines.penalty.amount > 0) {
    lines.push([
      `Late payment penalty (${statement.lines.penalty.daysLate} day(s))`,
      'Penalty',
      money(statement.lines.penalty.amount),
    ]);
  }

  return buildPdf((doc) => {
    heading(doc, 'BILLING STATEMENT', `For the month of ${longDate(statement.billingMonth)}`);
    metaGrid(doc, [
      ['Tenant', statement.tenantName],
      ['Unit / Room', statement.roomUnit],
      ['Billing Month', longDate(statement.billingMonth)],
      ['Due Date', longDate(statement.dueDate)],
      ['Status', statement.status],
      ['Total Due', money(statement.totalDue)],
    ]);
    sectionTitle(doc, 'Charges');
    table(
      doc,
      [
        { label: 'Description', width: 0.58 },
        { label: 'Category', width: 0.2 },
        { label: 'Amount', width: 0.22, align: 'right' },
      ],
      lines
    );
    totalBox(doc, 'Total Amount Due', money(statement.totalDue));
    paragraph(
      doc,
      'Please settle this statement on or before the due date. Payments are posted after landlady verification.'
    );
    generatedOn(doc);
  });
}

function leasePdf(lease, tenantName) {
  const unit = lease.unit || {};
  return buildPdf((doc) => {
    heading(doc, 'LEASE CONTRACT', 'Tenant copy · Unit and stay agreement');
    metaGrid(doc, [
      ['Tenant', tenantName],
      ['Assigned Unit', unit.unitNumber || 'Not assigned'],
      ['Room Type', unit.roomType || '—'],
      ['Floor', unit.floor || '—'],
      ['Status', lease.status],
      ['Days Remaining', `${lease.stayDates.daysRemaining} day(s)`],
    ]);
    sectionTitle(doc, 'Contract Period');
    table(
      doc,
      [
        { label: 'Start Date', width: 0.34 },
        { label: 'End Date', width: 0.34 },
        { label: 'Days Remaining', width: 0.32, align: 'right' },
      ],
      [[longDate(lease.stayDates.startDate), longDate(lease.stayDates.endDate), String(lease.stayDates.daysRemaining)]]
    );
    sectionTitle(doc, 'Financial Terms');
    table(
      doc,
      [
        { label: 'Item', width: 0.7 },
        { label: 'Amount', width: 0.3, align: 'right' },
      ],
      [
        ['Monthly rent', money(lease.parameters.monthlyRent)],
        ['Deposit', money(lease.parameters.deposit)],
      ]
    );
    sectionTitle(doc, 'Terms & Conditions');
    paragraph(doc, lease.parameters.terms || 'Standard Boarding House Rules apply.');
    paragraph(
      doc,
      'Keep a copy of this contract for your records. It reflects the contract period after the latest confirmed monthly rent payment.'
    );
    signatures(doc, tenantName, 'Authorized Landlady / Management');
    generatedOn(doc);
  });
}

function reportPdf(report) {
  const financial = report.financial;
  const operations = report.operations;
  return buildPdf((doc) => {
    heading(doc, 'FINANCIAL AND OPERATIONAL REPORT', `${report.period.from} to ${report.period.to}`);
    sectionTitle(doc, 'Financial Summary');
    table(
      doc,
      [
        { label: 'Metric', width: 0.7 },
        { label: 'Value', width: 0.3, align: 'right' },
      ],
      [
        ['Total collected', money(financial.totalCollected)],
        ['Unpaid balance', money(financial.unpaid)],
        ['Overdue balance', money(financial.overdue)],
        [
          'Penalties collected',
          financial.penaltyTrackingAvailable ? money(financial.penaltiesCollected) : 'Not tracked',
        ],
      ]
    );
    sectionTitle(doc, 'Collected by Payment Method');
    table(
      doc,
      [
        { label: 'Method', width: 0.7 },
        { label: 'Collected', width: 0.3, align: 'right' },
      ],
      Object.entries(financial.breakdownByMethod).map(([method, total]) => [method.toUpperCase(), money(total)])
    );
    sectionTitle(doc, 'Operational Counts');
    table(
      doc,
      [
        { label: 'Metric', width: 0.7 },
        { label: 'Count', width: 0.3, align: 'right' },
      ],
      [
        ['Occupied units', operations.occupiedUnits],
        ['Vacant units', operations.vacantUnits],
        ['Active tenants', operations.activeTenants],
        ['Locked reservations', operations.lockedReservations],
      ]
    );
    generatedOn(doc);
  });
}

module.exports = { receiptPdf, statementPdf, leasePdf, reportPdf, exportFilename };
