// server/controllers/landladyReceiptsController.js
// L-012: Landlady generates and downloads official PDF receipts for logged transactions
//
// Mounted at: /api/landlady/receipts
//
// Endpoints:
//   GET /:paymentId         -> Structured receipt JSON data
//   GET /:paymentId/pdf     -> PDF receipt download
//   GET /:paymentId/print   -> Legacy alias, now returns the PDF
//   GET /:paymentId/download-> Legacy alias, now returns the PDF

const mongoose = require("mongoose");

const Payment = require("../models/Payment");
const Landlady = require("../models/Landlady");
const Lease = require("../models/Lease");
const { receiptPdf, exportFilename } = require("../utils/pdfDocuments");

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
async function getReceipt(req, res) {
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
}

// ── PDF receipt (used by /pdf, and the old /print and /download routes) ─────
async function sendReceiptPdf(req, res) {
  try {
    const receipt = await getReceiptData(req.params.paymentId, req.landlady.id);
    if (receipt.error) {
      return res.status(receipt.error).json({ message: receipt.message });
    }

    const pdf = await receiptPdf(receipt);
    const safeNumber = receipt.receiptNumber.replace(/[^A-Za-z0-9_-]/g, "");
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${exportFilename(`receipt-${safeNumber}`)}"`);
    return res.status(200).send(pdf);
  } catch (error) {
    console.error("[LANDLADY RECEIPT PDF ERROR]", error);
    return res.status(500).json({ message: "Unable to generate the receipt PDF." });
  }
}

module.exports = {
  getReceipt,
  pdfReceipt: sendReceiptPdf,
  // Kept as aliases so old bookmarked print/download links still get a PDF.
  printReceipt: sendReceiptPdf,
  downloadReceipt: sendReceiptPdf,
};
