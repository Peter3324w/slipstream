# Mobile Watch Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Give the phone its own watch screen, in portrait and landscape.

**Architecture:** `App` keeps owning the player, chat and favourites. On the
phone it draws no title bar, rail or desktop controls; it calls an `overlay`
render prop with a `PlayerView` (state and actions), and `src/mobile` draws the
controls, info panel and options from that. Layout is CSS on `data-orientation`.

**Tech Stack:** React 19, hls.js, Capacitor 7, node:test.

**Spec:** docs/superpowers/specs/2026-12-27-mobile-watch-screen-design.md

## Global Constraints

- Desktop looks and behaves as before.
- Rotating never remounts the video or the chat log.
- Touch targets at least 44px. Controls fade after 3 seconds.
- No sign-in button or message box on the phone.

## Review Focus

- Pausing: the controls stay up, so a paused picture never looks frozen.
- Offline or failed stream: `v` stays visible and the message gets the screen.
- Chat hidden in landscape, then rotated to portrait: chat is there.
- Leaving while the stream is still loading: nothing starts afterwards.
- Leaving in landscape: system bars and free rotation come back.

### Task 1: Auto-hide and formatting

Files: `src/mobile/autoHide.ts`, `src/mobile/format.ts`, `tests/mobile-player.test.mjs`

- [x] Failing tests for `createAutoHide({ hideAfterMs, onChange })` returning
  `{ show, toggle, hold, release, dispose }`: hides after 3000 ms; `show`
  restarts the clock; `toggle` hides and shows; `hold` stops the clock and
  `release` restarts it; holds count; nothing fires after `dispose`.
- [x] Failing test for `compactCount(n: number): string`: 950 is `950`, 6512 is
  `6.5K`, 1200000 is `1.2M`.
- [x] Implement, run `node --test tests/mobile-player.test.mjs`, commit.

### Task 2: The overlay seam in App

Files: create `src/renderer/src/player/playerView.ts`; modify `App.tsx`,
`Titlebar.tsx`, `StreamInfo.tsx` (export `useSummary`, `Uptime`, `recorded`),
`useVolume.ts` (a phone plays at full level; its own keys set the volume),
`FullscreenButton.tsx`, `useFullscreenControls.ts`, `display.ts` (drop the
Android branches); delete `NowPlaying.tsx` and its CSS.

- [x] `App` takes `overlay?: (view: PlayerView) => ReactNode`, drawn in the stage.
- [x] Desktop and mobile typecheck, lint and tests pass.

### Task 3: The phone player

Files: create `src/mobile/player/MobilePlayer.tsx`, `PlayerOptions.tsx`,
`icons.tsx`, `src/mobile/player.css`; modify `MobileApp.tsx`, `mobile.css`.

- [x] Controls, info panel, options sheet, both layouts, immersive landscape.
- [x] Typecheck, lint, tests and both builds pass. Commit and push to `dev`.
- [ ] Build the APK when asked (skipped 2026-12-27 at the user's request).
