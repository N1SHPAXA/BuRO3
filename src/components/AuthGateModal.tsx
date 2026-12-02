import { ArrowRight, Check, Gift, ShieldCheck } from "lucide-react";
import { DragonEmblem } from "./DragonEmblem";
import { GalacticAstrolabe } from "./GalacticBackdrop";

interface AuthGateModalProps {
  open: boolean;
  loading: boolean;
  errorMessage: string | null;
  onSignInGoogle: () => Promise<void>;
  onContinueLocal: () => void;
}

const SPECIALIST_ROSTER = [
  {
    name: "BuX-1 SULAV",
    role: "Visuals, Shaders & 60fps Video Studio",
    accent: "text-[#79e4ff]",
  },
  {
    name: "BuX-1 KHALI",
    role: "Full-Stack Code, Apps, Games & AI",
    accent: "text-[#7df7c6]",
  },
  {
    name: "BuX-1 ARPIT",
    role: "Frontier Mathematics, Logic & Proofs",
    accent: "text-[#a98bff]",
  },
  {
    name: "BuX-1 BONISH",
    role: "Sharp Companion & Everyday Strategy",
    accent: "text-[#ff9ec7]",
  },
  {
    name: "BuX-1 UDAY",
    role: "Universal Flagship Polymath",
    accent: "text-[#f2eaff]",
  },
];

