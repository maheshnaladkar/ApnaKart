// Run after "npx cap add android": adds the permissions ApnaKart needs (location for live tracking, notifications)
// and allows the camera/file picker for partner documents. Safe to run more than once.
import fs from "node:fs";
const file = "android/app/src/main/AndroidManifest.xml";
if (!fs.existsSync(file)) { console.error("Run `npm run add:android` first (android/ folder not found)."); process.exit(1); }
let xml = fs.readFileSync(file, "utf8");
const perms = [
  "android.permission.INTERNET",
  "android.permission.ACCESS_COARSE_LOCATION",
  "android.permission.ACCESS_FINE_LOCATION",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.CAMERA"
];
const add = perms.filter(p => !xml.includes(`"${p}"`)).map(p => `    <uses-permission android:name="${p}" />`).join("\n");
if (add) xml = xml.replace("</manifest>", `${add}\n    <uses-feature android:name="android.hardware.location.gps" android:required="false" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n</manifest>`);
fs.writeFileSync(file, xml);
console.log("Android permissions ready");
