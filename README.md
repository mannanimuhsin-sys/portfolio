# Muhsin Mannani — Executive Portfolio & Admin CMS

Executive personal portfolio for **Muhsin Mannani** featuring a dynamic applications showcase backed by SQLite (`node:sqlite`) and a secure Executive Admin Panel.

## Features

- **Executive Portfolio UI**: Responsive layout with Hero, Quick Connect, Executive Stats, About, Roles & Leadership, Skills & Expertise, Official YouTube Showcase, Dynamic Applications & Projects (with category filters & details modal), and Direct Contact cards.
- **Persistent SQLite Database**: Projects and sessions stored in `data/portfolio.db` using Node.js native `node:sqlite`.
- **Secure Admin Panel**:
  - Discreet clickable `Muhsin Mannani` entry at the very bottom of the footer.
  - Backend password verification (`scrypt` + `crypto.timingSafeEqual`) with `HttpOnly` HMAC-signed session cookies stored in SQLite (`admin_sessions`) and rate-limited login protection.
  - Full CRUD for all 13 application fields (Name, Heading, Short & Full Description, Logo upload/URL, Cover Image upload/URL, Category, Technologies, Live URL, GitHub URL, Status Published/Draft, Featured Toggle, Display Order + Reorder buttons).
  - Real-time synchronization with the public portfolio.

## Local Setup & Running

Requires **Node.js 22+** (tested on Node 24). Zero external `npm install` dependencies required.

1. Configure your admin password (creates `.env` and initializes the hashed credential in SQLite):
   ```bash
   npm run init-admin
   ```
2. Start the server:
   ```bash
   npm start
   ```
3. Open `http://localhost:3000` in your browser.
4. Scroll to the bottom of the footer and click **Muhsin Mannani** to open the Admin Login modal.

## Security Notes

- `.env`, `data/`, and `uploads/` are gitignored and never committed to source control.
- Passwords are never stored or exposed in frontend JavaScript.
- Sensitive backend files (`.env`, `server.js`, `db.js`, `data/`) are blocked from public HTTP static serving.
