// middleware/cs-report-violation.js
import express from "express";

const cspReportRoute = express.Router();

const clip = (value, max = 300) =>
  typeof value === "string" ? value.slice(0, max) : (value ?? null);

// Reporting API (report-to) sends an ARRAY of { type, url, body }.
// The older report-uri sends ONE object: { "csp-report": { ... } }.
// Both become the same small shape. Reports are untrusted input from any client.
export const normalizeReports = (payload) => {
  const items = Array.isArray(payload) ? payload : [payload];
  const entries = [];

  for (const item of items) {
    if (!item || typeof item !== "object") continue;

    const body =
      item["csp-report"] ?? (item.type === "csp-violation" ? item.body : null);
    if (!body || typeof body !== "object") continue;

    entries.push({
      directive: clip(
        body.effectiveDirective ??
          body["effective-directive"] ??
          body["violated-directive"],
      ),
      blocked: clip(body.blockedURL ?? body["blocked-uri"]),
      document: clip(body.documentURL ?? body["document-uri"] ?? item.url),
      source: clip(body.sourceFile ?? body["source-file"]),
      line: Number.isInteger(body.lineNumber ?? body["line-number"])
        ? (body.lineNumber ?? body["line-number"])
        : null,
      disposition: clip(body.disposition, 20),
    });
  }

  return entries.slice(0, 50); // one request can never log more than 50 lines
};

cspReportRoute.post(
  "/api/csp-report",
  express.json({
    type: [
      "application/csp-report",
      "application/reports+json",
      "application/json",
    ],
    // a browser sends every queued report in one batch, so 10kb is too small
    limit: "100kb",
  }),
  (req, res) => {
    if (!req.body || typeof req.body !== "object") {
      return res.sendStatus(400);
    }

    // One JSON line per violation: easy to search, and newlines in a forged
    // report cannot inject fake log lines.
    for (const entry of normalizeReports(req.body)) {
      console.warn("CSP violation", JSON.stringify(entry));
    }

    // 204 even when a batch holds other report types (deprecation, intervention)
    return res.sendStatus(204);
  },
);

// Too large or not valid JSON: answer the browser directly instead of
// letting the error reach your global error handler.
cspReportRoute.use("/api/csp-report", (err, req, res, next) => {
  res.sendStatus(err.status === 413 ? 413 : 400);
});

export default cspReportRoute;
