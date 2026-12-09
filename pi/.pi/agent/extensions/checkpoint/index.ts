/**
 * checkpoint — snapshot the working tree before the agent's first mutating
 * tool call of a run, for manual recovery (git diff <ref>; see refs/pi-checkpoints/).
 *
 * Snapshots are commits under refs/pi-checkpoints/ built with a throwaway
 * index, so the real index, branches and stash are never touched. Untracked
 * (non-ignored) files are included. The newest KEEP checkpoints are retained.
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
}
