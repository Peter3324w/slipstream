/* The More apps page: Peter's other apps, as listed on Peter's Cave.

   The list comes from the Cave's /api/apps (built from the site's own app
   list), so a new app shows up here without an update. The main process
   fetches it, turns each logo into a data: URL (the page may only show
   images from itself) and keeps the last good copy on disk. Offline, or
   when the Cave can't be reached, the page shows that copy, and on a first
   run with no copy at all, BUILTIN below.

   This file is the same in every app (Kinora, Swift Downloader, Slipstream,
   Screen Color, PlayTime). Change it in one, copy it to the rest. */

export const CAVE_URL = 'https://peters-cave.vercel.app'

/** A fresh copy is used as is; an older one is shown while a new one loads. */
export const FRESH_MS = 6 * 60 * 60 * 1000
const FETCH_TIMEOUT_MS = 8000
const LOGO_MAX_BYTES = 256 * 1024
const ICON_MAX_CHARS = 8 * 1024
/* Bumped when the cached shape changes, so an older copy is fetched again. */
export const CACHE_VERSION = 2
const STAGES = ['out', 'beta', 'soon']

export const STAGE_LABELS = { out: 'Out now', beta: 'In beta', soon: 'Coming soon' }

/* The logos for BUILTIN, so the page looks right even on a first run with
   no internet. Copied from the Cave's public/<slug>/logo.*; Slipstream's is
   scaled to 96px. */
