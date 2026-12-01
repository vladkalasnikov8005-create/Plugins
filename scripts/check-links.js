#!/usr/bin/env node
/*
 * Проверка всех видео сайта ШколаPRO на работоспособность.
 * Запуск: node scripts/check-links.js   (нужен Node.js 18+, внешних зависимостей нет)
 *
 *   YouTube — oEmbed API: 200 = видео существует, публичное и разрешено к встраиванию
 *   Rutube  — oEmbed API: 200 = видео существует и не скрыто
 *   VK      — встроенный плеер: страница без заглушки «Видео недоступно»
 *
 * Код выхода 1, если хотя бы одна ссылка сломана (удобно для CI).
 */
"use strict";

const path = require("path");
const DATA = require(path.join(__dirname, "..", "docs", "assets", "data.js"));

const UA = "Mozilla/5.0 (compatible; ShkolaPRO-LinkChecker/1.0)";
const TIMEOUT_MS = 20000;

async function get(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "ru,en;q=0.8" }, signal: ctrl.signal, redirect: "follow" });
    const body = await res.text();
    return { status: res.status, body };
  } finally {
    clearTimeout(timer);
  }
}

async function check(v) {
  if (v.p === "yt") {
    const url = "https://www.youtube.com/oembed?format=json&url=" + encodeURIComponent("https://www.youtube.com/watch?v=" + v.id);
    const r = await get(url);
    if (r.status !== 200) return "oEmbed HTTP " + r.status + " (удалено, приватное или запрещено встраивание)";
    return null;
  }
  if (v.p === "rt") {
    const url = "https://rutube.ru/api/oembed/?format=json&url=" + encodeURIComponent("https://rutube.ru/video/" + v.id + "/");
    const r = await get(url);
    if (r.status !== 200) return "oEmbed HTTP " + r.status;
    return null;
  }
  if (v.p === "vk") {
    const [oid, id] = v.id.split("_");
    const r = await get("https://vkvideo.ru/video_ext.php?oid=" + oid + "&id=" + id);
    if (r.status !== 200) return "плеер HTTP " + r.status;
    if (/Видео недоступно|Video unavailable|This video is private|Видеозапись была удалена/i.test(r.body)) return "плеер: видео недоступно";
    return null;
  }
  return "неизвестная платформа " + v.p;
}

function watchUrl(v) {
  if (v.p === "yt") return "https://www.youtube.com/watch?v=" + v.id;
  if (v.p === "rt") return "https://rutube.ru/video/" + v.id + "/";
  return "https://vkvideo.ru/video" + v.id;
}

(async () => {
  const jobs = [];
  for (const t of DATA.topics) for (const v of t.v) jobs.push({ t, v });

  console.log("Проверяю " + jobs.length + " видео…\n");
  const broken = [];
  // небольшими пачками, чтобы не упереться в лимиты платформ
  const BATCH = 4;
  for (let i = 0; i < jobs.length; i += BATCH) {
    const slice = jobs.slice(i, i + BATCH);
    const results = await Promise.all(slice.map(async (j) => {
      let err;
      for (let attempt = 0; attempt < 3; attempt++) {
        try { err = await check(j.v); } catch (e) { err = "ошибка сети: " + e.message; }
        if (!err || !/HTTP 5|сети/.test(err)) break;
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
      return { ...j, err };
    }));
    for (const r of results) {
      const mark = r.err ? "❌" : "✅";
      console.log(mark + " [" + r.v.p + "] " + r.t.title + " — " + r.v.t + (r.err ? "\n     " + r.err + "\n     " + watchUrl(r.v) : ""));
      if (r.err) broken.push(r);
    }
    await new Promise((r) => setTimeout(r, 400));
  }

  console.log("\nИтого: " + (jobs.length - broken.length) + " / " + jobs.length + " работают.");
  if (broken.length) {
    console.log("\nСломанные ссылки (" + broken.length + "):");
    for (const b of broken) console.log(" - " + watchUrl(b.v) + "  (" + b.err + ")");
    process.exit(1);
  }
})();
