# Greedy, Lazy, and Atomic Groups

## Hazard

Quantifiers choose how much to eat, and the default choice surprises
everyone once: `.*` is greedy, so `<(.*)>` on `<a><b>` captures `a><b` —
everything up to the LAST `>` — not `a`. The lazy fix `.*?` is correct here
but introduces its own cost: on failing input, lazy quantifiers with a
trailing context can degrade badly, expanding at each position. The
mechanism matters for both correctness (wrong capture) and performance
(unexpected backtracking), and the difference between greedy, lazy, and
atomic must be a deliberate choice in every pattern with an unbounded
quantifier.

## Checklist

1. Say what you mean instead of "anything": `[^<>]*`, `[^"\n]*`,
   `[^\s]+` stop at the delimiter by construction and remove the ambiguity
   the greedy dot creates. A negated class is usually both faster and more
   correct than `.*?`.
2. Use lazy quantifiers (`.*?`, `.+?`) when the intent is "shortest match up
   to a terminator", and verify with a test that the greedy version would
   fail — the pair of tests documents the decision.
3. Know the failure mode of lazy: `^.*?X$` on input without `X` still tries
   every expansion at every position. Lazy is not cheap; it is differently
   expensive. Bound it with a negated class or an anchor when input is
   untrusted.
4. Use atomic groups or possessive quantifiers where supported —
   `(?>...)`, `a++` — to forbid backtracking into a matched segment; this is
   both a performance tool and a correctness statement ("once matched, this
   part is final"). Re-test semantics: atomic can reject strings the
   backtracking version accepted.
5. Prefer bounded quantifiers (`.{1,64}`) over unbounded ones whenever a
   realistic maximum exists; they cap both greed and runtime.
6. In review, flag every `.*` and `.*?` and demand a justification or a
   negated-class replacement. The dot-star is the most copied and least
   examined fragment in regex history.

## Example

```text
# Bad: greedy dot captures across delimiters.
<(.*)>            on "<a><b>"  ->  captures "a><b"

# Good: negated class stops at the delimiter by construction.
<([^<>]*)>        on "<a><b>"  ->  captures "a", second match "b"
```

## References

- PCRE2 documentation, atomic groups and possessive quantifiers
- MDN RegExp guide, quantifier greediness
- Python `re`, `(?...)` special constructs
