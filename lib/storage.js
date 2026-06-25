// chrome.storage.local 的單字資料存取封裝。
// 單字結構：{ id, word, translation, partOfSpeech, exampleEn, exampleZh, createdAt, pinned }

const WORDS_KEY = "words";
const SETTINGS_KEY = "settings";

const DEFAULT_SETTINGS = {
  apiKey: "",
  model: "gemini-2.5-flash",
  targetLang: "繁體中文",
};

function genId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export async function getWords() {
  const data = await chrome.storage.local.get(WORDS_KEY);
  const words = Array.isArray(data[WORDS_KEY]) ? data[WORDS_KEY] : [];
  return sortWords(words);
}

export function sortWords(words) {
  return [...words].sort((a, b) => {
    if (!!b.pinned !== !!a.pinned) return b.pinned ? 1 : -1;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

export async function addWord(entry) {
  const data = await chrome.storage.local.get(WORDS_KEY);
  const words = Array.isArray(data[WORDS_KEY]) ? data[WORDS_KEY] : [];
  const record = {
    id: genId(),
    word: entry.word || "",
    translation: entry.translation || "",
    partOfSpeech: entry.partOfSpeech || "",
    exampleEn: entry.exampleEn || "",
    exampleZh: entry.exampleZh || "",
    createdAt: Date.now(),
    pinned: false,
  };
  words.push(record);
  await chrome.storage.local.set({ [WORDS_KEY]: words });
  return record;
}

export async function deleteWord(id) {
  const data = await chrome.storage.local.get(WORDS_KEY);
  const words = Array.isArray(data[WORDS_KEY]) ? data[WORDS_KEY] : [];
  await chrome.storage.local.set({ [WORDS_KEY]: words.filter((w) => w.id !== id) });
}

export async function togglePin(id) {
  const data = await chrome.storage.local.get(WORDS_KEY);
  const words = Array.isArray(data[WORDS_KEY]) ? data[WORDS_KEY] : [];
  const next = words.map((w) =>
    w.id === id ? { ...w, pinned: !w.pinned } : w
  );
  await chrome.storage.local.set({ [WORDS_KEY]: next });
}

export async function getSettings() {
  const data = await chrome.storage.local.get(SETTINGS_KEY);
  return { ...DEFAULT_SETTINGS, ...(data[SETTINGS_KEY] || {}) };
}

export async function saveSettings(settings) {
  const current = await getSettings();
  const merged = { ...current, ...settings };
  await chrome.storage.local.set({ [SETTINGS_KEY]: merged });
  return merged;
}

export { WORDS_KEY, SETTINGS_KEY, DEFAULT_SETTINGS };
