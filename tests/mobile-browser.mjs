// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium, webkit } from "playwright";
import { preview } from "vite";

const engine = process.argv[2] === "webkit" ? webkit : chromium;
const browser = await engine.launch();
const server = await preview({ preview: { host: "127.0.0.1", port: 4173, strictPort: true } });
const origin = "http://127.0.0.1:4173/";
const images = "mobile-screens/" + engine.name();
await mkdir(images, { recursive: true });

async function fixture(locale) {
  const page = await browser.newPage({
    locale, viewport: { width: 412, height: 880 }, hasTouch: true, isMobile: true,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(6500);
  page.on("pageerror", error => {
    console.error(error);
    process.exitCode = 1;
  });
  await page.route("https://**/*", route => route.abort());
  await page.addInitScript(() => {
    const project = { id: "book", title: "Линия горизонта" };
    const stories = ["Письмо с маяка", "Северный ветер"].map((title, index) => ({
      id: String(index + 1), projectId: project.id, title, category: "Акт I",
      content: "Море было тихим. На горизонте показался корабль.\n\n".repeat(64),
      revision: 1, sortOrder: index,
    }));
    window.nativeCalls = [];
    window.__TAURI_INTERNALS__ = {
      async invoke(command, args) {
        window.nativeCalls.push(command);
        if (command === "fetch_projects") return [project];
        if (command === "fetch_stories") return stories;
        if (command === "mutate_story") {
          const saved = { ...args.payload, revision: args.payload.expectedRevision + 1 };
          stories[Number(saved.id) - 1] = saved;
          return saved;
        }
        if (command === "lore_verify_consistency") return { anomalies: [], verifiedClaimsCount: 0 };
        if (command === "vault_get_status") return { isLocked: false };
        if (command === "check_application_update") return { available: false };
        if (command.startsWith("rope_")) return { revisionHash: "", lines: [] };
        if (command === "analyze_text_metrics") throw new Error("No native metrics in browser");
        return [];
      },
    };
  });
  await page.goto(origin);
  await page.locator(".enterprise-textarea").waitFor();
  await page.waitForTimeout(650);
  return page;
}

async function resize(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.waitForFunction(h => Math.abs(document.querySelector(".studio-app-shell").clientHeight - h) <= 1, height);
}

async function layouts(page) {
  for (const [w, h] of [[320, 568], [360, 640], [412, 880], [430, 932], [768, 1024], [932, 430], [1024, 600]]) {
    await resize(page, w, h);
    const result = await page.evaluate(() => {
      const area = document.querySelector(".enterprise-textarea");
      const overflowing = [...document.querySelectorAll(".mobile-master-header, .studio-actions, .mobile-bottom-dock, .workbench-main-stage")]
        .filter(element => element.scrollWidth > element.clientWidth + 1).map(element => element.className);
      return { height: area.clientHeight, overflowing, preview: !!document.querySelector(".preview-chassis") };
    });
    console.log(w, h, result);
    assert.equal(result.preview, false);
    assert.deepEqual(result.overflowing, []);
    assert.ok(result.height >= h * 0.49);
    if ((w === 320 || w === 932) && await page.evaluate(() => document.documentElement.lang === "ru")) await page.screenshot({ path: images + "/studio-" + w + ".png" });
  }
}

async function checkFormWidth(form) {
  const overflow = await form.evaluate(root => {
    if (root.scrollWidth <= root.clientWidth + 1) return [];
    const { left } = root.getBoundingClientRect();
    return [root, ...root.querySelectorAll("*")].map(el => ({
      name: el.className, width: el.clientWidth, scroll: el.scrollWidth,
      right: Math.round(el.getBoundingClientRect().right - left),
    }));
  });
  assert.deepEqual(overflow, []);
}

async function interactions(page) {
  await resize(page, 412, 880);
  const area = page.locator(".enterprise-textarea");
  const shot = name => page.screenshot({ path: images + "/" + name + ".png" });
  const action = index => page.locator(".studio-actions button").nth(index).tap();
  const dock = index => page.locator(".mobile-dock-item").nth(index).tap();
  await shot("studio");
  await area.evaluate(el => {
    el.setSelectionRange(480, 480);
    el.scrollTop = 800;
  });
  await dock(2);
  await page.locator(".stage-board").waitFor();
  await dock(0);
  assert.ok(await area.evaluate(el => el.scrollTop > 600 && el.selectionStart === 480));
  await area.evaluate(el => { el.scrollTop = 0; });
  await action(0);
  const title = page.locator(".scene-fields input").first();
  await title.tap();
  await resize(page, 412, 415);
  await page.locator(".keyboard-active").waitFor();
  await title.fill("Свет маяка");
  await shot("scene");
  await page.locator(".scene-fields .done").tap();
  await resize(page, 412, 880);
  await page.locator(".studio-actions").waitFor();
  assert.equal(await page.locator(".mobile-title-text").innerText(), "Свет маяка");
  await area.tap();
  await area.fill("Утро");
  await area.evaluate(el => el.setSelectionRange(0, 4));
  await resize(page, 412, 425);
  await page.locator(".keyboard-active").waitFor();
  await page.locator(".accessory-scroll-track button").nth(1).tap();
  assert.equal(await area.inputValue(), "«Утро»");
  assert.ok(await area.evaluate(el => el === document.activeElement));
  assert.equal(await page.locator(".mobile-bottom-dock").count(), 0);
  await shot("keyboard");
  assert.ok(await page.evaluate(() => window.nativeCalls.every(c => !c.startsWith("rope_") && c !== "analyze_text_metrics")));
  const track = page.locator(".accessory-scroll-track");
  await track.evaluate(el => { el.scrollLeft = el.scrollWidth; });
  assert.ok(await track.evaluate(el => el.scrollLeft > 0));
  await track.evaluate(el => { el.scrollLeft = 0; });
  await resize(page, 932, 192);
  await page.locator(".low-keyboard").waitFor();
  assert.ok(await area.evaluate(el => el.clientHeight >= 92));
  await shot("landscape-keyboard");
  await page.locator(".mobile-keyboard-accessory-bar > button").first().tap();
  await resize(page, 412, 880);
  await action(1);
  assert.equal(await area.isVisible(), false);
  assert.match(await page.locator(".preview-parchment-sheet").innerText(), /Утро/);
  await action(1);
  await action(2);
  assert.equal(await page.locator(".mobile-bottom-dock").count(), 0);
  await page.locator(".mobile-action-icon-btn").tap();
  await page.locator(".mobile-action-icon-btn").tap();
  const filter = page.locator(".chapter-search");
  await filter.fill("север");
  assert.equal(await page.locator(".select-scene").count(), 1);
  await page.locator(".select-scene").tap();
  await page.waitForFunction(() => document.querySelector(".mobile-title-text").innerText === "Северный ветер");
  await dock(1);
  await shot("reader");
  await page.locator(".reader-theme").selectOption("sepia");
  await resize(page, 320, 568);
  await checkFormWidth(page.locator(".reader-floating-hud"));
  await shot("reader-small");
  await resize(page, 412, 880);
  await page.locator(".silk-bookmark-ribbon").tap();
  await page.locator(".stage-reader").evaluate(el => { el.scrollTop = 900; });
  await page.waitForFunction(() => document.querySelector(".stage-reader").scrollTop > 500);
  await page.waitForTimeout(100);
  await dock(0);
  await dock(1);
  assert.equal(await page.locator(".reader-theme").inputValue(), "sepia");
  assert.equal(await page.locator(".silk-bookmark-ribbon").getAttribute("aria-pressed"), "true");
  assert.ok(await page.locator(".stage-reader").evaluate(el => el.scrollTop > 500));
  await page.locator(".reader-chapter-nav button").first().tap();
  await page.waitForFunction(() => document.querySelector(".mobile-title-text").innerText === "Свет маяка");
  assert.equal(await page.locator(".silk-bookmark-ribbon").getAttribute("aria-pressed"), "false");
  await dock(0);
  await dock(5);
  await page.locator(".size-controls button").last().tap();
  await shot("menu");
  await page.locator(".sheet-close-btn").tap();
  assert.equal(await area.evaluate(el => getComputedStyle(el).fontSize), "19px");
  await resize(page, 320, 568);
  await dock(3);
  await page.locator(".btn-primary-creator").tap();
  const creator = page.locator(".creator-drawer-surface");
  await creator.locator("input").first().tap();
  await resize(page, 320, 276);
  await page.locator(".keyboard-active").waitFor();
  await shot("codex");
  await checkFormWidth(creator);
  await creator.locator(".btn-submit-entity").scrollIntoViewIfNeeded();
  assert.ok(await creator.evaluate(el => el.scrollTop > 0));
  await creator.locator(".btn-drawer-close").tap();
  await resize(page, 320, 568);
  await dock(5);
  await page.locator(".menu-chip-btn").filter({ hasText: "Таймлайн" }).tap();
  await page.locator(".btn-create-milestone").first().tap();
  await page.locator(".modal-window .modal-input").first().tap();
  await resize(page, 320, 276);
  await page.locator(".keyboard-active").waitFor();
  await shot("timeline");
  await checkFormWidth(page.locator(".modal-window"));
  await page.locator(".btn-modal-submit").scrollIntoViewIfNeeded();
  await shot("timeline-actions");
  const link = page.locator(".scene-link select");
  await link.evaluate(el => { el.options[1].text = "Ветер ".repeat(64); });
  await link.selectOption("1");
  assert.equal(await link.inputValue(), "1");
  await checkFormWidth(page.locator(".modal-window"));
  await page.locator(".btn-modal-cancel").tap();
  await resize(page, 320, 568);
  await dock(0);
  await page.reload();
  await area.waitFor();
  assert.equal(await area.evaluate(el => getComputedStyle(el).fontSize), "19px");
  await resize(page, 1280, 800);
  await page.locator(".mode-split .preview-chassis").waitFor();
  assert.equal(await area.isVisible(), true);
}

try {
  for (const locale of ["ru-RU", "de-DE", "en-US", "es-ES"]) {
    const page = await fixture(locale);
    try {
      await layouts(page);
      if (locale === "ru-RU") await interactions(page);
    } catch (error) {
      await page.screenshot({ path: images + "/failure.png" });
      throw error;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
