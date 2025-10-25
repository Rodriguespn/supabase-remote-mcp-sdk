import { describe, it, expect } from "vitest";
import { getFunctionLogs } from "../src/deployment/deployer.js";

describe("getFunctionLogs (dryRun)", () => {
  it("builds a supabase logs command with options", async () => {
    const { command } = await getFunctionLogs({
      functionName: "mcp-server",
      follow: true,
      since: "1h",
      dryRun: true,
    });
    expect(command).toContain("supabase functions logs --name mcp-server");
    expect(command).toContain("--follow");
    expect(command).toContain("--since 1h");
  });
});
