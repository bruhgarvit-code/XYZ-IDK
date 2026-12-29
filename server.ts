import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { COUNTRIES, GLOBAL_EVENTS } from './src/data/events';
import { PRODUCTS } from './src/data/products';
import { SOLAR_WORLDS } from './src/data/solarSystem';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

type CorpusKind = 'event' | 'product' | 'world' | 'country';

interface CorpusDoc {
  id: string;
  refId: string;
  kind: CorpusKind;
  title: string;
  subtitle: string;
  meta: string;
  text: string;
  lat?: number;
  lng?: number;
  accent?: string;
}

interface EmbeddedDoc extends CorpusDoc {
  embedding: number[];
}

function buildCorpus(): CorpusDoc[] {
  const docs: CorpusDoc[] = [];

  for (const evt of GLOBAL_EVENTS) {
    docs.push({
      id: `event:${evt.id}`,
      refId: evt.id,
      kind: 'event',
      title: evt.title,
      subtitle: `${evt.country} · ${evt.category} · ${evt.metricValue}`,
      meta: evt.region,
      lat: evt.lat,
      lng: evt.lng,
      accent: '#E5A038',
      text: `Global Event: ${evt.title}. Category: ${evt.category}. Country: ${evt.country}, Region: ${evt.region}. Metric: ${evt.metricValue}. Summary: ${evt.summary}`,
    });
  }

  for (const prod of PRODUCTS) {
    docs.push({
      id: `product:${prod.id}`,
      refId: prod.id,
      kind: 'product',
      title: prod.name,
      subtitle: `${prod.category} · $${prod.price.toLocaleString()}`,
      meta: prod.sku,
      accent: '#E5A038',
      text: `Precision Hardware Instrument: ${prod.name}. Subtitle: ${prod.subtitle}. Category: ${prod.category}. Description: ${prod.description} Field Note: ${prod.editorialNote} Specs: ${prod.specs.map((s) => `${s.label}: ${s.value}`).join(', ')}`,
    });
  }

  for (const world of SOLAR_WORLDS) {
    docs.push({
      id: `world:${world.id}`,
      refId: world.id,
      kind: 'world',
      title: world.name,
      subtitle: `${world.classification} · ${world.id === 'sun' ? 'G2V Star' : `${world.orbitAU.toFixed(2)} AU`}`,
      meta: world.designation,
      accent: world.accentHex,
      text: `Solar System Body: ${world.name} (${world.designation}). Classification: ${world.classification}. Tagline: ${world.tagline}. Description: ${world.description} Highlights: ${(world.highlights ?? []).join('; ')}`,
    });
  }

  for (const c of COUNTRIES) {
    docs.push({
      id: `country:${c.code}`,
      refId: c.code,
      kind: 'country',
      title: c.name,
      subtitle: `${c.capital} · ${c.region}`,
      meta: c.code,
      accent: '#C9D6E4',
      text: `Nation: ${c.name} (${c.code}). Capital: ${c.capital}. Region: ${c.region}. Population: ${c.population}. Focus: ${c.keyFocus}. Briefing: ${c.briefing}`,
    });
  }

  return docs;
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i];
    const vb = b[i];
    dot += va * vb;
    magA += va * va;
    magB += vb * vb;
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom > 0 ? dot / denom : 0;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

let cachedIndex: EmbeddedDoc[] | null = null;
let indexPromise: Promise<EmbeddedDoc[]> | null = null;
const CORPUS = buildCorpus();

async function embedSingleText(ai: GoogleGenAI, text: string): Promise<number[]> {
  const res = await ai.models.embedContent({
    model: 'gemini-embedding-2',
    contents: [text],
  });
  const vec = res.embeddings?.[0]?.values;
  if (!vec || !vec.length) {
    throw new Error('Embedding response was empty.');
  }
  return vec;
}

async function ensureCorpusIndex(ai: GoogleGenAI): Promise<EmbeddedDoc[]> {
  if (cachedIndex) return cachedIndex;
  if (indexPromise) return indexPromise;

  indexPromise = (async () => {
    const results: EmbeddedDoc[] = [];
    const batchSize = 8;
    for (let i = 0; i < CORPUS.length; i += batchSize) {
      const slice = CORPUS.slice(i, i + batchSize);
      const vectors = await Promise.all(slice.map((doc) => embedSingleText(ai, doc.text)));
      for (let j = 0; j < slice.length; j++) {
        results.push({ ...slice[j], embedding: vectors[j] });
      }
    }
    cachedIndex = results;
    return results;
  })();

  try {
    return await indexPromise;
  } catch (err) {
    indexPromise = null;
    throw err;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, corpusCount: CORPUS.length, indexed: Boolean(cachedIndex) });
  });

  app.post('/api/embed/match', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to enable semantic matching.',
      });
      return;
    }

    const body = req.body ?? {};
    const queryText = typeof body.query === 'string' ? body.query.trim().slice(0, 1200) : '';
    const media = body.media as { data?: unknown; mimeType?: unknown } | undefined;
    const kindFilter = typeof body.kind === 'string' ? body.kind : 'all';
    const limit = Math.min(20, Math.max(1, Number(body.limit) || 10));

    const parts: Array<string | { inlineData: { data: string; mimeType: string } }> = [];
    if (queryText) {
      parts.push(queryText);
    }

    if (media && typeof media.data === 'string' && typeof media.mimeType === 'string') {
      const mime = media.mimeType.trim().toLowerCase();
      if (!mime.startsWith('image/') && !mime.startsWith('audio/')) {
        res.status(400).json({ error: 'Only image and audio files are supported for multimodal matching.' });
        return;
      }
      if (media.data.length > 9_000_000) {
        res.status(400).json({ error: 'Attached media exceeds the 6 MB upload limit.' });
        return;
      }
      parts.push({
        inlineData: {
          data: media.data,
          mimeType: mime,
        },
      });
    }

    if (parts.length === 0) {
      res.status(400).json({ error: 'Enter a search query or attach an image/audio file.' });
      return;
    }

    try {
      const [index, queryEmbedRes] = await Promise.all([
        ensureCorpusIndex(ai),
        ai.models.embedContent({
          model: 'gemini-embedding-2',
          contents: parts,
        }),
      ]);

      const queryVec = queryEmbedRes.embeddings?.[0]?.values;
      if (!queryVec || !queryVec.length) {
        res.status(502).json({ error: 'Embedding service returned no vector for this query.' });
        return;
      }

      const pool =
        kindFilter && kindFilter !== 'all'
          ? index.filter((d) => d.kind === kindFilter)
          : index;

      const ranked = pool
        .map((doc) => ({
          id: doc.id,
          refId: doc.refId,
          kind: doc.kind,
          title: doc.title,
          subtitle: doc.subtitle,
          meta: doc.meta,
          lat: doc.lat,
          lng: doc.lng,
          accent: doc.accent,
          score: Number(cosineSimilarity(queryVec, doc.embedding).toFixed(4)),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);

      res.json({
        model: 'gemini-embedding-2',
        corpusSize: index.length,
        matches: ranked,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to compute semantic embeddings.';
      console.error('Embedding match error:', msg);
      res.status(502).json({
        error: msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')
          ? 'Please verify your Gemini API key in Settings > Secrets.'
          : msg.includes('RESOURCE_EXHAUSTED')
            ? 'Embedding quota reached temporarily. Please try again shortly.'
            : `Semantic matching failed: ${msg}`,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Meridian server:', err);
  process.exit(1);
});
