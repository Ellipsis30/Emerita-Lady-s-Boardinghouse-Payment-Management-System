// One login form for both portals: find which table the email belongs to, then
// run the existing admin (token) or tenant (OTP) handler so both flows stay in
// one place instead of being copied here.
const Landlady = require("../models/Landlady");
const Tenant = require("../models/Tenant");
const landladyAuthController = require("./landladyAuthController");
const tenantAuthController = require("./tenantAuthController");

// Run a portal login handler and capture the JSON it would have sent.
function runHandler(handler, req) {
  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(body) {
        resolve({ status: this.statusCode, body });
        return this;
      },
    };
    Promise.resolve()
      .then(() => handler(req, res))
      .catch(reject);
  });
}

// POST /api/auth/login
exports.login = async (req, res) => {
  const email = String(req.body.email || req.body.identifier || "").toLowerCase().trim();
  if (!email || !req.body.password) {
    return res.status(400).json({ message: "Email and password are required." });
  }

  try {
    // shortcut: an email registered in both tables signs in as admin; fine for
    // a single boardinghouse, revisit if tenants ever reuse admin emails.
    const isAdmin = await Landlady.exists({ email });
    if (!isAdmin && !(await Tenant.exists({ email }))) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    req.body.email = email;
    req.body.identifier = email;
    const { status, body } = isAdmin
      ? await runHandler(landladyAuthController.login, req)
      : await runHandler(tenantAuthController.login, req);

    // Only reveal the portal on success, so a failed attempt cannot be used to
    // probe which emails are admin accounts.
    if (status !== 200) return res.status(status).json(body);
    return res.status(200).json({ ...body, portal: isAdmin ? "admin" : "tenant" });
  } catch (err) {
    console.error("[UNIFIED LOGIN ERROR]", err);
    return res.status(500).json({ message: "Server error. Please try again later." });
  }
};
