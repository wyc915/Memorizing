'use strict';
// 多益背單字伺服器：node server.js → http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const { parse } = require('./lib/parser');
const quiz = require('./lib/quiz');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
const PROGRESS_FILE = process.env.PROGRESS_FILE || path.join(ROOT, 'progress.json');

// 找資料夾內的單字 md（排除 docs 等子資料夾）
function findWordFile() {
  const md = fs.readdirSync(ROOT).filter((f) => f.endsWith('.md') && !/^readme/i.test(f));
  if (!md.length) throw new Error('找不到單字 .md 檔');
  return path.join(ROOT, md[0]);
}

const wordFile = findWordFile();
const cards = parse(fs.readFileSync(wordFile, 'utf8'));
const cardById = new Map(cards.map((c) => [c.id, c]));

function loadProgress() {
  try { return JSON.parse(fs.readFileSync(PROGRESS_FILE, 'utf8')); } catch { return {}; }
}
let progress = loadProgress();
function saveProgress() {
  const tmp = PROGRESS_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(progress, null, 1));
  fs.renameSync(tmp, PROGRESS_FILE);
}

function send(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (d) => { data += d; if (data.length > 5e6) req.destroy(); });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

function serveStatic(req, res, pathname) {
  const file = path.normalize(path.join(PUBLIC, pathname === '/' ? 'index.html' : pathname));
  if (!file.startsWith(PUBLIC)) return send(res, 403, { error: 'forbidden' });
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, { error: 'not found' });
    send(res, 200, buf, MIME[path.extname(file)] || 'application/octet-stream');
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const p = url.pathname;
  try {
    if (req.method === 'GET' && p === '/api/meta') {
      return send(res, 200, { sections: quiz.sections(cards, progress), stats: quiz.stats(cards, progress), source: path.basename(wordFile) });
    }
    if (req.method === 'GET' && p === '/api/words') {
      return send(res, 200, cards.map((c) => ({ ...c, status: quiz.status(progress[c.id]), toGo: quiz.toMastery(progress[c.id]), progress: progress[c.id] || null })));
    }
    if (req.method === 'GET' && p === '/api/quiz') {
      const n = Math.max(1, Math.min(100, Number(url.searchParams.get('n')) || 20));
      const questions = quiz.buildQuiz(cards, progress, {
        n, level: url.searchParams.get('level'), section: url.searchParams.get('section'),
      });
      return send(res, 200, { questions });
    }
    if (req.method === 'POST' && p === '/api/answer') {
      const { id, correct } = await readBody(req);
      if (!cardById.has(id)) return send(res, 400, { error: 'unknown id' });
      const result = quiz.recordAnswer(progress, id, !!correct);
      saveProgress();
      return send(res, 200, { progress: result, status: quiz.status(result) });
    }
    if (req.method === 'GET' && p === '/api/progress') {
      return send(res, 200, progress);
    }
    if (req.method === 'POST' && p === '/api/import') {
      const { progress: data } = await readBody(req);
      progress = quiz.sanitizeProgress(data, new Set(cardById.keys()));
      saveProgress();
      return send(res, 200, { ok: true, count: Object.keys(progress).length });
    }
    if (req.method === 'POST' && p === '/api/reset') {
      progress = {};
      saveProgress();
      return send(res, 200, { ok: true });
    }
    if (req.method === 'GET' && !p.startsWith('/api/')) return serveStatic(req, res, p);
    send(res, 404, { error: 'not found' });
  } catch (e) {
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log(`已載入 ${cards.length} 個單字（${path.basename(wordFile)}）`);
  console.log(`打開 http://localhost:${PORT}`);
});
