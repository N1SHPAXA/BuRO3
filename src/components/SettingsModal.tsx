import { useEffect, useState } from "react";
import { LogIn, LogOut, Settings2, X } from "lucide-react";
import {
  VOICE_OPTIONS,
  type AuthUserInfo,
  type ThinkingLevelMode,
  type UserSettings,
} from "../types";

interface SettingsModalProps {
  open: boolean;
  user: AuthUserInfo;
  settings: UserSettings;
  onClose: () => void;
  onSave: (next: UserSettings) => Promise<void>;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export function SettingsModal({
  open,
  user,
  settings,
  onClose,
  onSave,
  onSignInGoogle,
  onSignOut,
}: SettingsModalProps) {
  const [draft, setDraft] = useState<UserSettings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) setDraft(settings);
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(draft);
      onClose();
    } catch {
      // keep modal open if save fails
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#99a0ff]/20 bg-[#0d1124] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#99a0ff]/12 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Settings2 className="h-5 w-5 text-[#79e4ff]" />
            <h2 id="settings-title" className="font-display text-lg font-bold text-white">
              BuRo3 Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-lg p-2 text-[#a6a8c4] transition-colors hover:bg-[#99a0ff]/12 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 overflow-y-auto p-6">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-[#99a0ff]/14 bg-[#11152c] p-4">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">
                {user.displayName}
              </div>
              <div className="truncate text-xs text-[#9ea2c4]">
                {user.isGuest
                  ? "Local session (chats stored in this browser)"
                  : `${user.email} · Synced with Google Cloud`}
              </div>
            </div>
            {user.isGuest ? (
              <button
                type="button"
                onClick={onSignInGoogle}
                className="inline-flex items-center gap-2 rounded-xl border border-[#a68bff]/35 bg-[#1e2449] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#2a3161] whitespace-nowrap shrink-0"
              >
                <LogIn className="h-3.5 w-3.5 text-[#79e4ff]" />
                <span>Sign in with Google</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 rounded-xl border border-[#99a0ff]/20 px-3.5 py-2 text-xs font-medium text-[#d5d6f0] hover:bg-red-500/15 hover:text-red-200 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            )}
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#c5c7e2]">
              Default Reasoning Depth
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: "LOW", label: "Fast", desc: "Light & quick" },
                  { id: "HIGH", label: "Balanced", desc: "Smart default" },
                  { id: "XHIGH", label: "Deep", desc: "Ultimate depth" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({
                      ...d,
                      preferredThinkingLevel: opt.id as ThinkingLevelMode,
                    }))
                  }
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    draft.preferredThinkingLevel === opt.id
                      ? "border-[#a98bff]/60 bg-[#1e2347] text-white"
                      : "border-[#99a0ff]/14 bg-[#11152c] text-[#a6a8c4] hover:border-[#99a0ff]/30"
                  }`}
                >
                  <div className="text-xs font-semibold">{opt.label}</div>
                  <div className="mt-0.5 text-[11px] text-[#868ab0]">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#99a0ff]/14 bg-[#11152c] px-4 py-3">
              <div>
                <div className="text-sm font-medium text-white">
                  Autonomous Learning & Memory
                </div>
                <div className="text-xs text-[#8f93b6]">
                  Automatically save facts, rules, and preferences you teach in chat.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.autoLearn}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, autoLearn: e.target.checked }))
                }
                className="h-4 w-4 accent-[#a98bff]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#99a0ff]/14 bg-[#11152c] px-4 py-3">
              <div>
                <div className="text-sm font-medium text-white">
                  Live Google Search & URL Grounding
                </div>
                <div className="text-xs text-[#8f93b6]">
                  Verify recent facts, docs, and web links with cited sources.
                </div>
              </div>
              <input
                type="checkbox"
                checked={draft.enableSearch}
                onChange={(e) =>
                  setDraft((d) => ({ ...d, enableSearch: e.target.checked }))
                }
                className="h-4 w-4 accent-[#a98bff]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#99a0ff]/14 bg-[#11152c] px-4 py-3">
              <div>
                <div className="text-sm font-medium text-white">
                  Auto-Send Voice Recognition
                </div>
                <div className="text-xs text-[#8f93b6]">
                  Automatically send your spoken message after voice understanding completes.
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(draft.voiceAutoSend)}
                onChange={(e) =>
                  setDraft((d) => ({
                    ...d,
                    voiceAutoSend: e.target.checked,
                  }))
                }
                className="h-4 w-4 accent-[#79e4ff]"
              />
            </label>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#c5c7e2]">
              Sound Voice
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {VOICE_OPTIONS.map((v, idx) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() =>
                    setDraft((d) => ({ ...d, voiceName: v.id }))
                  }
                  className={`rounded-xl border px-2 py-2 text-center transition-colors ${
                    (draft.voiceName || "Kore") === v.id
                      ? "border-[#79e4ff]/65 bg-[#19264e] text-[#79e4ff]"
                      : "border-[#99a0ff]/14 bg-[#11152c] text-[#a6a8c4] hover:border-[#99a0ff]/35 hover:text-white"
                  }`}
                >
                  <div className="text-xs font-semibold">
                    {idx + 1}. {v.label}
                  </div>
                  <div className="mt-0.5 text-[10px] opacity-80">
                    {v.gender}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#c5c7e2]">
              Custom Instructions (Applied to every chat)
            </label>
            <textarea
              rows={4}
              maxLength={2000}
              value={draft.customSystemInstruction}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  customSystemInstruction: e.target.value,
                }))
              }
              placeholder="e.g. I am a full-stack developer using TypeScript and Python. Keep explanations concise and show complete runnable examples."
              className="w-full rounded-xl border border-[#99a0ff]/20 bg-[#12162e] p-3 text-sm text-white placeholder-[#777b9f]"
            />
          </div>

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#99a0ff]/20 px-4 py-2 text-sm text-[#c5c7e2] hover:bg-[#99a0ff]/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl border border-[#a68bff]/35 bg-gradient-to-br from-[#6248b5] to-[#2c537e] px-5 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save Settings"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
