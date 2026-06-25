// 單字列表頁：渲染卡片、刪除、置頂，並即時同步 storage 變更。
import { getWords, deleteWord, togglePin, WORDS_KEY } from "./lib/storage.js";

const grid = document.getElementById("grid");
const emptyEl = document.getElementById("empty");
const countEl = document.getElementById("count");

document.getElementById("open-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function cardTemplate(w) {
  return `
    ${w.pinned ? '<span class="pin-badge">📌 置頂</span>' : ""}
    <div class="word">${escapeHtml(w.word)}</div>
    ${w.partOfSpeech ? `<span class="pos">${escapeHtml(w.partOfSpeech)}</span>` : ""}
    <div class="trans">${escapeHtml(w.translation)}</div>
    <div class="example">
      <div class="ex-en">${escapeHtml(w.exampleEn)}</div>
      <div class="ex-zh">${escapeHtml(w.exampleZh)}</div>
    </div>
    <div class="card-actions">
      <button class="btn-pin" data-id="${w.id}" data-act="pin">
        ${w.pinned ? "取消置頂" : "置頂"}
      </button>
      <button class="btn-del" data-id="${w.id}" data-act="del">刪除</button>
    </div>
  `;
}

async function render() {
  const words = await getWords();
  countEl.textContent = String(words.length);

  if (!words.length) {
    grid.innerHTML = "";
    emptyEl.hidden = false;
    return;
  }
  emptyEl.hidden = true;

  grid.innerHTML = "";
  for (const w of words) {
    const el = document.createElement("div");
    el.className = `card${w.pinned ? " pinned" : ""}`;
    el.innerHTML = cardTemplate(w);
    grid.appendChild(el);
  }
}

// 事件委派處理刪除／置頂。
grid.addEventListener("click", async (e) => {
  const btn = e.target.closest("button[data-act]");
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.act === "del") {
    await deleteWord(id);
  } else if (btn.dataset.act === "pin") {
    await togglePin(id);
  }
  // storage.onChanged 會觸發重繪
});

// 任何來源（其他分頁、background）修改單字時即時更新。
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[WORDS_KEY]) {
    render();
  }
});

render();
