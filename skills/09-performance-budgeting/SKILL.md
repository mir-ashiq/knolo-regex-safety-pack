# Performance Budgeting

## Hazard

A pattern that is correct on ten lines can be ruinous on ten million. Cost
in regex comes from three multiplications: input length × retry positions ×
backtracking paths. Agents paste patterns into loops over logs, chat
transcripts, and file trees, where the per-call cost nobody measured becomes
the outage. Performance must be budgeted like memory: measured on realistic
sizes, bounded at the call site, and monitored after deployment.

## Checklist

1. Measure before shipping: run the pattern on a realistic corpus (the
   actual log format, the actual message sizes) and record matches/second.
   A pattern with no measurement has no performance claim.
2. Compile once, use many: hoist pattern compilation out of loops and hot
   paths (module-level constants, compiled-ahead objects). Recompiling per
   iteration is a silent multiplier some engines cache and others do not.
3. Order alternations by likelihood and disambiguity: put the common and
   prefix-distinct branches first (`(?:error|warn)` beats
   `(?:.*error|warn)`); engines that try branches left to right pay for
   every dead branch.
4. Prefilter with cheaper operations: substring checks, prefix tests, and
   early length gates reject most inputs before the engine runs —
   especially effective when only a small fraction of lines can match.
5. Bound the corpus, not just the call: streaming matchers (per line, per
   record) with explicit caps beat whole-buffer scans; a matcher that
   receives "the whole file" has already accepted unbounded work.
6. Watch the aggregate: per-call budgets multiply by calls per second.
   Compute the deployment ceiling (calls/s × cost/call) and add an alert or
   backpressure for when the budget is exceeded, so degradation is visible
   before the pager is.

## Example

```text
# Bad: recompiled per line, unanchored, scanning a whole buffer each time.
for (const line of lines) new RegExp(term).test(buffer)

# Good: compiled once, anchored, prefitered, per line, budgeted.
const RE = /^ERROR\s+\[(?<cat>[a-z-]+)\]/;        // compiled once
const start = Date.now(); let n = 0;
for (const line of lines) {
  if (!line.startsWith('ERROR')) continue;         // cheap gate
  RE.exec(line) && n++;
  if (Date.now() - start > 200) throw new Error('scan budget exceeded');
}
```

## References

- RE2 automaton approach (linear-time guarantees)
- Profiling regex in practice (engine docs: Python `re`, PCRE2 JIT, V8)
- CWE-400: resource consumption from unbounded work
