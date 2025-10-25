import { mkdirSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

export type DeployOptions = {
  functionName: string; // Supabase Edge Function name
  serverEntryPath: string; // Path to user's server module (ESM) exporting default McpServer
  projectRoot?: string; // Root of the repo (defaults to process.cwd())
};

/**
 * Generates a Supabase Edge Function folder containing:
 * - server.ts: copied from serverEntryPath
 * - index.ts: Hono app that mounts /mcp and /health
 * - deno.json: imports map for Deno/Supabase
 * - (optional) README header inside index.ts as usage notes
 *
 * Note: We copy the user's server file into the function folder to keep the
 * deployment self-contained (Supabase deploys function folders in isolation).
 */
export function generateSupabaseFunction(options: DeployOptions): string {
  const { functionName, serverEntryPath } = options;
  const root = options.projectRoot ? resolve(options.projectRoot) : process.cwd();
  const fnDir = resolve(root, "supabase/functions", functionName);

  if (!existsSync(fnDir)) {
    mkdirSync(fnDir, { recursive: true });
  }

  // Copy user's server entry into function folder
  const serverDest = join(fnDir, "server.ts");
  copyFileSync(resolve(root, serverEntryPath), serverDest);

  // Write index.ts that binds the server and exposes routes
  const indexTs = `// Follow this setup guide to integrate the Deno language server with your editor:
// https://deno.land/manual/getting_started/setup_your_environment
// This enables autocomplete, go to definition, etc.

/// <reference types="https://esm.sh/@supabase/functions-js/src/edge-runtime.d.ts" />

import { Hono } from "hono";
import { StreamableHttpTransport, InMemorySessionAdapter, InMemoryClientRequestAdapter } from "mcp-lite";
import server from "./server.ts";

// Create HTTP transport and bind the user's MCP server
// Includes in-memory adapters for sessions and client-requests to enable
// features like elicitation during local development.
// Note: For production, implement distributed adapters.
const transport = new StreamableHttpTransport({
  sessionAdapter: new InMemorySessionAdapter({ maxEventBufferSize: 100 }),
  clientRequestAdapter: new InMemoryClientRequestAdapter({ defaultTimeoutMs: 30000 }),
});
const httpHandler = transport.bind(server);

// Root Hono app, mount the MCP sub-app at /${functionName}
const app = new Hono();
const mcpApp = new Hono();

mcpApp.get("/", (c) =>
  c.json({
    message: "MCP Server on Supabase Edge Functions",
    endpoints: { mcp: "/mcp", health: "/health" },
  }),
);

mcpApp.get("/health", (c) =>
  c.json({ status: "ok", server: "${functionName}", timestamp: new Date().toISOString() }),
);

mcpApp.all("/mcp", async (c) => {
  const response = await httpHandler(c.req.raw);
  return response;
});

app.route("/${functionName}", mcpApp);
export default app;
`;
  writeFileSync(join(fnDir, "index.ts"), indexTs);

  // Write minimal deno.json to help Deno resolve packages
  const denoJson = {
    imports: {
      "hono": "jsr:@hono/hono",
      // Ensure Deno can resolve npm packages used in the generated function
      // mcp-lite is required by index.ts (StreamableHttpTransport)
      "mcp-lite": "npm:mcp-lite@^0.8.0",
    },
  };
  writeFileSync(join(fnDir, "deno.json"), JSON.stringify(denoJson, null, 2) + "\n");

  return fnDir;
}

export type LogsOptions = {
  functionName: string;
  follow?: boolean;
  since?: string; // e.g. "1h", "24h"
  projectRoot?: string;
  dryRun?: boolean; // for tests: just return the command string
};

/**
 * Build (and optionally run) a Supabase CLI logs command for a specific function.
 * We don't rely on Supabase SDK here to keep the minimal surface and defer to CLI.
 */
export async function getFunctionLogs(options: LogsOptions): Promise<{ command: string; code?: number }> {
  const { functionName, follow, since, dryRun } = options;
  const args = ["functions", "logs", "--name", functionName];
  if (follow) args.push("--follow");
  if (since) args.push("--since", since);

  const command = `supabase ${args.join(" ")}`;
  if (dryRun) {
    return { command };
  }

  const { spawn } = await import("node:child_process");
  return await new Promise((resolve) => {
    const child = spawn("supabase", args, { stdio: "inherit" });
    child.on("close", (code: number | null) => resolve({ command, code: code ?? 0 }));
  });
}
