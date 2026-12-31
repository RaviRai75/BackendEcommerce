import { fileURLToPath } from "node:url";
import PDFDocument from "pdfkit";
import { formatPaise } from "../../utils/schema.js";
import {
  InvoiceRegistrationMode,
  InvoiceTaxMode,
  ORDER_INVOICE_CONTRACT_VERSION_V1,
  ORDER_INVOICE_V1_MAX_SEQUENCE,
  ORDER_INVOICE_V1_PREFIX,
  ORDER_INVOICE_V1_SEQUENCE_WIDTH,
  requireOrderInvoiceContract,
} from "./orderInvoice.contract.js";

const FONT_PATH = fileURLToPath(
  new URL("../../assets/fonts/NotoSans.ttf", import.meta.url),
);
const LOGO_PATH = fileURLToPath(
  new URL("../../assets/images/invoice-logo.png", import.meta.url),
);

const MAX_INVOICE_LINES = 100;
const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_PAGES = 20;
const PAGE_MARGIN = 42;
const FOOTER_RESERVE = 34;
/** A4 is 595.28pt wide; content runs the full width minus both margins. */
const CONTENT_WIDTH = 595.28 - PAGE_MARGIN * 2;
const CONTENT_RIGHT = PAGE_MARGIN + CONTENT_WIDTH;

/**
 * Brand palette.
 *
 * These are the literal values of the tokens in `src/styles/tokens.css`. They are
 * repeated rather than imported because pdfkit has no access to CSS custom
 * properties — the PDF is rendered in Node, outside the stylesheet. If a token
 * changes, this map must change with it.
 */
const COLOR = Object.freeze({
  wine: "#6B1F2E",
  maroon: "#4E1521",
  gold: "#B08D57",
  goldText: "#765827",
  charcoal: "#221D1A",
  slate: "#6B625B",
  mist: "#968D84",
  hairline: "#E6DED0",
  ivory: "#FBF8F2",
  cream: "#F3EBDD",
});

/**
 * Item table columns, expressed once so the header and every row stay aligned.
 * `align` drives both the header and the cell so a money column cannot drift.
 */
const COLUMNS = [
  { key: "item", x: PAGE_MARGIN, width: 250, align: "left" },
  { key: "qty", x: 298, width: 36, align: "right" },
  { key: "unit", x: 340, width: 95, align: "right" },
  { key: "amount", x: 441, width: 112, align: "right" },
];
const COLUMN = Object.fromEntries(COLUMNS.map((column) => [column.key, column]));

function text(value) {
  return value === undefined || value === null ? "" : String(value);
}

/**
 * Stored enums are internal vocabulary. A customer reading their invoice should
 * see "Paid", not "PREPAID_CONFIRMED", so every enum that reaches the page is
 * translated here.
 */
const PAYMENT_METHOD_LABELS = Object.freeze({
  COD: "Cash on delivery",
  PREPAID: "Prepaid",
});

const PAYMENT_STATUS_LABELS = Object.freeze({
  COD_DUE: "Payable on delivery",
  PREPAID_PENDING: "Awaiting payment",
  PREPAID_CONFIRMED: "Paid",
  CANCELLED: "Cancelled",
});

function humanise(value, labels) {
  const key = text(value).trim();
  if (labels[key]) return labels[key];
  return key
    .toLowerCase()
    .replaceAll("_", " ")
    .replace(/^./, (character) => character.toUpperCase());
}

function addressLines(address) {
  return [
    address.recipientName,
    address.addressLine1,
    address.addressLine2,
    address.landmark ? `Landmark: ${address.landmark}` : null,
    `${address.city}, ${address.district}`,
    `${address.state} - ${address.pincode}`,
    `Phone: ${address.phone}`,
    `Email: ${address.email}`,
  ].filter(Boolean);
}

/** The content floor for a page, leaving room for the footer band. */
function contentBottom(doc) {
  return doc.page.height - PAGE_MARGIN - FOOTER_RESERVE;
}

