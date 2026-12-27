# Unicode and Dot Semantics

## Hazard

Regex operates on text, and text is Unicode. The plain dot does not match
line terminators unless told to; without the `u` flag in JavaScript, `.` and
classes count UTF-16 code units, so an emoji or a CJK extension character is
"two characters" and `[A-Z]`-style assumptions drift; case-insensitive
matching folds `k`, `K`, and the Kelvin sign into one match; and combining
marks mean "one visible character" can be multiple code points. Patterns
tested only on ASCII pass review and then misbehave on real names, real
paths, and real log lines in every script that is not English.

## Checklist

1. Turn on Unicode mode where it exists (`/u` in JavaScript, `(?u)` in PCRE,
   Python's `str` patterns are Unicode by default) and know what changed:
   `.` counts code points, classes gain Unicode ranges, and surrogate pairs
   stop splitting.
2. Prefer Unicode property escapes over hand-rolled ranges: `\p{L}` for
   letters, `\p{N}` for numbers, `\p{Lu}` for uppercase — with the `u` flag
   they express the intent and survive new Unicode versions better than
   `[a-zA-Z]` copied from an old snippet.
3. Decide the dot's behavior explicitly: line terminators are excluded by
   default; `s`/`(?s)` includes them. For structured matching (one record
   per line), the default is usually right and `.` over the whole buffer is
   usually wrong.
4. Expect case folding surprises under `i`: `k` matches `K` and `K`
   (Kelvin); `ss` may match `ß` in some locales/engines. When the match is
   an identifier or key, fold explicitly (`toLowerCase` then compare) rather
   than trusting the flag.
5. Account for combining marks and normalization: "one character" is not
   one code point for `é` written as `e` + U+0301. Normalize input once
   (NFC or NFD, chosen and documented) before matching, and test with both
   forms.
6. Test with non-ASCII fixtures in the suite: CJK, emoji (including ZWJ
   sequences), Cyrillic, and combining-mark forms. A suite that only tests
   ASCII certifies nothing about Unicode.

## Example

```text
# Bad: counts UTF-16 code units; splits emoji; ASCII-only assumption.
/^.{1,20}$/.test(name)

# Good: code points, any script's letters, explicit length in code points.
/^[\p{L}\p{N} _.'-]{1,20}$/u.test(name.normalize('NFC'))
```

## References

- MDN, Unicode property escapes and the `u`/`v` flags
- Unicode Standard, UAX #15 (Normalization Forms)
- ECMAScript specification, RegExp `u` mode semantics
