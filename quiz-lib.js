(function () {
const module = { exports: {} };
'use strict';
// 抽題與選項產生。progress: { [cardId]: { seen, correct, wrong, streak, lastSeen, lastResult } }

const MASTERED_STREAK = 2; // 連續答對幾次算已熟記
const NEW_SHARE = 0.7;
const DAY =24 * 60 * 60 * 1000;

function status(p) {
  if (!p || !p.seen) return 'new';
  if (p.streak >= MASTERED_STREAK) return 'mastered';
  return 'learning';
}

// 還要連續答對幾次才算熟記：未考 null、已熟記 0
function toMastery(p) {
  if (!p || !p.seen) return null;
  return Math.max(0, MASTERED_STREAK - p.streak);
}

function weight(p, now) {
  const st = status(p);
  if (st === 'new') return 10;
  if (p.lastResult === 'wrong') return 20;
  if (st === 'mastered') {
    // 熟記的字久沒考才慢慢提高權重，偶爾複習
    const days = (now - (p.lastSeen || 0)) / DAY;
    return Math.min(3, 0.2 + days * 0.15);
  }
  return 6 - p.streak * 1.5; // 學習中：streak 0→6, 1→4.5
}

function shuffle(arr, rand = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 加權不放回抽樣（Efraimidis–Spirakis）
function weightedSample(items, weights, n, rand = Math.random) {
  return items
    .map((it, i) => ({ it, key: Math.pow(rand(), 1 / Math.max(weights[i], 1e-6)) }))
    .sort((a, b) => b.key - a.key)
    .slice(0, n)
    .map((x) => x.it);
}

// 選題：上次答錯的字優先（最多一半題數），其餘依權重抽，最後整體打亂
function pickCards(cards, progress, n, { now = Date.now(), rand = Math.random } = {}) {
  n = Math.min(n, cards.length);
  const wrongFirst = cards
    .filter((c) => progress[c.id] && progress[c.id].lastResult === 'wrong')
    .sort((a, b) => (progress[a.id].lastSeen || 0) - (progress[b.id].lastSeen || 0))
    .slice(0, Math.ceil(n / 2));
  // 剩餘名額約 7 成保留給沒考過的字，確保多次測驗後全部都會輪到
  const unseen = cards.filter((c) => status(progress[c.id]) === 'new');
  const newQuota = Math.round((n - wrongFirst.length) * NEW_SHARE);
  const fresh = shuffle(unseen, rand).slice(0, newQuota);
  const chosen = new Set(wrongFirst.concat(fresh).map((c) => c.id));
  const rest = cards.filter((c) => !chosen.has(c.id));
  const more = weightedSample(rest, rest.map((c) => weight(progress[c.id], now)), n - chosen.size, rand);
  return shuffle(wrongFirst.concat(fresh, more), rand);
}

// 產生 4 個中文選項：同組易混淆字 → 同章節 → 全部，排除與正解同義或同字的卡
function buildOptions(card, allCards, rand = Math.random) {
  const used = new Set([card.meaning]);
  const sameWord = (c) => c.word.toLowerCase() === card.word.toLowerCase();
  const pools = [
    allCards.filter((c) => card.group && c.group === card.group),
    allCards.filter((c) => c.sectionNo === card.sectionNo),
    allCards.filter((c) => c.kind === card.kind),
    allCards,
  ];
  const distractors = [];
  for (const pool of pools) {
    for (const c of shuffle(pool, rand)) {
      if (distractors.length >= 3) break;
      if (c.id === card.id || sameWord(c) || used.has(c.meaning)) continue;
      used.add(c.meaning);
      distractors.push(c.meaning);
    }
    if (distractors.length >= 3) break;
  }
  const options = shuffle([card.meaning, ...distractors], rand);
  return { options, answer: options.indexOf(card.meaning) };
}

function filterCards(cards, { level, section } = {}) {
  return cards.filter((c) =>
    (!level || level === 'all' || c.level === level) &&
    (!section || section === 'all' || String(c.sectionNo) === String(section)));
}

function buildQuiz(cards, progress, { n = 20, level, section, rand = Math.random, now } = {}) {
  const scope = filterCards(cards, { level, section });
  return pickCards(scope, progress, n, { rand, now }).map((card) => ({
    id: card.id,
    word: card.word,
    section: card.section,
    ...buildOptions(card, cards, rand),
  }));
}

function recordAnswer(progress, id, correct, now = Date.now()) {
  const p = progress[id] || { seen: 0, correct: 0, wrong: 0, streak: 0, lastSeen: 0, lastResult: null };
  p.seen += 1;
  if (correct) { p.correct += 1; p.streak += 1; p.lastResult = 'correct'; }
  else { p.wrong += 1; p.streak = 0; p.lastResult = 'wrong'; }
  p.lastSeen = now;
  progress[id] = p;
  return p;
}

// 各章節字數；newCount = 還沒考過的字數
function sections(cards, progress = {}) {
  const map = new Map();
  for (const c of cards) {
    if (!map.has(c.sectionNo)) map.set(c.sectionNo, { no: c.sectionNo, title: c.section, level: c.level, count: 0, newCount: 0 });
    const sec = map.get(c.sectionNo);
    sec.count++;
    if (status(progress[c.id]) === 'new') sec.newCount++;
  }
  return [...map.values()];
}

function stats(cards, progress) {
  // learningBy：學習中再細分為 差 1 次（near）、差 2 次（mid）、剛答錯（reset，streak 歸零）
  const s = { new: 0, learning: 0, mastered: 0, total: cards.length, learningBy: { near: 0, mid: 0, reset: 0 } };
  for (const c of cards) {
    const p = progress[c.id];
    const st = status(p);
    s[st]++;
    if (st !== 'learning') continue;
    if (p.streak === 0) s.learningBy.reset++;
    else if (toMastery(p) === 1) s.learningBy.near++;
    else s.learningBy.mid++;
  }
  return s;
}

// 匯入紀錄用：只留下存在的字與合法欄位，格式不對就丟錯
function sanitizeProgress(data, validIds) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('紀錄格式不正確');
  const num = (v) => Number.isFinite(v) && v >= 0;
  const out = {};
  for (const [id, p] of Object.entries(data)) {
    if (!validIds.has(id) || !p || typeof p !== 'object') continue;
    if (!['seen', 'correct', 'wrong', 'streak', 'lastSeen'].every((k) => num(p[k]))) continue;
    out[id] = {
      seen: p.seen, correct: p.correct, wrong: p.wrong, streak: p.streak, lastSeen: p.lastSeen,
      lastResult: p.lastResult === 'wrong' ? 'wrong' : p.lastResult === 'correct' ? 'correct' : null,
    };
  }
  return out;
}

module.exports = { status, toMastery, weight, pickCards, buildOptions, buildQuiz, recordAnswer, filterCards, sections, stats, sanitizeProgress, MASTERED_STREAK };

window.VocabQuiz = module.exports;
})();
