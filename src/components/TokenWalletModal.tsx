import { useEffect, useMemo, useState } from "react";
import { Coins, Sparkles, X } from "lucide-react";
import type { WalletQuotaState } from "../types";
import { DAILY_FREE_LIMIT } from "../lib/storage";

interface TokenPack {
  id: string;
  tokens: number;
  npr: number;
  label: string;
}

const TOKEN_PACKS: TokenPack[] = [
  { id: "pack_100", npr: 100, tokens: 10, label: "Starter Pack" },
  { id: "pack_250", npr: 250, tokens: 29, label: "Plus Pack" },
  { id: "pack_550", npr: 550, tokens: 67, label: "Builder Pack" },
  { id: "pack_1100", npr: 1100, tokens: 140, label: "Pro Pack" },
  { id: "pack_2500", npr: 2500, tokens: 330, label: "Studio Pack" },
  { id: "pack_5000", npr: 5000, tokens: 700, label: "Max Pack" },
];

const MAX_DIRECT_NPR = 5000;
const MIN_DIRECT_NPR = 100;

function computeTokensForNpr(npr: number): number {
  const clamped = Math.max(MIN_DIRECT_NPR, Math.min(MAX_DIRECT_NPR, Math.round(npr)));
  const exact = TOKEN_PACKS.find((p) => p.npr === clamped);
  if (exact) return exact.tokens;

  for (let i = 0; i < TOKEN_PACKS.length - 1; i++) {
    const lo = TOKEN_PACKS[i];
    const hi = TOKEN_PACKS[i + 1];
    if (clamped >= lo.npr && clamped <= hi.npr) {
      const ratio = (clamped - lo.npr) / (hi.npr - lo.npr);
      return Math.round(lo.tokens + ratio * (hi.tokens - lo.tokens));
    }
  }
  return Math.round((clamped / 100) * 10);
}

interface TokenWalletModalProps {
  open: boolean;
  wallet: WalletQuotaState;
  isGuest?: boolean;
  authLoading?: boolean;
  limitNotice?: string | null;
  onClose: () => void;
  onBuyPack: (tokens: number, npr: number) => Promise<void>;
  onSignInGoogle?: () => Promise<void>;
}

