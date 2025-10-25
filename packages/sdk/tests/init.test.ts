import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { initMcpProject } from "../src/scaffold/init.js";

const prefix = join(tmpdir(), "sdk-init-test-");

function withTempDir(fn: (dir: string) => void) {
  const dir = mkdtempSync(prefix);
  try {
    fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("initMcpProject", () => {
  it("creates a server template and function folder with import map", () => {
    withTempDir((root) => {
      const { serverPath, functionDir } = initMcpProject({ name: "demo", projectRoot: root });
      expect(existsSync(serverPath)).toBe(true);
      expect(functionDir && existsSync(functionDir)).toBe(true);

      const server = readFileSync(serverPath, "utf-8");
      expect(server).toContain("new McpServer");
      expect(server).toContain("server.tool(\"echo\"");

      if (functionDir) {
        const deno = JSON.parse(readFileSync(join(functionDir, "deno.json"), "utf-8"));
        expect(deno.imports["mcp-lite"]).toMatch(/^npm:mcp-lite@/);
      }
    });
  });
});
