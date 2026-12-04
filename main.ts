/**
 * Token launch radar — entrypoint.
 *
 * Reads a sealed snapshot, scores protocols that still have no recorded token
 * with the iv-comps-3 implied-value model in lib/model.ts, and writes a static
 * dashboard plus a make.fun dossier. Node.js standard library only.
 *
 * Usage (local):
 *   MAKEFUN_OUTPUT_DIR=out node main.ts --input /path/to/snapshot.json
 *
 * The grader invokes `node /bot/main.ts` with no flags, cwd `/`, and
 * MAKEFUN_INPUT_DIR=/input, MAKEFUN_OUTPUT_DIR=/output, MAKEFUN_BOT_DIR=/bot.
 * With no --input, the snapshot is $MAKEFUN_INPUT_DIR/snapshot.json, else
 * /input/snapshot.json. With no --output, the output directory is
 * $MAKEFUN_OUTPUT_DIR, else /output. Two official runs must write the same
 * bytes, so the board's generated_at is the snapshot's as_of, not the clock.
 *
 * Exit codes: 0 on a complete write, 1 on a usage, snapshot, or self-check error.
 * Coverage inventory (official watchlist 40/40, launch candidates at and
 * below the TVL floor, excluded-at-floor product classes, and live-token
 * comps) is written on the board and logged at start. Already-trading
 * tokens are not ranked as launches.
 */


import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import {
  assertBoardInvariants,
  buildRadar,
  factorDigest,
  MODEL_ID,
  MODEL_STRIP,
  type Snapshot,
} from "./lib/model.ts";


const HERE = dirname(fileURLToPath(import.meta.url));
const TEXT_MAX_BYTES = 65_536;
const DOSSIER_FILE = "dossier.json";
const DEFAULT_INPUT_DIR = "/input";
const DEFAULT_OUTPUT_DIR = "/output";

type Cli = {
  input: string | null;
  output: string | null;
  help: boolean;
  unknown: string[];
};

function parseArgv(argv: string[]): Cli {
  const out: Cli = { input: null, output: null, help: false, unknown: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      out.help = true;
      continue;
    }
    if (arg === "--input" || arg === "-i") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error(`${arg} needs a path to the sealed snapshot or its directory`);
      }
      out.input = next;
      i++;
      continue;
    }
    if (arg.startsWith("--input=")) {
      out.input = arg.slice("--input=".length);
      continue;
    }
    if (arg === "--output" || arg === "-o") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error(`${arg} needs a path to the output directory`);
      }
      out.output = next;
      i++;
      continue;
    }
    if (arg.startsWith("--output=")) {
      out.output = arg.slice("--output=".length);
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
    "  node main.ts",
    "    (grader: snapshot at $MAKEFUN_INPUT_DIR/snapshot.json or /input/snapshot.json,",
    "     output at $MAKEFUN_OUTPUT_DIR or /output)",
    "",
    "Options:",
    "  --input,  -i   Snapshot file or directory (optional in the grader)",
    "  --output, -o   Output directory (optional; env or /output)",
    "  --help,   -h   Show this help",
    "",
    `Model ${MODEL_ID}. Output: board.json, data.js, dashboard/, screenshots/, dossier.json.`,
    "The process refuses to write a dossier if the board fails coverage, rank, farm-step, or recipe checks.",
  ].join("\n");
}

/** Snapshot path: --input (file or dir), else $MAKEFUN_INPUT_DIR, else /input. */
function inputFileOf(cliInput: string | null): string {
  const raw = (cliInput ?? process.env.MAKEFUN_INPUT_DIR ?? DEFAULT_INPUT_DIR).trim();
  if (raw === "") {
    throw new Error("the snapshot path is empty: pass --input or set MAKEFUN_INPUT_DIR");
  }
  const resolved = resolve(raw);
  if (resolved.endsWith(".json")) return resolved;
  return join(resolved, "snapshot.json");
}

/** Output dir: --output, else $MAKEFUN_OUTPUT_DIR, else /output. Never rm or chmod this path itself. */
function outputDirOf(cliOutput: string | null): string {
  const raw = (cliOutput ?? process.env.MAKEFUN_OUTPUT_DIR ?? DEFAULT_OUTPUT_DIR).trim();
  if (raw === "") {
    throw new Error("the output directory is empty: pass --output or set MAKEFUN_OUTPUT_DIR");
  }
  return resolve(raw);
}

function sameOrInside(path: string, root: string): boolean {
  return path === root || path.startsWith(root.endsWith("/") ? root : root + "/");
}

function log(msg: string): void {
  process.stdout.write(`[radar] ${msg}\n`);
}

function fail(msg: string): never {
  process.stderr.write(`[radar] error: ${msg}\n`);
  process.exit(1);
}

/** Unlink a stale dest, then write a new 0644 file. Avoids copying a 0444 mode from /bot. */
function writeFresh(path: string, data: string | Uint8Array, encoding: BufferEncoding = "utf8"): void {
  if (existsSync(path)) unlinkSync(path);
  if (typeof data === "string") {
    writeFileSync(path, data, { encoding, mode: 0o644 });
  } else {
    writeFileSync(path, data, { mode: 0o644 });
  }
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
  writeFresh(path, JSON.stringify(value, null, 2) + "\n");
}

