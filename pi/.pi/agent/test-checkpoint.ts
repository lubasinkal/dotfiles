// Test harness for checkpoint — mock pi API + throwaway git repo.
// Run: node test-checkpoint.ts
import "./test-hooks.ts";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

let pass = 0, fail = 0;
function ok(name: string, cond: boolean, extra = "") {
	if (cond) pass++; else { fail++; console.log(`✗ ${name} ${extra}`); }
}

const root = mkdtempSync(join(tmpdir(), "pi-cp-test-"));
const repo = join(root, "repo");
execFileSync("git", ["init", "-q", repo]);
const git = (args: string[]) =>
	execFileSync("git", ["-c", "user.email=t@t", "-c", "user.name=t", ...args], { cwd: repo, encoding: "utf8" }).trim();
writeFileSync(join(repo, "a.txt"), "one\n");
writeFileSync(join(repo, ".gitignore"), "ignored.txt\n");
git(["add", "-A"]);
git(["commit", "-q", "-m", "base"]);

const handlers: Record<string, ((...a: any[]) => any)[]> = {};
const commands: Record<string, any> = {};
const mod = await import(pathToFileURL(join(process.cwd(), "extensions", "checkpoint", "index.ts")).href);
mod.default({
	registerTool() {},
	registerCommand(n: string, c: any) { commands[n] = c; },
	on(e: string, h: any) { (handlers[e] ||= []).push(h); },
});

const notices: string[] = [];
const ctx = { cwd: repo, ui: { notify: (m: string) => notices.push(m) } };
const fire = async (e: string, ev: any = {}) => { for (const h of handlers[e] ?? []) await h(ev, ctx); };
const refCount = () => git(["for-each-ref", "refs/pi-checkpoints/"]).split("\n").filter(Boolean).length;

ok("no undo command registered", !commands.undo);

// run 1: dirty tree + untracked file, then agent edits
writeFileSync(join(repo, "a.txt"), "dirty\n");
writeFileSync(join(repo, "keep.txt"), "untracked\n");
await fire("agent_start");
await fire("tool_call", { toolName: "read", input: {} });
ok("read does not checkpoint", refCount() === 0);
await fire("tool_call", { toolName: "edit", input: {} });
ok("first mutating call checkpoints", refCount() === 1);
await fire("tool_call", { toolName: "write", input: {} });
ok("one checkpoint per run", refCount() === 1);
ok("real index untouched", git(["diff", "--cached", "--name-only"]) === "");
ok("branch untouched", git(["log", "--oneline"]).split("\n").length === 1);

ok("snapshot holds the dirty state", git(["show", git(["for-each-ref", "--format=%(refname)", "refs/pi-checkpoints/"]) + ":a.txt"]) === "dirty");
ok("snapshot holds untracked file", git(["ls-tree", "-r", "--name-only", git(["for-each-ref", "--format=%(refname)", "refs/pi-checkpoints/"])]).includes("keep.txt"));

// run 2: flag resets on agent_start
await fire("agent_start");
await fire("tool_call", { toolName: "bash", input: { command: "ls" } });
ok("new run checkpoints again", refCount() === 2);

// bypass
process.env.PI_CHECKPOINT = "off";
await fire("agent_start");
await fire("tool_call", { toolName: "edit", input: {} });
ok("PI_CHECKPOINT=off skips", refCount() === 2);
delete process.env.PI_CHECKPOINT;

// pruning
for (let i = 0; i < 25; i++) {
	await fire("agent_start");
	await fire("tool_call", { toolName: "edit", input: {} });
	await new Promise((r) => setTimeout(r, 2));
}
ok("old checkpoints pruned to 20", refCount() === 20, String(refCount()));

// not a git repo: no crash
const plain = mkdtempSync(join(tmpdir(), "pi-cp-plain-"));
await fire("agent_start");
let threw = false;
try { for (const h of handlers.tool_call) await h({ toolName: "edit", input: {} }, { cwd: plain, ui: ctx.ui }); } catch { threw = true; }
ok("non-repo does not throw", !threw);

rmSync(root, { recursive: true, force: true });
rmSync(plain, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
