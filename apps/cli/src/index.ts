#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Command } from "commander";
import { CHECK_TYPES, createWebsiteSchema, runCheckSchema, type CheckType } from "@flowcheck/shared";

interface CliConfig {
  url: string;
  apiKey: string;
  orgId?: string;
}
interface OrgOptions {
  org?: string;
}
const configPath = path.join(os.homedir(), ".config", "flowcheck", "config.json");

function readConfig(): Partial<CliConfig> {
  try {
    return JSON.parse(fs.readFileSync(configPath, "utf8")) as Partial<CliConfig>;
  } catch {
    return {};
  }
}
function writeConfig(config: CliConfig): void {
  fs.mkdirSync(path.dirname(configPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), { mode: 0o600 });
}
function currentConfig(): CliConfig {
  const saved = readConfig();
  const apiKey = process.env.FLOWCHECK_API_KEY ?? saved.apiKey;
  const url = process.env.FLOWCHECK_API_URL ?? saved.url;
  if (!url || !apiKey)
    throw new Error(
      "Not authenticated. Run `flowcheck login --url https://api.example.com --api-key fc_...` or set FLOWCHECK_API_KEY and FLOWCHECK_API_URL.",
    );
  return { url: url.replace(/\/$/, ""), apiKey, orgId: saved.orgId };
}
async function request<T = any>(
  pathName: string,
  options: { method?: string; body?: unknown } = {},
): Promise<T> {
  const config = currentConfig();
  const response = await fetch(`${config.url}${pathName}`, {
    method: options.method ?? "GET",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(30_000),
  });
  const text = await response.text();
  let data: any;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { message: text };
  }
  if (!response.ok) throw new Error(data?.error?.message ?? `FlowCheck API returned HTTP ${response.status}`);
  return data as T;
}
function resolveOrg(options: OrgOptions): string {
  const orgId = options.org ?? readConfig().orgId;
  if (!orgId)
    throw new Error(
      "Organization is required. Pass --org <org-id> or save it with `flowcheck login --org <org-id>`.",
    );
  return orgId;
}
function print(value: unknown): void {
  console.log(JSON.stringify(value, null, 2));
}
function withOrg(command: Command): Command {
  return command.option("--org <org-id>", "organization ID");
}

const program = new Command();
program
  .name("flowcheck")
  .description("FlowCheck website monitoring and browser testing CLI")
  .version("0.1.0");

program
  .command("login")
  .description("Save an organization-scoped API key (stored with user-only permissions)")
  .requiredOption("--url <url>", "FlowCheck API base URL")
  .option("--api-key <key>", "API key; defaults to FLOWCHECK_API_KEY")
  .option("--org <org-id>", "default organization ID")
  .action((options: { url: string; apiKey?: string; org?: string }) => {
    const apiKey = options.apiKey ?? process.env.FLOWCHECK_API_KEY;
    if (!apiKey) throw new Error("Provide --api-key or FLOWCHECK_API_KEY");
    writeConfig({ url: options.url.replace(/\/$/, ""), apiKey, orgId: options.org });
    console.log(`Saved FlowCheck configuration at ${configPath}`);
  });

const websites = program.command("websites").description("Manage websites");
withOrg(websites.command("list")).action(async (options: OrgOptions) =>
  print(await request(`/api/organizations/${resolveOrg(options)}/websites?pageSize=100`)),
);
withOrg(websites.command("add"))
  .requiredOption("--name <name>", "website name")
  .requiredOption("--url <url>", "HTTP or HTTPS target URL")
  .option("--environment <environment>", "production, staging, development, or test", "production")
  .action(async (options: { name: string; url: string; environment: string } & OrgOptions) => {
    const orgId = resolveOrg(options);
    const input = createWebsiteSchema.parse({
      name: options.name,
      url: options.url,
      environment: options.environment,
    });
    print(await request(`/api/organizations/${orgId}/websites`, { method: "POST", body: input }));
  });

withOrg(program.command("run").description("Queue a website check"))
  .requiredOption("--website <website-id>", "website ID")
  .option("--type <type>", `check type: ${CHECK_TYPES.join(", ")}`, "http")
  .option("--config <json>", "JSON check configuration", "{}")
  .option("--journey <journey-id>", "journey ID (required for journey checks)")
  .action(
    async (options: { website: string; type: string; config: string; journey?: string } & OrgOptions) => {
      const orgId = resolveOrg(options);
      if (!CHECK_TYPES.includes(options.type as CheckType))
        throw new Error(`Unknown check type: ${options.type}`);
      if (options.type === "journey") {
        if (!options.journey) throw new Error("Journey checks require --journey <journey-id>");
        print(
          await request(
            `/api/organizations/${orgId}/websites/${options.website}/journeys/${options.journey}/run`,
            { method: "POST", body: {} },
          ),
        );
        return;
      }
      const input = runCheckSchema.parse({ type: options.type, config: JSON.parse(options.config) });
      print(
        await request(`/api/organizations/${orgId}/websites/${options.website}/checks/run`, {
          method: "POST",
          body: input,
        }),
      );
    },
  );

const executions = program.command("executions").description("Inspect executions");
withOrg(executions.command("list"))
  .option("--website <website-id>", "filter by website")
  .action(async (options: OrgOptions & { website?: string }) => {
    const orgId = resolveOrg(options);
    const query = new URLSearchParams({ pageSize: "100" });
    if (options.website) query.set("websiteId", options.website);
    print(await request(`/api/organizations/${orgId}/executions?${query}`));
  });
executions
  .command("get")
  .requiredOption("--execution <execution-id>", "execution ID")
  .action(async (options: { execution: string }) =>
    print(await request(`/api/executions/${options.execution}`)),
  );

const journeys = program.command("journeys").description("Run saved browser journeys");
withOrg(journeys.command("run"))
  .requiredOption("--website <website-id>", "website ID")
  .requiredOption("--journey <journey-id>", "journey ID")
  .action(async (options: { website: string; journey: string } & OrgOptions) => {
    const orgId = resolveOrg(options);
    print(
      await request(
        `/api/organizations/${orgId}/websites/${options.website}/journeys/${options.journey}/run`,
        { method: "POST", body: {} },
      ),
    );
  });

program
  .command("config")
  .description("Show non-secret CLI settings")
  .action(() => {
    const saved = readConfig();
    print({
      url: saved.url ?? null,
      orgId: saved.orgId ?? null,
      configPath,
      apiKeyConfigured: Boolean(saved.apiKey),
    });
  });

program.parseAsync(process.argv).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
