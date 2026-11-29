<div align="center">

# 🤍 Off My Chest

### *Leave the heavy things here.*

A quiet, anonymous sanctuary built for people going through depression, anxiety, insecurity, or loneliness—where you can speak freely without anyone knowing your name, and receive genuine human warmth until *you* choose to connect.

**[Visit Off My Chest →](https://off-my-chest-nine.vercel.app)**

</div>

---

## Why This Exists

There are nights when you can't tell your friends, and you can't tell your family. You don't want advice, clout, or followers—you just need one safe room where you can drop the mask and say what actually hurts.

**Off My Chest** was built by a student with one goal: **zero judgment, zero vanity metrics, and $0/month cost** so it can stay free and accessible for anyone who needs it.

---

## Core Features

- **100% Anonymous by Default**
  - Sign up with just a chosen pen name and password—no real name, email, or phone number required.
  - Your pen name is **never** shown on your posts (`author_id` is stripped from all public feed responses).
- **Two-Stage Consent-Based Connection**
  - Kind listeners can reach out privately (`Listener #1` ↔ `Anonymous Author`).
  - Both sides stay completely anonymous unless the **post author** clicks **Connect Profile** and the listener accepts.
- **Two-Strike Compassionate Anti-Hate System**
  - Hurtful or abusive messages are intercepted *before* they ever reach a vulnerable person.
  - **Strike 1:** Sends a gentle, empathetic reflection message reminding the sender that kindness matters and offering them a space to share their own pain instead.
  - **Strike 2:** Permanently blocks the hashed IP and bans the account.
- **Always-Available Crisis Support**
  - One-click **Need Urgent Help?** modal with free 24/7 helplines (`988`, `Tele-MANAS 14416`, `Samaritans 116 123`, `findahelpline.com`), plus gentle automatic nudges if self-harm signals are detected.
- **Warm & Real-Time Experience**
  - Live background updates, floating heart empathy reactions, warm comfort stickers in chat, block/unblock controls, and browser/OS notifications.
  - Installable as a **Progressive Web App (PWA)** on Android, iOS, Windows, and macOS.

---

## Tech Stack ($0/Month Architecture)

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js (App Router), React, TypeScript, Tailwind CSS |
| **Database** | Neon Serverless PostgreSQL (with automatic local SQLite fallback) |
| **Object Storage** | Neon Object Storage (`files-sdk`) |
| **Hosting** | Vercel (Free Hobby Tier) |

---

## Running Locally

```bash
git clone https://github.com/akshaanxh/off-my-chest.git
cd off-my-chest
npm install
npm run dev
```

Open `http://localhost:3000`. Without `DATABASE_URL` set, it runs locally using Node's built-in SQLite (`data/off-my-chest.db`). To connect Neon Postgres, copy `.env.example` to `.env.local` and add your `DATABASE_URL`.

---

<div align="center">
<sub>Built with care by <a href="https://github.com/akshaanxh">@akshaanxh</a>. If you're going through a dark night, you are not alone.</sub>
</div>
