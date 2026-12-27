# Catastrophic Backtracking

## Hazard

Some patterns blow up exponentially on non-matching input: nested quantifiers
like `(a+)+` or `(a|a)*` make the engine try an exponentially growing number
of ways to split the same characters before it can conclude "no match". A
60-character input can hang a matching operation for hours — and the pattern
looks innocent, passes every test on matching input, and only detonates on
the adversarial or malformed string an agent did not anticipate. When the
regex runs on a request path, a log pipeline, or an agent loop, this is a
denial-of-service primitive (CWE-1333).

## Checklist

1. Reject nested quantifiers over the same character class — `(a+)+`,
   `(a*)*`, `(\w+)*`, `(a|a)*` — in review, in any engine that backtracks
   (PCRE, JavaScript, Python `re`, Java, .NET). The outer repetition of an
   inner unbounded group is the signature.
2. Prefer forms that cannot re-split the same text: a single quantifier
   (`a+`), a bounded inner class (`[a-z]+` once), or an alternation whose
   branches start with distinct characters (`(?:abc|abd)` instead of
   `(a|a)`).
3. Where the engine offers them, use atomic groups or possessive quantifiers
   (`(?>a+)`, `a++`) to cut backtracking paths — and test that the match
   semantics you needed survive the cut.
4. Consider a linear-time engine for untrusted input (RE2, Rust `regex`,
   Go's regexp): no backtracking means no exponential blowup, at the cost of
   no lookarounds and no backreferences. Weigh that trade explicitly.
5. Fuzz every new pattern with adversarial inputs before shipping: repeated
   near-miss characters (`a` × 50 + `X`), overlapping alternation prefixes,
   and inputs one character short of a match. A pattern that survives is a
   pattern that was tested, not a pattern that is safe by inspection.
6. Bound the wall-clock cost at the call site when the engine allows
   (timeout parameters, cancellation, or size caps) — defense in depth, not
   a substitute for a non-pathological pattern.

## Example

```text
# Bad: exponential on "aaaa...aX" — the engine tries every split.
^(a+)+$

# Good: one quantifier, anchored, same intended language.
^a+$

# Better for untrusted input: a linear-time engine, bounded length.
RE2::FullMatch(input.substr(0, 4096), "^a+$")
```

## References

- CWE-1333: Inefficient Regular Expression Complexity
- OWASP ReDoS (Regular Expression Denial of Service)
- Russ Cox, "Regular Expression Matching Can Be Simple And Fast"
