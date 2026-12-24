# Following civic events

`GET /v1/integrity/events` streams CIP and SkyRey events as Server-Sent Events. Channels and payloads
are specified in `api/sunrey-civic-events-v1.asyncapi.yaml`.

- `subscribe=civicClaimStatusChanged,skyreyEpochEmitted` limits the channels.
- Each event's SSE `id` is its sequence number. Reconnect with `Last-Event-ID` (or `fromSequence`) to
  resume without gaps.
- `format=json` returns one replay page as a `cip.api_envelope.v1` body with `data.events`.
- Replaying more than the last 1000 events needs the `civic:stream` developer scope.

Every event is itself a `cip.api_envelope.v1` envelope, so it can be verified offline like any other
response. Verification-epoch counts are released with differential privacy; no event carries a
verifier, ballot, nullifier or reward linked to an identity (I3). Measure-result channels do not exist
while measure publication is disabled.
