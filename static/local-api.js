'use strict';
// GitHub Pages 靜態版：在瀏覽器裡模擬 server.js 的 API，學習紀錄存在 localStorage。
// 需要先載入 quiz-lib.js（window.VocabQuiz）。
(function () {
  const Q = window.VocabQuiz;
  const KEY = 'toeicProgress';
  let data = null;

  function load() {
    if (!data) {
      data = fetch('words.json', { cache: 'no-cache' }).then((r) => {
        if (!r.ok) throw new Error('讀不到 words.json');
        return r.json();
      }).then((d) => ({ ...d, ids: new Set(d.cards.map((c) => c.id)) }));
      data.catch(() => { data = null; });
    }
    return data;
  }
  function getProgress() {
    try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
  }
  function setProgress(p) { localStorage.setItem(KEY, JSON.stringify(p)); }

  window.localApi = async function (path, opts = {}) {
    const { cards, source, ids } = await load();
    const url = new URL(path, 'http://x');
    const p = url.pathname;
    const method = (opts.method || 'GET').toUpperCase();
    const body = opts.body ? JSON.parse(opts.body) : {};
    const progress = getProgress();

    if (method === 'GET' && p === '/api/meta') {
      return { sections: Q.sections(cards, progress), stats: Q.stats(cards, progress), source };
    }
    if (method === 'GET' && p === '/api/words') {
      return cards.map((c) => ({ ...c, status: Q.status(progress[c.id]), toGo: Q.toMastery(progress[c.id]), progress: progress[c.id] || null }));
    }
    if (method === 'GET' && p === '/api/quiz') {
      const s = url.searchParams;
      const n = Math.max(1, Math.min(100, Number(s.get('n')) || 20));
      return { questions: Q.buildQuiz(cards, progress, { n, level: s.get('level'), section: s.get('section') }) };
    }
    if (method === 'GET' && p === '/api/progress') return progress;
    if (method === 'POST' && p === '/api/answer') {
      if (!ids.has(body.id)) throw new Error('unknown id');
      const result = Q.recordAnswer(progress, body.id, !!body.correct);
      setProgress(progress);
      return { progress: result, status: Q.status(result) };
    }
    if (method === 'POST' && p === '/api/import') {
      const clean = Q.sanitizeProgress(body.progress, ids);
      setProgress(clean);
      return { ok: true, count: Object.keys(clean).length };
    }
    if (method === 'POST' && p === '/api/reset') {
      setProgress({});
      return { ok: true };
    }
    throw new Error('not found');
  };
})();
