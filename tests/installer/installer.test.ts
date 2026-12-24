import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { it } from "node:test";
import type { PackageId } from "@/lib/catalog/types";
import { buildInstallCommand, INSTALLER_PATH } from "@/lib/installer/command";
import { encodeManifestBase64 } from "@/lib/installer/manifest";

const PUBLIC = path.join(import.meta.dirname, "../../public");

// Stands in for Homebrew: "present" is installed, "broken" fails, "slow" hangs,
// and "dragged" has an app on disk that Homebrew knows nothing about.
const FAKE_BREW = `#!/bin/bash
token="\${@: -1}"
echo "$* ask=\${HOMEBREW_NO_ASK:-unset}" >> "$FAKE_LOG"
case "$1" in
  list) [ "$token" = present ] ;;
  info) printf '{"casks":[{"artifacts":[{"zap":[{"trash":"x"}]},{"app":["%s.app"],"target":"%s/%s.app"}]}]}' "$token" "$FAKE_APPS" "$token" ;;
  install) [ "$token" = slow ] && sleep 20; [ "$token" != broken ] ;;
esac
`;

function setUp() {
  const dir = mkdtempSync(path.join(tmpdir(), "mackit-test-"));
  const brew = path.join(dir, "bin/brew");
  const apps = path.join(dir, "Applications");
  const log = path.join(dir, "log");
  mkdirSync(path.dirname(brew));
  mkdirSync(path.join(apps, "dragged.app"), { recursive: true });
  writeFileSync(brew, FAKE_BREW);
  chmodSync(brew, 0o755);
  writeFileSync(log, "");

  const script = path.join(dir, "installer.sh");
  const source = readFileSync(path.join(PUBLIC, INSTALLER_PATH), "utf8")
    .replaceAll("/opt/homebrew/bin/brew", brew)
    .replaceAll("/usr/local/bin/brew", brew)
    .replaceAll("/usr/bin/curl", "/usr/bin/true")
    .replace("APPLICATIONS_DIR=/Applications", `APPLICATIONS_DIR=${apps}`);
  assert.ok(!source.includes("/opt/homebrew") && !source.includes("/usr/local"));
  writeFileSync(script, source);

  return {
    log: () => readFileSync(log, "utf8"),
    args: (ids: PackageId[]) => [script, "--manifest", encodeManifestBase64(ids)],
    env: { ...process.env, FAKE_LOG: log, FAKE_APPS: apps },
  };
}

it("skips what is already there, survives a failure and summarizes", () => {
  const mac = setUp();
  const run = spawnSync(
    "/bin/bash",
    mac.args(["cask:present", "cask:dragged", "cask:broken", "cask:fresh", "formula:tool"]),
    { env: mac.env, encoding: "utf8" },
  );

  assert.equal(run.status, 1, run.stderr);
  assert.match(run.stdout, /Newly installed: tool fresh/);
  assert.match(run.stdout, /Already present: dragged present/);
  assert.match(run.stdout, /Could not install: broken/);
  assert.match(run.stdout, /bin\/brew shellenv/);
  assert.doesNotMatch(mac.log(), /install --cask (dragged|present)/);
  assert.match(mac.log(), /install --cask fresh ask=1/);
});

it("succeeds quietly when everything installs", () => {
  const mac = setUp();
  const run = spawnSync("/bin/bash", mac.args(["cask:fresh"]), { env: mac.env, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(run.stdout, /shellenv/);
});

it("stops on Ctrl-C instead of moving on to the next app", async () => {
  const mac = setUp();
  const child = spawn("/bin/bash", mac.args(["cask:slow", "cask:zlast"]), {
    env: mac.env,
    detached: true,
  });
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  const closed = new Promise<number | null>((resolve) => child.on("close", resolve));

  const deadline = Date.now() + 10_000;
  while (!mac.log().includes("install --cask slow") && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  process.kill(-child.pid!, "SIGINT");

  assert.equal(await closed, 130);
  assert.match(output, /Stopped/);
  assert.match(output, /MacKit summary/);
  assert.doesNotMatch(mac.log(), /install --cask zlast/);
});

it("leaves the user's zsh session open and clean after the pasted command", () => {
  const site = mkdtempSync(path.join(tmpdir(), "mackit-site-"));
  const temp = mkdtempSync(path.join(tmpdir(), "mackit-tmp-"));
  const stub = "echo runner-finished\nexit 1\n";
  mkdirSync(path.dirname(path.join(site, INSTALLER_PATH)), { recursive: true });
  writeFileSync(path.join(site, INSTALLER_PATH), stub);

  const command = buildInstallCommand({
    origin: `file://${site}`,
    ids: ["cask:fresh"],
    sha256: createHash("sha256").update(stub).digest("hex"),
  });
  const run = spawnSync("/bin/zsh", ["-f", "-s"], {
    input: `${command}\necho still-open\n`,
    env: { ...process.env, TMPDIR: `${temp}/` },
    encoding: "utf8",
  });

  assert.match(run.stdout, /runner-finished\nstill-open/);
  assert.equal(run.stderr, "");
  assert.deepEqual(readdirSync(temp), []);
});

it("keeps the published v1 installer byte for byte, so copied commands still verify", () => {
  const v1 = path.join(PUBLIC, "install/v1/mackit-install.sh");
  assert.ok(existsSync(v1));
  assert.equal(
    createHash("sha256").update(readFileSync(v1)).digest("hex"),
    "2f25e11ff16c662ef88b0f0a83c39e9f1de0b29c3c6599c1f2d73f09cec8836d",
  );
});