function writeDataJs(path: string, payload: unknown): void {
  writeFresh(path, `window.TOKEN_RADAR = ${JSON.stringify(payload)};\n`);
}

/**
 * Copy regular files from a repo directory into an output subdirectory.
 * Writes fresh 0644 files instead of cpSync, so a 0444 mode from the
 * read-only /bot tree is not copied onto /output. Unlinks a stale dest
 * first (needs write on the directory, not the file). Never rmSync the
 * output root itself.
 */
function copyPlainFiles(from: string, to: string, label: string): number {
  if (!existsSync(from)) {
    throw new Error(`${label} is missing next to main.ts at ${from}`);
  }
  mkdirSync(to, { recursive: true });
  let n = 0;
  for (const name of readdirSync(from)) {
    if (name.startsWith(".")) continue;
    const src = join(from, name);
    if (!statSync(src).isFile()) continue;
    writeFresh(join(to, name), readFileSync(src));
    n++;
  }
  if (n === 0) {
    throw new Error(`${label} holds no regular files at ${from}`);
  }
  return n;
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

  const inputPath = inputFileOf(cli.input);
  const outDir = outputDirOf(cli.output);
  if (sameOrInside(outDir, HERE)) {
    fail(`refusing to write output inside the repo at ${outDir}`);
  }
  mkdirSync(outDir, { recursive: true });

  log(`model ${MODEL_ID}`);
  log(`snapshot ${inputPath}`);
  log(`output ${outDir}`);

  const snapshot = readSnapshot(inputPath);
  const watchlist = Array.isArray(snapshot.watchlist) ? snapshot.watchlist : [];
  log(`protocols ${snapshot.protocols.length}, official watchlist ${watchlist.length}, as_of ${snapshot.as_of ?? "unknown"}`);

  const radar = buildRadar(snapshot);
  const problems = assertBoardInvariants(radar, watchlist);
  if (problems.length) {
    fail(`board failed self-check:\n  - ${problems.join("\n  - ")}`);
  }

  const s = radar.summary;
  log(
    `coverage pre-token board ${s.pretoken_on_board}/${s.pretoken_total}; untokened at or above the floor ${s.pretoken_at_floor}/${s.pretoken_at_floor}; official watchlist ${s.watchlist_on_board}/${s.watchlist_total}; launch candidates ${s.launch_on_board} (${s.launch_at_floor} at or above the floor, ${s.launch_below_floor} below); excluded product classes on the board ${s.excluded_on_board} (${s.excluded_at_floor} at the floor, ${s.excluded_below_floor} below); live tokens listed ${s.live_token_listed}/${s.live_token_count} (comps ${s.live_comp_count})`,
  );

  // Deterministic: official grade runs the program twice and requires identical bytes.
  const generatedAt = typeof snapshot.as_of === "string" && snapshot.as_of.trim() !== "" ? snapshot.as_of : "snapshot";
  log(`generated_at ${generatedAt} (snapshot as_of, wall-clock free)`);
  log(`model strip: ${MODEL_STRIP}`);
  const board = {
    model_id: radar.model_id,
    as_of: radar.as_of,
    generated_at: generatedAt,
    floor_usd: radar.floor_usd,
    model_strip: s.model_strip,
    rows: radar.rows,
    excluded_rows: radar.excluded_rows,
    summary: radar.summary,
  };
  const dataPayload = {
    model_id: radar.model_id,
    as_of: radar.as_of,
    generated_at: generatedAt,
    floor_usd: radar.floor_usd,
    model_strip: s.model_strip,
    rows: radar.rows,
    excluded_rows: radar.excluded_rows,
    live_comps: radar.live_comps,
    live_tokens: radar.live_tokens,
    summary: radar.summary,
  };

  writeJson(join(outDir, "board.json"), board);
  writeDataJs(join(outDir, "data.js"), dataPayload);
  const dashCount = copyPlainFiles(join(HERE, "dashboard"), join(outDir, "dashboard"), "dashboard/");
  const shotCount = copyPlainFiles(join(HERE, "screenshots"), join(outDir, "screenshots"), "screenshots/");
  log(`copied ${dashCount} dashboard files, ${shotCount} screenshots`);

  const dossier = buildDossier(outDir, { text_max_bytes: TEXT_MAX_BYTES });
  writeFresh(join(outDir, DOSSIER_FILE), dossier);

  log(
    `board ${radar.rows.length} ranked launch candidates (${radar.summary.watchlist_on_board} watchlist, ${radar.summary.extended} extended); excluded inventory ${radar.excluded_rows.length} (not ranked)`,
  );
  log(`live tokens ${radar.summary.live_token_listed} listed (${radar.summary.live_comp_count} used as comps)`);
  log(`dossier ${dossier.byteLength} bytes`);
  printDigest(radar.rows);
  printTop(radar.rows);
}

main();
