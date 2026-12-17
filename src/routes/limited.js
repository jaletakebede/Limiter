import { Router } from "express";
import { aj } from "../config/arcjet.js";
import { stats } from "../state/stats.js";
import { getUserId } from "../utils/network.js";

const router = Router();

function setRateLimitHeaders(res, reason) {
  if (!reason.isRateLimit()) return;
  res.set("X-RateLimit-Limit", String(reason.max));
  res.set("X-RateLimit-Remaining", String(reason.remaining));
  res.set("X-RateLimit-Reset", String(reason.reset));
}

// RATE LIMITING: Hard rejection (HTTP 429) via Arcjet Token Bucket
router.get("/", async (req, res) => {
  const userId = getUserId(req);

  try {
    const decision = await aj.protect(req, { userId, requested: 1 });
    setRateLimitHeaders(res, decision.reason);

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

export default router;
