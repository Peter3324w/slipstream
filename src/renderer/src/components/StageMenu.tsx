import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react'
import { pressAndHold } from '@/player/pressAndHold'

export interface StageMenuItem {
  label: string
  /** The shortcut that does the same thing. */
  hint?: string
  /** Set for an on/off option; true draws it as on. */
  checked?: boolean
  /** A line above it, starting a new group. */
  separated?: boolean
  run: () => void
}

interface Props {
  /** The fullscreen element; a right-click anywhere in it opens the menu. */
  target: RefObject<HTMLElement | null>
  /** The phone: press and hold opens it, and there are no keys to hint at. */
  touch?: boolean
  items: StageMenuItem[]
}

/** The fullscreen right-click (on the phone, press-and-hold) menu. Mounted only while the target is fullscreen. */
export function StageMenu({ target, touch = false, items }: Props): React.JSX.Element | null {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const stage = target.current
    if (!stage) return
    const open = (event: MouseEvent): void => {
      event.preventDefault()
      // Android may send this for a long press too; pressAndHold has that one.
      if (!touch) setAt({ x: event.clientX, y: event.clientY })
    }
    stage.addEventListener('contextmenu', open)
    const stopHold = touch ? pressAndHold(stage, (x, y) => setAt({ x, y })) : undefined
    return () => {
      stage.removeEventListener('contextmenu', open)
      stopHold?.()
    }
  }, [target, touch])

  // Opened near an edge, it moves back until all of it is on screen.
  useLayoutEffect(() => {
    const el = menu.current
    if (!el || !at) return
    el.style.setProperty('left', `${Math.max(8, Math.min(at.x, window.innerWidth - el.offsetWidth - 8))}px`)
    el.style.setProperty('top', `${Math.max(8, Math.min(at.y, window.innerHeight - el.offsetHeight - 8))}px`)
    el.focus()
  }, [at])

  if (!at) return null

  const onKeyDown = (event: KeyboardEvent): void => {
    // Escape closes the menu, not fullscreen, and the arrows do not seek.
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      event.stopPropagation()
      setAt(null)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      const buttons = [...(menu.current?.querySelectorAll('button') ?? [])]
      const now = buttons.indexOf(document.activeElement as HTMLButtonElement)
      const next = event.key === 'ArrowDown' ? now + 1 : now < 0 ? -1 : now - 1
      buttons.at(next % buttons.length)?.focus()
    } else if (event.key === ' ' || event.key === 'Enter') event.stopPropagation()
  }

  return (
    // Covers the stage, so the click that closes the menu does nothing else.
    <div className="stage-menu" onPointerDown={(event) => { if (event.target === event.currentTarget) setAt(null) }}>
      <div className="menu" role="menu" tabIndex={-1} ref={menu} onKeyDown={onKeyDown}>
        {items.map((item) => (
          <Fragment key={item.label}>
            {item.separated && <div className="menu-sep" />}
            <button className="menu-item" type="button"
              role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'} aria-checked={item.checked}
              onClick={() => { setAt(null); item.run() }}>
              <span>{item.label}</span>
              <span className="hint">{item.checked && <b>On</b>}{!touch && item.hint}</span>
            </button>
          </Fragment>
        ))}
      </div>
    </div>
  )
}