const BUILTIN_LOGOS = {
  'playtime': 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjU2IiB3aWR0aD0iMjU2IiBoZWlnaHQ9IjI1NiI+DQogIDwhLS0NCiAgICBQbGF5VGltZSdzIG1hcmsuIFRoZSBnZW9tZXRyeSBpcyBjb21wb25lbnRzL0xvZ28uanN4J3MsIHJlY3QgZm9yIHJlY3QsDQogICAgd2hpY2ggaXMgaW4gdHVybiBQbGF5TWFyaydzIGZyb20gdGhlIGFwcCdzIHJlbmRlcmVyIOKAlCBzbyB0aGUgdGFiIGljb24sDQogICAgdGhlIG5hdiwgdGhlIGZvb3RlciBhbmQgdGhlIC5leGUgYXJlIGFsbCBkcmF3aW5nIHRoZSBzYW1lIGFydHdvcmsuDQoNCiAgICBLZXB0IGFzIGEgZmlsZSByYXRoZXIgdGhhbiBnZW5lcmF0ZWQgYnkgYXBwL2ljb24uanN4OiB0aGlzIG5ldmVyIG5lZWRzDQogICAgcHJvcHMsIGFuZCBhIHN0YXRpYyBmaWxlIGlzIG9uZSBmZXRjaCBpbnN0ZWFkIG9mIGEgcmVuZGVyLg0KDQogICAgVGhlIG9ubHkgY2hhbmdlIGZyb20gdGhlIGNvbXBvbmVudCBpcyB0aGUgZ3JhZGllbnQgaWQuIExvZ28uanN4IHVzZXMNCiAgICB1c2VJZCgpIGJlY2F1c2UgaXQgcmVuZGVycyBzZXZlcmFsIHRpbWVzIHBlciBwYWdlIGFuZCB0aGUgaWRzIG11c3Qgbm90DQogICAgY29sbGlkZTsgaGVyZSB0aGVyZSBpcyBleGFjdGx5IG9uZSwgc28gaXQgaXMgbmFtZWQuDQogIC0tPg0KICA8ZGVmcz4NCiAgICA8bGluZWFyR3JhZGllbnQgaWQ9InB0LXRpbGUiIHgxPSIwIiB5MT0iMCIgeDI9IjAiIHkyPSIxIj4NCiAgICAgIDxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iIzFmMWYxZiIvPg0KICAgICAgPHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjMDYwNjA2Ii8+DQogICAgPC9saW5lYXJHcmFkaWVudD4NCiAgPC9kZWZzPg0KDQogIDxyZWN0IHdpZHRoPSIyNTYiIGhlaWdodD0iMjU2IiByeD0iNTYiIGZpbGw9InVybCgjcHQtdGlsZSkiLz4NCiAgPCEtLSB0aGUgY2FwIOKAlCBhIGxpZ2h0ZXIgZG9tZSBvdmVyIHRoZSB0b3AgaGFsZiwgcm91bmRlZCB0byB0aGUgdGlsZSAtLT4NCiAgPHJlY3QgeD0iNiIgeT0iNiIgd2lkdGg9IjI0NCIgaGVpZ2h0PSIxMTgiIHJ4PSI1MCIgZmlsbD0icmdiYSgyNTUsMjU1LDI1NSwuMDQpIi8+DQogIDxyZWN0IHg9IjEuNSIgeT0iMS41IiB3aWR0aD0iMjUzIiBoZWlnaHQ9IjI1MyIgcng9IjU0LjUiIGZpbGw9Im5vbmUiDQogICAgICAgIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwuMTIpIiBzdHJva2Utd2lkdGg9IjEuNSIvPg0KDQogIDxnIHRyYW5zZm9ybT0idHJhbnNsYXRlKC0yNyAtNDcpIHNjYWxlKDIuNSkiIHNoYXBlLXJlbmRlcmluZz0iY3Jpc3BFZGdlcyI+DQogICAgPCEtLSB0aGUgc2hhZG93OiB0aGUgc2FtZSBuaW5lIHNxdWFyZXMsIGZvdXIgdW5pdHMgZG93biBhbmQgcmlnaHQgLS0+DQogICAgPGcgZmlsbD0iIzVjNWM1YyI+DQogICAgICA8cmVjdCB4PSI0NiIgeT0iNDIiIHdpZHRoPSIxMiIgaGVpZ2h0PSIxMiIvPg0KICAgICAgPHJlY3QgeD0iNDYiIHk9IjU0IiB3aWR0aD0iMTIiIGhlaWdodD0iMTIiLz4NCiAgICAgIDxyZWN0IHg9IjU4IiB5PSI1NCIgd2lkdGg9IjEyIiBoZWlnaHQ9IjEyIi8+DQogICAgICA8cmVjdCB4PSI0NiIgeT0iNjYiIHdpZHRoPSIxMiIgaGVpZ2h0PSIxMiIvPg0KICAgICAgPHJlY3QgeD0iNTgiIHk9IjY2IiB3aWR0aD0iMTIiIGhlaWdodD0iMTIiLz4NCiAgICAgIDxyZWN0IHg9IjcwIiB5PSI2NiIgd2lkdGg9IjEyIiBoZWlnaHQ9IjEyIi8+DQogICAgICA8cmVjdCB4PSI0NiIgeT0iNzgiIHdpZHRoPSIxMiIgaGVpZ2h0PSIxMiIvPg0KICAgICAgPHJlY3QgeD0iNTgiIHk9Ijc4IiB3aWR0aD0iMTIiIGhlaWdodD0iMTIiLz4NCiAgICAgIDxyZWN0IHg9IjQ2IiB5PSI5MCIgd2lkdGg9IjEyIiBoZWlnaHQ9IjEyIi8+DQogICAgPC9nPg0KICAgIDwhLS0gdGhlIG1hcmsgaXRzZWxmLiBUaGUgdGlwIGlzICNkNmQ2ZDYsIG5vdCB3aGl0ZSDigJQgaXQgaXMgdGhlIG9uZSBzcXVhcmUNCiAgICAgICAgIHdpdGggbm90aGluZyBhYm92ZSBvciBiZWxvdyBpdCBhbmQgd291bGQgb3RoZXJ3aXNlIHJlYWQgYnJpZ2h0ZXIuIC0tPg0KICAgIDxnIGZpbGw9IiNmZmZmZmYiPg0KICAgICAgPHJlY3QgeD0iNDIiIHk9IjM4IiB3aWR0aD0iMTIiIGhlaWdodD0iMTIiLz4NCiAgICAgIDxyZWN0IHg9IjQyIiB5PSI1MCIgd2lkdGg9IjEyIiBoZWlnaHQ9IjEyIi8+DQogICAgICA8cmVjdCB4PSI1NCIgeT0iNTAiIHdpZHRoPSIxMiIgaGVpZ2h0PSIxMiIvPg0KICAgICAgPHJlY3QgeD0iNDIiIHk9IjYyIiB3aWR0aD0iMTIiIGhlaWdodD0iMTIiLz4NCiAgICAgIDxyZWN0IHg9IjU0IiB5PSI2MiIgd2lkdGg9IjEyIiBoZWlnaHQ9IjEyIi8+DQogICAgICA8cmVjdCB4PSI2NiIgeT0iNjIiIHdpZHRoPSIxMiIgaGVpZ2h0PSIxMiIgZmlsbD0iI2Q2ZDZkNiIvPg0KICAgICAgPHJlY3QgeD0iNDIiIHk9Ijc0IiB3aWR0aD0iMTIiIGhlaWdodD0iMTIiLz4NCiAgICAgIDxyZWN0IHg9IjU0IiB5PSI3NCIgd2lkdGg9IjEyIiBoZWlnaHQ9IjEyIi8+DQogICAgICA8cmVjdCB4PSI0MiIgeT0iODYiIHdpZHRoPSIxMiIgaGVpZ2h0PSIxMiIvPg0KICAgIDwvZz4NCiAgPC9nPg0KPC9zdmc+DQo=',
  'video-library': 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjU2Ij4NCiAgPCEtLSBLaW5vcmE6IGEgZ2VvbWV0cmljIGxvd2VyY2FzZSBrOyB0aGUgZG90IGlzIHRoZSBzcG90IHlvdSBzdG9wcGVkIGF0LiAtLT4NCiAgPGRlZnM+DQogICAgPGxpbmVhckdyYWRpZW50IGlkPSJ0IiB4MT0iMCIgeTE9IjAiIHgyPSIwLjM1IiB5Mj0iMSI+DQogICAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiMyMzIzMjMiLz48c3RvcCBvZmZzZXQ9IjEiIHN0b3AtY29sb3I9IiMwNjA2MDYiLz4NCiAgICA8L2xpbmVhckdyYWRpZW50Pg0KICA8L2RlZnM+DQogIDxyZWN0IHdpZHRoPSIyNTYiIGhlaWdodD0iMjU2IiByeD0iNTYiIGZpbGw9InVybCgjdCkiLz4NCiAgPHJlY3QgeD0iNiIgeT0iNiIgd2lkdGg9IjI0NCIgaGVpZ2h0PSIxMTgiIHJ4PSI1MCIgZmlsbD0icmdiYSgyNTUsMjU1LDI1NSwuMDUpIi8+DQogIDxyZWN0IHg9IjEuNSIgeT0iMS41IiB3aWR0aD0iMjUzIiBoZWlnaHQ9IjI1MyIgcng9IjU0LjUiIGZpbGw9Im5vbmUiIHN0cm9rZT0icmdiYSgyNTUsMjU1LDI1NSwuMTIpIiBzdHJva2Utd2lkdGg9IjEuNSIvPg0KICA8cGF0aCBkPSJNOTggNjIgVjE5NCIgc3Ryb2tlPSIjZmZmIiBzdHJva2Utd2lkdGg9IjIyIiBzdHJva2UtbGluZWNhcD0icm91bmQiLz4NCiAgPHBhdGggZD0iTTE2MiAxMDggTDEwNCAxNTAiIHN0cm9rZT0iI2ZmZiIgc3Ryb2tlLXdpZHRoPSIyMiIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIi8+DQogIDxwYXRoIGQ9Ik0xMjggMTMyIEwxNjYgMTk0IiBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iMjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPg0KICA8Y2lyY2xlIGN4PSIxNzAiIGN5PSI3NCIgcj0iMTMiIGZpbGw9IiNmZmYiLz4NCjwvc3ZnPg0K',
  'swift-downloader': 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNTYiIGhlaWdodD0iMjU2IiB2aWV3Qm94PSIwIDAgMjU2IDI1NiI+DQogIDxkZWZzPg0KICAgIDxsaW5lYXJHcmFkaWVudCBpZD0iYW1UaWxlIiB4MT0iMCIgeTE9IjAiIHgyPSIwLjM1IiB5Mj0iMSI+DQogICAgICA8c3RvcCBvZmZzZXQ9IjAiIHN0b3AtY29sb3I9IiMyMzIzMjMiLz4NCiAgICAgIDxzdG9wIG9mZnNldD0iMSIgc3RvcC1jb2xvcj0iIzA2MDYwNiIvPg0KICAgIDwvbGluZWFyR3JhZGllbnQ+DQogIDwvZGVmcz4NCiAgPHJlY3Qgd2lkdGg9IjI1NiIgaGVpZ2h0PSIyNTYiIHJ4PSI1NiIgZmlsbD0idXJsKCNhbVRpbGUpIi8+DQogIDxyZWN0IHg9IjYiIHk9IjYiIHdpZHRoPSIyNDQiIGhlaWdodD0iMTE4IiByeD0iNTAiIGZpbGw9InJnYmEoMjU1LDI1NSwyNTUsLjA1KSIvPg0KICA8cmVjdCB4PSIxLjUiIHk9IjEuNSIgd2lkdGg9IjI1MyIgaGVpZ2h0PSIyNTMiIHJ4PSI1NC41IiBmaWxsPSJub25lIiBzdHJva2U9InJnYmEoMjU1LDI1NSwyNTUsLjEyKSIgc3Ryb2tlLXdpZHRoPSIxLjUiLz4NCiAgPHBhdGggZD0iTTY0IDE1MCBWMTc4IGExNiAxNiAwIDAgMCAxNiAxNiBIMTc2IGExNiAxNiAwIDAgMCAxNiAtMTYgVjE1MCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSJyZ2JhKDI1NSwyNTUsMjU1LC40KSIgc3Ryb2tlLXdpZHRoPSIxOCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+DQogIDxwYXRoIGQ9Ik0xMjggNTggVjE0NiBNOTIgMTEyIEwxMjggMTQ4IEwxNjQgMTEyIiBmaWxsPSJub25lIiBzdHJva2U9IiNmZmYiIHN0cm9rZS13aWR0aD0iMjAiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCIvPg0KPC9zdmc+DQo=',
  'screen-color': 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNTYgMjU2IiB3aWR0aD0iMjU2IiBoZWlnaHQ9IjI1NiI+PHJlY3QgeD0iNCIgeT0iNCIgd2lkdGg9IjI0OCIgaGVpZ2h0PSIyNDgiIHJ4PSI1MiIgZmlsbD0iIzBjMGMwYyIvPjxzdmcgeD0iMzgiIHk9IjM4IiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxODAiIGhlaWdodD0iMTgwIiB2aWV3Qm94PSIwIDAgMjQgMjQiIGZpbGw9Im5vbmUiPjxwYXRoIG9wYWNpdHk9Ii42IiBkPSJNMTQgMTZjMCAxLjc3LS43NyAzLjM3LTIgNC40NkE1LjkzIDUuOTMgMCAwIDEgOCAyMmMtMy4zMSAwLTYtMi42OS02LTYgMC0yLjc2IDEuODgtNS4xIDQuNDItNS43OWE2LjAxOSA2LjAxOSAwIDAgMCA0IDMuNThjLjUuMTQgMS4wMy4yMSAxLjU4LjIxczEuMDgtLjA3IDEuNTgtLjIxYy4yNy42OC40MiAxLjQzLjQyIDIuMjFaIiBmaWxsPSIjZmZmZmZmIj48L3BhdGg+PHBhdGggZD0iTTE4IDhhNS45OTMgNS45OTMgMCAwIDEtNC40MiA1Ljc5Yy0uNS4xNC0xLjAzLjIxLTEuNTguMjFzLTEuMDgtLjA3LTEuNTgtLjIxQTUuOTkzIDUuOTkzIDAgMCAxIDYgOGMwLTMuMzEgMi42OS02IDYtNnM2IDIuNjkgNiA2WiIgZmlsbD0iI2ZmZmZmZiI+PC9wYXRoPjxwYXRoIG9wYWNpdHk9Ii40IiBkPSJNMjIgMTZjMCAzLjMxLTIuNjkgNi02IDZhNS45MyA1LjkzIDAgMCAxLTQtMS41NGMxLjIzLTEuMDkgMi0yLjY5IDItNC40NiAwLS43OC0uMTUtMS41My0uNDItMi4yMSAxLjgzLS41IDMuMzEtMS44NCA0LTMuNThDMjAuMTIgMTAuOSAyMiAxMy4yNCAyMiAxNloiIGZpbGw9IiNmZmZmZmYiPjwvcGF0aD48L3N2Zz48L3N2Zz4NCg==',
  'slipstream': 'data:image/png;base64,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',
  'myspoti': 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAxMDggMTA4IiB3aWR0aD0iMTAyNCIgaGVpZ2h0PSIxMDI0Ij4NCiAgPHJlY3Qgd2lkdGg9IjEwOCIgaGVpZ2h0PSIxMDgiIHJ4PSIyNCIgZmlsbD0iIzEyMTIxMiIvPg0KICA8cGF0aCBkPSJNMjcuMjUsNTUuMTEgTDI3LjI1LDYwLjY0IEE0Ljk1LDQuOTUgMCAwIDAgMzcuMTUsNjAuNjQgTDM3LjE1LDQ1Ljk3IEE1LjY3LDUuNjcgMCAwIDEgNDguNSw0NS45NyBMNDguNSw2Mi43MiBBNS4xMiw1LjEyIDAgMCAwIDU4Ljc0LDYyLjcyIEw1OC43NCw1Mi44OSBBNS4zNiw1LjM2IDAgMCAxIDY5LjQ3LDUyLjg5IEw2OS40Nyw1OC41NyBRNjkuNDcsNjUuMDcgNzUuOTcsNjUuMDcgTDgwLjk2LDY1LjA3IiBmaWxsPSJub25lIiBzdHJva2U9IiMxRUQ3NjAiIHN0cm9rZS13aWR0aD0iNi40NCIgc3Ryb2tlLWxpbmVjYXA9InJvdW5kIiBzdHJva2UtbGluZWpvaW49InJvdW5kIi8+DQo8L3N2Zz4NCg=='
}

