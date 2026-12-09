/**
 * cmd-opt — bash tool-call guard
 *
 *  1. `tool_call` interceptor — every agent bash command is linted first:
 *       - BLOCK   destructive / expensive commands (rm -rf /, find /, fork bombs)
 *       - REWRITE provably-safe wins (which → command -v, cat f | head -N → sed)
 *     Hint-severity rules are advisory only and are not injected.
 *  2. `tool_result` capper — oversized bash output is kept as head + tail so
 *     trailing errors survive.
 *
 * Test: node test-cmd-opt.ts (from ~/.pi/agent).
 */

import {
	isBashToolResult,
	isToolCallEventType,
	type ExtensionAPI,
} from "@earendil-works/pi-coding-agent";
import { lint, applyRewrites } from "./lint.js";
import { capText, RESULT_KEEP_HEAD, RESULT_KEEP_TAIL } from "./capper.js";

export default function (pi: ExtensionAPI) {
	// ── interceptor: lint every agent bash call ──
	pi.on("tool_call", (event) => {
		if (!isToolCallEventType("bash", event)) return;

		const cmd = event.input.command;
		if (!cmd.trim()) return;

		const flags = lint(cmd);
		const block = flags.find((f) => f.severity === "block");
		if (block) {
			return { block: true, reason: `[cmd-opt] ${block.message}` };
		}

		const { cmd: rewritten } = applyRewrites(cmd);
		if (rewritten !== cmd) event.input.command = rewritten;
	});

	// ── capper: keep head + tail of oversized bash output ──
	pi.on("tool_result", (event) => {
		if (!isBashToolResult(event)) return;
		const content = event.content;
		if (!Array.isArray(content)) return;

		let mutated = false;
		const capped = content.map((block): (typeof content)[number] => {
			if (!block || typeof block !== "object") return block;
			if (block.type === "text" && typeof block.text === "string") {
				const cut = capText(block.text, RESULT_KEEP_HEAD, RESULT_KEEP_TAIL);
				if (cut !== block.text) {
					mutated = true;
					return { type: "text", text: cut };
				}
			}
			return block;
		});

		if (mutated) {
			return { content: capped };
		}
	});
}
