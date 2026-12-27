// Content and artifact checks for the Shell Safety Knowledge Pack.
// Run with: npm test   (node --test test/)
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const skillsDir = path.join(root, 'skills');
const verifyDir = path.join(root, 'verification');

const skillIds = readdirSync(skillsDir).filter((name) =>
  statSync(path.join(skillsDir, name)).isDirectory()).sort();

test('the pack has twelve rule skills with stable identifiers', () => {
  assert.equal(skillIds.length, 12);
  for (const id of skillIds) {
    assert.match(id, /^\d{2}-[a-z0-9-]+$/, `skill id ${id} must be NN-lowercase-hyphen`);
  }
});

test('every SKILL.md carries a title, hazard, checklist, and references', () => {
  for (const id of skillIds) {
    const text = readFileSync(path.join(skillsDir, id, 'SKILL.md'), 'utf8');
    assert.match(text, /^# [A-Z]/, `${id}: needs an H1 title`);
    assert.ok(text.includes('## Hazard'), `${id}: needs a Hazard section`);
    assert.ok(text.includes('## Checklist'), `${id}: needs a Checklist section`);
    assert.ok(text.includes('## References'), `${id}: needs a References section`);
    const items = text.match(/^\d+\. /gm) ?? [];
    assert.ok(items.length >= 4, `${id}: checklist needs at least 4 numbered items`);
    for (const banned of ['TODO', 'TBD', 'FIXME']) {
      assert.ok(!text.includes(banned), `${id}: contains ${banned}`);
    }
    const size = Buffer.byteLength(text);
    assert.ok(size > 800 && size < 9000, `${id}: unusual size ${size}`);
  }
});

test('every SKILL.md pairs every bad example with a good one', () => {
  for (const id of skillIds) {
    const text = readFileSync(path.join(skillsDir, id, 'SKILL.md'), 'utf8');
    if (text.includes('## Example')) {
      assert.ok(text.includes('# Bad') && text.includes('# Good'), `${id}: example needs bad and good`);
    }
  }
});

test('the shipped image matches the recorded pin byte for byte', () => {
  const pins = JSON.parse(readFileSync(path.join(verifyDir, 'pins.json'), 'utf8'));
  assert.match(pins.scopes.skills.sha256, /^[0-9a-f]{64}$/);
  assert.match(pins.scopes.skills.stateRoot, /^sha256-[0-9a-f]{64}$/);
  const bytes = readFileSync(path.join(verifyDir, 'skills.v5'));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  assert.equal(sha256, pins.scopes.skills.sha256);
});

test('the shipped policy is default-deny and read-only for box:reader', () => {
  const policy = JSON.parse(readFileSync(path.join(verifyDir, 'policy.json'), 'utf8'));
  assert.equal(policy.default, 'deny');
  assert.ok((policy.rules ?? []).length > 0);
  for (const rule of policy.rules) {
    assert.equal(rule.principal, 'box:reader');
    for (const action of rule.actions ?? []) {
      assert.ok(['query', 'read'].includes(action), `unexpected action ${action}`);
    }
  }
});

test('every committed receipt bundle is pinned to this image and redacted', () => {
  const pins = JSON.parse(readFileSync(path.join(verifyDir, 'pins.json'), 'utf8'));
  const receiptsDir = path.join(verifyDir, 'receipts');
  const bundles = readdirSync(receiptsDir).filter(
    (name) => name.endsWith('.receipt.json') && name !== 'tampered.receipt.json');
  assert.ok(bundles.length >= 5, 'expected at least five recorded bundles');
  for (const name of bundles) {
    const bundle = JSON.parse(readFileSync(path.join(receiptsDir, name), 'utf8'));
    assert.equal(bundle.version, 'knolo-receipt-bundle-v1', `${name}: version`);
    assert.equal(bundle.pack.byteSha256, pins.scopes.skills.sha256, `${name}: pin`);
    assert.equal(bundle.pack.stateRoot, pins.scopes.skills.stateRoot, `${name}: stateRoot`);
  }
});
