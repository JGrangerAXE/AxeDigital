import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const helper = path.resolve("scripts/photo-publisher-git.ps1");
const remote = "https://github.com/JGrangerAXE/AxeDigital.git";
const photo = "public/media/site/home/life-01.webp";
const original = '/// <reference types="next" />\nimport "./.next/types/routes.d.ts";\n';
const generated = original.replace("./.next/types/", "./.next/dev/types/");
const powershell = spawnSync("pwsh", ["-NoProfile", "-Command", "exit 0"]).status === 0
  ? "pwsh"
  : "powershell.exe";

function fixture(run: (root: string, git: (...args: string[]) => string, guard: () => ReturnType<typeof spawnSync>) => void) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "axe-photo-guard-"));
  const root = path.join(temp, "Axe Digital");
  fs.mkdirSync(root);
  const git = (...args: string[]) => {
    const result = spawnSync("git", ["-C", root, ...args], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const write = (name: string, content: string) => {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  const guard = () => {
    const script = [
      "$ErrorActionPreference = 'Stop'",
      ". $env:AXE_GUARD_HELPER",
      "Assert-PhotoPublisherRepository $env:AXE_GUARD_ROOT",
      "$allowed = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)",
      "[void]$allowed.Add('public\\media\\site\\home\\life-01.webp')",
      "$changes = @(Get-PhotoPublisherChanges $env:AXE_GUARD_ROOT $allowed)",
      "Write-Output ('RESULT:' + (ConvertTo-Json -InputObject $changes -Compress))",
    ].join("; ");
    return spawnSync(powershell, ["-NoProfile", "-NonInteractive", "-Command", script], {
      encoding: "utf8",
      env: { ...process.env, AXE_GUARD_HELPER: helper, AXE_GUARD_ROOT: root },
    });
  };
  try {
    git("init", "-b", "main");
    git("remote", "add", "origin", remote);
    write("next-env.d.ts", original);
    write(photo, "original photo");
    write("src/example.ts", "export const value = 1;\n");
    write(".gitignore", ".env*\n");
    git("add", ".");
    git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", "Local fixture");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    git("branch", "--set-upstream-to=origin/main", "main");
    run(root, git, guard);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

function passed(result: ReturnType<typeof spawnSync>, expected: string[]) {
  assert.equal(result.status, 0, String(result.stderr));
  const line = String(result.stdout).split(/\r?\n/).find((value) => value.startsWith("RESULT:"));
  assert.ok(line);
  assert.deepEqual(JSON.parse(line.slice(7)), expected);
}

test("clean repository and approved photo changes pass the Git guards", () => fixture((root, _git, guard) => {
  passed(guard(), []);
  fs.writeFileSync(path.join(root, photo), "new photo");
  passed(guard(), [photo]);
}));

test("exact Next development reference is left untouched and excluded", () => fixture((root, git, guard) => {
  fs.writeFileSync(path.join(root, "next-env.d.ts"), generated.replace(/\n/g, "\r\n"));
  fs.writeFileSync(path.join(root, photo), "new photo");
  passed(guard(), [photo]);
  assert.equal(fs.readFileSync(path.join(root, "next-env.d.ts"), "utf8"), generated.replace(/\n/g, "\r\n"));
  assert.equal(git("diff", "--cached", "--name-only"), "");
}));

test("other next-env edits and unrelated source edits block publishing", () => {
  for (const [file, contents] of [
    ["next-env.d.ts", generated + "// manual edit\n"],
    ["src/example.ts", "export const value = 2;\n"],
  ]) fixture((root, _git, guard) => {
    fs.writeFileSync(path.join(root, file), contents);
    assert.notEqual(guard().status, 0);
  });
});

test("staged changes, unapproved assets and environment files block publishing", () => {
  fixture((root, git, guard) => {
    fs.writeFileSync(path.join(root, "src/example.ts"), "changed\n");
    git("add", "src/example.ts");
    assert.notEqual(guard().status, 0);
  });
  for (const file of ["public/media/site/home/other.webp", "src/secrets.ts"]) {
    fixture((root, _git, guard) => {
      fs.writeFileSync(path.join(root, file), "fixture");
      assert.notEqual(guard().status, 0);
    });
  }
  fixture((root, git, guard) => {
    fs.writeFileSync(path.join(root, ".env.local"), "fixture");
    git("add", "-f", ".env.local");
    assert.notEqual(guard().status, 0);
  });
});

test("branch, remote and upstream guards remain strict", () => {
  fixture((_root, git, guard) => {
    git("switch", "-c", "other");
    assert.notEqual(guard().status, 0);
  });
  fixture((_root, git, guard) => {
    git("remote", "set-url", "origin", "https://example.invalid/other.git");
    assert.notEqual(guard().status, 0);
  });
  fixture((_root, git, guard) => {
    git("branch", "--unset-upstream");
    assert.notEqual(guard().status, 0);
  });
});

test("slot paths exclude secrets, environment files and traversal", () => {
  const script = [
    "$ErrorActionPreference = 'Stop'",
    ". $env:AXE_GUARD_HELPER",
    "$paths = ConvertFrom-Json $env:AXE_GUARD_PATHS",
    "foreach ($p in $paths) { if (Test-PhotoPublisherSlotPath $p) { exit 1 } }",
    "if (-not (Test-PhotoPublisherSlotPath 'public/media/site/home/life-01.webp')) { exit 1 }",
    "if (-not (Test-PhotoPublisherSlotPath 'public/media/hero/hero-01.webp')) { exit 1 }",
    "exit 0",
  ].join("; ");
  const result = spawnSync(powershell, ["-NoProfile", "-NonInteractive", "-Command", script], {
    encoding: "utf8",
    env: {
      ...process.env,
      AXE_GUARD_HELPER: helper,
      AXE_GUARD_PATHS: JSON.stringify([
        ".env.local", "public/media/site/home/.env", "public/media/site/../../secrets.webp",
        "public/media/site/home/private.pem", "public/logos/logo.webp",
        "public/media/site/home/secret.env.webp", "scripts/photo-slots.json",
      ]),
    },
  });
  assert.equal(result.status, 0, result.stderr);
});
