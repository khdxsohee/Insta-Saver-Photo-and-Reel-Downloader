// inject.js ko page ke MAIN world context mein inject karta hai
(() => {
  const s = document.createElement("script");
  s.src = chrome.runtime.getURL("inject.js");
  s.addEventListener("load", () => s.remove());
  (document.head || document.documentElement).appendChild(s);
})();