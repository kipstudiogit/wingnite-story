// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { ref, computed, onMounted, onUnmounted } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { trackViewport } from "../utils/viewport";
import { useI18n } from "../i18n";

export interface ExportResult {
  saved: boolean;
  message: string;
}

export function useDevice() {
  const { t } = useI18n();

  const measure = trackViewport();
  const touch = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches;
  function readViewport() {
    const visual = window.visualViewport;
    const active = document.activeElement;
    const editing = active instanceof HTMLElement && (active.isContentEditable ||
      active.matches("textarea:read-write, input:read-write:not([type=range]):not([type=checkbox])"));
    return measure({
      width: window.innerWidth,
      height: window.innerHeight,
      visibleHeight: visual?.height ?? window.innerHeight,
      offsetTop: visual?.offsetTop ?? 0,
      scale: visual?.scale ?? 1,
      editing,
      touch,
    });
  }

  const viewport = ref(readViewport());
  const isMobile = computed(() => viewport.value.mobile);
  const isKeyboardOpen = computed(() => viewport.value.keyboard);
  const viewportStyle = computed(() => isMobile.value ? {
    "--viewport-height": `${viewport.value.height}px`,
    "--viewport-top": `${viewport.value.top}px`,
  } : undefined);
  let frame = 0;

  function scheduleMeasure() {
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      viewport.value = readViewport();
    });
  }

  function syncAndroidThemeColor(hexColor: string) {
    let meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement("meta");
      meta.name = "theme-color";
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", hexColor);
  }

  async function shareOrExportFile(
    filename: string,
    content: string,
    mimeType = "text/plain"
  ): Promise<ExportResult> {
    try {
      const savedPath = await invoke<string | null>("save_export_file", {
        filename,
        content,
      });
      if (savedPath === null) {
        return {
          saved: false,
          message: t("notifications.exportCanceled"),
        };
      }
      return {
        saved: true,
        message: t("notifications.exportSavedPath", { path: savedPath }),
      };
    } catch {
      if (isMobile.value && typeof navigator.share === "function") {
        try {
          const file = new File([content], filename, { type: mimeType });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: filename,
              files: [file],
            });
            return {
              saved: true,
              message: t("notifications.exportShared", { filename }),
            };
          }
        } catch (err) {
          if ((err as Error).name === "AbortError") {
            return {
              saved: false,
              message: t("notifications.exportCanceled"),
            };
          }
        }
      }

      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      return {
        saved: true,
        message: t("notifications.exportDownloaded", { filename }),
      };
    }
  }

  const listeners: [EventTarget, string][] = [
    [window, "resize"], [window, "pageshow"], [document, "focusin"], [document, "focusout"],
    [document, "visibilitychange"],
  ];
  if (window.visualViewport) {
    listeners.push([window.visualViewport, "resize"], [window.visualViewport, "scroll"]);
  }

  onMounted(() => {
    for (const [target, type] of listeners) target.addEventListener(type, scheduleMeasure);
    scheduleMeasure();
  });

  onUnmounted(() => {
    cancelAnimationFrame(frame);
    for (const [target, type] of listeners) target.removeEventListener(type, scheduleMeasure);
  });

  return {
    viewport,
    viewportStyle,
    isMobile,
    isKeyboardOpen,
    syncAndroidThemeColor,
    shareOrExportFile,
  };
}