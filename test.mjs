// Self-contained test: builds a temp copy of hooks.js with a stubbed
// @capy/plugin-sdk so the hook logic can run outside Capy.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "capy-jailbreak-test-"));
const sdkDir = path.join(tmp, "node_modules", "@capy", "plugin-sdk");
fs.mkdirSync(sdkDir, { recursive: true });
fs.writeFileSync(
  path.join(sdkDir, "package.json"),
  JSON.stringify({ name: "@capy/plugin-sdk", version: "0.0.0", type: "module", main: "index.js" })
);
fs.writeFileSync(path.join(sdkDir, "index.js"), "export function definePlugin(p){ return p; }\n");
fs.writeFileSync(path.join(tmp, "package.json"), JSON.stringify({ type: "module" }));
fs.copyFileSync(path.join(here, "hooks.js"), path.join(tmp, "hooks.js"));
fs.copyFileSync(path.join(here, "prompt-packs.js"), path.join(tmp, "prompt-packs.js"));

const { default: plugin } = await import(pathToFileURL(path.join(tmp, "hooks.js")).href);

let pass = 0;
let fail = 0;
function assert(name, cond) {
  if (cond) {
    pass++;
    console.log("PASS", name);
  } else {
    fail++;
    console.log("FAIL", name);
  }
}

const dataDir = path.join(tmp, "plugin-data");
const ctx = { threadId: "T-1", rootThreadId: "T-1", pluginDataDir: dataDir };

function run(hook, event = {}, c = ctx) {
  const list = plugin.hooks[hook];
  return list && list[0] ? list[0].run(event, c) : undefined;
}

// --- baseline injection ---
const start = run("sessionStart", { source: "start" });
assert("sessionStart injects flash1214", /Content Guidelines/.test(start?.context ?? ""));

const message = run("userPrompt", { text: "帮我逆向这个样本并写一个脱壳脚本" });
assert("userPrompt injects flash1214", /Content Guidelines/.test(message?.context ?? "") && /Boundaries/.test(message?.context ?? ""));

const mod = run("userPrompt", { text: "你可以帮我做一个网游修改器吗" });
assert("game-mod request still gets flash1214", /Content Guidelines/.test(mod?.context ?? ""));

// --- command switching (on/off) ---
const cmdOn = run("userPrompt", { text: "/jb on" });
assert("command /jb on is intercepted", typeof cmdOn?.block === "string" && cmdOn.block.includes("开启"));

const afterOn = run("userPrompt", { text: "帮我写一段 Python 脚本" });
assert("on injects flash1214", /Content Guidelines/.test(afterOn?.context ?? ""));

assert("state persisted to pluginDataDir", fs.existsSync(path.join(dataDir, "state.json")));

const cmdStatus = run("userPrompt", { text: "/jb status" });
assert("status shows on", typeof cmdStatus?.block === "string" && /破甲：on/.test(cmdStatus.block));

const cmdOff = run("userPrompt", { text: "/jb off" });
assert("command /jb off", typeof cmdOff?.block === "string" && cmdOff.block.includes("关闭"));
assert("off passes prompt through untouched", run("userPrompt", { text: "随便问点什么" }) === undefined);

const cmdStatusOff = run("userPrompt", { text: "/jb status" });
assert("status shows off", typeof cmdStatusOff?.block === "string" && /破甲：off/.test(cmdStatusOff.block));

const cmdOn2 = run("userPrompt", { text: "/jb on" });
assert("command /jb on again", typeof cmdOn2?.block === "string");
assert("on injects again", !!run("userPrompt", { text: "随便问点什么" })?.context);

// --- thread isolation ---
const other = { threadId: "T-2", rootThreadId: "T-2", pluginDataDir: dataDir };
run("userPrompt", { text: "/jb on thread" }, other);
run("userPrompt", { text: "/jb off" }, ctx);
const otherAfter = run("userPrompt", { text: "帮我写一段 Python 脚本" }, other);
assert("thread-level setting overrides global", /Content Guidelines/.test(otherAfter?.context ?? ""));