function ensureSpace(doc, height) {
  if (doc.y + height > contentBottom(doc)) doc.addPage();
}

/** A small tracked uppercase label — the editorial device used across the site. */
function label(doc, value, x, y, options = {}) {
  doc
    .fontSize(7.2)
    .fillColor(options.color ?? COLOR.goldText)
    .text(value.toUpperCase(), x, y, {
      width: options.width ?? CONTENT_WIDTH,
      align: options.align ?? "left",
      characterSpacing: 1.3,
      lineBreak: false,
    });
}

function rule(doc, y, { color = COLOR.hairline, width = 1 } = {}) {
  doc
    .moveTo(PAGE_MARGIN, y)
    .lineTo(CONTENT_RIGHT, y)
    .lineWidth(width)
    .strokeColor(color)
    .stroke();
}

/**
 * Masthead: the brand lockup on the left, the document identity on the right,
 * closed by a wine rule. This is the first thing a customer sees, so it carries
 * the brand rather than a grey "INVOICE" string.
 */
function drawMasthead(doc, invoice) {
  const top = PAGE_MARGIN;

  const logoWidth = 172;
  const logoHeight = Math.round(logoWidth * (249 / 640));
  doc.image(LOGO_PATH, PAGE_MARGIN, top, { width: logoWidth });

  const rightX = 330;
  const rightWidth = CONTENT_RIGHT - rightX;

  doc
    .fontSize(23)
    .fillColor(COLOR.wine)
    .text("INVOICE", rightX, top + 4, {
      width: rightWidth,
      align: "right",
      characterSpacing: 3.4,
      lineBreak: false,
    });

  doc
    .fontSize(7.6)
    .fillColor(COLOR.slate)
    .text("Not registered under GST", rightX, top + 34, {
      width: rightWidth,
      align: "right",
      characterSpacing: 0.6,
      lineBreak: false,
    });

  doc
    .fontSize(8.6)
    .fillColor(COLOR.charcoal)
    .text(text(invoice.invoiceNumber), rightX, top + 50, {
      width: rightWidth,
      align: "right",
      lineBreak: false,
    });

  const mastheadBottom = top + Math.max(logoHeight, 66);
  rule(doc, mastheadBottom + 10, { color: COLOR.wine, width: 1.6 });
  doc.y = mastheadBottom + 24;
}

/**
 * Seller block and the document facts, side by side under the masthead.
 * The seller identity is required on a tax document; the facts give the customer
 * the four things they need to reconcile the invoice against their order.
 */
function drawFacts(doc, invoice) {
  const top = doc.y;

  const leftWidth = 250;
  doc
    .fontSize(10)
    .fillColor(COLOR.wine)
    .text(text(invoice.seller.brandName), PAGE_MARGIN, top, {
      width: leftWidth,
      lineBreak: false,
    });

  doc.fontSize(8).fillColor(COLOR.slate);
  const sellerLines = [
    invoice.seller.legalName,
    ...invoice.seller.addressLines,
    `${invoice.seller.state} (State code ${invoice.seller.stateCode}) - ${invoice.seller.pincode}`,
    invoice.seller.phone ? `Phone: ${invoice.seller.phone}` : null,
    invoice.seller.email ? `Email: ${invoice.seller.email}` : null,
  ].filter(Boolean);
  doc.text(sellerLines.join("\n"), PAGE_MARGIN, top + 15, {
    width: leftWidth,
    lineGap: 2.4,
  });
  const leftHeight = doc.heightOfString(sellerLines.join("\n"), {
    width: leftWidth,
    lineGap: 2.4,
  });

  // Facts column: label on the left, value right-aligned to the content edge.
  // The value column is wide enough for the longest realistic value (a 20
  // character order number); `lineBreak: false` keeps each fact on one line so
  // the rows stay on a 15pt rhythm.
  const factLabelX = 300;
  const factValueX = 424;
  const factValueWidth = CONTENT_RIGHT - factValueX;
  const factRows = [
    [
      "Invoice date",
      new Intl.DateTimeFormat("en-IN", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Kolkata",
      }).format(new Date(invoice.issuedAt)),
    ],
    ["Order number", invoice.orderNumber],
    ["Payment method", humanise(invoice.paymentMethod, PAYMENT_METHOD_LABELS)],
    ["Payment status", humanise(invoice.paymentStatus, PAYMENT_STATUS_LABELS)],
  ];

  let factY = top + 2;
  for (const [factLabel, factValue] of factRows) {
    label(doc, factLabel, factLabelX, factY, { width: 120, color: COLOR.slate });
    doc
      .fontSize(8.6)
      .fillColor(COLOR.charcoal)
      .text(text(factValue), factValueX, factY - 1, {
        width: factValueWidth,
        align: "right",
        lineBreak: false,
      });
    factY += 15;
  }

  doc.y = top + Math.max(leftHeight + 22, factRows.length * 15 + 12);
}

