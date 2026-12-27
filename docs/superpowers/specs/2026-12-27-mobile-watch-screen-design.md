# Mobile watch screen

Status: approved 2026-12-27.

## Intent

Watching a stream on a phone should work like the Twitch app, in portrait and
landscape. Today the phone shows the desktop player restacked: a search bar, a
title line, the video, a row of desktop buttons and a chat header all compete
for a small screen.

## Design

- **Portrait:** 16:9 video, edge to edge, directly under the status bar. Chat
  owns the rest. No search bar, title line, button row or chat header.
- **Landscape:** video at full height; chat takes the width a 16:9 picture
  leaves over, with a readable minimum. A button hides and shows chat.
- **Controls:** a tap on the picture shows them over it, a second tap hides
  them, and they fade after 3 seconds. An open menu or a drag keeps them up.
  - Top: `v` (shrink to the pop-up player), gear (quality and chat options).
  - Centre: back 10s, play/pause, forward 10s.
  - Bottom: live time and viewers, sound, chat toggle (landscape), rotate.
  - The seek bar runs along the bottom edge, for live rewind and for VODs.
- **Info panel:** picture, name, title, game and the favourite heart, shown and
  hidden with the controls. Portrait: directly under the video, over the top of
  chat. Landscape: over the bottom of the video. The picture never resizes.
- In landscape, `v` turns the screen back to portrait. In portrait, `v` shrinks the stream to a floating window over the home screen (changed
  2026-12-28). Tap it to return, drag it to any corner, X to stop, with no
  confirmation.
- Loading, offline and error screens keep a visible `v`.

## Constraints

- Desktop looks and behaves exactly as before.
- Same player, chat and favourites code; no second engine.
- Rotating must not remount the video or the chat log.
- Respect the camera cutout and system bars. Touch targets at least 44px.

## Non-goals

Subscribe, gifts, Clip, cast, and sending messages. Android has no sign-in, so
no message box or sign-in button is shown; sign-in is a separate project.

## Approaches

1. **A separate mobile player layout on the shared engine (picked).** Clean
   phone markup, desktop untouched; costs a few new components.
2. Restyle with CSS only. Smaller, but keeps the desktop buttons and the mess.
3. A native Android player. Best integration, but rewrites working playback.

## Left to the builder

Exact sizes, icons, animation, and how the shared code is split.
