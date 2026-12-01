/* ============ ШколаPRO — логика сайта ============ */
(function () {
  "use strict";

  var DATA = EDU_DATA;
  var PLATFORM = {
    yt: { name: "YouTube", short: "YT" },
    rt: { name: "Rutube", short: "RUTUBE" },
    vk: { name: "VK Видео", short: "VK" }
  };
  var subjectById = {};
  DATA.subjects.forEach(function (s) { subjectById[s.id] = s; });

  var state = { subject: "all", platform: "all", grade: "all", q: "" };
  var learned = loadLearned();

  var $ = function (sel) { return document.querySelector(sel); };
  var els = {
    stats: $("#stats"),
    subjectGrid: $("#subjectGrid"),
    topicGrid: $("#topicGrid"),
    empty: $("#emptyState"),
    search: $("#search"),
    grade: $("#gradeSelect"),
    chips: $("#platformChips"),
    title: $("#materialsTitle"),
    info: $("#resultInfo"),
    reset: $("#resetBtn"),
    modal: $("#modal"),
    player: $("#player"),
    modalTitle: $("#modalTitle"),
    modalMeta: $("#modalMeta"),
    modalOpen: $("#modalOpen")
  };

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function plural(n, one, few, many) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
    return many;
  }
  function norm(s) { return String(s).toLowerCase().replace(/ё/g, "е"); }
  // localStorage может быть недоступен (приватный режим, строгие настройки) — тогда просто не сохраняем
  var store = {
    get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { window.localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
  };
  function loadLearned() {
    try { return JSON.parse(store.get("edu-learned") || "{}"); } catch (e) { return {}; }
  }
  function saveLearned() { store.set("edu-learned", JSON.stringify(learned)); }

  function watchUrl(v) {
    if (v.p === "yt") return "https://www.youtube.com/watch?v=" + v.id;
    if (v.p === "rt") return "https://rutube.ru/video/" + v.id + "/";
    return "https://vkvideo.ru/video" + v.id;
  }
  function embedUrl(v) {
    if (v.p === "yt") return "https://www.youtube-nocookie.com/embed/" + v.id + "?autoplay=1&rel=0";
    if (v.p === "rt") return "https://rutube.ru/play/embed/" + v.id + "?autoplay=1";
    var parts = v.id.split("_");
    return "https://vkvideo.ru/video_ext.php?oid=" + parts[0] + "&id=" + parts[1] + "&hd=2&autoplay=1";
  }
  function thumbHtml(v) {
    var inner = "";
    if (v.p === "yt") {
      inner = '<img loading="lazy" src="https://i.ytimg.com/vi/' + esc(v.id) + '/mqdefault.jpg" alt="" />';
    } else if (v.p === "rt" && v.th) {
      // логотип под картинкой: если превью не загрузится, останется красивая заглушка
      inner = '<span class="thumb__logo">RUTUBE</span>' +
              '<img loading="lazy" style="position:relative" src="https://pic.rutubelist.ru/video/' + esc(v.th) + '" alt="" onerror="this.remove()" />';
    } else {
      inner = '<span class="thumb__logo">' + (v.p === "vk" ? "VK Видео" : "RUTUBE") + "</span>";
    }
    return '<div class="thumb thumb--' + v.p + '">' + inner +
      '<span class="badge badge--' + v.p + '">' + PLATFORM[v.p].short + "</span>" +
      '<span class="thumb__play"><span>▶</span></span></div>';
  }
  function gradeLabel(g) {
    if (g.length === 1) return g[0] + " класс";
    var sorted = g.slice().sort(function (a, b) { return a - b; });
    var contiguous = sorted.every(function (x, i) { return i === 0 || x === sorted[i - 1] + 1; });
    return (contiguous ? sorted[0] + "–" + sorted[sorted.length - 1] : sorted.join(", ")) + " кл.";
  }
  function inGrade(t) {
    if (state.grade === "all") return true;
    var r = state.grade.split("-").map(Number);
    return t.g.some(function (g) { return g >= r[0] && g <= r[1]; });
  }

  /* ---------- stats ---------- */
  function renderStats() {
    var videos = 0, by = { yt: 0, rt: 0, vk: 0 };
    DATA.topics.forEach(function (t) { t.v.forEach(function (v) { videos++; by[v.p]++; }); });
    var items = [
      [DATA.subjects.length, "предметов"],
      [DATA.topics.length, "тем с конспектами"],
      [videos, "проверенных видео"],
      [by.yt, "YouTube", "c-yt"],
      [by.rt, "Rutube", "c-rt"],
      [by.vk, "VK Видео", "c-vk"]
    ];
    els.stats.innerHTML = items.map(function (i) {
      return '<div class="stat"><div class="stat__num ' + (i[2] || "") + '">' + i[0] + '</div><div class="stat__label">' + i[1] + "</div></div>";
    }).join("");
    var d = DATA.checkedAt.split("-");
    $("#checkedAt").textContent = d[2] + "." + d[1] + "." + d[0];
  }

  /* ---------- subjects ---------- */
  function renderSubjects() {
    els.subjectGrid.innerHTML = DATA.subjects.map(function (s) {
      var topics = DATA.topics.filter(function (t) { return t.s === s.id; });
      var vids = topics.reduce(function (n, t) { return n + t.v.length; }, 0);
      var done = topics.filter(function (t) { return learned[t.id]; }).length;
      var pct = topics.length ? Math.round(done / topics.length * 100) : 0;
      return '<button class="subject' + (state.subject === s.id ? " is-active" : "") + '" style="--c:' + s.color + '" data-subject="' + s.id + '">' +
        '<div class="subject__icon">' + s.emoji + "</div>" +
        '<div class="subject__name">' + esc(s.name) + "</div>" +
        '<div class="subject__desc">' + esc(s.desc) + "</div>" +
        '<div class="subject__meta"><span>' + topics.length + " " + plural(topics.length, "тема", "темы", "тем") + " · " + vids + " видео</span><span>" + pct + "%</span></div>" +
        '<div class="progress"><div class="progress__bar" style="width:' + pct + '%"></div></div>' +
        "</button>";
    }).join("");
  }

  /* ---------- topics ---------- */
  function topicMatches(t) {
    if (state.subject !== "all" && t.s !== state.subject) return false;
    if (!inGrade(t)) return false;
    if (state.platform !== "all" && !t.v.some(function (v) { return v.p === state.platform; })) return false;
    if (state.q) {
      var hay = norm([t.title, t.sum, subjectById[t.s].name, (t.pts || []).join(" "), t.f || "",
        t.v.map(function (v) { return v.t + " " + v.a; }).join(" ")].join(" "));
      var words = norm(state.q).split(/\s+/).filter(Boolean);
      if (!words.every(function (w) { return hay.indexOf(w) !== -1; })) return false;
    }
    return true;
  }

  function topicHtml(t) {
    var s = subjectById[t.s];
    var vids = t.v.filter(function (v) { return state.platform === "all" || v.p === state.platform; });
    return '<article class="topic' + (learned[t.id] ? " is-learned" : "") + '" id="t-' + t.id + '" style="--c:' + s.color + '">' +
      '<div class="topic__head">' +
        '<div class="topic__tags"><span class="tag">' + s.emoji + " " + esc(s.name) + '</span><span class="tag tag--grade">' + gradeLabel(t.g) + "</span></div>" +
        '<h3 class="topic__title">' + esc(t.title) + "</h3>" +
        '<p class="topic__sum">' + esc(t.sum) + "</p>" +
      "</div>" +
      (t.pts ? '<details class="notes"><summary>📝 Конспект</summary><ul>' +
        t.pts.map(function (p) { return "<li>" + esc(p) + "</li>"; }).join("") + "</ul>" +
        (t.f ? '<div class="formula">' + esc(t.f) + "</div>" : "") + "</details>" : "") +
      '<div class="videos">' + vids.map(function (v) {
        var idx = t.v.indexOf(v);
        return '<button class="video" data-topic="' + t.id + '" data-idx="' + idx + '" title="Смотреть: ' + esc(v.t) + '">' +
          thumbHtml(v) +
          '<div><div class="video__title">' + esc(v.t) + '</div><div class="video__author">' + esc(v.a) + " · " + PLATFORM[v.p].name + "</div></div>" +
          "</button>";
      }).join("") + "</div>" +
      '<div class="topic__foot">' +
        '<label class="learned"><input type="checkbox" data-learn="' + t.id + '"' + (learned[t.id] ? " checked" : "") + " /> Изучено</label>" +
        '<span class="count">' + t.v.length + " " + plural(t.v.length, "видео", "видео", "видео") + "</span>" +
      "</div>" +
    "</article>";
  }

  function renderTopics() {
    var list = DATA.topics.filter(topicMatches);
    els.topicGrid.innerHTML = list.map(topicHtml).join("");
    els.empty.hidden = list.length > 0;

    var vids = list.reduce(function (n, t) {
      return n + t.v.filter(function (v) { return state.platform === "all" || v.p === state.platform; }).length;
    }, 0);
    els.info.textContent = list.length + " " + plural(list.length, "тема", "темы", "тем") + " · " + vids + " видео";
    els.title.textContent = state.subject === "all" ? "Все материалы" : subjectById[state.subject].emoji + " " + subjectById[state.subject].name;
    els.reset.hidden = state.subject === "all" && state.platform === "all" && state.grade === "all" && !state.q;
  }

  function render() { renderSubjects(); renderTopics(); }

  /* ---------- modal ---------- */
  var lastFocus = null;
  function openVideo(t, v) {
    lastFocus = document.activeElement;
    var s = subjectById[t.s];
    els.modalTitle.textContent = v.t;
    els.modalMeta.innerHTML = '<span class="dot dot--' + v.p + '"></span>' + PLATFORM[v.p].name + " · " + esc(v.a) + " · " + s.emoji + " " + esc(t.title);
    els.modalOpen.href = watchUrl(v);
    els.modalOpen.textContent = "Открыть на " + PLATFORM[v.p].name + " ↗";
    els.player.innerHTML = '<iframe src="' + embedUrl(v) + '" title="' + esc(v.t) + '" allow="autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>';
    els.modal.hidden = false;
    document.body.style.overflow = "hidden";
    els.modal.querySelector("[data-close].icon-btn").focus();
  }
  function closeVideo() {
    els.modal.hidden = true;
    els.player.innerHTML = "";
    document.body.style.overflow = "";
    if (lastFocus) lastFocus.focus();
  }

  /* ---------- events ---------- */
  els.subjectGrid.addEventListener("click", function (e) {
    var b = e.target.closest("[data-subject]");
    if (!b) return;
    state.subject = state.subject === b.dataset.subject ? "all" : b.dataset.subject;
    render();
    document.getElementById("materials").scrollIntoView({ behavior: "smooth" });
  });

  els.chips.addEventListener("click", function (e) {
    var b = e.target.closest("[data-platform]");
    if (!b) return;
    state.platform = b.dataset.platform;
    els.chips.querySelectorAll(".chip").forEach(function (c) { c.classList.toggle("is-active", c === b); });
    renderTopics();
  });

  els.grade.addEventListener("change", function () { state.grade = els.grade.value; renderTopics(); });

  var searchTimer;
  els.search.addEventListener("input", function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      state.q = els.search.value.trim();
      renderTopics();
    }, 150);
  });
  els.search.addEventListener("keydown", function (e) {
    if (e.key === "Enter") document.getElementById("materials").scrollIntoView({ behavior: "smooth" });
  });

  els.reset.addEventListener("click", function () {
    state = { subject: "all", platform: "all", grade: "all", q: "" };
    els.search.value = "";
    els.grade.value = "all";
    els.chips.querySelectorAll(".chip").forEach(function (c) { c.classList.toggle("is-active", c.dataset.platform === "all"); });
    render();
  });

  els.topicGrid.addEventListener("click", function (e) {
    var b = e.target.closest(".video");
    if (!b) return;
    var t = DATA.topics.find(function (x) { return x.id === b.dataset.topic; });
    openVideo(t, t.v[+b.dataset.idx]);
  });

  els.topicGrid.addEventListener("change", function (e) {
    var id = e.target.dataset && e.target.dataset.learn;
    if (!id) return;
    if (e.target.checked) learned[id] = 1; else delete learned[id];
    saveLearned();
    e.target.closest(".topic").classList.toggle("is-learned", e.target.checked);
    renderSubjects();
  });

  els.modal.addEventListener("click", function (e) { if (e.target.closest("[data-close]")) closeVideo(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !els.modal.hidden) closeVideo();
    if (e.key === "/" && document.activeElement !== els.search && els.modal.hidden) { e.preventDefault(); els.search.focus(); }
  });

  $("#randomBtn").addEventListener("click", function () {
    state = { subject: "all", platform: "all", grade: "all", q: "" };
    els.search.value = ""; els.grade.value = "all";
    els.chips.querySelectorAll(".chip").forEach(function (c) { c.classList.toggle("is-active", c.dataset.platform === "all"); });
    render();
    var t = DATA.topics[Math.floor(Math.random() * DATA.topics.length)];
    var el = document.getElementById("t-" + t.id);
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("is-flash"); void el.offsetWidth; el.classList.add("is-flash");
    var d = el.querySelector("details"); if (d) d.open = true;
  });

  $("#themeToggle").addEventListener("click", function () {
    var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    store.set("edu-theme", next);
  });

  /* ---------- init ---------- */
  renderStats();
  render();
})();
