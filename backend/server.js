import "./src/utils/asyncErrors.js"; // must load before any route is used
import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import authRoutes from "./src/routes/authRoutes.js";
import productRoutes from "./src/routes/productRoutes.js";
import orderRoutes from "./src/routes/orderRoutes.js";
import adminRoutes from "./src/routes/adminRoutes.js";
import categoryRoutes from "./src/routes/categoryRoutes.js";
import vendorRoutes from "./src/routes/vendorRoutes.js";
import shopRoutes from "./src/routes/shopRoutes.js";
import { startExpiryAlerts } from "./src/utils/expiryAlerts.js";
import { startBatchSweep } from "./src/utils/batches.js";
import batchRoutes from "./src/routes/batchRoutes.js";
import wishlistRoutes from "./src/routes/wishlistRoutes.js";
import couponRoutes from "./src/routes/couponRoutes.js";
import notificationRoutes from "./src/routes/notificationRoutes.js";
import reviewRoutes from "./src/routes/reviewRoutes.js";
import loyaltyRoutes from "./src/routes/loyaltyRoutes.js";
import partnerRoutes from "./src/routes/partnerRoutes.js";
import shopDocRoutes from "./src/routes/shopDocRoutes.js";
import searchRoutes from "./src/routes/searchRoutes.js";
import stockAlertRoutes from "./src/routes/stockAlertRoutes.js";
import priceAlertRoutes from "./src/routes/priceAlertRoutes.js";
import issueRoutes from "./src/routes/issueRoutes.js";
import returnRoutes from "./src/routes/returnRoutes.js";
import adsRoutes from "./src/routes/adsRoutes.js";
import chatRoutes from "./src/routes/chatRoutes.js";
import { startStockAlerts } from "./src/utils/stockAlerts.js";
import fraudRoutes from "./src/routes/fraudRoutes.js";
import { startFraudScan } from "./src/utils/fraud.js";
import { startPriceAlerts } from "./src/utils/priceAlerts.js";
import { UPLOAD_DIR } from "./src/utils/upload.js";
import { rateLimit } from "./src/utils/rateLimit.js";
import { securityHeaders, uploadsHeaders, sanitizeInput, apiLimit } from "./src/middleware/security.js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

dotenv.config();

// Fail early with a clear message instead of a confusing crash later
const missing = ["MONGO_URI", "JWT_SECRET"].filter(k => !process.env[k]);
if (missing.length) {
  console.error(`Missing ${missing.join(" and ")} in backend/.env. Copy .env.example to .env and fill it in.`);
  process.exit(1);
}
const weakSecret = process.env.JWT_SECRET === "replace_this_with_a_long_random_secret" || process.env.JWT_SECRET.length < 16;
if (weakSecret && process.env.NODE_ENV === "production") {
  console.error("JWT_SECRET is the example value or too short. Set a long random secret (32+ characters) before running in production.");
  process.exit(1);
}
if (weakSecret) console.warn("WARNING: JWT_SECRET is weak. Set a long random secret in backend/.env before going live.");

