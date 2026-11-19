/* 灵感写手 · 共享壳层与交互（原型环境，无后端） */
(function () {
  "use strict";

  const NAV = [
    {
      label: "创作",
      items: [
        { id: "inspiration", label: "灵感", href: "index.html", icon: "spark", count: "6" },
        { id: "content", label: "内容", href: "content.html", icon: "folder", count: "14" },
        { id: "edit", label: "剪辑", href: "edit.html", icon: "video", count: "6" },
        { id: "templates", label: "模版库", href: "templates.html", icon: "layout", count: "46" },
        { id: "style", label: "风格", href: "style.html", icon: "pen", count: "11" }
      ]
    },
    {
      label: "运营",
      items: [
        { id: "schedule", label: "排期", href: "schedule.html", icon: "calendar", count: "5" },
        { id: "publish", label: "发布", href: "publish.html", icon: "send", count: "3", alert: true },
        { id: "review", label: "复盘", href: "review.html", icon: "chart" },
        { id: "collect", label: "选题", href: "collect.html", icon: "radar" }
      ]
    },
    {
      label: "资产",
      items: [
        { id: "accounts", label: "账号", href: "accounts.html", icon: "user", count: "10" },
        { id: "skills", label: "Skill能力", href: "skills.html", icon: "terminal", count: "4" }
      ]
    },
    {
      label: "系统",
      items: [{ id: "settings", label: "设置", href: "settings.html", icon: "settings" }]
    }
  ];

  const TOPBAR = [
    { id: "inspiration", label: "灵感", href: "index.html", icon: "spark" },
    { id: "collect", label: "选题", href: "collect.html", icon: "radar", hint: "实时" },
    { id: "content", label: "内容", href: "content.html", icon: "folder" },
    { id: "edit", label: "剪辑", href: "edit.html", icon: "video", hint: "6 镜" },
    { id: "schedule", label: "排期", href: "schedule.html", icon: "calendar" },
    { id: "publish", label: "发布", href: "publish.html", icon: "send", hint: "3 待审核" },
    { id: "review", label: "复盘", href: "review.html", icon: "chart" },
    { id: "style", label: "风格", href: "style.html", icon: "pen" },
    { id: "accounts", label: "账号", href: "accounts.html", icon: "user", hint: "10 个" },
    { id: "templates", label: "模版库", href: "templates.html", icon: "layout", hint: "46 套" },
    { id: "skills", label: "Skill能力", href: "skills.html", icon: "terminal", hint: "4 生效" },
    { id: "settings", label: "设置", href: "settings.html", icon: "settings" }
  ];

  const ICONS = {
    spark: '<path d="M8 1.8 9.5 6.5 14.2 8 9.5 9.5 8 14.2 6.5 9.5 1.8 8 6.5 6.5Z"/>',
    folder: '<path d="M1.8 4.2h4.1l1.3 1.6h7V13H1.8Z"/><path d="M1.8 7.2h12.4"/>',
    layout: '<rect x="1.8" y="2.2" width="12.4" height="11.6" rx="1.4"/><path d="M1.8 6.4h12.4M6.4 6.4v7.4"/>',
    pen: '<path d="M11.2 2.2 13.8 4.8 5.4 13.2 1.9 13.9 2.6 10.4Z"/><path d="M9.6 3.8 12.2 6.4"/>',
    calendar: '<rect x="1.8" y="3.2" width="12.4" height="11" rx="1.4"/><path d="M1.8 6.6h12.4M5.2 1.8v2.8M10.8 1.8v2.8"/>',
    send: '<path d="M14 2 2.2 7.2 7 9.2 9.1 14Z"/><path d="M7 9.2 14 2"/>',
    chart: '<path d="M2 14V8.4M5.9 14V4.2M9.8 14V6.6M13.7 14V1.9"/>',
    radar: '<circle cx="8" cy="8" r="5.9"/><circle cx="8" cy="8" r="2.4"/><path d="M8 8 12.4 4.2"/>',
    user: '<circle cx="8" cy="5.4" r="2.5"/><path d="M3.1 13.6c.8-2.5 2.7-3.6 4.9-3.6s4.1 1.1 4.9 3.6"/>',
    terminal: '<rect x="1.8" y="2.8" width="12.4" height="10.4" rx="1.4"/><path d="M4.6 6.4 6.4 8l-1.8 1.6M8.2 9.9h3.1"/>',
    settings: '<circle cx="8" cy="8" r="2.1"/><path d="M8 1.6v2.1M8 12.3v2.1M1.6 8h2.1M12.3 8h2.1M3.5 3.5l1.5 1.5M11 11l1.5 1.5M12.5 3.5 11 5M5 11l-1.5 1.5"/>',
    clock: '<circle cx="8" cy="8" r="5.9"/><path d="M8 4.6V8l2.4 1.7"/>',
    search: '<circle cx="7" cy="7" r="4.2"/><path d="M10.2 10.2 13.7 13.7"/>',
    plus: '<path d="M8 3v10M3 8h10"/>',
    check: '<path d="M3 8.4 6.4 11.8 13 4.6"/>',
    x: '<path d="M4 4l8 8M12 4l-8 8"/>',
    "chevron-left": '<path d="M10 3 5 8l5 5"/>',
    "chevron-right": '<path d="M6 3l5 5-5 5"/>',
    "chevron-down": '<path d="M3 6l5 5 5-5"/>',
    arrow: '<path d="M2.6 8h10.2M8.8 3.8 13 8l-4.2 4.2"/>',
    dots: '<circle cx="3.4" cy="8" r="1"/><circle cx="8" cy="8" r="1"/><circle cx="12.6" cy="8" r="1"/>',
    download: '<path d="M8 2v8M4.6 6.8 8 10.2l3.4-3.4M2.4 13.2h11.2"/>',
    filter: '<path d="M2 3.4h12L9.4 8.6v4.8L6.6 11.8V8.6Z"/>',
    image: '<rect x="2" y="2.6" width="12" height="10.8" rx="1.4"/><circle cx="5.8" cy="6.2" r="1.1"/><path d="M2.4 11.4 6.2 8l2.6 2.4 2-1.8 2.8 2.6"/>',
    link: '<path d="M6.6 9.4a2.6 2.6 0 0 0 3.7 0l2.1-2.1a2.6 2.6 0 0 0-3.7-3.7l-1 1"/><path d="M9.4 6.6a2.6 2.6 0 0 0-3.7 0L3.6 8.7a2.6 2.6 0 0 0 3.7 3.7l1-1"/>',
    video: '<rect x="1.8" y="3.4" width="9" height="9.2" rx="1.4"/><path d="M10.8 7.2 14.2 5v6l-3.4-2.2Z"/>',
    text: '<path d="M2.8 3.4h10.4M2.8 7h10.4M2.8 10.6h6.4"/>',
    quote: '<path d="M6.2 4.2C4.2 5.2 3 6.8 3 9v2.8h3.4V8.9H4.9c0-1.4.6-2.4 1.9-3.1ZM12.8 4.2C10.8 5.2 9.6 6.8 9.6 9v2.8h3.4V8.9h-1.5c0-1.4.6-2.4 1.9-3.1Z"/>',
    sun: '<circle cx="8" cy="8" r="3.1"/><path d="M8 1.4v1.7M8 12.9v1.7M1.4 8h1.7M12.9 8h1.7M3.5 3.5l1.2 1.2M11.3 11.3l1.2 1.2M12.5 3.5l-1.2 1.2M4.7 11.3l-1.2 1.2"/>',
    moon: '<path d="M13.2 9.5A5.6 5.6 0 0 1 6.5 2.8 5.8 5.8 0 1 0 13.2 9.5Z"/>',
    refresh: '<path d="M13.2 8a5.2 5.2 0 1 1-1.6-3.7"/><path d="M13.4 2.4v3.2h-3.2"/>',
    trash: '<path d="M2.8 4.4h10.4M6.2 4.4V2.8h3.6v1.6M4.2 4.4l.7 9h6.2l.7-9M6.6 6.8v4.2M9.4 6.8v4.2"/>',
    external: '<path d="M9.2 2.8h4v4M13.2 2.8 7.6 8.4"/><path d="M12 9.6v3.2H3.2V4h3.2"/>',
    lock: '<rect x="3.2" y="6.8" width="9.6" height="6.6" rx="1.2"/><path d="M5.4 6.8V4.9a2.6 2.6 0 0 1 5.2 0v1.9"/>',
    play: '<path d="M5.2 3.2 12.4 8l-7.2 4.8Z"/>',
    info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.2v4M8 4.9v.2"/>',
    alert: '<path d="M8 2.2 14.4 13.4H1.6Z"/><path d="M8 6.2v3.4M8 11.4v.2"/>',
    grid: '<rect x="2" y="2" width="4.6" height="4.6" rx="1"/><rect x="9.4" y="2" width="4.6" height="4.6" rx="1"/><rect x="2" y="9.4" width="4.6" height="4.6" rx="1"/><rect x="9.4" y="9.4" width="4.6" height="4.6" rx="1"/>',
    copy: '<rect x="5.6" y="5.6" width="8.2" height="8.2" rx="1.2"/><path d="M10.6 5.6V2.2H2.2v8.4h3.4"/>',
    drag: '<circle cx="6" cy="4" r="1"/><circle cx="10" cy="4" r="1"/><circle cx="6" cy="8" r="1"/><circle cx="10" cy="8" r="1"/><circle cx="6" cy="12" r="1"/><circle cx="10" cy="12" r="1"/>',
    eye: '<path d="M1.6 8S4 3.8 8 3.8 14.4 8 14.4 8 12 12.2 8 12.2 1.6 8 1.6 8Z"/><circle cx="8" cy="8" r="1.8"/>',
    upload: '<path d="M8 10.4V2.2M4.6 5.6 8 2.2l3.4 3.4M2.4 13.2h11.2"/>',
    pause: '<path d="M5 3.4v9.2M11 3.4v9.2"/>',
    volume: '<path d="M2.6 6.2h2.8L8.9 3v10L5.4 9.8H2.6Z"/><path d="M11.2 6.1a3 3 0 0 1 0 3.8M12.8 4.4a5.7 5.7 0 0 1 0 7.2"/>',
    scissors: '<circle cx="4.2" cy="4.2" r="1.8"/><circle cx="4.2" cy="11.8" r="1.8"/><path d="M5.6 5.4 13.6 12M5.6 10.6 13.6 4"/>',
    undo: '<path d="M3 6.2h6.2a3.6 3.6 0 0 1 0 7.2H6.4"/><path d="M5.4 3.4 2.6 6.2l2.8 2.8"/>',
    redo: '<path d="M13 6.2H6.8a3.6 3.6 0 0 0 0 7.2h2.8"/><path d="M10.6 3.4l2.8 2.8-2.8 2.8"/>',
    layers: '<path d="M8 2 14 5.4 8 8.8 2 5.4Z"/><path d="M2 8.4 8 11.8l6-3.4M2 11.2 8 14.6l6-3.4"/>',
    music: '<path d="M6 12.6V4.2l6-1.4v8.4"/><circle cx="4.2" cy="12.6" r="1.8"/><circle cx="10.2" cy="11.2" r="1.8"/>',
    mic: '<rect x="5.8" y="1.8" width="4.4" height="7.4" rx="2.2"/><path d="M3.6 7.8a4.4 4.4 0 0 0 8.8 0M8 12.2v2"/>',
    "zoom-in": '<circle cx="7" cy="7" r="4.2"/><path d="M10.2 10.2 13.7 13.7M7 5v4M5 7h4"/>',
    "zoom-out": '<circle cx="7" cy="7" r="4.2"/><path d="M10.2 10.2 13.7 13.7M5 7h4"/>',
    expand: '<path d="M2.2 6V2.2H6M10 2.2h3.8V6M13.8 10v3.8H10M6 13.8H2.2V10"/>',
    stop: '<rect x="4" y="4" width="8" height="8" rx="1.2"/>'
  };

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function icon(name, size) {
    const s = size || 16;
    return `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.info}</svg>`;
  }

  /* ── storage ───────────────────────────────────────────────────────── */
  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem("iw." + key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) { return fallback; }
    },
    set(key, val) {
      try { localStorage.setItem("iw." + key, JSON.stringify(val)); } catch (e) { /* prototype */ }
    }
  };

  const NAV_USAGE_KEY = "navUsage";
  function navUsage() {
    const raw = store.get(NAV_USAGE_KEY, {});
    return raw && typeof raw === "object" ? raw : {};
  }
  function bumpNavUsage(id) {
    if (!id) return;
    const usage = navUsage();
    usage[id] = (usage[id] || 0) + 1;
    store.set(NAV_USAGE_KEY, usage);
  }
  function navRank(id) {
    return navUsage()[id] || 0;
  }

  const THEME_KEY = "theme";
  function currentTheme() {
    return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  }
  function applyTheme(theme) {
    if (theme === "dark") document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    store.set(THEME_KEY, theme);
    const btn = $("[data-theme-toggle]");
    if (btn) {
      btn.innerHTML = icon(theme === "dark" ? "sun" : "moon");
      btn.setAttribute("aria-label", theme === "dark" ? "切换到亮色" : "切换到暗色");
    }
  }

  /* ── artwork (inline SVG, 示意图) ──────────────────────────────────── */
  const HEIGHTS = [22, 38, 31, 52, 44, 66, 58, 74, 61, 83, 72, 90, 78, 96];
  function art(kind) {
    const k = kind || "grid";
    if (k === "arcs") {
      let rings = "";
      [16, 26, 36, 46, 56, 66].forEach((r, i) => {
        rings += `<circle cx="126" cy="52" r="${r}" fill="none" stroke="currentColor" stroke-opacity="${0.34 - i * 0.04}" stroke-width="1"/>`;
      });
      return `<svg viewBox="0 0 160 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g>${rings}</g><path d="M126 52 L182 52" stroke="currentColor" stroke-opacity=".5"/><path d="M126 52 L126 -14" stroke="currentColor" stroke-opacity=".5"/><path d="M96 42a30 30 0 0 1 30-30" fill="none" stroke="var(--accent)" stroke-width="2.2"/><circle cx="126" cy="52" r="3" fill="var(--accent)"/><path d="M12 92h42M12 80h24" stroke="currentColor" stroke-opacity=".3"/></svg>`;
    }
    if (k === "bars") {
      let bars = "";
      HEIGHTS.forEach((h, i) => {
        const accent = i === HEIGHTS.length - 2;
        bars += `<rect x="${12 + i * 10.2}" y="${92 - h}" width="6" height="${h}" rx="1" fill="${accent ? "var(--accent)" : "currentColor"}" fill-opacity="${accent ? 1 : 0.18 + (i % 3) * 0.12}"/>`;
      });
      return `<svg viewBox="0 0 160 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M6 93h148" stroke="currentColor" stroke-opacity=".28"/>${bars}</svg>`;
    }
    if (k === "contour") {
      return `<svg viewBox="0 0 160 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <path d="M-10 78C26 78 30 34 62 34s40 44 72 44 34-28 46-28" fill="none" stroke="currentColor" stroke-opacity=".42"/>
        <path d="M-10 90C26 90 32 48 64 48s38 40 70 40 36-24 48-24" fill="none" stroke="currentColor" stroke-opacity=".22"/>
        <path d="M-10 66C24 66 28 20 60 20s42 48 74 48 34-20 46-20" fill="none" stroke="currentColor" stroke-opacity=".18"/>
        <path d="M-10 100C30 100 34 62 66 62s36 38 68 38 32-20 44-20" fill="none" stroke="var(--accent)" stroke-width="1.6" stroke-opacity=".9"/>
        <circle cx="66" cy="62" r="2.6" fill="var(--accent)"/>
      </svg>`;
    }
    if (k === "dots") {
      let dots = "";
      for (let y = 0; y < 5; y++) {
        for (let x = 0; x < 9; x++) {
          const on = (x === 5 && y === 2) || (x === 6 && y === 2) || (x === 5 && y === 3);
          dots += `<circle cx="${14 + x * 17}" cy="${14 + y * 19}" r="${on ? 3.2 : 1.5}" fill="${on ? "var(--accent)" : "currentColor"}" fill-opacity="${on ? 1 : 0.32}"/>`;
        }
      }
      return `<svg viewBox="0 0 160 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${dots}</svg>`;
    }
    if (k === "type") {
      return `<svg viewBox="0 0 160 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect x="10" y="10" width="140" height="1" fill="currentColor" fill-opacity=".3"/>
        <text x="14" y="66" font-family="SF Mono, monospace" font-size="46" font-weight="700" fill="currentColor" fill-opacity=".86" letter-spacing="-2">Aa</text>
        <text x="14" y="86" font-family="SF Mono, monospace" font-size="7" fill="currentColor" fill-opacity=".45" letter-spacing="1.4">COVER / 16:9</text>
        <rect x="104" y="34" width="42" height="42" rx="3" fill="none" stroke="var(--accent)" stroke-width="1.4"/>
      </svg>`;
    }
    let lines = "";
    for (let i = 0; i < 9; i++) lines += `<path d="M0 ${8 + i * 11}H160" stroke="currentColor" stroke-opacity="${i % 3 === 0 ? 0.26 : 0.11}"/>`;
    let cols = "";
    for (let i = 0; i < 16; i++) cols += `<path d="M${8 + i * 10} 0V104" stroke="currentColor" stroke-opacity=".07"/>`;
    return `<svg viewBox="0 0 160 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${cols}${lines}<circle cx="112" cy="42" r="21" fill="currentColor" fill-opacity=".08"/><circle cx="112" cy="42" r="21" fill="none" stroke="currentColor" stroke-opacity=".35"/><path d="M112 21v42" stroke="var(--accent)" stroke-width="1.6"/><circle cx="112" cy="42" r="3" fill="var(--accent)"/></svg>`;
  }

  /* ── editorial covers (programmatic, 示意图) ─────────────────────── */
  let coverSeq = 0;
  function cover(kind) {
    const k = kind || "riso";
    const n = ++coverSeq;
    const f = (id) => `f${n}${id}`;
    if (k === "dusk") {
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><linearGradient id="${f("a")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="oklch(0.28 0.09 265)"/><stop offset=".62" stop-color="oklch(0.55 0.14 285)"/><stop offset="1" stop-color="oklch(0.82 0.12 55)"/></linearGradient></defs>
        <rect width="320" height="200" fill="url(#${f("a")})"/>
        <circle cx="228" cy="126" r="34" fill="oklch(0.94 0.08 80)" opacity=".92"/>
        <path d="M0 136h320M0 150h320M0 166h320M0 184h320" stroke="oklch(0.98 0.02 90)" stroke-opacity=".26"/>
        <path d="M42 70h76M42 82h46" stroke="oklch(0.98 0.02 90)" stroke-opacity=".6" stroke-width="2"/>
      </svg>`;
    }
    if (k === "mesh") {
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><filter id="${f("b")}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="28"/></filter></defs>
        <rect width="320" height="200" fill="oklch(0.94 0.02 90)"/>
        <g filter="url(#${f("b")})">
          <ellipse cx="106" cy="86" rx="86" ry="66" fill="oklch(0.72 0.14 340)" opacity=".72"/>
          <ellipse cx="214" cy="116" rx="92" ry="70" fill="oklch(0.72 0.14 245)" opacity=".7"/>
          <ellipse cx="166" cy="42" rx="58" ry="42" fill="oklch(0.9 0.12 95)" opacity=".7"/>
          <ellipse cx="266" cy="22" rx="44" ry="36" fill="oklch(0.78 0.12 30)" opacity=".55"/>
        </g>
        <rect width="320" height="200" fill="oklch(0.98 0.01 90)" opacity=".12"/>
      </svg>`;
    }
    if (k === "grid") {
      let cells = "";
      for (let y = 0; y < 7; y++) for (let x = 0; x < 11; x++) {
        const v = 0.12 + ((x * 7 + y * 11) % 8) * 0.055;
        cells += `<rect x="${8 + x * 28}" y="${6 + y * 28}" width="22" height="22" fill="oklch(${0.2 + v} 0.01 80)" opacity="${0.5 + (x + y) % 3 * 0.2}"/>`;
      }
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="oklch(0.16 0.01 80)"/>${cells}</svg>`;
    }
    if (k === "contour") {
      let lines = "";
      for (let i = 0; i < 12; i++) lines += `<path d="M-20 ${24 + i * 15} C 70 ${10 + i * 13}, 120 ${70 + i * 9}, 190 ${48 + i * 12} S 280 ${20 + i * 15}, 340 ${34 + i * 14}" fill="none" stroke="oklch(0.28 0.02 80)" stroke-opacity="${0.55 - i * 0.03}" stroke-width="${i % 4 === 0 ? 1.4 : 0.8}"/>`;
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="oklch(0.95 0.02 88)"/>${lines}<circle cx="188" cy="73" r="4" fill="oklch(0.58 0.21 28)"/></svg>`;
    }
    if (k === "waves") {
      let waves = "";
      for (let i = 0; i < 6; i++) {
        const y = 78 + i * 18;
        waves += `<path d="M0 ${y} C 46 ${y - 24}, 86 ${y + 20}, 132 ${y - 2} S 218 ${y - 26}, 264 ${y + 4} S 306 ${y - 10}, 320 ${y - 4} V200 H0Z" fill="oklch(${0.72 - i * 0.055} 0.1 196)" opacity="${0.96 - i * 0.08}"/>`;
      }
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="oklch(0.94 0.03 195)"/>${waves}</svg>`;
    }
    if (k === "type") {
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="320" height="200" fill="oklch(0.16 0.01 80)"/>
        <text x="34" y="126" font-family="Songti SC, Noto Serif SC, serif" font-size="92" font-weight="600" fill="oklch(0.96 0.01 90)">慢</text>
        <text x="196" y="126" font-family="Songti SC, Noto Serif SC, serif" font-size="92" font-weight="600" fill="oklch(0.62 0.2 30)">写</text>
        <path d="M36 152h250" stroke="oklch(0.96 0.01 90)" stroke-opacity=".5"/>
        <text x="36" y="174" font-family="SF Mono, monospace" font-size="9" letter-spacing="2" fill="oklch(0.9 0.01 90)" opacity=".6">SLOW WRITING / 01</text>
      </svg>`;
    }
    if (k === "riso") {
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="320" height="200" fill="oklch(0.94 0.03 88)"/>
        <circle cx="82" cy="116" r="58" fill="oklch(0.7 0.18 48)"/>
        <rect x="152" y="44" width="94" height="94" fill="oklch(0.55 0.13 155)"/>
        <path d="M152 138h146" stroke="oklch(0.58 0.21 28)" stroke-width="16"/>
        <circle cx="180" cy="120" r="24" fill="oklch(0.96 0.02 90)"/>
        <rect x="216" y="30" width="44" height="10" fill="oklch(0.24 0.02 80)"/>
      </svg>`;
    }
    if (k === "dots") {
      let dots = "";
      const palette = ["oklch(0.72 0.14 250)","oklch(0.72 0.14 340)","oklch(0.78 0.13 70)","oklch(0.68 0.12 160)","oklch(0.82 0.1 200)"];
      for (let i = 0; i < 26; i++) {
        const x = 18 + (i * 53) % 292, y = 22 + (i * 71) % 160, r = 4 + (i % 5) * 3.2;
        dots += `<circle cx="${x}" cy="${y}" r="${r}" fill="${palette[i % 5]}" opacity="${0.55 + (i % 3) * 0.15}"/>`;
      }
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="320" height="200" fill="oklch(0.2 0.05 285)"/>${dots}</svg>`;
    }
    if (k === "glass") {
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs><filter id="${f("c")}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="12"/></filter></defs>
        <rect width="320" height="200" fill="oklch(0.94 0.02 88)"/>
        <g filter="url(#${f("c")})"><path d="M168 42c40 10 60 44 44 78-16 32-64 44-96 20-30-22-28-70 2-90 16-10 32-12 50-8Z" fill="oklch(0.18 0.02 80)"/></g>
        <circle cx="252" cy="56" r="5" fill="oklch(0.62 0.2 30)"/>
        <path d="M34 168h74" stroke="oklch(0.3 0.01 80)" stroke-opacity=".35"/>
      </svg>`;
    }
    if (k === "paper") {
      return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <rect width="320" height="200" fill="oklch(0.95 0.025 87)"/>
        <path d="M30 44h168M30 60h132M30 76h152" stroke="oklch(0.3 0.02 80)" stroke-opacity=".28"/>
        <text x="30" y="132" font-family="Songti SC, Noto Serif SC, serif" font-size="30" fill="oklch(0.24 0.02 80)">把念头养成</text>
        <text x="30" y="168" font-family="Songti SC, Noto Serif SC, serif" font-size="30" fill="oklch(0.24 0.02 80)">一篇长文。</text>
        <rect x="244" y="36" width="30" height="30" fill="oklch(0.58 0.21 28)"/>
        <text x="250" y="58" font-family="SF Mono, monospace" font-size="12" fill="oklch(0.97 0.01 90)">灵</text>
      </svg>`;
    }
    // mono — architectural stripes
    let stripes = "";
    for (let i = 0; i < 18; i++) stripes += `<rect x="${i * 19}" y="0" width="${7 + (i % 4) * 3}" height="200" fill="oklch(${0.2 + (i % 5) * 0.1} 0.01 80)" opacity=".85"/>`;
    return `<svg class="cover-svg" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${stripes}<rect x="0" y="128" width="320" height="2" fill="oklch(0.95 0.01 90)" opacity=".5"/></svg>`;
  }

  /* ── shell ─────────────────────────────────────────────────────────── */
  function navHTML(active, navId) {
    return NAV.map((group) => `
      <div class="nav-group">
        <div class="nav-label">${group.label}</div>
        ${group.items.map((it) => {
          const on = (navId || active) === it.id;
          return `<a class="nav-item" href="${it.href}" data-od-id="nav-${it.id}"${on ? ' aria-current="page"' : ""} title="${it.label}">
            ${icon(it.icon, 15)}<span>${it.label}</span>
            ${it.count ? `<span class="nav-count${it.alert ? " alert" : ""}">${it.count}</span>` : ""}
          </a>`;
        }).join("")}
      </div>`).join("");
  }

  function shell() {
    const page = document.body.dataset.page || "inspiration";
    const navId = document.body.dataset.nav || page;
    const topbar = $("#topbar");
    if (!topbar) return;

    let accName = "韩";
    try {
      const raw = localStorage.getItem("iw.account");
      if (raw) {
        const first = raw.trim().charAt(0);
        const parsed = first === "{" || first === '"' ? JSON.parse(raw) : raw;
        if (typeof parsed === "string" && parsed.trim()) accName = parsed.trim();
        else if (parsed && parsed.name) accName = String(parsed.name).trim() || accName;
      }
    } catch (e) {}
    const avatarChar = accName.slice(0, 1).toUpperCase();

    topbar.innerHTML = `
      <a class="tn-brand" href="index.html" aria-label="灵感写手 · 回到灵感墙">
        <span class="tn-word">灵感写手</span>
      </a>
      <nav class="tn-links" aria-label="主导航">
        <div class="tn-items" data-tn-items></div>
        <div class="tn-more" data-tn-more hidden>
          <button type="button" data-nav-more aria-expanded="false">更多 ${icon("chevron-down", 10)}</button>
          <div class="tn-menu" hidden></div>
        </div>
      </nav>
      <div class="tb-right">
        <span class="demo-chip" title="原型内的数字与内容均为示例">示例数据</span>
        <button class="cmd-trigger cmd-trigger--nav" type="button" data-cmd data-od-id="cmd-trigger">
          ${icon("search", 13)}<span>搜索，或直接说</span><span class="kbd">⌘K</span>
        </button>
        <button class="icon-btn" type="button" data-timeline aria-label="最近操作与撤销" title="最近操作 ⌘H">${icon("clock")}</button>
        <button class="icon-btn" type="button" data-theme-toggle aria-label="切换主题" title="切换主题">${icon(currentTheme() === "dark" ? "sun" : "moon")}</button>
        ${page === "inspiration"
          ? `<button class="assist-trigger" type="button" data-page-assist aria-expanded="false" aria-controls="page-assistant" aria-label="打开助手">${icon("spark", 12)}<span>助手</span></button>`
          : `<button class="icon-btn" type="button" data-dock-toggle aria-label="打开助手" title="助手 ⌘J">${icon("spark")}</button>`}
        <div class="acc" data-acc>
          <button class="avatar" type="button" data-acc-btn aria-haspopup="menu" aria-expanded="false" aria-controls="acc-menu" aria-label="账号菜单：${esc(accName)}" title="账号菜单">${esc(avatarChar)}</button>
          <div class="acc-menu" id="acc-menu" data-acc-menu role="menu" aria-label="账号菜单" hidden>
            <div class="acc-head"><b>${esc(accName)}</b><span>本机账号 · 数据留在这台电脑</span></div>
            <a role="menuitem" href="settings.html#account">账号与安全</a>
            <div class="acc-sep" role="separator"></div>
            <button role="menuitem" type="button" data-logout>退出登录</button>
          </div>
        </div>
      </div>`;

    const items = $("[data-tn-items]", topbar);
    const moreWrap = $("[data-tn-more]", topbar);
    const moreBtn = $("[data-nav-more]", topbar);
    const menu = $(".tn-menu", topbar);
    const brand = $(".tn-brand", topbar);
    const right = $(".tb-right", topbar);

    const link = (it) => `<a class="tn-link" href="${it.href}" data-nav-id="${it.id}" data-od-id="nav-${it.id}"${it.id === navId ? ' aria-current="page"' : ""}>${it.label}</a>`;
    const menuLink = (it) => `<a href="${it.href}" data-nav-id="${it.id}" data-od-id="nav-${it.id}"${it.id === navId ? ' aria-current="page"' : ""}>${icon(it.icon || "spark", 13)}<span>${it.label}</span>${it.hint ? `<span class="mono">${it.hint}</span>` : ""}</a>`;

    function layoutNav() {
      const width = topbar.getBoundingClientRect().width;
      if (!width) return;
      const cs = getComputedStyle(topbar);
      const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      const gap = parseFloat(cs.columnGap) || 22;
      const avail = Math.max(0, width - pad - brand.getBoundingClientRect().width - right.getBoundingClientRect().width - gap * 2 - 6);

      moreWrap.hidden = false;
      moreWrap.style.visibility = "hidden";
      const moreW = moreBtn.getBoundingClientRect().width || 64;
      moreWrap.style.visibility = "";

      let visible = TOPBAR.length;
      items.innerHTML = TOPBAR.map(link).join("");
      while (visible > 0 && items.scrollWidth + (visible < TOPBAR.length ? moreW + 2 : 0) > avail) {
        visible -= 1;
        items.innerHTML = TOPBAR.slice(0, visible).map(link).join("");
      }

      const moved = TOPBAR.slice(visible).slice().sort((a, b) => {
        const byUse = navRank(b.id) - navRank(a.id);
        return byUse || TOPBAR.indexOf(a) - TOPBAR.indexOf(b);
      });
      if (moved.length) {
        moreWrap.hidden = false;
        menu.innerHTML = moved.map(menuLink).join("");
        if (moved.some((it) => it.id === navId)) moreBtn.setAttribute("aria-current", "page");
        else moreBtn.removeAttribute("aria-current");
      } else {
        moreWrap.hidden = true;
        menu.innerHTML = "";
        moreBtn.removeAttribute("aria-current");
      }
      menu.hidden = true;
      moreBtn.setAttribute("aria-expanded", "false");
    }

    topbar.addEventListener("click", (ev) => {
      const nav = ev.target.closest("[data-nav-id]");
      if (nav) bumpNavUsage(nav.dataset.navId);
    });

    if (moreBtn && menu) {
      moreBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        setAcc(false);
        const open = menu.hidden;
        menu.hidden = !open;
        moreBtn.setAttribute("aria-expanded", String(open));
      });
      document.addEventListener("click", (ev) => {
        if (!ev.target.closest(".tn-more")) {
          menu.hidden = true;
          moreBtn.setAttribute("aria-expanded", "false");
        }
      });
    }

    const acc = $("[data-acc]", topbar);
    const accBtn = $("[data-acc-btn]", topbar);
    const accMenu = $("[data-acc-menu]", topbar);
    const accItems = () => $$('[role="menuitem"]', accMenu);

    function setAcc(open) {
      accMenu.hidden = !open;
      accBtn.setAttribute("aria-expanded", String(open));
      if (open) {
        const first = accItems()[0];
        if (first) first.focus();
      }
    }

    accBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      if (menu) {
        menu.hidden = true;
        moreBtn.setAttribute("aria-expanded", "false");
      }
      setAcc(accMenu.hidden);
    });

    accBtn.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        setAcc(true);
      }
    });

    accMenu.addEventListener("keydown", (ev) => {
      const items = accItems();
      const idx = items.indexOf(document.activeElement);
      if (ev.key === "ArrowDown") {
        ev.preventDefault();
        items[(idx + 1) % items.length].focus();
      } else if (ev.key === "ArrowUp") {
        ev.preventDefault();
        items[(idx - 1 + items.length) % items.length].focus();
      } else if (ev.key === "Home") {
        ev.preventDefault();
        items[0].focus();
      } else if (ev.key === "End") {
        ev.preventDefault();
        items[items.length - 1].focus();
      }
    });

    document.addEventListener("keydown", (ev) => {
      if (ev.key === "Escape" && !accMenu.hidden) {
        setAcc(false);
        accBtn.focus();
      }
    });

    document.addEventListener("click", (ev) => {
      if (!ev.target.closest("[data-acc]")) setAcc(false);
    }, true);

    acc.addEventListener("focusout", (ev) => {
      if (!acc.contains(ev.relatedTarget)) setAcc(false);
    });

    $("[data-logout]", accMenu).addEventListener("click", () => {
      try { localStorage.removeItem("iw.session"); } catch (e) {}
      try { sessionStorage.removeItem("iw.session"); } catch (e) {}
      try { if ((window.name || "").indexOf("iw:session:") === 0) window.name = ""; } catch (e) {}
      try {
        const dir = location.pathname.replace(/[^/]*$/, "");
        ["/", dir].forEach((p) => {
          document.cookie = "iw_session=; Path=" + p + "; Max-Age=0";
        });
      } catch (e) {}
      const here = (location.pathname.split("/").pop() || "index.html") + location.search;
      location.href = "login.html?next=" + encodeURIComponent(here);
    });

    let raf = 0;
    const relayout = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(layoutNav);
    };
    window.addEventListener("resize", relayout);
    requestAnimationFrame(layoutNav);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(layoutNav);
  }

  /* ── timeline ──────────────────────────────────────────────────────── */
  const SEED = [
    { actor: "system", label: "文风遍完成 ·《AI 编程工具的三条分水岭》", diff: "2,140 字 · 引擎 WorkBuddy · 无降级", time: "11-17 14:08" },
    { actor: "mcp", label: "配图回写 · 3 张已锚定段落", diff: "§1 / §2 / §4 · image/compat", time: "11-17 14:07" },
    { actor: "chat", label: "对话改稿 · 开头改为场景切入", diff: "96 字 → 128 字 · 只改第一段", time: "11-17 14:04" },
    { actor: "ui", label: "封面大字", diff: "「分水岭」→「三条分水岭」", time: "11-17 13:58" },
    { actor: "ui", label: "状态", diff: "大纲 → 草稿", time: "11-17 13:52" },
    { actor: "system", label: "事实遍完成", diff: "6 条事实卡 · 无外部引用", time: "11-17 13:44" },
    { actor: "publish", label: "排期", diff: "11-19 20:00 · 小红书 / 公众号", time: "11-17 13:40" },
    { actor: "ui", label: "体裁", diff: "脚本 → 文章（保留分镜表）", time: "11-17 13:36" },
    { actor: "system", label: "写作参数", diff: "目标 1,200 字 · 构思深度 标准", time: "11-17 13:31" }
  ];
  const ACTOR_LABEL = { ui: "UI", chat: "CHAT", mcp: "MCP", publish: "PUBLISH", system: "SYSTEM" };
  let timeline = null;

  function timelineData() {
    if (!timeline) {
      const saved = store.get("timeline", null);
      timeline = Array.isArray(saved) && saved.length ? saved : SEED.map((e, i) => ({ seq: 149 - i, ...e }));
    }
    return timeline;
  }
  function saveTimeline() { store.set("timeline", timelineData()); }

  function log(entry) {
    const list = timelineData();
    const max = list.reduce((m, e) => Math.max(m, e.seq || 0), 0);
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    list.unshift({
      seq: max + 1,
      actor: entry.actor || "ui",
      label: entry.label,
      diff: entry.diff || "",
      time: `${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`
    });
    saveTimeline();
    renderTimeline();
    document.dispatchEvent(new CustomEvent("iw:log", { detail: { seq: max + 1 } }));
  }

  function tlItemHTML(e) {
    return `<div class="tl-item tl-item--${esc(e.actor)}" data-seq="${e.seq}">
      <div class="tl-top">
        <span class="tl-seq">#${String(e.seq).padStart(4, "0")}</span>
        <em class="tl-actor">${ACTOR_LABEL[e.actor] || "SYSTEM"}</em>
        <span class="tl-time">${esc(e.time)}</span>
      </div>
      <div class="tl-label">${esc(e.label)}</div>
      ${e.diff ? `<div class="tl-diff">${esc(e.diff)}</div>` : ""}
      <div class="tl-actions">
        <button class="btn btn-ghost btn-sm" type="button" data-revert="${e.seq}" title="三方合并回退，不影响之后的改动">${icon("refresh", 12)} 回退</button>
      </div>
    </div>`;
  }

  function renderTimeline(filter) {
    const body = $("[data-tl-body]");
    if (!body) return;
    if (!filter) {
      const on = $("[data-tl-filter] .is-on");
      filter = on ? on.dataset.f : "all";
    }
    const list = timelineData().filter((e) => filter === "all" || e.actor === filter);
    body.innerHTML = list.length
      ? `<div class="tl-date">今天 · 11-17 · 示例</div><div class="tl-list">${list.map(tlItemHTML).join("")}</div>`
      : `<p class="hint pad-3">没有这个来源的操作。</p>`;
  }

  function openTimeline() {
    closeAll();
    const wrap = document.createElement("div");
    wrap.className = "overlay-root";
    wrap.innerHTML = `<div class="scrim" data-close></div>
      <aside class="drawer" role="dialog" aria-modal="true" aria-label="最近操作">
        <div class="drawer-hd">
          <div>
            <h2>最近操作</h2>
            <span class="mono" style="color:var(--ink-4)">三方合并回退 · 撤销不会抹掉之后的改动</span>
          </div>
          <div class="right"><button class="icon-btn" type="button" data-close aria-label="关闭">${icon("x")}</button></div>
        </div>
        <div style="padding:10px 16px 0"><div class="chip-row" data-tl-filter>
          <button class="chip is-on" data-f="all" type="button">全部</button>
          <button class="chip" data-f="ui" type="button">界面</button>
          <button class="chip" data-f="chat" type="button">对话</button>
          <button class="chip" data-f="mcp" type="button">工具</button>
          <button class="chip" data-f="publish" type="button">发布</button>
          <button class="chip" data-f="system" type="button">系统</button>
        </div></div>
        <div class="drawer-bd" data-tl-body></div>
        <div class="drawer-ft">
          <span class="mono" style="color:var(--ink-4)">SQLite · WAL · 本地</span>
          <span class="right"></span>
          <a class="btn-link" href="settings.html">撤销与备份设置 ${icon("arrow", 12)}</a>
        </div>
      </aside>`;
    document.body.appendChild(wrap);
    renderTimeline("all");
    wrap.addEventListener("click", (ev) => {
      const t = ev.target.closest("[data-close]");
      if (t) closeOverlay(wrap);
      const f = ev.target.closest("[data-f]");
      if (f) {
        $$("[data-f]", wrap).forEach((b) => b.classList.toggle("is-on", b === f));
        renderTimeline(f.dataset.f);
      }
      const r = ev.target.closest("[data-revert]");
      if (r) {
        const seq = Number(r.dataset.revert);
        const item = timelineData().find((e) => e.seq === seq);
        log({ actor: "system", label: `回退 #${String(seq).padStart(4, "0")}`, diff: `${item ? item.label : ""} · 已按字段合并` });
        toast("已回退，之后的改动保持不变");
      }
    });
  }

  /* ── command palette ───────────────────────────────────────────────── */
  function paletteItems() {
    const items = [];
    NAV.forEach((g) => g.items.forEach((it) => items.push({ group: "页面", label: it.label, hint: it.href, href: it.href, icon: it.icon })));
    items.push({ group: "页面", label: "成稿工作区", hint: "studio.html", href: "studio.html", icon: "pen" });
    items.push({ group: "操作", label: "记一条灵感", hint: "⌘ N", action: () => { location.href = "index.html"; }, icon: "plus" });
    items.push({ group: "操作", label: "打开最近操作", hint: "⌘ ⇧ H", action: openTimeline, icon: "clock" });
    items.push({ group: "操作", label: "切换亮 / 暗主题", hint: "⌘ ⇧ L", action: () => applyTheme(currentTheme() === "dark" ? "light" : "dark"), icon: "moon" });
    items.push({ group: "操作", label: "打开助手", hint: "⌘ J", action: openDock, icon: "spark" });
    return items;
  }

  function openPalette() {
    closeAll();
    const wrap = document.createElement("div");
    wrap.className = "overlay-root";
    wrap.innerHTML = `<div class="scrim" data-close></div>
      <div class="palette" role="dialog" aria-modal="true" aria-label="快捷指令">
        <div class="palette-in">${icon("search", 16)}<input type="text" placeholder="搜索页面、条目，或输入「排期」「导出」…" autocomplete="off" aria-label="搜索"><span class="kbd">ESC</span></div>
        <div class="palette-list" data-pl-list></div>
        <div class="palette-ft"><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>⏎</kbd> 打开</span><span class="right mono">快捷指令 · 仅本机</span></div>
      </div>`;
    document.body.appendChild(wrap);
    const input = $("input", wrap);
    const list = $("[data-pl-list]", wrap);
    let index = 0;
    let shown = [];

    const render = () => {
      const q = input.value.trim().toLowerCase();
      shown = paletteItems().filter((it) => !q || it.label.toLowerCase().includes(q) || it.hint.toLowerCase().includes(q));
      if (index >= shown.length) index = Math.max(0, shown.length - 1);
      let last = "";
      list.innerHTML = shown.length
        ? shown.map((it, i) => {
            const head = it.group !== last ? `<div class="palette-group">${it.group}</div>` : "";
            last = it.group;
            return `${head}<button class="palette-item${i === index ? " sel" : ""}" type="button" data-i="${i}">
              ${icon(it.icon || "arrow", 14)}<span>${esc(it.label)}</span><span class="mono">${esc(it.hint)}</span></button>`;
          }).join("")
        : `<div class="palette-group">无匹配</div><p class="hint" style="padding:4px 10px 12px">试试「灵感」「发布」「主题」。</p>`;
    };
    const choose = (i) => {
      const it = shown[i];
      if (!it) return;
      closeOverlay(wrap);
      if (it.action) it.action();
      else if (it.href) location.href = it.href;
    };
    input.addEventListener("input", render);
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "ArrowDown") { ev.preventDefault(); index = Math.min(shown.length - 1, index + 1); render(); }
      if (ev.key === "ArrowUp") { ev.preventDefault(); index = Math.max(0, index - 1); render(); }
      if (ev.key === "Enter") { ev.preventDefault(); choose(index); }
      if (ev.key === "Escape") closeOverlay(wrap);
    });
    list.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-i]");
      if (b) choose(Number(b.dataset.i));
    });
    wrap.addEventListener("click", (ev) => { if (ev.target.closest("[data-close]")) closeOverlay(wrap); });
    render();
    setTimeout(() => input.focus(), 20);
  }

  /* ── toast / confirm ──────────────────────────────────────────────── */
  function toast(message, tone) {
    const wrap = $("[data-toast-wrap]") || (() => {
      const w = document.createElement("div");
      w.className = "toast-wrap";
      w.setAttribute("data-toast-wrap", "");
      document.body.appendChild(w);
      return w;
    })();
    const el = document.createElement("div");
    el.className = "toast";
    el.setAttribute("role", "status");
    el.innerHTML = `${icon(tone === "warn" ? "alert" : "check", 13)}<span>${esc(message)}</span>`;
    wrap.appendChild(el);
    setTimeout(() => { el.style.opacity = "0"; el.style.transition = "opacity 180ms"; setTimeout(() => el.remove(), 200); }, 2600);
  }

  function confirmDialog(opts) {
    return new Promise((resolve) => {
      const wrap = document.createElement("div");
      wrap.className = "overlay-root";
      wrap.innerHTML = `<div class="scrim" data-cancel></div>
        <div class="modal" role="dialog" aria-modal="true" aria-label="${esc(opts.title)}">
          <h2>${esc(opts.title)}</h2>
          <p>${opts.body || ""}</p>
          ${opts.note ? `<div class="callout mt-3">${icon("info", 14)}<div>${opts.note}</div></div>` : ""}
          <div class="modal-ft">
            <button class="btn btn-secondary" type="button" data-cancel>取消</button>
            <button class="btn ${opts.danger ? "btn-danger" : "btn-primary"}" type="button" data-ok>${esc(opts.confirm || "确认")}</button>
          </div>
        </div>`;
      document.body.appendChild(wrap);
      const done = (val) => { closeOverlay(wrap); resolve(val); };
      wrap.addEventListener("click", (ev) => {
        if (ev.target.closest("[data-ok]")) done(true);
        if (ev.target.closest("[data-cancel]")) done(false);
      });
      const ok = $("[data-ok]", wrap);
      setTimeout(() => ok && ok.focus(), 30);
    });
  }

  /* ── assistant dock ───────────────────────────────────────────────── */
  function dockHTML() {
    const ctx = document.body.dataset.title || "工作台";
    return `<div class="scrim" data-dock-close hidden></div>
      <section class="dock" data-dock hidden aria-label="助手">
        <div class="dock-hd">
          ${icon("spark", 15)}
          <div><h2>助手</h2><span class="dock-ctx">上下文 · ${esc(ctx)}</span></div>
          <div class="right"><button class="icon-btn" type="button" data-dock-close aria-label="收起助手">${icon("x", 14)}</button></div>
        </div>
        <div class="dock-bd" data-dock-body>
          <div class="msg msg--ai">我在。可以直接说改哪里，比如「标题更直接」「第 3 段压短」，或者让我把这条排到下周三。</div>
          <div class="msg msg--ai">改稿会落到时间线，能单步回退。</div>
        </div>
        <div class="dock-chips">
          <button class="chip" type="button" data-say="标题更直接">标题更直接</button>
          <button class="chip" type="button" data-say="正文压到 800 字">压到 800 字</button>
          <button class="chip" type="button" data-say="把封面大字换成三条分水岭">换封面大字</button>
          <button class="chip" type="button" data-say="排到下周三 20:00">排到下周三</button>
        </div>
        <div class="dock-ft">
          <div class="dock-in">
            <textarea data-dock-input rows="1" placeholder="和助手说一句，慢慢改…" aria-label="给助手下指令"></textarea>
            <button class="icon-btn" type="button" data-dock-send aria-label="发送">${icon("arrow", 15)}</button>
          </div>
          <div class="dock-note">${icon("lock", 10)} 示例环境 · 还没连接模型，说的话不会真的执行</div>
        </div>
      </section>`;
  }

  function openDock() {
    let dock = $("[data-dock]");
    if (!dock) {
      document.body.insertAdjacentHTML("beforeend", dockHTML());
      dock = $("[data-dock]");
      wireDock();
    }
    dock.hidden = false;
    const scrim = $("[data-dock-close].scrim");
    if (scrim) scrim.hidden = true;
    const btn = $("[data-dock-toggle]");
    if (btn) btn.classList.add("on");
    setTimeout(() => { const i = $("[data-dock-input]"); if (i) i.focus(); }, 30);
  }
  function closeDock() {
    const dock = $("[data-dock]");
    if (dock) dock.hidden = true;
    const btn = $("[data-dock-toggle]");
    if (btn) btn.classList.remove("on");
  }
  function wireDock() {
    const dock = $("[data-dock]");
    if (!dock) return;
    dock.addEventListener("click", (ev) => {
      if (ev.target.closest("[data-dock-close]")) closeDock();
      const say = ev.target.closest("[data-say]");
      if (say) sendToDock(say.dataset.say);
      if (ev.target.closest("[data-dock-send]")) sendToDock($("[data-dock-input]", dock).value);
    });
    const input = $("[data-dock-input]", dock);
    input.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" && !ev.shiftKey) { ev.preventDefault(); sendToDock(input.value); }
    });
  }
  function sendToDock(text) {
    const t = (text || "").trim();
    if (!t) return;
    const body = $("[data-dock-body]");
    const input = $("[data-dock-input]");
    body.insertAdjacentHTML("beforeend", `<div class="msg msg--me">${esc(t)}</div>`);
    input.value = "";
    body.scrollTop = body.scrollHeight;
    setTimeout(() => {
      body.insertAdjacentHTML("beforeend", `<div class="msg msg--ai">收到。这句会走改稿链：WorkBuddy → DeepSeek → 本地规则兜底，结果会以 diff 形式进时间线。<br><span class="mono" style="color:var(--ink-4)">示例：未调用模型</span></div>`);
      body.scrollTop = body.scrollHeight;
    }, 360);
  }

  /* ── overlays ─────────────────────────────────────────────────────── */
  function closeOverlay(el) {
    if (el && el.parentNode) el.remove();
  }
  function closeAll() {
    $$(".overlay-root").forEach((n) => n.remove());
  }

  /* ── boot ─────────────────────────────────────────────────────────── */
  function authGate() {
    try { if (localStorage.getItem("iw.session")) return true; } catch (e) {}
    try { if (sessionStorage.getItem("iw.session")) return true; } catch (e) {}
    if ((window.name || "").indexOf("iw:session:") === 0) return true;
    try {
      const m = document.cookie.match(/(?:^|; )iw_session=([^;]*)/);
      if (m && decodeURIComponent(m[1])) return true;
    } catch (e) {}
    const here = (location.pathname.split("/").pop() || "index.html") + location.search;
    location.replace("login.html?next=" + encodeURIComponent(here));
    return false;
  }

  function boot() {
    if (!authGate()) return;
    shell();
    $("#topbar") && $("#topbar").addEventListener("click", (ev) => {
      if (ev.target.closest("[data-cmd]")) openPalette();
      if (ev.target.closest("[data-timeline]")) openTimeline();
      if (ev.target.closest("[data-theme-toggle]")) applyTheme(currentTheme() === "dark" ? "light" : "dark");
      if (ev.target.closest("[data-dock-toggle]")) { const d = $("[data-dock]"); if (d && !d.hidden) closeDock(); else openDock(); }
    });
    document.addEventListener("click", (ev) => {
      const b = ev.target.closest("[data-open-timeline]");
      if (b) openTimeline();
      const d = ev.target.closest("[data-ask]");
      if (d) { openDock(); sendToDock(d.dataset.ask); }
    });
    document.addEventListener("keydown", (ev) => {
      const meta = ev.metaKey || ev.ctrlKey;
      if (meta && ev.key.toLowerCase() === "k") { ev.preventDefault(); openPalette(); }
      if (meta && ev.key.toLowerCase() === "j") { ev.preventDefault(); const d = $("[data-dock]"); if (d && !d.hidden) closeDock(); else openDock(); }
      if (ev.key === "Escape") {
        closeAll();
        closeDock();
      }
    });
    if (currentTheme() === "dark") applyTheme("dark");
  }

  document.addEventListener("DOMContentLoaded", boot);

  window.IW = { icon, art, cover, toast, confirm: confirmDialog, openPalette, openTimeline, openDock, closeDock, log, store, applyTheme, currentTheme, getTimeline: timelineData, $, $$, esc, NAV };
})();
