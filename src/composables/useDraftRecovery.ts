// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { onScopeDispose, watch, type ComputedRef } from "vue";
import type { EnterpriseStoryItem } from "../types";

export type Draft = Pick<EnterpriseStoryItem, "id" | "projectId" | "revision" | "title" | "category" | "content">;

const key = (projectId: string) => "wingnite.pending.scene." + projectId;

export function forgetDraft(projectId: string) {
  try {
    localStorage.removeItem(key(projectId));
  } catch {
    return false;
  }
  return true;
}

export function readDraft(projectId: string): Draft | null {
  try {
    const value = JSON.parse(localStorage.getItem(key(projectId)) || "null");
    if (
      value?.projectId === projectId && typeof value.id === "string" &&
      typeof value.title === "string" && typeof value.content === "string" &&
      typeof value.category === "string" && Number.isSafeInteger(value.revision)
    ) return value;
  } catch {
    return null;
  }
  return null;
}

export function useDraftRecovery(draft: ComputedRef<Draft>, dirty: ComputedRef<boolean>) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  function checkpoint() {
    clearTimeout(timer);
    timer = undefined;
    const data = draft.value;
    if (!data.projectId) return;
    if (!dirty.value) {
      forgetDraft(data.projectId);
      return;
    }
    try {
      localStorage.setItem(key(data.projectId), JSON.stringify(data));
    } catch {
      return;
    }
  }

  watch(draft, () => {
    if (!dirty.value) checkpoint();
    else timer ??= setTimeout(checkpoint, 300);
  });
  onScopeDispose(checkpoint);
  return checkpoint;
}
