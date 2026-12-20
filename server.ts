import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

const MAX_BASE64_LENGTH = 18 * 1024 * 1024; // ~13.5MB decoded image

const screenshotResponseSchema = {
  type: Type.OBJECT,
  properties: {
    detectedSoftware: {
      type: Type.STRING,
      description:
        'Detected DJ software or music app name (e.g., Traktor Pro 4, rekordbox, Serato DJ, VirtualDJ, Spotify, Beatport, Unknown).',
    },
    tracks: {
      type: Type.ARRAY,
      description: 'Ordered list of track rows visible in the screenshot from top to bottom.',
      items: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Track title including remix/edit info if present.',
          },
          artist: {
            type: Type.STRING,
            description: 'Primary artist(s). Empty string if not shown.',
          },
          bpm: {
            type: Type.NUMBER,
            description: 'Numeric BPM value (e.g. 128.0). Use 0 if not visible.',
          },
          keyRaw: {
            type: Type.STRING,
            description:
              'Exact harmonic key text visible (e.g., 1m, 8A, 12d, Am, F#m, Cmaj). Empty string if not visible.',
          },
          durationSec: {
            type: Type.NUMBER,
            description: 'Track duration in seconds if visible (e.g. 05:30 -> 330). Use 0 if not visible.',
          },
          energy: {
            type: Type.INTEGER,
            description: 'Star rating or energy level 1-5 if visible. Use 0 if not visible.',
          },
          genre: {
            type: Type.STRING,
            description: 'Genre column text if visible, otherwise empty string.',
          },
          comment: {
            type: Type.STRING,
            description: 'Comment or tag text if visible, otherwise empty string.',
          },
        },
        required: ['title', 'artist', 'bpm', 'keyRaw'],
      },
    },
  },
  required: ['detectedSoftware', 'tracks'],
};

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3001;

  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/analyze-screenshot', async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured on the server. Add it in AI Studio Secrets to enable AI screenshot scanning.',
        });
      }

      const { imageBase64, mimeType, sourceHint } = req.body as {
        imageBase64?: unknown;
        mimeType?: unknown;
        sourceHint?: unknown;
      };

      if (typeof imageBase64 !== 'string' || imageBase64.trim().length < 32) {
        return res.status(400).json({ error: 'A valid base64-encoded image is required.' });
      }
      if (imageBase64.length > MAX_BASE64_LENGTH) {
        return res.status(413).json({ error: 'Image is too large. Please upload a screenshot under 12 MB.' });
      }

      const normalizedMime =
        typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())
          ? mimeType.toLowerCase() === 'image/jpg'
            ? 'image/jpeg'
            : mimeType.toLowerCase()
          : 'image/png';

      const cleanBase64 = imageBase64.includes(',')
        ? imageBase64.slice(imageBase64.indexOf(',') + 1)
        : imageBase64;

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const hintText =
        typeof sourceHint === 'string' && sourceHint.trim()
          ? `User hint about the screenshot source: ${sourceHint.trim().slice(0, 120)}.`
          : '';

      const prompt = [
        'You are an expert DJ library transcriber.',
        'Extract every visible track row in exact top-to-bottom order from this DJ software or music playlist screenshot (Traktor Pro 4, rekordbox, Serato DJ, VirtualDJ, Engine DJ, Beatport, Spotify, Apple Music, etc.).',
        'Ignore browser chrome, toolbar icons, column header rows, deck waveforms, and status bars.',
        'Be highly accurate with BPM numbers (including decimals like 124.5 or 128.00) and musical/harmonic keys (Open Key like 1m..12m / 1d..12d, Camelot like 1A..12A / 1B..12B, or standard keys like Am, F#m, Bb, Cmaj).',
        'If title and artist are combined in one column with " - ", split them cleanly into artist and title.',
        'If a column (like BPM, key, duration, energy/stars, genre, or comment) is not visible in the screenshot, return 0 for numbers and "" for strings rather than guessing.',
        hintText,
      ]
        .filter(Boolean)
        .join(' ');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          {
            role: 'user',
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: normalizedMime,
                  data: cleanBase64,
                },
              },
            ],
          },
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: screenshotResponseSchema,
        },
      });

      const rawText = response.text;
      if (!rawText) {
        return res.status(502).json({ error: 'AI returned an empty response for this screenshot.' });
      }

      const parsed = JSON.parse(rawText) as {
        detectedSoftware?: string;
        tracks?: Array<{
          title?: string;
          artist?: string;
          bpm?: number;
          keyRaw?: string;
          durationSec?: number;
          energy?: number;
          genre?: string;
          comment?: string;
        }>;
      };

      const tracks = Array.isArray(parsed.tracks)
        ? parsed.tracks
            .filter((t) => t && typeof t.title === 'string' && t.title.trim().length > 0)
            .slice(0, 150)
            .map((t) => ({
              title: String(t.title ?? '').trim().slice(0, 180),
              artist: String(t.artist ?? '').trim().slice(0, 140),
              bpm:
                typeof t.bpm === 'number' && Number.isFinite(t.bpm) && t.bpm >= 40 && t.bpm <= 260
                  ? Math.round(t.bpm * 100) / 100
                  : 0,
              keyRaw: String(t.keyRaw ?? '').trim().slice(0, 16),
              durationSec:
                typeof t.durationSec === 'number' && Number.isFinite(t.durationSec) && t.durationSec > 0
                  ? Math.round(t.durationSec)
                  : 0,
              energy:
                typeof t.energy === 'number' && Number.isFinite(t.energy) && t.energy >= 1 && t.energy <= 5
                  ? Math.round(t.energy)
                  : 0,
              genre: String(t.genre ?? '').trim().slice(0, 80),
              comment: String(t.comment ?? '').trim().slice(0, 240),
            }))
        : [];

      return res.json({
        detectedSoftware: String(parsed.detectedSoftware ?? 'Unknown').slice(0, 80),
        tracks,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to analyze screenshot.';
      console.error('[/api/analyze-screenshot] Error:', message);
      return res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Harmonic Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
