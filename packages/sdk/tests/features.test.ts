import { describe, it, expect } from "vitest";
import { createServer } from "../src/core/createServer.js";
import { StreamableHttpTransport, InMemorySessionAdapter, type ClientRequestAdapter } from "mcp-lite";

async function rpc(
  handler: (req: Request) => Promise<Response>,
  body: unknown,
  headers?: Record<string, string>,
): Promise<{ json: any; headers: Headers }> {
  const res = await handler(
    new Request("http://localhost/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", ...(headers || {}) },
      body: JSON.stringify(body),
    }),
  );
  const text = await res.text();
  let json: any;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { json, headers: res.headers };
}

// A simple adapter that auto-resolves any client request with a provided payload factory
class AutoResolveAdapter implements ClientRequestAdapter {
  constructor(private resultFactory: (id: string | number) => unknown) {}
  createPending(_sessionId: string | undefined, requestId: string | number) {
    const promise = new Promise((resolve) => {
      // Resolve on next tick with a JSON-RPC response envelope
      queueMicrotask(() => {
        resolve({ jsonrpc: "2.0", id: requestId, result: this.resultFactory(requestId) });
      });
    });
    return { promise };
  }
  resolvePending() { return true; }
  rejectPending() { return true; }
}

describe("MCP features: resources, prompts, elicitation", () => {
  it("lists and reads resources; lists and gets prompts; handles elicitation", async () => {
    const mcp = createServer({ name: "features", version: "1.0.0" });

    // Resource: static mem://hello
    mcp.resource("mem://hello", { description: "hello text", mimeType: "text/plain" }, async (uri: URL) => ({
      contents: [{ uri: uri.href, type: "text", text: "hello" }],
    }));

    // Prompt: greet
    mcp.prompt("greet", {
      description: "Greet a person",
      handler: (args: { name?: string }) => ({
        messages: [
          { role: "user", content: { type: "text", text: `Hello${args?.name ? ", "+args.name : ""}!` } },
        ],
      }),
    });

    // Tool: askName uses elicitation to get { name }
    mcp.tool("askName", {
      description: "Ask client for a name and greet",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      handler: async (_args: unknown, ctx: any) => {
        const result = await ctx.elicit({
          message: "Please provide your name",
          schema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
        });
        const name = result.content?.name || "world";
        return { content: [{ type: "text", text: `Hello, ${name}!` }] };
      },
    });

    // Transport with auto-resolving client request adapter
    const transport = new StreamableHttpTransport({
      sessionAdapter: new InMemorySessionAdapter({ maxEventBufferSize: 100 }),
      clientRequestAdapter: new AutoResolveAdapter(() => ({ action: "accept", content: { name: "Ada" } })),
    });
    const handler = transport.bind(mcp);

    const baseHeaders = { "MCP-Protocol-Version": "2025-06-18" } as Record<string, string>;

    // initialize with elicitation capability (no session header)
    const initRes = await rpc(handler, {
      jsonrpc: "2.0",
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: { elicitation: {} },
        clientInfo: { name: "test-client", version: "0.0.0" },
      },
      id: 0,
    }, baseHeaders);
    expect(initRes.json.result?.protocolVersion).toBe("2025-06-18");
    const sessionId = initRes.headers.get("MCP-Session-Id");
    expect(sessionId).toBeTruthy();
    const headers = { ...baseHeaders, "MCP-Session-Id": String(sessionId) };

    // Open a GET SSE session stream so client requests can be delivered
    const sseRes = await handler(new Request("http://localhost/mcp", {
      method: "GET",
      headers: { Accept: "text/event-stream", ...headers },
    }));
    expect(sseRes.status).toBe(200);

    // resources/list
  const resList = await rpc(handler, { jsonrpc: "2.0", method: "resources/list", id: 1 }, headers);
  expect(resList.json.result?.resources?.some((r: any) => r.uri === "mem://hello")).toBe(true);

    // resources/read
  const resRead = await rpc(handler, { jsonrpc: "2.0", method: "resources/read", params: { uri: "mem://hello" }, id: 2 }, headers);
  expect(resRead.json.result?.contents?.[0]?.text).toBe("hello");

    // prompts/list
  const prmList = await rpc(handler, { jsonrpc: "2.0", method: "prompts/list", id: 3 }, headers);
  expect(prmList.json.result?.prompts?.some((p: any) => p.name === "greet")).toBe(true);

    // prompts/get
  const prmGet = await rpc(handler, { jsonrpc: "2.0", method: "prompts/get", params: { name: "greet", arguments: { name: "Sam" } }, id: 4 }, headers);
  const msg0 = prmGet.json.result?.messages?.[0];
    expect(msg0?.role).toBe("user");
    expect(msg0?.content?.text).toContain("Sam");

    // tools/call with elicitation
    const call = await rpc(handler, {
      jsonrpc: "2.0",
      method: "tools/call",
      params: { name: "askName", arguments: {} },
      id: 5,
    }, headers);
    expect(call.json.result?.content?.[0]?.text).toBe("Hello, Ada!");
  });
});
