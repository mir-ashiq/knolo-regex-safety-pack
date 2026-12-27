# Extraction Then Validation

## Hazard

A regex that extracts a plausible-looking value has not validated it:
`(\d{4})-(\d{2})-(\d{2})` happily extracts `2026-13-45`, and an email-shaped
match can still be syntactically right and semantically wrong for the
operation. The classic failure is using regex to fully validate — or worse,
to parse — a nested structure (JSON, HTML, XML, CSV with quoted fields),
where the grammar is recursive and the regex is not. The safe division of
labor: regex finds the span, a real parser or validator decides what it
means.

## Checklist

1. Treat every capture as unvalidated input: after extraction, run the
   value through the domain check (a date parser, a range check, a lookup)
   before it is used. The regex is the lexer; the parser is the contract.
2. Never parse nested or recursive structures with regex: JSON, HTML, XML,
   and quoted-comma CSV have real parsers in every language. A regex over
   them handles the demo input and breaks on the first nested or escaped
   case in production.
3. Prefer format-plus-semantic checks in sequence:
   extract with the pattern, then parse (`new Date` round-trip,
   `Number.isInteger`, a schema check), and reject with a specific error
   naming the field — not a generic "no match".
4. Anchor extraction patterns to their delimiters so the span cannot grow
   across record boundaries (negated classes, explicit terminators), and
   re-check the extracted length against the domain limit.
5. For identifiers and keys with a checksum or registry (card numbers,
   IBANs, IDs), the regex does format only; the checksum or registry lookup
   is a separate, mandatory step. Format-matching is not existence or
   validity.
6. Log extraction failures with the surrounding context (line number,
   record id), not the raw input, so a malformed record is debuggable
   without re-ingesting it or leaking it into logs.

## Example

```text
# Bad: the regex "validated" the date.
/^(\d{4})-(\d{2})-(\d{2})$/.exec(s)   # accepts 2026-13-45

# Good: regex extracts the span; the parser decides.
const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
if (!m) throw badFormat('date', s.length)
const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
if (d.getUTCMonth() !== +m[2] - 1) throw badValue('date', 'month out of range')
```

## References

- Chomsky hierarchy in practice: regular languages vs context-free grammars
- WHATWG HTML parsing note ("regex cannot parse HTML")
- CWE-20: improper input validation (validation after extraction)
