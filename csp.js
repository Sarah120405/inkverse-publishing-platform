// csp.js
// One place that builds the policy string, so dev, preview and (later) your
// production host all use the same list of sources.

export const buildCsp = ({
  dev = false,
  apiOrigin = "http://localhost:3000",
} = {}) => {
  const directives = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "https://js.stripe.com"],
    "style-src": ["'self'", "https://fonts.googleapis.com"],
    // blob: for image previews of uploaded covers, data: for small inline images
    "img-src": [
      "'self'",
      "data:",
      "blob:",
      "https://*.stripe.com",
      "https://images.upsplash.com",
    ],
    "font-src": ["'self'", "https://fonts.gstatic.com"],
    // api.stripe.com: Stripe.js calls it from your page, for example when confirming a payment
    "connect-src": [
      "'self'",
      apiOrigin,
      "https://api.stripe.com",
      "https://r.stripe.com",
    ],
    // hooks.stripe.com: the 3-D Secure authentication frame
    "frame-src": [
      "'self'",
      "https://js.stripe.com",
      "https://hooks.stripe.com",
    ],
    "worker-src": ["'self'"],
    "manifest-src": ["'self'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "frame-ancestors": ["'none'"],
    // Chrome uses report-to (a named group from the Reporting-Endpoints header);
    // Firefox and Safari only understand report-uri. Keep both.
    "report-to": [REPORT_GROUP],
    "report-uri": [reportUrl(apiOrigin)],
  };

  if (dev) {
    // Only the Vite dev server needs these. Do not copy them to production.
    directives["script-src"].push("'unsafe-inline'"); // React Fast Refresh preamble
    directives["style-src"].push("'unsafe-inline'"); // Vite injects a <style> tag for every CSS file
    directives["connect-src"].push("ws://localhost:5173"); // hot reload socket
  }

  return Object.entries(directives)
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ");
};

const REPORT_GROUP = "inkverse-csp";
const reportUrl = (apiOrigin) => `${apiOrigin}/api/csp-report`;

// Value of the Reporting-Endpoints response header. The endpoint URL now comes
// from the same apiOrigin as the policy, so it is written in one place.
export const reportingEndpointsHeader = (apiOrigin = "http://localhost:3000") =>
  `${REPORT_GROUP}="${reportUrl(apiOrigin)}"`;
