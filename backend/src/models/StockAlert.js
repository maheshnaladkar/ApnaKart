import mongoose from "mongoose";
// "Tell me when this is back": one row per customer and product. Removed as soon as the customer has been told.
const schema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true, index: true },
  createdAt: { type: Date, default: Date.now, expires: 90 * 86400 } // forgotten after 90 days
});
schema.index({ user: 1, product: 1 }, { unique: true });
export default mongoose.model("StockAlert", schema);
