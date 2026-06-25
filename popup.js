// 彈出面板：兩個入口按鈕。
document.getElementById("open-wordlist").addEventListener("click", () => {
  chrome.tabs.create({ url: chrome.runtime.getURL("wordlist.html") });
  window.close();
});

document.getElementById("open-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
  window.close();
});
