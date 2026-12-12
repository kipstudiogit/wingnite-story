// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

interface ScreenSample {
  width: number;
  height: number;
  visibleHeight: number;
  offsetTop: number;
  scale: number;
  editing: boolean;
  touch: boolean;
}

export function trackViewport() {
  let previousWidth = 0;
  let restingHeight = 0;
  let rotatedHeight = 0;
  let keyboard = false;

  return (sample: ScreenSample) => {
    const { width, height, visibleHeight, offsetTop, scale, editing, touch } = sample;
    const mobile = width <= 900 || (touch && width <= 1080);
    const zoomed = Math.abs(scale - 1) > 0.02;
    const usableHeight = zoomed ? height : Math.round(Math.min(height, visibleHeight || height));
    const top = zoomed ? 0 : Math.max(0, Math.min(offsetTop, height - usableHeight));
    const resized = Math.abs(width - previousWidth) > 12;
    if (resized) {
      restingHeight = height;
      rotatedHeight = keyboard && editing ? usableHeight : 0;
    }
    previousWidth = width;
    if (!editing || !mobile || !touch) {
      keyboard = false;
      rotatedHeight = 0;
      if (!zoomed) restingHeight = height;
    } else if (!zoomed) {
      restingHeight = Math.max(restingHeight, height);
      if (usableHeight > rotatedHeight + 80) rotatedHeight = 0;
      const threshold = Math.min(120, Math.max(80, restingHeight * 0.18));
      keyboard = restingHeight - usableHeight >= threshold || rotatedHeight > 0;
    }

    return { mobile, keyboard, height: usableHeight, top };
  };
}
