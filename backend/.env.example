
import "./src/utils/asyncErrors.js";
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
import {
  securityHeaders,
  uploadsHeaders,
  sanitizeInput,
  apiLimit
} from "./src/middleware/security.js";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";

// ==========================================
// ENVIRONMENT CONFIGURATION
// ==========================================

dotenv.config();

const missing = ["MONGO_URI", "JWT_SECRET"].filter(
  key => !process.env[key]
);

if (missing.length) {
  console.error(
    `Missing ${missing.join(" and ")} in backend/.env. Copy .env.example to .env and fill it in.`
  );
  process.exit(1);
}

const weakSecret =
  process.env.JWT_SECRET === "replace_this_with_a_long_random_secret" ||
  process.env.JWT_SECRET.length < 16;

if (weakSecret && process.env.NODE_ENV === "production") {
  console.error(
    "JWT_SECRET is too weak. Set a long random secret before production."
  );
  process.exit(1);
}

if (weakSecret) {
  console.warn("WARNING: JWT_SECRET is weak.");
}

// ==========================================
// EXPRESS APPLICATION
// ==========================================

const app = express();
const isProd = process.env.NODE_ENV === "production";

const PORT = process.env.PORT || 5000;

if (isProd && !process.env.TRUST_PROXY) {
  console.warn("WARNING: Set TRUST_PROXY=true behind Render or a reverse proxy.");
}

if (isProd && !process.env.CLIENT_URL) {
  console.warn("WARNING: Set CLIENT_URL to your deployed frontend URL.");
}

const APP_ORIGINS = [
  "https://localhost",
  "capacitor://localhost",
  "ionic://localhost"
];

const allowedOrigins = (
  process.env.CLIENT_URL || "http://localhost:5173"
)
  .split(",")
  .map(origin => origin.trim().replace(/\/$/, ""))
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    callback(
      null,
      !origin ||
      !isProd ||
      allowedOrigins.includes(origin) ||
      APP_ORIGINS.includes(origin)
    );
  }
}));

app.disable("x-powered-by");

if (process.env.TRUST_PROXY) {
  app.set(
    "trust proxy",
    process.env.TRUST_PROXY === "true"
      ? 1
      : process.env.TRUST_PROXY
  );
}

app.use(securityHeaders(isProd));
app.use(express.json({ limit: "1mb" }));
app.use(sanitizeInput);

app.use(
  "/uploads",
  uploadsHeaders,
  express.static(UPLOAD_DIR, {
    dotfiles: "deny",
    index: false
  })
);

// ==========================================
// ROOT ROUTE
// ==========================================

app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to ApnaKart API!",
    status: "Server is running",
    version: "1.0.0",
    endpoints: {
      health: "/api/health",
      auth: "/api/auth",
      products: "/api/products",
      orders: "/api/orders",
      admin: "/api/admin",
      vendor: "/api/vendor",
      shops: "/api/shops"
    }
  });
});

// ==========================================
// DATABASE HEALTH CHECK
// ==========================================

app.get("/api/health", (_req, res) => {
  const connected = mongoose.connection.readyState === 1;

  res.status(connected ? 200 : 503).json({
    success: connected,
    status: "ok",
    app: "ApnaKart API",
    database: connected ? "connected" : "not connected",
    server: "running"
  });
});

// Block API requests when database is unavailable
app.use("/api", (req, res, next) => {
  if (
    req.path === "/health" ||
    mongoose.connection.readyState === 1
  ) {
    return next();
  }

  return res.status(503).json({
    message:
      "Database is not connected. Start MongoDB and check MONGO_URI in backend/.env"
  });
});

// ==========================================
// SECURITY AND RATE LIMITING
// ==========================================

app.use("/api", apiLimit());

const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: Number(process.env.AUTH_RATE_LIMIT) || 40
});

app.use(
  [
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/forgot-password",
    "/api/auth/reset-password"
  ],
  authLimit
);

// ==========================================
// API ROUTES
// ==========================================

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

