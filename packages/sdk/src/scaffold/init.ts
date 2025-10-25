import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { generateSupabaseFunction } from "../deployment/deployer.js";

export type InitOptions = {
  name: string;
  outDir?: string; // defaults to examples/<name>
  withFunction?: boolean; // also generate supabase function folder
  projectRoot?: string; // root folder
};

/**
 * Creates a minimal MCP server template and optionally generates a Supabase Edge Function.
 * Returns absolute paths to the created server file and function folder (if generated).
 */
export function initMcpProject(options: InitOptions): { serverPath: string; functionDir?: string } {
  const {
    name,
    outDir = join("examples", name),
    withFunction = true,
  } = options;

  const root = options.projectRoot ? resolve(options.projectRoot) : process.cwd();
  const absOut = resolve(root, outDir);
  if (!existsSync(absOut)) {
    mkdirSync(absOut, { recursive: true });
  }

  // Minimal server template using mcp-lite directly
  const serverTs = `import { McpServer } from "mcp-lite";

const server = new McpServer({ name: "${name}", version: "0.1.0" });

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
`;

  const serverPath = join(absOut, "server.ts");
  writeFileSync(serverPath, serverTs, "utf-8");

  let functionDir: string | undefined;
  if (withFunction) {
    functionDir = generateSupabaseFunction({
      functionName: name,
      serverEntryPath: serverPath,
      projectRoot: root,
    });
  }

  return { serverPath, functionDir };
}
