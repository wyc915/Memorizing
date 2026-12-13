'use strict';
const $app = document.getElementById('app');

const ICON = {
  speaker: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  ear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8.5a6 6 0 1 1 12 0c0 3.5-3 4.5-3 7.5a3.5 3.5 0 0 1-6.5 1.8"/><path d="M10 9a2 2 0 1 1 4 0c0 1.5-1.5 2-1.5 3"/></svg>',
};
const LEVEL_NAME = { all: ['', '全部'], basic: ['🟢', '基礎'], core: ['🟡', '550 必考'], challenge: ['🔴', '650 挑戰'] };
const STATUS_NAME = { new: '未考', learning: '學習中', mastered: '已熟記' };

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// GitHub Pages 靜態版會載入 local-api.js，改在瀏覽器裡處理（紀錄存在 localStorage）
const STATIC = typeof window.localApi === 'function';

async function api(path, opts) {
  if (STATIC) return window.localApi(path, opts);
  const res = await fetch(path, opts);
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
  return res.json();
}

// ---------- 讀音 ----------
let voice = null;
function pickVoice() {
  const vs = speechSynthesis.getVoices().filter((v) => /^en[-_]/i.test(v.lang));
  voice = vs.find((v) => /en[-_]US/i.test(v.lang) && /natural|google|aria|jenny|samantha/i.test(v.name))
    || vs.find((v) => /en[-_]US/i.test(v.lang)) || vs[0] || null;
}
if ('speechSynthesis' in window) {
  pickVoice();
  speechSynthesis.onvoiceschanged = pickVoice;
}
// 把卡片文字整理成適合朗讀的英文（去掉中文、+ 號與括號說明）
function speakable(word) {
  return word
    .replace(/[（(][^）)]*[㐀-鿿][^）)]*[）)]/g, ' ')
    .replace(/[㐀-鿿＿]+/g, ' ')
    .replace(/\s*\/\s*/g, ', ')
    .replace(/\+/g, ' ')
    .replace(/[（）()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
function speak(word, btn) {
  if (!('speechSynthesis' in window)) return toast('這個瀏覽器不支援語音播放');
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(speakable(word));
  u.lang = 'en-US';
  u.rate = 0.9;
  if (voice) u.voice = voice;
  if (btn) {
    btn.classList.add('playing');
    const done = () => btn.classList.remove('playing');
    u.onend = done; u.onerror = done;
  }
  speechSynthesis.speak(u);
}
function speakBtn(word, big = false) {
  return `<button class="speak${big ? ' big' : ''}" data-speak="${esc(word)}" aria-label="播放 ${esc(word)} 的讀音" title="播放讀音">${ICON.speaker}</button>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-speak]');
  if (b) { e.stopPropagation(); speak(b.dataset.speak, b); }
});

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

// ---------- 設定 ----------
const settings = Object.assign({ n: 20, level: 'all', section: 'all' }, JSON.parse(localStorage.getItem('quizSettings') || '{}'));
const saveSettings = () => localStorage.setItem('quizSettings', JSON.stringify(settings));

// ---------- 首頁 ----------
// 學習中再拆成 差 1 次／差 2 次／剛答錯，點「差 1 次」直接看那些字
function learningBreakdown(s) {
  if (!s.learning) return '';
  const b = s.learningBy;
  const parts = [['near', '差 1 次', b.near], ['mid', '差 2 次以上', b.mid], ['zero', '剛答錯', b.reset]].filter((p) => p[0] !== 'mid' || p[2]);
  return `
      <div class="lbreak">
        <div class="lbreak-head">學習中 ${s.learning} 個字，離熟記還差：</div>
        <div class="lbar">${parts.filter((p) => p[2]).map(([k, , n]) => `<i class="${k}" style="flex:${n}"></i>`).join('')}</div>
        <div class="llegend">
          ${parts.map(([k, name, n]) => k === 'near' && n
            ? `<a class="lg ${k}" href="#/words/near"><i></i>${name} <b>${n}</b><span class="go">看這些字 →</span></a>`
            : `<span class="lg ${k}"><i></i>${name} <b>${n}</b></span>`).join('')}
        </div>
      </div>`;
}

async function renderHome() {
  const meta = await api('/api/meta');
  const s = meta.stats;
  const pct = (x) => (x / s.total * 100).toFixed(1) + '%';
  const secOpts = meta.sections
    .filter((x) => settings.level === 'all' || x.level === settings.level)
    .map((x) => `<option value="${x.no}" ${String(settings.section) === String(x.no) ? 'selected' : ''}>${x.no}. ${esc(x.title)}（${x.count}）</option>`).join('');
  if (settings.section !== 'all' && !meta.sections.some((x) => String(x.no) === String(settings.section) && (settings.level === 'all' || x.level === settings.level))) {
    settings.section = 'all';
  }
  const scopeSecs = meta.sections
    .filter((x) => (settings.level === 'all' || x.level === settings.level) && (settings.section === 'all' || String(x.no) === String(settings.section)));
  const scopeCount = scopeSecs.reduce((a, x) => a + x.count, 0);
  const scopeNew = scopeSecs.reduce((a, x) => a + x.newCount, 0);
  // 範圍內都考過了，但其他範圍還有沒考的字 → 提示換範圍，並列出哪些難度還有新字
  let scopeHint = '';
  if (scopeCount && !scopeNew && s.new) {
    const left = Object.entries(LEVEL_NAME).filter(([k]) => k !== 'all')
      .map(([k, [dot, name]]) => [dot, name, meta.sections.filter((x) => x.level === k).reduce((a, x) => a + x.newCount, 0)])
      .filter((x) => x[2]).map(([dot, name, n]) => `${dot} ${name} ${n} 個`).join('、');
    scopeHint = `<div class="scope-hint">這個範圍的字都考過了，這裡只會複習考過的字。換個難度或章節就能考到新字（還沒考：${left}）。</div>`;
  }

  $app.innerHTML = `
  <section class="hero">
    <div class="card">
      <div class="eyebrow">學習進度・共 ${s.total} 個單字</div>
      <div class="stats" style="margin-top:12px">
        <div class="stat mastered"><b>${s.mastered}</b><span>已熟記</span></div>
        <div class="stat learning"><b>${s.learning}</b><span>學習中</span></div>
        <div class="stat"><b>${s.new}</b><span>未考</span></div>
      </div>
      <div class="progressbar"><i class="m" style="width:${pct(s.mastered)}"></i><i class="l" style="width:${pct(s.learning)}"></i></div>
      ${learningBreakdown(s)}
    </div>

    <div class="card settings">
      <div class="field">題數
        <div class="seg" data-seg="n">${[10, 20, 30].map((n) => `<button class="${settings.n === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</div>
      </div>
      <div class="field">難度
        <div class="seg level-seg" data-seg="level">${Object.entries(LEVEL_NAME).map(([k, [dot, name]]) => `<button class="${settings.level === k ? 'on' : ''}" data-v="${k}">${dot ? `<span class="dot">${dot}</span>` : ''}<span>${name}</span></button>`).join('')}</div>
      </div>
      <label class="field">章節
        <select id="section"><option value="all">全部章節</option>${secOpts}</select>
      </label>
      <div class="scope-count">範圍內 ${scopeCount} 個字，其中未考 <b>${scopeNew}</b> 個</div>
      ${scopeHint}
    </div>

    <div class="modes">
      <button class="card mode" data-mode="read">
        <div class="icon">${ICON.eye}</div>
        <h3>看英文選中文</h3>
        <p>看到英文單字，從四個中文選項選出正確意思。</p>
      </button>
      <button class="card mode" data-mode="listen">
        <div class="icon">${ICON.ear}</div>
        <h3>聽英文選中文</h3>
        <p>只聽發音、不看拼字，選出正確的中文意思。</p>
      </button>
    </div>
  </section>`;

  $app.querySelectorAll('[data-seg]').forEach((seg) => seg.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const key = seg.dataset.seg;
    settings[key] = key === 'n' ? Number(b.dataset.v) : b.dataset.v;
    saveSettings(); renderHome();
  }));
  $app.querySelector('#section').addEventListener('change', (e) => { settings.section = e.target.value; saveSettings(); renderHome(); });
  $app.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { location.hash = `#/quiz/${b.dataset.mode}`; }));
}

