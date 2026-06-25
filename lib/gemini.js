// Google Gemini API 呼叫封裝。
// 接收一張裁切後的 PNG（base64，不含 data URL 前綴），回傳結構化單字資訊。

const API_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// 可重試的暫時性錯誤碼（429 限流、5xx 伺服器端過載/異常）。
const RETRYABLE = new Set([429, 500, 502, 503, 504]);

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * 包裝 fetch，對暫時性錯誤（429/5xx）做指數退避重試。
 * @param {string} url
 * @param {RequestInit} options
 * @param {number} retries 重試次數（不含第一次）
 */
async function fetchWithRetry(url, options, retries = 3) {
  let lastRes = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    let res;
    try {
      res = await fetch(url, options);
    } catch (netErr) {
      // 網路層錯誤：最後一次才拋出。
      if (attempt === retries) throw netErr;
      await sleep(500 * 2 ** attempt);
      continue;
    }
    if (res.ok || !RETRYABLE.has(res.status) || attempt === retries) {
      return res;
    }
    lastRes = res;
    // 退避：0.8s、1.6s、3.2s …（加上抖動避免同時重試）。
    const delay = 800 * 2 ** attempt + Math.floor(Math.random() * 300);
    await sleep(delay);
  }
  return lastRes;
}

// 強制結構化 JSON 輸出的 schema。
const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    word: { type: "string" },
    translation: { type: "string" },
    partOfSpeech: { type: "string" },
    exampleEn: { type: "string" },
    exampleZh: { type: "string" },
  },
  required: ["word", "translation", "partOfSpeech", "exampleEn", "exampleZh"],
};

function buildPrompt(targetLang) {
  const lang = targetLang || "繁體中文";
  return [
    "你是一個英語字典助理。圖片中包含一個或數個英文單字，",
    "請辨識出其中「最主要、最完整」的那一個英文單字（忽略雜訊與標點）。",
    "針對該單字輸出以下欄位：",
    `- word：辨識出的英文單字（原形，小寫，去除標點）。`,
    `- translation：該單字的${lang}翻譯。`,
    `- partOfSpeech：該單字的詞性，使用${lang}（例如：名詞、動詞、形容詞）。`,
    `- exampleEn：一個自然、實用的英文例句，必須包含該單字。`,
    `- exampleZh：上述英文例句的${lang}翻譯。`,
    "若圖片中無法辨識出任何英文單字，word 請回傳空字串。",
  ].join("\n");
}

/**
 * 去除可能的 data URL 前綴，只留 base64 內容。
 */
function stripDataUrl(base64) {
  const idx = base64.indexOf(",");
  return base64.startsWith("data:") && idx !== -1 ? base64.slice(idx + 1) : base64;
}

/**
 * 呼叫 Gemini 辨識並翻譯圖片中的英文單字。
 * @param {Object} opts
 * @param {string} opts.apiKey
 * @param {string} opts.model
 * @param {string} opts.imageBase64 PNG base64（可含或不含 data URL 前綴）
 * @param {string} [opts.targetLang]
 * @returns {Promise<{word,translation,partOfSpeech,exampleEn,exampleZh}>}
 */
export async function recognizeWord({ apiKey, model, imageBase64, targetLang }) {
  if (!apiKey) throw new Error("尚未設定 API Key");
  const usedModel = model || "gemini-2.5-flash";
  const url = `${API_BASE}/${usedModel}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const body = {
    contents: [
      {
        role: "user",
        parts: [
          { text: buildPrompt(targetLang) },
          {
            inline_data: {
              mime_type: "image/png",
              data: stripDataUrl(imageBase64),
            },
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.2,
    },
  };

  const res = await fetchWithRetry(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    let detail = "";
    try {
      const err = await res.json();
      detail = err?.error?.message || "";
    } catch (_) {
      /* ignore */
    }
    const hint = RETRYABLE.has(res.status) ? "（伺服器忙碌，請稍後再試或換個模型）" : "";
    throw new Error(`Gemini API 錯誤 (${res.status})${detail ? "：" + detail : ""}${hint}`);
  }

  const json = await res.json();
  const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini 沒有回傳可解析的內容");

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (_) {
    throw new Error("Gemini 回傳的內容無法解析為 JSON");
  }

  if (!parsed.word || !parsed.word.trim()) {
    throw new Error("無法從選取範圍辨識出英文單字，請重新框選。");
  }

  return {
    word: parsed.word.trim(),
    translation: parsed.translation || "",
    partOfSpeech: parsed.partOfSpeech || "",
    exampleEn: parsed.exampleEn || "",
    exampleZh: parsed.exampleZh || "",
  };
}

/**
 * 輕量測試 API Key 是否有效（純文字請求）。
 */
export async function testApiKey({ apiKey, model }) {
  if (!apiKey) throw new Error("請先輸入 API Key");
  const usedModel = model || "gemini-2.5-flash";
  const url = `${API_BASE}/${usedModel}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetchWithRetry(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: "ping" }] }],
      generationConfig: { maxOutputTokens: 5 },
    }),
  });
  if (!res.ok) {
    let detail = "";
    try {
      const err = await res.json();
      detail = err?.error?.message || "";
    } catch (_) {
      /* ignore */
    }
    const hint = RETRYABLE.has(res.status) ? "（伺服器忙碌，請稍後再試或換個模型）" : "";
    throw new Error(`連線失敗 (${res.status})${detail ? "：" + detail : ""}${hint}`);
  }
  return true;
}
