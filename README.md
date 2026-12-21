# AU Grounds Organic Expo — 200-Stall Team Scout

A mobile-first and laptop-friendly web app for your team to track stalls **1 to 200** at the organic farmers event without duplicate visits.

## Features
- **Stalls #1 to #200** with persistent checkboxes (**once checked, locked** to prevent accidental unchecking).
- Beside each checkbox: **Shop Name**, **Seller Name**, **Mobile Number**, **Email (optional)**, and **Notes**.
- Under each stall's details: **Web Application**, **Marketing**, **Both** (plus **No Requirement** if visited and not interested).
- **Duplicate protection**: Uses atomic database locking + Supabase Realtime so two teammates cannot double-check the same stall.
- **Quick navigation**: Jump straight to any stall (`1–200`), filter by `Unvisited / Checked / Web App / Marketing / Both`, search by shop/seller/phone, and **Export CSV**.

---

## Option 1: Host on Supabase + Vercel (Recommended — Free & Realtime)

### Step 1: Set up Supabase
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the entire contents of `supabase-schema.sql`, and click **Run**.
   - This creates the `stalls` table (`1`–`200`), enables **Realtime**, and adds an atomic `upsert_stall` function to block duplicate visits.
3. Go to **Project Settings → API** and copy:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public key** (`eyJ...`)

### Step 2: Deploy to Vercel
1. Push this folder to a GitHub repo (or deploy directly with Vercel CLI: `npx vercel`).
2. In your Vercel project dashboard, go to **Settings → Environment Variables** and add:
   - `SUPABASE_URL` = your Supabase Project URL
   - `SUPABASE_ANON_KEY` = your Supabase anon public key
3. Deploy (or **Redeploy** if you added env vars after the first deploy).
4. Share the Vercel URL (`https://your-project.vercel.app`) with your teammates. Every phone connects to **Supabase Live** automatically!

---

## Option 2: Run Locally / Same-Hotspot Server
```bash
python3 server.py 8000
```
Open `http://localhost:8000` on your laptop or `http://<your-ip>:8000` on teammates' phones on the same network. Data saves to `stalls-data.json`.

---

## Option 3: Google Sheets + Static Hosting (or Zero-Code Google Sheet)
- See `google-apps-script.js` if you prefer using a Google Sheet as the backend, or share a Google Sheet directly with 200 checkbox rows (`1`–`200`) to avoid hosting altogether.
