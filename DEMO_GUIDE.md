# Classroom Demo Guide — Live Traffic Lab

A step-by-step **10-minute live demo script** for presenting **Rate Limiting vs. Throttling** over a local Wi-Fi network using this project.

---

## 1. Before Class (2-Minute Setup)

1. Get a free Arcjet key from [app.arcjet.com](https://app.arcjet.com) and configure `.env`:
   ```bash
   cp .env.example .env
   # Set ARCJET_KEY=ajkey_... inside .env
   ```

2. If your Linux firewall (`ufw`) is enabled, allow port `3000`:
   ```bash
   sudo ufw allow 3000
   ```

3. Start the server in a terminal **visible on the projector**:
   ```bash
   npm run dev
   ```
   Or pass environment variables directly:
   ```bash
   ARCJET_ENV=development ARCJET_KEY=ajkey_... npm start
   ```

4. Note the LAN URL printed by the server on startup, for example:
   ```text
   -> http://192.168.1.42:3000
   ```

> **Quick Check:** Test opening the LAN URL from your own phone before the session starts. If campus/office Wi-Fi has **AP/client isolation** enabled (blocking phone-to-laptop traffic), switch to a phone hotspot for the demo.

---

## 2. Connect the Room (1 Minute)

- Share `http://<YOUR_LAN_IP>:3000` on the projector or whiteboard.
- Tell attendees:
  > *"Open this link on your phone or laptop, type your **first name** in the input box so we can see your requests on the projector, and wait before clicking."*

---

## 3. Round 1 — The Burst Test: Rate Limiting (3 Minutes)

- **Prompt to class:**
  > *"Tap **Token Bucket** **7 times as fast as you can**. Then compare **Fixed Window** vs. **Sliding Window** (5 requests per 15s) and hover over each card to show how they reset."*

- **What everyone sees:**
  - **Phones:** First 5 clicks return green `[200]` (`Tokens left: 4 → 3 → 2 → 1 → 0`). Clicks 6 and 7 immediately return red `[429]`.
  - **Projector terminal:** Streams `[Token Bucket 200]`, `[Fixed Window 200]`, `[Sliding Window 200]`, and `429` blocks per user.
  - **Top counters:** `Allowed` and `429 Blocked` climb in real time.

- **Key points to explain:**
  1. **Token Bucket (`capacity: 5`, `refillRate: 1`, `interval: 10s`):** Allows a burst of 5 requests, then refills gradually (+1 token every 10s).
  2. **Fixed Window (`5 / 15s`) vs. Sliding Window (`5 / 15s`):** Fixed Window resets all 5 at once on the clock boundary; Sliding Window weights the previous window to smooth edge spikes.
  3. **Per-user isolation:** Everyone got their own bucket because Arcjet is keyed on `characteristics: ["userId"]`.

---

## 4. Round 2 — The Stampede Test: Throttling (3 Minutes)

- **Prompt to class:**
  > *"Stop tapping the rate-limit cards. Put your finger over **Throttled API** (`Leaky Bucket Queue`). On my count of 3, everyone tap it **3 times** simultaneously. 1… 2… 3… **GO!**"*

- **What everyone sees:**
  - **Phones:** Almost no immediate errors. Responses return in **amber** with steadily growing latency: `1.5s`, `3.0s`, `4.5s`, `6.0s`, `7.5s`…
  - **Projector terminal:** Streams `[THROTTLED] User: <name> | Queued for 4500ms (in queue: 4)`.
  - **Overflow:** If the combined queue backlog exceeds `10s`, later clicks receive `[503] Server queue saturated`.

- **Key points to explain:**
  1. **Leaky Bucket Queue (`SPACING_MS = 1500`):** All attendees share one global queue; the server releases **1 request every 1.5 seconds**.
  2. **Rate Limit vs. Throttle:** The first 3 cards **protect** by dropping excess traffic immediately (`429`); **Throttled API** **stabilizes** by smoothing the spike over time and only sheds (`503`) when the queue saturates.

---

## 5. Wrap-Up Discussion (1–2 Minutes)

Ask the class:
> *"We tracked each person using `characteristics: ["userId"]` via `?user=<name>`. What would happen right now if we used IP address (`ip.src`) instead?"*

- **Takeaway:** On shared campus Wi-Fi, NAT, or a corporate VPN, everyone shares the same public IP—so **one spammer would `429`-block the entire room**. Production APIs should rate-limit by authenticated `userId` or API key whenever possible.

---

## 6. After Class Cleanup (Optional)

Close port `3000` in `ufw` if you opened it for the session:

```bash
sudo ufw delete allow 3000
```
