# GradePoint — Supabase + Cloudflare Deployment Guide

These starter files are ready for you to transfer GradePoint to **Supabase** (PostgreSQL database + Auth) and **Cloudflare Pages** (global hosting).

> **Ready for Supabase + Cloudflare:** `src/supabase.ts` and `src/context/SchoolContext.tsx` are wired to **Supabase Auth (Google OAuth)** and **`public.school_data_slices`** (with automatic localStorage fallback if env vars are not set yet).

## 1. Export the Code
1. Push this app to your GitHub repository (or download the project zip from AI Studio's export/GitHub menu).
2. Confirm these files are included:
   - `supabase/schema.sql`
   - `public/_redirects`
   - `public/_headers`
   - `wrangler.toml`

## 2. Set Up Supabase (Database + Auth)
1. Go to [supabase.com](https://supabase.com) and create a new free project.
2. Open **SQL Editor → New Query**, paste the full contents of **`supabase/schema.sql`**, and click **Run**.
   - This creates normalized tables for `profiles`, `teachers`, `sections`, `subjects`, `assignments`, `learners`, `assessments`, `scores`, `posted_grades`, `attendance`, `announcements`, `activity_logs`, and `school_data_slices`, with Row Level Security (RLS) enabled.
   - `deesatorrecampo0518@gmail.com` is automatically promoted to `admin` on first verified sign-in.
3. Open **Authentication → Providers**:
   - Enable **Google** (add your Google OAuth Client ID & Secret).
   - Optional: Enable **Email** if you want separate learner/parent device logins.
4. Open **Project Settings → API** and copy:
   - **Project URL** (`VITE_SUPABASE_URL`)
   - **anon / public key** (`VITE_SUPABASE_ANON_KEY`) — never put the `service_role` key in the browser!

## 3. Deploy to Cloudflare Pages
1. Go to [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git**.
2. Select your GradePoint GitHub repo.
3. Use these build settings:
   - **Framework preset:** Vite
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Under **Settings → Environment Variables**, add:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Click **Save and Deploy**.
   - `public/_redirects` ensures refreshing any page routes cleanly back to `index.html`.
   - `public/_headers` adds security headers and long-term asset caching.
6. Copy your new `*.pages.dev` URL and add it under **Supabase → Authentication → URL Configuration → Redirect URLs** (and Site URL).

## 4. Switch the App Code from Firebase to Supabase
Once your Supabase project is created, you can swap the client SDK in your repo from `firebase` to `@supabase/supabase-js` and map `SchoolContext` actions to the normalized tables in `supabase/schema.sql`.
