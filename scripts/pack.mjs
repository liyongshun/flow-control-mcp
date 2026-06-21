#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";

const PACKAGE_JSON_PATH = new URL("../package.json", import.meta.url);
const INCLUDE_DEPS_FLAG = "--include-deps";

async function main(argv = process.argv.slice(2)) {
  const includeDeps = argv.includes(INCLUDE_DEPS_FLAG);
  if (!includeDeps) {
    await runNpmPack([]);
    return;
  }

  const originalPackageJson = await readFile(PACKAGE_JSON_PATH, "utf8");
  const packageJson = JSON.parse(originalPackageJson);
  packageJson.bundledDependencies = Object.keys(packageJson.dependencies ?? {});

  try {
    await writeFile(PACKAGE_JSON_PATH, `${JSON.stringify(packageJson, null, 2)}\n`, "utf8");
    await runNpmPack([]);
  } finally {
    await writeFile(PACKAGE_JSON_PATH, originalPackageJson, "utf8");
  }
}

function runNpmPack(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["pack", ...args], {
      stdio: "inherit",
      shell: process.platform === "win32"
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`npm pack exited with code ${code ?? "unknown"}`));
      }
    });
  });
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