// ---------- 測驗 ----------
let quiz = null;

async function startQuiz(mode) {
  const q = new URLSearchParams({ n: settings.n, level: settings.level, section: settings.section });
  const { questions } = await api('/api/quiz?' + q);
  if (!questions.length) { $app.innerHTML = '<div class="card empty">這個範圍沒有單字，請回首頁調整。</div>'; return; }
  quiz = { mode, questions, idx: 0, results: [], answered: false };
  renderQuestion();
}

function renderQuestion() {
  const { mode, questions, idx } = quiz;
  const q = questions[idx];
  quiz.answered = false;
  const listen = mode === 'listen';
  $app.innerHTML = `
  <div class="quiz">
    <div class="quiz-top">
      <button class="quit" id="quit">✕ 結束</button>
      <div class="bar"><i style="width:${idx / questions.length * 100}%"></i></div>
      <div class="count">${idx + 1} / ${questions.length}</div>
    </div>
    <div class="stack">
      <div class="card flash">
        <span class="section-tag">${esc(q.section)}</span>
        <div class="word-row">
          ${listen
            ? `${speakBtn(q.word, true)}<div class="hint">點擊重播・按 R 也可以</div><div class="reveal" id="reveal" hidden>${esc(q.word)}</div>`
            : `<div class="word">${esc(q.word)}</div>${speakBtn(q.word)}`}
        </div>
      </div>
    </div>
    <div class="options">
      ${q.options.map((o, i) => `<button class="opt" data-i="${i}"><span class="key">${i + 1}</span><span>${esc(o)}</span></button>`).join('')}
    </div>
    <div class="next-row"><span class="feedback" id="feedback"></span><button class="btn" id="next" hidden>下一題 →</button></div>
  </div>`;

  if (listen) setTimeout(() => speak(q.word, $app.querySelector('.speak.big')), 250);
  $app.querySelectorAll('.opt').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.i))));
  $app.querySelector('#next').addEventListener('click', next);
  $app.querySelector('#quit').addEventListener('click', () => {
    if (quiz.results.length && confirm('要結束這次測驗並看結果嗎？')) renderResult();
    else if (!quiz.results.length) location.hash = '#/';
  });
}

