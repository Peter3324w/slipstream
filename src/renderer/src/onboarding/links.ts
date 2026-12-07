/** Slipstream's links out to Peter's Cave, where it and the other apps live. */
export const CAVE_URL = 'https://peters-cave.vercel.app'
export const HELP_URL = `${CAVE_URL}/apps/slipstream`
export const HELP_ME_URL = `${CAVE_URL}/help-me`
export const FEEDBACK_URL = `${CAVE_URL}/feedback?app=slipstream`

/** Opens in the browser: main sends every https window.open there. */
export const openLink = (url: string): void => {
  window.open(url, '_blank', 'noopener')
}