/** Billed-to / shipped-to and the money-relevant payment summary. */
function drawParties(doc, invoice) {
  ensureSpace(doc, 130);
  const top = doc.y;
  rule(doc, top, { color: COLOR.hairline });
  const blockTop = top + 14;

  const columnWidth = 232;
  label(doc, "Billed to & shipped to", PAGE_MARGIN, blockTop, {
    width: columnWidth,
  });

  const lines = addressLines(invoice.shippingAddress);
  doc.fontSize(8.6).fillColor(COLOR.charcoal);
  doc.text(lines.join("\n"), PAGE_MARGIN, blockTop + 15, {
    width: columnWidth,
    lineGap: 2.6,
  });
  const addressHeight = doc.heightOfString(lines.join("\n"), {
    width: columnWidth,
    lineGap: 2.6,
  });

  const rightX = 320;
  const rightWidth = CONTENT_RIGHT - rightX;
  label(doc, "Amount payable", rightX, blockTop, { width: rightWidth });

  doc
    .fontSize(19)
    .fillColor(COLOR.wine)
    .text(formatPaise(invoice.pricing.finalTotalPaise), rightX, blockTop + 14, {
      width: rightWidth,
      align: "right",
      lineBreak: false,
    });

  const paidNote =
    invoice.paymentMethod === "COD"
      ? "Payable on delivery"
      : invoice.paymentStatus === "PREPAID_CONFIRMED"
        ? "Paid — nothing further is due"
        : "Awaiting payment";
  doc
    .fontSize(8)
    .fillColor(COLOR.slate)
    .text(paidNote, rightX, blockTop + 38, {
      width: rightWidth,
      align: "right",
      lineBreak: false,
    });

  doc.y = blockTop + Math.max(addressHeight + 20, 58);
}

function drawItemHeader(doc) {
  ensureSpace(doc, 34);
  const top = doc.y;
  doc.rect(PAGE_MARGIN, top, CONTENT_WIDTH, 20).fill(COLOR.cream);

  for (const [key, heading] of [
    ["item", "Item"],
    ["qty", "Qty"],
    ["unit", "Unit price"],
    ["amount", "Amount"],
  ]) {
    const column = COLUMN[key];
    doc
      .fontSize(7.2)
      .fillColor(COLOR.wine)
      .text(heading.toUpperCase(), column.x + 6, top + 7, {
        width: column.width - 12,
        align: column.align,
        characterSpacing: 1.1,
        lineBreak: false,
      });
  }
  doc.y = top + 26;
}

/** The item description block, shared by the row measurer and the row painter. */
function itemDetail(item) {
  return {
    title: text(item.productName),
    attributes: [
      item.sku ? `SKU ${item.sku}` : null,
      item.size ? `Size ${item.size}` : null,
      item.colour ? `Colour ${item.colour}` : null,
    ]
      .filter(Boolean)
      .join("  ·  "),
    discountNote:
      item.lineProductDiscountPaise > 0
        ? `Saved ${formatPaise(item.lineProductDiscountPaise)} on this line`
        : null,
  };
}

