# Engine and Flag Differences

## Hazard

Regex is not one language. A pattern written for JavaScript fails or
silently changes meaning in grep, in Python, in Go's RE2, in Rust's regex
crate, or in a SQL `REGEXP` — anchors differ, lookbehind support differs,
inline flags differ, `$` before a trailing newline differs, and the POSIX
`[[:alpha:]]` classes do not exist everywhere. Agents move patterns between
contexts constantly (extract from a log in Python, validate in JavaScript,
grep in a shell), and the ported pattern keeps its shape while changing its
meaning.

## Checklist

1. Name the engine every pattern targets, in a comment next to the pattern:
   `# JavaScript (u), Python re, RE2` — and treat a pattern without an
   engine label as untested.
2. Check feature support before using lookbehind (`(?<=...)`), lookarounds,
   backreferences, or `\p{...}`: RE2 and Go reject backreferences and
   lookarounds by design; older JavaScript runtimes lack lookbehind; POSIX
   ERE has neither. The failure is a compile error at best, silent
   difference at worst.
3. Verify anchor semantics per engine: whether `$` matches before a final
   newline (Python, PCRE, JavaScript: yes; Rust regex: no), and whether `^`
   means string or line under the multiline flag. Use `\A`/`\z`/`\Z` where
   available for string-true anchors.
4. Beware inline flag placement: `(?i)` mid-pattern scopes differently
   across engines (PCRE allows it anywhere; JavaScript needs the flag
   argument or scoped `(?i:...)` groups in newer versions). Move the flag to
   the pattern's start or use the API's flag argument.
5. `grep` is not a regex engine target by default: basic regex (BRE) makes
   `+`, `?`, `|`, `(` literals unless escaped; `grep -E` changes the rules
   again; `grep -P` is PCRE. A pattern pasted into a shell pipeline needs
   its dialect named as much as its engine.
6. When a pattern must work in two engines, test it in both, from the same
   fixture file, in CI — and where semantics differ, write two patterns
   with a comment saying why, instead of one pattern that is half-right in
   each.

## Example

```text
# Bad: one pattern pasted across engines — the shape survives, the meaning shifts.
Python:  re.match(r'\bticket\b', line)   # \b is Unicode-aware
JS:      /\bticket\b/.test(line)         # \b is ASCII-aware by default
grep:    grep -E '\bticket\b' line       # ERE \b is a GNU extension

# Good: pick per target, and say so next to the pattern.
/\bticket\b/u.test(line)                # JavaScript, Unicode mode, documented
re.match(r'(?u)\bticket\b', line)       # Python, Unicode mode, documented
grep -P '\bticket\b' line               # grep, PCRE dialect, documented
```

## References

- Regular expression flavors compared (PCRE2, RE2, ECMAScript, POSIX)
- RE2 limitations (no backreferences, no lookarounds)
- GNU grep manual, BRE vs ERE
