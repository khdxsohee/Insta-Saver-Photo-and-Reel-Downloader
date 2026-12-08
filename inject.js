// ===== MAIN world script v1.4 — network capture + API + embed + page fallback =====
(() => {
  console.log("[InstaSaver] hooks installed ✅");

  const videos = new Map();
  let lastVideoUrl = null;
  let lastVideoAt = 0;
  let apiCooldownUntil = 0; // 429 ke baad thodi der API calls rok do

  function pickBest(list) {
    return (list || []).slice().sort((a, b) => (b.width || 0) - (a.width || 0))[0];
  }

  function cacheSet(code, url) {
    if (videos.size > 50) videos.delete(videos.keys().next().value);
    videos.set(code, url);
  }

  /* ---------- 1) Network capture ---------- */
  function scan(obj, depth) {
    if (!obj || typeof obj !== "object" || depth > 30) return;
    if (Array.isArray(obj)) {
      for (const it of obj) scan(it, depth + 1);
      return;
    }
    const code = obj.code || obj.shortcode;

    if (obj.video_versions) {
      const best = pickBest(obj.video_versions);
      if (best && best.url) {
        if (code) cacheSet(code, best.url);
        lastVideoUrl = best.url;
        lastVideoAt = Date.now();
      }
    }
    if (typeof obj.video_url === "string" && obj.video_url.startsWith("http")) {
      if (code) cacheSet(code, obj.video_url);
      lastVideoUrl = obj.video_url;
      lastVideoAt = Date.now();
    }
    if (Array.isArray(obj.carousel_media)) {
      for (const c of obj.carousel_media) scan(c, depth + 1);
    }
    for (const k in obj) {
      const v = obj[k];
      if (v && typeof v === "object") scan(v, depth + 1);
    }
  }

  function handleText(text) {
    if (!text || text.length < 10) return;
    try { scan(JSON.parse(text), 0); } catch (e) {}
  }

  const origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);
      p.then((res) => {
        try {
          const ct = res.headers.get("content-type") || "";
          if (ct.includes("json")) {
            res.clone().text().then(handleText).catch(() => {});
          }
        } catch (e) {}
      }).catch(() => {});
      return p;
    };
  }

  const origSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener("load", () => {
      try {
        const ct = this.getResponseHeader("content-type") || "";
        if (ct.includes("json")) handleText(this.responseText);
      } catch (e) {}
    });
    return origSend.apply(this, args);
  };

  /* ---------- 2) Instagram internal API ---------- */
  function shortcodeToMediaId(code) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let id = 0n;
    for (const c of code) {
      const i = alphabet.indexOf(c);
      if (i < 0) return null;
      id = id * 64n + BigInt(i);
    }
    return id.toString();
  }

  function getCookie(name) {
    const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : null;
  }

  async function fetchViaApi(code) {
    if (Date.now() < apiCooldownUntil) return null;
    const mediaId = shortcodeToMediaId(code);
    if (!mediaId) return null;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 6000);
      const res = await fetch(`https://www.instagram.com/api/v1/media/${mediaId}/info/`, {
        credentials: "include",
        headers: {
          "x-ig-app-id": "936619743392459",
          "x-csrftoken": getCookie("csrftoken") || "",
          "x-requested-with": "XMLHttpRequest",
          "accept": "*/*"
        },
        signal: ctrl.signal
      });
      clearTimeout(timer);

      // ★ Rate-limit / auth fail — cooldown, warna har agla call bhi fail hoga
      if (res.status === 429) {
        apiCooldownUntil = Date.now() + 60 * 1000;
        console.log("[InstaSaver] API 429 — 60s cooldown ⏳");
        return null;
      }
      if (res.status === 401 || res.status === 403) {
        apiCooldownUntil = Date.now() + 30 * 1000;
        console.log("[InstaSaver] API", res.status, "— 30s cooldown");
        return null;
      }
      if (!res.ok) {
        console.log("[InstaSaver] API status:", res.status);
        return null;
      }

      const text = await res.text();
      handleText(text);
      try {
        const j = JSON.parse(text);
        if (j.message && /wait|few minutes|rate/i.test(j.message)) {
          apiCooldownUntil = Date.now() + 60 * 1000;
          return null;
        }
        const item = j.items && j.items[0];
        if (item) {
          const best = pickBest(item.video_versions);
          if (best && best.url) {
            cacheSet(code, best.url);
            lastVideoUrl = best.url;
            lastVideoAt = Date.now();
          }
        }
      } catch (e) {}

      console.log("[InstaSaver] API se link:", videos.get(code) ? "mil gaya ✅" : "nahi mila ❌");
      return videos.get(code) || null;
    } catch (e) {
      console.log("[InstaSaver] API error:", e.message);
      return null;
    }
  }

  /* ---------- 3) Embed page fallback ---------- */
  function unescUrl(u) {
    return (u || "")
      .replace(/\\u0026/g, "&")
      .replace(/\\\//g, "/")
      .replace(/&amp;/g, "&");
  }

  function isCdn(u) {
    return /cdninstagram\.com|fbcdn\.net/.test(u);
  }

  function parseEmbed(html) {
    let video = null;
    try {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const ov = doc.querySelector(
        'meta[property="og:video"], meta[property="og:video:url"], meta[property="og:video:secure_url"]'
      );
      if (ov) video = unescUrl(ov.getAttribute("content"));
    } catch (e) {}

    const keys = ["video_url", "playable_url_quality_hd", "playable_url"];
    for (const k of keys) {
      if (video) break;
      const esc = html.match(new RegExp('\\\\"' + k + '\\\\":\\\\"(.*?)\\\\"'));
      if (esc) video = unescUrl(esc[1]);
      if (!video) {
        const plain = html.match(new RegExp('"' + k + '":"(.*?)"'));
        if (plain) video = unescUrl(plain[1]);
      }
    }

    if (video && !isCdn(video)) video = null;
    return video && /^https?:\/\//.test(video) ? video : null;
  }

  async function fetchViaEmbed(code, typeHint) {
    const types = [];
    if (typeHint) types.push(typeHint);
    for (const t of ["reel", "p"]) if (!types.includes(t)) types.push(t);

    for (const t of types) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 6000);
        const res = await fetch(
          `https://www.instagram.com/${t}/${code}/embed/captioned/`,
          { credentials: "include", signal: ctrl.signal }
        );
        clearTimeout(timer);
        if (!res.ok) continue;
        const html = await res.text();
        const v = parseEmbed(html);
        if (v) return v;
      } catch (e) {}
    }
    return null;
  }

  /* ---------- 4) ★ Post page ka fresh HTML (reload jaisa effect) ---------- */
  // Reload par isliye chalti hai ke fresh HTML mein media JSON hota hai —
  // hum wohi HTML fetch kar ke video_url nikaal lete hain.
  async function fetchViaPage(code, typeHint) {
    const types = [];
    if (typeHint) types.push(typeHint);
    for (const t of ["reel", "p"]) if (!types.includes(t)) types.push(t);

    for (const t of types) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 8000);
        const res = await fetch(`https://www.instagram.com/${t}/${code}/`, {
          credentials: "include",
          headers: { "accept": "text/html,*/*" },
          signal: ctrl.signal
        });
        clearTimeout(timer);
        if (!res.ok) continue;
        const html = await res.text();
        const v = parseEmbed(html); // og:video + video_url regexes kaafi hain
        if (v) {
          console.log("[InstaSaver] Page HTML se link mil gaya ✅");
          return v;
        }
      } catch (e) {}
    }
    return null;
  }

  /* ---------- Codes resolve ---------- */
  async function resolveVideo(codes, typeHint) {
    for (const code of codes) {
      const cached = videos.get(code);
      if (cached) return cached;
    }
    for (const code of codes) {
      let v = await fetchViaApi(code);
      if (!v) v = await fetchViaEmbed(code, typeHint);
      if (!v) v = await fetchViaPage(code, typeHint);
      if (v) {
        cacheSet(code, v);
        lastVideoUrl = v;
        lastVideoAt = Date.now();
        return v;
      }
    }
    return null;
  }

  /* ---------- content.js ki queries ---------- */
  window.addEventListener("message", async (e) => {
    const d = e.data;
    if (!d || d.source !== "igdl-query") return;

    const codes = Array.isArray(d.codes) ? d.codes.filter(Boolean) : [];

    let video = null;
    for (const c of codes) {
      const cached = videos.get(c);
      if (cached) { video = cached; break; }
    }

    if (!video && d.deep && codes.length) {
      video = await resolveVideo(codes, d.typeHint);
    }

    // Aakhri fallback: /reels page par last captured video
    if (!video && d.allowFallback && lastVideoUrl && Date.now() - lastVideoAt < 10 * 60 * 1000) {
      video = lastVideoUrl;
    }

    window.postMessage({
      source: "igdl-response",
      id: d.id,
      video,
      limited: Date.now() < apiCooldownUntil
    }, "*");
  });
})();