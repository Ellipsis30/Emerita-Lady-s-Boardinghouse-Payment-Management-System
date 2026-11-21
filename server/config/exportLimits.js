// Central limits for export/download actions.
// MAX_REQUESTS requests per WINDOW_SECONDS per user (per IP when logged out).
// Add an ACTIONS entry to override a single action; everything else uses the defaults.
const MAX_REQUESTS = 3; // 
const WINDOW_SECONDS = 120;

const ACTIONS = {
  'reports.csv': { max: MAX_REQUESTS, window: WINDOW_SECONDS },
  'reports.pdf': { max: MAX_REQUESTS, window: WINDOW_SECONDS },
  'receipt.pdf': { max: MAX_REQUESTS, window: WINDOW_SECONDS },
  'statement.pdf': { max: MAX_REQUESTS, window: WINDOW_SECONDS },
  'lease.pdf': { max: MAX_REQUESTS, window: WINDOW_SECONDS },
};

module.exports = { MAX_REQUESTS, WINDOW_SECONDS, ACTIONS };
