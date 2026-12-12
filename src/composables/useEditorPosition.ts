// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { computed, onBeforeUnmount, watch, type Ref } from "vue";

const positions = new Map<string, { top: number; caret: number; length: number }>();

export function useEditorPosition(
  area: Ref<HTMLTextAreaElement | null>,
  project: () => string,
  scene: () => string,
  visible: () => boolean
) {
  const key = computed(() => visible() && scene() ? JSON.stringify([project(), scene()]) : "");

  function remember(id: string) {
    const el = area.value;
    if (!el || !id || !el.clientHeight) return;
    positions.delete(id);
    positions.set(id, { top: el.scrollTop, caret: el.selectionEnd, length: el.value.length });
    if (positions.size > 64) {
      const oldest = positions.keys().next().value;
      if (oldest) positions.delete(oldest);
    }
  }

  watch(key, (_, previous) => remember(previous));
  watch([key, area], ([id, el]) => {
    if (!el || !id) return;
    const saved = positions.get(id);
    if (!saved || saved.length !== el.value.length) return;
    el.setSelectionRange(saved.caret, saved.caret);
    el.scrollTop = saved.top;
  }, { flush: "post" });
  onBeforeUnmount(() => remember(key.value));
}
