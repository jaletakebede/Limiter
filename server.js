import "./src/config/env.js";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { ajFixedWindow, ajSlidingWindow, ajTokenBucket } from "./src/config/arcjet.js";
import { createRateLimitRouter } from "./src/routes/limited.js";
import throttledRouter from "./src/routes/throttled.js";
import statsRouter from "./src/routes/stats.js";
import { getLanUrls } from "./src/utils/network.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

const app = express();

// 1. Static Live Traffic Lab UI
app.use(express.static(path.join(__dirname, "public")));

// 2. Rate Limiting Endpoints (Arcjet — Hard 429 Rejection)
app.use(
  "/api/limited",
  createRateLimitRouter({ client: ajTokenBucket, label: "Token Bucket", allowLabel: "Tokens left" })
);
app.use(
  "/api/fixed",
  createRateLimitRouter({ client: ajFixedWindow, label: "Fixed Window", allowLabel: "Remaining" })
);
app.use(
  "/api/sliding",
  createRateLimitRouter({ client: ajSlidingWindow, label: "Sliding Window", allowLabel: "Remaining" })
);

// 3. Throttling Endpoint (Leaky Bucket Queue — Delay / 503)
app.use("/api/throttled", throttledRouter);

// 4. Live Stats Endpoint for Dashboard
app.use("/api/stats", statsRouter);

// 5. Bind to 0.0.0.0 so attendees on the same Wi-Fi LAN can connect
app.listen(PORT, "0.0.0.0", () => {
  console.log(`\nLive Traffic Lab listening on http://0.0.0.0:${PORT}`);
  const lanUrls = getLanUrls(PORT);
  if (lanUrls.length) {
    console.log("Share one of these LAN URLs with attendees:");
    for (const url of lanUrls) console.log(`  -> ${url}`);
  }
  console.log("");
});
