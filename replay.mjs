// Replay the Regex Safety Knowledge Pack end to end, from sources, with the
// published packages:
//
//   1. Rebuild the V5 image from skills/ in a fresh HOME and assert it is
//      byte-identical to verification/skills.v5 (the shipped pin).
//   2. Mount the image as a receiver with `knolo mount add` (default-deny
//      policy, box:reader principal, dedicated audit directory).
//   3. Start the published MCP server (@knolo/mcp) over stdio, initialize
//      MCP 2025-11-25, and list the read-only tools.
//   4. Ask real knolo_search queries, take the receipt id each search writes,
//      export a redacted portable receipt bundle, verify it against the
//      pinned image, and cite it.
//   5. Confirm a tampered bundle fails verification (fail closed).
//
// Usage:
//   node replay.mjs            # fresh receipts into a temp dir, assert all
//   node replay.mjs --record   # also write the bundles into verification/receipts/
//
// No step contacts the Hub registry. Everything runs against local files.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const bin = (name) => path.join(here, 'node_modules', '.bin', name);
const skillsDir = path.join(here, 'skills');
const verifyDir = path.join(here, 'verification');
const imagePath = path.join(verifyDir, 'skills.v5');
const policyPath = path.join(verifyDir, 'policy.json');
const pins = JSON.parse(readFileSync(path.join(verifyDir, 'pins.json'), 'utf8'));
const record = process.argv.includes('--record');

function fail(message) {
  console.error(`replay: ${message}`);
  process.exit(1);
}

function run(name, args, home, cwd = here) {
  const result = spawnSync(bin(name), args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, HOME: home, USERPROFILE: home },
  });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || '');
    fail(`${name} ${args.join(' ')} exited ${result.status}`);
  }
  return result.stdout;
}

// 1. Rebuild from sources and prove byte equality with the shipped pin.
const publisherHome = mkdtempSync(path.join(os.tmpdir(), 'knolo-ss-pub-'));
const configPath = path.join(publisherHome, 'box.config.json');
mkdirSync(path.join(publisherHome, 'managed-skills'), { recursive: true });
run('knolo-box', ['init', '--config', configPath, '--skills', skillsDir,
  '--managed-skills', path.join(publisherHome, 'managed-skills'),
  '--agent', 'publisher', '--force'], publisherHome);
run('knolo-box', ['build', '--config', configPath], publisherHome);
const rebuilt = readFileSync(path.join(publisherHome, '.knolo/box/skills.v5'));
const shipped = readFileSync(imagePath);
if (!rebuilt.equals(shipped)) {
  fail('rebuilt image differs from verification/skills.v5');
}
const sha256 = createHash('sha256').update(shipped).digest('hex');
if (sha256 !== pins.scopes.skills.sha256) {
  fail(`shipped image sha256 ${sha256} does not match pins.json`);
}
console.log(`rebuild: byte-identical to shipped pin (sha256 ${sha256})`);

// 2. Mount as the receiver.
const receiverHome = mkdtempSync(path.join(os.tmpdir(), 'knolo-ss-recv-'));
const mountDir = path.join(receiverHome, 'image');
const auditDir = path.join(receiverHome, 'audit');
mkdirSync(mountDir, { recursive: true });
mkdirSync(auditDir, { recursive: true });
copyFileSync(imagePath, path.join(mountDir, 'skills.v5'));
copyFileSync(policyPath, path.join(mountDir, 'policy.json'));
const mcpConfig = path.join(receiverHome, 'knolo-mcp.json');
run('knolo', ['mount', 'add', `sha256:${pins.scopes.skills.sha256}`,
  '--path', path.join(mountDir, 'skills.v5'),
  '--policy', path.join(mountDir, 'policy.json'),
  '--config', mcpConfig,
  '--id', 'skills',
  '--agent', 'receiver',
  '--audit-dir', auditDir], receiverHome);
console.log('mount: pinned, default-deny policy, box:reader principal');

// 3. Start the MCP server over stdio and speak JSON-RPC.
const server = spawn(bin('knolo-mcp'), ['--config', mcpConfig], {
  cwd: here,
  env: { ...process.env, HOME: receiverHome, USERPROFILE: receiverHome },
  stdio: ['pipe', 'pipe', 'pipe'],
});
let stdout = '';
server.stdout.setEncoding('utf8');
server.stderr.setEncoding('utf8');
server.stdout.on('data', (chunk) => { stdout += chunk; });
const messages = () => stdout.split('\n').filter((line) => line.startsWith('{')).map((line) => JSON.parse(line));
function send(message) { server.stdin.write(`${JSON.stringify(message)}\n`); }
function waitFor(id, timeoutMs = 30000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const timer = setInterval(() => {
      let found;
      try { found = messages().find((m) => m.id === id); } catch (error) { clearInterval(timer); reject(error); return; }
      if (found) { clearInterval(timer); resolve(found); return; }
      if (Date.now() - started > timeoutMs) { clearInterval(timer); reject(new Error(`timed out waiting for id ${id}`)); }
    }, 25);
  });
}

const queries = [
  { query: 'nested quantifiers catastrophic backtracking', expect: '01-catastrophic-backtracking' },
  { query: 'anchor input length bound before match', expect: '02-bounded-input-and-anchors' },
  { query: 'untrusted pattern interpolation escape', expect: '03-untrusted-patterns' },
  { query: 'unicode dot case insensitive matching', expect: '04-unicode-and-dot-semantics' },
  { query: 'redaction secrets log lines', expect: '11-redaction-patterns-in-hot-paths' },
];

