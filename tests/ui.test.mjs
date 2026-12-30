// Run the released command with a small fake host; no live AI or Apple Events.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import vm from "node:vm";
import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
const require = createRequire(import.meta.url);
const pkg = JSON.parse(fs.readFileSync("dist/package.json", "utf8"));
const defaults = Object.fromEntries(pkg.preferences.map((p) => [p.name, p.default]));
const sample = "请在 2032 年 1 月 5 日前提交材料，1 月 7 日开会";
const answers = [
  { title: "提交材料", due: "2032-01-05 17:00" },
  { title: "参加会议", planned: "2032-01-07 09:00" },
];
function host({ n = 2, duplicate = false, accessible = true, language = "en", consent = true } = {}) {
  const requests = [],
    toasts = [],
    hud = [],
    prompts = [],
    alerts = [];
  const fakeAI = {
    ask: async (prompt) => {
      prompts.push(prompt);
      return JSON.stringify({ tasks: answers.slice(0, n) });
    },
  };
  const api = {
    getPreferenceValues: () => ({ ...defaults, language }),
    getSelectedText: async () => sample,
    Clipboard: { readText: () => assert.fail("unexpected clipboard read") },
    environment: { assetsPath: "dist/assets", canAccess: () => accessible },
    AI: fakeAI,
    LocalStorage: {
      getItem: async () => (consent ? JSON.stringify(["Raycast AI", true, "prefer"]) : undefined),
      setItem: async () => {},
    },
    Toast: { Style: {} },
    PopToRootType: {},
    Icon: {},
    confirmAlert: async (args) => {
      alerts.push(args);
      return false;
    },
    showToast: async (v) => toasts.push(v),
    showHUD: async (v) => hud.push(v),
    Detail: "Detail",
    ActionPanel: "ActionPanel",
    Action: { SubmitForm: "SubmitForm" },
    Form: {
      Description: "Description",
      Checkbox: "Checkbox",
      TextField: "TextField",
      Dropdown: { Item: "Item" },
      TagPicker: { Item: "Tag" },
    },
  };
  function spawn(file, args) {
    assert.equal(file, "/usr/bin/osascript");
    assert.ok(!args.join("").includes(sample));
    const p = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: new PassThrough(),
    });
    let code = "";
    p.stdin
      .setEncoding("utf8")
      .on("data", (s) => (code += s))
      .on("end", () => {
        const req = JSON.parse(
          JSON.parse(code.split("return JSON.stringify(omniCapture(JSON.parse(").at(-1).split(")));")[0]),
        );
        requests.push(req);
        p.stdout.write(
          JSON.stringify(
            req.action === "snapshot"
              ? {
                  projects: [],
                  tags: [],
                  existing: duplicate ? [{ title: "提交材料", due: null }] : [],
                }
              : { created: req.tasks.map((_, i) => String(i)) },
          ),
        );
        p.emit("close", 0);
      });
    return p;
  }
  const state = [],
    effects = [];
  let index = 0;
  function useState(v) {
    const k = index++;
    if (k >= state.length) state[k] = v;
    return [state[k], (x) => (state[k] = typeof x === "function" ? x(state[k]) : x)];
  }
  function useRef(v) {
    return useState({ current: v })[0];
  }
  function useEffect(f) {
    const k = index++;
    if (k >= state.length) {
      state[k] = 1;
      effects.push(f());
    }
  }
  const module = { exports: {} };
  const ctx = {
    module,
    AbortController,
    URL,
    setTimeout,
    clearTimeout,
    require(name) {
      if (name === "@raycast/api") return api;
      if (name === "react") return { useState, useRef, useEffect, Fragment: "Fragment" };
      if (name === "node:child_process") return { spawn };
      return require(name);
    },
  };
  vm.runInNewContext(fs.readFileSync("dist/capture.js", "utf8"), ctx);
  function render() {
    index = 0;
    const top = module.exports.default();
    if (top.type === "Detail") return top;
    return top.type(top.props);
  }
  function fields(root) {
    const map = {};
    function walk(v) {
      if (Array.isArray(v)) return v.forEach(walk);
      if (!v?.props) return;
      if (v.props.id) map[v.props.id] = v.props;
      walk(v.props.children);
    }
    walk(root);
    return map;
  }
  const submit = () => render().props.actions.props.children[0].props.onSubmit({});
  return {
    requests,
    alerts,
    hud,
    prompts,
    toasts,
    render,
    fields,
    submit,
    unmount: () => effects.forEach((fn) => fn()),
    async ready() {
      render();
      for (let i = 0; i < 100; i++) {
        await delay(5);
        const view = render();
        if (view.type !== "Detail" || !view.props.isLoading) return view;
      }
      throw Error("command did not render");
    },
  };
}
test("发行包中预览不写入，取消不写入", async () => {
  const h = host();
  const view = await h.ready();
  assert.ok(h.fields(view).common.autoFocus);
  assert.equal(h.prompts.length, 1);
  h.unmount();
  assert.deepEqual(
    h.requests.map((q) => q.action),
    ["snapshot"],
  );
});
test("发行包中共同备注、取消一项、连按提交只创建一次", async () => {
  const h = host();
  const f = h.fields(await h.ready());
  f.common.onChange("请核对");
  f["1-include"].onChange(false);
  const calls = await Promise.all([h.submit(), h.submit()]);
  assert.deepEqual(calls, [true, false]);
  assert.deepEqual(
    h.requests.map((q) => q.action),
    ["snapshot", "snapshot", "create"],
  );
  const tasks = h.requests.at(-1).tasks;
  assert.equal(tasks.length, 1);
  assert.ok(tasks[0].note.includes("请核对"));
  assert.ok(tasks[0].note.endsWith(sample));
  assert.equal(h.hud.length, 1);
});
test("单任务默认聚焦备注，检测到重复后取消，不创建任何任务", async () => {
  const h = host({ n: 1, duplicate: true });
  const f = h.fields(await h.ready());
  assert.ok(f["0-extra"].autoFocus);
  assert.ok(f["0-title"]);
  assert.equal(await h.submit(), false);
  assert.equal(h.alerts.length, 1);
  assert.equal(h.requests.length, 2);
  assert.ok(h.requests.every((q) => q.action === "snapshot"));
});
test("缺少 Raycast AI 权限时不调用其他服务", async () => {
  const h = host({ accessible: false });
  const view = await h.ready();
  assert.match(view.props.markdown, /Pro/);
  assert.equal(h.prompts.length, 0);
  assert.equal(h.requests.length, 0);
});

test("English and Chinese reviews keep the notification in its original language", async () => {
  for (const [language, title] of [
    ["zh", "补充备注"],
    ["en", "Note"],
  ]) {
    const h = host({ n: 1, language });
    const view = await h.ready();
    assert.equal(h.fields(view)["0-extra"].title, title);
    assert.equal(h.fields(view)["0-title"].value, answers[0].title);
    assert.ok(h.prompts[0].includes(sample));
    h.unmount();
  }
});

test("Declining the initial disclosure makes no AI or OmniFocus request", async () => {
  const h = host({ consent: false });
  const view = await h.ready();
  assert.match(view.props.markdown, /Nothing was sent/);
  assert.equal(h.alerts.length, 1);
  assert.equal(h.prompts.length, 0);
  assert.equal(h.requests.length, 0);
});
