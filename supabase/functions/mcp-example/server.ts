import { McpServer, StreamableHttpTransport } from "mcp-lite";

// Minimal server with a single echo tool. This file is used by the CLI deploy step.
const server = new McpServer({ name: "basic-tools-example", version: "1.0.0" });

server.tool("echo", {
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

export default server;
