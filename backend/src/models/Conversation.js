import mongoose from "mongoose";
// A chat thread between a customer and a shop, or between any user and Admin support.
const schema = new mongoose.Schema({
  owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  peerRole: { type: String, enum: ["vendor", "admin"], required: true },
  vendor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true }, // set for shop chats
  subject: { type: String, trim: true, default: "", maxlength: 80 },
  order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", default: null },
  lastText: { type: String, default: "" },
  lastFrom: { type: String, enum: ["", "owner", "peer"], default: "" },
  lastAt: { type: Date, default: Date.now, index: true },
  unreadOwner: { type: Number, default: 0, min: 0 },
  unreadPeer: { type: Number, default: 0, min: 0 }
}, { timestamps: true });
schema.index({ owner: 1, peerRole: 1, vendor: 1 });
export default mongoose.model("Conversation", schema);
