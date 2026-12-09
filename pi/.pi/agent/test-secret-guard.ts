// Test harness for secret-guard — mock pi API.
// Run: node test-secret-guard.ts
import "./test-hooks.ts";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

let pass = 0, fail = 0;
function ok(name: string, cond: boolean, extra = "") {
	if (cond) pass++; else { fail++; console.log(`✗ ${name} ${extra}`); }
}

const handlers: Record<string, ((...a: any[]) => any)[]> = {};
const mod = await import(pathToFileURL(join(process.cwd(), "extensions", "secret-guard", "index.ts")).href);
mod.default({ registerTool() {}, registerCommand() {}, on(e: string, h: any) { (handlers[e] ||= []).push(h); } });

const call = async (toolName: string, input: any) => {
	for (const h of handlers.tool_call) { const r = await h({ toolName, input }, {}); if (r) return r; }
};
const result = async (text: string) => {
	for (const h of handlers.tool_result) { const r = await h({ toolName: "bash", content: [{ type: "text", text }] }, {}); if (r) return r.content[0].text as string; }
	return text;
};

ok("read auth.json blocked", (await call("read", { path: "/home/u/.pi/agent/auth.json" }))?.block === true);
ok("read mcp-auth.json blocked", (await call("read", { path: "mcp-auth.json" }))?.block === true);
ok("write .env blocked", (await call("write", { path: "app/.env" }))?.block === true);
ok(".env.local blocked", (await call("read", { path: ".env.local" }))?.block === true);
ok(".env.example allowed", !(await call("read", { path: ".env.example" })));
ok("ssh key blocked", (await call("read", { path: "/home/u/.ssh/id_ed25519" }))?.block === true);
ok("pem blocked", (await call("read", { path: "server.pem" }))?.block === true);
ok("normal file allowed", !(await call("read", { path: "src/index.ts" })));
ok("mcp.json allowed", !(await call("read", { path: "mcp.json" })));
ok("bash cat auth.json blocked", (await call("bash", { command: "cat ~/.pi/agent/auth.json" }))?.block === true);
ok("bash cat .env blocked", (await call("bash", { command: "cat .env | head" }))?.block === true);
ok("bash ls allowed", !(await call("bash", { command: "ls -la" })));

const ghp = "ghp_" + "a".repeat(36);
const out = await result(`token=${ghp} AKIAABCDEFGHIJKLMNOP end`);
ok("github token redacted", !out.includes(ghp) && out.includes("[REDACTED]"), out);
ok("aws key redacted", !out.includes("AKIAABCDEFGHIJKLMNOP"), out);
ok("surrounding text kept", out.startsWith("token=") && out.endsWith(" end"), out);
const pk = await result("x\n-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----\ny");
ok("private key block redacted", !pk.includes("abc") && pk.startsWith("x") && pk.endsWith("y"), pk);
ok("clean output untouched", (await result("hello world")) === "hello world");

process.env.PI_SECRET_GUARD = "off";
ok("bypass allows read", !(await call("read", { path: "auth.json" })));
ok("bypass skips redaction", (await result(ghp)) === ghp);
delete process.env.PI_SECRET_GUARD;

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
