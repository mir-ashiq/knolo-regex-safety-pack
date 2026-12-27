# Bounded Input and Anchors

## Hazard

Two cheap limits prevent most regex incidents, and both are usually missing:
the input is unbounded and the pattern is unanchored. An unanchored pattern
makes the engine retry the match at every position of the input, so cost
scales with length times pattern cost; on a multi-megabyte log line a
moderately expensive pattern becomes a stall. Unbounded input hands the
attacker the exponent. Anchoring and length caps convert "pathological on
adversarial input" into "refuses oversized input" — a failure an agent can
report instead of a hang it cannot.

## Checklist

1. Anchor what you mean: `^` and `$` (or `\A` and `\z` when the engine
   supports them — `$` matches before a trailing newline in several
   languages) turn "find anywhere" into "match the whole thing" and cut the
   retry loop.
2. Know which anchor you wrote: `^`/``$`` are line anchors under multiline
   flags; `\A`/`\z`/`\Z` are string anchors. Picking the wrong one changes
   both correctness and cost.
3. Cap the input length before matching: slice to the largest size the
   pattern is meaningful for (a log level token, an ID, a header value) and
   refuse — loudly — anything longer. The cap must be a stated number, not
   "whatever arrives".
4. When scanning large text, chunk deliberately: match per line
   (`for line of input.split('\n'))`) instead of running an unanchored
   pattern across the whole buffer, and keep the per-line pattern anchored.
5. Prefilter before regex: a substring or character-class check
   (`if (!input.includes('error'))`) rejects most lines without paying for
   the engine at all; the regex then runs only on candidates.
6. Make the bound part of the test: adversarial tests should include input
   at cap − 1, cap, and cap + 1, asserting the oversized case is rejected,
   not matched slowly.

## Example

```text
# Bad: unanchored, unbounded, retried at every position of a 10 MB line.
/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/

# Good: anchored, bounded, prefitered, per-line.
if (line.includes('-')) {
  const s = line.slice(0, 512);
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
}
```

## References

- CWE-1333 (complexity) and CWE-400 (uncontrolled resource consumption)
- MDN RegExp guide, anchors and the `m` flag
- Python `re` docs, `\A`, `\Z` vs `^`, `$`
