import ExcelJS from "exceljs";

// ---- CSV: small RFC-4180 parser (quotes, escaped quotes, CRLF, BOM, comma or semicolon separated) ----
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  const delim = (firstLine.match(/;/g) || []).length > (firstLine.match(/,/g) || []).length ? ";" : ",";
  const rows = []; let row = [], cell = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false; }
      else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

const cellText = v => {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if (v.richText) return v.richText.map(r => r.text).join("");
    if (v.result !== undefined) return cellText(v.result); // formula
    if (v.text !== undefined) return cellText(v.text);      // hyperlink
    return "";
  }
  return String(v);
};

// ---- XLSX: first worksheet, as arrays of strings ----
export async function parseXlsx(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  if (ws.rowCount > 2000) { const e = new Error("The sheet has too many rows"); e.status = 400; throw e; }
  const cols = Math.min(ws.columnCount, 30);
  const rows = [];
  for (let r = 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const out = [];
    for (let c = 1; c <= cols; c++) out.push(cellText(row.getCell(c).value));
    rows.push(out);
  }
  return rows;
}

const norm = h => String(h || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIASES = {
  name: ["name", "productname", "product", "title", "item", "itemname"],
  category: ["category", "categoryname", "type"],
  // "mrp" is accepted as the price only when the sheet has no other price column (see mapHeaders)
  price: ["price", "sellingprice", "saleprice", "offerprice", "rate", "priceinr", "rs"],
  stock: ["stock", "quantity", "qty", "inventory", "available", "instock"],
  description: ["description", "desc", "details"],
  expiry: ["expiry", "expirydate", "expiredate", "bestbefore", "bestbeforedate", "expdate", "exp"],
  // optional: what one unit costs you (private, used for profit & margin)
  cost: ["cost", "costprice", "purchaseprice", "buyingprice", "buyprice", "cp"]
};
const OLD_PRICE = ["oldprice", "originalprice", "regularprice", "listprice", "strikeprice", "mrp"];
// Map each known field to its column index (or -1)
export function mapHeaders(headerRow) {
  const idx = {};
  const normalized = headerRow.map(norm);
  for (const [field, names] of Object.entries(ALIASES)) idx[field] = normalized.findIndex(h => names.includes(h));
  // Older sheets used a single "MRP" column as the price: keep supporting that
  if (idx.price < 0) idx.price = normalized.indexOf("mrp");
  // Optional old (crossed-out) price column; never the same column as the price
  idx.mrp = normalized.findIndex((h, i) => OLD_PRICE.includes(h) && i !== idx.price);
  return idx;
}

export const parseNumber = v => {
  const s = String(v ?? "").replace(/₹|rs\.?|inr|,|\s/gi, "");
  if (s === "") return null;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
};

export const TEMPLATE_CSV = [
  "name,category,price,mrp,stock,description,expiry,cost",
  'Toor Dal 1kg,Groceries,165,189,40,"Unpolished, premium quality",2027-06-30,140',
  "Full Cream Milk 500ml,Dairy,32,,60,Fresh packet milk,2026-12-31,28",
  "Banana (dozen),Fruits,60,,25,,,45",
  ""
].join("\r\n");
