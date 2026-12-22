/**
 * 金杏福外送茶 — 共用 UI 工具
 */
(function (global) {
  function avatarStyle(hue) {
    const h = Number.isFinite(hue) ? hue % 360 : 260;
    return `background: linear-gradient(145deg, hsl(${h} 70% 48%), hsl(${(h + 40) % 360} 75% 35%));`;
  }

  function initials(name) {
    if (!name || typeof name !== "string") return "?";
    return name.trim().slice(0, 1);
  }

  function defaultAvatarStyle() {
    return "background: linear-gradient(145deg, #3b82f6, #1d4ed8);";
  }

  // 只預覽既有示範圖、本專案的相片及舊版壓縮圖片。未通過的網址不送出請求。
  function isPhotoSource(src) {
    if (typeof src !== "string" || !src) return false;
    if (/^img\/demo\/[1-6]\.svg$/.test(src)) return true;
    if (/^data:/i.test(src)) {
      if (src.length > 4 * Math.ceil(5 * 1024 * 1024 / 3) + 32) return false;
      return /^data:image\/(?:jpeg;base64,\/9j\/|png;base64,iVBORw0KGgo|gif;base64,R0lGOD|webp;base64,UklGR[A-Za-z0-9+/]{7}RUJQ)[A-Za-z0-9+/]*={0,2}$/.test(src);
    }
    if (src.length > 4096 || !src.startsWith("https://")) return false;
    try {
      const url = new URL(src);
      const base = new URL(global.XINXIAN_CLOUD.supabaseUrl);
      if (url.origin !== base.origin || url.username || url.password || url.hash || url.href !== src) return false;
      const path = /^\/storage\/v1\/object\/(public|sign)\/photos\/(.+)$/.exec(url.pathname);
      if (!path || !path[2].split("/").every(part => part && !/[\u0000-\u001f\\/%]/.test(decodeURIComponent(part)))) return false;
      return path[1] === "public" ? !url.search : /^\?token=[A-Za-z0-9_.-]+$/.test(url.search);
    } catch {
      return false;
    }
  }

  function memberPhotos(member) {
    const photos = Array.isArray(member?.photos) ? member.photos.filter(isPhotoSource) : [];
    return photos.length || !isPhotoSource(member?.photo) ? photos : [member.photo];
  }

  function photoHtml(src) {
    return isPhotoSource(src) ? `<img src="${escapeHtml(src)}" alt="" referrerpolicy="no-referrer" />` : "";
  }

  function avatarHtml(member, sizeClass = "") {
    const cls = escapeHtml(("avatar " + sizeClass).trim());
    const photos = memberPhotos(member);
    if (photos.length) {
      return `<div class="${cls} avatar-photo">${photoHtml(photos[0])}</div>`;
    }
    const name = member?.name || "?";
    return `<div class="${cls} avatar-nameplate" style="${defaultAvatarStyle()}" title="${escapeHtml(name)}"><span>${escapeHtml(name)}</span></div>`;
  }

  function escapeHtml(str) {
    return (["string", "number", "boolean"].includes(typeof str) ? String(str) : "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function chipsHtml(interests) {
    return (Array.isArray(interests) ? interests : [])
      .map((i) => `<span class="chip">${escapeHtml(i)}</span>`)
      .join("");
  }

  function reviewsHtml(member) {
    const reviews = (Array.isArray(member?.reviews) ? member.reviews : []).filter(Boolean).reverse();
    if (!reviews.length) {
      return `<div class="front-reviews"><h3>評價</h3><p class="review-empty">尚無評價</p></div>`;
    }
    const items = reviews
      .map((r) => {
        const pics = Array.isArray(r.photos) ? r.photos.map(photoHtml).join("") : "";
        return `<div class="review-item">
          <div>${escapeHtml(r.text)}</div>
          ${pics ? `<div class="pics">${pics}</div>` : ""}
          <div class="meta">${escapeHtml(r.at || "")}</div>
        </div>`;
      })
      .join("");
    return `<div class="front-reviews"><h3>評價（${reviews.length}）</h3><div class="review-list">${items}</div></div>`;
  }

  /**
   * 在 container 內顯示「載入失敗」＋原因＋重試按鈕。
   * opts.tag："tr" 時輸出成表格列（colspan = opts.colspan）；opts.title 自訂標題。
   */
  function showLoadError(container, err, onRetry, opts) {
    if (!container) return;
    const o = opts || {};
    const reason =
      (global.XinXianStore && global.XinXianStore.describeError
        ? global.XinXianStore.describeError(err)
        : "請稍後再試。");
    const inner = `
      <div class="load-error" role="alert">
        <strong>${escapeHtml(o.title || "載入失敗")}</strong>
        <p>${escapeHtml(reason)}</p>
        <button type="button" class="btn btn-primary btn-sm" data-retry>重試</button>
      </div>`;
    container.innerHTML =
      o.tag === "tr"
        ? `<tr><td colspan="${Number.isInteger(o.colspan) ? o.colspan : 5}" style="padding:1.5rem">${inner}</td></tr>`
        : `<div class="empty-state glass-card" style="grid-column:1/-1;padding:1.5rem">${inner}</div>`;
    const btn = container.querySelector("[data-retry]");
    if (btn && typeof onRetry === "function") {
      btn.addEventListener("click", () => {
        btn.disabled = true;
        btn.textContent = "重試中…";
        onRetry();
      });
    }
  }

  /** 右下角的「雲端連線狀態」小標籤；點一下會重新檢查連線 */
  function mountCloudStatus() {
    const store = global.XinXianStore;
    // 只在後台管理頁顯示；前台不顯示此標籤
    if (!document.getElementById("migrate-modal")) return;
    if (!store || !store.getCloudStatus || document.getElementById("cloud-status")) return;
    const el = document.createElement("button");
    el.type = "button";
    el.id = "cloud-status";
    el.className = "cloud-status";
    document.body.appendChild(el);
    function paint(st) {
      const map = {
        local: ["本機模式（未啟用雲端）", "local"],
        pending: ["雲端：連線中…", "pending"],
        ok: ["雲端：已連線", "ok"],
        error: ["雲端：連線失敗（點此重試）", "error"]
      };
      const m = map[st.state] || map.pending;
      el.className = "cloud-status cloud-" + m[1];
      el.textContent = m[0];
      el.title = st.message ? "原因：" + st.message : "點一下重新檢查雲端連線";
    }
    paint(store.getCloudStatus());
    global.addEventListener("xinxian-cloud-status", (e) => paint(e.detail));
    el.addEventListener("click", () => {
      store.pingCloud().catch(() => {});
    });
  }

  function initNav() {
    const toggle = document.querySelector(".nav-toggle");
    const links = document.querySelector(".nav-links");
    if (toggle && links) {
      toggle.addEventListener("click", () => links.classList.toggle("open"));
    }
    const path = location.pathname.split("/").pop() || "index.html";
    document.querySelectorAll(".nav-links a").forEach((a) => {
      const href = a.getAttribute("href");
      if (href === path || (path === "" && href === "index.html")) {
        a.classList.add("active");
      }
    });
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add("open");
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove("open");
  }

  function bindModalClosers() {
    document.querySelectorAll("[data-close-modal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-close-modal");
        closeModal(id);
      });
    });
    document.querySelectorAll(".modal-backdrop").forEach((bd) => {
      bd.addEventListener("click", (e) => {
        if (e.target === bd) bd.classList.remove("open");
      });
    });
  }


  const AGE_KEY = "jiangjiang_age18_ok";

  function isAgeVerified() {
    try {
      return localStorage.getItem(AGE_KEY) === "1";
    } catch (_) {
      return false;
    }
  }

  function mountAgeGate() {
    if (isAgeVerified()) return;
    if (document.getElementById("age-gate")) return;

    document.body.classList.add("age-gate-locked");

    const gate = document.createElement("div");
    gate.id = "age-gate";
    gate.setAttribute("role", "dialog");
    gate.setAttribute("aria-modal", "true");
    gate.setAttribute("aria-labelledby", "age-gate-title");
    gate.innerHTML = `
      <div class="age-gate-card">
        <div class="badge">18+</div>
        <h2 id="age-gate-title">年齡限制告知</h2>
        <p>金杏福外送茶僅供年滿 18 歲的成年人使用。進入本站前，請確認你已達法定成年年齡。</p>
        <div class="age-gate-actions">
          <button type="button" class="btn btn-primary" data-age="yes">我已滿 18 歲，進入網站</button>
          <button type="button" class="btn btn-ghost" data-age="no">我未滿 18 歲</button>
        </div>
        <p class="age-denied" hidden style="margin-top:1rem;margin-bottom:0;color:var(--danger)">抱歉，本站僅開放給 18 歲以上使用者。</p>
      </div>`;

    document.body.appendChild(gate);

    gate.querySelector('[data-age="yes"]').addEventListener("click", () => {
      try {
        localStorage.setItem(AGE_KEY, "1");
      } catch (_) {}
      document.body.classList.remove("age-gate-locked");
      gate.remove();
    });

    gate.querySelector('[data-age="no"]').addEventListener("click", () => {
      const denied = gate.querySelector(".age-denied");
      if (denied) denied.hidden = false;
      gate.querySelector('[data-age="yes"]').disabled = true;
    });
  }

  function boot() {
    mountAgeGate();
    initNav();
    bindModalClosers();
    mountCloudStatus();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }


  function measurements(m) {
    const items = [["身高",m.height_cm,"公分"],["體重",m.weight_kg,"公斤"],["罩杯",m.cup_size,""]]
      .filter(([,value]) => value != null && value !== "");
    if (!items.length) return "";
    return '<dl class="measurements">' + items.map(([label,value,unit]) =>
      '<div><dt>' + label + '</dt><dd>' + escapeHtml(value) + '<small>' + unit + '</small></dd></div>'
    ).join("") + '</dl>';
  }

  global.XinXianUI = {
    measurements,
    avatarStyle,
    defaultAvatarStyle,
    initials,
    memberPhotos,
    isPhotoSource,
    photoHtml,
    avatarHtml,
    escapeHtml,
    chipsHtml,
    reviewsHtml,
    showLoadError,
    mountCloudStatus,
    openModal,
    closeModal,
    isAgeVerified,
    mountAgeGate
  };
})(window);
