// Copyright (C) 2026 Kettle Ignition Power Studio (K. I. P. Studio)
// SPDX-License-Identifier: GPL-3.0-only

import { test } from "node:test";
import assert from "node:assert/strict";
import { trackViewport } from "../src/utils/viewport.ts";

const portrait = {
  width: 412, height: 880, visibleHeight: 880, offsetTop: 0, scale: 1, editing: false, touch: true,
};

test("resizing both Android viewports opens and closes the keyboard while focus stays", () => {
  const measure = trackViewport();
  measure(portrait);
  const editing = { ...portrait, editing: true };
  assert.equal(measure(editing).keyboard, false);
  assert.equal(measure({ ...editing, height: 512, visibleHeight: 512 }).keyboard, true);
  assert.equal(measure(editing).keyboard, false);
});

test("a panned visual viewport is used once and zoom does not impersonate typing", () => {
  const measure = trackViewport();
  measure(portrait);
  const sample = { ...portrait, editing: true, visibleHeight: 430, offsetTop: 85 };
  assert.equal(measure({ ...sample, scale: 2 }).keyboard, false);
  assert.deepEqual(measure(sample), { keyboard: true, mobile: true, height: 430, top: 85 });
  assert.equal(measure({ ...sample, editing: false }).keyboard, false);
});

test("rotation during typing keeps the controls compact until the landscape keyboard closes", () => {
  const measure = trackViewport();
  measure(portrait);
  measure({ ...portrait, editing: true, visibleHeight: 470 });
  const horizontal = { ...portrait, editing: true, width: 932, height: 183, visibleHeight: 183 };
  assert.equal(measure(horizontal).keyboard, true);
  assert.equal(measure({ ...horizontal, height: 405, visibleHeight: 405 }).keyboard, false);
  assert.equal(measure({ ...portrait, editing: true }).keyboard, false);
});

test("hardware keyboard, browser chrome and desktop resizing preserve navigation", () => {
  const measure = trackViewport();
  measure(portrait);
  assert.equal(measure({ ...portrait, editing: true, visibleHeight: 810 }).keyboard, false);
  assert.equal(measure({ ...portrait, height: 480, visibleHeight: 480 }).keyboard, false);
  assert.equal(measure({ ...portrait, width: 1024, touch: false, editing: true, visibleHeight: 380 }).mobile, false);
  assert.equal(measure({ ...portrait, width: 1024 }).mobile, true);
});
