import {
  distillMemoriesEngine,
  extractFriendlyGeminiError,
  runChatStream,
  synthesizeSpeechEngine,
  transcribeAndUnderstandVoiceEngine,
  validateAndPrepareChat,
  type ChatRequestBody,
} from "../../server-engine.ts";

function normalizeApiPath(rawUrl: string): string {
  try {
    const pathname = new URL(rawUrl).pathname;
    if (pathname.startsWith("/.netlify/functions/api")) {
      const stripped = pathname.slice("/.netlify/functions/api".length) || "/";
      return stripped.startsWith("/api/") || stripped === "/api"
        ? stripped
        : `/api${stripped.startsWith("/") ? stripped : `/${stripped}`}`;
    }
    return pathname;
  } catch {
    return "/";
  }
}

export default async function handler(req: Request): Promise<Response> {
  const apiPath = normalizeApiPath(req.url);
  const method = req.method.toUpperCase();

  if (apiPath === "/api/health" && method === "GET") {
    return Response.json({
      ok: true,
      runtime: "netlify",
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  }

  if (apiPath === "/api/chat" && method === "POST") {
    let body: ChatRequestBody;
    try {
      body = (await req.json()) as ChatRequestBody;
    } catch {
      return Response.json(
        { error: "Invalid JSON request payload." },
        { status: 400 }
      );
    }

    const prep = validateAndPrepareChat(body);
    if (!prep.ok) {
      return Response.json(prep.payload, { status: prep.status });
    }

    const encoder = new TextEncoder();
    let closed = false;
    let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
    const streamAbort = new AbortController();

    const cleanup = () => {
      closed = true;
      streamAbort.abort();
      if (keepaliveTimer) {
        clearInterval(keepaliveTimer);
        keepaliveTimer = null;
      }
    };

    if (req.signal) {
      req.signal.addEventListener("abort", cleanup, { once: true });
    }

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const sendRaw = (chunk: string) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(chunk));
          } catch {
            cleanup();
          }
        };

        const sendEvent = (payload: Record<string, unknown>) => {
          sendRaw(`data: ${JSON.stringify(payload)}\n\n`);
        };

        keepaliveTimer = setInterval(() => {
          sendRaw(": keepalive\n\n");
        }, 4000);

        try {
          await runChatStream(
            prep.ctx,
            sendEvent,
            () => closed,
            streamAbort.signal
          );
        } catch (err) {
          const info = extractFriendlyGeminiError(err);
          sendEvent({ type: "error", error: info.message });
        } finally {
          cleanup();
          try {
            controller.close();
          } catch {
            // Stream may already be closed
          }
        }
      },
      cancel() {
        cleanup();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  }

  if (apiPath === "/api/memories/distill" && method === "POST") {
    let body: { rawText?: string };
    try {
      body = (await req.json()) as { rawText?: string };
    } catch {
      return Response.json(
        { error: "Invalid JSON request payload." },
        { status: 400 }
      );
    }

    const rawText = body?.rawText;
    if (!rawText || typeof rawText !== "string" || !rawText.trim()) {
      return Response.json(
        { error: "Please provide notes or knowledge to distill." },
        { status: 400 }
      );
    }

    try {
      const memories = await distillMemoriesEngine(rawText);
      return Response.json({ memories });
    } catch (err) {
      const info = extractFriendlyGeminiError(err);
      console.error("[BuRo3 Netlify /api/memories/distill] Failed:", info.status, info.message);
      const safeStatus =
        info.status >= 502 && info.status <= 504 ? 500 : info.status || 500;
      return Response.json({ error: info.message }, { status: safeStatus });
    }
  }

  if (apiPath === "/api/voice/understand" && method === "POST") {
    let body: {
      audioBase64?: string;
      mimeType?: string;
      hintTranscript?: string;
    };
    try {
      body = (await req.json()) as {
        audioBase64?: string;
        mimeType?: string;
        hintTranscript?: string;
      };
    } catch {
      return Response.json(
        { error: "Invalid JSON request payload." },
        { status: 400 }
      );
    }

    if (
      (!body.audioBase64 || typeof body.audioBase64 !== "string") &&
      (!body.hintTranscript || !body.hintTranscript.trim())
    ) {
      return Response.json(
        { error: "No voice audio provided." },
        { status: 400 }
      );
    }

    try {
      const result = await transcribeAndUnderstandVoiceEngine({
        audioBase64: body.audioBase64 || "",
        mimeType: body.mimeType || "audio/webm",
        hintTranscript: body.hintTranscript,
      });
      return Response.json(result);
    } catch (err) {
      const info = extractFriendlyGeminiError(err);
      const safeStatus =
        info.status >= 502 && info.status <= 504 ? 500 : info.status || 500;
      return Response.json({ error: info.message }, { status: safeStatus });
    }
  }

  if (apiPath === "/api/tts" && method === "POST") {
    let body: { text?: string; voiceName?: string; buxModel?: string };
    try {
      body = (await req.json()) as {
        text?: string;
        voiceName?: string;
        buxModel?: string;
      };
    } catch {
      return Response.json(
        { error: "Invalid JSON request payload." },
        { status: 400 }
      );
    }

    if (!body.text || typeof body.text !== "string" || !body.text.trim()) {
      return Response.json(
        { error: "Text is required for voice synthesis." },
        { status: 400 }
      );
    }

    try {
      const result = await synthesizeSpeechEngine({
        text: body.text,
        voiceName: body.voiceName,
        buxModel: body.buxModel,
      });
      return Response.json(result);
    } catch (err) {
      const info = extractFriendlyGeminiError(err);
      const safeStatus =
        info.status >= 502 && info.status <= 504 ? 500 : info.status || 500;
      return Response.json({ error: info.message }, { status: safeStatus });
    }
  }

  return Response.json({ error: "API route not found." }, { status: 404 });
}
