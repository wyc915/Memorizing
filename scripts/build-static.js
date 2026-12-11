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
fs.writeFileSync(path.join(OUT, 'README.md'), `# 多益字卡（GitHub Pages 網站檔）

這個分支是 \`node scripts/build-static.js\` 自動產生的靜態網站，請不要直接修改。

- 線上版：https://wyc915.github.io/Memorizing/
- 原始碼與說明：[main 分支](https://github.com/wyc915/Memorizing/tree/main)

收錄 ${cards.length} 個單字。學習紀錄存在瀏覽器的 localStorage，可在「單字列表」頁最下方匯出／匯入。
`);
console.log(`已產生 dist/（${cards.length} 個單字）`);
