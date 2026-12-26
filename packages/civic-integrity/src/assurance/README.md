# Civic integrity assurance (SkyRey Wave 11)

Civic-specific assurance artefacts for SkyRey extend the repository-wide owners
(`packages/sunrey-chain/src/assurance`, formal models, fuzz targets) — they do
not replace them.

- **Threat register:** `docs/architecture/threat-models/skyrey-threat-register.json`
- **Checker:** `scripts/check-skyrey-threat-coverage.mjs` (`npm run check:skyrey-threats`)
- **Human models:** `docs/architecture/threat-models/SKYREY_CIP_THREAT_MODEL.md` and testimony vault STRIDE doc