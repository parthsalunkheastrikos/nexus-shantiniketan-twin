# Nexus Mall

<!-- Shared instructions for every coding agent. Keep it under ~150 lines. -->

## What this is

A digital-twin proof of concept of a shopping mall: a 3D building with a command centre for security,
building services, parking, tenants and washrooms. All telemetry, camera detections and staff actions are
simulated. It is a demo, not a production system: one shared login and no real video is analysed.

## Stack and layout

- React 19, TypeScript, Vite, Tailwind 4, Three.js with React Three Fiber, zustand.
- Node, Express 5 and ws for the simulator, REST API and live stream.
- `app/src/` frontend, `app/server/` backend, `data/` mall layout used by both.
- `blender/` builds the 3D models; `tools/` digitises plans and records the demo video.

## Commands

Run these in `app/`.

| Task | Command |
|---|---|
| Install | `npm ci` |
| Dev server | `npm run dev` (port 5180), with `npm run server` (port 4180) |
| Typecheck | `npm run typecheck` |
| Test | `npm test` and `npm run test:server` |
| Local build | `npm run build:local` |
| Deployment build | `npm run build` (see `DEPLOY.md`) |

## Rules

- Read the files you're changing before editing; follow the patterns already there.
- Stay on the task. Report unrelated problems instead of fixing them in the same change.
- No speculative abstractions, settings or "just in case" error handling.
- Comment only a non-obvious *why*. No comments that restate code, no TODOs without an issue.
- Secrets: never commit, print or read `.env*` files. New variables go in `.env.example` with a placeholder.
- Dependencies: ask before adding one. Prefer the platform and what's already installed.
- Code copied from elsewhere names its source and licence in a header comment.

## Verification

"Done" means verified, not "it compiles":
1. Typecheck, lint and tests pass locally.
2. For UI: run the app, look at the changed screen (desktop and mobile width), check the console.
3. Say what you verified and what you could not.

## Git

- Branch per change; `main` stays deployable. Small PRs, squash merge.
- Commit titles: imperative, specific (`Add expiry check to upload parser`).
- CI must be green before merge: CI + Security workflows. Never bypass hooks or checks.

## Gotchas

- `npm run build` points the frontend at the deployed backend. For a local demo use `build:local`.
- The backend accepts changes and websockets only from this machine and from `ALLOWED_ORIGINS`.
- With `AUTH_PASSWORD` set, every `/api` route and `/ws` needs a session (`server/http/auth.mjs`). Without it (local demo) there is no login.