function choose(i) {
  if (quiz.answered) return;
  quiz.answered = true;
  const q = quiz.questions[quiz.idx];
  const correct = i === q.answer;
  quiz.results.push({ q, chosen: i, correct });
  api('/api/answer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: q.id, correct }) })
    .catch(() => toast(STATIC ? '進度儲存失敗' : '進度儲存失敗，請確認伺服器還在執行'));

  $app.querySelectorAll('.opt').forEach((b, j) => {
    b.disabled = true;
    if (j === q.answer) b.classList.add('correct');
    else if (j === i) b.classList.add('wrong');
    else b.classList.add('dim');
  });
  const fb = $app.querySelector('#feedback');
  fb.textContent = correct ? '答對了！' : '答錯了，記住正確答案';
  fb.className = 'feedback ' + (correct ? 'ok' : 'bad');
  const reveal = $app.querySelector('#reveal');
  if (reveal) reveal.hidden = false;
  if (quiz.mode === 'read' && !correct) speak(q.word);
  const nb = $app.querySelector('#next');
  nb.hidden = false;
  nb.textContent = quiz.idx + 1 < quiz.questions.length ? '下一題 →' : '看結果 →';
  nb.focus();
}

function next() {
  if (quiz.idx + 1 < quiz.questions.length) { quiz.idx++; renderQuestion(); }
  else renderResult();
}

function renderResult() {
  const { results } = quiz;
  const right = results.filter((r) => r.correct).length;
  const wrong = results.filter((r) => !r.correct);
  const pct = Math.round(right / results.length * 100);
  const msg = pct === 100 ? '全對，太強了！' : pct >= 80 ? '很不錯，再接再厲！' : pct >= 60 ? '有進步空間，答錯的字下次會再考。' : '別灰心，答錯的字下次會優先出現。';
  const mode = quiz.mode;
  quiz = null;
  $app.innerHTML = `
  <div class="quiz">
    <div class="card result-head">
      <div class="eyebrow">${mode === 'listen' ? '聽英文選中文' : '看英文選中文'}・測驗結果</div>
      <div class="score" style="margin-top:12px">${right}<small> / ${results.length}</small></div>
      <p class="muted">${msg}</p>
      <div class="result-actions">
        <button class="btn" id="again">再考一次</button>
        <a class="btn ghost" href="#/" style="text-decoration:none">回首頁</a>
      </div>
    </div>
    <div class="card wrong-list">
      <h2>答錯的字（${wrong.length}）</h2>
      ${wrong.length ? wrong.map((r) => `
        <div class="wrong-item">
          ${speakBtn(r.q.word)}
          <div class="w">${esc(r.q.word)}</div>
          <div class="ans">正解：<span class="right">${esc(r.q.options[r.q.answer])}</span>　你選：<span class="yours">${esc(r.q.options[r.chosen])}</span></div>
        </div>`).join('') : '<div class="perfect">這次沒有答錯的字 🎉</div>'}
    </div>
  </div>`;
  $app.querySelector('#again').addEventListener('click', () => {
    if (location.hash === `#/quiz/${mode}`) startQuiz(mode); else location.hash = `#/quiz/${mode}`;
  });
}

document.addEventListener('keydown', (e) => {
  if (!quiz || (e.target instanceof Element && e.target.matches('input, select, textarea'))) return;
  if (!quiz.answered && /^[1-4]$/.test(e.key)) choose(Number(e.key) - 1);
  else if (quiz.answered && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); }
  else if (e.key.toLowerCase() === 'r') speak(quiz.questions[quiz.idx].word, $app.querySelector('.speak'));
});

