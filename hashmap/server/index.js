// import express from "express";
// import cors from "cors";
// import { createClient } from "redis";
// import { encodeBase62 } from "./services/base_62_service.js";

// const app = express();
// app.use(cors());
// app.use(express.json());

// const redisClient = createClient({
//   url: "redis://localhost:6379",
// });

// redisClient.on("connect", () => {
//   console.log("Redis is connected");
// });

// /* ---------------- RATE LIMITER ---------------- */
// async function rateLimiter(req, res) {
//   const ip = req.ip;
//   const key = `rate:${ip}`;

//   const requests = await redisClient.incr(key);

//   if (requests === 1) {
//     await redisClient.expire(key, 60);
//   }

//   if (requests > 5) {
//     res.status(429).json({
//       status: false,
//       error: "Too many requests",
//     });
//     return false;
//   }

//   return true;
// }

// /* ---------------- SHORTEN ---------------- */
// app.post("/shorten", async (req, res) => {
//   try {
//     const allowed = await rateLimiter(req, res);
//     if (!allowed) return;

//     const { originalURL } = req.body;

//     if (!originalURL) {
//       return res.status(400).json({
//         status: false,
//         error: "URL required",
//       });
//     }

//     // Duplicate check
//     const existingShortId = await redisClient.get(`reverse:${originalURL}`);
//     if (existingShortId) {
//       return res.json({
//         status: true,
//         shortId: existingShortId,
//         data: `http://localhost:3001/${existingShortId}`,
//       });
//     }

//     const id = await redisClient.incr("global_counter");
//     const shortUrlId = encodeBase62(id);

//     await redisClient.set(`url:${shortUrlId}`, originalURL, {
//       EX: 86400,
//     });

//     await redisClient.set(`reverse:${originalURL}`, shortUrlId, {
//       EX: 86400,
//     });

//     return res.json({
//       status: true,
//       shortId: shortUrlId,
//       data: `http://localhost:3001/${shortUrlId}`,
//     });

//   } catch (err) {
//     return res.status(500).json({
//       status: false,
//       error: "Internal server error",
//     });
//   }
// });

// /* ---------------- ANALYTICS (MOVE ABOVE REDIRECT) ---------------- */
// app.get("/analytics/:shortUrlId", async (req, res) => {
//   const { shortUrlId } = req.params;

//   const clicks = await redisClient.get(`clicks:${shortUrlId}`);

//   return res.json({
//     status: true,
//     shortUrlId,
//     totalClicks: clicks || 0,
//   });
// });

// /* ---------------- REDIRECT ---------------- */
// app.get("/:shortUrlId", async (req, res) => {
//   const { shortUrlId } = req.params;

//   const originalUrl = await redisClient.get(`url:${shortUrlId}`);

//   if (!originalUrl) {
//     return res.status(404).json({
//       status: false,
//       error: "URL expired or not found",
//     });
//   }

//   await redisClient.incr(`clicks:${shortUrlId}`);

//   return res.redirect(originalUrl);
// });

// /* ---------------- START ---------------- */
// app.listen(3001, async () => {
//   await redisClient.connect();
//   console.log("Backend running on port 3001");
// });

import express from "express";
import cors from "cors";
import { createClient } from "redis";
import { encodeBase62 } from "./services/base_62_service.js";

const app = express();
app.use(cors());
app.use(express.json());

const redisClient = createClient({ url: "redis://localhost:6379" });
redisClient.on("connect", () => console.log("Redis is connected"));

/* ── RATE LIMITER ── */
async function rateLimiter(req, res) {
  const key = `rate:${req.ip}`;
  // ✅ FIX: Atomic — set only if not exists, then incr (no race condition)
  await redisClient.set(key, 0, { NX: true, EX: 60 });
  const requests = await redisClient.incr(key);
  if (requests > 5) {
    res.status(429).json({ status: false, error: "Too many requests. Try again in a minute." });
    return false;
  }
  return true;
}

/* ── URL VALIDATION ── */
function isValidUrl(str) {
  try {
    const url = new URL(str);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch { return false; }
}

/* ── SHORTEN ── */
app.post("/shorten", async (req, res) => {
  try {
    const allowed = await rateLimiter(req, res);
    if (!allowed) return;

    const { originalURL, customAlias } = req.body;

    if (!originalURL)
      return res.status(400).json({ status: false, error: "URL required" });

    // ✅ NEW: URL validation
    if (!isValidUrl(originalURL))
      return res.status(400).json({ status: false, error: "Invalid URL. Must start with http:// or https://" });

    // Duplicate check
    const existingShortId = await redisClient.get(`reverse:${originalURL}`);
    if (existingShortId) {
      const [ttl, clicks] = await Promise.all([
        redisClient.ttl(`url:${existingShortId}`),
        redisClient.get(`clicks:${existingShortId}`),
      ]);
      return res.json({
        status: true, shortId: existingShortId,
        data: `http://localhost:3001/${existingShortId}`,
        totalClicks: Number(clicks) || 0,
        expiresInSeconds: ttl, duplicate: true,
      });
    }

    if (customAlias && await redisClient.get(`url:${customAlias}`))
      return res.status(409).json({ status: false, error: "Alias already taken" });

    const id = await redisClient.incr("global_counter");
    const shortUrlId = customAlias || encodeBase62(id);
    const TTL = 86400;

    await Promise.all([
      redisClient.set(`url:${shortUrlId}`, originalURL, { EX: TTL }),
      redisClient.set(`reverse:${originalURL}`, shortUrlId, { EX: TTL }),
      // ✅ FIX: clicks initialized with same TTL — no orphaned keys
      redisClient.set(`clicks:${shortUrlId}`, 0, { EX: TTL }),
    ]);

    return res.json({
      status: true, shortId: shortUrlId,
      data: `http://localhost:3001/${shortUrlId}`,
      totalClicks: 0, expiresInSeconds: TTL,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ status: false, error: "Internal server error" });
  }
});

/* ── ANALYTICS ── */
app.get("/analytics/:shortUrlId", async (req, res) => {
  const { shortUrlId } = req.params;
  const [clicks, originalUrl, ttl] = await Promise.all([
    redisClient.get(`clicks:${shortUrlId}`),
    redisClient.get(`url:${shortUrlId}`),
    redisClient.ttl(`url:${shortUrlId}`),
  ]);
  if (!originalUrl)
    return res.status(404).json({ status: false, error: "URL not found or expired" });
  return res.json({ status: true, shortUrlId, originalUrl, totalClicks: Number(clicks) || 0, expiresInSeconds: ttl });
});

/* ── REDIRECT ── */
app.get("/:shortUrlId", async (req, res) => {
  const { shortUrlId } = req.params;
  const originalUrl = await redisClient.get(`url:${shortUrlId}`);
  if (!originalUrl)
    return res.status(404).json({ status: false, error: "URL expired or not found" });
  await redisClient.incr(`clicks:${shortUrlId}`);
  return res.redirect(originalUrl);
});

/* ── START ── */
// ✅ FIX: Connect Redis BEFORE server starts, not inside listen callback
await redisClient.connect();
app.listen(3001, () => console.log("Backend running on port 3001"));