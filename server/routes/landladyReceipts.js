// server/routes/landladyReceipts.js
// L-012: Landlady generates, views, and prints/downloads official receipts for logged transactions
//
// Mounted at: /api/landlady/receipts
//
// Endpoints:
//   GET /:paymentId         -> Structured receipt JSON data
//   GET /:paymentId/print   -> Standalone, print-ready, professional HTML receipt view
//   GET /:paymentId/download-> Downloadable HTML receipt view formatted for printing/PDF save

const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();

const Payment = require("../models/Payment");
const Landlady = require("../models/Landlady");
const Lease = require("../models/Lease");
const authLandlady = require("../middleware/authLandlady");

router.use(authLandlady);

// Helper function to build receipt data
async function getReceiptData(paymentId, landladyId) {
  if (!mongoose.Types.ObjectId.isValid(paymentId)) {
    return { error: 400, message: "Invalid payment ID." };
  }

  const payment = await Payment.findById(paymentId)
    .populate("tenant", "firstName lastName email contactNumber")
    .populate("billing", "billingMonth dueDate rentAmount utilityCharges applianceFees")
    .populate("unit", "unitNumber roomType")
    .lean();

  if (!payment) {
    return { error: 404, message: "Payment record not found." };
  }

  if (payment.status !== "approved") {
    return {
      error: 400,
      message: `Cannot generate receipt for a payment with status '${payment.status}'. Receipt is only available for approved payments.`,
    };
  }

  // Fetch Landlady name for receipt signatory
  let landladyName = "Emerita Management";
  if (landladyId && mongoose.Types.ObjectId.isValid(landladyId)) {
    const landlady = await Landlady.findById(landladyId).select("fullName").lean();
    if (landlady && landlady.fullName) {
      landladyName = landlady.fullName;
    }
  }

  // Resolve unit if missing on payment by checking active lease
  let unitDisplay = payment.unit ? payment.unit.unitNumber : null;
  if (!unitDisplay && payment.tenant) {
    const activeLease = await Lease.findOne({ tenant: payment.tenant._id, status: "active" })
      .populate("unit", "unitNumber")
      .lean();
    if (activeLease && activeLease.unit) {
      unitDisplay = activeLease.unit.unitNumber;
    }
  }

  const tenantName = payment.tenant
    ? `${payment.tenant.firstName || ""} ${payment.tenant.lastName || ""}`.trim()
    : "Tenant";

  const dateObj = new Date(payment.createdAt || Date.now());
  const formattedDate = dateObj.toLocaleDateString("en-PH", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const formattedTime = dateObj.toLocaleTimeString("en-PH", {
    hour: "2-digit",
    minute: "2-digit",
  });

  const receiptNumber = `OR-${payment.referenceNumber}`;

  return {
    receiptNumber,
    referenceNumber: payment.referenceNumber,
    date: formattedDate,
    time: formattedTime,
    timestamp: dateObj.toISOString(),
    amount: payment.amount,
    type: payment.type,
    method: (payment.method || "cash").toUpperCase(),
    tenant: {
      id: payment.tenant ? payment.tenant._id : null,
      name: tenantName,
      email: payment.tenant ? payment.tenant.email : null,
      contact: payment.tenant ? payment.tenant.contactNumber : null,
    },
    unit: unitDisplay || "N/A",
    billingMonth: payment.billing && payment.billing.billingMonth
      ? new Date(payment.billing.billingMonth).toLocaleDateString("en-PH", { month: "long", year: "numeric" })
      : "N/A",
    issuedBy: landladyName,
    businessName: "Emerita Lady's Boardinghouse",
    businessAddress: "Malaybalay City, Bukidnon, Philippines",
  };
}

// ── GET /:paymentId (Structured JSON View) ──────────────────────────────────
router.get("/:paymentId", async (req, res) => {
  try {
    const receipt = await getReceiptData(req.params.paymentId, req.landlady.id);
    if (receipt.error) {
      return res.status(receipt.error).json({ message: receipt.message });
    }
    return res.json({ success: true, receipt });
  } catch (error) {
    console.error("[LANDLADY RECEIPT DETAIL ERROR]", error);
    return res.status(500).json({ message: "Unable to load receipt details." });
  }
});

// ── GET /:paymentId/print (Print-Friendly HTML View) ─────────────────────────
router.get("/:paymentId/print", async (req, res) => {
  try {
    const receipt = await getReceiptData(req.params.paymentId, req.landlady.id);
    if (receipt.error) {
      return res.status(receipt.error).send(`<h2>Error: ${receipt.message}</h2>`);
    }

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Official Receipt - ${receipt.receiptNumber}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
    body { background: #f8fafc; color: #0f172a; padding: 40px 20px; display: flex; justify-content: center; }
    .receipt-card { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 8px; width: 100%; max-width: 580px; padding: 36px; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
    .header { text-align: center; border-bottom: 2px dashed #94a3b8; padding-bottom: 18px; margin-bottom: 20px; }
    .title { font-size: 20px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #0f766e; }
    .subtitle { font-size: 13px; color: #64748b; margin-top: 4px; }
    .badge { display: inline-block; background: #ecfdf5; color: #047857; border: 1px solid #a7f3d0; padding: 4px 12px; border-radius: 9999px; font-size: 11px; font-weight: 700; text-transform: uppercase; margin-top: 10px; }
    .details-table { width: 100%; border-collapse: collapse; margin-top: 14px; margin-bottom: 24px; }
    .details-table td { padding: 10px 0; border-bottom: 1px solid #f1f5f9; font-size: 13.5px; }
    .details-table td.label { color: #64748b; width: 40%; font-weight: 500; }
    .details-table td.value { color: #0f172a; font-weight: 600; text-align: right; }
    .total-box { background: #f0fdfa; border: 1.5px solid #99f6e4; border-radius: 6px; padding: 14px 18px; display: flex; justify-content: space-between; align-items: center; margin-bottom: 24px; }
    .total-title { font-size: 14px; font-weight: 700; color: #115e59; }
    .total-val { font-size: 22px; font-weight: 800; color: #0f766e; }
    .footer { border-top: 1px solid #e2e8f0; padding-top: 18px; text-align: center; font-size: 12px; color: #94a3b8; line-height: 1.6; }
    .signatures { display: flex; justify-content: space-between; margin-top: 32px; padding-top: 10px; }
    .sig-block { text-align: center; width: 45%; }
    .sig-line { border-top: 1px solid #0f172a; margin-top: 36px; padding-top: 6px; font-size: 12px; font-weight: 600; }
    .actions { text-align: center; margin-top: 24px; }
    .btn { background: #0f766e; color: #fff; border: none; border-radius: 6px; padding: 10px 20px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .btn:hover { background: #115e59; }
    @media print {
      body { background: #fff; padding: 0; }
      .receipt-card { border: none; box-shadow: none; max-width: 100%; padding: 10px; }
      .actions { display: none; }
    }
  </style>
</head>
<body>
  <div class="receipt-card">
    <div class="header">
      <div class="title">${receipt.businessName}</div>
      <div class="subtitle">${receipt.businessAddress}</div>
      <span class="badge">Official Payment Receipt</span>
    </div>

    <table class="details-table">
      <tr>
        <td class="label">Receipt No. (OR):</td>
        <td class="value"><strong>${receipt.receiptNumber}</strong></td>
      </tr>
      <tr>
        <td class="label">Reference No.:</td>
        <td class="value">${receipt.referenceNumber}</td>
      </tr>
      <tr>
        <td class="label">Date & Time:</td>
        <td class="value">${receipt.date} · ${receipt.time}</td>
      </tr>
      <tr>
        <td class="label">Tenant Name:</td>
        <td class="value">${receipt.tenant.name}</td>
      </tr>
      <tr>
        <td class="label">Unit / Room No.:</td>
        <td class="value">Unit ${receipt.unit}</td>
      </tr>
      <tr>
        <td class="label">Billing Coverage:</td>
        <td class="value">${receipt.billingMonth}</td>
      </tr>
      <tr>
        <td class="label">Payment Purpose:</td>
        <td class="value" style="text-transform: capitalize;">${receipt.type}</td>
      </tr>
      <tr>
        <td class="label">Payment Method:</td>
        <td class="value">${receipt.method}</td>
      </tr>
    </table>

    <div class="total-box">
      <span class="total-title">Total Amount Paid</span>
      <span class="total-val">₱${Number(receipt.amount).toLocaleString("en-PH", { minimumFractionDigits: 2 })}</span>
    </div>

    <div class="signatures">
      <div class="sig-block">
        <div class="sig-line">${receipt.tenant.name}<br><span style="font-weight:400;color:#64748b;font-size:11px;">Tenant</span></div>
      </div>
      <div class="sig-block">
        <div class="sig-line">${receipt.issuedBy}<br><span style="font-weight:400;color:#64748b;font-size:11px;">Authorized Landlady / Management</span></div>
      </div>
    </div>

    <div class="footer">
      <p>Thank you for your payment!</p>
      <p style="font-size:11px;margin-top:2px;">This is a system-generated official acknowledgment of payment.</p>
    </div>

    <div class="actions">
      <button class="btn" onclick="window.print()">🖨️ Print / Save as PDF</button>
    </div>
  </div>
</body>
</html>`;

    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.send(html);
  } catch (error) {
    console.error("[LANDLADY RECEIPT PRINT ERROR]", error);
    return res.status(500).send("Unable to render print view.");
  }
});

// ── GET /:paymentId/download (Direct HTML download for printing/offline saving) ─
router.get("/:paymentId/download", async (req, res) => {
  try {
    const receipt = await getReceiptData(req.params.paymentId, req.landlady.id);
    if (receipt.error) {
      return res.status(receipt.error).json({ message: receipt.message });
    }

    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Receipt-${receipt.receiptNumber}.html"`
    );
    res.setHeader("Content-Type", "text/html; charset=utf-8");

    // Redirect to the print template which self-contains the complete document
    req.url = `/${req.params.paymentId}/print`;
    return router.handle(req, res);
  } catch (error) {
    console.error("[LANDLADY RECEIPT DOWNLOAD ERROR]", error);
    return res.status(500).json({ message: "Unable to download receipt." });
  }
});

module.exports = router;