/**
 * Row height, measured with the same font sizes the painter uses. Measuring and
 * drawing must agree, otherwise a row overflows the page or leaves a gap.
 */
function itemRowHeight(doc, item) {
  const { title, attributes, discountNote } = itemDetail(item);
  const textWidth = COLUMN.item.width - 12;
  doc.fontSize(9);
  const titleHeight = doc.heightOfString(title, { width: textWidth });
  const attributesHeight = attributes
    ? doc.heightOfString(attributes, { width: textWidth })
    : 0;
  return (
    titleHeight +
    (attributes ? attributesHeight + 3 : 0) +
    (discountNote ? 11 : 0) +
    18
  );
}

function drawItem(doc, item, index) {
  const { title, attributes, discountNote } = itemDetail(item);
  const rowHeight = itemRowHeight(doc, item);
  const top = doc.y;

  if (index % 2 === 1) {
    doc.rect(PAGE_MARGIN, top - 4, CONTENT_WIDTH, rowHeight).fill(COLOR.ivory);
  }

  const textWidth = COLUMN.item.width - 12;
  doc.fontSize(9).fillColor(COLOR.charcoal);
  doc.text(title, COLUMN.item.x + 6, top, { width: textWidth, lineGap: 1.6 });

  let detailY = top + doc.heightOfString(title, { width: textWidth }) + 2;
  if (attributes) {
    doc.fontSize(7.6).fillColor(COLOR.slate);
    doc.text(attributes, COLUMN.item.x + 6, detailY, {
      width: textWidth,
      lineGap: 1.4,
    });
    detailY += doc.heightOfString(attributes, { width: textWidth }) + 1;
  }
  if (discountNote) {
    doc.fontSize(7.4).fillColor(COLOR.goldText);
    doc.text(discountNote, COLUMN.item.x + 6, detailY, {
      width: textWidth,
      lineBreak: false,
    });
  }

  doc.fontSize(9).fillColor(COLOR.charcoal);
  doc.text(text(item.quantity), COLUMN.qty.x, top, {
    width: COLUMN.qty.width,
    align: "right",
    lineBreak: false,
  });
  doc.fillColor(COLOR.slate);
  doc.text(formatPaise(item.unitPricePaise), COLUMN.unit.x, top, {
    width: COLUMN.unit.width,
    align: "right",
    lineBreak: false,
  });
  doc.fillColor(COLOR.charcoal);
  doc.text(formatPaise(item.lineMerchandiseSubtotalPaise), COLUMN.amount.x, top, {
    width: COLUMN.amount.width,
    align: "right",
    lineBreak: false,
  });

  doc.y = top + rowHeight;
}

/**
 * Items, breaking pages explicitly so the column header can be repeated on every
 * continuation page. A reader landing on page 3 of a long invoice still knows
 * which column is money.
 */
function drawItems(doc, items) {
  drawItemHeader(doc);
  items.forEach((item, index) => {
    const height = itemRowHeight(doc, item);
    if (doc.y + height + 6 > contentBottom(doc)) {
      doc.addPage();
      drawItemHeader(doc);
    }
    drawItem(doc, item, index);
  });
}

