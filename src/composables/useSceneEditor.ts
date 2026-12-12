// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { computed, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import type { EnterpriseStoryItem, SaveStoryPayload } from "../types";
import { useI18n } from "../i18n";
import { readDraft, readPosition, useDraftRecovery, type Draft } from "./useDraftRecovery";

export function useSceneEditor(record: (story: EnterpriseStoryItem) => void) {
  const { t } = useI18n();
  const project = ref("");
  const activeId = ref("");
  const currentTitle = ref("");
  const currentContent = ref("");
  const currentCategory = ref("");
  const currentRevision = ref(0);
  const activeOperator = ref("Lead-Editor-Console");
  const saving = ref(false);
  const syncError = ref<string | null>(null);
  const conflicted = ref(false);
  const draft = computed<Draft>(() => ({
    projectId: project.value,
    id: activeId.value,
    revision: currentRevision.value,
    title: currentTitle.value,
    category: currentCategory.value,
    content: currentContent.value,
  }));
  const baseline = ref<Draft>(draft.value);
  const isDirty = computed(() => {
    const saved = baseline.value;
    return currentTitle.value !== saved.title || currentCategory.value !== saved.category ||
      currentContent.value !== saved.content;
  });
  const { checkpoint, recoveryFailed } = useDraftRecovery(draft, isDirty);
  let session = 0;
  let pending: Promise<boolean> | undefined;

  function replaceFields(data: Pick<Draft, "title" | "category" | "content">) {
    currentTitle.value = data.title;
    currentContent.value = data.content;
    currentCategory.value = data.category;
  }

  function openScene(projectId: string, item?: EnterpriseStoryItem) {
    session++;
    project.value = projectId;
    activeId.value = item?.id ?? "";
    currentRevision.value = item?.revision ?? 0;
    replaceFields(item ?? { title: "", category: t("studio.defaultCategory"), content: "" });
    baseline.value = draft.value;
    syncError.value = null;
    conflicted.value = false;
  }

  function openDraft(category?: string, title = "", content = "") {
    openScene(project.value);
    currentCategory.value = category ?? currentCategory.value;
    baseline.value = draft.value;
    currentTitle.value = title;
    currentContent.value = content;
  }

  function openBook(projectId: string, records: EnterpriseStoryItem[]) {
    const saved = readDraft(projectId);
    const original = saved && records.find((item) => item.id === saved.id);
    if (!saved || (original && original.content === saved.content &&
        original.title === saved.title && original.category === saved.category)) {
      const last = readPosition();
      const previous = last?.projectId === projectId ? records.find((item) => item.id === last.id) : undefined;
      openScene(projectId, original || previous || records[0]);
      return false;
    }
    openScene(projectId, original && original.revision === saved.revision ? original : undefined);
    replaceFields(saved);
    return true;
  }

  function keepCopy() {
    activeId.value = "";
    currentRevision.value = 0;
    baseline.value = { ...draft.value, title: "", content: "", category: "" };
    conflicted.value = false;
  }

  function acknowledge(sent: Draft, saved: EnterpriseStoryItem) {
    record(saved);
    activeId.value = saved.id;
    currentRevision.value = saved.revision;
    if (currentTitle.value === sent.title) currentTitle.value = saved.title;
    if (currentCategory.value === sent.category) currentCategory.value = saved.category;
    baseline.value = saved;
    checkpoint();
  }

  async function drain(projectId: string, generation: number): Promise<boolean> {
    try {
      while (isDirty.value) {
        const sent = draft.value;
        const payload: SaveStoryPayload = {
          id: sent.id,
          projectId,
          title: sent.title.trim() || t("studio.defaultSceneTitle"),
          category: sent.category.trim() || t("studio.defaultCategory"),
          content: sent.content,
          expectedRevision: sent.revision,
          operator: activeOperator.value,
        };
        const saved = await invoke<EnterpriseStoryItem>("mutate_story", { payload });
        if (generation !== session || saved.projectId !== projectId ||
            (sent.id && sent.id !== saved.id)) return false;
        acknowledge(sent, saved);
      }
      return true;
    } catch (err) {
      if (generation === session) {
        conflicted.value = String(err) === "REVISION_CONFLICT";
        syncError.value = conflicted.value ? t("errors.conflictRevision") : String(err);
        checkpoint();
      }
      return false;
    }
  }

  function save(projectId: string): Promise<boolean> {
    if (!projectId || projectId !== project.value || conflicted.value) return Promise.resolve(false);
    if (pending) return pending;
    if (!isDirty.value) return Promise.resolve(true);
    saving.value = true;
    syncError.value = null;
    checkpoint();
    pending = drain(projectId, session).finally(() => {
      pending = undefined;
      saving.value = false;
    });
    return pending;
  }

  return {
    activeId, currentTitle, currentContent, currentCategory, currentRevision,
    activeOperator, isDirty, saving, syncError, conflicted, project,
    openBook, openScene, openDraft, save, checkpoint, keepCopy, recoveryFailed,
  };
}
