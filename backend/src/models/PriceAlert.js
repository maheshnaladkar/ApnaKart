import mongoose from "mongoose";
// "Tell me if this gets cheaper": one row per customer and product.
// `lastPrice` is the price the customer last saw (what they pay right now, a running flash sale counts).
// The row stays after an alert, so the customer keeps hearing about further drops until they turn it off.
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true, index: true },
  lastPrice: { type: Number, required: true, min: 0 },
  lastAlertAt: { type: Date, default: null },
  // Forgotten after 180 days without any price movement (refreshed every time the stored price changes)
  touchedAt: { type: Date, default: Date.now, expires: 180 * 86400 }
});
schema.index({ user: 1, product: 1 }, { unique: true });
export default mongoose.model("PriceAlert", schema);
