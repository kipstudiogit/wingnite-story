// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { onMounted, onUnmounted, ref } from "vue";

function revealCaret(area: HTMLTextAreaElement) {
  if (area !== document.activeElement || !area.clientHeight || area.scrollHeight <= area.clientHeight) return;
  const style = getComputedStyle(area);
  const mirror = document.createElement("div");
  const marker = document.createElement("span");
  Object.assign(mirror.style, {
    position: "fixed",
    visibility: "hidden",
    inset: "0 auto auto 0",
    width: area.clientWidth + "px",
    font: style.font,
    lineHeight: style.lineHeight,
    letterSpacing: style.letterSpacing,
    padding: style.padding,
    tabSize: style.tabSize,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  });
  const position = area.selectionDirection === "backward" ? area.selectionStart : area.selectionEnd;
  mirror.textContent = area.value.slice(0, position);
  marker.textContent = area.value.slice(position, position + 1) || "\u200b";
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const y = marker.offsetTop;
  const line = parseFloat(style.lineHeight) || marker.offsetHeight;
  mirror.remove();
  if (y < area.scrollTop || y + line > area.scrollTop + area.clientHeight) {
    area.scrollTop = Math.max(0, y - Math.max(0, (area.clientHeight - line) * 0.65));
  }
}

export function useWritingArea() {
  const textareaRef = ref<HTMLTextAreaElement | null>(null);
  const textFocused = ref(false);
  let observer: ResizeObserver | undefined;
  let frame = 0;

  function scheduleReveal() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (textareaRef.value) revealCaret(textareaRef.value);
    });
  }

  onMounted(() => {
    if (textareaRef.value && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(scheduleReveal);
      observer.observe(textareaRef.value);
    }
  });
  onUnmounted(() => {
    observer?.disconnect();
    cancelAnimationFrame(frame);
  });

  function insert(prefix: string, suffix: string, placeholder = "") {
    const el = textareaRef.value;
    if (!el || el.readOnly || el.closest("[inert]")) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = el.value.slice(start, end) || placeholder;
    const replacement = prefix + selected + suffix;
    el.focus({ preventScroll: true });
    const previous = el.value;
    const native = document.execCommand?.("insertText", false, replacement);
    if (!native && el.value === previous) {
      el.setRangeText(replacement, start, end, "end");
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    el.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    scheduleReveal();
  }

  return { textareaRef, textFocused, insert };
}
