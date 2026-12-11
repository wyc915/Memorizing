'use strict';
// 產生 GitHub Pages 用的純靜態網站到 dist/：node scripts/build-static.js
const fs = require('fs');
const path = require('path');
const { parse } = require('../lib/parser');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist');

const mdName = fs.readdirSync(ROOT).find((f) => f.endsWith('.md') && !/^readme/i.test(f));
if (!mdName) throw new Error('找不到單字 .md 檔');
const cards = parse(fs.readFileSync(path.join(ROOT, mdName), 'utf8'));

fs.rmSync(OUT, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), OUT, { recursive: true });

fs.writeFileSync(path.join(OUT, 'words.json'), JSON.stringify({ source: mdName, cards }));

// lib/quiz.js 是 CommonJS，包一層讓瀏覽器可以用 window.VocabQuiz
const quizSrc = fs.readFileSync(path.join(ROOT, 'lib', 'quiz.js'), 'utf8');
fs.writeFileSync(path.join(OUT, 'quiz-lib.js'),
  `(function () {\nconst module = { exports: {} };\n${quizSrc}\nwindow.VocabQuiz = module.exports;\n})();\n`);
fs.copyFileSync(path.join(ROOT, 'static', 'local-api.js'), path.join(OUT, 'local-api.js'));

const indexFile = path.join(OUT, 'index.html');
const html = fs.readFileSync(indexFile, 'utf8');
const tag = '<script src="app.js"></script>';
if (!html.includes(tag)) throw new Error('index.html 找不到 app.js 的 script 標籤');
fs.writeFileSync(indexFile, html.replace(tag,
  '<script src="quiz-lib.js"></script>\n<script src="local-api.js"></script>\n' + tag));

fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`已產生 dist/（${cards.length} 個單字）`);
