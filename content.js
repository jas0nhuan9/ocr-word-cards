// Content script：繪製選取框、裁切截圖、顯示翻譯小卡。
// 同時由 manifest content_scripts 與背景 executeScript 注入，故以旗標避免重複初始化。
(() => {
  if (window.__ocrxInjected) return;
  window.__ocrxInjected = true;

  let overlay = null;
  let box = null;
  let startX = 0;
  let startY = 0;
  let selecting = false;

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "start-selection") {
      beginSelection();
    }
  });

  function beginSelection() {
    if (overlay) return; // 已在選取中
    overlay = document.createElement("div");
    overlay.className = "ocrx-overlay";

    const hint = document.createElement("div");
    hint.className = "ocrx-hint";
    hint.textContent = "拖曳框選英文單字 · 按 Esc 取消";
    overlay.appendChild(hint);

    box = document.createElement("div");
    box.className = "ocrx-box";
    box.style.display = "none";
    overlay.appendChild(box);

    document.documentElement.appendChild(overlay);

    overlay.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mousemove", onMouseMove, true);
    window.addEventListener("mouseup", onMouseUp, true);
    window.addEventListener("keydown", onKeyDown, true);
  }

  function endSelection() {
    if (!overlay) return;
    overlay.removeEventListener("mousedown", onMouseDown);
    window.removeEventListener("mousemove", onMouseMove, true);
    window.removeEventListener("mouseup", onMouseUp, true);
    window.removeEventListener("keydown", onKeyDown, true);
    overlay.remove();
    overlay = null;
    box = null;
    selecting = false;
  }

  function onKeyDown(e) {
    if (e.key === "Escape") {
      e.preventDefault();
      endSelection();
    }
  }

  function onMouseDown(e) {
    if (e.button !== 0) return;
    e.preventDefault();
    selecting = true;
    startX = e.clientX;
    startY = e.clientY;
    box.style.display = "block";
    updateBox(e.clientX, e.clientY);
  }

  function onMouseMove(e) {
    if (!selecting) return;
    e.preventDefault();
    updateBox(e.clientX, e.clientY);
  }

  function updateBox(curX, curY) {
    const left = Math.min(startX, curX);
    const top = Math.min(startY, curY);
    const width = Math.abs(curX - startX);
    const height = Math.abs(curY - startY);
    box.style.left = `${left}px`;
    box.style.top = `${top}px`;
    box.style.width = `${width}px`;
    box.style.height = `${height}px`;
  }

  async function onMouseUp(e) {
    if (!selecting) return;
    selecting = false;
    e.preventDefault();

    const rect = {
      left: Math.min(startX, e.clientX),
      top: Math.min(startY, e.clientY),
      width: Math.abs(e.clientX - startX),
      height: Math.abs(e.clientY - startY),
    };

    endSelection();

    if (rect.width < 6 || rect.height < 6) {
      return; // 視為誤點，忽略
    }

    showCard(rect, { state: "loading" });

    try {
      const imageBase64 = await captureAndCrop(rect);
      const resp = await chrome.runtime.sendMessage({
        type: "recognize",
        imageBase64,
      });
      if (resp?.ok) {
        showCard(rect, { state: "result", data: resp.result });
      } else if (resp?.code === "NO_API_KEY") {
        showCard(rect, { state: "no-key", error: resp.error });
      } else {
        showCard(rect, { state: "error", error: resp?.error || "辨識失敗" });
      }
    } catch (err) {
      showCard(rect, { state: "error", error: err?.message || "發生錯誤" });
    }
  }

  // 請求背景截圖，並依 devicePixelRatio 裁切成選取範圍。
  async function captureAndCrop(rect) {
    const resp = await chrome.runtime.sendMessage({ type: "capture-visible-tab" });
    if (!resp?.ok) throw new Error(resp?.error || "截圖失敗");

    const img = await loadImage(resp.dataUrl);
    const dpr = window.devicePixelRatio || 1;

    const sx = Math.round(rect.left * dpr);
    const sy = Math.round(rect.top * dpr);
    const sw = Math.max(1, Math.round(rect.width * dpr));
    const sh = Math.max(1, Math.round(rect.height * dpr));

    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    return canvas.toDataURL("image/png");
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("截圖載入失敗"));
      img.src = src;
    });
  }

  // ---- 翻譯小卡 ----
  let card = null;

  function removeCard() {
    if (card) {
      card.remove();
      card = null;
      document.removeEventListener("mousedown", onOutsideClick, true);
    }
  }

  function onOutsideClick(e) {
    if (card && !card.contains(e.target)) removeCard();
  }

  function showCard(rect, opts) {
    removeCard();
    card = document.createElement("div");
    card.className = "ocrx-card";

    const close = document.createElement("button");
    close.className = "ocrx-card-close";
    close.textContent = "×";
    close.title = "關閉";
    close.addEventListener("click", removeCard);
    card.appendChild(close);

    const body = document.createElement("div");
    body.className = "ocrx-card-body";
    card.appendChild(body);

    if (opts.state === "loading") {
      body.innerHTML = `<div class="ocrx-loading"><span class="ocrx-spinner"></span>辨識中…</div>`;
    } else if (opts.state === "no-key") {
      body.innerHTML = `<div class="ocrx-msg">${escapeHtml(opts.error || "尚未設定 API Key")}</div>`;
      const btn = document.createElement("button");
      btn.className = "ocrx-link-btn";
      btn.textContent = "前往設定";
      btn.addEventListener("click", () => {
        chrome.runtime.sendMessage({ type: "open-options" });
        removeCard();
      });
      body.appendChild(btn);
    } else if (opts.state === "error") {
      body.innerHTML = `<div class="ocrx-msg ocrx-err">${escapeHtml(opts.error || "辨識失敗")}</div>`;
    } else if (opts.state === "result") {
      const d = opts.data || {};
      body.innerHTML = `
        <div class="ocrx-word">${escapeHtml(d.word)}</div>
        <div class="ocrx-trans">${escapeHtml(d.partOfSpeech)} ${escapeHtml(d.translation)}</div>
        <div class="ocrx-ex-en">${escapeHtml(d.exampleEn)}</div>
        <div class="ocrx-ex-zh">${escapeHtml(d.exampleZh)}</div>
        <div class="ocrx-saved">✓ 已加入單字卡</div>
      `;
    }

    document.documentElement.appendChild(card);
    positionCard(rect);
    setTimeout(() => {
      document.addEventListener("mousedown", onOutsideClick, true);
    }, 0);
  }

  function positionCard(rect) {
    const margin = 8;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    let left = rect.left;
    let top = rect.top + rect.height + margin;

    if (top + ch > window.innerHeight) {
      top = Math.max(margin, rect.top - ch - margin);
    }
    if (left + cw > window.innerWidth) {
      left = Math.max(margin, window.innerWidth - cw - margin);
    }
    card.style.left = `${Math.max(margin, left)}px`;
    card.style.top = `${Math.max(margin, top)}px`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
})();
