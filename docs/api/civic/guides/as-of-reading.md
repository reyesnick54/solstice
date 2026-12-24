# Reading the civic record as of a date

Every Integrity API read (`/v1/integrity/*`) takes `asOf`, a canonical UTC instant with millisecond
precision such as `2026-05-31T00:00:00.000Z`. Omit it to read "now"; the instant actually served is
echoed in the envelope's `asOf` field.

`mode` chooses the bitemporal view:

- `asKnown` — what SunRey knew at `asOf` (the default).
- `asPublished` — what had been published at `asOf`.

The same `asOf`, `mode` and data always give the same `envelopeDigest`, so the digest works as an ETag
and as a commitment you can quote.

## Rebuild a date yourself

1. Page through `GET /v1/integrity/export?asOf=…` (developer scope `civic:export`) and concatenate the
   NDJSON pages.
2. Run `sunrey-verify asof export.ndjson --snapshot-digest <graphSnapshotDigest>`. It recomputes every
   record digest, the manifest digest and the graph snapshot digest from the records alone.

## Check one response

Save any response body and run `sunrey-verify envelope response.json`. For an evidence leaf, request
`GET /v1/integrity/evidence-batches/{root}?leaf=<digest>` and run `sunrey-verify inclusion` on it.
The explorer's claim page does the same checks in the browser.

Directories are alphabetical. Ranking and comparison query parameters (`sort`, `order`, `top`,
`rank`, `filter`, `compare`, …) are refused with `INVALID_REQUEST` (I4).
