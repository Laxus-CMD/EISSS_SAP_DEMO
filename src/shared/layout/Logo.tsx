/**
 * Placeholder drawing. Replace with the official EISSS artwork when it is available.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 35 34" className={className} aria-hidden>
      <path d="M1 2h8v12c0 9 5 15 14 18C9 33 2 24 1 12z" fill="#b8b8b8" />
      <path d="M11 1.2h21" stroke="#4b5563" strokeWidth="1.2" />
      <circle cx="21" cy="16.5" r="10.5" fill="none" stroke="#1b2f93" strokeWidth="2.6" />
      <circle cx="21" cy="16.5" r="8.6" fill="#f5291f" />
      <path d="M13 15.4h16v1.8H13z" fill="#1b2f93" />
      <path d="M22 17.2h11v4.6H24z" fill="#f5291f" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center" role="img" aria-label="EISSS">
      <LogoMark className="size-9" />
      <span className="ml-1 text-[28px] leading-none font-bold tracking-tight text-[#13278a] dark:text-[#1b2f93]" aria-hidden>
        EISSS
      </span>
    </span>
  );
}
