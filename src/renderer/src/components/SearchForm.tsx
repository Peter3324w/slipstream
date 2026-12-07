import type { RefObject } from 'react'

interface Props {
  value: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  inputRef?: RefObject<HTMLInputElement | null>
  placeholder?: string
  label?: string
}

/** The search box in the toolbar: a channel name or a Twitch video link. */
export function SearchForm({
  value, onChange, onSubmit, inputRef, placeholder = 'Search', label = 'Search for a channel or Twitch video'
}: Props): React.JSX.Element {
  return (
    <form
      className="channel-form"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit(value)
      }}
    >
      <input
        ref={inputRef}
        className="channel-input"
        placeholder={placeholder}
        aria-label={label}
        title="Enter a channel name or Twitch video link"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        autoComplete="off"
      />
      <button className="channel-search-button" type="submit" disabled={!value.trim()}
        title="Search" aria-label="Search">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="7.5" />
          <path d="m16 16 5 5" />
        </svg>
      </button>
    </form>
  )
}
