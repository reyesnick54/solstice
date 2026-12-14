# ReyBeam Wave 0 wire golden vectors

Fixed fixtures for canonical encoding, identity/hash binding, conflicting beam-id
rejection, and parent/child expiry propagation.

JSON files are the conformance source of truth. Tests hash and compare canonical
**bytes** (`canonicalBytesHex`), never the JSON projection.

Do not edit `canonicalBytesHex` or `beamIdHex` without a deliberate wire-format
version bump and a reviewed vector regeneration.