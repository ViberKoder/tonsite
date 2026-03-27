import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

function getArg(name, fallback) {
  const idx = process.argv.indexOf(`--${name}`);
  if (idx === -1) return fallback;
  const value = process.argv[idx + 1];
  return value ?? fallback;
}

const daemonPath = getArg("storage-daemon", process.env.STORAGE_DAEMON_BIN);
const inputDir = getArg("dir", path.resolve(process.cwd(), "dist"));
const description = getArg("description", "TON Sites Builder UI");

if (!daemonPath) {
  console.error("Missing STORAGE_DAEMON_BIN. Provide --storage-daemon or set env STORAGE_DAEMON_BIN.");
  process.exit(1);
}

if (!fs.existsSync(inputDir)) {
  console.error(`Input dir not found: ${inputDir}`);
  process.exit(1);
}

const res = spawnSync(daemonPath, ["create", inputDir, "-d", description], {
  encoding: "utf-8"
});

if (res.status !== 0) {
  console.error(res.stderr || "storage-daemon create failed");
  process.exit(res.status ?? 1);
}

const output = `${res.stdout}\n${res.stderr}`.trim();
const match = output.match(/[a-f0-9]{64}/i);
if (!match) {
  console.log(output);
  console.error("Could not parse bag_id from storage-daemon output.");
  process.exit(1);
}

const bagId = match[0].toLowerCase();
console.log(`bag_id: ${bagId}`);
console.log(`ton_storage_url: ton://storage/${bagId}`);
