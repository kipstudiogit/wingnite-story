// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { ref, watch, type Ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { useI18n } from "../i18n";
import type { TextMetricsResult } from "../types";

export function useStudioMetrics(content: Ref<string>, visible: () => boolean) {
  const { locale } = useI18n();
  const metrics = ref<TextMetricsResult>({
    wordCount: 0,
    charCount: 0,
    paragraphCount: 1,
    readingTimeMinutes: 0,
    dialogueRatio: 0,
    sentenceCadence: 0,
    vocabularyRichness: 0,
    fleschReadingEase: 0,
    sentimentToneKey: "neutral",
    repetitionWarnings: [],
    clicheWarnings: [],
    pacingTimeline: [0, 0, 0, 0, 0, 0, 0, 0],
  });

  watch([content, locale, visible], ([text, language, needed], _, cleanup) => {
    if (!needed) return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      try {
        const result = await invoke<TextMetricsResult>("analyze_text_metrics", { text, locale: language });
        if (!stale) metrics.value = result;
      } catch {
        if (stale) return;
        metrics.value.wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
        metrics.value.charCount = text.length;
      }
    }, 180);
    cleanup(() => {
      stale = true;
      clearTimeout(timer);
    });
  }, { immediate: true });

  return metrics;
}
