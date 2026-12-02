import { useEffect, useMemo, useState } from "react";
import { MessageSquare, Search, X } from "lucide-react";
import type { ChatSession } from "../types";

interface SearchModalProps {
  open: boolean;
  chats: ChatSession[];
  onClose: () => void;
  onSelectChat: (chatId: string) => void;
}

export function SearchModal({
  open,
  chats,
  onClose,
  onSelectChat,
}: SearchModalProps) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chats.slice(0, 15);
    return chats.filter((chat) => {
      if (chat.title.toLowerCase().includes(q)) return true;
      return chat.messages.some((m) => m.content.toLowerCase().includes(q));
    });
  }, [chats, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 p-4 pt-20 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="search-chats-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#99a0ff]/22 bg-[#0d1124] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[#99a0ff]/12 px-4 py-3.5">
          <Search className="h-4 w-4 text-[#79e4ff] shrink-0" />
          <input
            id="search-chats-title"
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chat titles and loaded messages..."
            className="flex-1 bg-transparent text-sm text-white placeholder-[#777b9f] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="rounded-lg p-1.5 text-[#a6a8c4] hover:bg-[#99a0ff]/12 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[#8f93b6]">
              No matching conversations found.
            </div>
          ) : (
            results.map((chat) => {
              const matchedSnippet = chat.messages.find((m) =>
                query.trim()
                  ? m.content.toLowerCase().includes(query.trim().toLowerCase())
                  : true
              )?.content;
              const fallbackSnippet =
                chat.messageCount > 0
                  ? `${chat.messageCount} ${chat.messageCount === 1 ? "message" : "messages"}`
                  : undefined;
              const snippet = matchedSnippet || fallbackSnippet;
              return (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => {
                    onSelectChat(chat.id);
                    onClose();
                  }}
                  className="flex w-full items-start gap-3 rounded-xl px-3.5 py-2.5 text-left transition-colors hover:bg-[#1a1f40]"
                >
                  <MessageSquare className="mt-0.5 h-4 w-4 text-[#a98bff] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-white">
                      {chat.title}
                    </div>
                    {snippet && (
                      <div className="mt-0.5 truncate text-xs text-[#8f93b6]">
                        {snippet}
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] text-[#777b9f] tabular-nums shrink-0">
                    {new Date(chat.updatedAt).toLocaleDateString()}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