/* Apps on the Cave with no logo show their icon; this is AuraStudio's, as the Cave draws it. */
const BUILTIN_ICONS = {
  'aurastudio': 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyNCIgaGVpZ2h0PSIyNCIgdmlld0JveD0iMCAwIDI0IDI0IiBmaWxsPSJub25lIj48cGF0aCBkPSJNOSAyMmg2YzUgMCA3LTIgNy03VjljMC01LTItNy03LTdIOUM0IDIgMiA0IDIgOXY2YzAgNSAyIDcgNyA3Wk02Ljg5IDIuNTJ2MTguOTZNMTYuODkgMi41MnYxOC45Nk02Ljg5IDYuOTdIMi41NE02Ljg5IDEySDIuMDNNNi44OSAxNi45N0gyLjQ4TTIxLjg5IDYuOTdoLTQuMzVNMjEuODkgMTJoLTQuODZNMTYuOTcgMTJoLTExTTIxLjg5IDE2Ljk3aC00LjQxIiBzdHJva2U9IiMwMDAiIHN0cm9rZS13aWR0aD0iMS41IiBzdHJva2UtbGluZWNhcD0icm91bmQiIHN0cm9rZS1saW5lam9pbj0icm91bmQiPjwvcGF0aD48L3N2Zz4='
}

