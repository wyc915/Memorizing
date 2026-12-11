'use strict';
// 解析 TOEIC 單字 md，產生卡片陣列。
// 卡片：{ id, word, meaning, section, sectionNo, level, kind, group }
//   kind: 'word' | 'phrase' | 'confusing'
//   group: 易混淆字組的識別碼（同組互為干擾選項）

const LEVELS = { '🟢': 'basic', '🟡': 'core', '🔴': 'challenge' };

function stripMd(s) {
  return s.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
}

function splitCells(line) {
  const t = line.trim();
  if (!t.startsWith('|')) return null;
  return t.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

function hasCJK(s) {
  return /[㐀-鿿]/.test(s);
}

// 把易混淆字組拆成個別卡片；拆不出來就回傳 null
function splitConfusing(wordsCell, diffCell) {
  const words = stripMd(wordsCell).split(/\s*\/\s*/).filter(Boolean);
  const diff = stripMd(diffCell);
  if (words.length < 2) return null;
  let segs = diff.split(/\s*；\s*/).filter(Boolean);
  if (segs.length !== words.length) segs = diff.split(/\s*\/\s*/).filter(Boolean);
  if (segs.length !== words.length) return null;
  return words.map((w, i) => {
    let m = segs[i];
    // 段落以該字開頭時，去掉開頭的英文字，只留意思
    if (m.toLowerCase().startsWith(w.toLowerCase() + ' ')) m = m.slice(w.length).trim();
    else if (m.toLowerCase() === w.toLowerCase()) m = diff;
    return { word: w, meaning: hideWord(m, w) };
  });
}

// 意思裡若出現英文答案本身，拿掉含該字的括號說明，或以底線遮住
function hideWord(meaning, word) {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${esc}\\b`, 'i');
  if (!re.test(meaning)) return meaning;
  let m = meaning.replace(new RegExp(`（[^）]*\\b${esc}\\b[^）]*）`, 'gi'), '').trim();
  m = m.replace(new RegExp(`\\b${esc}\\b`, 'gi'), '＿＿').trim();
  return m || meaning;
}

function parse(markdown) {
  const lines = markdown.replace(/^﻿/, '').split(/\r?\n/);
  const cards = [];
  const seen = new Set();
  let section = null;
  let header = null; // 目前表格的表頭

  const add = (card) => {
    if (!card.word || !card.meaning) return;
    let id = `${card.sectionNo}:${card.word.toLowerCase()}`;
    if (seen.has(id)) return;
    seen.add(id);
    cards.push({ id, ...card });
  };

  for (const line of lines) {
    const h = line.match(/^##\s+(\d+)\.\s+(.+?)\s*([🟢🟡🔴])?\s*$/u);
    if (line.startsWith('#')) {
      header = null;
      if (h) {
        section = { no: Number(h[1]), title: h[2].trim(), level: LEVELS[h[3]] || 'core' };
      } else {
        section = null; // 非編號章節（使用方式、背誦建議等）不出題
      }
      continue;
    }
    if (!section) continue;
    const cells = splitCells(line);
    if (!cells) { header = null; continue; }
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue; // 分隔列
    if (!header) { header = cells; continue; }

    const base = { section: section.title, sectionNo: section.no, level: section.level };
    const headText = header.join('|');
    if (headText.includes('字組')) {
      const group = `${section.no}:${stripMd(cells[0])}`;
      const parts = splitConfusing(cells[0], cells[1] || '');
      if (parts) {
        parts.forEach((p) => add({ ...base, word: p.word, meaning: p.meaning, kind: 'confusing', group }));
      } else {
        add({ ...base, word: stripMd(cells[0]), meaning: stripMd(cells[1] || ''), kind: 'confusing', group });
      }
    } else if (headText.includes('搭配')) {
      add({ ...base, word: stripMd(cells[0]), meaning: stripMd(cells[1] || ''), kind: 'phrase', group: null });
    } else {
      for (let i = 0; i + 1 < cells.length; i += 2) {
        const word = stripMd(cells[i]);
        const meaning = stripMd(cells[i + 1]);
        if (word && meaning && hasCJK(meaning)) add({ ...base, word, meaning, kind: 'word', group: null });
      }
    }
  }
  return cards;
}

module.exports = { parse, splitConfusing };
