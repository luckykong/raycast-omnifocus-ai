import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { readSource, makePrompt, customEndpoint, customAI } from "../src/extract.ts";
import { parseDrafts, toNewTask, schedule, stamp, localDate, alarm, findDuplicates } from "../src/tasks.ts";
import { script } from "../src/omni.ts";
import { setLanguage } from "../src/locale.ts";
setLanguage("zh");
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const defaults = Object.fromEntries(pkg.preferences.map((p) => [p.name, p.default]));
const db = {
  projects: [{ id: "local-p", name: "评审工作" }],
  tags: [{ id: "local-t", name: "校内" }],
  existing: [{ title: "不发送的私有标题", due: null, planned: null }],
};
const now = new Date(2026, 11, 30, 13, 12);
const source = "  1月8日17点前提交评审，1月9日10点开会。\n链接 https://example.org/a?b=2&c=1\n";
const one = {
  title: "提交评审",
  due: "2027-01-08 17:00",
  evidence: "1月8日17点前",
  project: "P1",
  tags: ["T1", "T1", "T999"],
};
const two = {
  title: "参加会议",
  planned: "2027-01-09 10:00",
  evidence: "1月9日10点",
  project: "恶意项目",
};
const parse = (tasks, o = {}) => parseDrafts(JSON.stringify({ tasks }), source, { ...defaults, ...o }, db, now);
test("配置仅启用交互式命令，七个默认选择与识别服务无误", () => {
  assert.equal(pkg.commands.length, 1);
  assert.equal(pkg.commands[0].mode, "view");
  assert.equal(pkg.commands[0].interval, undefined);
  assert.deepEqual(
    [
      defaults.source,
      defaults.lead,
      defaults.matching,
      defaults.split,
      defaults.original,
      defaults.planning,
      defaults.duplicates,
      defaults.provider,
    ],
    ["prefer", "2880", "ai", "yes", "yes", "auto", "yes", "raycast"],
  );
  assert.equal(pkg.preferences.find((v) => v.name === "apiKey").type, "password");
});
test("非空选区优先，保留原文，空选区及不可访问时走剪贴板", async () => {
  const clip = async () => "剪贴板";
  assert.equal(
    (
      await readSource(
        "prefer",
        async () => source,
        async () => assert.fail(),
      )
    ).text,
    source,
  );
  for (const sel of [
    async () => " ",
    async () => {
      throw Error();
    },
  ])
    assert.equal((await readSource("prefer", sel, clip)).text, "剪贴板");
  await assert.rejects(readSource("selection", async () => "", clip));
  await assert.rejects(
    readSource(
      "clipboard",
      async () => assert.fail(),
      async () => undefined,
    ),
  );
});
test("只发送候选名称及简码，不外发任务库、ID 或 Key", () => {
  const opts = { ...defaults, apiKey: "privateTestKey" };
  const prompt = makePrompt(source, db, opts, now);
  assert.match(prompt, /评审工作/);
  assert.match(prompt, /T1/);
  assert.doesNotMatch(prompt, /不发送的私有标题|local-p|local-t|privateTestKey/);
  assert.doesNotMatch(makePrompt(source, db, { ...opts, matching: "local" }, now), /评审工作|校内/);
});
test("按时区解析，拒绝不存在的日期，允许闰日及日期省略时刻", () => {
  assert.equal(localDate("2027-02-29", 17), null);
  assert.equal(localDate("2027-02-01 24:00", 9), null);
  assert.equal(stamp(localDate("2028-02-29", 17)), "2028-02-29 17:00");
  assert.equal(stamp(localDate("2027-01-01T00:00:00", 9)), "2027-01-01 00:00");
});
test("跨年通知拆分，截止和会议分开，提前两天，映射限定本地 ID", () => {
  const [a, b] = parse([one, two]);
  assert.equal(stamp(a.planned), "2027-01-06 09:00");
  assert.equal(a.auto, true);
  assert.deepEqual(alarm(a, now).value, { offset: -172800 });
  assert.equal(a.project, "local-p");
  assert.deepEqual(a.tags, ["local-t"]);
  assert.equal(b.project, "");
  assert.equal(stamp(b.planned), "2027-01-09 10:00");
  assert.equal(b.auto, false);
  assert.equal(b.due, null);
  assert.equal(stamp(new Date(alarm(b, now).value.absolute)), "2027-01-07 10:00");
});
test("明确计划和原文提醒优先，时间已经过去时不补发", () => {
  const [d] = parse([{ ...one, planned: "2027-01-02 10:55", remindMinutes: 30 }]);
  assert.equal(stamp(d.planned), "2027-01-02 10:55");
  assert.deepEqual(alarm(d, now).value, { offset: -1800 });
  assert.equal(alarm({ ...d, lead: "none" }, now).value, null);
  assert.equal(alarm({ ...d, due: new Date(2026, 11, 30, 13, 20) }, now).value, null);
  const [fixed] = parse([{ ...one, remindAt: "2027-01-03 14:30" }]);
  assert.equal(alarm(fixed, now).value.absolute, new Date(2027, 0, 3, 14, 30).getTime());
});
test("自动计划不会越过截止或早于推迟日，过期任务无自动计划", () => {
  assert.equal(stamp(schedule(now, null, null)), "2026-12-30 14:00");
  assert.equal(stamp(schedule(new Date(2026, 11, 31, 18, 30), null, null)), "2027-01-01 09:00");
  assert.equal(schedule(now, new Date(2026, 11, 30, 11), null), null);
  assert.equal(stamp(schedule(now, new Date(2027, 0, 4, 12), new Date(2027, 0, 3, 11))), "2027-01-03 11:00");
  assert.equal(schedule(now, new Date(2027, 0, 1), new Date(2027, 0, 3)), null);
});
test("备注、原文及链接完整保留，日期冲突阻止提交", () => {
  const [d] = parse([one]);
  d.extra = "个人备注";
  const out = toNewTask(d, source, "共同备注", defaults, now);
  assert.ok(out.note.endsWith(source));
  assert.ok(out.note.includes("共同备注\n个人备注"));
  assert.throws(() => toNewTask({ ...d, defer: new Date(2027, 1, 2) }, source, "", defaults, now));
});
test("同一批和已有未完成任务查重，日期相差大不误拦", () => {
  const rows = parse([one, one, two]);
  assert.match(findDuplicates(rows, [])[1], /本批次/);
  assert.match(findDuplicates(rows, [{ title: "提交评审！", due: rows[0].due.getTime() }])[0], /未完成/);
  assert.equal(findDuplicates(rows, [{ title: "提交评审", due: new Date(2027, 1, 7).getTime() }])[0], "");
  rows[0].included = false;
  assert.equal(findDuplicates(rows, [])[1], "");
});
test("拒绝空结果或错误结构，允许模型代码围栏", () => {
  assert.throws(() => parse([]));
  assert.throws(() => parse([one, {}]));
  assert.throws(() => parseDrafts("[]", source, defaults, db, now));
  assert.equal(parseDrafts('```json\n{"tasks":[{"title":"开会"}]}\n```', source, defaults, db, now).length, 1);
});
test("Chat Completions 路径和密钥保护，禁止转发、明文远程和错误内容回显", async () => {
  assert.equal(customEndpoint("https://example.org"), "https://example.org/v1/chat/completions");
  assert.equal(customEndpoint("http://localhost:8111/v1/"), "http://localhost:8111/v1/chat/completions");
  assert.equal(customEndpoint("https://example.org/chat/completions"), "https://example.org/chat/completions");
  assert.throws(() => customEndpoint("http://example.org"));
  const o = {
    baseUrl: "https://example.org/v1",
    model: "mock",
    apiKey: "privateTestKey",
  };
  const signal = new AbortController().signal;
  const data = await customAI("示例", o, signal, async (url, init) => {
    assert.equal(init.headers.Authorization, "Bearer privateTestKey");
    assert.equal(init.redirect, "error");
    assert.equal(JSON.parse(init.body).messages[0].content, "示例");
    return Response.json({ choices: [{ message: { content: "OK" } }] });
  });
  assert.equal(data, "OK");
  await assert.rejects(
    customAI("示例", o, signal, async () => new Response("secret", { status: 401 })),
    (e) => /401/.test(e.message) && !e.message.includes("secret"),
  );
});
const bridge = fs.readFileSync("assets/bridge.js", "utf8");
function simulated(fail = false) {
  const all = [],
    p = { id: { primaryKey: "local-p" }, status: "active" },
    tag = { id: { primaryKey: "local-t" }, status: "active" };
  class Task {
    constructor(title, project) {
      this.name = title;
      this.id = { primaryKey: String(all.length + 1) };
      this.tags = [];
      this.containingProject = project;
      all.push(this);
    }
    static byIdentifier(id) {
      return all.find((t) => t.id.primaryKey === id);
    }
    addTag(t) {
      this.tags.push(t);
    }
    addNotification(n) {
      if (fail) throw Error();
      this.notice = typeof n === "number" ? { relativeFireOffset: n } : { absoluteFireDate: n };
      return this.notice;
    }
  }
  const api = (obj) => ({
    Status: { Active: "active" },
    byIdentifier: (id) => (obj.id.primaryKey === id ? obj : null),
  });
  const run = (tasks) =>
    JSON.parse(
      vm.runInNewContext(script(bridge, { action: "create", tasks }), {
        Task,
        Tag: api(tag),
        Project: api(p),
      }),
    );
  return { all, run };
}
const payload = parse([one, two]).map((d) => toNewTask(d, source, "", defaults, now));
test("真实桥接代码在隔离库写入、回读，特殊字符不会变成指令", () => {
  const { run, all } = simulated();
  const note = source + "');new Task('多余'); //\n`${foo}`\r\n\u2028💬" + "长文本".repeat(35000);
  const result = run([{ ...payload[0], note }, payload[1]]);
  assert.deepEqual(result.created, ["1", "2"]);
  assert.equal(all.length, 2);
  assert.equal(all[0].note, note);
  assert.equal(all[0].notice.relativeFireOffset, -172800);
  assert.equal(all[0].tags.length, 1);
  assert.equal(all[1].notice.absoluteFireDate.getTime(), payload[1].remind.absolute);
});
test("项目消失时整批零写入，部分失败时停止并返回已建 ID", () => {
  const { run, all } = simulated();
  assert.ok(run([payload[0], { ...payload[1], project: "gone" }]).error);
  assert.equal(all.length, 0);
  const failed = simulated(true);
  const r = failed.run(payload);
  assert.deepEqual(r.created, ["1"]);
  assert.equal(r.issue, "reminder");
  assert.equal(r.partial, true);
  assert.equal(failed.all.length, 1);
});
