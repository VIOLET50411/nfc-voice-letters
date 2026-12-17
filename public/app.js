(() => {
  "use strict";

  const state = {
    config: null,
    staticMode: false,
    staticManifest: null,
    currentLetterId: null,
    nfcLetterId: null,
    entrySource: "direct",
    pinInput: "",
    isSubmittingPin: false,
    currentLetterData: null, // { letter, stats, history }
    mailboxData: null,       // { letters, summary }
    hasCountedPlayThisRun: false,
    toastTimer: null,
  };

  const els = {
    topBar: document.getElementById("topBar"),
    backMailboxBtn: document.getElementById("backMailboxBtn"),
    relockBtn: document.getElementById("relockBtn"),

    loadingView: document.getElementById("loadingView"),
    lockView: document.getElementById("lockView"),
    envelopeView: document.getElementById("envelopeView"),
    letterView: document.getElementById("letterView"),
    mailboxView: document.getElementById("mailboxView"),

    lockPreviewTag: document.getElementById("lockPreviewTag"),
    lockMailboxTitle: document.getElementById("lockMailboxTitle"),
    lockHint: document.getElementById("lockHint"),
    pinDots: document.getElementById("pinDots"),
    lockError: document.getElementById("lockError"),
    keypad: document.getElementById("keypad"),

    envelopeCard: document.getElementById("envelopeCard"),
    envelopeKicker: document.getElementById("envelopeKicker"),
    envelopeSavedStamp: document.getElementById("envelopeSavedStamp"),
    envelopeSavedStampDate: document.getElementById("envelopeSavedStampDate"),
    envNumber: document.getElementById("envNumber"),
    envWrittenDate: document.getElementById("envWrittenDate"),
    envRecipient: document.getElementById("envRecipient"),
    envTitle: document.getElementById("envTitle"),
    envSealChar: document.getElementById("envSealChar"),
    envHint: document.getElementById("envHint"),
    envSender: document.getElementById("envSender"),
    envSubnote: document.getElementById("envSubnote"),
    waxSealBtn: document.getElementById("waxSealBtn"),

    sheetNumber: document.getElementById("sheetNumber"),
    sheetWrittenDate: document.getElementById("sheetWrittenDate"),
    sheetRecipient: document.getElementById("sheetRecipient"),
    sheetTitle: document.getElementById("sheetTitle"),
    sheetSender: document.getElementById("sheetSender"),
    postmarkStamp: document.getElementById("postmarkStamp"),
    stampDateText: document.getElementById("stampDateText"),
    stampTimeText: document.getElementById("stampTimeText"),

    playerCard: document.getElementById("playerCard"),
    vinylDisc: document.getElementById("vinylDisc"),
    tonearm: document.getElementById("tonearm"),
    eqBars: document.getElementById("eqBars"),
    audioSeek: document.getElementById("audioSeek"),
    currentTimeText: document.getElementById("currentTimeText"),
    durationTimeText: document.getElementById("durationTimeText"),
    rewindBtn: document.getElementById("rewindBtn"),
    playPauseBtn: document.getElementById("playPauseBtn"),
    forwardBtn: document.getElementById("forwardBtn"),
    voiceAudio: document.getElementById("voiceAudio"),

    easterEggSection: document.getElementById("easterEggSection"),
    easterEggToggle: document.getElementById("easterEggToggle"),
    easterEggBtnLabel: document.getElementById("easterEggBtnLabel"),
    easterEggBody: document.getElementById("easterEggBody"),
    polaroidCard: document.getElementById("polaroidCard"),
    polaroidImg: document.getElementById("polaroidImg"),
    polaroidCaption: document.getElementById("polaroidCaption"),
    polaroidDate: document.getElementById("polaroidDate"),
    secretNoteCard: document.getElementById("secretNoteCard"),
    secretNoteText: document.getElementById("secretNoteText"),

    footprintToggle: document.getElementById("footprintToggle"),
    footprintChevron: document.getElementById("footprintChevron"),
    footprintStats: document.getElementById("footprintStats"),
    footprintListWrap: document.getElementById("footprintListWrap"),
    footprintList: document.getElementById("footprintList"),

    mailboxViewTitle: document.getElementById("mailboxViewTitle"),
    mailboxViewSubtitle: document.getElementById("mailboxViewSubtitle"),
    metricOpened: document.getElementById("metricOpened"),
    metricOpens: document.getElementById("metricOpens"),
    metricPlays: document.getElementById("metricPlays"),
    mailboxList: document.getElementById("mailboxList"),

    toast: document.getElementById("toast"),
  };

  function getWaxSealMarkup() {
    return `<img class="wax-seal-img" src="./assets/wax-seal-rose.png" alt="" />`;
  }

  function parseRouteParams() {
    const url = new URL(window.location.href);
    let letterId = url.searchParams.get("letter");
    if (!letterId) {
      const pathMatch = /^\/l\/([^/]+)\/?$/.exec(url.pathname);
      if (pathMatch) {
        letterId = decodeURIComponent(pathMatch[1]);
      }
    }
    const fromParam = url.searchParams.get("from");
    const viewParam = url.searchParams.get("view");
    return {
      letterId: letterId || null,
      source: fromParam === "nfc" ? "nfc" : "direct",
      view: viewParam === "mailbox" ? "mailbox" : "letter",
    };
  }

  function showToast(message, durationMs = 2800) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.classList.add("hidden");
    }, durationMs);
  }

  function showOnlyView(viewName) {
    const views = {
      loading: els.loadingView,
      lock: els.lockView,
      envelope: els.envelopeView,
      letter: els.letterView,
      mailbox: els.mailboxView,
    };
    Object.entries(views).forEach(([name, el]) => {
      if (!el) return;
      el.classList.toggle("hidden", name !== viewName);
    });

    const showNav = viewName === "envelope" || viewName === "letter" || viewName === "mailbox";
    els.topBar.classList.toggle("hidden", !showNav);
    if (els.backMailboxBtn) {
      els.backMailboxBtn.classList.toggle("hidden", viewName !== "envelope" && viewName !== "letter");
    }
    document.body.classList.toggle("is-mailbox-view", viewName === "mailbox");
  }

  // ===== GitHub Pages 纯静态本地兼容层（当没有后端 /api/* 时自动启用） =====
  const STATIC_AUTH_KEY = "warm_letter_static_auth_v1";
  const STATIC_STORE_KEY = "warm_letter_static_store_v1";
  const REVISIT_DEDUP_MS = 10 * 60 * 1000;

  function loadStaticStore() {
    try {
      const raw = window.localStorage.getItem(STATIC_STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object") {
        return { opens: parsed.opens || {}, plays: parsed.plays || {} };
      }
    } catch (_) {
      // ignore storage errors
    }
    return { opens: {}, plays: {} };
  }

  function saveStaticStore(store) {
    try {
      window.localStorage.setItem(STATIC_STORE_KEY, JSON.stringify(store));
    } catch (_) {
      // ignore storage errors
    }
  }

  function getClientChinaNow() {
    const now = new Date();
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const map = {};
    parts.forEach((p) => { map[p.type] = p.value; });
    const y = map.year || String(now.getFullYear());
    const m = map.month || String(now.getMonth() + 1).padStart(2, "0");
    const d = map.day || String(now.getDate()).padStart(2, "0");
    const hh = map.hour === "24" ? "00" : (map.hour || "00");
    const mm = map.minute || "00";
    return {
      isoUtc: now.toISOString(),
      date: `${y}-${m}-${d}`,
      time: `${hh}:${mm}`,
      displayDate: `${y}年${Number(m)}月${Number(d)}日`,
      stampDate: `${y}.${m}.${d}`,
    };
  }

  function summarizeClientDevice() {
    const ua = (navigator.userAgent || "").toLowerCase();
    if (ua.includes("iphone")) return "iPhone";
    if (ua.includes("ipad")) return "iPad";
    if (ua.includes("micromessenger")) return "微信内置浏览器";
    if (ua.includes("huawei") || ua.includes("harmony")) return "华为手机";
    if (ua.includes("xiaomi") || ua.includes("redmi") || ua.includes("miui")) return "小米手机";
    if (ua.includes("oppo") || ua.includes("oneplus")) return "OPPO/一加手机";
    if (ua.includes("vivo")) return "vivo手机";
    if (ua.includes("android")) return "Android 手机";
    if (ua.includes("macintosh")) return "Mac";
    if (ua.includes("windows")) return "Windows";
    return "浏览器";
  }

  function formatStaticVisits(rows) {
    return (rows || []).map((row, idx) => ({
      visitNumber: idx + 1,
      openedAt: row.openedAt,
      openedDate: row.openedDate,
      openedTime: row.openedTime,
      displayDate: row.displayDate,
      stampDate: row.stampDate,
      source: row.source,
      sourceLabel:
        idx === 0
          ? (row.source === "nfc" ? "轻碰信封 · 首次拆启" : "首次拆启这封信")
          : (row.source === "nfc" ? "再次轻碰信封重温" : row.source === "mailbox" ? "从语音信箱回看" : "再次打开重温"),
      deviceLabel: row.deviceLabel || "",
    }));
  }

  function buildStaticStats(visits, play) {
    const first = visits.length > 0 ? visits[0] : null;
    const last = visits.length > 0 ? visits[visits.length - 1] : null;
    return {
      isOpened: visits.length > 0,
      openCount: visits.length,
      firstOpened: first
        ? {
            date: first.openedDate,
            time: first.openedTime,
            displayDate: first.displayDate,
            stampDate: first.stampDate,
            source: first.source,
          }
        : null,
      lastOpened: last
        ? {
            date: last.openedDate,
            time: last.openedTime,
            displayDate: last.displayDate,
            stampDate: last.stampDate,
          }
        : null,
      playCount: play?.playCount || 0,
      lastPlayed: play?.lastPlayed || null,
    };
  }

  async function sha256Hex(text) {
    const buf = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(text.trim())
    );
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  async function ensureStaticManifest() {
    if (state.staticManifest) return state.staticManifest;
    const res = await fetch("./letters-data.json", { cache: "no-store" });
    if (!res.ok) throw new Error("Failed to load letters-data.json");
    state.staticManifest = await res.json();
    return state.staticManifest;
  }

  async function handleStaticApi(rawUrl, options = {}) {
    const manifest = await ensureStaticManifest();
    const parsedUrl = new URL(rawUrl, window.location.origin);
    const pathname = parsedUrl.pathname;
    const method = (options.method || "GET").toUpperCase();
    const body = options.body ? JSON.parse(options.body) : {};
    const authed =
      !manifest.passcodeRequired ||
      window.localStorage.getItem(STATIC_AUTH_KEY) === manifest.passcodeSha256;

    if (pathname === "/api/config" && method === "GET") {
      return {
        ok: true,
        status: 200,
        data: {
          mailboxTitle: manifest.mailboxTitle,
          mailboxSubtitle: manifest.mailboxSubtitle || "",
          passcodeRequired: Boolean(manifest.passcodeRequired),
          passcodeHint: manifest.passcodeHint || "",
          passcodeLength: manifest.passcodeLength || 4,
          defaultLetterId: manifest.defaultLetterId || "01",
          authenticated: authed,
          previewEnvelope: null,
        },
      };
    }

    if (pathname === "/api/unlock" && method === "POST") {
      const provided = String(body.passcode || "").trim();
      let matched = false;
      if (window.crypto && window.crypto.subtle) {
        const digest = await sha256Hex(provided);
        matched = digest === manifest.passcodeSha256;
      }
      if (!matched) {
        return {
          ok: false,
          status: 401,
          data: { ok: false, error: "暗号不太对哦，再想想我们的专属数字～" },
        };
      }
      window.localStorage.setItem(STATIC_AUTH_KEY, manifest.passcodeSha256);
      return { ok: true, status: 200, data: { ok: true } };
    }

    if (pathname === "/api/lock" && method === "POST") {
      window.localStorage.removeItem(STATIC_AUTH_KEY);
      return { ok: true, status: 200, data: { ok: true } };
    }

    if (!authed) {
      return { ok: false, status: 401, data: { error: "请先输入暗号解锁" } };
    }

    const store = loadStaticStore();

    if (pathname === "/api/mailbox" && method === "GET") {
      let openedLetters = 0;
      let totalOpens = 0;
      let totalPlays = 0;
      const letters = (manifest.letters || []).map((letter) => {
        const visits = formatStaticVisits(store.opens[letter.id] || []);
        const play = store.plays[letter.id] || null;
        const stats = buildStaticStats(visits, play);
        if (stats.isOpened) openedLetters += 1;
        totalOpens += stats.openCount;
        totalPlays += stats.playCount;
        const sealedMystery = Boolean(letter.hideContentUntilOpened && !stats.isOpened);
        return {
          id: letter.id,
          numberLabel: letter.numberLabel,
          title: sealedMystery ? "" : letter.title,
          recipient: letter.recipient,
          sender: letter.sender,
          writtenDate: letter.writtenDate,
          sealText: letter.sealText,
          sealedMystery,
          stats,
        };
      });
      return {
        ok: true,
        status: 200,
        data: {
          letters,
          summary: {
            totalLetters: letters.length,
            openedLetters,
            totalOpens,
            totalPlays,
          },
        },
      };
    }

    const match = /^\/api\/letters\/([^/]+)(?:\/(open|play))?$/.exec(pathname);
    if (match) {
      const letterId = decodeURIComponent(match[1]);
      const action = match[2];
      const letter = (manifest.letters || []).find((l) => l.id === letterId);
      if (!letter) {
        return { ok: false, status: 404, data: { error: "没有找到这封信件" } };
      }

      if (!action && method === "GET") {
        const visits = formatStaticVisits(store.opens[letter.id] || []);
        const stats = buildStaticStats(visits, store.plays[letter.id] || null);
        return { ok: true, status: 200, data: { letter, stats, history: visits } };
      }

      if (action === "open" && method === "POST") {
        const existing = store.opens[letter.id] || [];
        const isFirstOpen = existing.length === 0;
        const nowStamp = getClientChinaNow();
        let recordedNewVisit = false;

        if (isFirstOpen) {
          existing.push({
            openedAt: nowStamp.isoUtc,
            openedDate: nowStamp.date,
            openedTime: nowStamp.time,
            displayDate: nowStamp.displayDate,
            stampDate: nowStamp.stampDate,
            source: body.source || "nfc",
            deviceLabel: summarizeClientDevice(),
          });
          recordedNewVisit = true;
        } else {
          const last = existing[existing.length - 1];
          const elapsed = Date.now() - Date.parse(last.openedAt);
          if (!Number.isFinite(elapsed) || elapsed >= REVISIT_DEDUP_MS) {
            existing.push({
              openedAt: nowStamp.isoUtc,
              openedDate: nowStamp.date,
              openedTime: nowStamp.time,
              displayDate: nowStamp.displayDate,
              stampDate: nowStamp.stampDate,
              source: body.source || "nfc",
              deviceLabel: summarizeClientDevice(),
            });
            recordedNewVisit = true;
          }
        }

        store.opens[letter.id] = existing;
        saveStaticStore(store);

        const visits = formatStaticVisits(existing);
        const stats = buildStaticStats(visits, store.plays[letter.id] || null);
        return {
          ok: true,
          status: 200,
          data: { isFirstOpen, recordedNewVisit, nowStamp, letter, stats, history: visits },
        };
      }

      if (action === "play" && method === "POST") {
        const nowStamp = getClientChinaNow();
        const current = store.plays[letter.id] || { playCount: 0, lastPlayed: null };
        current.playCount += 1;
        current.lastPlayed = {
          date: nowStamp.date,
          time: nowStamp.time,
          displayDate: nowStamp.displayDate,
        };
        store.plays[letter.id] = current;
        saveStaticStore(store);
        return {
          ok: true,
          status: 200,
          data: { playCount: current.playCount, lastPlayed: current.lastPlayed },
        };
      }
    }

    return { ok: false, status: 404, data: { error: "Not found" } };
  }

  async function apiFetch(url, options = {}) {
    if (state.staticMode) {
      return handleStaticApi(url, options);
    }

    try {
      const res = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(options.headers || {}),
        },
      });
      const contentType = res.headers.get("content-type") || "";
      if (url.startsWith("/api/config") && (!res.ok || !contentType.includes("application/json"))) {
        state.staticMode = true;
        return handleStaticApi(url, options);
      }
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    } catch (_) {
      if (url.startsWith("/api/config")) {
        state.staticMode = true;
        return handleStaticApi(url, options);
      }
      return { ok: false, status: 0, data: {} };
    }
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
    const total = Math.floor(seconds);
    const mins = Math.floor(total / 60);
    const secs = total % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function updateSeekVisual() {
    const min = Number(els.audioSeek.min) || 0;
    const max = Number(els.audioSeek.max) || 100;
    const val = Number(els.audioSeek.value) || 0;
    const pct = max > min ? ((val - min) / (max - min)) * 100 : 0;
    els.audioSeek.style.background = `linear-gradient(90deg, #a4322e 0%, #c69a55 ${pct}%, rgba(164, 130, 94, 0.24) ${pct}%)`;
  }

  function setPlayingVisual(isPlaying) {
    if (els.playerCard) {
      els.playerCard.classList.toggle("is-playing", isPlaying);
    }
    els.vinylDisc.classList.toggle("playing", isPlaying);
    els.tonearm.classList.toggle("engaged", isPlaying);
    els.eqBars.classList.toggle("playing", isPlaying);

    const playIcon = els.playPauseBtn.querySelector(".icon-play");
    const pauseIcon = els.playPauseBtn.querySelector(".icon-pause");
    if (playIcon && pauseIcon) {
      playIcon.classList.toggle("hidden", isPlaying);
      pauseIcon.classList.toggle("hidden", !isPlaying);
    }
  }

  function pauseAudioQuietly() {
    if (!els.voiceAudio.paused) {
      els.voiceAudio.pause();
    }
    setPlayingVisual(false);
  }

  function bindAudioToLetter(letter) {
    const targetSrc = new URL(letter.audioUrl, window.location.href).href;
    if (els.voiceAudio.src !== targetSrc) {
      pauseAudioQuietly();
      els.voiceAudio.src = letter.audioUrl;
      els.voiceAudio.load();
      els.audioSeek.value = "0";
      els.currentTimeText.textContent = "00:00";
      els.durationTimeText.textContent = "00:00";
      updateSeekVisual();
      state.hasCountedPlayThisRun = false;
    }
  }

  async function recordPlayIfNeeded() {
    if (state.hasCountedPlayThisRun || !state.currentLetterId) return;
    state.hasCountedPlayThisRun = true;
    const res = await apiFetch(
      `/api/letters/${encodeURIComponent(state.currentLetterId)}/play`,
      { method: "POST", body: JSON.stringify({}) }
    );
    if (res.ok && state.currentLetterData) {
      state.currentLetterData.stats.playCount = res.data.playCount;
      state.currentLetterData.stats.lastPlayed = res.data.lastPlayed;
      renderFootprintSummary(state.currentLetterData.stats);
    }
  }

  // ===== 1. 暗号锁逻辑 =====
  function renderPinDots() {
    const total = state.config?.passcodeLength || 4;
    els.pinDots.innerHTML = "";
    for (let i = 0; i < total; i++) {
      const dot = document.createElement("span");
      dot.className = "pin-dot" + (i < state.pinInput.length ? " filled" : "");
      els.pinDots.appendChild(dot);
    }
  }

  async function handlePinDigit(digit) {
    if (state.isSubmittingPin) return;
    const maxLen = state.config?.passcodeLength || 4;
    if (state.pinInput.length >= maxLen) return;

    els.lockError.textContent = "";
    state.pinInput += digit;
    renderPinDots();

    if (state.pinInput.length === maxLen) {
      state.isSubmittingPin = true;
      const attempt = state.pinInput;
      const res = await apiFetch("/api/unlock", {
        method: "POST",
        body: JSON.stringify({ passcode: attempt }),
      });
      state.isSubmittingPin = false;

      if (res.ok) {
        state.pinInput = "";
        showToast("暗号正确，正在为你递上信封…", 1800);
        await enterAuthenticatedApp();
      } else {
        els.lockError.textContent = res.data?.error || "暗号不太对哦，再试试～";
        els.pinDots.classList.remove("shake");
        void els.pinDots.offsetWidth;
        els.pinDots.classList.add("shake");
        state.pinInput = "";
        setTimeout(renderPinDots, 320);
      }
    }
  }

  function renderLockView() {
    const cfg = state.config;
    els.lockMailboxTitle.textContent = cfg.mailboxTitle;
    if (els.lockHint) {
      els.lockHint.textContent = cfg.passcodeHint || "";
    }
    state.pinInput = "";
    els.lockError.textContent = "";
    renderPinDots();
    showOnlyView("lock");
  }

  // ===== 2. 火漆印信封逻辑 =====
  function renderEnvelopeView(data) {
    const { letter, stats } = data;
    bindAudioToLetter(letter);

    els.envelopeCard.classList.remove("opening");
    els.envNumber.textContent = letter.numberLabel;
    els.envWrittenDate.textContent = letter.writtenDate;
    const hasRecipient = Boolean(letter.recipient && letter.recipient.trim());
    const envMetaEl = els.envNumber.parentElement;
    if (envMetaEl) {
      envMetaEl.classList.toggle("hidden", !hasRecipient);
    }
    els.envRecipient.textContent = hasRecipient
      ? letter.recipient
      : [letter.numberLabel, letter.writtenDate].filter(Boolean).join("·");
    const hasTitle = Boolean(letter.title && letter.title.trim());
    els.envTitle.textContent = letter.title || "";
    els.envTitle.classList.toggle("hidden", !hasTitle);
    els.envSealChar.innerHTML = getWaxSealMarkup(letter.sealText);
    els.envSender.textContent = `—— ${letter.sender}`;

    if (stats.isOpened && stats.firstOpened) {
      els.envelopeSavedStamp.classList.remove("hidden");
      els.envelopeSavedStampDate.textContent = stats.firstOpened.stampDate;
      els.envHint.textContent = `曾在 ${stats.firstOpened.displayDate} 拆封 · 轻触火漆再次听我念给你听`;
    } else {
      els.envelopeSavedStamp.classList.add("hidden");
      els.envHint.textContent = letter.envelopeHint || "轻触火漆印，拆开听我念给你听";
    }

    showOnlyView("envelope");
  }

  async function handleUnsealEnvelope() {
    if (!state.currentLetterData) return;
    const letter = state.currentLetterData.letter;
    bindAudioToLetter(letter);
    pauseAudioQuietly();

    els.envelopeCard.classList.add("opening");

    const openReq = apiFetch(
      `/api/letters/${encodeURIComponent(letter.id)}/open`,
      {
        method: "POST",
        body: JSON.stringify({ source: state.entrySource }),
      }
    );

    const [res] = await Promise.all([
      openReq,
      new Promise((resolve) => setTimeout(resolve, 420)),
    ]);

    if (!res.ok) {
      els.envelopeCard.classList.remove("opening");
      showToast(res.data?.error || "信封卡了一下，请再轻触一次");
      return;
    }

    state.currentLetterData = {
      letter: res.data.letter,
      stats: res.data.stats,
      history: res.data.history,
    };

    renderLetterView(state.currentLetterData, {
      justFirstStamped: Boolean(res.data.isFirstOpen),
      recordedNewVisit: Boolean(res.data.recordedNewVisit),
    });

    // 后台刷新信箱摘要
    refreshMailboxSummarySilently();
  }

  // ===== 3. 展开信纸 + 播放器 + 折叠彩蛋 + 足迹 =====
  function renderFootprintSummary(stats) {
    els.footprintStats.textContent = `共拆启 ${stats.openCount} 次 · 聆听 ${stats.playCount} 次`;
  }

  function renderFootprintList(history) {
    els.footprintList.innerHTML = "";
    if (!history || history.length === 0) {
      const emptyLi = document.createElement("li");
      emptyLi.className = "footprint-item";
      emptyLi.textContent = "等待你拆开这封信，留存第一枚日期邮戳";
      els.footprintList.appendChild(emptyLi);
      return;
    }

    history.forEach((item) => {
      const li = document.createElement("li");
      li.className = "footprint-item" + (item.visitNumber === 1 ? " is-first" : "");

      const top = document.createElement("div");
      top.className = "footprint-item-top";

      const dateSpan = document.createElement("span");
      dateSpan.textContent = `${item.displayDate} ${item.openedTime}`;

      const tagSpan = document.createElement("span");
      tagSpan.className = "footprint-item-tag";
      tagSpan.textContent = item.visitNumber === 1 ? "首次邮戳" : `第 ${item.visitNumber} 次`;

      top.appendChild(dateSpan);
      top.appendChild(tagSpan);

      const meta = document.createElement("div");
      meta.className = "footprint-item-meta";
      meta.textContent = item.deviceLabel
        ? `${item.sourceLabel} · ${item.deviceLabel}`
        : item.sourceLabel;

      li.appendChild(top);
      li.appendChild(meta);
      els.footprintList.appendChild(li);
    });
  }

  function renderEasterEgg(easterEgg) {
    // 每次切换信件都默认收起，绝不剧透手写信
    els.easterEggToggle.setAttribute("aria-expanded", "false");
    els.easterEggBody.classList.add("hidden");

    if (!easterEgg || (!easterEgg.photoUrl && !easterEgg.secretNote)) {
      els.easterEggSection.classList.add("hidden");
      return;
    }

    els.easterEggSection.classList.remove("hidden");
    els.easterEggBtnLabel.textContent =
      easterEgg.buttonLabel || "拆开夹在信封里的照片与悄悄话";

    if (easterEgg.photoUrl) {
      els.polaroidCard.classList.remove("hidden");
      els.polaroidImg.src = easterEgg.photoUrl;
      const cap = (easterEgg.photoCaption || "").trim();
      const dt = (easterEgg.photoDate || "").trim();
      els.polaroidCaption.textContent = cap;
      els.polaroidCaption.classList.toggle("hidden", !cap);
      els.polaroidDate.textContent = dt;
      els.polaroidDate.classList.toggle("hidden", !dt);
      const captionRow = els.polaroidCaption.parentElement;
      if (captionRow) {
        captionRow.classList.toggle("hidden", !cap && !dt);
      }
    } else {
      els.polaroidCard.classList.add("hidden");
    }

    if (easterEgg.secretNote) {
      els.secretNoteCard.classList.remove("hidden");
      els.secretNoteText.textContent = easterEgg.secretNote;
    } else {
      els.secretNoteCard.classList.add("hidden");
    }
  }

  function renderLetterView(data, opts = {}) {
    const { letter, stats, history } = data;
    bindAudioToLetter(letter);

    els.sheetNumber.textContent = letter.numberLabel;
    els.sheetWrittenDate.textContent = letter.writtenDate;
    if (els.sheetRecipient) {
      els.sheetRecipient.textContent = letter.recipient || "";
    }
    const hasTitle = Boolean(letter.title && letter.title.trim());
    els.sheetTitle.textContent = letter.title || "";
    els.sheetTitle.classList.toggle("hidden", !hasTitle);
    els.sheetSender.textContent = `—— ${letter.sender}`;

    if (stats.firstOpened) {
      els.stampDateText.textContent = stats.firstOpened.stampDate;
      els.stampTimeText.textContent = `${stats.firstOpened.time} · 已签收`;
    } else {
      els.stampDateText.textContent = "待盖戳";
      els.stampTimeText.textContent = "等待拆封";
    }

    els.postmarkStamp.classList.remove("just-stamped");
    if (opts.justFirstStamped) {
      void els.postmarkStamp.offsetWidth;
      els.postmarkStamp.classList.add("just-stamped");
    }

    renderEasterEgg(letter.easterEgg);
    renderFootprintSummary(stats);
    renderFootprintList(history);

    showOnlyView("letter");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ===== 4. 有声信箱时光轴 =====
  async function refreshMailboxSummarySilently() {
    const res = await apiFetch("/api/mailbox");
    if (res.ok) {
      state.mailboxData = res.data;
    }
  }

  async function openMailboxView() {
    pauseAudioQuietly();
    const res = await apiFetch("/api/mailbox");
    if (!res.ok) {
      if (res.status === 401) {
        renderLockView();
        return;
      }
      showToast("加载信箱失败，请稍后再试");
      return;
    }

    state.mailboxData = res.data;
    const { letters, summary } = res.data;
    els.mailboxViewTitle.textContent = state.config.mailboxTitle;
    if (els.mailboxViewSubtitle) {
      els.mailboxViewSubtitle.textContent = state.config.mailboxSubtitle;
    }
    els.metricOpened.textContent = `${summary.openedLetters} / ${summary.totalLetters}`;
    if (els.metricOpens) {
      els.metricOpens.textContent = String(summary.totalOpens);
    }
    if (els.metricPlays) {
      els.metricPlays.textContent = String(summary.totalPlays);
    }

    els.mailboxList.innerHTML = "";
    letters.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mailbox-item" + (item.stats.isOpened ? "" : " is-sealed");

      const badge = document.createElement("div");
      badge.className = "mailbox-seal-badge";
      badge.innerHTML = getWaxSealMarkup(item.sealText);

      const body = document.createElement("div");
      body.className = "mailbox-item-body";

      const top = document.createElement("div");
      top.className = "mailbox-item-top";

      const title = document.createElement("h2");
      title.className = "mailbox-item-title";
      const labelText = item.title || item.writtenDate || "";
      title.textContent = labelText
        ? `${item.numberLabel} · ${labelText}`
        : item.numberLabel;

      const pill = document.createElement("span");
      pill.className = "mailbox-date-pill";
      pill.textContent = item.stats.firstOpened
        ? `${item.stats.firstOpened.stampDate} 拆封`
        : "待轻碰拆启";

      top.appendChild(title);
      top.appendChild(pill);

      body.appendChild(top);

      btn.appendChild(badge);
      btn.appendChild(body);

      btn.addEventListener("click", async () => {
        if (item.sealedMystery && state.nfcLetterId !== item.id) {
          showToast("这封信还贴着火漆，收到手写信后用手机轻碰信封就能拆开它啦", 3200);
          return;
        }
        state.currentLetterId = item.id;
        state.entrySource = state.nfcLetterId === item.id ? "nfc" : "mailbox";
        updateUrlLetterParam(item.id);
        await loadAndDisplayLetter(item.id, { skipEnvelopeIfOpened: true });
      });

      els.mailboxList.appendChild(btn);
    });

    showOnlyView("mailbox");
  }

  function updateUrlLetterParam(letterId) {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("letter", letterId);
      url.searchParams.delete("view");
      window.history.replaceState({}, "", url.toString());
    } catch (_) {
      // ignore history errors
    }
  }

  async function loadAndDisplayLetter(letterId, opts = {}) {
    const res = await apiFetch(`/api/letters/${encodeURIComponent(letterId)}`);
    if (!res.ok) {
      if (res.status === 401) {
        renderLockView();
        return;
      }
      showToast(res.data?.error || "找不到这封信件");
      return;
    }

    state.currentLetterId = res.data.letter.id;
    state.currentLetterData = res.data;

    // 如果是从信箱回看已拆封的信，直接展开信纸并记录一次重温（10分钟去重）
    if (opts.skipEnvelopeIfOpened && res.data.stats.isOpened) {
      const revisitRes = await apiFetch(
        `/api/letters/${encodeURIComponent(letterId)}/open`,
        {
          method: "POST",
          body: JSON.stringify({ source: "mailbox" }),
        }
      );
      if (revisitRes.ok) {
        state.currentLetterData = {
          letter: revisitRes.data.letter,
          stats: revisitRes.data.stats,
          history: revisitRes.data.history,
        };
      }
      renderLetterView(state.currentLetterData, { justFirstStamped: false });
      return;
    }

    // 默认进入火漆印信封页面（NFC 轻碰进入始终先见信封，点击火漆印既充满仪式感又能完美触发手机播放音频）
    renderEnvelopeView(state.currentLetterData);
  }

  async function enterAuthenticatedApp() {
    if (els.topMailboxTitle) {
      els.topMailboxTitle.textContent = state.config.mailboxTitle;
    }
    els.relockBtn.classList.toggle("hidden", !state.config.passcodeRequired);

    const route = parseRouteParams();
    state.nfcLetterId = route.source === "nfc" ? route.letterId : null;
    state.currentLetterId = route.letterId || state.config.defaultLetterId || "01";

    // 解锁后优先进入有声信箱界面
    await openMailboxView();
  }

  // ===== 事件绑定 =====
  function bindEvents() {
    // 暗号锁数字键盘
    els.keypad.addEventListener("click", (e) => {
      const btn = e.target.closest("button");
      if (!btn) return;
      const digit = btn.dataset.digit;
      const action = btn.dataset.action;
      if (digit !== undefined) {
        handlePinDigit(digit);
      } else if (action === "clear") {
        state.pinInput = "";
        els.lockError.textContent = "";
        renderPinDots();
      } else if (action === "backspace") {
        state.pinInput = state.pinInput.slice(0, -1);
        els.lockError.textContent = "";
        renderPinDots();
      }
    });

    // 支持电脑键盘直接输入暗号
    window.addEventListener("keydown", (e) => {
      if (els.lockView.classList.contains("hidden")) return;
      if (/^[0-9]$/.test(e.key)) {
        handlePinDigit(e.key);
      } else if (e.key === "Backspace") {
        state.pinInput = state.pinInput.slice(0, -1);
        renderPinDots();
      } else if (e.key === "Escape") {
        state.pinInput = "";
        renderPinDots();
      }
    });

    // 点击火漆印拆信
    els.waxSealBtn.addEventListener("click", handleUnsealEnvelope);

    // 返回信箱
    if (els.backMailboxBtn) {
      els.backMailboxBtn.addEventListener("click", openMailboxView);
    }

    // 重新上锁
    els.relockBtn.addEventListener("click", async () => {
      pauseAudioQuietly();
      await apiFetch("/api/lock", { method: "POST", body: JSON.stringify({}) });
      showToast("已重新合上暗号锁");
      renderLockView();
    });

    // 音频播放器控制
    els.playPauseBtn.addEventListener("click", async () => {
      if (els.voiceAudio.paused) {
        try {
          await els.voiceAudio.play();
          setPlayingVisual(true);
          recordPlayIfNeeded();
        } catch (_) {
          showToast("音频加载中，请再点一下试试");
        }
      } else {
        els.voiceAudio.pause();
        setPlayingVisual(false);
      }
    });

    els.rewindBtn.addEventListener("click", () => {
      els.voiceAudio.currentTime = Math.max(0, els.voiceAudio.currentTime - 10);
    });

    els.forwardBtn.addEventListener("click", () => {
      const dur = Number.isFinite(els.voiceAudio.duration) ? els.voiceAudio.duration : 0;
      els.voiceAudio.currentTime = Math.min(dur, els.voiceAudio.currentTime + 10);
    });

    els.audioSeek.addEventListener("input", () => {
      const dur = els.voiceAudio.duration;
      if (Number.isFinite(dur) && dur > 0) {
        els.voiceAudio.currentTime = (Number(els.audioSeek.value) / 100) * dur;
      }
      updateSeekVisual();
    });

    els.voiceAudio.addEventListener("loadedmetadata", () => {
      els.durationTimeText.textContent = formatDuration(els.voiceAudio.duration);
    });

    els.voiceAudio.addEventListener("timeupdate", () => {
      const dur = els.voiceAudio.duration;
      const cur = els.voiceAudio.currentTime;
      els.currentTimeText.textContent = formatDuration(cur);
      if (Number.isFinite(dur) && dur > 0) {
        els.audioSeek.value = String((cur / dur) * 100);
        updateSeekVisual();
      }
    });

    els.voiceAudio.addEventListener("play", () => {
      setPlayingVisual(true);
    });

    els.voiceAudio.addEventListener("pause", () => {
      setPlayingVisual(false);
    });

    els.voiceAudio.addEventListener("ended", () => {
      setPlayingVisual(false);
      state.hasCountedPlayThisRun = false; // 听完后重听可再计一次聆听
    });

    els.voiceAudio.addEventListener("error", () => {
      setPlayingVisual(false);
      showToast("音频加载失败，请确认音频文件已放入 public/media/");
    });

    // 折叠照片与彩蛋区
    els.easterEggToggle.addEventListener("click", () => {
      const expanded = els.easterEggToggle.getAttribute("aria-expanded") === "true";
      els.easterEggToggle.setAttribute("aria-expanded", String(!expanded));
      els.easterEggBody.classList.toggle("hidden", expanded);
    });

    // 足迹列表展开/折叠
    els.footprintToggle.addEventListener("click", () => {
      const expanded = els.footprintToggle.getAttribute("aria-expanded") === "true";
      els.footprintToggle.setAttribute("aria-expanded", String(!expanded));
      els.footprintChevron.classList.toggle("open", !expanded);
      els.footprintListWrap.classList.toggle("hidden", expanded);
    });
  }

  // ===== 启动初始化 =====
  async function init() {
    bindEvents();
    updateSeekVisual();

    const route = parseRouteParams();
    state.entrySource = route.source;
    state.currentLetterId = route.letterId;

    const query = route.letterId
      ? `?letter=${encodeURIComponent(route.letterId)}`
      : "";
    const res = await apiFetch(`/api/config${query}`);

    if (!res.ok) {
      showToast("无法连接到信箱服务，请刷新试试");
      return;
    }

    state.config = res.data;
    document.title = state.config.mailboxTitle || "给你的有声信箱";

    if (state.config.passcodeRequired && !state.config.authenticated) {
      renderLockView();
      return;
    }

    await enterAuthenticatedApp();
  }

  init();
})();
