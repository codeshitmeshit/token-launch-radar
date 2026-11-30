/**
 * Token launch radar — entrypoint.
 *
 * Reads a sealed snapshot, scores protocols that still have no recorded token
 * with the iv-comps-2 implied-value model in lib/model.ts, and writes a static
 * dashboard plus a make.fun dossier. Node.js standard library only.
 *
 * Usage:
 *   MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
 *
 * Exit codes: 0 on a complete write, 1 on a usage, snapshot, or self-check error.
 */

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import {
  assertBoardInvariants,
  buildRadar,
  factorDigest,
  MODEL_ID,
  type Snapshot,
} from "./lib/model.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const DOSSIER_FILE = "dossier.json";

type Cli = {
  input: string | null;
  help: boolean;
  unknown: string[];
};

function parseArgv(argv: string[]): Cli {
  const out: Cli = { input: null, help: false, unknown: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      out.help = true;
      continue;
    }
    if (arg === "--input" || arg === "-i") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error(`${arg} needs a path to the sealed snapshot`);
      }
      out.input = next;
      i++;
      continue;
    }
    if (arg.startsWith("--input=")) {
      out.input = arg.slice("--input=".length);
      continue;
    }
    out.unknown.push(arg);
  }
  return out;
}

function usage(): string {
  return [
    "token-launch-radar",
    "",
    "Score a sealed protocol snapshot and write a static board.",
    "",
    "  MAKEFUN_OUTPUT_DIR=<dir> node main.ts --input <snapshot.json>",
    "",
    "Options:",
    "  --input, -i   Path to the competition snapshot (required)",
    "  --help,  -h   Show this help",
    "",
    `Model ${MODEL_ID}. Output: board.json, data.js, dashboard/, screenshots/, dossier.json.`,
    "The process refuses to write a dossier if the board fails coverage, rank, farm-step, or recipe checks.",
  ].join("\n");
}

function outputDirOf(): string {
  const raw = process.env.MAKEFUN_OUTPUT_DIR;
  if (typeof raw !== "string" || raw.trim() === "") {
    throw new Error("MAKEFUN_OUTPUT_DIR must be set to the directory that will hold the board and dossier");
  }
  return resolve(raw.trim());
}

function log(msg: string): void {
  process.stdout.write(`[radar] ${msg}\n`);
}

function fail(msg: string): never {
  process.stderr.write(`[radar] error: ${msg}\n`);
  process.exit(1);
}

function readSnapshot(path: string): Snapshot {
  if (!existsSync(path)) {
    throw new Error(`snapshot not found: ${path}`);
  }
  const raw = readFileSync(path, "utf8");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    const why = err instanceof Error ? err.message : String(err);
    throw new Error(`snapshot is not JSON: ${why}`);
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("snapshot root must be an object");
  }
  const snap = parsed as Snapshot;
  if (!Array.isArray(snap.protocols)) {
    throw new Error("snapshot.protocols must be an array");
  }
  if (snap.protocols.length === 0) {
    throw new Error("snapshot.protocols is empty");
  }
  return snap;
}

function money(n: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

function writeJson(path: string, value: unknown): void {
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n", "utf8");
}

function writeDataJs(path: string, payload: unknown): void {
  const body = `window.TOKEN_RADAR = ${JSON.stringify(payload)};\n`;
  writeFileSync(path, body, "utf8");
}

function copyStaticTree(outDir: string): void {
  const dashboardSrc = join(HERE, "dashboard");
  const shotsSrc = join(HERE, "screenshots");
  if (!existsSync(dashboardSrc)) {
    throw new Error(`dashboard/ is missing next to main.ts at ${dashboardSrc}`);
  }
  if (!existsSync(shotsSrc)) {
    throw new Error(`screenshots/ is missing next to main.ts at ${shotsSrc}`);
  }
  const dashboardDst = join(outDir, "dashboard");
  const shotsDst = join(outDir, "screenshots");
  rmSync(dashboardDst, { recursive: true, force: true });
  rmSync(shotsDst, { recursive: true, force: true });
  cpSync(dashboardSrc, dashboardDst, { recursive: true });
  cpSync(shotsSrc, shotsDst, { recursive: true });
}

function printTop(rows: { rank: number; name: string; slug: string; implied_value_usd: number; tvl_usd: number }[], n = 8): void {
  log(`top ${Math.min(n, rows.length)} by implied value:`);
  for (const row of rows.slice(0, n)) {
    log(
      `  #${row.rank}  ${row.name} (${row.slug})  implied ${money(row.implied_value_usd)}  tvl ${money(row.tvl_usd)}`,
    );
  }
}

function printDigest(rows: { factors: Parameters<typeof factorDigest>[0][number]["factors"] }[]): void {
  const digest = factorDigest(rows as Parameters<typeof factorDigest>[0]);
  log("factor digest (min / median / max):");
  for (const [key, stat] of Object.entries(digest)) {
    log(`  ${key.padEnd(20)} ${stat.min.toFixed(4)} / ${stat.median.toFixed(4)} / ${stat.max.toFixed(4)}`);
  }
}

function main(): void {
  let cli: Cli;
  try {
    cli = parseArgv(process.argv.slice(2));
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
  if (cli.help) {
    process.stdout.write(usage() + "\n");
    process.exit(0);
  }
  if (cli.unknown.length) {
    fail(`unknown argument(s): ${cli.unknown.join(", ")}\n\n${usage()}`);
  }
  if (!cli.input) {
    fail(`--input is required\n\n${usage()}`);
  }

  const inputPath = resolve(cli.input);
  const outDir = outputDirOf();
  mkdirSync(outDir, { recursive: true });

  log(`model ${MODEL_ID}`);
  log(`snapshot ${inputPath}`);
  log(`output ${outDir}`);

  const snapshot = readSnapshot(inputPath);
  const watchlist = Array.isArray(snapshot.watchlist) ? snapshot.watchlist : [];
  log(`protocols ${snapshot.protocols.length}, watchlist ${watchlist.length}, as_of ${snapshot.as_of ?? "unknown"}`);

  const radar = buildRadar(snapshot);
  const problems = assertBoardInvariants(radar, watchlist);
  if (problems.length) {
    fail(`board failed self-check:\n  - ${problems.join("\n  - ")}`);
  }

  const generatedAt = new Date().toISOString();
  const board = {
    model_id: radar.model_id,
    as_of: radar.as_of,
    generated_at: generatedAt,
    floor_usd: radar.floor_usd,
    rows: radar.rows,
    summary: radar.summary,
  };
  const dataPayload = {
    model_id: radar.model_id,
    as_of: radar.as_of,
    generated_at: generatedAt,
    floor_usd: radar.floor_usd,
    rows: radar.rows,
    live_comps: radar.live_comps,
    summary: radar.summary,
  };

  writeJson(join(outDir, "board.json"), board);
  writeDataJs(join(outDir, "data.js"), dataPayload);
  copyStaticTree(outDir);

  const dossier = buildDossier(outDir, { text_max_bytes: TEXT_MAX_BYTES });
  writeFileSync(join(outDir, DOSSIER_FILE), dossier);

  log(
    `board ${radar.rows.length} rows (${radar.summary.watchlist_on_board} watchlist, ${radar.summary.extended} extended)`,
  );
  log(`live comps ${radar.summary.live_comp_count}`);
  log(`dossier ${dossier.byteLength} bytes`);
  printDigest(radar.rows);
  printTop(radar.rows);
}

main();
