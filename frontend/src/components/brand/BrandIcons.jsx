const base = { width: 24, height: 24, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };

export const HangerIcon = ({ size = 24, ...p }) => (
  <svg {...base} width={size} height={size} {...p}><path d="M12 7.5a2 2 0 1 1 2-2" /><path d="M12 7.5v1.5L3 15.5a1 1 0 0 0 .6 1.8h16.8a1 1 0 0 0 .6-1.8L12 9" /></svg>
);
export const TagIcon = ({ size = 24, ...p }) => (
  <svg {...base} width={size} height={size} {...p}><path d="M3 12.6V4.5A1.5 1.5 0 0 1 4.5 3h8.1l8.4 8.4a1.5 1.5 0 0 1 0 2.1l-7.5 7.5a1.5 1.5 0 0 1-2.1 0Z" /><circle cx="7.8" cy="7.8" r="1.4" /></svg>
);
export const DiyaIcon = ({ size = 24, ...p }) => (
  <svg {...base} width={size} height={size} {...p}><path d="M12 3c1.6 1.8 2 3.2 0 5-2-1.8-1.6-3.2 0-5Z" /><path d="M3 12h18c-1 4-4.6 6-9 6s-8-2-9-6Z" /><path d="M9 21h6" /></svg>
);
export const NeedleIcon = ({ size = 24, ...p }) => (
  <svg {...base} width={size} height={size} {...p}><path d="M20 4 7 17" /><path d="M18.5 3.5a1.5 1.5 0 0 1 2 2" /><path d="M7 17c-3 1-4 3-2 4s4-2 2-4" /><path d="M14 10c3 0 6 2 6 5" /></svg>
);
export const SpoolIcon = ({ size = 24, ...p }) => (
  <svg {...base} width={size} height={size} {...p}><path d="M6 3h12M6 21h12" /><path d="M8 3v18M16 3v18" /><path d="M8 7l8 3M8 11l8 3M8 15l8 3" /></svg>
);
export const WhatsAppIcon = ({ size = 24, ...p }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...p}>
    <path fill="currentColor" d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.64.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.21 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35M12.05 21.8h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.9-9.88a9.83 9.83 0 0 1 7 2.9 9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.89 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.9 0-3.18-1.24-6.17-3.48-8.41" />
  </svg>
);

export const Divider = ({ className = "", motif = "diamond" }) => (
  <div className={`flex items-center gap-3 ${className}`} aria-hidden="true">
    <span className="h-px flex-1 bg-[var(--gold-line)]" />
    {motif === "diya" ? <DiyaIcon size={20} className="text-[var(--gold-rich)]" /> :
      motif === "hanger" ? <HangerIcon size={20} className="text-[var(--gold-rich)]" /> :
        <span className="h-2 w-2 rotate-45 border border-[var(--gold-rich)] bg-[var(--bg)]" />}
    <span className="h-px flex-1 bg-[var(--gold-line)]" />
  </div>
);
