const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const app = express();
const PORT = process.env.PORT || 3000;

// ─── Middleware ─────────────────────────────────────────────────────────────

// CORS configuration
const corsOptions = {
  origin: process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(",")
    : "*",
  methods: ["GET", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true,
  maxAge: 86400, // 24 hours
};

app.use(cors(corsOptions));

// Security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
    },
  },
  hsts: {
    maxAge: 31536000,
    includeSubDomains: true,
    preload: true,
  },
}));

// Logging
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: {
    success: false,
    error: "Too many requests, please try again later.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use("/contests", limiter);

// Parse JSON bodies
app.use(express.json());

// Request timeout
app.use((req, res, next) => {
  req.setTimeout(30000); // 30 seconds
  res.setTimeout(30000);
  next();
});

// ─── Helpers ────────────────────────────────────────────────────────────────

function toISO(epochSeconds) {
  return new Date(epochSeconds * 1000).toISOString();
}

function secondsToHHMM(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

// ─── Fetchers ────────────────────────────────────────────────────────────────

async function fetchCodeforces() {
  const res = await fetch("https://codeforces.com/api/contest.list?gym=false");
  if (!res.ok) throw new Error(`Codeforces API error: ${res.status}`);
  const json = await res.json();

  const now = Math.floor(Date.now() / 1000);
  return json.result
    .filter((c) => c.phase === "BEFORE")
    .map((c) => ({
      platform: "Codeforces",
      name: c.name,
      url: `https://codeforces.com/contest/${c.id}`,
      startTime: toISO(c.startTimeSeconds),
      startTimeEpoch: c.startTimeSeconds,
      duration: secondsToHHMM(c.durationSeconds),
      durationSeconds: c.durationSeconds,
    }))
    .sort((a, b) => a.startTimeEpoch - b.startTimeEpoch);
}

async function fetchLeetCode() {
  const query = `
    query contestV2UpcomingContests {
      contestV2UpcomingContests {
        titleSlug
        title
        startTime
        duration
      }
    }
  `;

  const res = await fetch("https://leetcode.com/graphql/", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "operation-name": "contestV2UpcomingContests",
    },
    body: JSON.stringify({ query, variables: {}, operationName: "contestV2UpcomingContests" }),
  });

  if (!res.ok) throw new Error(`LeetCode API error: ${res.status}`);
  const json = await res.json();

  const contests = json?.data?.contestV2UpcomingContests ?? [];
  return contests.map((c) => ({
    platform: "LeetCode",
    name: c.title,
    url: `https://leetcode.com/contest/${c.titleSlug}`,
    startTime: toISO(c.startTime),
    startTimeEpoch: c.startTime,
    duration: secondsToHHMM(c.duration),
    durationSeconds: c.duration,
  }));
}

async function fetchCodeChef() {
  const res = await fetch(
    "https://www.codechef.com/api/list/contests/all?sort_by=START&sorting_order=asc&offset=0&mode=future",
    {
      headers: {
        accept: "application/json",
        "x-requested-with": "XMLHttpRequest",
      },
    }
  );

  if (!res.ok) throw new Error(`CodeChef API error: ${res.status}`);
  const json = await res.json();

  const future = json?.future_contests ?? [];
  return future.map((c) => {
    const startEpoch = Math.floor(new Date(c.contest_start_date_iso).getTime() / 1000);
    const endEpoch = Math.floor(new Date(c.contest_end_date_iso).getTime() / 1000);
    const durationSeconds = endEpoch - startEpoch;
    return {
      platform: "CodeChef",
      name: c.contest_name,
      url: `https://www.codechef.com/${c.contest_code}`,
      startTime: new Date(c.contest_start_date_iso).toISOString(),
      startTimeEpoch: startEpoch,
      duration: secondsToHHMM(durationSeconds),
      durationSeconds,
    };
  });
}

// ─── Routes ──────────────────────────────────────────────────────────────────

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    success: true,
    status: "healthy",
    timestamp: new Date().toISOString(),
  });
});

// Main contests endpoint
app.get("/contests", async (req, res) => {
  const results = await Promise.allSettled([
    fetchCodeforces(),
    fetchLeetCode(),
    fetchCodeChef(),
  ]);

  const [cf, lc, cc] = results;

  const contests = [
    ...(cf.status === "fulfilled" ? cf.value : []),
    ...(lc.status === "fulfilled" ? lc.value : []),
    ...(cc.status === "fulfilled" ? cc.value : []),
  ].sort((a, b) => a.startTimeEpoch - b.startTimeEpoch);

  const errors = {};
  if (cf.status === "rejected") errors.codeforces = cf.reason?.message;
  if (lc.status === "rejected") errors.leetcode = lc.reason?.message;
  if (cc.status === "rejected") errors.codechef = cc.reason?.message;

  res.json({
    success: true,
    fetchedAt: new Date().toISOString(),
    total: contests.length,
    ...(Object.keys(errors).length ? { errors } : {}),
    contests,
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "Route not found",
    path: req.path,
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Error:", err);
  res.status(err.status || 500).json({
    success: false,
    error: process.env.NODE_ENV === "production"
      ? "Internal server error"
      : err.message,
    ...(process.env.NODE_ENV !== "production" && { stack: err.stack }),
  });
});

// ─── Server ──────────────────────────────────────────────────────────────────

const server = app.listen(PORT, () => {
  console.log(`🚀 Contest API running at http://localhost:${PORT}`);
  console.log(`📊 Endpoints:`);
  console.log(`   - GET /health`);
  console.log(`   - GET /contests`);
  console.log(`🔒 CORS enabled for: ${corsOptions.origin}`);
  console.log(`⚡ Environment: ${process.env.NODE_ENV || "development"}`);
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("SIGTERM signal received: closing HTTP server");
  server.close(() => {
    console.log("HTTP server closed");
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  console.log("\nSIGINT signal received: closing HTTP server");
  server.close(() => {
    console.log("HTTP server closed");
    process.exit(0);
  });
});