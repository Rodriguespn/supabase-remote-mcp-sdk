// Follow this setup guide to integrate the Deno language server with your editor:
// https://deno.land/manual/getting_started/setup_your_environment
// This enables autocomplete, go to definition, etc.

/// <reference types="https://esm.sh/@supabase/functions-js/src/edge-runtime.d.ts" />

import { Hono } from "hono";
import { StreamableHttpTransport } from "mcp-lite";
import server from "./server.ts";

// Create HTTP transport and bind the user's MCP server
const transport = new StreamableHttpTransport();
const httpHandler = transport.bind(server);

// Root Hono app, mount the MCP sub-app at /mcp-example
const app = new Hono();
const mcpApp = new Hono();

mcpApp.get("/", (c) =>
  c.json({
    message: "MCP Server on Supabase Edge Functions",
    endpoints: { mcp: "/mcp", health: "/health" },
  }),
);

mcpApp.get("/health", (c) =>
  c.json({ status: "ok", server: "mcp-example", timestamp: new Date().toISOString() }),
);

mcpApp.all("/mcp", async (c) => {
  const response = await httpHandler(c.req.raw);
  return response;
});

app.route("/mcp-example", mcpApp);
export default app;
