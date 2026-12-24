import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isProd = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 3000;

// Audio transcription and TTS require v1beta on @google/genai.
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const VOICE_CLIPS: Record<string, { text: string; style: string; voice: string }> = {
  dest_xosh: {
    text: "دەست خۆش!",
    style: "Warm, cheerful, energetic Sorani Kurdish arcade voice clearly saying Dest Xosh to celebrate a correct tap",
    voice: "Puck",
  },
  dest_xosh_bravo: {
    text: "ئافەرین! دەست خۆش!",
    style: "Joyful, enthusiastic Sorani Kurdish voice celebrating a streak, clear bright pronunciation",
    voice: "Puck",
  },
  dest_xosh_biji: {
    text: "بژی! دەست خۆش!",
    style: "Excited, triumphant Sorani Kurdish voice celebrating a bonus catch, warm and punchy",
    voice: "Puck",
  },
  dest_xosh_zor: {
    text: "زۆر باشە! دەست خۆش!",
    style: "Upbeat, proud Sorani Kurdish voice cheering on a player",
    voice: "Puck",
  },
  dest_xosh_round: {
    text: "دەست خۆش! زۆر نایاب بوو!",
    style: "Celebratory Sorani Kurdish voice announcing a round victory cheerfully",
    voice: "Puck",
  },
  wrong_try: {
    text: "هەڵە بوو، دووبارە!",
    style: "Friendly, gentle, encouraging Sorani Kurdish voice urging the player to try again",
    voice: "Puck",
  },
};

const wavCache = new Map<string, Buffer>();
const inFlight = new Map<string, Promise<Buffer>>();

async function synthesizeClip(clipId: string): Promise<Buffer> {
  const cached = wavCache.get(clipId);
  if (cached) {
    return cached;
  }

  const pending = inFlight.get(clipId);
  if (pending) {
    return pending;
  }

  const clip = VOICE_CLIPS[clipId];
  const promise = (async () => {
    const interaction = await audioAi.interactions.create({
      model: "gemini-3.8-flash-lite-tts",
      input: [
        {
          type: "text",
          text: clip.text,
          annotations: [
            {
              type: "speech_metadata",
              style: clip.style,
            },
          ],
        },
      ],
      response_format: { type: "audio" },
      generation_config: {
        speech_config: [
          {
            voice: clip.voice,
          },
        ],
      },
      store: false,
    });

    const audioData = interaction.output_audio?.data;
    if (!audioData) {
      throw new Error("TTS response did not include audio data.");
    }

    const wavBuffer = Buffer.from(audioData, "base64");
    wavCache.set(clipId, wavBuffer);
    return wavBuffer;
  })();

  inFlight.set(clipId, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(clipId);
  }
}

async function startServer() {
  const app = express();
  app.disable("x-powered-by");

  app.get("/api/voice/manifest", (_req, res) => {
    res.json({
      clips: Object.keys(VOICE_CLIPS).map((id) => ({
        id,
        text: VOICE_CLIPS[id].text,
        cached: wavCache.has(id),
      })),
    });
  });

  app.get("/api/voice/:clipId", async (req, res) => {
    const rawId = String(req.params.clipId || "").trim();
    if (!Object.prototype.hasOwnProperty.call(VOICE_CLIPS, rawId)) {
      res.status(404).json({ error: "Unknown voice clip." });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: "Voice synthesis requires GEMINI_API_KEY on the server." });
      return;
    }

    try {
      const wavBuffer = await synthesizeClip(rawId);
      res.setHeader("Content-Type", "audio/wav");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.setHeader("Content-Length", String(wavBuffer.length));
      res.status(200).send(wavBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to synthesize Kurdish voice.";
      console.error("[voice] TTS error for", rawId, message);
      res.status(502).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build not found.");
      }
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
