/**
 * checkpoint — snapshot the working tree before the agent's first mutating
 * tool call of a run, and `/undo` to restore it.
 *
 * Snapshots are commits under refs/pi-checkpoints/ built with a throwaway
 * index, so the real index, branches and stash are never touched. Untracked
 * (non-ignored) files are included. Restoring also deletes files the agent
 * added since. The newest KEEP checkpoints are retained.
 *
 * Bypass: PI_CHECKPOINT=off.
 */

import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { piEnv } from "../../lib/shared.js";

const REF_PREFIX = "refs/pi-checkpoints/";
const KEEP = 20;
const MUTATING = new Set(["edit", "write", "bash"]);

function git(cwd: string, args: string[], extraEnv: Record<string, string> = {}): string {
	return execFileSync("git", args, {
		cwd,
		encoding: "utf8",
		timeout: 15_000,
		stdio: ["ignore", "pipe", "pipe"],
		env: {
			...piEnv(),
			GIT_AUTHOR_NAME: "pi",
			GIT_AUTHOR_EMAIL: "pi@local",
			GIT_COMMITTER_NAME: "pi",
			GIT_COMMITTER_EMAIL: "pi@local",
			...extraEnv,
		},
	}).trim();
}

/** Tree of the current working directory, via a temp index. */
function snapshotTree(cwd: string): string {
	const dir = mkdtempSync(join(tmpdir(), "pi-cp-"));
	try {
		const env = { GIT_INDEX_FILE: join(dir, "index") };
		git(cwd, ["add", "-A", "--", ":/"], env);
		return git(cwd, ["write-tree"], env);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

export function createCheckpoint(cwd: string, label: string): string | undefined {
	try {
		git(cwd, ["rev-parse", "--show-toplevel"]);
		const tree = snapshotTree(cwd);
		const commit = git(cwd, ["commit-tree", tree, "-m", label]);
		git(cwd, ["update-ref", `${REF_PREFIX}${Date.now()}-${commit.slice(0, 7)}`, commit]);
		prune(cwd);
		return commit;
	} catch {
		return undefined; // not a git repo, or git unavailable
	}
}

function refs(cwd: string): string[] {
	const out = git(cwd, ["for-each-ref", "--sort=-refname", "--format=%(refname)", REF_PREFIX]);
	return out ? out.split("\n") : [];
}

function prune(cwd: string) {
	for (const ref of refs(cwd).slice(KEEP)) git(cwd, ["update-ref", "-d", ref]);
}

/** Restore the newest checkpoint; returns a summary or throws. */
export function restoreLatest(cwd: string): string {
	const [ref] = refs(cwd);
	if (!ref) throw new Error("no checkpoints");
	const top = git(cwd, ["rev-parse", "--show-toplevel"]);
	const now = snapshotTree(cwd);
	const added = git(top, ["diff-tree", "-r", "--name-only", "--diff-filter=A", "--no-renames", ref, now])
		.split("\n")
		.filter(Boolean);
	const dir = mkdtempSync(join(tmpdir(), "pi-cp-"));
	try {
		const env = { GIT_INDEX_FILE: join(dir, "index") };
		git(top, ["read-tree", ref], env);
		git(top, ["checkout-index", "-a", "-f"], env);
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
	for (const f of added) rmSync(join(top, f), { force: true });
	git(cwd, ["update-ref", "-d", ref]);
	return `restored ${ref.slice(REF_PREFIX.length)}; removed ${added.length} added file(s)`;
}

export default function (pi: ExtensionAPI) {
	let taken = false;

	pi.on("agent_start", async () => {
		taken = false;
	});

	pi.on("tool_call", async (event, ctx) => {
		if (process.env.PI_CHECKPOINT === "off" || taken || !MUTATING.has(event.toolName)) return;
		taken = true;
		createCheckpoint(ctx.cwd, `pi checkpoint before ${event.toolName}`);
	});

	pi.registerCommand("undo", {
		description: "Restore the working tree to the last pre-edit checkpoint",
		handler: async (_args, ctx) => {
			try {
				ctx.ui.notify(`undo: ${restoreLatest(ctx.cwd)}`, "info");
			} catch (err) {
				ctx.ui.notify(`undo failed: ${(err as Error).message.split("\n")[0]}`, "error");
			}
		},
	});
}
