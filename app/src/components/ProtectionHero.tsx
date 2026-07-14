import type { DaemonStatus } from "../types";

type HeroMode = "protected" | "alarming" | "unprotected" | "offline";

interface HeroConfig {
  mode: HeroMode;
  title: string;
  subtitle: string;
}

function getHeroConfig(state: DaemonStatus["state"] | undefined): HeroConfig {
  switch (state) {
    case "alarming":
      return { mode: "alarming", title: "ALARMING", subtitle: "Enter your password on the fullscreen overlay" };
    case "armed":
      return { mode: "protected", title: "PROTECTED", subtitle: "Lid close will trigger the alarm" };
    case "cooldown":
      return { mode: "protected", title: "PROTECTED", subtitle: "Cooldown — still armed" };
    case "disarmed":
      return { mode: "unprotected", title: "UNPROTECTED", subtitle: "Turn on protection to watch for lid close" };
    default:
      return { mode: "offline", title: "OFFLINE", subtitle: "Daemon not reachable" };
  }
}

function ShieldIcon({ mode }: { mode: HeroMode }) {
  const tone =
    mode === "protected"
      ? "text-indigo-300"
      : mode === "alarming"
        ? "text-red-300"
        : mode === "unprotected"
          ? "text-slate-500"
          : "text-slate-600";

  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={`h-20 w-20 drop-shadow-lg ${tone} ${
        mode === "protected"
          ? "hero-shield-bob"
          : mode === "alarming"
            ? "hero-shield-alarm"
            : ""
      }`}
    >
      <path
        fill="currentColor"
        d="M32 4 10 14v18c0 14.5 9.4 28 22 28s22-13.5 22-28V14L32 4zm0 6.2 14 7v14.8c0 10.6-6.6 20.4-14 22.6-7.4-2.2-14-12-14-22.6V17.2l14-7z"
      />
      {mode === "protected" && (
        <path
          fill="currentColor"
          className="hero-shield-check"
          d="M28.5 34.8 22 28.3l-2.8 2.8 9.3 9.3L45 23.8l-2.8-2.8-13.7 13.8z"
        />
      )}
      {mode === "alarming" && (
        <path fill="currentColor" d="M32 22a3 3 0 0 0-3 3v10a3 3 0 0 0 6 0V25a3 3 0 0 0-3-3zm-1 18h2v2h-2v-2z" />
      )}
    </svg>
  );
}

const heroSurface: Record<HeroMode, string> = {
  protected: "border-indigo-500/30 bg-gradient-to-b from-indigo-950/80 to-slate-950 hero-glow-protected",
  alarming: "border-red-500/40 bg-gradient-to-b from-red-950/80 to-slate-950 hero-glow-alarm",
  unprotected: "border-slate-700 bg-gradient-to-b from-slate-900/80 to-slate-950",
  offline: "border-slate-800 bg-gradient-to-b from-slate-900/50 to-slate-950",
};

const heroTitleTone: Record<HeroMode, string> = {
  protected: "text-indigo-100",
  alarming: "text-red-100 hero-text-alarm",
  unprotected: "text-slate-400",
  offline: "text-slate-500",
};

export function ProtectionHero({ status }: { status: DaemonStatus | null }) {
  const hero = getHeroConfig(status?.state);

  return (
    <div className="space-y-4">
      <div
        className={`relative overflow-hidden rounded-2xl border px-6 py-10 text-center ${heroSurface[hero.mode]}`}
        role="status"
        aria-live="polite"
        aria-label={`${hero.title}. ${hero.subtitle}`}
      >
        {hero.mode === "protected" && (
          <>
            <span className="hero-sparkle hero-sparkle-a" aria-hidden="true" />
            <span className="hero-sparkle hero-sparkle-b" aria-hidden="true" />
            <span className="hero-sparkle hero-sparkle-c" aria-hidden="true" />
          </>
        )}

        <div className="relative mx-auto flex max-w-sm flex-col items-center gap-3">
          <ShieldIcon mode={hero.mode} />
          <h2 className={`text-4xl font-bold tracking-[0.2em] sm:text-5xl ${heroTitleTone[hero.mode]}`}>
            {hero.title}
          </h2>
          <p className="text-sm text-slate-400">{hero.subtitle}</p>
        </div>
      </div>
    </div>
  );
}
