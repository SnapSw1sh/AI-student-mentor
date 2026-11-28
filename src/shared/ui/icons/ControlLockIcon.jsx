export function ControlLockIcon({ className, open }) {
  return (
    <svg className={className} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
      <rect x="3.25" y="7" width="9.5" height="6.75" rx="1.4" />
      <path d={open ? 'M5.25 7V4.75a2.75 2.75 0 0 1 5.5 0' : 'M5.25 7V4.75a2.75 2.75 0 0 1 5.5 0V7'} />
      <path d="M8 9.8v1.2" />
    </svg>
  );
}
