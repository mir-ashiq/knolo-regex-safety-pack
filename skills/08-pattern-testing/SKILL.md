# Pattern Testing

## Hazard

A regex without tests is a hypothesis. Most patterns are validated by
running them once on one string that matches — which proves nothing about
the near-misses: the extra space, the uppercase variant, the empty field,
the delimiter inside a quoted value, the Unicode name. The result is a
pattern that works on the example and misfires in production, usually by
matching too much. Patterns need the same discipline as code: explicit
positive and negative cases, boundaries, and adversarial inputs, kept next
to the pattern and run with the suite.

## Checklist

1. Every pattern ships with at least: two strings it must match, two it
   must reject, and the near-miss cases — one character off, empty string,
   delimiter-only, doubled delimiter, trailing whitespace, and the maximum
   length it must accept.
2. Test captures, not just match success: assert the captured groups equal
   the expected values, so a pattern edit that shifts semantics fails the
   test instead of shipping the change silently.
3. Add one adversarial performance case per unbounded-quantifier pattern
   (a repeated near-miss string at the input cap) with a wall-clock
   assertion; a regression in complexity becomes a red test, not an
   incident report.
4. Keep the fixtures as data files or tables next to the pattern, versioned
   with it; a pattern that changes without its fixtures changing is a
   review flag.
5. For extraction patterns, test the full pipeline: fixture in, captures
   out, parser verdict out (the extraction-then-validation rule). The
   pattern's test boundary is the parser, not the regex engine.
6. When porting a pattern to another engine or dialect, run the same
   fixture table against both engines and require identical verdicts; a
   difference is a documented decision, not a surprise.

## Example

```text
# Bad: "it matched the example."
/^([A-Z]{3})-(\d{4,6})$/ tested on "ABC-1234" only

# Good: a fixture table that pins the contract.
match:   ABC-1234        -> ABC, 1234
match:   XYZ-123456      -> XYZ, 123456
reject:  ABC-123         (too short)
reject:  ABC-1234567     (too long)
reject:  abc-1234        (case)
reject:  ABC_1234        (separator)
reject:  ""              (empty)
near:    ABC-1234\u0020  (trailing space) -> reject
```

## References

- Property-based testing applied to parsers and patterns
- CWE-1333 guidance: test with pathological inputs
- Unit test practices for DSLs (a pattern is a program)
