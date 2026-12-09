(() => {
  "use strict";

  const DATA = window.WTF4UK_DATA;
  if (!DATA) return;

  const params = new URLSearchParams(window.location.search);
  const isScreenshotMode = params.get("screenshot") === "1";
  const isReducedMotion =
    params.get("reducedMotion") === "1" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (isScreenshotMode) {
    document.body.classList.add("is-screenshot-mode");
  }

  // =========================================================================
  // STATE
  // =========================================================================
  const state = {
    heroIdx: 0,
    activeFilter: "all",
    searchQuery: "",
    selectedEffectId: "anime",
    selectedSlot: null, // { date, weekday, time, prepay, extra }
    dialogItems: [],
    dialogIdx: 0,
    fugglerIdx: 0,
    trackIdx: 0,
    isPlaying: false,
  };

  // =========================================================================
  // HELPERS
  // =========================================================================
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#retro-toast");
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2600);
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(okMsg),
        () => fallbackCopy(text, okMsg)
      );
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(okMsg);
    } catch {
      showToast("Скопируй вручную: " + text);
    }
    ta.remove();
  }

  let lenisInstance = null;
  function smoothScrollTo(target) {
    const el = typeof target === "string" ? $(target) : target;
    if (!el) return;
    if (lenisInstance && !isReducedMotion) {
      lenisInstance.scrollTo(el, { offset: -44, duration: 0.95 });
    } else {
      el.scrollIntoView({ behavior: isReducedMotion ? "auto" : "smooth", block: "start" });
    }
  }

  // =========================================================================
  // 1. HERO CUTE.JPG CAROUSEL
  // =========================================================================
  function renderHeroSlide() {
    const slide = DATA.heroSlides[state.heroIdx];
    const img = $("#hero-slide-img");
    const title = $("#hero-slide-title");
    const meta = $("#hero-slide-meta");
    const fname = $("#hero-slide-filename");
    const counter = $("#hero-counter");
    if (!slide || !img) return;

    img.src = slide.src;
    img.alt = "Работа wtf4uk lash: " + slide.title;
    title.textContent = slide.title;
    meta.textContent = slide.meta;
    fname.textContent = `cute_0${state.heroIdx + 1}.jpg ✨`;
    counter.textContent = `${state.heroIdx + 1}/${DATA.heroSlides.length}`;
  }

  $("#hero-prev")?.addEventListener("click", () => {
    state.heroIdx = (state.heroIdx - 1 + DATA.heroSlides.length) % DATA.heroSlides.length;
    renderHeroSlide();
  });

  $("#hero-next")?.addEventListener("click", () => {
    state.heroIdx = (state.heroIdx + 1) % DATA.heroSlides.length;
    renderHeroSlide();
  });

  $("#hero-open-lightbox")?.addEventListener("click", () => {
    const slide = DATA.heroSlides[state.heroIdx];
    const workIdx = DATA.works.findIndex((w) => w.src === slide.src);
    if (workIdx >= 0) {
      openDialogList(DATA.works, workIdx);
    } else {
      openDialogList(
        DATA.heroSlides.map((s) => ({
          title: s.title,
          src: s.src,
          length: s.meta,
          duration: "",
          price: "",
          note: "Реальная работа из канала @wtf4uk_lash",
          effectId: s.effectId,
        })),
        state.heroIdx
      );
    }
  });

  // =========================================================================
  // 2. PORTFOLIO GALLERY + FILTERS + LIVE SEARCH
  // =========================================================================
  function getFilteredWorks() {
    const q = state.searchQuery.trim().toLowerCase();
    return DATA.works.filter((w) => {
      const catOk = state.activeFilter === "all" || w.categories.includes(state.activeFilter);
      if (!catOk) return false;
      if (!q) return true;
      const hay = `${w.title} ${w.categoryLabel} ${w.length} ${w.note} ${w.badge}`.toLowerCase();
      return hay.includes(q);
    });
  }

  function renderWorks() {
    const grid = $("#works-grid");
    const counter = $("#works-counter");
    const clearBtn = $("#clear-search-btn");
    if (!grid) return;

    const list = getFilteredWorks();
    counter.textContent = `показано: ${list.length} из ${DATA.works.length}`;
    if (clearBtn) {
      clearBtn.hidden = !state.searchQuery.trim();
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="works-empty">
          По запросу ничего не нашлось 🐱 Попробуй выбрать «Все работы» или напиши в @wtf4uk, соберем нужный эффект!
        </div>
      `;
      return;
    }

    grid.innerHTML = list
      .map(
        (w, idx) => `
      <article class="work-card">
        <button type="button" class="work-thumb-btn" data-open-work="${idx}" aria-label="Открыть фото: ${w.title}">
          <img src="${w.src}" alt="${w.title}" loading="eager">
          ${w.badge ? `<span class="work-badge">${w.badge}</span>` : ""}
        </button>
        <div class="work-info">
          <h3 class="work-title">${w.title}</h3>
          <p class="work-meta">${w.length} · ${w.duration}</p>
          <div class="work-bottom">
            <span class="work-price">${w.price}</span>
            <button type="button" class="work-pick-btn" data-pick-effect="${w.effectId}" data-pick-title="${w.title}">
              хочу такие -&gt;
            </button>
          </div>
        </div>
      </article>
    `
      )
      .join("");

    // Bind lightbox & booking buttons
    $$("[data-open-work]", grid).forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-open-work"));
        openDialogList(list, idx);
      });
    });

    $$("[data-pick-effect]", grid).forEach((btn) => {
      btn.addEventListener("click", () => {
        const effectId = btn.getAttribute("data-pick-effect");
        const title = btn.getAttribute("data-pick-title");
        selectEffect(effectId);
        const wishInput = $("#booking-wish");
        if (wishInput && !wishInput.value.trim()) {
          wishInput.value = `как на фото: ${title}`;
        }
        updateBookingComposer();
        smoothScrollTo("#slots-section");
        showToast(`Выбрано: ${title} ♥`);
      });
    });
  }

  function setFilter(filterKey, shouldScroll = false) {
    state.activeFilter = filterKey;
    $$(".filter-tab").forEach((tab) => {
      const active = tab.getAttribute("data-filter") === filterKey;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    renderWorks();
    if (shouldScroll) {
      smoothScrollTo("#works-section");
    }
  }

  $$(".filter-tab").forEach((tab) => {
    tab.addEventListener("click", () => setFilter(tab.getAttribute("data-filter"), false));
  });

  $$("[data-jump-filter]").forEach((btn) => {
    btn.addEventListener("click", () => setFilter(btn.getAttribute("data-jump-filter"), true));
  });

  const searchInput = $("#work-search");
  $("#search-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    state.searchQuery = searchInput?.value || "";
    if (state.searchQuery.trim()) {
      setFilter("all", false);
    }
    renderWorks();
    smoothScrollTo("#works-section");
  });

  searchInput?.addEventListener("input", () => {
    state.searchQuery = searchInput.value;
    if (state.searchQuery.trim() && state.activeFilter !== "all") {
      setFilter("all", false);
    } else {
      renderWorks();
    }
  });

  $("#clear-search-btn")?.addEventListener("click", () => {
    state.searchQuery = "";
    if (searchInput) searchInput.value = "";
    renderWorks();
  });

  // =========================================================================
  // 3. PRICE LIST + SPECS (CURLS & COLORS)
  // =========================================================================
  function renderPriceList() {
    const ul = $("#price-list");
    const select = $("#booking-effect-select");
    if (!ul) return;

    ul.innerHTML = DATA.priceList
      .map(
        (item) => `
      <li>
        <button type="button" class="price-row-btn ${item.id === state.selectedEffectId ? "is-selected" : ""}" data-price-id="${item.id}">
          <span class="price-num">${item.id === state.selectedEffectId ? "♥" : item.num}</span>
          <span class="price-name-wrap">
            <span class="price-name">
              ${item.name}
              ${item.tag ? `<span class="price-tag">${item.tag}</span>` : ""}
            </span>
            <span class="price-details">${item.details}</span>
          </span>
          <span class="price-amount">${item.price}</span>
        </button>
      </li>
    `
      )
      .join("");

    $$("[data-price-id]", ul).forEach((btn) => {
      btn.addEventListener("click", () => {
        selectEffect(btn.getAttribute("data-price-id"));
        showToast("Эффект подставлен в заявку ✨");
      });
    });

    if (select && select.options.length === 0) {
      DATA.priceList.forEach((item) => {
        const opt = document.createElement("option");
        opt.value = item.id;
        opt.textContent = `${item.name} (${item.price})`;
        select.appendChild(opt);
      });
      select.value = state.selectedEffectId;
      select.addEventListener("change", () => {
        selectEffect(select.value);
      });
    }
  }

  function selectEffect(effectId) {
    if (!DATA.priceList.some((p) => p.id === effectId)) return;
    state.selectedEffectId = effectId;
    const select = $("#booking-effect-select");
    if (select) select.value = effectId;
    renderPriceList();
    updateBookingComposer();
  }

  function renderSpecs() {
    const curls = $("#curl-pills");
    const colors = $("#color-pills");
    if (curls) {
      curls.innerHTML = DATA.curls.map((c) => `<span class="curl-pill">${c}</span>`).join("");
    }
    if (colors) {
      colors.innerHTML = DATA.colors
        .map(
          (c) =>
            `<span class="color-pill"><span class="color-dot" style="background:${c.swatch}"></span>${c.name}</span>`
        )
        .join("");
    }
  }

  // =========================================================================
  // 4. FREE SLOTS SCHEDULE + LIVE BOOKING COMPOSER
  // =========================================================================
  function renderSlots() {
    const grid = $("#slots-grid");
    const monthEl = $("#slots-month");
    const noteEl = $("#slots-note");
    const freeCountEl = $("#slots-free-count");
    if (!grid) return;

    if (monthEl) monthEl.textContent = DATA.brand.slotsMonthLabel;
    if (noteEl) noteEl.textContent = DATA.brand.slotsUpdatedNote;

    let freeCount = 0;
    DATA.slots.forEach((d) =>
      d.times.forEach((t) => {
        if (!t.booked) freeCount++;
      })
    );
    if (freeCountEl) freeCountEl.textContent = `свободно: ${freeCount}`;

    // Preselect the first open slot by default so booking preview is instantly helpful
    if (!state.selectedSlot) {
      outer: for (const day of DATA.slots) {
        for (const t of day.times) {
          if (!t.booked) {
            state.selectedSlot = {
              date: day.date,
              weekday: day.weekday,
              time: t.time,
              prepay: day.prepay,
              extra: day.extra,
            };
            break outer;
          }
        }
      }
    }

    grid.innerHTML = DATA.slots
      .map(
        (day, dIdx) => `
      <div class="slot-day-card ${day.extra ? "is-special" : ""}">
        <div class="slot-day-head">
          <span class="slot-day-date">${day.date}</span>
          <span class="slot-day-wk">${day.weekday}</span>
        </div>
        ${day.extra ? `<span class="slot-day-extra">${day.extra}</span>` : ""}
        <div class="slot-times">
          ${day.times
            .map((slot, tIdx) => {
              const isSelected =
                state.selectedSlot &&
                state.selectedSlot.date === day.date &&
                state.selectedSlot.time === slot.time;
              return `
              <button
                type="button"
                class="slot-time-btn ${isSelected ? "is-selected" : ""}"
                data-slot-day="${dIdx}"
                data-slot-time="${tIdx}"
                ${slot.booked ? "disabled" : ""}
              >${slot.time}</button>
            `;
            })
            .join("")}
        </div>
      </div>
    `
      )
      .join("");

    $$("[data-slot-day]", grid).forEach((btn) => {
      btn.addEventListener("click", () => {
        const day = DATA.slots[Number(btn.getAttribute("data-slot-day"))];
        const slot = day.times[Number(btn.getAttribute("data-slot-time"))];
        if (slot.booked) return;
        state.selectedSlot = {
          date: day.date,
          weekday: day.weekday,
          time: slot.time,
          prepay: day.prepay,
          extra: day.extra,
        };
        renderSlots();
        updateBookingComposer();
        showToast(`Выбрано окошко: ${day.date} в ${slot.time} 📅`);
      });
    });
  }

  function buildBookingText() {
    const effect =
      DATA.priceList.find((p) => p.id === state.selectedEffectId) || DATA.priceList[0];
    const name = ($("#booking-name")?.value || "").trim();
    const wish = ($("#booking-wish")?.value || "").trim();
    const needRemoval = Boolean($("#booking-removal")?.checked);

    const lines = ["Привет! Хочу записаться на реснички 🐾"];
    lines.push(`Эффект: ${effect.name} (${effect.price})`);
    if (state.selectedSlot) {
      const extraNote = state.selectedSlot.extra ? ` (${state.selectedSlot.extra})` : "";
      lines.push(
        `Окошко: ${state.selectedSlot.date} (${state.selectedSlot.weekday}) в ${state.selectedSlot.time}${extraNote}`
      );
    }
    if (needRemoval) lines.push("Снятие: да, нужно снятие старых ресниц");
    if (wish) lines.push(`Пожелания: ${wish}`);
    if (name) lines.push(`Имя: ${name}`);
    return lines.join("\n");
  }

  function updateBookingComposer() {
    const slotDisp = $("#booking-slot-display");
    const preview = $("#booking-preview");
    const tgBtn = $("#booking-tg-btn");

    if (slotDisp) {
      slotDisp.textContent = state.selectedSlot
        ? `${state.selectedSlot.date} (${state.selectedSlot.weekday}) · ${state.selectedSlot.time}`
        : "выбери время выше";
    }

    const msg = buildBookingText();
    if (preview) preview.textContent = msg;
    if (tgBtn) {
      tgBtn.href = `https://t.me/${DATA.brand.tgHandle}?text=${encodeURIComponent(msg)}`;
    }
  }

  $("#booking-name")?.addEventListener("input", updateBookingComposer);
  $("#booking-wish")?.addEventListener("input", updateBookingComposer);
  $("#booking-removal")?.addEventListener("change", updateBookingComposer);

  $("#booking-copy-btn")?.addEventListener("click", () => {
    copyText(buildBookingText(), "Текст заявки скопирован! Отправь в @wtf4uk 💌");
  });

  $("#copy-handle-btn")?.addEventListener("click", () => {
    copyText("@wtf4uk", "Ник @wtf4uk скопирован ♥");
  });

  // =========================================================================
  // 5. STUDIO POLAROIDS
  // =========================================================================
  function renderPolaroids() {
    const row = $("#polaroid-row");
    if (!row) return;
    row.innerHTML = DATA.studioPolaroids
      .map(
        (p, idx) => `
      <button type="button" class="polaroid-card" style="--tilt:${p.tilt}" data-polaroid-idx="${idx}" aria-label="Открыть фото студии: ${p.caption}">
        <img src="${p.src}" alt="${p.caption}" loading="eager">
        <span>${p.caption}</span>
      </button>
    `
      )
      .join("");

    $$("[data-polaroid-idx]", row).forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-polaroid-idx"));
        openDialogList(
          DATA.studioPolaroids.map((p) => ({
            title: p.caption,
            src: p.src,
            length: "Ростов-на-Дону · @wtf4uk_lash",
            duration: "",
            price: "",
            note: "Уютные детали из нашей розовой студии.",
            effectId: "anime",
          })),
          idx
        );
      });
    });
  }

  // =========================================================================
  // 6. PHOTO VIEWER DIALOG
  // =========================================================================
  const dialog = $("#photo-dialog");

  function openDialogList(items, idx) {
    state.dialogItems = items;
    state.dialogIdx = idx;
    renderDialogItem();
    if (dialog && typeof dialog.showModal === "function") {
      dialog.showModal();
    }
  }

  function renderDialogItem() {
    const item = state.dialogItems[state.dialogIdx];
    if (!item) return;
    const img = $("#dialog-img");
    const title = $("#dialog-work-title");
    const meta = $("#dialog-work-meta");
    const note = $("#dialog-work-note");
    const winTitle = $("#dialog-title");

    if (img) {
      img.src = item.src;
      img.alt = item.title;
    }
    if (winTitle) winTitle.textContent = `photo_viewer.exe (${state.dialogIdx + 1}/${state.dialogItems.length})`;
    if (title) title.textContent = item.title;
    if (meta) {
      const parts = [item.length, item.duration, item.price].filter(Boolean);
      meta.textContent = parts.join(" · ");
    }
    if (note) note.textContent = item.note || "";
  }

  $("#dialog-close")?.addEventListener("click", () => dialog?.close());
  dialog?.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  $("#dialog-prev")?.addEventListener("click", () => {
    if (!state.dialogItems.length) return;
    state.dialogIdx = (state.dialogIdx - 1 + state.dialogItems.length) % state.dialogItems.length;
    renderDialogItem();
  });

  $("#dialog-next")?.addEventListener("click", () => {
    if (!state.dialogItems.length) return;
    state.dialogIdx = (state.dialogIdx + 1) % state.dialogItems.length;
    renderDialogItem();
  });

  $("#dialog-book-btn")?.addEventListener("click", () => {
    const item = state.dialogItems[state.dialogIdx];
    if (item?.effectId) selectEffect(item.effectId);
    const wishInput = $("#booking-wish");
    if (wishInput && item?.title) {
      wishInput.value = `как на фото: ${item.title}`;
    }
    updateBookingComposer();
    dialog?.close();
    smoothScrollTo("#slots-section");
    showToast("Эффект выбран, осталось выбрать окошко ♥");
  });

  // =========================================================================
  // 7. INTERACTIVE STICKERS: FUGGLER & TAMAGOTCHI
  // =========================================================================
  let fugglerTimer = null;
  $("#fuggler-btn")?.addEventListener("click", () => {
    const btn = $("#fuggler-btn");
    const bubble = $("#fuggler-bubble");
    if (!btn || !bubble) return;
    const quote = DATA.fugglerQuotes[state.fugglerIdx % DATA.fugglerQuotes.length];
    state.fugglerIdx++;
    bubble.textContent = quote;
    bubble.classList.add("is-visible");
    btn.classList.remove("is-wiggling");
    void btn.offsetWidth;
    btn.classList.add("is-wiggling");
    clearTimeout(fugglerTimer);
    fugglerTimer = setTimeout(() => {
      bubble.classList.remove("is-visible");
    }, 3400);
  });

  let tamaTimer = null;
  const tamaLines = [
    "мяу! +100 к носке ♥",
    "котик одобряет аниме 17 мм ✨",
    "не забудь расчесать реснички 🐾",
    "мурр! жду тебя в студии <3",
  ];
  let tamaIdx = 0;
  $("#tamagotchi-btn")?.addEventListener("click", () => {
    const pop = $("#tamagotchi-pop");
    if (!pop) return;
    pop.textContent = tamaLines[tamaIdx % tamaLines.length];
    tamaIdx++;
    pop.classList.add("is-visible");
    clearTimeout(tamaTimer);
    tamaTimer = setTimeout(() => {
      pop.classList.remove("is-visible");
    }, 2600);
  });

  // =========================================================================
  // 8. RETRO NOW PLAYING SYNTH WIDGET (MUTED BY DEFAULT, SOFT LO-FI CHIME)
  // =========================================================================
  let audioCtx = null;
  let synthInterval = null;
  let progressVal = 34;

  const chordSets = [
    [
      [349.23, 440.0, 523.25, 659.25], // Fmaj7
      [329.63, 392.0, 493.88, 587.33], // Em7
      [293.66, 349.23, 440.0, 523.25], // Dm7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
    ],
    [
      [392.0, 493.88, 587.33, 739.99], // Gmaj7
      [329.63, 392.0, 493.88, 659.25], // Em9
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [293.66, 369.99, 440.0, 587.33], // D6
    ],
    [
      [311.13, 392.0, 466.16, 587.33], // Ebmaj7
      [261.63, 311.13, 392.0, 466.16], // Cm7
      [349.23, 415.3, 523.25, 622.25], // Fm7
      [233.08, 293.66, 349.23, 440.0], // Bbmaj7
    ],
  ];

  function playSoftChord(freqs) {
    if (!audioCtx) return;
    const now = audioCtx.currentTime;
    freqs.forEach((f, i) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, now + i * 0.04);
      gain.gain.linearRampToValueAtTime(0.028, now + i * 0.04 + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.55);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now + i * 0.04);
      osc.stop(now + 1.65);
    });
  }

  function renderPlayerUi() {
    const tr = DATA.tracks[state.trackIdx];
    const titleEl = $("#player-title");
    const artistEl = $("#player-artist");
    const eqEl = $("#player-eq");
    const btnEl = $("#player-toggle");
    const statusEl = $("#player-status");
    const fillEl = $("#player-progress-fill");
    if (titleEl) titleEl.textContent = tr.title;
    if (artistEl) artistEl.textContent = tr.artist;
    if (eqEl) eqEl.classList.toggle("is-playing", state.isPlaying);
    if (btnEl) btnEl.textContent = state.isPlaying ? "❚❚" : "▶";
    if (statusEl) statusEl.textContent = state.isPlaying ? "playing ♪" : "tap ▶";
    if (fillEl) fillEl.style.width = `${progressVal}%`;
  }

  function stopPlayer() {
    state.isPlaying = false;
    clearInterval(synthInterval);
    synthInterval = null;
    renderPlayerUi();
  }

  function startPlayer() {
    const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextCtor) {
      showToast("Звук недоступен в этом браузере");
      return;
    }
    if (!audioCtx) audioCtx = new AudioContextCtor();
    if (audioCtx.state === "suspended") audioCtx.resume();

    state.isPlaying = true;
    renderPlayerUi();
    clearInterval(synthInterval);

    let step = 0;
    const set = chordSets[state.trackIdx % chordSets.length];
    playSoftChord(set[0]);
    synthInterval = setInterval(() => {
      step = (step + 1) % set.length;
      const curSet = chordSets[state.trackIdx % chordSets.length];
      playSoftChord(curSet[step]);
      progressVal = (progressVal + 9) % 100;
      const fillEl = $("#player-progress-fill");
      if (fillEl) fillEl.style.width = `${Math.max(12, progressVal)}%`;
    }, 1750);
  }

  $("#player-toggle")?.addEventListener("click", () => {
    if (state.isPlaying) stopPlayer();
    else startPlayer();
  });

  $("#player-prev")?.addEventListener("click", () => {
    state.trackIdx = (state.trackIdx - 1 + DATA.tracks.length) % DATA.tracks.length;
    progressVal = 18;
    renderPlayerUi();
    if (state.isPlaying) startPlayer();
  });

  $("#player-next")?.addEventListener("click", () => {
    state.trackIdx = (state.trackIdx + 1) % DATA.tracks.length;
    progressVal = 18;
    renderPlayerUi();
    if (state.isPlaying) startPlayer();
  });

  // =========================================================================
  // 9. WINDOWS 98 TASKBAR START MENU + ROSTOV CLOCK
  // =========================================================================
  const startBtn = $("#start-btn");
  const startMenu = $("#start-menu");

  startBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!startMenu) return;
    const nextOpen = startMenu.hidden;
    startMenu.hidden = !nextOpen;
    startBtn.setAttribute("aria-expanded", nextOpen ? "true" : "false");
  });

  document.addEventListener("click", (e) => {
    if (startMenu && !startMenu.hidden && !startMenu.contains(e.target) && e.target !== startBtn) {
      startMenu.hidden = true;
      startBtn?.setAttribute("aria-expanded", "false");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && startMenu && !startMenu.hidden) {
      startMenu.hidden = true;
      startBtn?.setAttribute("aria-expanded", "false");
    }
  });

  $$(".start-item[href^='#']").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      if (startMenu) startMenu.hidden = true;
      startBtn?.setAttribute("aria-expanded", "false");
      smoothScrollTo(link.getAttribute("href"));
    });
  });

  function updateClock() {
    const el = $("#taskbar-clock");
    if (!el) return;
    if (isScreenshotMode) {
      el.textContent = "19:30";
      return;
    }
    try {
      const now = new Date();
      el.textContent = now.toLocaleTimeString("ru-RU", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Europe/Moscow",
      });
    } catch {
      const d = new Date();
      el.textContent = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }
  }
  updateClock();
  if (!isScreenshotMode) setInterval(updateClock, 30000);

  // Smooth anchor scrolling for all hash links
  $$('a[href^="#"]').forEach((a) => {
    a.addEventListener("click", (e) => {
      const href = a.getAttribute("href");
      if (!href || href === "#") return;
      const target = $(href);
      if (target) {
        e.preventDefault();
        smoothScrollTo(target);
      }
    });
  });

  // =========================================================================
  // 10. LENIS SMOOTH SCROLL + 2.5D STICKER PARALLAX
  // =========================================================================
  function initMotionAndParallax() {
    if (isReducedMotion || isScreenshotMode) return;

    if (typeof window.Lenis === "function") {
      lenisInstance = new window.Lenis({
        duration: 1.05,
        smoothWheel: true,
        wheelMultiplier: 0.95,
      });
      function raf(time) {
        lenisInstance.raf(time);
        requestAnimationFrame(raf);
      }
      requestAnimationFrame(raf);
    }

    const stickers = $$("[data-parallax]");
    if (!stickers.length) return;

    const finePointer = window.matchMedia("(pointer: fine)").matches;
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    if (finePointer) {
      window.addEventListener(
        "pointermove",
        (e) => {
          targetX = (e.clientX / window.innerWidth - 0.5) * 2;
          targetY = (e.clientY / window.innerHeight - 0.5) * 2;
        },
        { passive: true }
      );
    }

    function tickParallax() {
      curX += (targetX - curX) * 0.08;
      curY += (targetY - curY) * 0.08;
      const scrollY = window.scrollY || 0;

      for (const el of stickers) {
        const depth = parseFloat(el.getAttribute("data-parallax") || "0.15");
        const px = finePointer ? curX * depth * 36 : 0;
        const pyPointer = finePointer ? curY * depth * 28 : 0;
        const rect = el.getBoundingClientRect();
        const rel = (rect.top + rect.height * 0.5 - window.innerHeight * 0.5) / window.innerHeight;
        const pyScroll = Math.max(-24, Math.min(24, rel * depth * 65)) + Math.min(18, scrollY * 0.008 * depth);
        el.style.setProperty("--px", `${px.toFixed(2)}px`);
        el.style.setProperty("--py", `${(pyPointer + pyScroll).toFixed(2)}px`);
      }
      requestAnimationFrame(tickParallax);
    }
    requestAnimationFrame(tickParallax);
  }

  // =========================================================================
  // 11. BOOT & DETERMINISTIC QA HOOK
  // =========================================================================
  renderHeroSlide();
  renderWorks();
  renderPriceList();
  renderSpecs();
  renderSlots();
  updateBookingComposer();
  renderPolaroids();
  renderPlayerUi();
  initMotionAndParallax();

  // Optional ?section= query for QA captures
  const jumpSection = params.get("section");
  if (jumpSection) {
    const el = document.getElementById(jumpSection);
    if (el) {
      el.scrollIntoView({ behavior: "auto", block: "start" });
    }
  }

  function markReady() {
    Promise.all([
      document.fonts ? document.fonts.ready : Promise.resolve(),
      ...$$("img").map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise((res) => {
          img.addEventListener("load", res, { once: true });
          img.addEventListener("error", res, { once: true });
          setTimeout(res, 2500);
        });
      }),
    ]).then(() => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.body.id = "screenshot-ready";
        });
      });
    });
  }

  if (document.readyState === "complete") {
    markReady();
  } else {
    window.addEventListener("load", markReady, { once: true });
  }
})();
