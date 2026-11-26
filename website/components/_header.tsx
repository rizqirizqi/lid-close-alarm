import { Github, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { DOWNLOAD_URL, GITHUB_URL, NAV_ITEMS, SITE_NAME } from "./site";

const FOCUS =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary";

export default function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  function handleToggleMenu() {
    setIsMenuOpen((open) => !open);
  }

  function handleCloseMenu() {
    setIsMenuOpen(false);
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setIsMenuOpen(false);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  return (
    <>
      <style>{`#ws-header { position: sticky; top: 0; z-index: 40; }`}</style>
      <header className="border-b border-white/10 bg-brand-bg/95 font-brand-primary backdrop-blur">
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-brand-primary focus:px-4 focus:py-2 focus:text-brand-bg"
        >
          Skip to content
        </a>
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="/"
            aria-label={`${SITE_NAME} home`}
            className={`flex min-h-11 items-center gap-2.5 text-brand-text no-underline ${FOCUS}`}
          >
            <img
              src="/assets/logo.svg"
              alt=""
              width={28}
              height={28}
              className="size-7 rounded-md"
              aria-hidden="true"
            />
            <span className="text-base font-medium tracking-[-0.03em] sm:text-lg">
              {SITE_NAME}
            </span>
          </a>

          <nav
            className="hidden items-center gap-6 md:flex"
            aria-label="Primary"
          >
            {NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className={`cursor-pointer text-sm text-white/65 no-underline transition-colors hover:text-brand-text ${FOCUS}`}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <a
              href={GITHUB_URL}
              aria-label="GitHub repository"
              className={`inline-flex size-11 items-center justify-center rounded-md border border-white/15 text-white/70 no-underline transition-colors hover:border-brand-primary/60 hover:text-brand-text ${FOCUS}`}
            >
              <Github className="size-5" aria-hidden="true" />
            </a>
            <a
              href={DOWNLOAD_URL}
              className={`hidden min-h-11 items-center rounded-md bg-brand-primary px-4 text-sm font-medium text-brand-bg no-underline transition-opacity hover:opacity-90 sm:inline-flex ${FOCUS}`}
            >
              Download
            </a>
            <button
              type="button"
              className={`inline-flex size-11 items-center justify-center rounded-md border border-white/15 text-brand-text md:hidden ${FOCUS}`}
              aria-label={isMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={isMenuOpen}
              onClick={handleToggleMenu}
            >
              {isMenuOpen ? (
                <X className="size-5" aria-hidden="true" />
              ) : (
                <Menu className="size-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {isMenuOpen && (
          <nav
            className="border-t border-white/10 px-4 py-4 md:hidden"
            aria-label="Mobile"
          >
            <ul className="flex flex-col gap-2">
              {NAV_ITEMS.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    onClick={handleCloseMenu}
                    className={`block rounded-md px-3 py-3 text-brand-text no-underline hover:bg-white/5 ${FOCUS}`}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
              <li>
                <a
                  href={DOWNLOAD_URL}
                  onClick={handleCloseMenu}
                  className={`mt-1 flex min-h-11 items-center justify-center rounded-md bg-brand-primary px-3 text-sm font-medium text-brand-bg no-underline hover:opacity-90 ${FOCUS}`}
                >
                  Download
                </a>
              </li>
            </ul>
          </nav>
        )}
      </header>
    </>
  );
}
