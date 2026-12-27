import { colorFor, type ChatMessage } from './irc'
import { emoteImg, type EmoteTable } from './emotes'

const EMOTE_CDN = 'https://static-cdn.jtvnw.net/emoticons/v2'

/** How close to the bottom still counts as "following along", in px. */
const PIN_SLOP = 48

/**
 * The chat log, rendered by hand.
 *
 * A busy Twitch channel pushes 20+ messages a second. Putting that through a
 * virtual DOM means a reconcile per message, and a growing keyed list is exactly
 * the shape React is worst at. This is the single hottest path in the app and the
 * thing the README blames for the browser's 988MB tab, so it is plain DOM:
 * appends batched into one animation frame, a hard cap on node count, and no
 * framework in the loop. Appearance is still all CSS, so styling stays editable.
 */
export class ChatList {
  /**
   * Third-party emotes, or null when the viewer has them switched off. Held as a
   * plain field rather than a constructor argument so the switch takes effect on
   * the next message without rebuilding the list.
   */
  emotes: EmoteTable | null = null

  /**
   * Twitch's own emotes - the ones that arrive as ranges in the IRC tags, which
   * is most of them: every global and every sub emote. Off leaves the name in
   * the text, exactly as the sender typed it, so "LUL" reads as LUL instead of
   * a 2KB image. Same live-switch trade as `emotes` above.
   */
  twitch = true

  private queue: ChatMessage[] = []
  private frame = 0
  private pinned = true
  private byLogin = new Map<string, Set<HTMLElement>>()
  /** The log's height when last laid out; a scroll at any other height is not the viewer's. */
  private height = 0
  private readonly resize = new ResizeObserver(() => this.handleResize())

  constructor(
    private readonly root: HTMLElement,
    private readonly max = 250,
    private readonly onPinnedChange?: (pinned: boolean) => void
  ) {
    this.root.addEventListener('scroll', this.handleScroll, { passive: true })
    this.resize.observe(this.root)
  }

  /** Shown again, turned or resized: whoever was following still is. */
  private handleResize(): void {
    this.height = this.root.clientHeight
    // Hiding loses the scroll position, so there is no place to come back to but the latest.
    if (this.height === 0) {
      if (!this.pinned) this.onPinnedChange?.(true)
      this.pinned = true
      return
    }
    this.scrollIfPinned()
  }

  private handleScroll = (): void => {
    // The browser moved it because the box changed; handleResize runs next.
    if (this.root.clientHeight !== this.height) return
    const distance = this.root.scrollHeight - this.root.scrollTop - this.root.clientHeight
    const next = distance <= PIN_SLOP
    if (next !== this.pinned) {
      this.pinned = next
      this.onPinnedChange?.(next)
    }
  }

  push(msg: ChatMessage): void {
    this.queue.push(msg)
    this.schedule()
  }

  system(text: string): void {
    const el = document.createElement('div')
    el.className = 'msg-system'
    el.textContent = text
    this.appendNode(el)
    this.trim()
    this.scrollIfPinned()
  }

  private schedule(): void {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = 0
      this.flush()
    })
  }

  private flush(): void {
    if (!this.queue.length) return
    const batch = this.queue
    this.queue = []

    const frag = document.createDocumentFragment()
    for (const msg of batch) frag.append(this.build(msg))
    this.root.append(frag)

    this.trim()
    this.scrollIfPinned()
  }

  private build(msg: ChatMessage): HTMLElement {
    const el = document.createElement('div')
    el.className = 'msg'
    el.dataset.login = msg.login

    const nick = document.createElement('span')
    nick.className = 'nick'
    nick.style.color = msg.color || colorFor(msg.login)
    nick.textContent = msg.display
    el.append(nick, ' ')

    const body = document.createElement('span')
    body.className = 'body'

    if (this.twitch) {
      // Twitch reports emote offsets in code points, so a message containing an
      // astral character (any emoji) desyncs if you index the string directly.
      const cps = Array.from(msg.body)
      let cursor = 0
      for (const e of msg.emotes) {
        if (e.start < cursor || e.end >= cps.length) continue
        if (e.start > cursor) this.appendText(body, cps.slice(cursor, e.start).join(''))
        const name = cps.slice(e.start, e.end + 1).join('')
        const img = document.createElement('img')
        img.className = 'emote'
        img.loading = 'lazy'
        img.decoding = 'async'
        img.src = `${EMOTE_CDN}/${e.id}/default/dark/1.0`
        img.alt = name
        img.title = name
        // An image that never arrives must not leave a hole in the sentence: a
        // broken 22px inline image draws nothing, so put the name back instead.
        img.addEventListener('error', () => img.replaceWith(name), { once: true })
        body.append(img)
        cursor = e.end + 1
      }
      if (cursor < cps.length) this.appendText(body, cps.slice(cursor).join(''))
    } else {
      // Emote ranges ignored on purpose: the name is already sitting in the body
      // text, so the whole message goes through the third-party pass instead.
      this.appendText(body, msg.body)
    }

    el.append(body)

    let set = this.byLogin.get(msg.login)
    if (!set) this.byLogin.set(msg.login, (set = new Set()))
    set.add(el)

    return el
  }

  /**
   * Twitch's own emotes arrive as ranges in the IRC tags; third-party ones are
   * just words, so whatever is left after those ranges gets tokenised here. The
   * split keeps its separators, so the original spacing survives.
   */
  private appendText(parent: HTMLElement, text: string): void {
    const table = this.emotes
    if (!table || !text) {
      if (text) parent.append(text)
      return
    }

    let run = ''
    for (const token of text.split(/(\s+)/)) {
      // Own keys only: the table is a plain object, so a chatter typing
      // "constructor" or "toString" would otherwise find Object's built-ins,
      // and drawing that throws and drops the whole batch of messages.
      const emote = token && Object.hasOwn(table, token) ? table[token] : undefined
      if (emote) {
        if (run) {
          parent.append(run)
          run = ''
        }
        parent.append(emoteImg(emote))
      } else {
        run += token
      }
    }
    if (run) parent.append(run)
  }

  private appendNode(el: HTMLElement): void {
    this.root.append(el)
  }

  /** A moderator timed this user out; drop what they already said. */
  purge(login: string): void {
    const set = this.byLogin.get(login.toLowerCase())
    if (!set) return
    for (const el of set) el.remove()
    this.byLogin.delete(login.toLowerCase())
  }

  private trim(): void {
    let overflow = this.root.childElementCount - this.max
    while (overflow-- > 0 && this.root.firstElementChild) {
      const el = this.root.firstElementChild as HTMLElement
      const login = el.dataset.login
      if (login) {
        const set = this.byLogin.get(login)
        if (set) {
          set.delete(el)
          if (!set.size) this.byLogin.delete(login)
        }
      }
      el.remove()
    }
  }

  private scrollIfPinned(): void {
    if (this.pinned) this.root.scrollTop = this.root.scrollHeight
  }

  jumpToLatest(): void {
    this.pinned = true
    this.onPinnedChange?.(true)
    this.root.scrollTop = this.root.scrollHeight
  }

  clear(): void {
    this.queue = []
    this.byLogin.clear()
    this.root.replaceChildren()
    this.pinned = true
    this.onPinnedChange?.(true)
  }

  destroy(): void {
    if (this.frame) cancelAnimationFrame(this.frame)
    this.frame = 0
    this.root.removeEventListener('scroll', this.handleScroll)
    this.resize.disconnect()
    this.clear()
  }
}
