# Capture Group Safety

## Hazard

Capture groups are where regex meets the rest of the program, and the
boundary is fragile: group indices shift when someone edits an alternation
three lines up; a group that did not participate in the match reads as
`undefined`/`None`/empty depending on the language; and substitution with
captures has per-language escape rules (`$1` vs `\1`, `$&`, `$0` hazards)
that turn a rewrite into silent corruption. Zero-width matches add the
classic loop: `replaceAll` with a pattern that can match empty advances by
one character per match or loops forever, depending on the engine.

## Checklist

1. Prefer named groups (`(?<id>[0-9]+)`) whenever the engine supports them;
   code that reads `m.groups.id` survives pattern edits that index-based
   access (`m[3]`) would not.
2. After an alternation change, re-verify every indexed reference: a branch
   added before an existing group shifts its number. A test that asserts
   the captured value (not just "matches") catches the shift.
3. Handle the non-participating group explicitly: in an alternation like
   `(?:(?<a>x)|(?<b>y))`, exactly one of `a`/`b` participated; check for
   `undefined`/`None` before use, and fail closed rather than coercing to a
   default string.
4. Learn the engine's substitution escapes before writing a replacement:
   JavaScript `$1`, `$<name>`, `$$`; Python `\1`, `\g<name>`; sed `\1`;
   PCRE `$1` or `\1` by mode. Mixing them yields literal `$1` in the output
   or a syntax error, and backreferences into a non-participating group are
   errors in some engines and empty strings in others.
5. Guard zero-width matches in replacement and split: a pattern like `x*`
   matches empty at every position. Use patterns that require at least one
   character, or the engine's "advance by one on empty match" semantics —
   and test with input where the match is empty (start of string, repeated
   separators).
6. Do not build structured output from captures alone: capture the span,
   then parse and validate it (see the extraction-then-validation rule).
   A date regex that captures `2026-13-45` has "worked"; the parser is what
   rejects it.

## Example

```text
# Bad: index shifts when the pattern gains a branch; silent undefined.
m = /^(\w+)\s+(\d+)\s+(.*)$/.exec(line); use(m[3])

# Good: named groups, participation checked, span revalidated.
m = /^(?<level>\w+)\s+(?<pid>\d+)\s+(?<msg>.+)$/.exec(line)
msg = m?.groups?.msg ?? fail('no message captured')
```

## References

- MDN, named capture groups and `String.replace` patterns
- Python `re`, group numbering and `\g<name>`
- PCRE2, non-participating capture group semantics
