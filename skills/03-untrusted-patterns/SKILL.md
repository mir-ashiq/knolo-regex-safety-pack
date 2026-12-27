# Untrusted Patterns and Interpolation

## Hazard

Two distinct injections hide inside "dynamic regex". The first is compiling
a pattern from untrusted input: the attacker writes the pathology, and the
engine executes it (ReDoS, and in some engines, code execution flags). The
second, and far more common, is interpolating untrusted text into a trusted
pattern without escaping: a search term like `.*` or `(` silently becomes
part of the pattern — matching far more than intended, throwing a syntax
error, or opening a backtracking hole. An agent that builds "find this
string" patterns from task input must treat every interpolated value as
hostile syntax until escaped.

## Checklist

1. Never pass untrusted input as the pattern. Compile patterns only from
   constants or reviewed code, and keep the set of allowed operations in
   the pattern (lookarounds, backreferences) explicit.
2. Escape interpolated text unconditionally: use the engine's escape helper
   (`re.escape` in Python, `RegExp.escape` where available), or a manual
   escape of `. ^ $ * + ? ( ) [ ] { } | \ /` — applied to every fragment
   that came from outside the code, every time.
3. Prefer literal search when the intent is "find this string":
   `String.prototype.includes`, `str.find`, or a literal-mode flag beat a
   regex built by interpolation, and they cannot be pathologized.
4. When the untrusted input must shape the pattern (user-supplied filters),
   validate against a strict grammar first: allow a restricted subset
   (literals, one level of alternation, bounded quantifiers) and reject the
   rest with an explanation, rather than sanitizing silently.
5. Treat pattern compilation as an operation with a cost and a failure mode:
   compile once, catch syntax errors explicitly, and never retry compilation
   in a loop over unvalidated input.
6. Keep interpolation visible in review: a pattern string with `${...}` or
   `%s` inside it is a flag that the value's provenance and escaping must be
   checked line by line.

## Example

```text
# Bad: the term is syntax now — ".*" matches everything, "(" breaks it.
new RegExp(userTerm + "!", "g")

# Good: escaped, or better, no regex at all.
new RegExp(escapeRegExp(userTerm) + "!", "g")
input.includes(userTerm)            # when "find the string" is the real intent
```

## References

- CWE-1333 and CWE-74 (injection into a DSL)
- MDN, "Escaping" in the RegExp guide; Python `re.escape`
- OWASP, injection beyond SQL: DSLs are parsers
