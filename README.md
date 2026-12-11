<p align="center"><img src="docs/screenshots/icon.png" width="96" alt="多益字卡 icon"></p>

<h1 align="center">多益字卡</h1>

<p align="center">用 Markdown 單字表出題的本機背單字網站：會記住你考過哪些字，不會的多考、會的少考、沒考過的一定輪到。</p>

<p align="center"><img src="docs/screenshots/home.jpg" width="720" alt="首頁"></p>

<p align="center">👉 <b>線上版：<a href="https://wyc915.github.io/Memorizing/">https://wyc915.github.io/Memorizing/</a></b>（GitHub Pages，免安裝，紀錄存在瀏覽器）</p>

## 功能

### 兩種測驗：看英文、聽英文，都選中文

- 4 選 1，每次測驗的題目順序和選項位置都會打亂。
- 易混淆字（例如 inspect / expect / suspect）會優先用同組的字當干擾選項，專門練辨別。
- 聽力模式只播發音、不顯示拼字，作答後才揭曉單字。
- 鍵盤操作：`1`–`4` 作答、`Enter` 下一題、`R` 重播發音。

| 看英文選中文 | 聽英文選中文（手機） |
|---|---|
| <img src="docs/screenshots/quiz-read.jpg" width="480" alt="看英文選中文"> | <img src="docs/screenshots/mobile-listen.jpg" width="220" alt="聽英文選中文"> |

### 會記憶的抽題

每個字都記錄考過幾次、答對幾次、連續答對幾次，存在 `progress.json`，多次測驗之間會延續：

| 狀態 | 出題方式 |
|---|---|
| 上次答錯 | 下一次測驗**一定**會出現 |
| 未考 | 每次測驗約 7 成題目保留給它們，確保全部都會輪到 |
| 學習中 | 依連續答對次數降低出現機率 |
| 已熟記（連續答對 3 次） | 很少出現，隔越久才會慢慢提高機率來複習 |

測驗前可以選題數（10／20／30）、難度（🟢 基礎／🟡 550 必考／🔴 650 挑戰）和章節。

### 考完列出答錯的字

結果頁顯示分數，並列出每個答錯的字、正確答案和你選的答案，每個字都能按 🔊 聽發音。

<p align="center"><img src="docs/screenshots/result.jpg" width="640" alt="測驗結果"></p>

### 單字列表

依章節列出所有單字，可以搜尋英文或中文，也可以篩選未考／學習中／快熟記／已熟記，每個字都有讀音按鈕。學習中的字會用三顆進度點顯示已連續答對幾次（例如「●●○ 差 1 次」），首頁也會把學習中的字分成差 1 次、差 2 次、剛答錯，點「看這些字」就能直接列出快熟記的字。頁面最下方可以**匯出／匯入學習紀錄**（JSON 檔），用來備份，或在電腦版和線上版之間搬移紀錄。

<p align="center"><img src="docs/screenshots/words.jpg" width="720" alt="單字列表"></p>

### 手機也好用

版面會依螢幕寬度調整，也支援「加入主畫面」，像 App 一樣從 icon 全螢幕打開。

<p align="center"><img src="docs/screenshots/mobile-home.jpg" width="240" alt="手機首頁"></p>

## 啟動

需要 Node.js 18 以上，不必安裝任何套件。

```bash
node server.js
```

打開 http://localhost:3000 就能使用。要換 port 或另外指定紀錄檔，可以設定環境變數 `PORT` 和 `PROGRESS_FILE`。

### 在手機上使用（Tailscale）

電腦和手機都登入同一個 Tailscale 帳號後，在電腦執行：

```bash
tailscale serve --bg --https=3443 http://127.0.0.1:3000
```

手機打開 `https://<你的電腦名稱>.<tailnet>.ts.net:3443/` 即可，只有你的 tailnet 能連。不再需要時執行 `tailscale serve --https=3443 off` 關閉。

## GitHub Pages 線上版

`gh-pages` 分支放的是純靜態版本：單字表預先轉成 `words.json`，抽題邏輯直接在瀏覽器執行，學習紀錄存在該瀏覽器的 localStorage。功能和電腦版相同，但**紀錄不會和電腦版互通**，換裝置或清除瀏覽器資料前請先在單字列表頁匯出。

更新單字或程式後重新部署：

```bash
node scripts/build-static.js     # 產生 dist/
cd dist
git init -b gh-pages && git add -A && git commit -m "Deploy"
git push -f https://github.com/wyc915/Memorizing.git gh-pages
```

## 單字表格式

伺服器啟動時會讀取專案根目錄的單字 `.md` 檔（目前是 `TOEIC-高頻單字與易混淆字-完整版.md`），修改後重新啟動就會更新題目。支援三種表格：

```markdown
## 1. 辦公室與一般業務 🟢

| 單字 | 意思 | 單字 | 意思 |
|---|---|---|---|
| deadline | 截止日期 | supervisor | 主管 |

## 12. Part 5 常考搭配詞 🟡

| 搭配 | 意思 |
|---|---|
| **place** an order | 下訂單 |

## 13. 易混淆字 🔴

| 字組 | 差別 |
|---|---|
| **inspect** / **expect** / **suspect** | 檢查 / 預期 / 懷疑 |
```

- 章節標題要有編號（`## 1.`），標題最後的 🟢🟡🔴 代表難度。
- 表頭含「搭配」的會整組當一題，含「字組」的會拆成個別單字。

## 專案結構

```
server.js            Node.js 內建 http 伺服器與 API
lib/parser.js        解析 Markdown 單字表
lib/quiz.js          加權抽題、選項產生、學習紀錄
public/              前端頁面（HTML / CSS / JS）、icon、manifest
static/local-api.js  靜態版用：在瀏覽器裡模擬 API，紀錄存 localStorage
scripts/build-static.js  產生 GitHub Pages 用的 dist/
test/app.test.js     解析與抽題邏輯的測試
```

## 測試

```bash
node --test test/
```
