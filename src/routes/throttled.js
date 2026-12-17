import { Router } from "express";
import { reserveQueueSlot, sleep } from "../limiters/leakyBucket.js";
import { stats } from "../state/stats.js";
import { getUserId } from "../utils/network.js";

const router = Router();

// THROTTLING: Traffic shaping via Leaky Bucket queue (delay, shed only on >10s backlog)
router.get("/", async (req, res) => {
  const userId = getUserId(req);
  const { accepted, delayMs } = reserveQueueSlot();

  if (!accepted) {
    stats.shed++;
    console.log(`[503 SHED] User: ${userId} | Queue backlog ${(delayMs / 1000).toFixed(1)}s > 10s`);
    return res.status(503).json({
      status: "503 Queue Full",
      message: "Server queue saturated (>10s backlog). Try again shortly.",
    });
  }

  stats.queued++;
  console.log(`[THROTTLED] User: ${userId} | Queued for ${delayMs}ms (in queue: ${stats.queued})`);

  await sleep(delayMs);
  stats.queued--;

  return res.json({
    status: "200 OK (Throttled)",
    message: `Processed after waiting ${(delayMs / 1000).toFixed(1)}s in queue`,
    delayMs,
  });
});

export default router;
