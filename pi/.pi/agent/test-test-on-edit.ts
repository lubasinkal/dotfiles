// Test harness for test-on-edit — mock pi API + throwaway project tree.
// Run: node test-test-on-edit.ts
import "./test-hooks.ts";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

let pass = 0, fail = 0;
function ok(name: string, cond: boolean, extra = "") {
	if (cond) pass++; else { fail++; console.log(`✗ ${name} ${extra}`); }
}

const root = mkdtempSync(join(tmpdir(), "pi-toe-"));
mkdirSync(join(root, "extensions", "foo"), { recursive: true });
mkdirSync(join(root, "lib"), { recursive: true });
mkdirSync(join(root, "src"), { recursive: true });
const w = (p: string, c = "") => { writeFileSync(join(root, p), c); return join(root, p); };
const passing = 'console.log("3 passed, 0 failed");\n';
const failing = 'console.log("1 passed, 2 failed"); process.exit(1);\n';

const extFile = w("extensions/foo/index.ts");
const libFile = w("lib/shared.ts");
const srcFile = w("src/util.ts");
const srcTest = w("src/util.test.ts", passing);
w("src/other.ts");
const mod = await import(pathToFileURL(join(process.cwd(), "extensions", "test-on-edit", "index.ts")).href);

// ── mapping ──
ok("no tests -> none", mod.testsFor(join(root, "src/other.ts")).length === 0);
ok("name.test.ext found", mod.testsFor(srcFile).includes(srcTest));
ok("edited test maps to itself", mod.testsFor(srcTest)[0] === srcTest);
ok("extension maps to root test-<ext>.ts", mod.testsFor(extFile).length === 0);
const rootTest = w("test-foo.ts", passing);
ok("extension maps to root test-<ext>.ts (exists)", mod.testsFor(extFile).includes(rootTest));
const libTest = w("test-shared.ts", passing);
ok("lib file maps to test-<name>.ts", mod.testsFor(libFile).includes(libTest));

// ── runner ──
ok("passing test ok", mod.runTest(srcTest).ok === true);
writeFileSync(srcTest, failing);
ok("failing test not ok", mod.runTest(srcTest).ok === false);
writeFileSync(srcTest, 'console.log("5 passed, 1 failed");\n');
ok("'N failed' output with exit 0 not ok", mod.runTest(srcTest).ok === false);
writeFileSync(srcTest, 'console.log("5 passed, 0 failed");\n');
ok("'0 failed' ok", mod.runTest(srcTest).ok === true);

// ── hooks ──
const handlers: Record<string, ((...a: any[]) => any)[]> = {};
const sent: string[] = [];
mod.default({
	registerTool() {}, registerCommand() {},
	on(e: string, h: any) { (handlers[e] ||= []).push(h); },
	sendUserMessage(m: string) { sent.push(m); },
});
const notices: string[] = [];
const ctx = { cwd: root, ui: { notify: (m: string) => notices.push(m) } };
const edit = async (path: string, isError = false, toolName = "edit") => {
	for (const h of handlers.tool_result) await h({ toolName, input: { path }, isError }, ctx);
};
const end = async () => { for (const h of handlers.agent_end) await h({}, ctx); };

await edit("src/util.ts");
await end();
ok("passing run notifies, sends nothing", sent.length === 0 && /passed/.test(notices.at(-1) ?? ""), notices.at(-1));

writeFileSync(srcTest, failing);
await edit("src/util.ts");
await end();
ok("failure sends follow-up", sent.length === 1 && sent[0].includes("util.test.ts"), sent[0]);

await edit("src/util.ts"); await end();
await edit("src/util.ts"); await end();
ok("retries capped at 2", sent.length === 2, String(sent.length));

writeFileSync(srcTest, passing);
await edit("src/util.ts"); await end();
ok("success resets retry counter", sent.length === 2);
writeFileSync(srcTest, failing);
await edit("src/util.ts"); await end();
ok("after reset, failure reports again", sent.length === 3, String(sent.length));

const before = sent.length;
await end();
ok("no edits -> no run", sent.length === before);
await edit("src/util.ts", true);
await end();
ok("failed edit not tracked", sent.length === before);
await edit("src/util.ts", false, "read");
await end();
ok("read not tracked", sent.length === before);

process.env.PI_TEST_ON_EDIT = "off";
await edit("src/util.ts"); await end();
ok("bypass skips", sent.length === before);
delete process.env.PI_TEST_ON_EDIT;

rmSync(root, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
