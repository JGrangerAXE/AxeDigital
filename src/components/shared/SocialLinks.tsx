import { socialLinks } from "@/lib/site/social";

export function SocialLinks({ showLabels = false }: { showLabels?: boolean }) {
  return (
    <nav aria-label="Axe Build social media" className="flex flex-wrap items-center gap-3">
      {socialLinks.map(({ platform, label, href }) => (
        <a
          key={platform}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Axe Build on ${label} (opens in a new tab)`}
          className="inline-flex min-h-10 items-center gap-2 border border-white/20 px-3 text-sm font-bold text-white/80 transition-colors hover:border-[var(--accent)] hover:text-white"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="size-5 shrink-0">
            {platform === "instagram" ? (
              <>
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4" />
                <path d="M17.5 6.5h.01" strokeWidth="2.5" />
              </>
            ) : (
              <path d="M14 21v-8h3l.5-4H14V7c0-1.2.4-2 2-2h2V1.5a22 22 0 0 0-3-.3c-3 0-5 1.8-5 5.2V9H7v4h3v8" />
            )}
          </svg>
          {showLabels ? <span>{label}</span> : null}
        </a>
      ))}
    </nav>
  );
}
