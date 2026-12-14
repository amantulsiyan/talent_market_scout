/** Brand mark: rising bars, for reading the job market. */
function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
      <rect width="26" height="26" rx="6" fill="var(--color-ink)" />
      <rect x="6" y="14" width="3.2" height="6" rx="1" fill="#fff" opacity="0.5" />
      <rect x="11.4" y="10" width="3.2" height="10" rx="1" fill="#fff" opacity="0.75" />
      <rect x="16.8" y="6" width="3.2" height="14" rx="1" fill="#8fb0ff" />
    </svg>
  )
}

export function Header() {
  return (
    <header className="border-b border-line bg-surface">
      <div className="flex h-14 items-center px-4 sm:px-6">
        <a href="/" className="flex items-center gap-2.5 text-ink">
          <Logo />
          <span className="text-base font-bold tracking-[-0.01em]">Talent Market Scout</span>
        </a>
      </div>
    </header>
  )
}