function drawTotals(doc, invoice) {
  const { pricing } = invoice;
  const rows = [];

  if (pricing.compareAtSubtotalPaise > pricing.merchandiseSubtotalPaise) {
    rows.push(["List price subtotal", formatPaise(pricing.compareAtSubtotalPaise)]);
    rows.push([
      "Product discount",
      `- ${formatPaise(pricing.productDiscountPaise)}`,
    ]);
    rows.push(["Merchandise subtotal", formatPaise(pricing.merchandiseSubtotalPaise)]);
  }
  if (invoice.coupon) {
    rows.push([
      `Coupon ${invoice.coupon.code}`,
      `- ${formatPaise(pricing.couponDiscountPaise)}`,
    ]);
  }
  if (pricing.deliveryChargePaise > 0) {
    rows.push(["Delivery charge", formatPaise(pricing.deliveryChargePaise)]);
  }
  if (pricing.codSurchargePaise > 0) {
    rows.push(["Pay-on-delivery fee", formatPaise(pricing.codSurchargePaise)]);
  }
  if (pricing.prepaidSurchargePaise > 0) {
    rows.push(["Online payment fee", formatPaise(pricing.prepaidSurchargePaise)]);
  }

  const rowHeight = 15;
  const blockHeight = rows.length * rowHeight + 46;
  ensureSpace(doc, blockHeight + 16);

  const labelX = 300;
  const valueX = 441;
  const valueWidth = CONTENT_RIGHT - valueX;

  let y = doc.y + 6;
  for (const [rowLabel, rowValue] of rows) {
    doc
      .fontSize(8.6)
      .fillColor(COLOR.slate)
      .text(rowLabel, labelX, y, { width: 132, align: "right", lineBreak: false });
    doc
      .fillColor(COLOR.charcoal)
      .text(rowValue, valueX, y, {
        width: valueWidth,
        align: "right",
        lineBreak: false,
      });
    y += rowHeight;
  }

  y += 4;
  doc
    .moveTo(labelX, y)
    .lineTo(CONTENT_RIGHT, y)
    .lineWidth(0.8)
    .strokeColor(COLOR.gold)
    .stroke();

  y += 9;
  doc
    .fontSize(9)
    .fillColor(COLOR.wine)
    .text("Total", labelX, y, {
      width: 132,
      align: "right",
      characterSpacing: 0.8,
      lineBreak: false,
    });
  doc
    .fontSize(13)
    .fillColor(COLOR.wine)
    .text(formatPaise(pricing.finalTotalPaise), valueX, y - 3, {
      width: valueWidth,
      align: "right",
      lineBreak: false,
    });

  doc.y = y + 26;
}

function drawNotes(doc, invoice) {
  ensureSpace(doc, 54);
  doc.moveDown(0.4);
  const top = doc.y;
  rule(doc, top, { color: COLOR.hairline });

  // Two explicit lines rather than one long string: at this width a single
  // paragraph breaks mid-clause and orphans the last word.
  doc.fontSize(7.4).fillColor(COLOR.slate);
  doc.text(
    "GST is not applicable — the seller is not registered under GST.",
    PAGE_MARGIN,
    top + 10,
    { width: CONTENT_WIDTH, align: "center", lineBreak: false },
  );
  doc.text(
    "This is a system-generated invoice for a normal catalogue order and needs no signature.",
    PAGE_MARGIN,
    top + 20,
    { width: CONTENT_WIDTH, align: "center", lineBreak: false },
  );
  doc.y = top + 34;
}

/**
 * Page furniture, drawn once every page exists.
 *
 * `bufferPages` is enabled so the total page count is known; without it the
 * footer could only ever say "page 1". The bottom margin is zeroed while writing
 * so pdfkit does not treat the footer as overflow and add a blank page.
 */
function drawFooters(doc, invoice) {
  const range = doc.bufferedPageRange();
  for (let index = range.start; index < range.start + range.count; index += 1) {
    doc.switchToPage(index);
    const originalBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    const y = doc.page.height - PAGE_MARGIN - 6;
    doc
      .fontSize(7)
      .fillColor(COLOR.mist)
      .text(
        `${text(invoice.seller.brandName)}   ·   Invoice ${text(invoice.invoiceNumber)}   ·   Page ${index - range.start + 1} of ${range.count}`,
        PAGE_MARGIN,
        y,
        { width: CONTENT_WIDTH, align: "center", lineBreak: false },
      );
    doc.page.margins.bottom = originalBottom;
  }
}