export function TokenWalletModal({
  open,
  wallet,
  isGuest = false,
  authLoading = false,
  limitNotice,
  onClose,
  onBuyPack,
  onSignInGoogle,
}: TokenWalletModalProps) {
  const [buyingId, setBuyingId] = useState<string | null>(null);
  const [customNprInput, setCustomNprInput] = useState("1000");

  const parsedCustomNpr = useMemo(() => {
    const val = Number(customNprInput);
    if (!Number.isFinite(val)) return 0;
    return Math.floor(val);
  }, [customNprInput]);

  const customValid =
    parsedCustomNpr >= MIN_DIRECT_NPR && parsedCustomNpr <= MAX_DIRECT_NPR;

  const customTokens = useMemo(
    () => (customValid ? computeTokensForNpr(parsedCustomNpr) : 0),
    [customValid, parsedCustomNpr]
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const sulavLeft = Math.max(0, DAILY_FREE_LIMIT - wallet.sulavUsedToday);
  const khaliLeft = Math.max(0, DAILY_FREE_LIMIT - wallet.khaliUsedToday);

  const handleBuy = async (pack: TokenPack) => {
    setBuyingId(pack.id);
    try {
      await onBuyPack(pack.tokens, pack.npr);
    } finally {
      setBuyingId(null);
    }
  };

  const handleDirectBuy = async () => {
    if (!customValid || buyingId !== null) return;
    setBuyingId("direct_custom");
    try {
      await onBuyPack(customTokens, parsedCustomNpr);
    } finally {
      setBuyingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#79e4ff]/20 bg-[#080c1b] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#79e4ff]/12 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Coins className="h-5 w-5 text-[#79e4ff]" />
            <div>
              <h2
                id="wallet-modal-title"
                className="font-display text-lg font-bold text-white"
              >
                BuRo3 Token Wallet
              </h2>
              <p className="text-xs text-[#9ea6c9]">
                Starts at Nrp. 100 = 10 Tokens · Direct purchase up to Nrp. 5,000
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close token wallet"
            className="rounded-lg p-2 text-[#9ea6c9] transition-colors hover:bg-white/6 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto p-6">
          {limitNotice && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs leading-relaxed text-amber-100">
              {limitNotice}
            </div>
          )}

          {isGuest && onSignInGoogle && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#7df7c6]/30 bg-[#0b1b24]/80 px-4 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[#7df7c6]">
                  +351 Free Welcome Tokens Available
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-[#b2d3cf]">
                  Sign in with Google to claim 351 free tokens immediately and sync your wallet across workspace and online web.
                </p>
              </div>
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignInGoogle}
                className="rounded-lg border border-white/25 bg-gradient-to-r from-[#d8c4ff] via-[#8b7cff] to-[#65dcff] px-3.5 py-2 text-xs font-bold text-[#090d1f] transition hover:brightness-105 disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {authLoading ? "Signing in..." : "Sign in · Get 351 Tokens"}
              </button>
            </div>
          )}

          {/* Wallet Balance & Daily Free Summary */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#79e4ff]/18 bg-[#0e152e] p-4">
              <div className="text-[11px] font-medium text-[#8d96be]">
                Token Balance
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-white tabular-nums">
                {wallet.tokenBalance.toLocaleString()}
              </div>
              <div className="mt-1 text-[11px] text-[#79e4ff]">
                1 token per paid round
              </div>
            </div>

            <div className="rounded-xl border border-[#79e4ff]/14 bg-[#0b1022] p-4">
              <div className="text-[11px] font-medium text-[#8d96be]">
                BuX-1 SULAV Today
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#79e4ff] tabular-nums">
                {sulavLeft}/{DAILY_FREE_LIMIT}
              </div>
              <div className="mt-1 text-[11px] text-[#8d96be]">
                free rounds left today
              </div>
            </div>

            <div className="rounded-xl border border-[#79e4ff]/14 bg-[#0b1022] p-4">
              <div className="text-[11px] font-medium text-[#8d96be]">
                BuX-1 KHALI Today
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#a98bff] tabular-nums">
                {khaliLeft}/{DAILY_FREE_LIMIT}
              </div>
              <div className="mt-1 text-[11px] text-[#8d96be]">
                free rounds left today
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2.5 border-y border-[#79e4ff]/10 py-3 text-xs leading-relaxed text-[#b2b9da]">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#79e4ff]" />
            <div>
              <span className="font-semibold text-white">
                ARPIT, BONISH, and UDAY are always free.
              </span>{" "}
              <span className="text-[#9ea6c9]">
                SULAV (Images & Video) and KHALI (Code, Apps & Games) include 10 free rounds each every day, then use 1 token per round.
              </span>
            </div>
          </div>

          {/* Token Packs */}
          <div>
            <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-[#c5cbe8]">
              <span>Buy Token Packs</span>
              <span className="font-mono text-[#79e4ff] tabular-nums">
                Nrp. 100 – Nrp. 5,000
              </span>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {TOKEN_PACKS.map((pack) => {
                const busy = buyingId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    disabled={buyingId !== null}
                    onClick={() => handleBuy(pack)}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#79e4ff]/18 bg-[#0b1022] px-4 py-3.5 text-left transition hover:border-[#79e4ff]/50 hover:bg-[#121a36] disabled:opacity-60"
                  >
                    <div>
                      <div className="text-sm font-bold text-white tabular-nums">
                        {pack.tokens.toLocaleString()} Tokens
                      </div>
                      <div className="text-[11px] text-[#8d96be]">
                        {pack.label}
                      </div>
                    </div>
                    <div className="shrink-0 rounded-lg border border-[#79e4ff]/30 bg-[#152248] px-3 py-1.5 font-mono text-xs font-semibold text-[#79e4ff] tabular-nums">
                      {busy ? "Adding..." : `Nrp. ${pack.npr.toLocaleString()}`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Direct Custom Purchase up to Nrp. 5,000 */}
          <div className="rounded-xl border border-[#79e4ff]/16 bg-[#0b1022] p-4">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#c5cbe8]">
              <span>Direct Purchase (Nrp. 100 – Nrp. 5,000)</span>
              {customValid && (
                <span className="font-mono text-[#7df7c6] tabular-nums">
                  = {customTokens.toLocaleString()} Tokens
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[160px]">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#8d96be]">
                  Nrp.
                </span>
                <input
                  type="number"
                  min={MIN_DIRECT_NPR}
                  max={MAX_DIRECT_NPR}
                  step={10}
                  value={customNprInput}
                  onChange={(e) => setCustomNprInput(e.target.value)}
                  aria-label="Direct purchase amount in Nrp"
                  className="w-full rounded-lg border border-[#79e4ff]/20 bg-[#080c1b] py-2 pl-12 pr-3 font-mono text-sm text-white outline-none focus:border-[#79e4ff]/55"
                />
              </div>
              <button
                type="button"
                disabled={!customValid || buyingId !== null}
                onClick={handleDirectBuy}
                className="rounded-lg border border-[#79e4ff]/35 bg-[#152248] px-4 py-2 text-xs font-semibold text-[#79e4ff] transition hover:border-[#79e4ff]/65 hover:bg-[#1b2c5c] disabled:opacity-50 whitespace-nowrap"
              >
                {buyingId === "direct_custom"
                  ? "Adding..."
                  : customValid
                  ? `Buy ${customTokens.toLocaleString()} Tokens`
                  : "Enter Nrp. 100–5,000"}
              </button>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-[#7f87ac]">
            Direct purchase adds tokens to your account immediately (Nrp. 100 = 10 Tokens, Nrp. 250 = 29 Tokens, Nrp. 550 = 67 Tokens, up to Nrp. 5,000 = 700 Tokens).
          </p>
        </div>
      </div>
    </div>
  );
}
