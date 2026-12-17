import { Router } from "express";
import { getQueueBacklogMs } from "../limiters/leakyBucket.js";
import { stats } from "../state/stats.js";

const router = Router();

router.get("/", (_req, res) => {
  res.json({
    ...stats,
    queueBacklogMs: getQueueBacklogMs(),
  });
});

export default router;
