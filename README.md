# OCR 單字翻譯卡（Chrome Extension）

框選網頁上的英文單字，透過 Google Gemini 視覺模型即時 OCR + 翻譯成繁體中文，並收藏成單字卡。

## 功能

- **快捷鍵 / 右鍵選單啟用 OCR**：`Control + O`（Win/Linux：`Ctrl + O`），或在頁面按右鍵選「OCR 翻譯選取範圍」。
- **拖曳框選**：在畫面上拉出矩形框住英文單字（按 `Esc` 取消）。
- **即時翻譯小卡**：顯示中文翻譯、詞性、英文例句與例句中譯，並自動加入單字卡。
- **單字列表頁**：卡片式布局，可「置頂」與「刪除」。
- **設定頁**：輸入 Gemini API Key、選擇模型與翻譯語言（繁體／簡體）。

## 安裝（載入未封裝項目）

1. 開啟 Chrome → 網址列輸入 `chrome://extensions`。
2. 右上角開啟「開發人員模式」。
3. 點「載入未封裝項目」，選擇本資料夾。
4. 點擊工具列的擴充圖示 → 「設定」→ 貼上 Gemini API Key（可於
   [Google AI Studio](https://aistudio.google.com/app/apikey) 取得）→ 按「測試連線」確認 → 儲存。

## 使用

1. 到任意含英文的網頁，按 `Control + O`（Win/Linux：`Ctrl + O`）（或右鍵選單）。
2. 拖曳框選一個英文單字，放開滑鼠。
3. 畫面跳出翻譯小卡，同時該單字已收進單字卡。
4. 點擊擴充圖示 →「開啟單字列表」檢視、置頂或刪除。

## 檔案結構

| 檔案 | 說明 |
| --- | --- |
| `manifest.json` | Manifest V3 設定、權限、快捷鍵 |
| `background.js` | service worker：選單、快捷鍵、截圖、Gemini 呼叫、存檔 |
| `content.js` / `content.css` | 選取框繪製、截圖裁切、翻譯小卡 |
| `popup.html` / `popup.js` | 擴充面板：開啟列表 / 設定 |
| `options.html` / `options.js` | 設定頁：API Key、模型、語言 |
| `wordlist.html` / `wordlist.js` / `wordlist.css` | 單字卡列表頁 |
| `lib/storage.js` | `chrome.storage.local` 單字 CRUD |
| `lib/gemini.js` | Gemini API 呼叫封裝 |

## 備註

- API Key 僅儲存在本機 `chrome.storage.local`，除呼叫 Gemini 端點外不會上傳任何第三方。
- 高 DPI 螢幕的裁切已用 `devicePixelRatio` 校正。
- `chrome://`、Chrome 線上應用程式商店等特殊頁面無法注入，屬瀏覽器限制。
