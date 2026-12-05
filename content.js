// ===== Content script v1.6 — instant download + stable hover =====
(() => {
  console.log("[InstaSaver] content script loaded ✅");

  let btn = null;
  let current = null;
  let raf = 0;
  let lastEvt = null;
  let prefetchTimer = 0;
  const prefetched = new WeakSet();

  /* ---------- Button ---------- */
  function createBtn() {
    btn = document.createElement("button");
    btn.id = "igdl-btn";
    btn.type = "button";
    btn.title = "Download photo / reel";
    btn.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
      'stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M6 11l6 6 6-6"/>' +
      '<path d="M4 21h16"/></svg>';
    btn.addEventListener("click", onDownload);
    (document.body || document.documentElement).appendChild(btn);
  }

// Icon position: "top-right" ya "bottom-right"
const ICON_POS = "top-right";

function place() {
  if (!current) return hide();
  const r = current.el.getBoundingClientRect();
  if (r.width < 120 || r.height < 120) return hide();
  if (r.bottom < 60 || r.top > window.innerHeight - 60) return hide();
  btn.style.display = "flex";

  const top = ICON_POS === "top-right" ? r.top + 10 : r.bottom - 50;
  btn.style.top = Math.min(Math.max(top, 10), window.innerHeight - 50) + "px";
  btn.style.left = Math.min(Math.max(r.right - 50, 10), window.innerWidth - 50) + "px";
}

  function hide() {
    clearTimeout(prefetchTimer);
    if (btn) btn.style.display = "none";
    current = null;
  }

  /* ---------- Helpers ---------- */
  function isHttp(u) {
    return typeof u === "string" && /^https?:\/\//.test(u);
  }

  function bestImage(img) {
    if (!img) return null;
    const srcset = img.getAttribute("srcset") || "";
    let best = null, bestW = 0;
    for (const part of srcset.split(",")) {
      const [u, w] = part.trim().split(/\s+/);
      const width = w && w.endsWith("w") ? parseInt(w, 10) : 0;
      if (u && width > bestW) { bestW = width; best = u; }
    }
    return best || img.currentSrc || img.src || null;
  }

  /* ---------- Shortcode candidates ---------- */
  function shortcodeFromHref(href) {
    if (!href) return null;
    const m = href.match(/\/(p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
    if (!m) return null;
    if (m[2] === "audio" || href.includes("/audio/")) return null;
    return { code: m[2], type: m[1] === "reels" ? "reel" : m[1] };
  }

  function findShortcodes(el) {
    const out = [];
    const push = (sc) => {
      if (sc && sc.code && !out.some((x) => x.code === sc.code)) out.push(sc);
    };

    const scope = el.closest('article, section, div[role="dialog"]') || document;
    for (const a of scope.querySelectorAll("a[href]")) {
      const sc = shortcodeFromHref(a.getAttribute("href"));
      if (sc) { push(sc); break; }
    }
    push(shortcodeFromHref(location.pathname));

    return out;
  }

  function askMain(scs, allowFallback, deep) {
    return new Promise((resolve) => {
      const id = Math.random().toString(36).slice(2);
      const onMsg = (e) => {
        const d = e.data;
        if (d && d.source === "igdl-response" && d.id === id) {
          window.removeEventListener("message", onMsg);
          clearTimeout(t);
          resolve(d);
        }
      };
      const t = setTimeout(() => {
        window.removeEventListener("message", onMsg);
        resolve(null);
      }, 25000);
      window.addEventListener("message", onMsg);
      window.postMessage(
        {
          source: "igdl-query",
          id,
          codes: (scs || []).map((s) => s.code),
          typeHint: scs && scs[0] ? scs[0].type : null,
          allowFallback: !!allowFallback,
          deep: !!deep
        },
        "*"
      );
    });
  }

  function toast(msg) {
    const old = document.getElementById("igdl-toast");
    if (old) old.remove();
    const t = document.createElement("div");
    t.id = "igdl-toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 2600);
  }

  /* ---------- Force-load fallback ---------- */
  async function forceVideoLoad(vid, scs) {
    if (!vid || typeof vid.play !== "function") return null;
    const wasMuted = vid.muted;
    const t0 = vid.currentTime;
    try {
      vid.muted = true;
      await vid.play().catch(() => {});
    } catch (e) {}

    let url = null;
    const start = Date.now();
    while (Date.now() - start < 6000 && !url) {
      await new Promise((r) => setTimeout(r, 300));
      const hit = await askMain(scs, false, false);
      if (hit && isHttp(hit.video)) url = hit.video;
    }

    try {
      vid.pause();
      vid.muted = wasMuted;
      vid.currentTime = t0;
    } catch (e) {}
    return url;
  }

  /* ---------- Panel detection (sirf comments/dialog par hide) ---------- */
  function inBlockingPanel(el, media) {
    for (let hops = 0; el && hops < 10; hops++) {
      if (el.contains(media)) break; // common ancestor — media ka apna area khatam
      const role = el.getAttribute ? el.getAttribute("role") : null;
      if (role === "dialog" || role === "menu") return true;
      let oy = "";
      try { oy = getComputedStyle(el).overflowY; } catch (e) {}
      if (oy === "auto" || oy === "scroll") return true;
      el = el.parentElement;
    }
    return false;
  }

  function coversMedia(cover, media) {
    if (cover.contains(media)) return false; // apna ancestor
    try {
      if (getComputedStyle(cover).pointerEvents === "none") return false;
    } catch (e) {}
    return inBlockingPanel(cover, media); // sirf panels block karte hain
  }

  // Hit-testing fail ho jaye to rect se video dhoondo (reels ke liye safety net)
  function videoUnderPoint(x, y) {
    for (const v of document.querySelectorAll("video")) {
      if (v.clientWidth < 200) continue;
      const r = v.getBoundingClientRect();
      if (x < r.left || x > r.right || y < r.top || y > r.bottom) continue;
      try {
        const st = getComputedStyle(v);
        if (st.display === "none" || st.visibility === "hidden") continue;
      } catch (e) {}
      return v;
    }
    return null;
  }

  function pickMediaAt(e) {
    // Fast-path: target khud media hai
    if (e.target && e.target.closest) {
      const t = e.target.closest("video, img");
      if (t instanceof HTMLVideoElement && t.clientWidth >= 200) {
        return { type: "video", el: t };
      }
      if (
        t instanceof HTMLImageElement &&
        t.clientWidth >= 200 &&
        t.clientHeight >= 200
      ) {
        return { type: "image", el: t };
      }
    }

    let stack;
    try { stack = document.elementsFromPoint(e.clientX, e.clientY); } catch (err) { return null; }
    if (!stack || !stack.length) return null;

    const scan = (isMedia) => {
      for (let i = 0; i < stack.length; i++) {
        const el = stack[i];
        if (!isMedia(el)) continue;
        for (let j = 0; j < i; j++) {
          if (coversMedia(stack[j], el)) return { blocked: true, el: null };
        }
        return { blocked: false, el };
      }
      return { blocked: false, el: null };
    };

    const v = scan((el) => el instanceof HTMLVideoElement && el.clientWidth >= 200);
    if (v.el) return { type: "video", el: v.el };
    if (!v.blocked) {
      const g = videoUnderPoint(e.clientX, e.clientY);
      if (g) return { type: "video", el: g };
    }

    const img = scan(
      (el) =>
        el instanceof HTMLImageElement &&
        el.clientWidth >= 200 &&
        el.clientHeight >= 200
    );
    if (img.el) return { type: "image", el: img.el };

    return null;
  }

  function update() {
    raf = 0;
    const e = lastEvt;
    if (!e) return;
    if (!btn) createBtn();
    if (e.target === btn || (btn && btn.contains(e.target))) return; // button par — sambhal ke

    // ★ STICKY: current media ke andar hain to icon rehne do —
    //   chahe upar IG ke buttons/gradient/caption hon. Sirf panel par hide.
    if (current && document.contains(current.el)) {
      const r = current.el.getBoundingClientRect();
      const inside =
        e.clientX >= r.left && e.clientX <= r.right &&
        e.clientY >= r.top && e.clientY <= r.bottom;
      if (inside) {
        if (e.target && !inBlockingPanel(e.target, current.el)) {
          place();
          return;
        }
        return hide(); // comments panel / dialog ke oopar
      }
    }

    // Naya media dhoondo
    const media = pickMediaAt(e);
    if (!media) return hide();
    current = media;
    place();
    schedulePrefetch(media);
  }

  // ⚡ 800ms dwell ke baad hi prefetch
  function schedulePrefetch(media) {
    clearTimeout(prefetchTimer);
    if (media.type !== "video" || prefetched.has(media.el)) return;
    prefetchTimer = setTimeout(() => {
      if (!current || current.el !== media.el) return;
      prefetched.add(media.el);
      const scs = findShortcodes(media.el);
      if (scs.length) askMain(scs, false, true).catch(() => {});
    }, 800);
  }

  document.addEventListener(
    "mousemove",
    (e) => {
      lastEvt = e;
      if (!raf) raf = requestAnimationFrame(update);
    },
    true
  );

  window.addEventListener("scroll", () => { if (current) place(); }, true);
  window.addEventListener("resize", hide);

  /* ---------- Download ---------- */
  async function onDownload(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    if (!current) return;
    const media = current; // snapshot
    btn.style.opacity = "0.5";

    try {
      let url = null;
      let limited = false;
      const isVideo = media.type === "video";
      const scs = findShortcodes(media.el);

      if (isVideo) {
        const onReels = location.pathname.startsWith("/reels");

        // 1) Cache → API → Embed → Page HTML
        toast("🔎 Link nikal rahe hain…");
        const hit = await askMain(scs, false, true);
        if (hit && isHttp(hit.video)) url = hit.video;
        if (hit && hit.limited) limited = true;

        // 2) Force-load
        if (!url) {
          toast("⏳ Reel ko chupke se load kar rahe hain…");
          url = await forceVideoLoad(media.el, scs);
        }

        // 3) Aakhri network fallback
        if (!url) {
          const h2 = await askMain(scs, onReels, true);
          if (h2 && isHttp(h2.video)) url = h2.video;
          if (h2 && h2.limited) limited = true;
        }

        // 4) Video element ka apna direct CDN src (blob: nahi)
        if (!url) {
          const v = media.el;
          const src = v.querySelector("source");
          const direct = v.currentSrc || v.src || (src && src.src);
          if (isHttp(direct)) url = direct;
        }
      } else {
        url = bestImage(media.el);
      }

      if (!url || !isHttp(url)) {
        if (limited) toast("⏳ Instagram limit laga raha hai — ~1 min baad try karein.");
        else toast("⚠️ Link nahi mila — dobara try karein.");
        return;
      }

      const code = scs.length ? scs[0].code : "instagram";
      const filename = `InstaDL/${code}_${Date.now()}.${isVideo ? "mp4" : "jpg"}`;

      const resp = await chrome.runtime.sendMessage({ type: "DOWNLOAD", url, filename });
      if (resp && resp.ok) toast("✅ Download shuru!");
      else toast("❌ Download fail: " + ((resp && resp.error) || "unknown"));
    } catch (err) {
      toast("❌ Error: " + err.message);
    } finally {
      btn.style.opacity = "1";
    }
  }
})();