#!/usr/bin/env node
// Fake backend for testing the app without the real server (Node 18+, no dependencies).
//   node scripts/dev-backend.mjs
// then in .env: EXPO_PUBLIC_USE_MOCK=false, EXPO_PUBLIC_API_URL=http://<your-ip>:8787
// env options: PORT, SOUND_RATE, FAIL_RATE, SLOW_MS
import { randomUUID } from 'node:crypto';
import http from 'node:http';

const PORT = Number(process.env.PORT ?? 8787);
const SOUND_RATE = Number(process.env.SOUND_RATE ?? 0.08);
const FAIL_RATE = Number(process.env.FAIL_RATE ?? 0);
const SLOW_MS = Number(process.env.SLOW_MS ?? 0);

const CLASSES = {
  siren: 'urgent',
  fire_alarm: 'urgent',
  glass_breaking: 'urgent',
  baby_crying: 'important',
  door_knock: 'important',
  doorbell: 'important',
};

/** @type {{id: string, label: string, confidence: number, priority: string, created_at: string, is_correct: boolean|null, correct_label: string|null}[]} */
const detections = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body === undefined ? '' : JSON.stringify(body));
};

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function wavInfo(buf) {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
  const channels = buf.readUInt16LE(22);
  const sampleRate = buf.readUInt32LE(24);
  const byteRate = buf.readUInt32LE(28);
  return { channels, sampleRate, seconds: byteRate ? (buf.length - 44) / byteRate : 0 };
}

function predict() {
  const isSound = Math.random() < SOUND_RATE;
  const keys = Object.keys(CLASSES);
  const label = isSound ? keys[Math.floor(Math.random() * keys.length)] : 'background';
  const confidence = Number((isSound ? 0.55 + Math.random() * 0.43 : 0.7 + Math.random() * 0.29).toFixed(3));
  const priority = isSound ? CLASSES[label] : 'none';
  const detection = {
    id: randomUUID(),
    label,
    confidence,
    priority,
    created_at: new Date().toISOString(),
    is_correct: null,
    correct_label: null,
  };
  if (isSound) detections.push(detection);
  return detection;
}

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);
  const log = (status, note = '') =>
    console.log(`${new Date().toISOString().slice(11, 19)} ${req.method} ${url.pathname} -> ${status} ${note} (${Date.now() - started} ms)`);

  try {
    if (SLOW_MS) await sleep(SLOW_MS);

    const auth = req.headers.authorization ?? '';
    if (!auth.startsWith('Bearer ') || auth.length < 12) {
      log(401, 'missing Bearer token');
      return json(res, 401, { detail: 'Missing or invalid Authorization header' });
    }
    if (Math.random() < FAIL_RATE) {
      log(500, '(simulated failure)');
      return json(res, 500, { detail: 'Simulated server error' });
    }

    // POST /predict  (multipart form, field "audio")
    if (req.method === 'POST' && url.pathname === '/predict') {
      const body = await readBody(req);
      const form = await new Request('http://local/predict', {
        method: 'POST',
        headers: { 'content-type': req.headers['content-type'] ?? '' },
        body,
      }).formData();
      const file = form.get('audio');
      if (!file || typeof file === 'string') {
        log(422, 'no "audio" field');
        return json(res, 422, { detail: 'Missing form field "audio"' });
      }
      const info = wavInfo(Buffer.from(await file.arrayBuffer()));
      if (!info) {
        log(415, `not a WAV file (${file.type})`);
        return json(res, 415, { detail: 'Expected a WAV file' });
      }
      const d = predict();
      log(200, `${info.sampleRate} Hz ${info.channels} ch ${info.seconds.toFixed(2)} s -> ${d.label} ${d.confidence}`);
      return json(res, 200, {
        prediction_id: d.id,
        label: d.label,
        confidence: d.confidence,
        model_version: 'dev-backend',
      });
    }

    // GET /api/v1/auth/me?limit=&offset=  (user + history, newest first)
    if (req.method === 'GET' && url.pathname === '/api/v1/auth/me') {
      const limit = Math.min(Number(url.searchParams.get('limit') ?? 20), 100);
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const newestFirst = [...detections].reverse();
      log(200, `${detections.length} detections`);
      return json(res, 200, {
        user: { id: 'dev-user', name: 'Dev', email: 'dev@example.com' },
        history: newestFirst.slice(offset, offset + limit),
        limit,
        offset,
        has_more: offset + limit < newestFirst.length,
      });
    }

    // POST /api/v1/predictions/{id}/feedback  { is_correct, correct_label }
    const match = url.pathname.match(/^\/api\/v1\/predictions\/([^/]+)\/feedback$/);
    if (req.method === 'POST' && match) {
      const item = detections.find((d) => d.id === decodeURIComponent(match[1]));
      if (!item) {
        log(404, 'unknown prediction');
        return json(res, 404, { detail: 'Prediction not found.' });
      }
      const body = JSON.parse((await readBody(req)).toString('utf8') || '{}');
      item.is_correct = Boolean(body.is_correct);
      item.correct_label = body.correct_label ?? null;
      log(200, `is_correct=${item.is_correct} correct_label=${item.correct_label}`);
      return json(res, 200, {
        prediction_id: item.id,
        is_correct: item.is_correct,
        correct_label: item.correct_label,
      });
    }

    log(404);
    return json(res, 404, { detail: 'Not found' });
  } catch (error) {
    log(500, String(error));
    return json(res, 500, { detail: 'Server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`SoundBeacon dev backend on http://0.0.0.0:${PORT}  (SOUND_RATE=${SOUND_RATE} FAIL_RATE=${FAIL_RATE} SLOW_MS=${SLOW_MS})`);
});
