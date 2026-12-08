// Creates the first admin (or promotes an existing account to admin).
//
//   npm run create-admin -- you@example.com "Your Name" "a-strong-password"
//
// You can also pass ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD as environment variables instead.
// If the email already exists, that account is promoted to admin and its password is left unchanged.
import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import User from "../src/models/User.js";

dotenv.config();

const [argEmail, argName, argPassword] = process.argv.slice(2);
const email = String(argEmail || process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const name = String(argName || process.env.ADMIN_NAME || "Admin").trim();
const password = String(argPassword || process.env.ADMIN_PASSWORD || "");

async function main() {
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is missing in backend/.env");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Usage: npm run create-admin -- you@example.com "Your Name" "password-8+-chars"');
  }
  await mongoose.connect(process.env.MONGO_URI);
  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = "admin"; existing.isApproved = true; existing.isActive = true;
    await existing.save();
    console.log(`Existing account ${email} is now an admin (password unchanged).`);
  } else {
    if (password.length < 8) throw new Error("Password must be at least 8 characters");
    await User.create({ name, email, password: await bcrypt.hash(password, 12), role: "admin", isApproved: true });
    console.log(`Admin account created for ${email}. You can log in now.`);
  }
}

main()
  .catch(err => { console.error("Could not create admin:", err.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
