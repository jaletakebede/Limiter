import arcjet, { fixedWindow, slidingWindow, tokenBucket } from "@arcjet/node";

if (!process.env.ARCJET_KEY) {
  console.warn("[WARN] ARCJET_KEY is not set. Rate-limited routes will return 503 until configured.");
}

// Keyed by custom "userId" characteristic so attendees sharing one Wi-Fi NAT IP
// each get an isolated rate-limit state instead of sharing one global bucket.
function createLimiter(rule) {
  return arcjet({
    key: process.env.ARCJET_KEY || "ajkey_missing",
    characteristics: ["userId"],
    rules: [rule],
  });
}

// 1. Token Bucket: allows bursts up to 5, refills +1 token every 10s
export const ajTokenBucket = createLimiter(
  tokenBucket({
    mode: "LIVE",
    refillRate: 1,
    interval: 10,
    capacity: 5,
  })
);

// 2. Fixed Window: rigid 15s window allowing up to 5 requests, resets all at once
export const ajFixedWindow = createLimiter(
  fixedWindow({
    mode: "LIVE",
    window: "15s",
    max: 5,
  })
);

// 3. Sliding Window: rolling 15s interval allowing up to 5 requests, prevents edge spikes
export const ajSlidingWindow = createLimiter(
  slidingWindow({
    mode: "LIVE",
    interval: "15s",
    max: 5,
  })
);
