#!/usr/bin/env node
import pico from "picocolors";
import { generateSupabaseFunction, getFunctionLogs } from "../deployment/deployer.js";
import { initMcpProject } from "../scaffold/init.js";

function printHelp() {
  console.log(`\n${pico.cyan("supabase-mcp-remote")}\n`);
  console.log("Usage:\n  supabase-mcp-remote <command> [options]\n");
  console.log("Commands:");
  console.log("  deploy --function <name> --entry <path>   Generate function folder");
  console.log("  logs <name> [--follow] [--since <range>]  Show logs for function");
  console.log("  init --name <name> [--outDir <dir>]       Scaffold a server and function");
  console.log("  help                                       Show help\n");
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);

  if (!cmd || cmd === "help" || cmd === "-h" || cmd === "--help") {
    printHelp();
    process.exit(0);
  }

  if (cmd === "deploy") {
    const fnIdx = rest.indexOf("--function");
    const entryIdx = rest.indexOf("--entry");
    const functionName = fnIdx >= 0 ? rest[fnIdx + 1] : undefined;
    const entry = entryIdx >= 0 ? rest[entryIdx + 1] : undefined;

    if (!functionName || !entry) {
      console.error(pico.red("Missing --function or --entry"));
      process.exit(1);
    }

    const outDir = generateSupabaseFunction({ functionName, serverEntryPath: entry });
    console.log(pico.green(`Generated Supabase function at: ${outDir}`));
    console.log("\nNext:\n  1) supabase functions serve --no-verify-jwt", functionName);
    console.log("  2) supabase functions deploy --no-verify-jwt", functionName);
    return;
  }

  if (cmd === "init") {
    const nameIdx = rest.indexOf("--name");
    const outIdx = rest.indexOf("--outDir");
    const name = nameIdx >= 0 ? rest[nameIdx + 1] : undefined;
    const outDir = outIdx >= 0 ? rest[outIdx + 1] : undefined;

    if (!name) {
      console.error(pico.red("Missing --name"));
      process.exit(1);
    }

    const { serverPath, functionDir } = initMcpProject({ name, outDir, withFunction: true });
    console.log(pico.green(`Created server at: ${serverPath}`));
    if (functionDir) {
      console.log(pico.green(`Generated Supabase function at: ${functionDir}`));
      console.log("\nNext:\n  1) supabase functions serve --no-verify-jwt", name);
      console.log("  2) supabase functions deploy --no-verify-jwt", name);
    }
    return;
  }

  if (cmd === "logs") {
    const functionName = rest[0];
    if (!functionName) {
      console.error(pico.red("Usage: supabase-mcp-remote logs <function-name> [--follow] [--since 1h]"));
      process.exit(1);
    }
    const follow = rest.includes("--follow");
    const sinceIdx = rest.indexOf("--since");
    const since = sinceIdx >= 0 ? rest[sinceIdx + 1] : undefined;

    const { command } = await getFunctionLogs({ functionName, follow, since, dryRun: true });
    console.log(pico.gray("Running:"), command);
    // If you want to actually run, remove dryRun above
    return;
  }

  console.error(pico.red(`Unknown command: ${cmd}`));
  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error(pico.red("CLI error:"), err);
  process.exit(1);
});
