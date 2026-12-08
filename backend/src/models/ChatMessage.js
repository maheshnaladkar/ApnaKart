import mongoose from "mongoose";
const schema = new mongoose.Schema({
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
  sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  senderRole: { type: String, enum: ["customer", "vendor", "delivery", "admin"], required: true },
  side: { type: String, enum: ["owner", "peer"], required: true },
  text: { type: String, required: true, maxlength: 1000 }
}, { timestamps: { createdAt: true, updatedAt: false } });
schema.index({ conversation: 1, createdAt: 1 });
export default mongoose.model("ChatMessage", schema);
