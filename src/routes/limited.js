import { Router } from "express";
import { stats } from "../state/stats.js";
import { getUserId } from "../utils/network.js";

function setRateLimitHeaders(res, reason) {
  if (!reason.isRateLimit()) return;
  res.set("X-RateLimit-Limit", String(reason.max));
  res.set("X-RateLimit-Remaining", String(reason.remaining));
  res.set("X-RateLimit-Reset", String(reason.reset));
}

/**
 * Reusable Express router factory for any Arcjet rate-limiting algorithm
 * (Token Bucket, Fixed Window, or Sliding Window).
 */
export function createRateLimitRouter({ client, label, allowLabel = "Remaining" }) {
  const router = Router();

  router.get("/", async (req, res) => {
    const userId = getUserId(req);

    try {
      const decision = await client.protect(req, { userId, requested: 1 });
      setRateLimitHeaders(res, decision.reason);

      if (decision.isDenied()) {
        stats.blocked++;
        const resetSec = decision.reason.isRateLimit() ? decision.reason.reset : 10;
        res.set("Retry-After", String(resetSec));
        console.log(`[${label} 429] User: ${userId} | Remaining: 0 | Retry-After: ${resetSec}s`);
        return res.status(429).json({
          status: "429 Too Many Requests",
          message: `[${label}] Limit reached! Wait ~${resetSec}s to reset.`,
          resetInSeconds: resetSec,
        });
      }

      if (decision.isErrored()) {
        console.error(`[${label} ERROR]`, decision.reason.message);
        return res.status(503).json({
          status: "503 Service Unavailable",
          message: "Rate limiter error — check ARCJET_KEY configuration.",
        });
      }

      stats.allowed++;
      const remaining = decision.reason.isRateLimit() ? decision.reason.remaining : "?";
      console.log(`[${label} 200] User: ${userId} | ${allowLabel}: ${remaining}`);
      return res.json({
        status: "200 OK",
        message: `[${label}] Success! ${allowLabel}: ${remaining}`,
        remaining,
      });
    } catch (err) {
      console.error(`[ERROR ${label}]`, err.message);
      return res.status(500).json({ status: "500 Error", message: err.message });
    }
  });

  return router;
}
