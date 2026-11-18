# Environment Configuration & Setup Guide (`.env`)

This guide explains how to set up the environment configuration (`.env`) after cloning the repository or running `git pull`.

Because `.env` contains database connections and secret tokens, it is ignored by Git (`server/.gitignore`) and will never be pushed to GitHub. Follow the steps below to configure your local setup.

---

## 🚀 Quick Setup Instructions

### Step 1: Create the `.env` File
In your terminal, navigate into the `server` directory and copy the template:

**Windows PowerShell:**
```powershell
cd server
Copy-Item .env.example .env
```

**Command Prompt (CMD):**
```cmd
cd server
copy .env.example .env
```

**macOS / Linux:**
```bash
cd server
cp .env.example .env
```

---

## 📋 `.env` Configuration Breakdown

### 1. Values Allowed to Share Across Teammates
These keys are shared among developers so everyone works with the same development database and test services:

| Key | Description | Allowed to Share? | Notes |
| :--- | :--- | :---: | :--- |
| `MONGO_URI` | Team MongoDB Atlas connection string | **YES** | Allows all teammates to see the same test boarders, rooms, and payments. |
| `JWT_SECRET` | Token secret for login sessions | **YES** | Any shared string (e.g., `emerita_dev_secret_2026`). |
| `CLOUDINARY_CLOUD_NAME`<br>`CLOUDINARY_API_KEY`<br>`CLOUDINARY_API_SECRET` | Shared team Cloudinary media storage | **YES** | Allows uploaded receipts and QR codes to appear in the shared cloud storage. |
| `STRIPE_SECRET_KEY`<br>`STRIPE_PUBLISHABLE_KEY` | Stripe Payment Gateway **(Test Mode Only)** | **YES** | **Only test keys (`sk_test_...`, `pk_test_...`)**. Never use live keys. |
| `OCR_SPACE_API_KEY` | OCR.space receipt scanner API | **YES** | Free tier allows 500 scans/day. Teammates can share one key or register for free at [ocr.space/ocrapi](https://ocr.space/ocrapi). |
| `LANDLADY_EMAIL`<br>`LANDLADY_PASSWORD` | Default admin seed credentials | **YES** | Credentials used to seed the initial landlady account (`admin@emerita.com` / `admin123`). |
| `ALLOW_DUMMY_SEED` | Allows test data seeding | **YES** | Set to `true` during development. |

---

### 2. Values Safe to Leave Empty (`""`) — System Fallback / Mock Mode
The system is built to run smoothly in offline or simulation mode when third-party services are not configured:

| Key | Recommended Value | What Happens When Left Empty? |
| :--- | :---: | :--- |
| `EMAIL_USER`<br>`EMAIL_PASS` | `""` | **Mock Mode is activated.** Password reset OTPs and notices are printed directly in your server terminal console. **Do not use personal Gmail passwords.** |
| `RECAPTCHA_SECRET` | `""` | Captcha verification is automatically bypassed for local development and testing. |
| `GOOGLE_CLIENT_ID` | `""` | Disables Google 1-tap sign-in; standard email and password authentication will be used. |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL`<br>`GOOGLE_PRIVATE_KEY`<br>`GOOGLE_CALENDAR_ID` | `""` | Google Calendar synchronization is skipped without throwing errors. |
| `OPENSTREETMAP_TILE_URL` | `""` | Uses standard default map rendering. |

---

### 3. Values Unique to You
| Key | Value | Notes |
| :--- | :--- | :--- |
| `DEVELOPER_EMAIL` | `your_email@gmail.com` | Put your own email address so test developer approvals are sent to you. |
| `PUBLIC_BASE_URL` | `""` | Leave blank when running on `localhost:5000`. |

---

## 📄 Ready-to-Use `.env` Template for Teammates

Copy and paste this into `server/.env`, replacing the placeholders with your shared team credentials:

```env
# ============================================================
# Emerita Boardinghouse - Local Development Configuration
# ============================================================

# 1. DATABASE & AUTHENTICATION (Shared with Team)
MONGO_URI=mongodb+srv://<team_username>:<team_password>@cluster.mongodb.net/emerita_db_v1
JWT_SECRET=emerita_jwt_super_secret_dev_2026

# 2. EMAIL NOTIFICATIONS (Leave empty to print OTPs in terminal)
EMAIL_USER=""
EMAIL_PASS=""

# 3. RECAPTCHA (Leave empty to bypass verification in development)
RECAPTCHA_SECRET=""

# 4. GOOGLE SIGN-IN & CALENDAR (Optional - leave empty)
GOOGLE_CLIENT_ID=""
GOOGLE_SERVICE_ACCOUNT_EMAIL=""
GOOGLE_PRIVATE_KEY=""
GOOGLE_CALENDAR_ID=""

# 5. CLOUDINARY RECEIPT STORAGE (Shared Team Dev Account)
# If left empty (""), uploaded receipts are stored locally in server/uploads/receipts
CLOUDINARY_CLOUD_NAME=your_team_cloud_name
CLOUDINARY_API_KEY=your_team_api_key
CLOUDINARY_API_SECRET=your_team_api_secret

# 6. OCR RECEIPT SCANNER (Free 500 scans/day key)
OCR_SPACE_API_KEY=K8131111862500088957

# 7. STRIPE CARD PAYMENTS (Test Mode Keys Only - Safe to Share)
STRIPE_SECRET_KEY=sk_test_...
STRIPE_PUBLISHABLE_KEY=pk_test_...

# 8. MAPS (Optional)
OPENSTREETMAP_TILE_URL=""

# 9. ADMIN SEEDING & DEVELOPER CONTACT
LANDLADY_EMAIL=admin@emerita.com
LANDLADY_PASSWORD=admin123
ALLOW_DUMMY_SEED=true


DEVELOPER_EMAIL=your_email@gmail.com
PUBLIC_BASE_URL=""
```

---

## 🔒 Security Best Practices

1. **Never commit `.env` to Git**: Double check with `git status` that `.env` is never listed under untracked or staged files.
2. **Never share personal email passwords**: Use empty quotes `""` for email in development. OTPs will print in the console:
   ```text
   [MOCK EMAIL] To: tenant@example.com | OTP Code: 492810
   ```
3. **Only share Stripe Test Keys**: Never use `sk_live_...` or real credit card credentials in development.
4. **Distribute credentials securely**: Send the shared `.env` keys via private team chat (Discord DM, Slack, or 1Password), never in public repos or public chat channels.

---

## ✅ Verifying Your Setup

After saving `server/.env`, verify that the system runs:

```bash
# 1. Start the server
cd server
node index.js
```

You should see:
```text
Server running on http://localhost:5000
MongoDB Connected
```
