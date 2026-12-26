export default function Logo({ size = 28, text = true }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <path d="M16 4l10 3.5v8.5c0 6-4.2 10.2-10 12-5.800-1.800-10-6-10-12V7.500z" fill="none" stroke="#3b82f6" strokeWidth="2" />
        <circle cx="16" cy="15" r="3.200" fill="#7db3fb" />
        <path d="M10.500 15h2M19.500 15h2M16 9.500v2M16 18.500v2" stroke="#7db3fb" strokeWidth="1.500" strokeLinecap="round" />
      </svg>
      {text && <span className="text-[15px] font-semibold tracking-tight text-white">TRUTHSCAN AI</span>}
    </span>
  );
}
