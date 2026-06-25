# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Chrome Manifest V3 extension that lets users draw a rectangle over any webpage, OCR-translates the English word inside it via Google Gemini (vision), and saves it as a flashcard. UI and Gemini output are Traditional Chinese.

## Build / run / test

There is **no build step, bundler, package manager, or test suite** — it is plain HTML/CSS/JS loaded directly by Chrome. To develop:

1. `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select this folder.
2. After editing any file, click the extension's **reload** icon on that page. Background/manifest changes always require a reload; content-script changes also require reloading the *target tab*.
3. `manifest.json` changes to `suggested_key` only apply on fresh install — rebind manually at `chrome://extensions/shortcuts`.

There is no linting/formatting config. Match existing style.

## Architecture

The flow is **content script ↔ background service worker**, message-passing only. Understanding the split is the key to this codebase:

- **content.js** runs in the page, has DOM/canvas, but is subject to the page's CSP. It draws the selection overlay, and after capture **crops** the screenshot with a `<canvas>` (the service worker has no DOM, so cropping *must* happen here).
- **background.js** is an ES-module service worker. It owns everything the page can't do: `chrome.tabs.captureVisibleTab`, the `fetch` to Gemini (done here to **bypass page CSP/CORS**), `chrome.storage`, context menu, and the keyboard command.

End-to-end OCR sequence:
1. `toggle-ocr` command or context menu → background `startSelection(tabId)` sends `start-selection` to content. If the content script isn't there yet (e.g. a tab open before install), background falls back to `chrome.scripting.executeScript`/`insertCSS` then retries.
2. content draws overlay, user drags, `mouseup` → overlay is removed *before* capture so it isn't in the screenshot.
3. content → background `capture-visible-tab` → returns full-viewport PNG dataURL.
4. content crops to the selection, **scaling rect coords by `window.devicePixelRatio`** (required — `captureVisibleTab` returns device pixels; skipping this mis-crops on Retina/HiDPI).
5. content → background `recognize` with cropped base64. Background reads settings, calls `recognizeWord`, saves via `addWord`, returns the saved record.
6. content shows a translation card (loading / result / no-key / error states).

### Module loading rules (easy to break)

`lib/storage.js` and `lib/gemini.js` are **ES modules** shared by background and the extension pages:
- `background.js` imports them because it's declared `"type": "module"` in the manifest.
- `options.html` / `wordlist.html` load their scripts as `<script type="module">`.
- **content.js is NOT a module** (content scripts can't be) — it must not `import`, so it talks to lib code only indirectly, via messages to background. Don't try to import lib into content.js.

### Data & external API

- Storage is `chrome.storage.local`. Word records: `{ id, word, translation, partOfSpeech, exampleEn, exampleZh, createdAt, pinned }` under key `words`; settings (`apiKey`, `model`, `targetLang`) under `settings`. All CRUD + sort (pinned first, then newest) lives in `lib/storage.js` — use it, don't touch `chrome.storage` directly elsewhere.
- `wordlist.js` re-renders reactively via `chrome.storage.onChanged`; mutations just write storage and let the listener repaint.
- `lib/gemini.js` forces structured output with `responseMimeType: "application/json"` + `responseSchema`, and wraps every call in `fetchWithRetry` (exponential backoff on 429/5xx — Gemini 503 overloads are common). The API key lives only in local storage and is sent only to the Gemini endpoint.

## Gotchas

- Special pages (`chrome://`, Chrome Web Store) can't have content scripts injected — selection silently won't start there; this is a browser limit.
- `host_permissions` includes `<all_urls>` so `captureVisibleTab` works without a fresh user gesture and the Gemini fetch is allowed.
