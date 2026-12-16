import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import arcjet, { tokenBucket } from "@arcjet/node";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load .env if present (Node 20.12+ / 26 native support)
try {
  process.loadEnvFile();
} catch {
  // Ignore when .env is absent and env vars are passed directly
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.static(path.join(__dirname, "public")));

if (!process.env.ARCJET_KEY) {
  console.warn("[WARN] ARCJET_KEY is not set. /api/limited will fail open until configured.");
}

// Configure Arcjet with a custom "userId" characteristic so attendees on the same LAN Wi-Fi
// each receive an isolated token bucket instead of sharing a single NAT IP bucket.
const aj = arcjet({
  key: process.env.ARCJET_KEY || "ajkey_missing",
  characteristics: ["userId"],
  rules: [
    tokenBucket({
      mode: "LIVE",
      refillRate: 1,
      interval: 10,
      capacity: 5,
    }),
  ],
});

const stats = {
  allowed: 0,
  blocked: 0,
  queued: 0,
  shed: 0,
};

function getUserId(req) {
  const raw = typeof req.query.user === "string" ? req.query.user.trim() : "";
  return raw || req.ip || "anon";
}

function getLanUrls(port) {
  const urls = [];
  for (const nets of Object.values(os.networkInterfaces())) {
    for (const net of nets || []) {
      if (net.family === "IPv4" && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}

// 1. RATE LIMITING ENDPOINT (Hard Rejection - 429)
app.get("/api/limited", async (req, res) => {
  const userId = getUserId(req);

  try {
    const decision = await aj.protect(req, { userId, requested: 1 });

    if (decision.reason.isRateLimit()) {
      res.set("X-RateLimit-Limit", String(decision.reason.max));
      res.set("X-RateLimit-Remaining", String(decision.reason.remaining));
      res.set("X-RateLimit-Reset", String(decision.reason.reset));
    }

    if (decision.isDenied()) {
      stats.blocked++;
      const resetSec = decision.reason.isRateLimit() ? decision.reason.reset : 10;
      res.set("Retry-After", String(resetSec));
      console.log(`[429 BLOCKED] User: ${userId} | Remaining: 0 | Retry-After: ${resetSec}s`);
      return res.status(429).json({
        status: "429 Too Many Requests",
        message: `Bucket empty! Wait ~${resetSec}s for a token to refill.`,
        resetInSeconds: resetSec,
      });
    }

    if (decision.isErrored()) {
      console.error("[ARCJET ERROR]", decision.reason.message);
      return res.status(503).json({
        status: "503 Service Unavailable",
        message: "Rate limiter error — check ARCJET_KEY configuration.",
      });
    }

    stats.allowed++;
    const remaining = decision.reason.isRateLimit() ? decision.reason.remaining : "?";
    console.log(`[200 ALLOWED] User: ${userId} | Remaining tokens: ${remaining}`);
    return res.json({
      status: "200 OK",
      message: `Success! Tokens left: ${remaining}`,
      remaining,
    });
  } catch (err) {
    console.error("[ERROR /api/limited]", err.message);
    return res.status(500).json({ status: "500 Error", message: err.message });
  }
});

// 2. THROTTLING ENDPOINT (Traffic Shaping / Leaky Bucket Queue)
let nextAvailableTime = Date.now();
const SPACING_MS = 1500; // Process 1 request every 1.5 seconds globally
const MAX_QUEUE_DELAY_MS = 10000; // Shed load if backlog exceeds 10 seconds

app.get("/api/throttled", async (req, res) => {
  const userId = getUserId(req);
  const now = Date.now();
  const scheduledTime = Math.max(now, nextAvailableTime);
  const delay = scheduledTime - now;

  if (delay > MAX_QUEUE_DELAY_MS) {
    stats.shed++;
    console.log(`[503 SHED] User: ${userId} | Queue backlog ${(delay / 1000).toFixed(1)}s > 10s`);
    return res.status(503).json({
      status: "503 Queue Full",
      message: "Server queue saturated (>10s backlog). Try again shortly.",
    });
  }

  nextAvailableTime = scheduledTime + SPACING_MS;
  stats.queued++;
  console.log(`[THROTTLED] User: ${userId} | Queued for ${delay}ms (in queue: ${stats.queued})`);

  await new Promise((resolve) => setTimeout(resolve, delay));
  stats.queued--;

  return res.json({
    status: "200 OK (Throttled)",
    message: `Processed after waiting ${(delay / 1000).toFixed(1)}s in queue`,
    delayMs: delay,
  });
});

app.get("/api/stats", (_req, res) => {
  const queueBacklogMs = Math.max(0, nextAvailableTime - Date.now());
  res.json({ ...stats, queueBacklogMs });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`\nLive Traffic Lab listening on http://0.0.0.0:${PORT}`);
  const lanUrls = getLanUrls(PORT);
  if (lanUrls.length) {
    console.log("Share one of these LAN URLs with attendees:");
    for (const url of lanUrls) console.log(`  -> ${url}`);
  }
  console.log("");
});
