import arcjet, { tokenBucket } from "@arcjet/node";

if (!process.env.ARCJET_KEY) {
  console.warn("[WARN] ARCJET_KEY is not set. /api/limited will return 503 until configured.");
}

// Keyed by custom "userId" characteristic so attendees sharing one Wi-Fi NAT IP
// each get an isolated Token Bucket instead of sharing one global bucket.
export const aj = arcjet({
  key: process.env.ARCJET_KEY || "ajkey_missing",
  characteristics: ["userId"],
  rules: [
    tokenBucket({
      mode: "LIVE",
      refillRate: 1, // Add 1 token...
      interval: 10,  // ...every 10 seconds
      capacity: 5,   // Allow burst of up to 5 requests
    }),
  ],
});
