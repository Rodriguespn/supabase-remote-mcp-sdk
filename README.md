# Supabase Remote MCP SDK — Spec

## Motivation

Building and deploying Model Context Protocol (MCP) servers should be fast, type-safe, and production-ready without deep knowledge of edge runtimes or transport details. Today, developers face friction across three areas:

- Server scaffolding: wiring transports, schema validation, and MCP features (tools, resources, prompts, middleware).
- Deployment: bundling and deploying to an edge runtime (e.g., Supabase Edge Functions on Deno) with sensible defaults and repeatable workflows.
- UX: adding rich UI to MCP responses (for ChatGPT Apps and MCP-UI) is powerful but spread across multiple protocols and libraries.

This SDK aims to:

- Provide a fluent, type-safe server builder on top of mcp-lite that works seamlessly on Supabase Edge Functions.
- Offer a batteries-included CLI to init, dev, deploy, list, and view logs for a specific function: `supabase-mcp-remote logs <function-name>`.
- Make UI a first-class, optional add-on with support for both OpenAI Apps (ChatGPT widgets) and MCP-UI messaging patterns.
- Keep authentication pluggable as a separate package, so different orgs can bring their own OAuth/JWT/Supabase Auth without bloating the core.

Non-goals:

- Replacing `mcp-lite`. We build on it and surface its features ergonomically.
- Locking users into a single UI protocol. Both ChatGPT Apps and MCP-UI are supported through an optional UI package.
- Hard-coding any single auth mechanism. Auth is a separate package and optional.

Design tenets:

- Edge-first and minimal: work with Deno/Supabase Edge Functions and Hono, stick to the Fetch API.
- Type safety end-to-end: Zod (or adapters) for schema → typed handlers.
- Progressive, modular adoption: core SDK (server + deploy), optional UI, optional auth.
- Clear ergonomics: a small API surface and a CLI that “just works.”

## Project Structure

Monorepo organized as three packages plus docs/examples. The auth package is planned but not implemented yet.

```
supabase-remote-mcp-sdk/
├── packages/
│   ├── sdk/                        # @supabase-remote-mcp/sdk (core)
│   │   ├── src/
│   │   │   ├── core/
│   │   │   │   ├── server-builder.ts        # Fluent builder over mcp-lite
│   │   │   │   ├── tool-registry.ts         # Tools API
│   │   │   │   ├── resource-registry.ts     # Static & templated resources
│   │   │   │   ├── prompt-registry.ts       # Prompt templates
│   │   │   │   ├── middleware-manager.ts    # Middleware chain
│   │   │   │   └── config.ts                # SDK config types
│   │   │   ├── deployment/
│   │   │   │   ├── deployer.ts              # Orchestrates edge deploys
│   │   │   │   ├── supabase-client.ts       # Supabase CLI/API wrapper
│   │   │   │   ├── bundler.ts               # Build/bundle for Edge Functions
│   │   │   │   └── templates.ts             # Function/handler templates
│   │   │   ├── cli/
│   │   │   │   ├── commands/
│   │   │   │   │   ├── init.ts
│   │   │   │   │   ├── dev.ts
│   │   │   │   │   ├── deploy.ts
│   │   │   │   │   ├── list.ts
│   │   │   │   │   └── logs.ts              # supabase-mcp-remote logs <function-name>
│   │   │   │   └── index.ts                 # CLI entry
│   │   │   └── index.ts                     # Public exports
│   │   ├── tests/                           # Unit, integration, e2e
│   │   └── package.json
│   │
│   ├── ui/                         # @supabase-remote-mcp/ui (optional UI)
│   │   ├── src/
│   │   │   ├── chatgpt/                    # OpenAI Apps widgets
│   │   │   │   ├── hooks/                  # useWidgetProps, useWidgetState, etc.
│   │   │   │   ├── server/                 # registerChatGPTWidget(), resource wiring
│   │   │   │   └── bundler/                # Bundle React → single HTML for widgets
│   │   │   ├── mcp-ui/                     # MCP-UI protocol support
│   │   │   │   ├── messenger/              # Iframe messenger (postMessage/RPC)
│   │   │   │   ├── hooks/                  # useUIMessenger(), etc.
│   │   │   │   └── server/                 # registerMCPUIWidget() helpers
│   │   │   └── index.ts
│   │   ├── templates/              # Starter UI templates (ChatGPT/MCP-UI)
│   │   └── package.json
│   │
│   └── auth/                       # @supabase-remote-mcp/auth (future)
│       ├── src/
│       │   ├── strategies/                 # oauth, jwt, api-key, custom
│       │   ├── middleware/                 # createAuthMiddleware(), rate limiter
│       │   ├── supabase/                   # Supabase Auth helpers
│       │   └── index.ts
│       └── package.json
│
├── examples/
│   ├── basic-tools/                # Minimal tools-only example
│   ├── with-resources/             # Static + templated resources
│   ├── with-prompts/               # Prompt templates
│   ├── with-middleware/            # Logging/Auth/Rate limiting patterns
│   ├── chatgpt-widget/             # UI example (OpenAI Apps)
│   └── mcp-ui-widget/              # UI example (MCP-UI)
│
└── docs/
    ├── getting-started.md
    ├── ui/chatgpt-widgets.md
    ├── ui/mcp-ui.md
    └── authentication.md           # Placeholder for future auth package
```

Key decisions:

- Core stays lean: mcp-lite server builder + Supabase deployment + CLI.
- UI is optional: supports both ChatGPT (OpenAI Apps) and MCP-UI via separate package; inspired by fractal-mcp/sdk patterns.
- Auth is optional and separate: a future package providing middleware and strategies; the core exposes hooks to attach it.
- CLI name is stable and explicit: `supabase-mcp-remote`, including function-scoped logs via `supabase-mcp-remote logs <function-name>`.

## Basic Usage (Very Minimal)

This example shows how a developer defines a tiny MCP server with one tool using the SDK’s fluent API. It focuses on the core developer experience; no UI or auth yet.

TypeScript (server file):

```ts
import { z } from "zod";
import { SupabaseMCPServer } from "@supabase-remote-mcp/sdk";

const server = new SupabaseMCPServer({
  name: "hello-mcp",
  version: "1.0.0",
  // You can pass env or config as needed; SDK will handle edge bundling/deploy
});

server.tool("echo", {
  description: "Echo a message",
  schema: z.object({ message: z.string() }),
  handler: async (args) => ({
    content: [{ type: "text", text: args.message }],
  }),
});

// Optionally add resources or prompts:
// server.resource("file://config.json", { /* … */ }, async (uri) => ({ contents: [/* … */] }));
// server.prompt("review", { /* … */ });

export default server;
```

CLI (deploy and view logs):

```bash
# Deploy to Supabase Edge Functions (bundles automatically)
supabase-mcp-remote deploy

# View logs for a specific function (tail optional)
supabase-mcp-remote logs hello-mcp
```

What this does:

- Defines an MCP server with one tool using `mcp-lite` under the hood.
- Bundles your code for Supabase Edge Functions and deploys it behind a `/<function-name>/mcp` endpoint.
- Lets you view function-scoped logs via `supabase-mcp-remote logs <function-name>`.

Next steps (optional):

- Add UI via `@supabase-remote-mcp/ui`:
  - ChatGPT widgets: register a widget and return `structuredContent` + HTML resource.
  - MCP-UI: add an iframe messenger and hooks for interactive UIs in other clients.
- Add authentication via `@supabase-remote-mcp/auth` (future):
  - Plug in OAuth/JWT/API key middleware; access `ctx.authInfo` in handlers.
