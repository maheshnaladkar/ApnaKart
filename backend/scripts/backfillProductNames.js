// Fills in the English / Marathi / Hindi names of products added before multilingual names existed.
//
//   npm run backfill:names            (shows what it would do)
//   npm run backfill:names -- --apply (saves it)
//
// Only empty languages are filled; names a vendor already set are never touched. Products whose name the
// dictionary does not know stay as they are (the vendor can add the translations by editing the product).
import dotenv from "dotenv";
import mongoose from "mongoose";
import Product from "../src/models/Product.js";
import {translateName,LANGS} from "../src/utils/productNames.js";

dotenv.config();
const apply = process.argv.includes("--apply");
await mongoose.connect(process.env.MONGO_URI);
const products = await Product.find({ isDeleted: { $ne: true } }).select("name nameI18n");
const cache = new Map();
let changed = 0, unknown = 0;
for (const p of products) {
  const have = p.nameI18n || {};
  if (LANGS.every(l => have[l])) continue;
  if (!cache.has(p.name)) cache.set(p.name, await translateName(p.name));
  const auto = cache.get(p.name);
  const next = {};
  for (const l of LANGS) next[l] = have[l] || auto[l] || "";
  if (LANGS.every(l => next[l] === (have[l] || ""))) { unknown++; continue; }
  changed++;
  console.log(`${p.name}  ->  ${next.en} | ${next.mr} | ${next.hi}`);
  if (apply) await Product.updateOne({ _id: p._id }, { $set: { nameI18n: next } });
}
console.log(`\n${changed} product(s) ${apply ? "updated" : "would be updated (run with --apply to save)"}; ${unknown} not in the dictionary.`);
await mongoose.disconnect();
