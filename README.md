<div align="center">

# ☁️ Off My Chest

### *Flush it out of your head. Let it float across the sky.*

An anonymous, 3D interactive sanctuary where heavy thoughts become glowing clouds drifting over a living Earth—and kind strangers can sit with you in the quiet until *you* choose to connect.

[![Live Sanctuary](https://img.shields.io/badge/Visit_Live-offmychest--safe.vercel.app-F4F1E8?style=for-the-badge&labelColor=141a2c)](https://offmychest-safe.vercel.app)
[![Open Source](https://img.shields.io/badge/Built_With-Care_%26_%240%2Fmo-9ad1c2?style=for-the-badge&labelColor=141a2c)](https://github.com/akshaanxh/off-my-chest)

<br />
<br />

<img src=".github/preview.png" alt="Off My Chest — 3D Earth and Floating Clouds" width="100%" />

</div>

---

## 🌌 Why This Exists

You know that feeling when your head is so loud at 2 AM—replaying every mistake, every conversation, every quiet fear—and you can't tell your friends because you don't want to seem weak, and you can't tell your family because you don't want to worry them?

So you keep it locked inside your own skull until it feels unbearable.

**Off My Chest** was built by a student to feel like **tearing a page out of a diary and releasing it into the sky**:
Write what hurts, watch it turn into a softly glowing cloud drifting over a quiet Earth, and either walk away lighter—or let someone gentle reach out and comfort you without ever knowing your name.

---

## ✨ What's Inside

- **🌍 A Living 3D Earth & Sky**
  - Interactive 3D globe powered by **NASA Blue Marble & VIIRS Black Marble** with a real-time solar terminator (daylight oceans, golden twilight, and glowing night-side city lights).
  - Seamless procedural 3D cloud bands (`Perlin fBM`) that wrap around the sphere, paired with a slowly rotating WebGL starfield and soft synthesized ambient audio (with mute toggle).
- **☁️ 100% Anonymous Clouds**
  - Pick a quiet pen name—no real name, no email, no phone number required.
  - Your identity is never attached to any cloud in the sky (`author_id` is stripped from all feed responses).
  - Toggle **diary-only mode** if you just want to get it out of your head, or leave replies open for comfort.
- **🤍 Consent-Based 1-on-1 Support & "Connect Profile"**
  - Tap any glowing cloud (or hit **random cloud** to fly across the world) to read a stranger's thought, send a **`♥ felt this`** spark, or open a private anonymous chat.
  - Both sides stay completely anonymous (`Listener #1` ↔ `Anonymous Author`) unless the **author** feels safe and initiates **Connect Profile**—and the listener accepts.
  - Includes live message updates, warm emojis & comfort stickers, block/unblock controls, and browser/OS support notifications.
- **🛡️ Two-Strike Compassionate Moderation**
  - Cruelty is intercepted *before* it ever reaches a vulnerable person.
  - **Strike 1:** Sends a warm, empathetic reflection inviting the sender to pause—recognizing that people who lash out are often carrying pain of their own.
  - **Strike 2:** Permanently blocks the hashed IP and bans the account.
- **🕊️ Always-Available Crisis Helplines & Installable PWA**
  - One-click **Need Urgent Help?** modal with free 24/7 global helplines (`988`, `Tele-MANAS 14416`, `Samaritans 116 123`, `findahelpline.com`) plus gentle automatic nudges when self-harm signals appear.
  - Installable as a **Progressive Web App (PWA)** on Android, iOS, Windows, and macOS, with **Moonlight Glass (Dark)** and **Daytime Sky (Light)** modes.

---

## 🛠️ Architecture ($0/Month Forever)

| Layer | Powered By |
| :--- | :--- |
| **3D Globe & Space** | MapLibre GL JS (3D Globe + NASA GIBS), Three.js WebGL Starfield, Custom Procedural 3D Perlin Cloud Layer |
| **Frontend & App** | Next.js (App Router), React, TypeScript, Tailwind CSS, Web Audio API, PWA Service Worker |
| **Database & Storage** | Neon Serverless PostgreSQL & Neon Object Storage (`files-sdk`) |
| **Hosting** | Vercel (Free Hobby Tier) |

---

## 🏷️ Topics & Keywords

`mental-health` · `safe-space` · `anonymous-support` · `venting` · `anxiety-support` · `depression-support` · `emotional-support` · `3d-globe` · `maplibre-gl` · `threejs` · `nextjs` · `typescript` · `neon-postgres` · `tailwindcss` · `pwa`

---

<div align="center">

<sub>If your mind won't slow down tonight, let it float for a little while. 🤍</sub>
<br />
<sub>Built with care by <a href="https://github.com/akshaanxh">@akshaanxh</a></sub>

</div>
