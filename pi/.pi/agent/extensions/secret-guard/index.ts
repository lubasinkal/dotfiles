/**
 * secret-guard — keep credentials out of the model's context.
 *
 *  1. tool_call: block read/edit/write/bash that touch credential files
 *     (auth.json, mcp-auth.json, .env*, private keys, ~/.ssh, ~/.aws).
 *  2. tool_result: redact token-shaped strings from any text output.
 *
 * Bypass: PI_SECRET_GUARD=off.
 */

import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const PROTECTED: RegExp[] = [
	/(^|[\\/])(mcp-)?auth\.json$/,
	/(^|[\\/])\.env(\.(?!example$|sample$|template$)[^\\/]*)?$/,
	/\.(pem|p12|pfx|keystore)$/i,
	/(^|[\\/])id_(rsa|dsa|ecdsa|ed25519)$/,
	/(^|[\\/])\.(ssh|aws|gnupg)[\\/]/,
];

/** Same shapes as git-guard, global so every occurrence is replaced. */
const SECRETS: RegExp[] = [
	/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
	/\bAKIA[0-9A-Z]{16}\b/g,
	/\bgh[pousr]_[A-Za-z0-9]{36,}/g,
	/\bxox[abprs]-[A-Za-z0-9-]{10,}/g,
	/\bsk-ant-[A-Za-z0-9_-]{20,}/g,
	/\bsk-[A-Za-z0-9]{32,}\b/g,
	/\bAIza[0-9A-Za-z_-]{35}\b/g,
];

export function isProtectedPath(p: string): boolean {
	return PROTECTED.some((re) => re.test(p));
}

export function bashTouchesProtected(command: string): boolean {
	return command
		.split(/[\s"'=<>|;&()]+/)
		.filter(Boolean)
		.some(isProtectedPath);
}

export function redact(text: string): string {
	return SECRETS.reduce((t, re) => t.replace(re, "[REDACTED]"), text);
}

export default function (pi: ExtensionAPI) {
	const off = () => process.env.PI_SECRET_GUARD === "off";

	pi.on("tool_call", async (event) => {
		if (off()) return;
		const input = event.input as { path?: string; file_path?: string; command?: string };
		const target = input.path ?? input.file_path;
		if (["read", "edit", "write"].includes(event.toolName) && target && isProtectedPath(target)) {
			return { block: true, reason: `secret-guard: ${target} holds credentials and is off limits` };
		}
		if (event.toolName === "bash" && input.command && bashTouchesProtected(input.command)) {
			return { block: true, reason: "secret-guard: command touches a credential file" };
		}
	});

	pi.on("tool_result", async (event) => {
		if (off() || !Array.isArray(event.content)) return;
		let changed = false;
		const content = event.content.map((block) => {
			if (block?.type !== "text" || typeof block.text !== "string") return block;
			const text = redact(block.text);
			if (text === block.text) return block;
			changed = true;
			return { ...block, text };
		});
		if (changed) return { content };
	});
}