/* For a first run with no internet: what's out and in beta. The live list replaces it. */
export const BUILTIN = [
  { slug: 'playtime', name: 'PlayTime', stage: 'out', platform: 'Windows', tagline: 'Tracks every hour you play across every launcher, then turns your sessions into stats, streaks and achievements.' },
  { slug: 'video-library', name: 'Kinora', stage: 'out', platform: 'Windows', tagline: 'Every movie and show on your PC in one place, with covers, and it remembers exactly where you stopped.' },
  { slug: 'swift-downloader', name: 'Swift Downloader', stage: 'out', platform: 'Windows', tagline: 'Catch downloads and videos from your browser, pick a quality, and resume downloads even after their links expire.' },
  { slug: 'screen-color', name: 'Screen Color', stage: 'out', platform: 'Windows', tagline: 'Adjust your desktop’s saturation, contrast and warmth, then keep your favourite look a click away in the tray.' },
  { slug: 'slipstream', name: 'Slipstream', stage: 'out', platform: 'Windows', tagline: 'A lightweight desktop Twitch client, so you can watch without a heavy browser tab.' },
  { slug: 'myspoti', name: 'Myspoti', stage: 'beta', platform: 'Windows', tagline: 'A Windows adaptation of Myspoti, bringing its Spotify library and playback workflow to the desktop.' },
  { slug: 'aurastudio', name: 'AuraStudio', stage: 'beta', platform: 'Windows', tagline: 'A short-form video editor built on OpenCut, focused on local captions for Shorts, Reels and TikTok.' }
].map((a) => ({ ...a, logo: null, logoData: BUILTIN_LOGOS[a.slug] || null, iconData: BUILTIN_ICONS[a.slug] || null, page: `${CAVE_URL}/apps/${a.slug}`, download: null }))