let nextId = 1;
try {
  const initId = nextId++;
  send({ jsonrpc: '2.0', id: initId, method: 'initialize', params: {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'shell-safety-replay', version: '1.0.0' },
  } });
  const init = await waitFor(initId);
  if (init.result.protocolVersion !== '2025-11-25') fail(`unexpected protocol version ${init.result.protocolVersion}`);
  send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  const listId = nextId++;
  send({ jsonrpc: '2.0', id: listId, method: 'tools/list' });
  const listed = await waitFor(listId);
  const names = listed.result.tools.map((t) => t.name).sort();
  const expectedTools = ['knolo_get', 'knolo_search', 'knolo_status', 'knolo_verify'];
  if (JSON.stringify(names) !== JSON.stringify(expectedTools)) fail(`tools/list returned ${names}`);
  console.log(`mcp: server up (protocol 2025-11-25, tools ${names.join(', ')})`);

  const outDir = record ? path.join(verifyDir, 'receipts') : mkdtempSync(path.join(os.tmpdir(), 'knolo-ss-out-'));
  mkdirSync(outDir, { recursive: true });
  const results = [];

  for (const [index, item] of queries.entries()) {
    // 4. Real search through the mounted image.
    const searchId = nextId++;
    send({ jsonrpc: '2.0', id: searchId, method: 'tools/call', params: {
      name: 'knolo_search',
      arguments: { query: item.query, imageIds: ['skills'] },
    } });
    const searched = await waitFor(searchId);
    if (searched.result.isError === true) fail(`knolo_search failed for "${item.query}"`);
    const hit = searched.result.structuredContent.hits[0];
    const objectId = hit.objectId;
    if (!hit.excerpt.includes(`skills/${item.expect}/SKILL.md`)) {
      fail(`query "${item.query}" top hit was ${objectId}, expected skills/${item.expect}/SKILL.md`);
    }
    const receipt = searched.result.structuredContent.receipts[0];
    if (!/^qr_/.test(receipt.receiptId)) fail(`unexpected receipt id ${receipt.receiptId}`);
    const auditPath = path.join(auditDir, `${receipt.receiptId}.json`);
    const audit = JSON.parse(readFileSync(auditPath, 'utf8'));
    if (audit.version !== 'openclaw-knolo-query-v1') fail(`unexpected audit version ${audit.version}`);

    // Export a redacted portable bundle, verify, cite.
    const bundlePath = path.join(outDir, `q${index + 1}-${item.expect}.receipt.json`);
    run('knolo', ['receipt', 'export', receipt.receiptId,
      '--audit-dir', auditDir,
      '--policy', path.join(mountDir, 'policy.json'),
      '--redact',
      '--out', bundlePath], receiverHome);
    const verified = run('knolo', ['receipt', 'verify', bundlePath, '--pack', imagePath], receiverHome);
    const verifyReport = JSON.parse(verified);
    if (verifyReport.ok !== true) fail(`receipt verify not ok for "${item.query}"`);
    const cited = run('knolo', ['receipt', 'cite', bundlePath, '--pack', imagePath], receiverHome);
    const citeReport = JSON.parse(cited);
    if (citeReport.version !== 'knolo-verified-answer-v1') fail(`unexpected cite version ${citeReport.version}`);
    if (citeReport.pack.byteSha256 !== pins.scopes.skills.sha256) fail('cite byteSha256 mismatch');
    results.push({
      query: item.query,
      topHit: `${item.expect}/SKILL.md`,
      receiptId: receipt.receiptId,
      bundle: path.basename(bundlePath),
      verifyOk: verifyReport.ok,
      integrity: verifyReport.integrity,
      citeVersion: citeReport.version,
    });
    console.log(`query: "${item.query}" -> ${item.expect} (receipt ${receipt.receiptId}, verify ok, ${verifyReport.integrity})`);
  }

  // 5. Tamper test: a modified bundle must fail closed.
  const tamperedPath = path.join(outDir, 'tampered.receipt.json');
  const bundle = JSON.parse(readFileSync(path.join(outDir, results[0].bundle), 'utf8'));
  if (!bundle.receipt.queryResult) fail('bundle has no receipt.queryResult to tamper');
  bundle.receipt.queryResult.plan.terms = ['nonexistentterm'];
  writeFileSync(tamperedPath, `${JSON.stringify(bundle, null, 2)}\n`);
  const tampered = spawnSync(bin('knolo'), ['receipt', 'verify', tamperedPath, '--pack', imagePath], {
    cwd: here,
    encoding: 'utf8',
    env: { ...process.env, HOME: receiverHome, USERPROFILE: receiverHome },
  });
  if (tampered.status === 0) fail('tampered bundle verified; must fail closed');
  if (record) {
    writeFileSync(path.join(outDir, 'tampered.verify.json'), `${JSON.stringify({
      ok: false,
      exitCode: tampered.status,
      error: (tampered.stderr || '').trim(),
    }, null, 2)}\n`);
  }
  console.log(`tamper: modified bundle rejected (exit ${tampered.status})`);

  console.log(JSON.stringify({
    ok: true,
    pack: {
      byteSha256: pins.scopes.skills.sha256,
      stateRoot: pins.scopes.skills.stateRoot,
      license: 'Apache-2.0',
    },
    receipts: results,
    tamperedRejected: true,
    recordedTo: record ? path.relative(here, outDir) : '(temp dir; run with --record to keep)',
  }, null, 2));
} finally {
  server.kill('SIGTERM');
  rmSync(publisherHome, { recursive: true, force: true });
  rmSync(receiverHome, { recursive: true, force: true });
  if (!record) {
    // keep nothing from the temp run
  }
}
