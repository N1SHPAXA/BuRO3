import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  distillMemoriesEngine,
  extractFriendlyGeminiError,
  runChatStream,
  synthesizeSpeechEngine,
  transcribeAndUnderstandVoiceEngine,
  validateAndPrepareChat,
  type ChatRequestBody,
} from "./server-engine.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const distDir = path.resolve(__dirname, "dist");
const distIndexPath = path.join(distDir, "index.html");
const isRunningUnderTsx =
  Boolean(process.env.TSX_VERSION) ||
  process.execArgv.some((a) => a.includes("tsx")) ||
  Boolean(process.env.npm_lifecycle_script?.includes("tsx"));

const isProduction =
  process.env.NODE_ENV === "production" ||
  (!isRunningUnderTsx && fs.existsSync(distIndexPath));

const envPort = Number(process.env.PORT);
const PORT =
  !isProduction && envPort === 8080
    ? 3000
    : envPort || 3000;

async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "25mb" }));
  app.use(
    (
      err: { status?: number; statusCode?: number; message?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (err) {
        const status = err.status || err.statusCode || 400;
        res
          .status(status >= 502 && status <= 504 ? 500 : status)
          .json({ error: err.message || "Invalid request payload." });
        return;
      }
      next();
    }
  );

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      runtime: "express",
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const body = req.body as ChatRequestBody;
      const prep = validateAndPrepareChat(body);
      if (!prep.ok) {
        res.status(prep.status).json(prep.payload);
        return;
      }

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      res.flushHeaders();

      let clientClosed = false;
      const reqAbort = new AbortController();
      res.on("close", () => {
        clientClosed = true;
        if (!res.writableEnded) {
          reqAbort.abort();
        }
      });

      const sendEvent = (payload: Record<string, unknown>) => {
        if (!clientClosed && !res.writableEnded) {
          res.write(`data: ${JSON.stringify(payload)}\n\n`);
        }
      };

      const keepaliveInterval = setInterval(() => {
        if (!clientClosed && !res.writableEnded) {
          res.write(": keepalive\n\n");
        }
      }, 4000);

      try {
        await runChatStream(
          prep.ctx,
          sendEvent,
          () => clientClosed,
          reqAbort.signal
        );
        if (!res.writableEnded) {
          res.end();
        }
      } finally {
        clearInterval(keepaliveInterval);
      }
    } catch (error) {
      const info = extractFriendlyGeminiError(error);
      if (!res.headersSent) {
        const safeStatus =
          info.status >= 502 && info.status <= 504 ? 500 : info.status || 500;
        res.status(safeStatus).json({ error: info.message });
      } else if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({ type: "error", error: info.message })}\n\n`
        );
        res.end();
      }
    }
  });

  app.post("/api/memories/distill", async (req, res) => {
    try {
      const { rawText } = req.body as { rawText?: string };
      if (!rawText || typeof rawText !== "string" || !rawText.trim()) {
        res
          .status(400)
          .json({ error: "Please provide notes or knowledge to distill." });
        return;
      }

      const memories = await distillMemoriesEngine(rawText);
      res.json({ memories });
    } catch (error) {
      const info = extractFriendlyGeminiError(error);
      console.error("[BuRo3 /api/memories/distill] Request failed:", info.status, info.message);
      const safeStatus =
        info.status >= 502 && info.status <= 504 ? 500 : info.status || 500;
      res.status(safeStatus).json({ error: info.message });
    }
  });

  app.post("/api/voice/understand", async (req, res) => {
    try {
      const { audioBase64, mimeType, hintTranscript } = req.body as {
        audioBase64?: string;
        mimeType?: string;
        hintTranscript?: string;
      };
      if (
        (!audioBase64 || typeof audioBase64 !== "string") &&
        (!hintTranscript || !hintTranscript.trim())
      ) {
        res.status(400).json({ error: "No voice audio provided." });
        return;
      }

      const result = await transcribeAndUnderstandVoiceEngine({
        audioBase64: audioBase64 || "",
        mimeType: mimeType || "audio/webm",
        hintTranscript,
      });
      res.json(result);
    } catch (error) {
      const info = extractFriendlyGeminiError(error);
      console.error("[BuRo3 /api/voice/understand] Failed:", info.status, info.message);
      const safeStatus =
        info.status >= 502 && info.status <= 504 ? 500 : info.status || 500;
      res.status(safeStatus).json({ error: info.message });
    }
  });

  app.post("/api/tts", async (req, res) => {
    try {
      const { text, voiceName, buxModel } = req.body as {
        text?: string;
        voiceName?: string;
        buxModel?: string;
      };
      if (!text || typeof text !== "string" || !text.trim()) {
        res.status(400).json({ error: "Text is required for voice synthesis." });
        return;
      }

      const result = await synthesizeSpeechEngine({
        text,
        voiceName,
        buxModel,
      });
      res.json(result);
    } catch (error) {
      const info = extractFriendlyGeminiError(error);
      console.error("[BuRo3 /api/tts] Failed:", info.status, info.message);
      const safeStatus =
        info.status >= 502 && info.status <= 504 ? 500 : info.status || 500;
      res.status(safeStatus).json({ error: info.message });
    }
  });

  app.all("/api/*", (_req, res) => {
    res.status(404).json({ error: "API route not found." });
  });

  if (isProduction) {
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".html")) {
            res.setHeader("Cache-Control", "no-store");
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
          }
        },
      })
    );
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.sendFile(distIndexPath);
    });
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(
      `BuRo3 server listening on http://0.0.0.0:${PORT} (${isProduction ? "production" : "development"})`
    );
  });
}

startServer();
