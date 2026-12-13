'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { parse } = require('../lib/parser');
const quiz = require('../lib/quiz');

const md = fs.readFileSync(path.join(__dirname, '..', 'TOEIC-高頻單字與易混淆字-完整版.md'), 'utf8');
const cards = parse(md);
const find = (w) => cards.find((c) => c.word === w);

test('parser: 雙欄表兩個字都會拆出來', () => {
  assert.strictEqual(find('deadline').meaning, '截止日期');
  assert.strictEqual(find('supervisor').meaning, '主管');
  assert.strictEqual(find('deadline').level, 'basic');
});

test('parser: 搭配詞去掉粗體成一張卡', () => {
  assert.strictEqual(find('place an order').meaning, '下訂單');
  assert.strictEqual(find('place an order').kind, 'phrase');
});

test('parser: 易混淆字拆成個別卡並同組', () => {
  const a = find('inspect'), b = find('suspect');
  assert.strictEqual(a.meaning, '檢查');
  assert.strictEqual(b.meaning, '懷疑');
  assert.strictEqual(a.group, b.group);
});

test('parser: 意思不洩漏英文答案', () => {
  for (const c of cards) {
    const re = new RegExp(`\\b${c.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    assert.ok(!re.test(c.meaning), `${c.word} => ${c.meaning}`);
  }
});

test('parser: 非編號章節不出題、id 唯一', () => {
  assert.ok(cards.length > 400);
  assert.strictEqual(new Set(cards.map((c) => c.id)).size, cards.length);
});

test('buildOptions: 4 個不重複選項且含正解', () => {
  for (const c of cards) {
    const { options, answer } = quiz.buildOptions(c, cards);
    assert.strictEqual(options.length, 4);
    assert.strictEqual(new Set(options).size, 4);
    assert.strictEqual(options[answer], c.meaning);
  }
});

test('buildOptions: 易混淆字優先用同組當干擾', () => {
  const c = find('inspect');
  const { options } = quiz.buildOptions(c, cards);
  assert.ok(options.includes('預期') && options.includes('懷疑'));
});

test('pickCards: 上次答錯的字一定會被考到', () => {
  const progress = {};
  const wrong = cards.slice(0, 5);
  wrong.forEach((c) => quiz.recordAnswer(progress, c.id, false));
  const picked = quiz.pickCards(cards, progress, 20).map((c) => c.id);
  for (const c of wrong) assert.ok(picked.includes(c.id));
  assert.strictEqual(new Set(picked).size, 20);
});

test('pickCards: 熟記的字很少出現，未考的字優先', () => {
  const progress = {};
  const now = Date.now();
  const half = cards.slice(0, Math.floor(cards.length / 2));
  half.forEach((c) => { for (let i = 0; i < quiz.MASTERED_STREAK; i++) quiz.recordAnswer(progress, c.id, true, now); });
  let masteredPicked = 0;
  for (let r = 0; r < 20; r++) {
    const picked = quiz.pickCards(cards, progress, 20, { now });
    masteredPicked += picked.filter((c) => progress[c.id]).length;
  }
  assert.ok(masteredPicked < 20, `mastered picked ${masteredPicked} / 400`);
});

test('多次測驗後全部字都會被考到', () => {
  const progress = {};
  const asked = new Set();
  const rounds = Math.ceil(cards.length / 14) + 2; // 每回至少 14 個新字
  for (let r = 0; r < rounds; r++) {
    for (const c of quiz.pickCards(cards, progress, 20)) {
      asked.add(c.id);
      quiz.recordAnswer(progress, c.id, true);
    }
  }
  assert.strictEqual(asked.size, cards.length);
});

test('recordAnswer: 答錯 streak 歸零', () => {
  const p = {};
  quiz.recordAnswer(p, 'x', true);
  quiz.recordAnswer(p, 'x', true);
  quiz.recordAnswer(p, 'x', false);
  assert.deepStrictEqual([p.x.seen, p.x.streak, p.x.lastResult], [3, 0, 'wrong']);
});

test('sanitizeProgress: 只保留合法的字與欄位', () => {
  const ids = new Set(['1:a', '1:b']);
  const out = quiz.sanitizeProgress({
    '1:a': { seen: 3, correct: 2, wrong: 1, streak: 1, lastSeen: 1700000000000, lastResult: 'correct', extra: 'x' },
    '1:b': { seen: 'oops' },
    'zz:unknown': { seen: 1, correct: 1, wrong: 0, streak: 1, lastSeen: 1, lastResult: 'correct' },
  }, ids);
  assert.deepStrictEqual(Object.keys(out), ['1:a']);
  assert.deepStrictEqual(out['1:a'], { seen: 3, correct: 2, wrong: 1, streak: 1, lastSeen: 1700000000000, lastResult: 'correct' });
  assert.throws(() => quiz.sanitizeProgress(null, ids));
  assert.throws(() => quiz.sanitizeProgress([1, 2], ids));
});

test('stats / sections 統計', () => {
  const progress = {};
  quiz.recordAnswer(progress, cards[0].id, true);
  const s = quiz.stats(cards, progress);
  assert.strictEqual(s.total, cards.length);
  assert.strictEqual(s.learning, 1);
  assert.strictEqual(s.new, cards.length - 1);
  const secs = quiz.sections(cards, progress);
  assert.strictEqual(secs.reduce((a, x) => a + x.count, 0), cards.length);
  assert.strictEqual(secs.reduce((a, x) => a + x.newCount, 0), cards.length - 1);
  const first = secs.find((x) => x.no === cards[0].sectionNo);
  assert.strictEqual(first.newCount, first.count - 1);
  assert.strictEqual(quiz.sections(cards).reduce((a, x) => a + x.newCount, 0), cards.length);
});

test('toMastery 與 stats.learningBy：依還差幾次答對分組', () => {
  const progress = {};
  const [a, b, c, d] = cards;
  const M = quiz.MASTERED_STREAK;
  assert.strictEqual(M, 2); // 連對 2 次算熟記
  quiz.recordAnswer(progress, a.id, true); // streak 1 → 差 1 次
  quiz.recordAnswer(progress, c.id, true); quiz.recordAnswer(progress, c.id, false); // streak 0 → 剛答錯
  for (let i = 0; i < M; i++) quiz.recordAnswer(progress, d.id, true); // 已熟記
  assert.deepStrictEqual([a, c, d].map((x) => quiz.toMastery(progress[x.id])), [1, M, 0]);
  assert.strictEqual(quiz.status(progress[d.id]), 'mastered');
  assert.strictEqual(progress[b.id], undefined);
  assert.strictEqual(quiz.toMastery(undefined), null);
  const s = quiz.stats(cards, progress);
  assert.deepStrictEqual(s.learningBy, { near: 1, mid: 0, reset: 1 });
  assert.strictEqual(s.learning, 2);
  assert.strictEqual(s.mastered, 1);
});
