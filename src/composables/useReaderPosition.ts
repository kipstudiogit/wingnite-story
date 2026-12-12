// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { computed, onBeforeUnmount, ref, watch } from "vue";

export function useReaderPosition(project: () => string, story: () => string) {
  const page = ref<HTMLElement | null>(null);
  const key = computed(() => story() ? "wingnite_reader_" + JSON.stringify([project(), story()]) : "");
  const isBookmarkActive = ref(false);
  let fraction = 0;
  let timer: number | undefined;

  function persist(id = key.value) {
    clearTimeout(timer);
    if (!id) return;
    try {
      localStorage.setItem(id, JSON.stringify({ saved: isBookmarkActive.value, fraction }));
    } catch {}
  }

  function read() {
    fraction = 0;
    isBookmarkActive.value = false;
    if (!key.value) return;
    try {
      const state = JSON.parse(localStorage.getItem(key.value) || "{}");
      isBookmarkActive.value = state.saved === true;
      if (Number.isFinite(state.fraction)) fraction = Math.max(0, Math.min(1, state.fraction));
    } catch {}
  }

  function onScroll() {
    const el = page.value;
    if (!el || !key.value) return;
    const distance = el.scrollHeight - el.clientHeight;
    fraction = distance > 0 ? el.scrollTop / distance : 0;
    clearTimeout(timer);
    timer = window.setTimeout(persist, 300);
  }

  function toggleBookmark() {
    isBookmarkActive.value = !isBookmarkActive.value;
    persist();
  }

  watch(key, (_, previous) => {
    if (previous) persist(previous);
    read();
  }, { immediate: true });
  watch([key, page], () => {
    if (page.value) page.value.scrollTop = fraction * (page.value.scrollHeight - page.value.clientHeight);
  }, { flush: "post" });
  onBeforeUnmount(() => persist());
  return { page, onScroll, toggleBookmark, isBookmarkActive };
}
