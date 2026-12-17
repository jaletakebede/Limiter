import os from "node:os";

export function getUserId(req) {
  const raw = typeof req.query.user === "string" ? req.query.user.trim() : "";
  return raw || req.ip || "anon";
}

export function getLanUrls(port) {
  const urls = [];
  for (const nets of Object.values(os.networkInterfaces())) {
    for (const net of nets || []) {
      if (net.family === "IPv4" && !net.internal) {
        urls.push(`http://${net.address}:${port}`);
      }
    }
  }
  return urls;
}
