import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { generateSupabaseFunction } from "../src/deployment/deployer.js";

const prefix = join(tmpdir(), "sdk-deployer-test-");

function withTempDir(fn: (dir: string) => void) {
  const dir = mkdtempSync(prefix);
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("generateSupabaseFunction", () => {
  it("copies server entry and creates index.ts and deno.json", () => {
    withTempDir((root) => {
      const userServerPath = join(root, "server-entry.ts");
      // Minimal server module: default export of McpServer
      writeFileSync(
        userServerPath,
        `import { McpServer } from "mcp-lite";\nexport default new McpServer({ name: "x", version: "1.0.0" });\n`,
      );

      const fnDir = generateSupabaseFunction({
        functionName: "mcp-server",
        serverEntryPath: userServerPath,
        projectRoot: root,
      });

      expect(existsSync(join(fnDir, "server.ts"))).toBe(true);
      expect(existsSync(join(fnDir, "index.ts"))).toBe(true);
      expect(existsSync(join(fnDir, "deno.json"))).toBe(true);

      const index = readFileSync(join(fnDir, "index.ts"), "utf-8");
      expect(index).toContain("app.route(\"/mcp-server\"");
      expect(index).toContain("mcpApp.all(\"/mcp\"");
  expect(index).toContain("InMemorySessionAdapter");
  expect(index).toContain("clientRequestAdapter");

      const deno = JSON.parse(readFileSync(join(fnDir, "deno.json"), "utf-8"));
      expect(deno.imports["hono"]).toBeTruthy();
      expect(deno.imports["mcp-lite"]).toMatch(/^npm:mcp-lite@/);
    });
  });
});
