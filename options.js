// 設定頁：載入／儲存 API Key、模型、語言；測試連線。
import { getSettings, saveSettings } from "./lib/storage.js";
import { testApiKey } from "./lib/gemini.js";

const $ = (id) => document.getElementById(id);
const apiKeyEl = $("apiKey");
const modelEl = $("model");
const targetLangEl = $("targetLang");
const statusEl = $("status");

function setStatus(text, kind = "info") {
  statusEl.textContent = text;
  statusEl.className = `status ${kind}`;
}

async function load() {
  const s = await getSettings();
  apiKeyEl.value = s.apiKey || "";
  modelEl.value = s.model || "gemini-2.5-flash";
  targetLangEl.value = s.targetLang || "繁體中文";
}

$("toggleKey").addEventListener("click", () => {
  const showing = apiKeyEl.type === "text";
  apiKeyEl.type = showing ? "password" : "text";
  $("toggleKey").textContent = showing ? "顯示" : "隱藏";
});

$("save").addEventListener("click", async () => {
  await saveSettings({
    apiKey: apiKeyEl.value.trim(),
    model: modelEl.value,
    targetLang: targetLangEl.value,
  });
  setStatus("✓ 已儲存", "ok");
});

$("test").addEventListener("click", async () => {
  const apiKey = apiKeyEl.value.trim();
  if (!apiKey) {
    setStatus("請先輸入 API Key", "err");
    return;
  }
  setStatus("測試中…", "info");
  try {
    await testApiKey({ apiKey, model: modelEl.value });
    setStatus("✓ 連線成功", "ok");
  } catch (err) {
    setStatus(err?.message || "連線失敗", "err");
  }
});

load();
