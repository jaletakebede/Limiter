import os from "node:os";
import express from "express";
import arcjet, { tokenBucket } from "@arcjet/node";

// Load .env if present (Node 20.12+ / 26 native support)
try {
  process.loadEnvFile();
} catch {
  // Ignore when .env is absent and env vars are passed directly
}

const app = express();
const PORT = Number(process.env.PORT) || 3000;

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

app.get("/api/stats", (_req, res) => {
  res.json(stats);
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
