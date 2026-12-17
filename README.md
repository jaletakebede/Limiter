# Live Traffic Lab — Rate Limiting & Throttling

Interactive Express.js + Arcjet demo for demonstrating **Rate Limiting** (`429 Too Many Requests` via Token Bucket) vs. **Throttling** (Leaky Bucket FIFO queue) over a local Wi-Fi network.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create `.env` from `.env.example` and add your Arcjet key (`https://app.arcjet.com`):
   ```bash
   cp .env.example .env
   ```

3. Run the server (binds to `0.0.0.0:3000` for LAN access):
   ```bash
   ARCJET_ENV=development ARCJET_KEY=ajkey_... npm start
   ```
   Or if `.env` is configured:
   ```bash
   npm run dev
   ```

4. If your Linux firewall is active, allow port `3000`:
   ```bash
   sudo ufw allow 3000
   ```

5. Share the printed LAN URL (`http://<YOUR_LOCAL_IP>:3000`) with attendees on the same Wi-Fi.

## Project Structure

```text
server.js                     # Express app setup, routes, and 0.0.0.0 LAN listener
public/index.html             # Live Traffic Lab UI
src/
├── config/
│   ├── env.js                # Loads .env while preserving CLI env overrides
│   └── arcjet.js             # Arcjet clients: Token Bucket, Fixed Window, Sliding Window
├── limiters/
│   └── leakyBucket.js        # Leaky Bucket queue scheduler (1.5s spacing, 10s max backlog)
├── routes/
│   ├── limited.js            # Reusable Arcjet router (/api/limited, /api/fixed, /api/sliding)
│   ├── throttled.js          # GET /api/throttled (Throttling -> delay / 503)
│   └── stats.js              # GET /api/stats    (Live counters)
├── state/
│   └── stats.js              # Shared live traffic counters
└── utils/
    └── network.js            # getUserId(req) and getLanUrls(port)
```

## Endpoints

- `GET /` — Mobile-friendly Live Traffic Lab UI
- `GET /api/limited?user=<name>` — Arcjet `tokenBucket` (`capacity: 5`, `refillRate: 1`, `interval: 10s`, keyed by `userId`) returning `429` + `Retry-After` & `X-RateLimit-*` headers when empty
- `GET /api/fixed?user=<name>` — Arcjet `fixedWindow` (`max: 5`, `window: 15s`, keyed by `userId`) resetting all 5 requests at window rollover
- `GET /api/sliding?user=<name>` — Arcjet `slidingWindow` (`max: 5`, `interval: 15s`, keyed by `userId`) smoothing boundary spikes
- `GET /api/throttled?user=<name>` — Global leaky-bucket queue spacing requests by `1500ms`, shedding with `503` if queue backlog exceeds `10s`
- `GET /api/stats` — Live counters (`allowed`, `blocked`, `queued`, `shed`, `queueBacklogMs`)

## Classroom Demo

See [DEMO_GUIDE.md](./DEMO_GUIDE.md) for the step-by-step live presenter script (LAN prep, Burst Test, Stampede Test, and wrap-up question).
