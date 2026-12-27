export interface AutoHide {
  /** Show, and start the clock again. */
  show: () => void
  /** A tap on the picture. */
  toggle: () => void
  /** Keep them up while something is in use; every hold needs one release. */
  hold: () => void
  release: () => void
  dispose: () => void
}

/** Controls that show when asked and leave by themselves. Starts hidden. */
export function createAutoHide(options: {
  hideAfterMs: number
  onChange: (visible: boolean) => void
}): AutoHide {
  let visible = false
  let holds = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const set = (next: boolean): void => {
    if (visible === next) return
    visible = next
    options.onChange(next)
  }
  const schedule = (): void => {
    clearTimeout(timer)
    if (visible && holds === 0) timer = setTimeout(() => set(false), options.hideAfterMs)
  }
  const show = (): void => {
    set(true)
    schedule()
  }

  return {
    show,
    toggle: () => {
      if (!visible) { show(); return }
      clearTimeout(timer)
      set(false)
    },
    hold: () => {
      holds += 1
      clearTimeout(timer)
    },
    release: () => {
      holds = Math.max(0, holds - 1)
      schedule()
    },
    dispose: () => clearTimeout(timer)
  }
}