export function AuthGateModal({
  open,
  loading,
  errorMessage,
  onSignInGoogle,
  onContinueLocal,
}: AuthGateModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-[#03050e]/94 backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-gate-title"
    >
      {/* Atmospheric radial lighting */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -left-24 -top-24 h-[460px] w-[460px] rounded-full bg-[#7857ff]/18 blur-[120px]" />
        <div className="absolute -bottom-24 -right-24 h-[460px] w-[460px] rounded-full bg-[#4bd5ff]/16 blur-[120px]" />
      </div>

      <div className="relative mx-auto flex min-h-full max-w-5xl items-center px-5 py-8 sm:px-8 sm:py-12">
        <div className="grid w-full items-stretch gap-8 lg:grid-cols-[1.15fr_0.95fr] lg:gap-10">
          {/* Left Charismatic Brand & Specialist Showcase */}
          <div className="flex flex-col justify-between py-2">
            <div>
              <div className="flex items-center gap-4">
                <GalacticAstrolabe>
                  <DragonEmblem className="h-14 w-14 drop-shadow-[0_0_24px_rgba(121,228,255,0.5)]" />
                </GalacticAstrolabe>
                <div>
                  <div className="font-display text-3xl font-extrabold tracking-tight text-white">
                    BuRo
                    <span className="bg-gradient-to-br from-[#f2eaff] via-[#bca2ff] to-[#6fe5ff] bg-clip-text text-transparent">
                      3
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#9ea6c9]">
                    By NepeX · Created by Mr. Nishpaxa Neupane
                  </div>
                </div>
              </div>

              <h1
                id="auth-gate-title"
                className="mt-7 font-display text-3xl font-bold leading-[1.12] tracking-tight text-[#f6f8ff] sm:text-5xl [text-wrap:balance]"
              >
                Five specialist engines, engineered beyond limits.
              </h1>

              <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#a8b1d4] sm:text-base">
                From WebGL shaders, 60fps video studios, and playable games to formal proofs and polymath research—experience BuRo3 with persistent memory and cloud sync.
              </p>
            </div>

            <div className="mt-8 border-t border-white/10 pt-5">
              <div className="mb-3 text-xs font-semibold text-[#8c95ba]">
                Included Specialist Lineup
              </div>
              <div className="divide-y divide-white/8">
                {SPECIALIST_ROSTER.map((item) => (
                  <div
                    key={item.name}
                    className="flex items-center justify-between gap-4 py-2.5 text-xs sm:text-[13px]"
                  >
                    <span className={`font-semibold whitespace-nowrap ${item.accent}`}>
                      {item.name}
                    </span>
                    <span className="truncate text-right text-[#b6bee0]">
                      {item.role}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Charismatic Login Portal with 351 Token Reward */}
          <div className="flex flex-col justify-between rounded-2xl border border-[#79e4ff]/24 bg-[#070b1a]/92 p-7 shadow-[0_24px_80px_rgba(0,0,0,0.65)] sm:p-9">
            <div>
              <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-5">
                <div>
                  <div className="text-xs font-semibold text-[#79e4ff]">
                    Welcome Access
                  </div>
                  <h2 className="mt-1 font-display text-2xl font-bold text-white">
                    Sign in to BuRo3
                  </h2>
                </div>
                <div className="text-right">
                  <div className="font-mono text-3xl font-extrabold text-[#7df7c6] tabular-nums">
                    +351
                  </div>
                  <div className="text-[11px] font-medium text-[#9ea6c9]">
                    Free Tokens
                  </div>
                </div>
              </div>

              {/* Reward Callout */}
              <div className="mt-5 rounded-xl border border-[#7df7c6]/28 bg-[#0b1b24]/75 p-4">
                <div className="flex items-start gap-3">
                  <Gift className="mt-0.5 h-5 w-5 shrink-0 text-[#7df7c6]" />
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Claim 351 Free Tokens on Sign In or Sign Up
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#b2d3cf]">
                      Sign in with Google to instantly unlock{" "}
                      <span className="font-mono font-semibold text-[#7df7c6] tabular-nums">
                        351
                      </span>{" "}
                      free tokens for BuX-1 SULAV and BuX-1 KHALI, plus automatic cloud chat & memory sync.
                    </p>
                  </div>
                </div>
              </div>

              <ul className="mt-5 space-y-2.5 text-xs text-[#c5cce8]">
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#79e4ff]" />
                  <span>
                    <strong className="text-white">351 bonus tokens</strong> credited automatically to your wallet
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-[#79e4ff]" />
                  <span>
                    <strong className="text-white">10 free daily rounds</strong> on SULAV & KHALI + unlimited ARPIT, BONISH & UDAY
                  </span>
                </li>
                <li className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#79e4ff]" />
                  <span>
                    Encrypted Google Cloud Firestore sync for chats, learned facts & wallet
                  </span>
                </li>
              </ul>

              {errorMessage && (
                <div className="mt-5 rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-3 text-left text-xs leading-relaxed text-red-200">
                  {errorMessage}
                </div>
              )}
            </div>

            <div className="mt-7 space-y-3">
              <button
                type="button"
                disabled={loading}
                onClick={onSignInGoogle}
                className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-white/25 bg-gradient-to-r from-[#d8c4ff] via-[#8b7cff] to-[#65dcff] px-5 py-3 text-sm font-bold text-[#090d1f] shadow-[0_10px_30px_rgba(121,228,255,0.28)] transition hover:brightness-105 disabled:opacity-60 whitespace-nowrap"
              >
                <svg
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12S6.7 21.6 12 21.6c6.9 0 9.6-4.8 9.6-7.3 0-.5-.1-.9-.1-1.3H12z"
                  />
                </svg>
                <span>
                  {loading
                    ? "Signing in..."
                    : "Continue with Google · Get 351 Tokens"}
                </span>
                {!loading && <ArrowRight className="h-4 w-4 shrink-0" />}
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={onContinueLocal}
                className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/14 bg-white/[0.03] px-4 py-2.5 text-xs font-medium text-[#b9c1e0] transition hover:border-white/28 hover:bg-white/[0.07] hover:text-white whitespace-nowrap"
              >
                Continue without Sign In (0 bonus tokens)
              </button>

              <p className="pt-1 text-center text-[11px] leading-relaxed text-[#7e87ab]">
                Without signing in, conversations stay in local browser storage and the 351-token welcome reward stays unclaimed until you sign in.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
