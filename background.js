// Service worker：右鍵選單、快捷鍵、截圖、Gemini 呼叫、單字存檔與訊息路由。
import { addWord, getSettings } from "./lib/storage.js";
import { recognizeWord } from "./lib/gemini.js";

const CONTEXT_MENU_ID = "ocr-translate-selection";

// 安裝時建立右鍵選單。
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: CONTEXT_MENU_ID,
    title: "OCR 翻譯選取範圍",
    contexts: ["page", "selection", "image"],
  });
});

// 快捷鍵觸發。
chrome.commands.onCommand.addListener((command) => {
  if (command === "toggle-ocr") {
    startSelectionOnActiveTab();
  }
});

// 右鍵選單觸發。
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === CONTEXT_MENU_ID && tab?.id != null) {
    startSelection(tab.id);
  }
});

async function startSelectionOnActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id != null) startSelection(tab.id);
}

// 對指定分頁啟動選取；若 content script 尚未注入則先注入再重試。
async function startSelection(tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { type: "start-selection" });
  } catch (_) {
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: ["content.js"],
      });
      await chrome.scripting.insertCSS({
        target: { tabId },
        files: ["content.css"],
      });
      await chrome.tabs.sendMessage(tabId, { type: "start-selection" });
    } catch (err) {
      console.warn("無法在此頁面啟動 OCR：", err);
    }
  }
}

// 訊息路由。
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === "capture-visible-tab") {
    handleCapture(sender, sendResponse);
    return true; // 非同步回應
  }
  if (msg?.type === "recognize") {
    handleRecognize(msg, sendResponse);
    return true; // 非同步回應
  }
  if (msg?.type === "open-options") {
    chrome.runtime.openOptionsPage();
    return false;
  }
  return false;
});

async function handleCapture(sender, sendResponse) {
  try {
    const windowId = sender?.tab?.windowId;
    const dataUrl = await chrome.tabs.captureVisibleTab(windowId, {
      format: "png",
    });
    sendResponse({ ok: true, dataUrl });
  } catch (err) {
    sendResponse({ ok: false, error: err?.message || "截圖失敗" });
  }
}

async function handleRecognize(msg, sendResponse) {
  try {
    const settings = await getSettings();
    if (!settings.apiKey) {
      sendResponse({
        ok: false,
        code: "NO_API_KEY",
        error: "尚未設定 Gemini API Key，請至設定頁輸入。",
      });
      return;
    }
    const result = await recognizeWord({
      apiKey: settings.apiKey,
      model: settings.model,
      targetLang: settings.targetLang,
      imageBase64: msg.imageBase64,
    });
    const saved = await addWord(result);
    sendResponse({ ok: true, result: saved });
  } catch (err) {
    sendResponse({ ok: false, error: err?.message || "辨識失敗" });
  }
}
