import { useEffect, useMemo, useState } from "react";
import { BookOpen, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { getAuthIdToken } from "../lib/firebase";
import type { LearnedMemory, MemoryCategory } from "../types";

interface KnowledgeModalProps {
  open: boolean;
  memories: LearnedMemory[];
  onClose: () => void;
  onAddMemory: (
    category: MemoryCategory,
    topic: string,
    content: string,
    source: "manual" | "auto"
  ) => Promise<void>;
  onDeleteMemory: (id: string) => Promise<void>;
  onToast: (message: string, isError?: boolean) => void;
}

const CATEGORIES: Array<{ id: "all" | MemoryCategory; label: string }> = [
  { id: "all", label: "All" },
  { id: "programming", label: "Programming" },
  { id: "fact", label: "Facts" },
  { id: "concept", label: "Concepts" },
  { id: "preference", label: "Preferences" },
  { id: "rule", label: "Rules" },
];

export function KnowledgeModal({
  open,
  memories,
  onClose,
  onAddMemory,
  onDeleteMemory,
  onToast,
}: KnowledgeModalProps) {
  const [filter, setFilter] = useState<"all" | MemoryCategory>("all");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"browse" | "teach" | "distill">("browse");

  const [category, setCategory] = useState<MemoryCategory>("programming");
  const [topic, setTopic] = useState("");
  const [content, setContent] = useState("");
  const [rawNotes, setRawNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return memories.filter((m) => {
      if (filter !== "all" && m.category !== filter) return false;
      if (!q) return true;
      return (
        m.topic.toLowerCase().includes(q) ||
        m.content.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [memories, filter, query]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleTeachSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !content.trim()) {
      onToast("Please enter both a topic and what BuRo3 should learn.", true);
      return;
    }
    setBusy(true);
    try {
      await onAddMemory(category, topic.trim(), content.trim(), "manual");
      setTopic("");
      setContent("");
      setTab("browse");
      onToast("Added to BuRo3's persistent knowledge.");
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Could not save memory.",
        true
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDistill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawNotes.trim()) {
      onToast("Paste notes, docs, or code conventions first.", true);
      return;
    }
    setBusy(true);
    try {
      const idToken = await getAuthIdToken();
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch("/api/memories/distill", {
        method: "POST",
        headers,
        body: JSON.stringify({ rawText: rawNotes }),
      });
      const rawTextBody = await res.text();
      let data: {
        memories?: Array<{
          category: MemoryCategory;
          topic: string;
          content: string;
        }>;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawTextBody);
      } catch {
        data = {
          error: /<!doctype|<html/i.test(rawTextBody)
            ? `Distill service temporarily unavailable (HTTP ${res.status}).`
            : rawTextBody.slice(0, 200) || "Failed to distill notes.",
        };
      }
      if (!res.ok) {
        throw new Error(data.error || "Failed to distill notes.");
      }
      const extracted = data.memories || [];
      if (extracted.length === 0) {
        onToast("No reusable knowledge entries could be extracted.", true);
        return;
      }
      for (const item of extracted) {
        await onAddMemory(item.category, item.topic, item.content, "manual");
      }
      setRawNotes("");
      setTab("browse");
      onToast(`BuRo3 learned ${extracted.length} new knowledge entries.`);
    } catch (err) {
      onToast(
        err instanceof Error ? err.message : "Failed to distill notes.",
        true
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="knowledge-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#99a0ff]/20 bg-[#0d1124] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#99a0ff]/12 px-6 py-4">
          <div className="flex items-center gap-3">
            <BookOpen className="h-5 w-5 text-[#79e4ff]" />
            <div>
              <h2
                id="knowledge-title"
                className="font-display text-lg font-bold text-white"
              >
                Knowledge & Memory
              </h2>
              <p className="text-xs text-[#a6a8c4]">
                Everything you teach BuRo3 is remembered and applied across conversations.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Knowledge & Memory"
            className="rounded-lg p-2 text-[#a6a8c4] transition-colors hover:bg-[#99a0ff]/12 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#99a0ff]/12 bg-[#0a0d1c] px-6 py-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#131833] p-1">
            <button
              type="button"
              onClick={() => setTab("browse")}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === "browse"
                  ? "bg-[#262d57] text-white"
                  : "text-[#a6a8c4] hover:text-white"
              }`}
            >
              Learned ({memories.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("teach")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === "teach"
                  ? "bg-[#262d57] text-white"
                  : "text-[#a6a8c4] hover:text-white"
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Teach Fact</span>
            </button>
            <button
              type="button"
              onClick={() => setTab("distill")}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === "distill"
                  ? "bg-[#262d57] text-white"
                  : "text-[#a6a8c4] hover:text-white"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-[#79e4ff]" />
              <span>Distill Notes</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {tab === "browse" && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#777b9f]" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search learned topics, rules, or programming patterns..."
                    className="w-full rounded-xl border border-[#99a0ff]/18 bg-[#12162e] py-2 pl-9 pr-3 text-sm text-white placeholder-[#777b9f]"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#12162e] p-1">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setFilter(c.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        filter === c.id
                          ? "bg-[#2b3161] text-white"
                          : "text-[#a6a8c4] hover:text-white"
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {filtered.length === 0 ? (
                <div className="rounded-xl border border-[#99a0ff]/12 bg-[#11152b] px-6 py-10 text-center">
                  <p className="text-sm font-medium text-[#e5e3fa]">
                    {memories.length === 0
                      ? "BuRo3 hasn't stored any custom memories yet."
                      : "No memories match your filter."}
                  </p>
                  <p className="mt-1.5 text-xs text-[#8f93b6]">
                    Tell BuRo3 "remember that..." in chat, or click Teach Fact or Distill Notes above.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[#99a0ff]/12 rounded-xl border border-[#99a0ff]/15 bg-[#10142a]">
                  {filtered.map((mem) => (
                    <div
                      key={mem.id}
                      className="flex items-start justify-between gap-4 px-4 py-3.5 transition-colors hover:bg-[#161b36]"
                    >
                      <div className="min-w-0 flex-1">
                        <h3 className="text-sm font-semibold text-white">
                          {mem.topic}
                        </h3>
                        <p className="mt-1 text-sm leading-relaxed text-[#cfd1ea]">
                          {mem.content}
                        </p>
                        <div className="mt-1.5 flex items-center gap-2 text-xs text-[#868ab0]">
                          <span className="capitalize">{mem.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {mem.source === "auto"
                              ? "Learned from chat"
                              : "Added manually"}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {new Date(mem.updatedAt).toLocaleDateString()}
                          </span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteMemory(mem.id)}
                        title="Forget memory"
                        aria-label={`Delete memory ${mem.topic}`}
                        className="rounded-lg p-2 text-[#8f93b6] transition-colors hover:bg-red-500/15 hover:text-red-300 shrink-0"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === "teach" && (
            <form onSubmit={handleTeachSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#c5c7e2]">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as MemoryCategory)
                    }
                    className="w-full rounded-xl border border-[#99a0ff]/20 bg-[#12162e] px-3.5 py-2.5 text-sm text-white"
                  >
                    <option value="programming">Programming</option>
                    <option value="fact">Fact</option>
                    <option value="concept">Concept</option>
                    <option value="preference">Preference</option>
                    <option value="rule">Rule</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-[#c5c7e2]">
                    Topic Title
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. TypeScript Error Handling"
                    className="w-full rounded-xl border border-[#99a0ff]/20 bg-[#12162e] px-3.5 py-2.5 text-sm text-white placeholder-[#777b9f]"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#c5c7e2]">
                  What should BuRo3 know and apply?
                </label>
                <textarea
                  rows={4}
                  maxLength={2000}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="e.g. Always prefer strict TypeScript interfaces, Zod validation, and functional React components with clean error handling."
                  className="w-full rounded-xl border border-[#99a0ff]/20 bg-[#12162e] p-3.5 text-sm text-white placeholder-[#777b9f]"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setTab("browse")}
                  className="rounded-xl border border-[#99a0ff]/20 px-4 py-2 text-sm text-[#c5c7e2] hover:bg-[#99a0ff]/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl border border-[#a68bff]/35 bg-gradient-to-br from-[#6248b5] to-[#2c537e] px-5 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
                >
                  {busy ? "Saving..." : "Save to Memory"}
                </button>
              </div>
            </form>
          )}

          {tab === "distill" && (
            <form onSubmit={handleDistill} className="space-y-4">
              <p className="text-sm text-[#c5c7e2]">
                Paste project documentation, coding guidelines, study notes, or personal background. BuRo3 will read, understand, and distill key concepts into structured persistent memories.
              </p>
              <textarea
                rows={7}
                maxLength={12000}
                value={rawNotes}
                onChange={(e) => setRawNotes(e.target.value)}
                placeholder="Paste architecture notes, preferred stack, textbook excerpts, or custom rules..."
                className="w-full rounded-xl border border-[#99a0ff]/20 bg-[#12162e] p-3.5 text-sm text-white placeholder-[#777b9f]"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setTab("browse")}
                  className="rounded-xl border border-[#99a0ff]/20 px-4 py-2 text-sm text-[#c5c7e2] hover:bg-[#99a0ff]/10"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#a68bff]/35 bg-gradient-to-br from-[#6248b5] to-[#2c537e] px-5 py-2 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4 text-[#79e4ff]" />
                  <span>{busy ? "Distilling..." : "Distill & Learn"}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