// ---------- 單字列表 ----------
let wordsCache = null;
const listState = { q: '', status: 'all' };

async function renderWords() {
  wordsCache = await api('/api/words');
  $app.innerHTML = `
  <div class="list-tools">
    <input class="search" id="q" placeholder="搜尋英文或中文…" value="${esc(listState.q)}">
    <div class="seg" id="statusSeg">
      ${[['all', '全部'], ['new', '未考'], ['learning', '學習中'], ['near', '快熟記'], ['mastered', '已熟記']].map(([k, v]) => `<button class="${listState.status === k ? 'on' : ''}" data-v="${k}">${v}</button>`).join('')}
    </div>
  </div>
  <div id="list"></div>
  <div class="backup card">
    <div class="backup-txt"><b>學習紀錄備份</b><span>${STATIC ? '紀錄只存在這個瀏覽器，換裝置或清除資料前請先匯出。' : '可匯出到手機的網頁版，或從網頁版匯入回來。'}</span></div>
    <div class="backup-btns">
      <button class="btn ghost" id="exportBtn">匯出紀錄</button>
      <button class="btn ghost" id="importBtn">匯入紀錄</button>
      <input type="file" id="importFile" accept="application/json,.json" hidden>
    </div>
  </div>
  <div class="reset"><button id="reset">重設所有學習紀錄</button></div>`;
  const qInput = $app.querySelector('#q');
  qInput.addEventListener('input', () => { listState.q = qInput.value; drawList(); });
  $app.querySelector('#statusSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    listState.status = b.dataset.v;
    if (location.hash !== '#/words') history.replaceState(null, '', '#/words');
    $app.querySelectorAll('#statusSeg button').forEach((x) => x.classList.toggle('on', x === b));
    drawList();
  });
  $app.querySelector('#exportBtn').addEventListener('click', exportProgress);
  const $file = $app.querySelector('#importFile');
  $app.querySelector('#importBtn').addEventListener('click', () => $file.click());
  $file.addEventListener('change', async () => {
    const f = $file.files[0];
    $file.value = '';
    if (f) await importProgress(f);
  });
  $app.querySelector('#reset').addEventListener('click', async () => {
    if (!confirm('確定要清除所有學習紀錄嗎？這個動作無法復原。')) return;
    await api('/api/reset', { method: 'POST' });
    toast('已重設學習紀錄');
    renderWords();
  });
  drawList();
}

