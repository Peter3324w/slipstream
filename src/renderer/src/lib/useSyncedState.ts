import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'

/**
 * useState whose value is shared by every tab that uses the same key: the rail
 * and chat panel layout should not change when you switch tabs. Each copy keeps
 * its own state and tells the others when it changes; saving stays with the
 * caller, as before.
 */
const listeners = new Map<string, Set<(value: unknown, from: object) => void>>()

export function useSyncedState<T>(key: string, initial: () => T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState(initial)
  // An identity for this copy, so it ignores its own announcements.
  const [self] = useState(() => ({}))
  // The value last announced by any copy (or read at mount). A change is told to
  // the others only if it differs, so an echo can never swallow a later change.
  const synced = useRef<unknown>(undefined)
  const first = useRef(true)

  useEffect(() => {
    const set = listeners.get(key) ?? new Set()
    listeners.set(key, set)
    const listener = (next: unknown, from: object): void => {
      if (from === self) return
      synced.current = next
      setValue(next as T)
    }
    set.add(listener)
    return () => { set.delete(listener) }
  }, [key, self])

  useEffect(() => {
    if (first.current) { first.current = false; synced.current = value; return }
    if (Object.is(value, synced.current)) return
    synced.current = value
    for (const listener of listeners.get(key) ?? []) listener(value, self)
  }, [key, value, self])

  return [value, setValue]
}
