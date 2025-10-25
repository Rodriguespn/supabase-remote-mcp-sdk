import { describe, it, expect } from "vitest";
import { createServer } from "../src/core/createServer.js";
import { StreamableHttpTransport } from "mcp-lite";

async function rpc(handler: (req: Request) => Promise<Response>, body: unknown) {
  const res = await handler(new Request("http://localhost/mcp", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }));
  return await res.json();
}

describe("createServer", () => {
  it("registers a tool and responds to tools/list and tools/call", async () => {
    const mcp = createServer({ name: "test", version: "1.0.0" });

    mcp.tool("echo", {
      description: "Echo a message",
      inputSchema: {
        type: "object",
        properties: { message: { type: "string" } },
        required: ["message"],
      },
      handler: (args: { message: string }) => ({
        content: [{ type: "text", text: args.message }],
      }),
    });

    const transport = new StreamableHttpTransport();
    const handler = transport.bind(mcp);

    const listResp = await rpc(handler, {
      jsonrpc: "2.0",
      method: "tools/list",
      id: 1,
    });

    expect(listResp.result?.tools?.some((t: any) => t.name === "echo")).toBe(true);

    const callResp = await rpc(handler, {
      jsonrpc: "2.0",
      method: "tools/call",
      params: { name: "echo", arguments: { message: "hi" } },
      id: 2,
    });

    expect(callResp.result?.content?.[0]?.text).toBe("hi");
  });
});
