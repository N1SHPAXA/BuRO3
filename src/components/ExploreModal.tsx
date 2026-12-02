import { useEffect } from "react";
import { Code2, Cpu, FlaskConical, Gamepad2, Layers, ShieldCheck, X } from "lucide-react";
import type { AssistantMode } from "../types";

export interface ModeDefinition {
  id: AssistantMode;
  title: string;
  subtitle: string;
  starterPrompt: string;
}

export const ASSISTANT_MODES: ModeDefinition[] = [
  {
    id: "general",
    title: "General Intelligence",
    subtitle: "Broad frontier reasoning across engineering, science, strategy, and everyday problem solving.",
    starterPrompt: "Help me architect and plan an ambitious new project from first principles.",
  },
  {
    id: "creative",
    title: "App, Game & Visual Studio",
    subtitle: "Build complete playable HTML5 games, interactive web apps, dashboards, and live SVG visuals.",
    starterPrompt:
      "Build a complete, playable, 60fps HTML5 galactic arcade space-dodger game in a single self-contained HTML file with keyboard and touch controls, score tracking, particle trails, and pause/restart.",
  },
  {
    id: "coding",
    title: "Software Engineer",
    subtitle: "Production TypeScript, Python, React, Rust, Node.js, algorithms, and deep debugging.",
    starterPrompt: "Write a production TypeScript sliding-window rate limiter with strict types and edge-case tests.",
  },
  {
    id: "architect",
    title: "Systems Architect",
    subtitle: "Distributed consensus, databases, API design, latency budgets, and scalable infrastructure.",
    starterPrompt: "Design a real-time collaborative workspace backend and analyze consistency trade-offs.",
  },
  {
    id: "science",
    title: "Science & Exact Math",
    subtitle: "First-principles physics, calculus, chemistry, and verified numerical computation.",
    starterPrompt: "Derive orbital and escape velocity from gravitational potential energy and calculate them for Earth and Mars.",
  },
  {
    id: "security",
    title: "Security Reviewer",
    subtitle: "Threat modeling, auth/authz audits, injection defense, and hardened remediations.",
    starterPrompt: "Audit a Node/Express authentication flow for subtle vulnerabilities and provide a hardened version.",
  },
];

function ModeIcon({ id }: { id: AssistantMode }) {
  const cls = "h-4 w-4 text-[#79e4ff]";
  switch (id) {
    case "coding":
      return <Code2 className={cls} />;
    case "architect":
      return <Layers className={cls} />;
    case "science":
      return <FlaskConical className={cls} />;
    case "creative":
      return <Gamepad2 className={cls} />;
    case "security":
      return <ShieldCheck className={cls} />;
    default:
      return <Cpu className={cls} />;
  }
}

interface ExploreModalProps {
  open: boolean;
  currentMode: AssistantMode;
  onClose: () => void;
  onSelectMode: (mode: AssistantMode, starterPrompt?: string) => void;
}

export function ExploreModal({
  open,
  currentMode,
  onClose,
  onSelectMode,
}: ExploreModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="explore-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#79e4ff]/20 bg-[#080c1b] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#79e4ff]/12 px-6 py-4">
          <div>
            <h2 id="explore-title" className="font-display text-lg font-bold text-white">
              Modes
            </h2>
            <p className="text-xs text-[#9ea6c9]">
              Choose how BuRo3 focuses its reasoning.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Modes"
            className="rounded-lg p-2 text-[#9ea6c9] transition-colors hover:bg-white/6 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-3 overflow-y-auto p-6 sm:grid-cols-2">
          {ASSISTANT_MODES.map((m) => {
            const active = m.id === currentMode;
            return (
              <div
                key={m.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  active
                    ? "border-[#79e4ff]/45 bg-[#101836]"
                    : "border-[#79e4ff]/12 bg-[#0c1124] hover:border-[#79e4ff]/30"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ModeIcon id={m.id} />
                      <h3 className="font-display text-sm font-semibold text-white">
                        {m.title}
                      </h3>
                    </div>
                    {active && (
                      <span className="text-xs font-medium text-[#79e4ff]">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#9ea6c9]">
                    {m.subtitle}
                  </p>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMode(m.id);
                      onClose();
                    }}
                    className="rounded-lg border border-[#79e4ff]/20 px-3 py-1.5 text-xs font-medium text-[#e4e8ff] transition-colors hover:bg-[#79e4ff]/12 whitespace-nowrap shrink-0"
                  >
                    Select
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMode(m.id, m.starterPrompt);
                      onClose();
                    }}
                    className="rounded-lg bg-[#162044] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#1f2c5c] whitespace-nowrap shrink-0"
                  >
                    Try example
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
