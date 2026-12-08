// Quantities: whole numbers, or fractions of a unit (0.25 kg steps) for products sold by weight.
export const stepOf = p => (p?.soldByWeight ? p.weightStep || 0.25 : 1);
export const fmtNum = n => String(Math.round(Number(n || 0) * 100) / 100);
// "× 2" for pieces, "· 1.5 kg" for weight lines (order items carry `unit` only when sold by weight)
export const itemQtyText = i => (i.unit ? `· ${fmtNum(i.quantity)} ${i.unit}` : `× ${i.quantity}`);