/* https only, except a local Cave in development (CAVE_URL=http://localhost:3055). */
const onHost = (url, hosts) => {
  try {
    const u = new URL(url)
    const local = u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')
    return (u.protocol === 'https:' || local) && hosts.includes(u.hostname)
  } catch {
    return false
  }
}
/* The app's icon as the Cave draws it (plain SVG markup). It's only ever
   used as a CSS mask, where scripts can't run; anything odd is dropped. */
export function iconToData(svg) {
  if (typeof svg !== 'string' || svg.length > ICON_MAX_CHARS || !/^<svg[\s>]/.test(svg)) return null
  if (/<script|<foreignObject|\son\w+=|href=/i.test(svg)) return null
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
}

const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

/** Keep only well-formed entries with links this app is willing to open. */
export function cleanList(json, caveUrl = CAVE_URL) {
  if (!json || !Array.isArray(json.apps)) return null
  const cave = new URL(caveUrl).hostname
  const linkOk = (url) => onHost(url, [cave, 'github.com'])
  const apps = []
  for (const a of json.apps) {
    const slug = text(a?.slug, 60)
    const name = text(a?.name, 60)
    if (!/^[a-z0-9-]+$/.test(slug) || !name || !STAGES.includes(a.stage) || !linkOk(a.page)) continue
    apps.push({
      slug,
      name,
      stage: a.stage,
      platform: text(a.platform, 30),
      tagline: text(a.tagline, 240),
      page: a.page,
      download: a.download && linkOk(a.download) ? a.download : null,
      logo: a.logo && onHost(a.logo, [cave]) ? a.logo : null,
      logoData: null,
      iconData: iconToData(a.icon)
    })
  }
  return apps.length ? apps : null
}

