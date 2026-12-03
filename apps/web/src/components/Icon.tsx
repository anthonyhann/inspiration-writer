const PATHS: Record<string, string> = {
  spark: '<path d="M8 1.8 9.5 6.5 14.2 8 9.5 9.5 8 14.2 6.5 9.5 1.8 8 6.5 6.5Z"/>',
  folder: '<path d="M1.8 4.2h4.1l1.3 1.6h7V13H1.8Z"/><path d="M1.8 7.2h12.4"/>',
  layout: '<rect x="1.8" y="2.2" width="12.4" height="11.6" rx="1.4"/><path d="M1.8 6.4h12.4M6.4 6.4v7.4"/>',
  pen: '<path d="M11.2 2.2 13.8 4.8 5.4 13.2 1.9 13.9 2.6 10.4Z"/><path d="M9.6 3.8 12.2 6.4"/>',
  calendar: '<rect x="1.8" y="3.2" width="12.4" height="11" rx="1.4"/><path d="M1.8 6.6h12.4M5.2 1.8v2.8M10.8 1.8v2.8"/>',
  send: '<path d="M14 2 2.2 7.2 7 9.2 9.1 14Z"/><path d="M7 9.2 14 2"/>',
  chart: '<path d="M2 14V8.4M5.9 14V4.2M9.8 14V6.6M13.7 14V1.9"/>',
  radar: '<circle cx="8" cy="8" r="5.9"/><circle cx="8" cy="8" r="2.4"/><path d="M8 8 12.4 4.2"/>',
  user: '<circle cx="8" cy="5.4" r="2.5"/><path d="M3.1 13.6c.8-2.5 2.7-3.6 4.9-3.6s4.1 1.1 4.9 3.6"/>',
  terminal: '<rect x="1.8" y="2.8" width="12.4" height="10.4" rx="1.4"/><path d="M4.6 6.4 6.4 8l-1.8 1.6M8.2 9.9h3.1"/>',
  settings: '<circle cx="8" cy="8" r="2.1"/><path d="M8 1.6v2.1M8 12.3v2.1M1.6 8h2.1M12.3 8h2.1M3.5 3.5l1.5 1.5M11 11l1.5 1.5M12.5 3.5 11 5M5 11l-1.5 1.5"/>',
  video: '<rect x="1.8" y="3.4" width="9" height="9.2" rx="1.4"/><path d="M10.8 7.2 14.2 5v6l-3.4-2.2Z"/>',
  search: '<circle cx="7" cy="7" r="4.2"/><path d="M10.2 10.2 13.7 13.7"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  arrow: '<path d="M2.6 8h10.2M8.8 3.8 13 8l-4.2 4.2"/>',
  'chevron-left': '<path d="M10 3 5 8l5 5"/>',
  'chevron-right': '<path d="M6 3l5 5-5 5"/>',
  'chevron-down': '<path d="M3 6l5 5 5-5"/>',
  check: '<path d="M3 8.4 6.4 11.8 13 4.6"/>',
  x: '<path d="M4 4l8 8M12 4l-8 8"/>',
  sun: '<circle cx="8" cy="8" r="3.1"/><path d="M8 1.4v1.7M8 12.9v1.7M1.4 8h1.7M12.9 8h1.7M3.5 3.5l1.2 1.2M11.3 11.3l1.2 1.2M12.5 3.5l-1.2 1.2M4.7 11.3l-1.2 1.2"/>',
  moon: '<path d="M13.2 9.5A5.6 5.6 0 0 1 6.5 2.8 5.8 5.8 0 1 0 13.2 9.5Z"/>',
  clock: '<circle cx="8" cy="8" r="5.9"/><path d="M8 4.6V8l2.4 1.7"/>',
  external: '<path d="M9.2 2.8h4v4M13.2 2.8 7.6 8.4"/><path d="M12 9.6v3.2H3.2V4h3.2"/>',
  play: '<path d="M5.2 3.2 12.4 8l-7.2 4.8Z"/>',
  info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.2v4M8 4.9v.2"/>',
  alert: '<path d="M8 2.2 14.4 13.4H1.6Z"/><path d="M8 6.2v3.4M8 11.4v.2"/>',
  grid: '<rect x="2" y="2" width="4.6" height="4.6" rx="1"/><rect x="9.4" y="2" width="4.6" height="4.6" rx="1"/><rect x="2" y="9.4" width="4.6" height="4.6" rx="1"/><rect x="9.4" y="9.4" width="4.6" height="4.6" rx="1"/>',
  list: '<path d="M3 4.2h10M3 8h10M3 11.8h10"/>',
  more: '<circle cx="3.4" cy="8" r="1"/><circle cx="8" cy="8" r="1"/><circle cx="12.6" cy="8" r="1"/>',
  trash: '<path d="M2.8 4.4h10.4M6.2 4.4V2.8h3.6v1.6M4.2 4.4l.7 9h6.2l.7-9M6.6 6.8v4.2M9.4 6.8v4.2"/>',
  download: '<path d="M8 2v8M4.6 6.8 8 10.2l3.4-3.4M2.4 13.2h11.2"/>',
  upload: '<path d="M8 10.4V2.2M4.6 5.6 8 2.2l3.4 3.4M2.4 13.2h11.2"/>',
  refresh: '<path d="M13.2 8a5.2 5.2 0 1 1-1.6-3.7"/><path d="M13.4 2.4v3.2h-3.2"/>',
  sort: '<path d="M4 3v10M4 13 2.2 11.2M4 13l1.8-1.8M12 13V3M12 3l-1.8 1.8M12 3l1.8 1.8"/>',
  eye: '<path d="M1.6 8S4 3.8 8 3.8 14.4 8 14.4 8 12 12.2 8 12.2 1.6 8 1.6 8Z"/><circle cx="8" cy="8" r="1.8"/>',
  lock: '<rect x="3.2" y="6.8" width="9.6" height="6.6" rx="1.2"/><path d="M5.4 6.8V4.9a2.6 2.6 0 0 1 5.2 0v1.9"/>',
  text: '<path d="M2.8 3.4h10.4M2.8 7h10.4M2.8 10.6h6.4"/>',
  quote: '<path d="M6.2 4.2C4.2 5.2 3 6.8 3 9v2.8h3.4V8.9H4.9c0-1.4.6-2.4 1.9-3.1ZM12.8 4.2C10.8 5.2 9.6 6.8 9.6 9v2.8h3.4V8.9h-1.5c0-1.4.6-2.4 1.9-3.1Z"/>',
  image: '<rect x="2" y="2.6" width="12" height="10.8" rx="1.4"/><circle cx="5.8" cy="6.2" r="1.1"/><path d="M2.4 11.4 6.2 8l2.6 2.4 2-1.8 2.8 2.6"/>',
  link: '<path d="M6.6 9.4a2.6 2.6 0 0 0 3.7 0l2.1-2.1a2.6 2.6 0 0 0-3.7-3.7l-1 1"/><path d="M9.4 6.6a2.6 2.6 0 0 0-3.7 0L3.6 8.7a2.6 2.6 0 0 0 3.7 3.7l1-1"/>',
  mail: '<rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.4"/><path d="m2.4 4.2 5.6 4.4 5.6-4.4"/>',
  'eye-off': '<path d="M2.2 2.2 13.8 13.8"/><path d="M6.3 4.2A6.7 6.7 0 0 1 8 3.8c4 0 6.4 4.2 6.4 4.2a12 12 0 0 1-2.2 2.7M9.9 11.7a6.8 6.8 0 0 1-1.9.5C4 12.2 1.6 8 1.6 8a12 12 0 0 1 2.6-3"/>',
}

export function Icon({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  return (
    <svg
      className={className ? `ic ${className}` : 'ic'}
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: PATHS[name] ?? PATHS.info }}
    />
  )
}
