# Muhsin Mannani — Executive Portfolio & Admin CMS

Executive personal portfolio for **Muhsin Mannani** featuring a dynamic applications showcase and a secure Executive Admin Panel supporting both **Supabase (for GitHub Pages / static hosting)** and **local Node.js + SQLite**.

## Features

- **Executive Portfolio UI**: Responsive layout with Hero, Quick Connect, Executive Stats, About, Roles & Leadership, Skills & Expertise, Official YouTube Showcase, Dynamic Applications & Projects (with category filters & details modal), and Direct Contact cards.
- **Dual Persistent Database Support**:
  - **Supabase PostgreSQL** (`supabase/schema.sql`): Works directly from GitHub Pages with Row Level Security (RLS), `pgcrypto` bcrypt password hashing, rate-limited login, and session-verified `SECURITY DEFINER` RPCs.
  - **Local Node.js + SQLite** (`server.js`, `db.js`): Zero-dependency local full-stack server using `node:sqlite`.
- **Secure Admin Panel**:
  - Discreet clickable **Muhsin Mannani** entry at the very bottom of the footer.
  - Full CRUD for all 13 application fields (Name, Heading, Short & Full Description, Logo upload/URL, Cover Image upload/URL, Category, Technologies, Live URL, GitHub URL, Status Published/Draft, Featured Toggle, Display Order + Reorder buttons).
  - Real-time synchronization with the public portfolio.

## Option A: Setup with Supabase (For GitHub Pages)

1. Create a project on [Supabase](https://supabase.com/).
2. Open the **SQL Editor** in Supabase, paste the contents of `supabase/schema.sql`, and run it.
3. In the same SQL Editor, set your initial admin password:
   ```sql
   SELECT public.setup_portfolio_admin('YOUR_INITIAL_PASSWORD');
   ```
4. In `config.js`, paste your **Project URL** (`supabaseUrl`) and **Anon Key** (`supabaseAnonKey`) from **Project Settings → API**.
5. Commit and push to GitHub (`git push origin main`).

## Option B: Run Locally with Node.js + SQLite

Requires **Node.js 22+** (tested on Node 24). Zero external `npm install` dependencies required.

1. Configure your admin password:
   ```bash
   npm run init-admin
   ```
2. Start the server:
   ```bash
   npm start
   ```
3. Open `http://localhost:3000` in your browser.
