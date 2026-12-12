// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { setTimeout as wait } from "node:timers/promises";
import { effectScope, nextTick } from "vue";

registerHooks({
  resolve(name, context, next) {
    if (name === "@tauri-apps/api/core") {
      const source = "export const invoke = (...args) => globalThis.invoke(...args)";
      return { shortCircuit: true, url: "data:text/javascript," + encodeURIComponent(source) };
    }
    if (name.startsWith(".") && context.parentURL?.endsWith(".ts")) {
      for (const suffix of [".ts", "/index.ts"]) {
        const url = new URL(name + suffix, context.parentURL);
        if (existsSync(url)) return { shortCircuit: true, url: url.href };
      }
    }
    return next(name, context);
  },
});

const storage = new Map();
Object.defineProperty(globalThis, "localStorage", { value: {
  setItem: (key, value) => storage.set(key, value),
  getItem: (key) => storage.get(key) ?? null,
  removeItem: (key) => storage.delete(key),
}});
globalThis.window = globalThis;
const { useEnterpriseStory } = await import("../src/composables/useEnterpriseStory.ts");
const { useSceneSave } = await import("../src/composables/useSceneSave.ts");
const { useConfirmDialog } = await import("../src/composables/useConfirmDialog.ts");
const { useEnterpriseVault } = await import("../src/composables/useEnterpriseVault.ts");
const { useNarrativeLsp } = await import("../src/composables/useNarrativeLsp.ts");
const { settings } = await import("../src/composables/useAppSettings.ts");
const { readDraft } = await import("../src/composables/useDraftRecovery.ts");

const scene = { id: "a", projectId: "book", title: "Утро", category: "I", content: "Город", revision: 1, sortOrder: 0 };
const other = { ...scene, id: "b", title: "День", content: "Сад" };

function setup(t, interval = 2500) {
  storage.clear();
  settings.value.autoSaveIntervalMs = interval;
  const pending = [];
  globalThis.invoke = (name, args) => new Promise((resolve, reject) => {
    pending.push({ name, args, resolve, reject });
  });
  const scope = effectScope();
  t.after(() => scope.stop());
  return scope.run(() => {
    const book = useEnterpriseStory();
    const editor = book.editor;
    book.stories.value = [scene, other];
    editor.openBook("book", book.stories.value);
    const guard = useSceneSave(editor, () => {});
    return { book, editor, guard, pending };
  });
}

function accept(request, id = "new") {
  const { payload } = request.args;
  assert.equal(request.name, "mutate_story");
  request.resolve({ ...payload, id: payload.id || id, revision: payload.expectedRevision + 1 });
}

test("navigation waits for the latest edit, including input during save", async (t) => {
  const { book, editor, guard, pending } = setup(t);
  editor.currentContent.value += " проснулся";
  const leave = guard.afterSave(() => book.selectEnterpriseStory(other));
  editor.currentContent.value += " рано";
  assert.equal(editor.activeId.value, "a");
  accept(pending[0]);
  await nextTick();
  assert.equal(editor.currentContent.value, "Город проснулся рано");
  assert.equal(pending[1].args.payload.expectedRevision, 2);
  accept(pending[1]);
  await leave;
  assert.equal(editor.activeId.value, "b");
  book.selectEnterpriseStory(scene);
  assert.equal(editor.currentContent.value, "Город проснулся рано");
  assert.equal(editor.currentRevision.value, 3);
  assert.equal(editor.isDirty.value, false);
});

test("draft gets one ID across autosave, suspend and manual save", async (t) => {
  const { editor, guard, pending } = setup(t, 5);
  editor.openDraft();
  editor.currentContent.value = "Утро 🌲";
  await wait(25);
  assert.equal(pending.length, 1);
  const background = guard.suspend();
  const manual = guard.saveNow();
  assert.equal(readDraft("book").content, "Утро 🌲");
  editor.currentContent.value += "!";
  accept(pending[0]);
  await nextTick();
  assert.equal(pending[1].args.payload.id, "new");
  assert.equal(pending[1].args.payload.content, "Утро 🌲!");
  accept(pending[1]);
  await Promise.all([background, manual]);
  assert.equal(readDraft("book"), null);
  assert.equal(pending.length, 2);
});

test("failed save keeps editor, blocks export and can be retried", async (t) => {
  const { editor, guard, pending } = setup(t);
  editor.currentTitle.value = "Черновик";
  let exported = false;
  const result = guard.afterSave(() => { exported = true; });
  pending[0].reject("Disk full");
  await result;
  assert.equal(exported, false);
  assert.equal(editor.isDirty.value, true);
  assert.equal(readDraft("book").title, "Черновик");
  const retry = guard.afterSave(() => { exported = true; });
  accept(pending[1]);
  await retry;
  assert.equal(exported, true);
  assert.equal(editor.syncError.value, null);
});