const app = express();
const isProd = process.env.NODE_ENV === "production";
if (isProd && !process.env.TRUST_PROXY) console.warn("WARNING: TRUST_PROXY is not set. Behind Render / Nginx / Caddy every user looks like one IP, so rate limits would block everyone together. Set TRUST_PROXY=true.");
if (isProd && !process.env.CLIENT_URL) console.warn("WARNING: CLIENT_URL is not set, so the browser site is only allowed from http://localhost:5173. Set it to your public address.");
// Android / iOS apps built with Capacitor (see mobile/) call the API from these origins. Login uses a bearer token, not cookies.
const APP_ORIGINS = ["https://localhost", "capacitor://localhost", "ionic://localhost"];
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173").split(",").map(s => s.trim().replace(/\/$/, "")).filter(Boolean);
app.use(cors({
  // Production: only the configured site(s). Development: any origin (localhost, 127.0.0.1, LAN address of this PC)
  origin: (origin, cb) => cb(null, !origin || !isProd || allowedOrigins.includes(origin) || APP_ORIGINS.includes(origin))
}));
app.disable("x-powered-by");
if (process.env.TRUST_PROXY) app.set("trust proxy", process.env.TRUST_PROXY === "true" ? 1 : process.env.TRUST_PROXY); // set behind Render / Nginx / a load balancer
app.use(securityHeaders(isProd));
app.use(express.json({ limit: "1mb" }));
app.use(sanitizeInput);
app.use("/uploads", uploadsHeaders, express.static(UPLOAD_DIR, { dotfiles: "deny", index: false }));
app.get("/api/health", (_req, res) => res.json({ status: "ok", app: "ApnaKart API", database: mongoose.connection.readyState === 1 ? "connected" : "not connected" }));
// If MongoDB is down, answer with a clear message instead of hanging
app.use("/api", (req, res, next) => {
  if (req.path === "/health" || mongoose.connection.readyState === 1) return next();
  res.status(503).json({ message: "Database is not connected. Start MongoDB and check MONGO_URI in backend/.env" });
});
app.use("/api", apiLimit());
// Slow down password guessing and sign-up / reset abuse
const authLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: Number(process.env.AUTH_RATE_LIMIT) || 40 });
app.use(["/api/auth/login", "/api/auth/register", "/api/auth/forgot-password", "/api/auth/reset-password"], authLimit);
app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/admin/fraud", fraudRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/vendor", vendorRoutes);
app.use("/api/shops", shopRoutes);
app.use("/api/wishlist", wishlistRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/loyalty", loyaltyRoutes);
app.use("/api/partner", partnerRoutes);
app.use("/api/shop-docs", shopDocRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/stock-alerts", stockAlertRoutes);
app.use("/api/price-alerts", priceAlertRoutes);
app.use("/api/issues", issueRoutes);
app.use("/api/returns", returnRoutes);
app.use("/api/batches", batchRoutes);
app.use("/api/ads", adsRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api", (_req, res) => res.status(404).json({ message: "Not found" }));

// Single-service deploy: when the frontend has been built (npm run build), this server also serves it,
// so the site and the API share one address (no CORS, no second host).
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(process.env.FRONTEND_DIST || path.join(__dirname, "..", "frontend", "dist"));
if (fs.existsSync(path.join(DIST, "index.html"))) {
  // The service worker and manifest must always be re-checked, or devices keep an old app version
  app.get(["/sw.js", "/manifest.webmanifest", "/offline.html"], (req, res, next) => {
    res.set("Cache-Control", "no-cache");
    if (req.path === "/manifest.webmanifest") res.type("application/manifest+json");
    if (req.path === "/sw.js") res.set("Service-Worker-Allowed", "/");
    next();
  });
  app.use("/assets", express.static(path.join(DIST, "assets"), { immutable: true, maxAge: "1y" }));
  app.use(express.static(DIST, { index: false, maxAge: "1h" }));
  // Single-page app: any other page address opens the app (never for /api or /uploads)
  app.get(/^\/(?!api\/|uploads\/|assets\/).*/, (_req, res) => res.set("Cache-Control", "no-cache").sendFile(path.join(DIST, "index.html")));
  console.log(`Serving the web app from ${DIST}`);
}

// Central error handler: turns common library errors into clean 4xx answers instead of 500s
app.use((err, _req, res, _next) => {
  let status = err.status || err.statusCode || 500;
  let message = err.message || "Server error";
  if (err.name === "MulterError") {
    status = 400;
    message = err.code === "LIMIT_FILE_SIZE" ? "The file is too large" : "Could not read the uploaded file";
  } else if (err.name === "CastError") { status = 404; message = "Not found"; }
  else if (err.name === "ValidationError") { status = 400; message = Object.values(err.errors || {})[0]?.message || "Invalid data"; }
  else if (err.code === 11000) { status = 409; message = "That already exists"; }
  else if (err.type === "entity.parse.failed") { status = 400; message = "Invalid request body"; }
  if (status >= 500) { console.error(err); message = "Server error"; }
  res.status(status).json({ message });
});

process.on("unhandledRejection", reason => console.error("Unhandled rejection:", reason));

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => console.log(`ApnaKart API running on http://localhost:${PORT}`));
// Let a platform (Docker, Render, systemd) stop the server cleanly: finish open requests, close the database
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => {
  console.log(`${sig} received, shutting down`);
  server.close(() => mongoose.connection.close(false).finally(() => process.exit(0)));
  setTimeout(() => process.exit(0), 10000).unref();
});

// Keep trying to reach MongoDB instead of exiting, so the API stays reachable and reports the problem clearly
let expiryTimerStarted = false, stockTimerStarted = false, batchTimerStarted = false, priceTimerStarted = false, fraudTimerStarted = false;
async function connectDb() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log("MongoDB connected");
    if (!expiryTimerStarted) { expiryTimerStarted = true; startExpiryAlerts(); }
    if (!batchTimerStarted) { batchTimerStarted = true; startBatchSweep(); }
    if (!stockTimerStarted) { stockTimerStarted = true; startStockAlerts(); }
    if (!priceTimerStarted) { priceTimerStarted = true; startPriceAlerts(); }
    if (!fraudTimerStarted) { fraudTimerStarted = true; startFraudScan(); }
  } catch (err) {
    console.error(`MongoDB connection failed: ${err.message}\nIs MongoDB running? Retrying in 5 seconds...`);
    setTimeout(connectDb, 5000);
  }
}
connectDb();
