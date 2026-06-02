import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { constants } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { spawn } from "node:child_process";

const check = process.argv.includes("--check");
const repoRoot = resolve(new URL("..", import.meta.url).pathname);
const outputPath = join(repoRoot, "src", "generated", "cli-utility-bindings.ts");
if (check && !process.env.CLI_UTILITY_BIN && !process.env.CLI_UTILITY_VERSION) {
  process.env.CLI_UTILITY_VERSION = await generatedVersion();
}
const binaryPath = await resolveCliUtility();
const generated = await run(binaryPath, ["dump-bindings"]);

if (check) {
  const existing = await readFile(outputPath, "utf8");
  if (existing !== generated) {
    console.error(`${outputPath} is stale; run npm run generate:bindings`);
    process.exit(1);
  }
  console.log("cli-utility bindings are current");
} else {
  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, generated);
  console.log(`wrote ${outputPath}`);
}

async function resolveCliUtility() {
  if (process.env.CLI_UTILITY_BIN) {
    return process.env.CLI_UTILITY_BIN;
  }

  const localPath = join(repoRoot, ".tools", "cli-utility", "cli-utility");
  if (await exists(localPath)) {
    return localPath;
  }

  await run(process.execPath, [join(repoRoot, "scripts", "install-cli-utility.mjs")], {
    env: process.env,
  });
  return localPath;
}

async function exists(path) {
  try {
    await access(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

async function generatedVersion() {
  const existing = await readFile(outputPath, "utf8");
  const match = existing.match(/CLI_UTILITY_VERSION\s*=\s*"([^"]+)"/);
  if (!match?.[1]) {
    throw new Error(`Could not determine generated cli-utility version from ${outputPath}`);
  }
  return match[1];
}

function run(command, args, options = {}) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, {
      cwd: repoRoot,
      env: options.env || process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolveRun(stdout);
      else reject(new Error(`${command} exited ${code}\n${stderr || stdout}`));
    });
  });
}