test("manual mode preserves a suspended draft without writing to SQLite", async (t) => {
  const { editor, guard, pending } = setup(t, 0);
  editor.openDraft("II", "Набросок", "🌿");
  await guard.suspend();
  assert.equal(pending.length, 0);
  assert.equal(readDraft("other"), null);
  assert.equal(editor.openBook("book", [scene]), true);
  assert.equal(editor.currentContent.value, "🌿");
  assert.equal(editor.isDirty.value, true);
  const action = guard.afterSave(() => assert.fail("unexpected navigation"));
  useConfirmDialog().resolveConfirm(false);
  await action;
  assert.equal(pending.length, 0);
});

test("revision conflict preserves both versions when saving a copy", async (t) => {
  const { editor, pending, guard, book } = setup(t);
  editor.currentContent.value = "Копия";
  const failed = guard.saveNow();
  pending[0].reject("REVISION_CONFLICT");
  assert.equal(await failed, false);
  const copy = guard.saveNow();
  useConfirmDialog().resolveConfirm(true);
  await nextTick();
  assert.equal(pending[1].args.payload.id, "");
  accept(pending[1]);
  assert.equal(await copy, true);
  assert.equal(book.stories.value[0].content, "Город");
  assert.equal(editor.activeId.value, "new");
});

test("late book response cannot replace the selected book", async (t) => {
  const { book, editor, pending } = setup(t);
  const first = book.loadSystemStories("book");
  const last = book.loadSystemStories("second");
  pending[1].resolve([{ ...other, projectId: "second" }]);
  await last;
  pending[0].resolve([scene]);
  assert.equal(await first, null);
  assert.equal(editor.project.value, "second");
  assert.equal(editor.activeId.value, "b");
  assert.equal(await editor.save("book"), false);
});

test("late snapshots are ignored when the active scene changes", async (t) => {
  const { pending } = setup(t);
  let id = "a";
  const vault = useEnterpriseVault(() => "book", () => id);
  const a = vault.loadSnapshots();
  id = "b";
  const b = vault.loadSnapshots();
  pending[1].resolve([{ projectId: "book", storyId: "b" }]);
  await b;
  pending[0].resolve([{ projectId: "book", storyId: "a" }]);
  await a;
  assert.equal(vault.snapshots.value[0].storyId, "b");
});

test("WikiLink insertion finishes before the relation is written", async (t) => {
  const { pending } = setup(t);
  const lsp = useNarrativeLsp(() => "book", () => "a");
  lsp.evaluateCursorContext("[[Эл", 4);
  const inserted = lsp.applySuggestion({ title: "Элион" }, "[[Эл", 4);
  assert.equal(inserted.nextText, "[[Элион]]");
  pending[0].resolve({});
  assert.equal(await inserted.createdStory, null);
});

test("returning to the app reopens the saved book and scene", async (t) => {
  const { editor, book, guard, pending } = setup(t);
  book.selectEnterpriseStory(other);
  editor.currentContent.value = "Сад цветёт";
  const background = guard.suspend();
  accept(pending[0]);
  await background;
  await nextTick();
  const { readPosition } = await import("../src/composables/useDraftRecovery.ts");
  assert.deepEqual(readPosition(), { projectId: "book", id: "b" });
  assert.equal(editor.openBook("book", book.stories.value), false);
  assert.equal(editor.activeId.value, "b");
  assert.equal(editor.currentContent.value, "Сад цветёт");
});

test("recovery preserves newer SQLite content as well as the older draft", (t) => {
  const { editor } = setup(t, 0);
  editor.currentContent.value = "Локальный текст";
  editor.checkpoint();
  const newer = { ...scene, revision: 3, content: "Другая версия" };
  assert.equal(editor.openBook("book", [newer]), true);
  assert.equal(editor.activeId.value, "");
  assert.equal(editor.currentContent.value, "Локальный текст");
  assert.equal(editor.isDirty.value, true);
});

test("explicit save creates an empty scene only once", async (t) => {
  const { editor, guard, pending } = setup(t);
  editor.openDraft();
  const saving = guard.saveNow();
  accept(pending[0]);
  assert.equal(await saving, true);
  assert.equal(await guard.saveNow(), true);
  assert.equal(pending.length, 1);
  assert.equal(editor.activeId.value, "new");
});

test("recovery quota failure is visible and does not block SQLite", async (t) => {
  const { editor, guard, pending } = setup(t);
  t.mock.method(localStorage, "setItem", () => { throw new Error("Quota"); });
  editor.currentContent.value = "Запись";
  const saving = guard.saveNow();
  assert.equal(editor.recoveryFailed.value, true);
  accept(pending[0]);
  assert.equal(await saving, true);
  assert.equal(editor.isDirty.value, false);
});

test("a new scene contributes to the running word total exactly once", async (t) => {
  const { book, editor, guard, pending } = setup(t);
  assert.equal(book.totalSystemWords.value, 2);
  editor.openDraft();
  editor.currentContent.value = "Новый текст";
  assert.equal(book.totalSystemWords.value, 4);
  const save = guard.saveNow();
  accept(pending[0]);
  await save;
  assert.equal(book.totalSystemWords.value, 4);
  book.selectEnterpriseStory(other);
  editor.currentContent.value += " и лес";
  assert.equal(book.totalSystemWords.value, 6);
});
