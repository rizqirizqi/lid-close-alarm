import { useEffect } from "react";
import { BrandFonts } from "../components/brand-fonts";
import { PRICING_HASH } from "../components/site";

/** Old /pricing URLs land here, then jump to the homepage pricing section. */
export default function Page() {
  useEffect(() => {
    window.location.replace(PRICING_HASH);
  }, []);

  return (
    <main id="content" className="font-brand-secondary text-brand-text">
      <BrandFonts />
      <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
        <p className="text-white/60">
          Pricing lives on the homepage.{" "}
          <a
            href={PRICING_HASH}
            className="text-brand-secondary no-underline hover:underline"
          >
            Continue
          </a>
          .
        </p>
      </section>
    </main>
  );
}
