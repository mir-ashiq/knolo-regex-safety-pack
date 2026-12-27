// Check the shipped artifacts in verification/ against each other, offline.
//
// This is the reviewer's short path: it does not rebuild, does not mount,
// and does not start the MCP server. It proves:
//   - verification/skills.v5 passes `knolo verify` (structure + digests)
//   - its sha256 and stateRoot match verification/pins.json
//   - the policy is default-deny and only grants query/read to box:reader
//   - every committed receipt bundle verifies and cites against the image
//   - the committed tampered bundle fails verification (fail closed)
//
// Usage: node verify.mjs
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const bin = (name) => path.join(here, 'node_modules', '.bin', name);
const verifyDir = path.join(here, 'verification');
const imagePath = path.join(verifyDir, 'skills.v5');
const receiptsDir = path.join(verifyDir, 'receipts');

function fail(message) {
  console.error(`verify: ${message}`);
  process.exit(1);
}
function runCli(args) {
  return spawnSync(bin('knolo'), args, { cwd: here, encoding: 'utf8' });
}

const pins = JSON.parse(readFileSync(path.join(verifyDir, 'pins.json'), 'utf8'));
const policy = JSON.parse(readFileSync(path.join(verifyDir, 'policy.json'), 'utf8'));

// 1. The image verifies structurally and cryptographically.
const verified = runCli(['verify', imagePath]);
if (verified.status !== 0) fail(`knolo verify failed: ${verified.stderr}`);
const verifyReport = JSON.parse(verified.stdout);
if (verifyReport.verified !== true) fail('knolo verify did not report verified: true');

// 2. Bytes match the pin.
const sha256 = createHash('sha256').update(readFileSync(imagePath)).digest('hex');
if (sha256 !== pins.scopes.skills.sha256) fail(`image sha256 ${sha256} != pin`);
if (verifyReport.stateRoot !== pins.scopes.skills.stateRoot) fail('stateRoot does not match pins.json');

// 3. Policy shape: default deny, one principal, read-only actions.
if (policy.default !== 'deny') fail('policy.default must be deny');
for (const rule of policy.rules ?? []) {
  if (rule.principal !== 'box:reader') fail(`unexpected principal ${rule.principal}`);
  for (const action of rule.actions ?? []) {
    if (!['query', 'read'].includes(action)) fail(`unexpected action ${action}`);
  }
}

// 4. Every committed bundle verifies and cites against the shipped image.
const bundles = readdirSync(receiptsDir)
  .filter((name) => name.endsWith('.receipt.json') && name !== 'tampered.receipt.json');
const summary = [];
for (const name of bundles) {
  const bundlePath = path.join(receiptsDir, name);
  const bundle = JSON.parse(readFileSync(bundlePath, 'utf8'));
  if (bundle.version !== 'knolo-receipt-bundle-v1') fail(`${name}: unexpected bundle version`);
  if (bundle.pack.byteSha256 !== sha256) fail(`${name}: bundle pin does not match image`);

  const v = runCli(['receipt', 'verify', bundlePath, '--pack', imagePath]);
  if (v.status !== 0) fail(`${name}: receipt verify failed: ${v.stderr}`);
  const vr = JSON.parse(v.stdout);
  if (vr.ok !== true || vr.integrity !== 'record-and-replay') fail(`${name}: unexpected verify report`);

  const c = runCli(['receipt', 'cite', bundlePath, '--pack', imagePath]);
  if (c.status !== 0) fail(`${name}: receipt cite failed: ${c.stderr}`);
  const cr = JSON.parse(c.stdout);
  if (cr.version !== 'knolo-verified-answer-v1') fail(`${name}: unexpected cite version`);
  if (cr.pack.stateRoot !== pins.scopes.skills.stateRoot) fail(`${name}: cite stateRoot mismatch`);

  summary.push({ bundle: name, verifyOk: vr.ok, citeVersion: cr.version, bundleSha256: cr.bundleSha256 });
}

// 5. The committed tampered bundle must fail closed.
const tamperedPath = path.join(receiptsDir, 'tampered.receipt.json');
const tampered = runCli(['receipt', 'verify', tamperedPath, '--pack', imagePath]);
if (tampered.status === 0) fail('tampered bundle must fail verification');
const recorded = JSON.parse(readFileSync(path.join(receiptsDir, 'tampered.verify.json'), 'utf8'));
if (recorded.ok !== false) fail('tampered.verify.json must record the failure');

console.log(JSON.stringify({
  ok: true,
  byteSha256: sha256,
  stateRoot: pins.scopes.skills.stateRoot,
  verifiedBundles: summary.length,
  tamperedRejected: true,
  bundles: summary,
}, null, 2));
