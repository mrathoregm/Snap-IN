# Snap-IN — Project State & Handoff

_Last repository inspection: 2026-12-31 (Asia/Kolkata)_  
_This file is the quick-start source of truth for future ChatGPT sessions. Read it before changing Snap-IN. Re-check the live repository and Supabase before relying on any status below._

## 1. Project identity

- App: **Snap-IN** (private messaging app; not a public social network).
- Repository: https://github.com/mrathoregm/Snap-IN
- Default branch: `main`.
- Live app/custom domain: https://snapin.nastu.net
- Hosting: GitHub Pages.
- Frontend: HTML, CSS and JavaScript PWA (`index.html`, `style.css`, `app.js`, `manifest.json`, `sw.js`).
- Backend/auth/realtime/storage: Supabase.
- Do not deploy to Vercel or change deployment strategy unless the owner explicitly asks. Continue GitHub Pages + Supabase.
- Owner's test devices: Chromebook (8 GB RAM; Linux terminal removed) and Samsung Galaxy S23 Plus. Do not assume Chromebook Linux/GPU availability.

## 2. Non-negotiable working rules

- Keep the solution ₹0/free-tier first. No paid API, subscription, overage, or billing without explicit approval.
- Keep Snap-IN separate from Content Manager. Never edit the other repository while working here.
- Preserve the private-circle messaging identity. Do not turn the app into Instagram/Snapchat or add public follower/reels/social-feed features.
- Keep the UI premium, polished, dark and mobile-first. Test spacing and layout at phone widths, not only desktop.
- Make one focused change at a time and provide a test checkpoint before unrelated changes.
- Inspect the current code before editing; avoid replacing large sections blindly.
- Do not claim a feature works end-to-end because its UI or JavaScript exists. Verify backend policies, live behavior and device behavior separately.
- Do not add a standalone photo/video camera-capture interface unless explicitly requested. Do not remove existing call/media functionality without checking first.
- Never expose Supabase service-role keys or other secrets in frontend code, GitHub files, logs or this document.

## 3. Product requirements and decisions

### Account and identity
- Email/password authentication with email verification; phone authentication was avoided because of cost.
- Login accepts username or email.
- Password recovery/reset flow.
- Unique usernames; provide sensible username suggestions and require confirmation before applying a suggested username.
- QR-based username search and a personal QR code.
- Profile fields should default to private; user controls visibility per field.
- Profile photo/avatar editing belongs inside account/profile settings; avoid duplicate account panels.

### Friends and messaging
- Friend requests need accept, decline, cancel, retry and remove-friend actions; allow viewing the sender's profile from a request.
- Show friend requests clearly near the top of the relevant list.
- Live online/last-seen and typing indicators.
- One-to-one private chats. Messages and chat data belong on the server, not device RAM or local-only storage.
- User's intended retention behavior: default auto-delete after 30 days; per-chat options 10/30/90 days/6 months or keep indefinitely; user can delete a chat manually.
- Hidden/locked chats must be enforced server-side, not merely hidden by CSS.
- Chat options include lock, mute, pin, archive, mark unread, clear/delete, block/report and message retention.
- Chat lock/reset flow should remain private and secure.

### Stories, calls and notifications
- Stories/status are for friends only, expire after 24 hours, and are not reels or a public engagement feed.
- Realtime messaging, typing and presence are desired.
- Audio/video calling and voice notes are part of the private communication experience.
- Push notifications are desired for messages, friend requests, reactions and app updates. Custom notification sound can be a later enhancement.
- Do not claim push delivery is operational until the Supabase function, provider credentials, browser permission and real-device delivery are tested.

### Visual and interaction preferences
- Premium dark AMOLED appearance and polished animations.
- Keep the existing logo identity; do not make unnecessary changes to its distinctive animation.
- New Year chat effect requested: visible falling snow made from particles, with no added emoji snowfall.
- Existing Christmas/New Year chat atmosphere should be preserved unless the owner requests a change.
- Avoid adding unnecessary controls or broad social features.

