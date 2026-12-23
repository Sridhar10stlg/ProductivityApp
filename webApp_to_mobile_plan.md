# Using ProductivityApp on your phone

Written 2026-12-23. Goal: use the app on a phone, for free, with the data in the same OneDrive `dev.db`.

## The short answer

You do not need to convert the web app into a native app first. The app is already a responsive web page.
The cheapest and safest route is:

1. Keep the app and the database running on your PC (`npm start`, see `CLAUDE.md`).
2. Reach it from the phone through a free private network (Tailscale).
3. Install it on the home screen as a PWA (a web page that behaves like an app).

Cost: 0. Effort: about half a day. No rewrite.

## Why the "phone has the same OneDrive" idea does not work as hoped

OneDrive syncing `dev.db` to the phone gives the phone a **file**, not an app that can use it. Two problems:

- **Nothing on the phone can run the backend.** The server is Express + Prisma (Node.js). iOS and Android cannot run it as a normal app. A phone app would need its own copy of all the logic (scoring, recurrence, import/export, search) rewritten to talk to SQLite directly. That is a rewrite of the whole backend, not a conversion.
- **Two devices writing the same SQLite file through OneDrive corrupts or forks data.** SQLite is a single file with a write-ahead journal. OneDrive syncs whole files at its own pace. If the PC and the phone both change it, OneDrive makes a "conflict copy" and one set of changes is lost, or the file is damaged. This is exactly why `CLAUDE.md` says OneDrive is only for moving data between machines, one machine at a time. The backups folder (14 dated copies) is the safety net, not a fix.

So the database must have **one writer**: the PC. The phone should talk to the PC's server, not to its own copy of the file.

## Option A (recommended): PC is the server, phone is a window onto it

How it works: the phone opens `http://<pc-name>:4000` over Tailscale. All data stays in the OneDrive `dev.db` on the PC. OneDrive keeps syncing that file to your other computers as it does today.

Limits to accept: the PC must be on, awake and connected, and the phone must have Tailscale running. If the PC is off, the app does not open.

### Steps

1. **Tailscale (free for personal use).** Install it on the PC and on the phone, sign in with the same account. Each device gets a private address and a name such as `my-pc`. Only your own devices can reach it. Nothing is opened to the internet.
2. **Run the app in production mode on the PC.** In the repo root: `npm run build`, then `npm start`. This serves the website and the API together on port 4000 (done 2026-12-22).
3. **Let it listen on the Tailscale network.** The server listens on `127.0.0.1` only, on purpose (there is no login). Start it with `HOST=0.0.0.0` (PowerShell: `$env:HOST="0.0.0.0"; npm start`) so the phone can reach it. Because there is no login, keep the Windows firewall rule for port 4000 limited to the Tailscale network, and never forward port 4000 on your router. (A small change worth making: allow `HOST` to be the Tailscale address only, so the PC's normal Wi-Fi is never exposed. See "Work to do in the app".)
4. **Allow the phone's origin.** Same-origin requests need no CORS setting because the site and the API come from the same server. Nothing to do.
5. **Open it on the phone.** In the phone browser go to `http://my-pc:4000` (use the name Tailscale shows; with MagicDNS on).
6. **Install it to the home screen.**
   - Android (Chrome): menu, "Add to Home screen" / "Install app".
   - iPhone (Safari): Share, "Add to Home Screen".
   It then opens full screen with its own icon.
7. **Make it start by itself.** Optional: a Windows scheduled task that runs `npm start` at login so the server is always up.

### Work to do in the app (small, I can do it)

- Add a web app manifest, icons and `<meta name="theme-color">` so "Install app" appears and the icon looks right.
- A minimal service worker so the app shell loads instantly and shows a clear "PC not reachable" page instead of a browser error. Data is **not** cached offline (that would reintroduce the two-writers problem).
- `HOST` that accepts the Tailscale address, plus a README note about the firewall.
- A mobile pass: To-Do, Worklog and the Streaks grid were checked at 390px for To-Do only; Worklog grid, Streaks Tracker and IBS Today need a check on a real phone.

Rough size: 1 day including testing.

## Option B: always available, no PC needed (costs money or effort)

Run the server on a small always-on host and put the database there. The data then lives in one place that both devices use, and OneDrive is no longer involved for the live file (it can keep a nightly backup copy).

- Free tiers exist (Oracle Cloud "always free" VM, Fly.io small plan, a Raspberry Pi at home) but need setup, updates, and **a login**, because the app would be on the internet. The app has no authentication today; that must be built first.
- SQLite works fine on a single host. Backups: the existing `VACUUM INTO` backup job, copied to OneDrive.

Choose this only if the PC being off is a real problem. Effort: 2 to 4 days (login, deploy, backups).

## Option C: a real native app (not recommended)

- **Capacitor** wraps the web UI as an installable Android/iOS app (free tools; Google Play costs a one-time 25 USD, Apple 99 USD a year, or sideload for free on Android).
- But the wrapped app still needs a backend. Either it calls your server (then Option A or B is needed anyway and the wrapper adds nothing), or the backend logic is rewritten to run on the phone with `capacitor-sqlite`. That means porting every service (To-Do recurrence, Streaks and IBS engines, Worklog automation, import/export) and then solving sync between phone and PC. That is weeks of work and the hardest part, sync, is the same two-writers problem.

## Recommendation

Do **Option A** now. It costs nothing, reuses everything, and keeps one safe database. Revisit Option B only if you find yourself needing the app while the PC is off.

## Decisions for you

1. Is it acceptable that the app only works while the PC is on?
2. Which phone: Android or iPhone? (Install steps differ a little; iPhone PWAs have stricter background limits.)
3. Should I do the "Work to do in the app" list above now?

## What would make this unsafe (so we avoid it)

- Opening port 4000 to the internet or Wi-Fi guests: there is no login, so anyone could read and change everything.
- Copying `dev.db` to the phone and editing it there: the next OneDrive sync would overwrite or fork one side.
- Running two copies of the server on two PCs against the same OneDrive file at the same time.
