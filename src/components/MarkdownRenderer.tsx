import { memo, useEffect, useState, type ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Maximize2,
  Minimize2,
  RotateCcw,
} from "lucide-react";

interface CodeBlockProps {
  language: string;
  code: string;
  isStreaming?: boolean;
}

function isInteractiveHtml(language: string, code: string): boolean {
  if (language === "svg") return true;
  if (language !== "html") return code.trim().startsWith("<svg");
  const trimmed = code.trim().toLowerCase();
  return (
    trimmed.startsWith("<!doctype") ||
    trimmed.startsWith("<html") ||
    trimmed.includes("<script") ||
    trimmed.includes("<canvas") ||
    trimmed.includes("<style") ||
    trimmed.includes("<body")
  );
}

function buildSandboxedDocument(language: string, code: string): string {
  if (language === "svg" || code.trim().startsWith("<svg")) {
    return `<!doctype html><html><head><style>html,body{margin:0;padding:16px;background:#070a18;color:#f4f6ff;display:flex;align-items:center;justify-content:center;min-height:100vh;box-sizing:border-box;}svg{max-width:100%;height:auto;}</style></head><body>${code}</body></html>`;
  }
  return code;
}

const CodeBlock = memo(function CodeBlock({
  language,
  code,
  isStreaming,
}: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const canPreview =
    language === "svg" ||
    language === "html" ||
    code.trim().startsWith("<svg");
  const autoPreviewEligible = isInteractiveHtml(language, code);
  const [userToggled, setUserToggled] = useState(false);
  const [showPreview, setShowPreview] = useState(
    !isStreaming && autoPreviewEligible
  );
  const [fullscreen, setFullscreen] = useState(false);
  const [runKey, setRunKey] = useState(0);

  // Auto-switch to Live Preview when streaming finishes on an app/game/SVG
  useEffect(() => {
    if (!isStreaming && !userToggled && autoPreviewEligible) {
      setShowPreview(true);
    }
  }, [isStreaming, userToggled, autoPreviewEligible]);

  // Close fullscreen with Escape
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownload = () => {
    const isSvg = language === "svg" || code.trim().startsWith("<svg");
    const ext = isSvg ? "svg" : language || "txt";
    const filename = isSvg
      ? "buro3-visual.svg"
      : language === "html"
      ? "buro3-app.html"
      : `buro3-snippet.${ext}`;
    const blob = new Blob([code], {
      type: isSvg ? "image/svg+xml" : "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const previewTitle =
    language === "svg" ? "SVG Studio" : language === "html" ? "Live App" : "Preview";

  const toolbar = (
    <div className="flex items-center justify-between border-b border-[#79e4ff]/14 bg-[#0d1328] px-3.5 py-2 text-xs text-[#a6a8c4]">
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[#79e4ff]">
          {canPreview && showPreview ? previewTitle : language || "code"}
        </span>
        {isStreaming && canPreview && (
          <span className="text-[11px] text-[#8d96ba]">· Building...</span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        {canPreview && !isStreaming && (
          <>
            <button
              type="button"
              onClick={() => {
                setUserToggled(true);
                setShowPreview((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium text-[#dce4ff] transition-colors hover:bg-[#79e4ff]/14 hover:text-white whitespace-nowrap shrink-0"
            >
              {showPreview ? (
                <>
                  <Code2 className="h-3.5 w-3.5 text-[#79e4ff]" />
                  <span>Code</span>
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5 text-[#79e4ff]" />
                  <span>Preview</span>
                </>
              )}
            </button>

            {showPreview && (
              <>
                <button
                  type="button"
                  onClick={() => setRunKey((k) => k + 1)}
                  title="Restart preview"
                  aria-label="Restart preview"
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#dce4ff] transition-colors hover:bg-[#79e4ff]/14 hover:text-white whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Restart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen((v) => !v)}
                  title={fullscreen ? "Exit fullscreen" : "Fullscreen studio"}
                  aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen studio"}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#dce4ff] transition-colors hover:bg-[#79e4ff]/14 hover:text-white whitespace-nowrap shrink-0"
                >
                  {fullscreen ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Close</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Expand</span>
                    </>
                  )}
                </button>
              </>
            )}
          </>
        )}

        {!isStreaming && (
          <button
            type="button"
            onClick={handleDownload}
            title="Download file"
            aria-label="Download file"
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[#d5d6f0] transition-colors hover:bg-[#79e4ff]/14 hover:text-white whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium text-[#d5d6f0] transition-colors hover:bg-[#79e4ff]/14 hover:text-white whitespace-nowrap shrink-0"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span className="text-emerald-300">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
    </div>
  );

  const iframeHeightClass =
    language === "svg" ? "h-88" : "h-[520px]";

  return (
    <>
      <div className="my-3 overflow-hidden rounded-xl border border-[#79e4ff]/18 bg-[#080c1b]">
        {toolbar}
        {showPreview && canPreview && !isStreaming ? (
          <div className="bg-[#060916]">
            <iframe
              key={runKey}
              title={`Sandboxed ${language || "HTML"} studio`}
              sandbox="allow-scripts allow-pointer-lock allow-downloads"
              srcDoc={buildSandboxedDocument(language, code)}
              className={`w-full border-0 bg-[#070a18] ${iframeHeightClass}`}
            />
          </div>
        ) : (
          <pre className="overflow-x-auto p-3.5 text-[13px] leading-relaxed text-[#e8e7fb]">
            <code className="font-mono">{code}</code>
          </pre>
        )}
      </div>

      {fullscreen && canPreview && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-[#03050d]/95 p-3 backdrop-blur-md sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-label="Live Studio Fullscreen"
        >
          <div className="flex flex-1 flex-col overflow-hidden rounded-2xl border border-[#79e4ff]/25 bg-[#070a18] shadow-2xl">
            {toolbar}
            <iframe
              key={`fs-${runKey}`}
              title={`Fullscreen ${language || "HTML"} studio`}
              sandbox="allow-scripts allow-pointer-lock allow-downloads"
              srcDoc={buildSandboxedDocument(language, code)}
              className="h-full w-full flex-1 border-0 bg-[#070a18]"
            />
          </div>
        </div>
      )}
    </>
  );
});

function isSafeHref(href?: string): boolean {
  if (!href) return false;
  try {
    const parsed = new URL(href, "https://example.com");
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

interface MarkdownRendererProps {
  content: string;
  isStreaming?: boolean;
}

export const MarkdownRenderer = memo(function MarkdownRenderer({
  content,
  isStreaming = false,
}: MarkdownRendererProps) {
  return (
    <div className="nepex-prose">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a({ href, children }) {
            if (!isSafeHref(href)) {
              return <span className="text-[#a6a8c4]">{children}</span>;
            }
            return (
              <a href={href} target="_blank" rel="noopener noreferrer">
                {children}
              </a>
            );
          },
          code(props) {
            const { className, children } = props as {
              className?: string;
              children?: ReactNode;
            };
            const match = /language-([a-zA-Z0-9_+-]+)/.exec(className || "");
            const raw = String(children ?? "").replace(/\n$/, "");
            const isBlock = Boolean(match) || raw.includes("\n");
            if (isBlock) {
              return (
                <CodeBlock
                  language={match?.[1]?.toLowerCase() || ""}
                  code={raw}
                  isStreaming={isStreaming}
                />
              );
            }
            return <code>{children}</code>;
          },
          pre({ children }) {
            return <>{children}</>;
          },
        }}
      >
        {content}
      </Markdown>
    </div>
  );
});
