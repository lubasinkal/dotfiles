/**
 * test-on-edit — after a run that edited files, run the matching tests and
 * hand failures back to the agent.
 *
 * Mapping, for an edited file dir/name.ext: dir/name.test.ext,
 * dir/name.spec.ext, dir/test-name.ext, and — for files under
 * extensions/<x>/ or lib/ — test-<x>.ts (resp. test-<name>.ts) in the root of
 * that tree (the layout used by ~/.pi/agent). Edited test files run directly.
 * Tests run with `node <file>` from their own directory.
 *
 * Failures are sent back as a follow-up message at most MAX_RETRIES times in
 * a row, so a stubborn failure cannot loop forever.
 *
 * Bypass: PI_TEST_ON_EDIT=off.
 */

import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve, sep } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { piEnv } from "../../lib/shared.js";

const MAX_RETRIES = 2;
const TIMEOUT_MS = 90_000;
const TEST_RE = /(^test-.+\.[cm]?[jt]s$)|(\.(test|spec)\.[cm]?[jt]s$)/;

export function testsFor(file: string): string[] {
	const dir = dirname(file);
	const base = basename(file);
	if (TEST_RE.test(base)) return [file];
	const ext = extname(base);
	const stem = base.slice(0, base.length - ext.length);
	const found = new Set<string>();
	for (const c of [join(dir, `${stem}.test${ext}`), join(dir, `${stem}.spec${ext}`), join(dir, `test-${stem}${ext}`)]) {
		if (existsSync(c)) found.add(c);
	}
	const parts = file.split(sep);
	const i = Math.max(parts.lastIndexOf("extensions"), parts.lastIndexOf("lib"));
	if (i > 0) {
		const root = parts.slice(0, i).join(sep) || sep;
		const key = parts[i] === "extensions" ? parts[i + 1] : stem;
		const c = join(root, `test-${key}.ts`);
		if (existsSync(c)) found.add(c);
	}
	return [...found];
}

export function runTest(file: string): { ok: boolean; output: string } {
	try {
		const out = execFileSync("node", [basename(file)], {
			cwd: dirname(file),
			encoding: "utf8",
			timeout: TIMEOUT_MS,
			stdio: ["ignore", "pipe", "pipe"],
			env: piEnv(),
		});
		return { ok: !/\b[1-9]\d* failed\b/.test(out), output: out };
	} catch (err) {
		const e = err as { stdout?: string; stderr?: string; message: string };
		return { ok: false, output: `${e.stdout ?? ""}${e.stderr ?? ""}` || e.message };
	}
}

export default function (pi: ExtensionAPI) {
	const edited = new Set<string>();
	let retries = 0;

	pi.on("tool_result", async (event, ctx) => {
		if (!["edit", "write"].includes(event.toolName) || event.isError) return;
		const input = event.input as { path?: string; file_path?: string };
		const p = input.path ?? input.file_path;
		if (p) edited.add(isAbsolute(p) ? p : resolve(ctx.cwd, p));
	});

	pi.on("agent_end", async (_event, ctx) => {
		if (edited.size === 0) {
			retries = 0;
			return;
		}
		if (process.env.PI_TEST_ON_EDIT === "off") {
			edited.clear();
			return;
		}
		const tests = new Set([...edited].flatMap(testsFor));
		edited.clear();
		if (tests.size === 0) return;

		const failures: string[] = [];
		for (const t of tests) {
			const r = runTest(t);
			if (!r.ok) failures.push(`${t}\n${r.output.split("\n").slice(-25).join("\n")}`);
		}
		if (failures.length === 0) {
			retries = 0;
			ctx.ui.notify(`✓ ${tests.size} test file(s) passed`, "info");
			return;
		}
		ctx.ui.notify(`✗ tests failed in ${failures.length} file(s)`, "warning");
		if (retries >= MAX_RETRIES) return;
		retries++;
		pi.sendUserMessage(`Tests failed after your edits. Fix them:\n\n${failures.join("\n\n")}`, { deliverAs: "followUp" });
	});
}