async function exportProgress() {
  const progress = await api('/api/progress');
  const blob = new Blob([JSON.stringify({ app: 'toeic-flashcards', version: 1, exportedAt: new Date().toISOString(), progress })], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `多益字卡紀錄-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(`已匯出 ${Object.keys(progress).length} 個字的紀錄`);
}

async function importProgress(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch {
    return toast('檔案不是正確的 JSON');
  }
  const progress = data && data.progress && typeof data.progress === 'object' ? data.progress : data;
  if (!confirm('匯入會取代目前所有的學習紀錄，確定要匯入嗎？')) return;
  try {
    const r = await api('/api/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ progress }) });
    toast(`已匯入 ${r.count} 個字的紀錄`);
    renderWords();
  } catch (e) {
    toast('匯入失敗：' + e.message);
  }
}

// 學習中的字顯示進度點：亮幾顆 = 已連續答對幾次，全亮就是已熟記
function masteryTag(w) {
  const title = w.progress ? `考過 ${w.progress.seen} 次，答對 ${w.progress.correct} 次` : '還沒考過';
  if (w.status !== 'learning') return `<span class="tag ${w.status}" title="${title}">${w.status === 'mastered' ? '✓ ' : ''}${STATUS_NAME[w.status]}</span>`;
  const total = w.progress.streak + w.toGo;
  const pips = Array.from({ length: total }, (_, i) => `<i class="${i < w.progress.streak ? 'on' : ''}"></i>`).join('');
  const label = w.progress.streak === 0 ? '剛答錯' : `差 ${w.toGo} 次`;
  const cls = w.progress.streak === 0 ? 'zero' : w.toGo === 1 ? 'near' : 'mid';
  return `<span class="tag learning ${cls}" title="${title}，再連續答對 ${w.toGo} 次就熟記"><span class="pips">${pips}</span>${label}</span>`;
}

function drawList() {
  const kw = listState.q.trim().toLowerCase();
  const items = wordsCache.filter((w) =>
    (listState.status === 'all' || w.status === listState.status || (listState.status === 'near' && w.toGo === 1)) &&
    (!kw || w.word.toLowerCase().includes(kw) || w.meaning.includes(kw)));
  const groups = new Map();
  for (const w of items) {
    if (!groups.has(w.sectionNo)) groups.set(w.sectionNo, { title: w.section, items: [] });
    groups.get(w.sectionNo).items.push(w);
  }
  const $list = $app.querySelector('#list');
  if (!items.length) {
    $list.innerHTML = `<div class="card empty">${listState.status === 'near' && !kw ? '目前沒有差 1 次就熟記的字，多考幾回就會出現。' : '沒有符合的單字'}</div>`;
    return;
  }
  $list.innerHTML = [...groups].map(([no, g]) => `
    <section class="card sec-block">
      <h2><span class="n">${no}</span>${esc(g.title)}<span class="c">${g.items.length} 個</span></h2>
      <div class="words">
        ${g.items.map((w) => `
          <div class="wrow">
            ${speakBtn(w.word)}
            <div class="txt"><div class="en">${esc(w.word)}</div><div class="zh">${esc(w.meaning)}</div></div>
            ${masteryTag(w)}
          </div>`).join('')}
      </div>
    </section>`).join('');
}

// ---------- 路由 ----------
async function route() {
  const h = location.hash || '#/';
  document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('active',
    (a.dataset.nav === 'words' && h.startsWith('#/words')) || (a.dataset.nav === 'home' && (h === '#/' || h === ''))));
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  quiz = null;
  window.scrollTo(0, 0);
  try {
    const m = h.match(/^#\/quiz\/(read|listen)$/);
    if (m) return await startQuiz(m[1]);
    if (h.startsWith('#/words')) {
      const f = h.split('/')[2];
      if (f) listState.status = f;
      return await renderWords();
    }
    return await renderHome();
  } catch (e) {
    $app.innerHTML = STATIC
      ? `<div class="card empty">載入失敗：${esc(e.message)}</div>`
      : `<div class="card empty">連不到伺服器：${esc(e.message)}<br>請確認已執行 <code>node server.js</code></div>`;
  }
}
window.addEventListener('hashchange', route);
route();
