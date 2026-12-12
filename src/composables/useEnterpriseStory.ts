// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { ref, computed } from "vue";
import { invoke } from "@tauri-apps/api/core";
import type {
  EnterpriseStoryItem,
  SaveStoryPayload,
  StoryOrderUpdate,
  FtsResultItem,
  ProjectItem,
} from "../types";
import { useHaptics } from "./useHaptics";
import { useI18n } from "../i18n";
import { useSceneEditor } from "./useSceneEditor";

function calculateWords(text: string): number {
  let count = 0;
  let inWord = false;
  for (let i = 0; i < text.length; i++) {
    if (text.charCodeAt(i) > 32) {
      if (!inWord) {
        inWord = true;
        count++;
      }
    } else {
      inWord = false;
    }
  }
  return count;
}

export function useEnterpriseStory() {
  const { vibrateSuccess, vibrateWarning } = useHaptics();
  const { t } = useI18n();

  const stories = ref<EnterpriseStoryItem[]>([]);
  const working = ref(false);
  const editor = useSceneEditor(registerExternalStory);
  const { activeId, currentContent, activeOperator, syncError } = editor;
  const isSyncing = computed(() => working.value || editor.saving.value);
  let loadId = 0;

  const currentWords = computed(() => calculateWords(currentContent.value));

  const totalSystemWords = computed(() => {
    let count = 0;
    for (const s of stories.value) {
      if (s.id === activeId.value) {
        count += currentWords.value;
      } else {
        count += calculateWords(s.content);
      }
    }
    return count;
  });

  function registerExternalStory(story: EnterpriseStoryItem): void {
    if (story.projectId !== editor.project.value) return;
    const index = stories.value.findIndex((item) => item.id === story.id);
    if (index < 0) stories.value.push(story);
    else stories.value[index] = story;
  }

  async function loadSystemStories(projectId: string) {
    const request = ++loadId;
    working.value = true;
    try {
      const records = await invoke<EnterpriseStoryItem[]>("fetch_stories", { projectId });
      if (loadId !== request || editor.isDirty.value || editor.saving.value) return null;
      stories.value = records;
      const restored = editor.openBook(projectId, records);
      return { restored };
    } catch (err) {
      if (loadId === request) syncError.value = String(err);
      return null;
    } finally {
      if (loadId === request) working.value = false;
    }
  }

  function selectEnterpriseStory(story: EnterpriseStoryItem) {
    const target = stories.value.find((item) => item.id === story.id);
    if (!target || target.projectId !== editor.project.value) return false;
    editor.openScene(target.projectId, target);
    return true;
  }

  async function persistSpecificStory(
    story: EnterpriseStoryItem,
    fallbackProjectId: string
  ): Promise<EnterpriseStoryItem | null> {
    if (isSyncing.value || story.projectId !== fallbackProjectId) return null;
    working.value = true;
    syncError.value = null;

    const payload: SaveStoryPayload = {
      id: story.id,
      projectId: story.projectId || fallbackProjectId,
      title: story.title.trim() || t("studio.defaultSceneTitle"),
      content: story.content,
      category: story.category.trim() || t("studio.defaultCategory"),
      expectedRevision: story.revision,
      sortOrder: story.sortOrder,
      operator: activeOperator.value,
    };

    try {
      const updated = await invoke<EnterpriseStoryItem>("mutate_story", { payload });
      registerExternalStory(updated);
      if (activeId.value === updated.id && !editor.isDirty.value && !editor.saving.value) {
        editor.openScene(updated.projectId, updated);
      }
      vibrateSuccess();
      return updated;
    } catch (err) {
      syncError.value = String(err);
      vibrateWarning();
      return null;
    } finally {
      working.value = false;
    }
  }

  async function deleteSystemStory(id: string): Promise<boolean> {
    if (!id) return false;
    working.value = true;
    syncError.value = null;

    try {
      await invoke("delete_story", { id, operator: activeOperator.value });
      stories.value = stories.value.filter((s) => s.id !== id);
      if (activeId.value === id) {
        if (stories.value.length > 0) {
          selectEnterpriseStory(stories.value[0]);
        } else {
          editor.openDraft();
        }
      }
      vibrateSuccess();
      return true;
    } catch (err) {
      syncError.value = String(err);
      vibrateWarning();
      return false;
    } finally {
      working.value = false;
    }
  }

  async function batchReorderStories(updates: StoryOrderUpdate[]): Promise<void> {
    try {
      await invoke("reorder_stories", { updates });
      for (const u of updates) {
        const found = stories.value.find((s) => s.id === u.id);
        if (found) {
          found.sortOrder = u.sortOrder;
          if (u.category) found.category = u.category;
        }
      }
      stories.value.sort((a, b) => a.sortOrder - b.sortOrder);
      const activeFound = stories.value.find((s) => s.id === activeId.value);
      if (activeFound && !editor.isDirty.value && !editor.saving.value) {
        editor.openScene(activeFound.projectId, activeFound);
      }
      vibrateSuccess();
    } catch (err) {
      syncError.value = String(err);
      vibrateWarning();
    }
  }

  async function swapStoryPairNormalized(idA: string, idB: string): Promise<void> {
    const ordered = [...stories.value].sort((a, b) => a.sortOrder - b.sortOrder);
    const idxA = ordered.findIndex((s) => s.id === idA);
    const idxB = ordered.findIndex((s) => s.id === idB);
    if (idxA === -1 || idxB === -1) return;

    const temp = ordered[idxA];
    ordered[idxA] = ordered[idxB];
    ordered[idxB] = temp;

    const updates: StoryOrderUpdate[] = ordered.map((item, idx) => ({
      id: item.id,
      sortOrder: idx,
      category: item.category,
    }));

    await batchReorderStories(updates);
  }

  async function moveStoryToCategory(storyId: string, targetCategory: string): Promise<void> {
    const ordered = [...stories.value].sort((a, b) => a.sortOrder - b.sortOrder);
    const maxOrder = ordered.reduce((acc, s) => Math.max(acc, s.sortOrder), -1);
    await batchReorderStories([
      {
        id: storyId,
        sortOrder: maxOrder + 1,
        category: targetCategory,
      },
    ]);
  }

  async function performIndexedSearch(query: string, projectId: string): Promise<FtsResultItem[]> {
    try {
      return await invoke<FtsResultItem[]>("execute_fts_search", { query, projectId });
    } catch (err) {
      syncError.value = String(err);
      return [];
    }
  }

  async function exportProjectWstory(projectId: string): Promise<string> {
    return await invoke<string>("export_project_wstory", { projectId });
  }

  async function importProjectWstory(packageRaw: string): Promise<ProjectItem> {
    return await invoke<ProjectItem>("import_project_wstory", {
      packageRaw,
      operator: activeOperator.value,
    });
  }

  return {
    editor,
    stories,
    isSyncing,
    currentWords,
    totalSystemWords,
    registerExternalStory,
    loadSystemStories,
    selectEnterpriseStory,
    persistSpecificStory,
    deleteSystemStory,
    batchReorderStories,
    swapStoryPairNormalized,
    moveStoryToCategory,
    performIndexedSearch,
    exportProjectWstory,
    importProjectWstory,
  };
}