/** What the page shows: this app and Coming soon left out, Out now first. */
export function forPage(apps, self) {
  return apps
    .filter((a) => a.slug !== self && a.stage !== 'soon')
    .sort((x, y) => STAGES.indexOf(x.stage) - STAGES.indexOf(y.stage))
}

async function fetchWithTimeout(fetchImpl, url) {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS)
  try {
    return await fetchImpl(url, { signal: ctrl.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function logoToData(fetchImpl, url) {
  const res = await fetchWithTimeout(fetchImpl, url)
  if (!res.ok) return null
  const type = (res.headers.get('content-type') || '').split(';')[0].trim()
  if (!/^image\/(png|svg\+xml|webp|jpeg)$/.test(type)) return null
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length > LOGO_MAX_BYTES) return null
  return `data:${type};base64,${buf.toString('base64')}`
}

function readSaved(io) {
  let cache = null
  try {
    cache = io.readCache()
  } catch {}
  return cache && cache.v === CACHE_VERSION && Array.isArray(cache.apps) && cache.apps.length ? cache : null
}

/**
 * Fetches the list (or uses a fresh saved copy) and waits for it.
 * io = { fetch, readCache(): object|null, writeCache(object), now(): number, caveUrl? }
 * Returns { apps, source: 'live' | 'cache' | 'builtin', fetchedAt, offline, stale }:
 * offline is true only when the Cave couldn't be reached.
 * Never throws: a failed fetch falls back to the cache, then BUILTIN.
 */
export async function loadMoreApps(self, io, { force = false } = {}) {
  const cached = readSaved(io)
  const now = io.now()
  if (cached && !force && now - cached.fetchedAt < FRESH_MS) {
    return { apps: forPage(cached.apps, self), source: 'cache', fetchedAt: cached.fetchedAt, offline: false, stale: false }
  }
  try {
    const caveUrl = io.caveUrl || CAVE_URL
    const res = await fetchWithTimeout(io.fetch, `${caveUrl}/api/apps`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const apps = cleanList(await res.json(), caveUrl)
    if (!apps) throw new Error('empty list')
    // A logo that hasn't moved is reused from the cache instead of fetched again.
    const old = new Map((cached?.apps || []).map((a) => [a.logo, a.logoData]))
    await Promise.all(
      apps.map(async (a) => {
        if (!a.logo || a.slug === self) return
        a.logoData = old.get(a.logo) || (await logoToData(io.fetch, a.logo).catch(() => null))
      })
    )
    const next = { v: CACHE_VERSION, fetchedAt: now, apps }
    try {
      io.writeCache(next)
    } catch {}
    return { apps: forPage(apps, self), source: 'live', fetchedAt: now, offline: false, stale: false }
  } catch {
    if (cached) return { apps: forPage(cached.apps, self), source: 'cache', fetchedAt: cached.fetchedAt, offline: true, stale: false }
    return { apps: forPage(BUILTIN, self), source: 'builtin', fetchedAt: null, offline: true, stale: false }
  }
}

/**
 * What the main process hands the page; one per app. list(mode):
 *   'now' (default) answers at once, never waiting on the network: a fresh
 *         saved copy, or else the saved copy (BUILTIN on a first run) marked
 *         stale while a refresh runs in the background.
 *   'fresh' waits for that refresh; the page asks for it after a stale answer.
 *   'force' fetches again, for Try again.
 * Only one fetch runs at a time; callers share it. warm() fetches early, at
 * startup, so the page usually opens on a fresh copy.
 */
export function moreAppsSource(self, io) {
  let running = null
  const refresh = (force) => {
    if (!running) running = loadMoreApps(self, io, { force }).finally(() => (running = null))
    return running
  }
  return {
    async list(mode) {
      if (mode === 'force') return refresh(true)
      if (mode === 'fresh') return refresh(false)
      const saved = readSaved(io)
      if (saved && io.now() - saved.fetchedAt < FRESH_MS) {
        return { apps: forPage(saved.apps, self), source: 'cache', fetchedAt: saved.fetchedAt, offline: false, stale: false }
      }
      refresh(false)
      return saved
        ? { apps: forPage(saved.apps, self), source: 'cache', fetchedAt: saved.fetchedAt, offline: false, stale: true }
        : { apps: forPage(BUILTIN, self), source: 'builtin', fetchedAt: null, offline: false, stale: true }
    },
    warm: () => refresh(false)
  }
}