// API 404 handler
app.use("/api", (_req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found"
  });
});

// ==========================================
// FRONTEND STATIC FILE SERVING
// ==========================================

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DIST = path.resolve(
  process.env.FRONTEND_DIST ||
  path.join(__dirname, "..", "frontend", "dist")
);

if (fs.existsSync(path.join(DIST, "index.html"))) {

  app.get(
    ["/sw.js", "/manifest.webmanifest", "/offline.html"],
    (req, res, next) => {
      res.set("Cache-Control", "no-cache");

      if (req.path === "/manifest.webmanifest") {
        res.type("application/manifest+json");
      }

      if (req.path === "/sw.js") {
        res.set("Service-Worker-Allowed", "/");
      }

      next();
    }
  );

  app.use(
    "/assets",
    express.static(path.join(DIST, "assets"), {
      immutable: true,
      maxAge: "1y"
    })
  );

  app.use(
    express.static(DIST, {
      index: false,
      maxAge: "1h"
    })
  );

  app.get(
    /^\/(?!api\/|uploads\/|assets\/).*/,
    (_req, res) => {
      res
        .set("Cache-Control", "no-cache")
        .sendFile(path.join(DIST, "index.html"));
    }
  );

  console.log(`Serving frontend from ${DIST}`);
}

// ==========================================
// CENTRAL ERROR HANDLER
// ==========================================

app.use((err, _req, res, _next) => {
  let status = err.status || err.statusCode || 500;
  let message = err.message || "Server error";

  if (err.name === "MulterError") {
    status = 400;
    message =
      err.code === "LIMIT_FILE_SIZE"
        ? "The file is too large"
        : "Could not read the uploaded file";

  } else if (err.name === "CastError") {
    status = 404;
    message = "Not found";

  } else if (err.name === "ValidationError") {
    status = 400;
    message =
      Object.values(err.errors || {})[0]?.message ||
      "Invalid data";

  } else if (err.code === 11000) {
    status = 409;
    message = "That already exists";

  } else if (err.type === "entity.parse.failed") {
    status = 400;
    message = "Invalid request body";
  }

  if (status >= 500) {
    console.error(err);
    message = "Server error";
  }

  res.status(status).json({ message });
});

// ==========================================
// PROCESS ERROR HANDLING
// ==========================================

process.on("unhandledRejection", reason => {
  console.error("Unhandled rejection:", reason);
});

// ==========================================
// START SERVER
// ==========================================

const server = app.listen(PORT, () => {
  console.log(
    `ApnaKart API running on http://localhost:${PORT}`
  );
});

// Graceful shutdown
for (const sig of ["SIGTERM", "SIGINT"]) {
  process.on(sig, () => {
    console.log(`${sig} received, shutting down`);

    server.close(() => {
      mongoose.connection
        .close(false)
        .finally(() => process.exit(0));
    });

    setTimeout(() => process.exit(0), 10000).unref();
  });
}

// ==========================================
// MONGODB CONNECTION
// ==========================================

let expiryTimerStarted = false;
let stockTimerStarted = false;
let batchTimerStarted = false;
let priceTimerStarted = false;
let fraudTimerStarted = false;

async function connectDb() {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 5000
    });

    console.log("MongoDB connected successfully");

    if (!expiryTimerStarted) {
      expiryTimerStarted = true;
      startExpiryAlerts();
    }

    if (!batchTimerStarted) {
      batchTimerStarted = true;
      startBatchSweep();
    }

    if (!stockTimerStarted) {
      stockTimerStarted = true;
      startStockAlerts();
    }

    if (!priceTimerStarted) {
      priceTimerStarted = true;
      startPriceAlerts();
    }

    if (!fraudTimerStarted) {
      fraudTimerStarted = true;
      startFraudScan();
    }

  } catch (err) {
    console.error(
      `MongoDB connection failed: ${err.message}\n` +
      "Is MongoDB running? Retrying in 5 seconds..."
    );

    setTimeout(connectDb, 5000);
  }
}

connectDb();