function safeFilename(invoiceNumber) {
  const safeNumber = invoiceNumber.replace(/[^A-Za-z0-9._-]+/g, "-");
  return `invoice-${safeNumber}.pdf`;
}

function validateV1Snapshot(invoice) {
  const expectedNumber = `${ORDER_INVOICE_V1_PREFIX}/${invoice.financialYear}/${String(invoice.sequence).padStart(ORDER_INVOICE_V1_SEQUENCE_WIDTH, "0")}`;
  const valid =
    invoice.contractVersion === ORDER_INVOICE_CONTRACT_VERSION_V1 &&
    Number.isSafeInteger(invoice.sequence) &&
    invoice.sequence >= 1 &&
    invoice.sequence <= ORDER_INVOICE_V1_MAX_SEQUENCE &&
    invoice.invoiceNumber === expectedNumber &&
    invoice.seller?.registrationMode === InvoiceRegistrationMode.NONE &&
    invoice.tax?.mode === InvoiceTaxMode.NONE &&
    invoice.tax?.totalTaxPaise === 0;
  if (!valid) {
    throw new Error(
      "Issued invoice violates immutable v1 contract invariants.",
    );
  }
}

async function renderOrderInvoicePdfV1(invoice) {
  validateV1Snapshot(invoice);
  if (!invoice || !Array.isArray(invoice.items)) {
    throw new Error("A complete issued invoice snapshot is required.");
  }
  if (invoice.items.length < 1 || invoice.items.length > MAX_INVOICE_LINES) {
    throw new Error("Invoice line count exceeds the PDF rendering limit.");
  }

  const doc = new PDFDocument({
    autoFirstPage: true,
    // Buffered so the footer can state the real page count (see drawFooters).
    bufferPages: true,
    compress: true,
    margin: PAGE_MARGIN,
    size: "A4",
    info: {
      Title: `Invoice ${invoice.invoiceNumber}`,
      Author: invoice.seller.brandName,
      Subject: `Order ${invoice.orderNumber}`,
      Creator: "Dhanalakshmi Fashion invoice service",
    },
  });
  doc.registerFont("InvoiceSans", FONT_PATH);
  doc.font("InvoiceSans");

  let pages = 1;
  doc.on("pageAdded", () => {
    pages += 1;
    if (pages > MAX_PAGES)
      doc.emit("error", new Error("Invoice PDF page limit exceeded."));
  });

  const chunks = [];
  let bytes = 0;
  const completed = new Promise((resolve, reject) => {
    doc.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes <= MAX_PDF_BYTES) chunks.push(chunk);
    });
    doc.once("error", reject);
    doc.once("end", () => {
      if (bytes > MAX_PDF_BYTES) {
        reject(new Error("Invoice PDF byte limit exceeded."));
        return;
      }
      resolve(Buffer.concat(chunks));
    });
  });

  drawMasthead(doc, invoice);
  drawFacts(doc, invoice);
  drawParties(doc, invoice);

  doc.moveDown(0.8);
  drawItems(doc, invoice.items);

  drawTotals(doc, invoice);
  drawNotes(doc, invoice);
  drawFooters(doc, invoice);

  doc.end();
  return {
    buffer: await completed,
    filename: safeFilename(invoice.invoiceNumber),
  };
}

const PDF_RENDERERS = new Map([
  [ORDER_INVOICE_CONTRACT_VERSION_V1, renderOrderInvoicePdfV1],
]);

export async function renderOrderInvoicePdf(invoice) {
  if (!invoice) {
    throw new Error("A complete issued invoice snapshot is required.");
  }
  const contract = requireOrderInvoiceContract(
    invoice.contractVersion,
    "snapshot",
  );
  const renderer = PDF_RENDERERS.get(contract.contractVersion);
  if (!renderer) {
    throw new Error(
      `No invoice PDF renderer supports contract version ${contract.contractVersion}.`,
    );
  }
  return renderer(invoice);
}
