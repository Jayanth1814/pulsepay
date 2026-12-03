# PulsePay — Full-Stack Digital Wallet & UPI-Style Payment App

PulsePay is a full-stack digital wallet web application built with **Node.js**, **Express**, **Supabase (PostgreSQL)**, and a responsive **HTML/CSS/JavaScript** frontend. It supports user registration and login, automatic PulsePay ID generation (`name@pulsepay`), deposits, credits, peer-to-peer transfers, and verifiable Transaction IDs (`TXN...`) with downloadable/copyable receipts.

## Features

- **Authentication**: Register and sign in using phone, email, or PulsePay ID with `bcryptjs` password hashing and JWT sessions.
- **Wallet Dashboard**: Live balance display with privacy toggle, copyable PulsePay ID, and quick-action tabs.
- **Deposit & Credit**: Add funds or apply credits with selectable payment methods and instant Transaction ID generation.
- **Peer-to-Peer Transfers**: Send money to another user by PulsePay ID or 10-digit mobile number with balance validation.
- **Transaction History & Receipts**: Filter by `ALL`, `DEPOSIT`, `CREDIT`, or `TRANSFER`, search by Transaction ID, and view full receipt modals.
- **Dual Database Mode**: Connects directly to **Supabase PostgreSQL** in production, and includes a built-in **Demo JSON Store** (`DEMO_MODE=true`) so the app runs immediately out of the box.

## Project Structure

```text
pulsepay-digital-wallet/
├── backend/
│   └── src/
│       ├── config/
│       │   └── db.js          # Supabase client + local demo-json fallback
│       ├── middleware/
│       │   └── auth.js        # JWT auth middleware
│       ├── routes/
│       │   ├── auth.js        # /api/auth/register, /login, /me
│       │   └── wallet.js      # /api/wallet/* endpoints
│       └── server.js          # Express server & static frontend hosting
├── frontend/
│   ├── index.html             # Single-page application UI
│   ├── styles.css             # Responsive dark fintech styling
│   └── app.js                 # Frontend state & API integration
├── supabase/
│   └── schema.sql             # PostgreSQL tables, indexes, and RLS setup
├── .env.example               # Environment variable template
├── .gitignore
├── package.json
└── README.md
```

## Quick Start (Local Demo Mode)

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Start the server**:
   ```bash
   npm start
   ```
3. Open **http://localhost:5000** in your browser.
4. Click **"Use Demo Account (aarav@pulsepay)"** and sign in (`Demo@123`). You can test transfers to `priya@pulsepay` (`9123456780`).

## Connecting to Supabase (Production Database)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase dashboard and run the contents of [`supabase/schema.sql`](supabase/schema.sql). This creates:
   - `public.users`
   - `public.wallets`
   - `public.transactions`
3. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
4. Fill in your Supabase credentials in `.env` and set `DEMO_MODE=false`:
   ```env
   PORT=5000
   JWT_SECRET=your_strong_random_secret
   SUPABASE_URL=https://your-project-id.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
   DEMO_MODE=false
   ```
5. Restart the server with `npm start`. The top badge will switch from **Demo Store** to **Supabase Live**.

## API Endpoints

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Service status & active DB mode | No |
| `POST` | `/api/auth/register` | Create user + wallet + PulsePay ID | No |
| `POST` | `/api/auth/login` | Sign in with phone/email/UPI ID | No |
| `GET` | `/api/auth/me` | Get current user & wallet | Bearer JWT |
| `GET` | `/api/wallet` | Get wallet balance | Bearer JWT |
| `POST` | `/api/wallet/deposit` | Deposit funds & create `TXN` ID | Bearer JWT |
| `POST` | `/api/wallet/credit` | Credit wallet & create `TXN` ID | Bearer JWT |
| `POST` | `/api/wallet/transfer` | Transfer to another user | Bearer JWT |
| `GET` | `/api/wallet/transactions` | List/filter/search transactions | Bearer JWT |

## Deploying to GitHub & Hosting Platforms

1. Initialize Git and push to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: PulsePay digital wallet"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
2. Deploy on **Render**, **Railway**, or **Fly.io**:
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Environment Variables**: Add `JWT_SECRET`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `DEMO_MODE=false` in the host dashboard.
