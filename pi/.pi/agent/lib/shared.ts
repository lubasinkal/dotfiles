/**
 * Shared helpers for the token-saving tool suite.
 *
 * Import from individual tool files — this is not an extension itself.
 */

import { execSync, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

export const DEFAULT_CAP = 8_192;

export const IGNORES = [
	"!**/node_modules/**",
	"!**/.git/**",
	"!**/.next/**",
	"!**/dist/**",
	"!**/build/**",
	"!**/coverage/**",
	"!**/vendor/**",
	"!**/target/**",
	"!**/.venv/**",
	"!**/.cache/**",
];

/** Shell-safe single quoting. String() so a stray non-string cannot throw. */
export function q(s: string): string {
	return "'" + String(s).replace(/'/g, `'\\''`) + "'";
}

/**
 * Environment for spawned processes with pi's bundled bin dir
 * (`~/.pi/agent/bin`: fd, rg, pi) prepended to PATH.
 *
 * pi's own bash tool prepends that dir, but the pi process's inherited
 * PATH does not include it — so raw child_process calls would fail with
 * ENOENT even though `fd`/`rg` work in bash. Use this for every spawn.
 */
export function piEnv(): NodeJS.ProcessEnv {
	const root = process.env.PI_MANAGED_INSTALL_ROOT;
	const binDir = root
		? path.resolve(root, "..", "bin")
		: path.join(os.homedir(), ".pi", "agent", "bin");
	const cur = process.env.PATH ?? "";
	if (cur.split(path.delimiter).includes(binDir)) return process.env;
	return { ...process.env, PATH: `${binDir}${path.delimiter}${cur}` };
}

let bashCache: string | undefined;

/**
 * Bash for commands that need POSIX shell syntax. On Windows that is Git for
 * Windows' bash, found from `git.exe` on PATH or the default install folders.
 * System32's bash.exe is the WSL launcher, so it is never used.
 */
export function bashShell(): string {
	// Resolved through PATH: /bin/bash is missing on some systems (NixOS, for example).
	if (process.platform !== "win32") return "bash";
	if (bashCache) return bashCache;
	const candidates: string[] = [];
	try {
		const gitExes = execSync("where git.exe", { encoding: "utf8", timeout: 5000, stdio: ["ignore", "pipe", "ignore"] });
		for (const line of gitExes.split(/\r?\n/)) {
			const exe = line.trim();
			if (exe) candidates.push(path.join(path.dirname(path.dirname(exe)), "bin", "bash.exe"));
		}
	} catch {
		// git not on PATH; try the default install folders below
	}
	const programs = [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Programs")];
	for (const base of programs) {
		if (base) candidates.push(path.join(base, "Git", "bin", "bash.exe"));
	}
	bashCache = candidates.find((p) => fs.existsSync(p)) ?? "bash";
	return bashCache;
}

/** Path as bash should receive it: forward slashes on Windows. */
export function toBashPath(p: string): string {
	return process.platform === "win32" ? p.replace(/\\/g, "/") : p;
}

/** Truncate a string to maxBytes (UTF-8 safe). */
export function truncate(s: string, maxBytes: number): string {
	const b = Buffer.from(s, "utf8");
	if (b.length <= maxBytes) return s;
	const cut = b.subarray(0, maxBytes);
	// Avoid cutting a multi-byte char
	let str = cut.toString("utf8");
	const full = s.slice(0, str.length);
	if (full !== str) str = str.slice(0, -1);
	return str + "…";
}

/**
 * Synchronous shell exec — returns stdout as string.
 * On error, returns stderr + exit code as a visible string (never throws).
 */
export function run(
	cmd: string,
	cwd: string,
	timeoutMs = 10_000,
	maxBytes = DEFAULT_CAP,
): string {
	try {
		const raw = execSync(cmd, {
			cwd,
			encoding: "utf8",
			timeout: timeoutMs,
			maxBuffer: 64 * 1024 * 1024,
			shell: bashShell(),
			env: piEnv(),
		});
		return truncate(raw, maxBytes);
	} catch (err: any) {
		const stderr = err?.stderr?.toString?.() ?? "";
		// No status means the shell/spawn itself failed (missing cwd, no such
		// binary) — say so, instead of letting callers read it as "no matches".
		const code = err?.status ?? "spawn";
		const noStatus = err?.status === undefined || err?.status === null;
		const why = noStatus ? `${err?.code ?? "error"}: ${err?.message ?? "spawn failed"}` : stderr;
		return `[exit ${code}] ${truncate(why, maxBytes)}`;
	}
}

/**
 * Async shell exec — returns { code, out }.
 * Resolves when the process exits; never rejects.
 */
export function runAsync(
	bin: string,
	args: string[],
	cwd: string,
	timeoutMs = 30_000,
): Promise<{ code: number; out: string }> {
	return new Promise((resolve) => {
		let out = "";
		let finished = false;
		const finish = (code: number, extra = "") => {
			if (finished) return;
			finished = true;
			resolve({ code, out: out + extra });
		};
		const child = spawn(bin, args, {
			cwd,
			stdio: ["ignore", "pipe", "pipe"],
			shell: true,
			timeout: timeoutMs,
			env: piEnv(),
		});
		child.stdout.on("data", (d: Buffer) => {
			out += d.toString();
			if (out.length > 8_000_000) {
				child.kill("SIGKILL");
				finish(-2, "\n[output capped]");
			}
		});
		child.stderr.on("data", (d: Buffer) => {
			out += d.toString();
			if (out.length > 8_000_000) {
				child.kill("SIGKILL");
				finish(-2, "\n[output capped]");
			}
		});
		child.on("close", (code) => finish(code ?? 0));
		child.on("error", (e) => finish(-1, `\n[spawn error] ${e.message}`));
	});
}

/** Return the git root of `cwd`, or null if not inside a repo. */
export function gitRoot(cwd: string): string | null {
	try {
		const out = execSync("git rev-parse --show-toplevel", { cwd, encoding: "utf8", timeout: 5000 }).trim();
		return out || null;
	} catch {
		return null;
	}
}

/** Find a binary in local node_modules/.bin, then fall back to `which`. */
export function findBin(cwd: string, name: string): string | null {
	const local = path.join(cwd, "node_modules", ".bin", name);
	const shims = process.platform === "win32" ? [`${local}.cmd`, local] : [local];
	const found = shims.find((p) => fs.existsSync(p));
	if (found) return found;
	try {
		const out = execSync(`command -v ${name}`, { cwd, encoding: "utf8", timeout: 3000, env: piEnv(), shell: bashShell() }).trim();
		return out || null;
	} catch {
		return null;
	}
}

/** Standard tool result wrapper. */
export function textResult(text: string) {
	return { content: [{ type: "text" as const, text }], details: {} };
}

const TS_JS_MARKERS = ["package.json", "tsconfig.json", "tsconfig.app.json", "tsconfig.node.json", "jsconfig.json"];

/** True if cwd or its git root looks like a TypeScript/JavaScript project. */
export function isTsJsProject(cwd: string): boolean {
	for (const dir of new Set([cwd, gitRoot(cwd)].filter((d): d is string => !!d))) {
		if (TS_JS_MARKERS.some((m) => fs.existsSync(path.join(dir, m)))) return true;
	}
	return false;
}

// No-op default so Pi's auto-discovery doesn't reject this module.
export default function() {}
