// Run after "npx cap add ios" (on a Mac): adds the usage texts iOS requires before it will show the permission prompts.
import fs from "node:fs";
const file = "ios/App/App/Info.plist";
if (!fs.existsSync(file)) { console.error("Run `npm run add:ios` first (ios/ folder not found)."); process.exit(1); }
let plist = fs.readFileSync(file, "utf8");
const texts = {
  NSLocationWhenInUseUsageDescription: "ApnaKart shares your position with the customer while you deliver an order.",
  NSCameraUsageDescription: "ApnaKart uses the camera to photograph your delivery partner documents.",
  NSPhotoLibraryUsageDescription: "ApnaKart lets you pick photos of documents and product images."
};
let add = "";
for (const [k, v] of Object.entries(texts)) if (!plist.includes(`<key>${k}</key>`)) add += `\t<key>${k}</key>\n\t<string>${v}</string>\n`;
if (add) plist = plist.replace(/<\/dict>\s*<\/plist>\s*$/, `${add}</dict>\n</plist>\n`);
fs.writeFileSync(file, plist);
console.log("iOS usage descriptions ready");
