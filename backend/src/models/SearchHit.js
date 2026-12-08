import mongoose from "mongoose";
// One row = "this customer searched this term on this day" (and it found products).
// The unique index keeps one person from inflating a term by repeating it; rows expire after 45 days.
const schema = new mongoose.Schema({
  term: { type: String, required: true, index: true },   // normalised (lower case, single spaces)
  display: { type: String, required: true },             // how the customer typed it, for showing
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  day: { type: String, required: true },                 // India date, "2026-11-30"
  createdAt: { type: Date, default: Date.now, expires: 45 * 86400 }
});
schema.index({ term: 1, user: 1, day: 1 }, { unique: true });
export default mongoose.model("SearchHit", schema);
