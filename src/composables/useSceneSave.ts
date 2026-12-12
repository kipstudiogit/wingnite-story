// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { onScopeDispose, ref, watch } from "vue";
import { useI18n } from "../i18n";
import { useAppSettings } from "./useAppSettings";
import { useConfirmDialog } from "./useConfirmDialog";
import type { useSceneEditor } from "./useSceneEditor";

export function useSceneSave(
  editor: ReturnType<typeof useSceneEditor>,
  notify: (message: string, kind: "error" | "success") => void
) {
  const { t } = useI18n();
  const { settings } = useAppSettings();
  const { requestConfirm } = useConfirmDialog();
  const changing = ref(false);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const interval = () => settings.value.autoSaveIntervalMs;

  async function flush() {
    clearTimeout(timer);
    const saved = await editor.save(editor.project.value);
    if (!saved) {
      notify(t("common.saveError") + " — " + (editor.syncError.value || t("errors.conflictRevision")), "error");
    }
    return saved && !editor.isDirty.value;
  }

  async function saveNow() {
    if (!editor.activeId.value && !editor.isDirty.value && !editor.saving.value) {
      editor.currentTitle.value = t("studio.defaultSceneTitle");
    }
    if (editor.conflicted.value) {
      const copy = await requestConfirm({
        title: t("common.saveCopy"),
        message: t("common.conflictCopy"),
        confirmLabel: t("common.saveCopy"),
      });
      if (!copy) return false;
      editor.keepCopy();
    }
    return flush();
  }

  async function afterSave(action: () => void | Promise<unknown>) {
    if (changing.value) return;
    changing.value = true;
    try {
      if (editor.isDirty.value && interval() <= 0 && !editor.saving.value && !editor.conflicted.value) {
        const approved = await requestConfirm({
          title: t("common.unsaved"),
          message: t("common.saveBefore"),
          confirmLabel: t("common.save"),
        });
        if (!approved) return;
      }
      if ((editor.isDirty.value || editor.saving.value) && !(await saveNow())) return;
      if (!editor.isDirty.value) await action();
    } finally {
      changing.value = false;
    }
  }

  watch(editor.recoveryFailed, (failed) => {
    if (failed) notify(t("common.recoveryFailed"), "error");
  });

  watch([editor.currentTitle, editor.currentCategory, editor.currentContent, editor.isDirty, interval], () => {
    clearTimeout(timer);
    if (!editor.isDirty.value || interval() <= 0 || editor.conflicted.value) return;
    timer = setTimeout(() => {
      if (editor.isDirty.value && !editor.conflicted.value) void flush();
    }, interval());
  });

  async function suspend() {
    editor.checkpoint();
    if (interval() > 0 && (editor.isDirty.value || editor.saving.value)) await flush();
  }

  onScopeDispose(() => clearTimeout(timer));
  return { saveNow, afterSave, changing, suspend };
}
