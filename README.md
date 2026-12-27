# Regex Safety Knowledge Pack

Twelve regular-expression safety rules for autonomous agents, packed as a
pinned, verifiable Knolo Knowledge Image.

Agents write regular expressions constantly — log parsing, data extraction,
validation, redaction — and regex is a domain where a pattern that passes
every test on matching input can still hang a service (catastrophic
backtracking), match the wrong span (greedy dots), break on real-world text
(Unicode), or leak the secret it was written to hide (under-matching
redaction). This pack turns the countermeasures into retrievable rules an
agent mounts before it writes or ships a pattern, and a receipt trail that
proves afterwards **which rules governed the work** — the Knolo workflow:
pack, pin, mount, query, prove.

Third Knowledge Pack in the safety series, alongside
[knolo-shell-safety-pack](https://github.com/mir-ashiq/knolo-shell-safety-pack)
and [knolo-git-safety-pack](https://github.com/mir-ashiq/knolo-git-safety-pack),
composed together in
[knolo-safety-compose-demo](https://github.com/mir-ashiq/knolo-safety-compose-demo).
All are Lane 3 entries for the
[Knolo Open-Source Challenge #294](https://github.com/HiveForensics-AI/knolo-core/issues/294).

- License: Apache-2.0 (image exported with `knolo-box export --license Apache-2.0`)
- Entrant: Ashiq Hussain Mir (`mir-ashiq`)

## The rules

| # | Skill | Governs |
| --- | --- | --- |
| 01 | Catastrophic Backtracking | nested quantifiers, CWE-1333, linear-time engines |
| 02 | Bounded Input and Anchors | `\A`/`\z`, length caps, per-line scanning, prefiltering |
| 03 | Untrusted Patterns | pattern injection, unconditional escaping, literal search |
| 04 | Unicode and Dot Semantics | `u` flag, `\p{...}`, case folding, combining marks |
| 05 | Greedy, Lazy, and Atomic Groups | negated classes, possessive quantifiers, bounded reps |
| 06 | Capture Group Safety | named groups, participation, substitution escapes, zero-width |
| 07 | Engine and Flag Differences | JS vs Python vs RE2 vs grep, anchor and flag semantics |
| 08 | Pattern Testing | positive/negative fixtures, near-misses, perf cases |
| 09 | Performance Budgeting | compile once, alternation order, corpus bounds, ceilings |
| 10 | Extraction Then Validation | regex as lexer, parser as contract, no nested structures |
| 11 | Redaction Patterns in Hot Paths | anchored secret shapes, keep/redact fixtures, budget |
| 12 | Production Rollout Checklist | versioning, disagreement sets, canary, four monitored numbers |

Each rule lives in `skills/NN-name/SKILL.md` with a Hazard section (what
goes wrong), a numbered Checklist (what to check, fail-closed), a Bad/Good
example, and public references (CWE entries, engine documentation, OWASP).

## Pin

| Field | Value |
| --- | --- |
| byteSha256 | `5784a75d6bbd5975da317e17d870de65743d1922adea3b47b8390bae8bf8b7af` |
| stateRoot | `sha256-0710daf9c7c199c84a588892bf540c8c417b3ebe05be099f61c6b08022e31e82` |
| Image | `verification/skills.v5` |
| License | Apache-2.0 |

The image is **reproducible**: `build.mjs` builds it twice in two fresh HOMEs
and fails unless both builds are byte-identical and match this pin.

## Verify offline (no rebuild, no server)

```bash
npm ci --ignore-scripts --no-audit --no-fund
node verify.mjs
```

`verify.mjs` checks that `verification/skills.v5` passes `knolo verify`,
matches `pins.json` byte for byte, that the policy is default-deny with
read-only `box:reader` grants, that all five committed receipt bundles verify
and cite against the image, and that the committed tampered bundle fails
closed. Committed evidence: `verification/receipts/` (five redacted bundles,
their `knolo-verified-answer-v1` citations, and `tampered.verify.json`, the
record of the rejected tamper attempt).

## Replay everything from source (rebuild, mount, query, prove)

```bash
node replay.mjs          # fresh receipts into a temp dir, all assertions
node replay.mjs --record # also refresh verification/receipts/
```

`replay.mjs` does the full circuit with the published packages:

1. Rebuilds the image from `skills/` in a fresh HOME and asserts it is
   byte-identical to the shipped `verification/skills.v5`.
2. Mounts it as a receiver with `knolo mount add` (default-deny policy,
   `box:reader` principal, dedicated audit directory).
3. Starts `@knolo/mcp` over stdio, initializes MCP `2025-11-25`, and lists
   the four read-only tools.
4. Runs five real `knolo_search` queries through the mounted image, takes
   the receipt id each search writes, and runs `knolo receipt export
   --redact`, `knolo receipt verify --pack`, `knolo receipt cite --pack`
   for each one.
5. Tamper test: rewrites a term in one bundle's replayed query result and
   confirms `knolo receipt verify` rejects it (exit 1,
   `V5 query result root mismatch`).

Every step is local. Nothing contacts the Knolo Hub registry.

## Tests

```bash
npm test
```

Six `node:test` cases: the twelve skills have stable `NN-name` identifiers;
every `SKILL.md` carries title, Hazard, Checklist (>= 4 items), Example with
Bad/Good, and References, with no unfinished-work markers; the shipped image
matches the recorded pin byte for byte; the policy is default-deny and
read-only; and every committed bundle is pinned to this image.

## Receipt output (as produced by the recorded run)

```json
{
  "ok": true,
  "version": "knolo-receipt-bundle-v1",
  "type": "openclaw-knolo-query-v1",
  "receiptId": "qr_9c48c3ec09e04f1cbb825580",
  "byteSha256": "5784a75d6bbd5975da317e17d870de65743d1922adea3b47b8390bae8bf8b7af",
  "stateRoot": "sha256-0710daf9c7c199c84a588892bf540c8c417b3ebe05be099f61c6b08022e31e82",
  "principal": "box:reader",
  "redactedCaller": true,
  "integrity": "record-and-replay",
  "decision": "allow"
}
```

```json
{
  "version": "knolo-verified-answer-v1",
  "bundleSha256": "sha256-a9a8bd9db3d673e4f9ad95d7356da8767677b88ffbb899094a1369fac373cdd7",
  "pack": {
    "byteSha256": "5784a75d6bbd5975da317e17d870de65743d1922adea3b47b8390bae8bf8b7af",
    "stateRoot": "sha256-0710daf9c7c199c84a588892bf540c8c417b3ebe05be099f61c6b08022e31e82"
  }
}
```

A receipt is an integrity check on retrieval. It does not mean the rules were
followed, only that these exact rules, at this pin, were returned for this
query.

## Repository layout

```
skills/            twelve rule documents (the pack sources)
verification/      skills.v5, pins.json, policy.json, export-report.json
verification/receipts/   five redacted receipt bundles + tamper record
build.mjs          build with published @knolo/box, twice, deterministically
replay.mjs         rebuild, mount, MCP query, receipt export/verify/cite, tamper
verify.mjs         offline check of the committed artifacts
test/              node:test suite (npm test)
```

## Toolchain

Published npm packages, pinned in `package.json` devDependencies:
`@knolo/box@0.1.4`, `@knolo/cli@6.2.11`, `@knolo/mcp@0.2.6`
(`@knolo/cli@6.2.11` ships `@knolo/core@6.2.7`). Node.js 20 or newer;
developed and tested on Node 24.
