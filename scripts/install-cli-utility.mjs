import { createWriteStream } from "node:fs";
import { chmod, copyFile, mkdir, mkdtemp, rename, rm } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { pipeline } from "node:stream/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";

const repoRoot = resolve(new URL("..", import.meta.url).pathname);
const owner = process.env.CLI_UTILITY_OWNER || "peezy-tech";
const repo = process.env.CLI_UTILITY_REPO || "cli-utility";
const provider = process.env.CLI_UTILITY_PROVIDER || "github";
const githubApiUrl = (process.env.GITHUB_API_URL || "https://api.github.com").replace(/\/+$/, "");
const forgejoUrl = (process.env.JOJO_URL || process.env.FORGEJO_URL || "https://jojo.build").replace(/\/+$/, "");
const token = process.env.CLI_UTILITY_TOKEN ||
  process.env.GH_TOKEN ||
  process.env.GITHUB_TOKEN ||
  process.env.JOJO_TOKEN ||
  process.env.FORGEJO_TOKEN ||
  "";
const requestedVersion = process.env.CLI_UTILITY_VERSION || "latest";
const toolsDir = join(repoRoot, ".tools", "cli-utility");
const binaryPath = join(toolsDir, "cli-utility");

const release = await fetchRelease();
const asset = (release.assets || []).find((candidate) =>
  candidate.name?.startsWith("cli-utility-v") && candidate.name?.endsWith("-linux-x64.tar.gz")
);

if (!asset) {
  throw new Error(`No linux-x64 cli-utility release asset found for ${release.tag_name || requestedVersion}`);
}

await mkdir(toolsDir, { recursive: true });
const tempDir = await mkdtemp(join(tmpdir(), "cli-utility-"));
try {
  const archivePath = join(tempDir, basename(asset.name));
  await download(asset.browser_download_url || asset.download_url, archivePath);
  await run("tar", ["-xzf", archivePath, "-C", tempDir]);
  await moveFile(join(tempDir, "cli-utility"), binaryPath);
  await chmod(binaryPath, 0o755);
} finally {
  await rm(tempDir, { recursive: true, force: true });
}

console.log(binaryPath);

async function fetchRelease() {
  const suffix = requestedVersion === "latest"
    ? "latest"
    : `tags/${requestedVersion.startsWith("v") ? requestedVersion : `v${requestedVersion}`}`;
  const response = provider === "forgejo"
    ? await fetch(`${forgejoUrl}/api/v1/repos/${owner}/${repo}/releases/${suffix}`, {
      headers: token ? { Authorization: `token ${token}` } : {},
    })
    : await fetch(`${githubApiUrl}/repos/${owner}/${repo}/releases/${suffix}`, {
      headers: githubHeaders(),
    });
  if (!response.ok) {
    throw new Error(`Failed to fetch cli-utility release ${requestedVersion}: HTTP ${response.status}`);
  }
  return await response.json();
}

async function download(url, destination) {
  const response = await fetch(url, {
    headers: provider === "forgejo"
      ? token ? { Authorization: `token ${token}` } : {}
      : githubHeaders(),
  });
  if (!response.ok || !response.body) {
    throw new Error(`Failed to download ${url}: HTTP ${response.status}`);
  }
  await mkdir(dirname(destination), { recursive: true });
  await pipeline(response.body, createWriteStream(destination));
}

function githubHeaders() {
  return {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function moveFile(source, destination) {
  try {
    await rename(source, destination);
  } catch (error) {
    if (error?.code !== "EXDEV") throw error;
    await copyFile(source, destination);
    await rm(source, { force: true });
  }
}

function run(command, args) {
  return new Promise((resolveRun, reject) => {
    const child = spawn(command, args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolveRun();
      else reject(new Error(`${command} exited ${code}`));
    });
  });
}
