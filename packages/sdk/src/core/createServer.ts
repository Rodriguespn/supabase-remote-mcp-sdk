import { McpServer } from "mcp-lite";

export type CreateServerOptions = {
  name: string;
  version: string;
  schemaAdapter?: (schema: unknown) => unknown;
};

/**
 * Tiny helper over mcp-lite to create a server with an optional schema adapter.
 * Keep it minimal so users can add tools/resources/prompts directly via mcp-lite API.
 */
export function createServer(options: CreateServerOptions): McpServer {
  const { name, version, schemaAdapter } = options;
  return new McpServer({ name, version, schemaAdapter });
}
// Note: If using Zod, pass a schemaAdapter that converts to JSON Schema.
// Example (Zod v4): schemaAdapter: (schema) => z.toJSONSchema(schema as z.ZodType)