## 4. Current code evidence reviewed on 2026-12-31

These items were found in the current source. This is code-presence evidence, not a live end-to-end test.

- Supabase client is initialized in `app.js`; the frontend uses a public publishable key.
- `app.js` contains handlers/references for friend requests, username/profile privacy, realtime messages, typing, presence heartbeat, stories, voice recording, call signaling/WebRTC, chat lock/reset requests and chat retention.
- The UI in `index.html` contains chat-retention choices: keep indefinitely, 10/30/90 days, 6 months and default 30 days.
- Push events are invoked through the Supabase Edge Function named `snapin-push`.
- The New Year effect now uses emoji-free falling snow particles (`snapin-real-snowfall`); the previous New Year emoji layer was removed from that effect.
- PWA update/cache version is currently `2026.12.31.60`.

### Latest inspected file checkpoints

| File | Current inspected blob SHA |
|---|---|
| `index.html` | `78850ec0b92936cf736d3d2ec502d119b21dd150` |
| `app.js` | `16a407b4917ea8c6d8bf0619551495bc8858a5da` |
| `style.css` | `26be05eb3d668510297c1ebc60505e2edd02e972` |
| `sw.js` | `f26cecd1d25b7228f30f9e116d08bae8f6c96e52` |
| `manifest.json` | `3c344596ca78268470ffa9b128cf612089cffc99` |

New Year snowfall feature commit:  
https://github.com/mrathoregm/Snap-IN/commit/2d683ddaba30869cf07e38dd62346ff20964d764

## 5. Not yet verified / must not be represented as complete

The source inspection above did not include a live Supabase schema/RLS audit, a real account test, or a live phone/Chromebook test. Before claiming completion, verify:

1. Database tables, constraints, RLS policies and storage policies for profiles, friend relationships, messages, stories, retention settings, hidden/locked chats, calls and notifications.
2. Server-side enforcement of the 30-day default and each per-chat retention choice, including actual scheduled deletion.
3. Server-side enforcement of hidden chats and chat lock; do not rely only on frontend filtering.
4. Username uniqueness under concurrent signups and the suggestion-confirmation flow.
5. QR search and personal QR behavior.
6. Friend request state transitions and profile visibility.
7. Realtime message delivery, typing and online/last-seen on two real accounts.
8. Story visibility and 24-hour expiry.
9. Voice-note upload/playback and audio/video call reliability.
10. Push provider configuration and real notification delivery on Android/Chrome.
11. New Year snowfall visual behavior on the live installed PWA. Repository source was updated, but the live visual result was not confirmed in the 2026-12-31 inspection.

## 6. Next work order

Work through one checkpoint at a time; do not silently implement everything in one pass.

1. Test the current app update and snowfall on the live PWA (close/reopen, then use Settings → Check App Update).
2. Audit Supabase schema, RLS, storage and Edge Functions against the messaging/retention requirements.
3. Fix any server-side message-retention or hidden-chat gaps before adding more UI.
4. Test friend requests, username suggestions, QR search, realtime and stories using two accounts.
5. Verify push delivery on the Galaxy S23 Plus.
6. Address remaining mobile UI issues after functional tests.

## 7. Handoff protocol

At the start of every Snap-IN session:
1. Read this `PROJECT_STATE.md`.
2. Inspect the current `main` branch and recent commits; this document may be behind the live code.
3. Inspect Supabase directly before database/backend work.
4. State what is confirmed, what is only present in source, and what remains untested.
5. Make only the requested next change and give a clear test checkpoint.
6. After each meaningful change, update this file with date, exact files, commit SHA, deployment status and actual test results.

Do not delete old ChatGPT chats until the owner has decided they are no longer needed. This repository document is the project handoff, not a complete transcript of every discussion.
