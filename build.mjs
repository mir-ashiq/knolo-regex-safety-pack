// Build the Regex Safety Knowledge Pack with the published @knolo packages.
//
// The build is fully offline: it uses @knolo/box, @knolo/cli, and @knolo/core
// from node_modules (the published npm packages), an isolated throwaway HOME,
// and never contacts the Knolo Hub registry.
//
// Usage:
//   npm ci --ignore-scripts --no-audit --no-fund
//   node build.mjs
//
// Output lands in verification/:
//   skills.v5          the pinned V5 Knowledge Image (Apache-2.0 export)
//   pins.json          sha256 + stateRoot for the skills scope
//   policy.json        the mount policy (default deny, box:reader query/read)
//   export-report.json the knolo-box export report (paths normalized)
//
// The script then rebuilds the image a second time in a fresh HOME and
// asserts byte-for-byte identity with the first build, so the pin in this
// repository is reproducible from the sources in skills/.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const bin = (name) => path.join(here, 'node_modules', '.bin', name);
const skillsDir = path.join(here, 'skills');
const exportDir = path.join(here, 'verification');

function run(name, args, home) {
  const result = spawnSync(bin(name), args, {
    cwd: here,
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  if (result.status !== 0) {
    throw new Error(`${name} ${args[0]} exited ${result.status}`);
  }
  return result.stdout;
}

function buildImage(home) {
  rmSync(path.join(home, '.knolo'), { recursive: true, force: true });
  mkdirSync(home, { recursive: true });
  const configPath = path.join(home, 'box.config.json');
  const managed = path.join(home, 'managed-skills');
  mkdirSync(managed, { recursive: true });
  run('knolo-box', ['init', '--config', configPath, '--skills', skillsDir,
    '--managed-skills', managed, '--agent', 'publisher', '--force'], home);
  run('knolo-box', ['build', '--config', configPath], home);
  run('knolo-box', ['status', '--config', configPath], home);
  const image = path.join(home, '.knolo/box/skills.v5');
  run('knolo', ['verify', image], home);
  return {
    image,
    pins: JSON.parse(readFileSync(path.join(home, '.knolo/box/pins.json'), 'utf8')),
    policy: JSON.parse(readFileSync(path.join(home, '.knolo/box/policy.json'), 'utf8')),
  };
}

mkdirSync(exportDir, { recursive: true });

// First build: the shipped image.
const firstHome = path.join(os.tmpdir(), 'knolo-regex-safety-build-a');
const first = buildImage(firstHome);
run('knolo-box', ['export', '--config', path.join(firstHome, 'box.config.json'),
  '--out', exportDir, '--license', 'Apache-2.0'], firstHome);

copyFileSync(path.join(firstHome, '.knolo/box/pins.json'), path.join(exportDir, 'pins.json'));
copyFileSync(path.join(firstHome, '.knolo/box/policy.json'), path.join(exportDir, 'policy.json'));

// Normalize export-report.json so relative paths stay deterministic.
const reportPath = path.join(exportDir, 'export-report.json');
const report = JSON.parse(readFileSync(reportPath, 'utf8'));
for (const img of report.images ?? []) {
  if (img.path) img.path = `verification/${img.scope}.v5`;
}
writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);

// Determinism check: rebuild in a second, fresh HOME and compare bytes.
const secondHome = path.join(os.tmpdir(), 'knolo-regex-safety-build-b');
const second = buildImage(secondHome);
const firstBytes = readFileSync(path.join(exportDir, 'skills.v5'));
const secondBytes = readFileSync(second.image);
if (!firstBytes.equals(secondBytes)) {
  throw new Error('rebuild is not byte-identical: the image is not deterministic');
}
if (first.pins.scopes.skills.sha256 !== second.pins.scopes.skills.sha256) {
  throw new Error('rebuild sha256 pin mismatch');
}

// Policy sanity for the mount that reviewers will use.
if (first.policy.default !== 'deny') {
  throw new Error('policy must default to deny');
}

console.log(JSON.stringify({
  ok: true,
  deterministic: true,
  sha256: first.pins.scopes.skills.sha256,
  stateRoot: first.pins.scopes.skills.stateRoot,
  license: 'Apache-2.0',
}, null, 2));

rmSync(firstHome, { recursive: true, force: true });
rmSync(secondHome, { recursive: true, force: true });
