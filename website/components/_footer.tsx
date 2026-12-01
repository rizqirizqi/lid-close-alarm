import {
  CHECKOUT_URL,
  GITHUB_ISSUES_URL,
  GITHUB_URL,
  PRICING_HASH,
  SETUP_URL,
  SITE_NAME,
  TAGLINE,
} from "./site";

export default function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="mt-auto border-t border-white/10 bg-brand-bg font-brand-secondary text-white/55">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-6">
        <div>
          <p className="font-brand-primary text-base font-medium text-brand-text">
            {SITE_NAME}
          </p>
          <p className="mt-1 max-w-sm text-sm">{TAGLINE}</p>
        </div>
        <div className="flex flex-wrap gap-4 text-sm">
          <a
            href={CHECKOUT_URL}
            className="text-white/65 no-underline hover:text-brand-text"
          >
            Buy
          </a>
          <a
            href={SETUP_URL}
            className="text-white/65 no-underline hover:text-brand-text"
          >
            Setup
          </a>
          <a
            href={PRICING_HASH}
            className="text-white/65 no-underline hover:text-brand-text"
          >
            Pricing
          </a>
          <a
            href={GITHUB_URL}
            className="text-white/65 no-underline hover:text-brand-text"
          >
            GitHub
          </a>
          <a
            href={GITHUB_ISSUES_URL}
            className="text-white/65 no-underline hover:text-brand-text"
          >
            Report a bug
          </a>
          <a
            href={`${GITHUB_URL}/blob/main/LICENSE`}
            className="text-white/65 no-underline hover:text-brand-text"
          >
            MIT License
          </a>
        </div>
      </div>
      <div className="border-t border-white/10">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs sm:px-6">
          © {year} {SITE_NAME}.
        </p>
      </div>
    </footer>
  );
}
