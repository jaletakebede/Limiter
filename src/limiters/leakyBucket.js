// Leaky Bucket queue: smooths traffic spikes into a steady outflow rate.
export const SPACING_MS = 1500;         // Process 1 request every 1.5s globally
export const MAX_QUEUE_DELAY_MS = 10000; // Shed load if queue wait exceeds 10s

let nextAvailableTime = Date.now();

/**
 * Reserves the next slot in the global leaky-bucket queue.
 * Returns { accepted: false, delayMs } if backlog exceeds MAX_QUEUE_DELAY_MS.
 */
export function reserveQueueSlot() {
  const now = Date.now();
  const scheduledTime = Math.max(now, nextAvailableTime);
  const delayMs = scheduledTime - now;

  if (delayMs > MAX_QUEUE_DELAY_MS) {
    return { accepted: false, delayMs };
  }

  nextAvailableTime = scheduledTime + SPACING_MS;
  return { accepted: true, delayMs };
}

export function getQueueBacklogMs() {
  return Math.max(0, nextAvailableTime - Date.now());
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