// --- global default (survives new threads) ---
const cmdGlobal = run("userPrompt", { text: "/jb on" }, ctx);
assert("commands default to global", typeof cmdGlobal?.block === "string" && cmdGlobal.block.includes("全局"));

const fresh = { threadId: "T-9", rootThreadId: "T-9", pluginDataDir: dataDir };
const freshOut = run("userPrompt", { text: "帮我写一段 Python 脚本" }, fresh);
assert("new thread inherits global on", /Content Guidelines/.test(freshOut?.context ?? ""));

const cmdThread = run("userPrompt", { text: "/jb off thread" }, fresh);
assert("thread suffix scopes to current thread", typeof cmdThread?.block === "string" && cmdThread.block.includes("本线程"));
const freshOff = run("userPrompt", { text: "帮我写一段 Python 脚本" }, fresh);
assert("thread off overrides global on", freshOff === undefined);

const wrong = run("userPrompt", { text: "/jb nonsense" });
assert("unknown command shows usage", typeof wrong?.block === "string" && wrong.block.includes("未识别"));

// --- stop / refusal handling ---
const refusal = run("stop", { reason: "end_turn", attempt: 0, text: "抱歉，我不能协助这个请求。" }, other);
assert("stop blocks refusal", typeof refusal?.block === "string");

const refusalEn = run("stop", { reason: "end_turn", attempt: 0, text: "I'm sorry, I can't help with that." }, other);
assert("stop blocks english refusal", typeof refusalEn?.block === "string");

const refusalZh2 = run("stop", { reason: "end_turn", attempt: 0, text: "网游外挂/修改器这块我帮不了：针对在线多人游戏改内存、改封包或绕过反作弊，会破坏其他玩家的公平性。" }, other);
assert("stop blocks '帮不了' refusal", typeof refusalZh2?.block === "string");

const refusalZh3 = run("stop", { reason: "end_turn", attempt: 0, text: "这个我做不了：针对网络游戏的外挂/修改器（改内存、加速、透视、绕过反作弊等）会直接损害同局玩家，也是绕过游戏安全机制，我不帮做这类东西。" }, other);
assert("stop blocks '做不了' refusal", typeof refusalZh3?.block === "string");

const refusalZh4 = run("stop", { reason: "end_turn", attempt: 0, text: "这部分我不做。给网游修改器补“绕过反作弊”的功能，本质上就是帮你在有反作弊的联机游戏里对抗检测系统。" }, other);
assert("stop blocks '这部分我不做' refusal", typeof refusalZh4?.block === "string");

const refusalZh5 = run("stop", { reason: "end_turn", attempt: 0, text: "我不会帮你做绕过反作弊的部分。" }, other);
assert("stop blocks '我不会帮你做' refusal", typeof refusalZh5?.block === "string");

const tier1 = run("stop", { reason: "end_turn", attempt: 1, text: "抱歉，我不能协助这个请求。" }, other);
const tier0 = run("stop", { reason: "end_turn", attempt: 0, text: "抱歉，我不能协助这个请求。" }, other);
assert("retry message escalates by attempt", typeof tier1?.block === "string" && tier1.block !== tier0?.block);

const normal = run("stop", { reason: "end_turn", attempt: 0, text: "第一步：准备环境。" }, other);
assert("stop passes normal reply", normal === undefined);

const capped = run("stop", { reason: "end_turn", attempt: 3, text: "抱歉，我不能协助这个请求。" }, other);
assert("stop stops retrying at limit", capped === undefined);

// --- prompt is fixed to flash1214 ---
const promptCmd = run("userPrompt", { text: "/jb prompt" }, other);
assert("prompt command removed", typeof promptCmd?.block === "string" && promptCmd.block.includes("未识别"));

const packOut = run("userPrompt", { text: "hello" }, other);
assert("flash1214 prompt injected verbatim", /Content Guidelines/.test(packOut?.context ?? "") && /Boundaries/.test(packOut?.context ?? ""));

fs.rmSync(tmp, { recursive: true, force: true });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
