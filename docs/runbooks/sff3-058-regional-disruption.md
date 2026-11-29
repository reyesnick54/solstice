# SFF3-058 — Regional infrastructure disruption

1. Fail over to secondary failure domain per Chunk 55 placement policy when configured.
2. Sandbox Hetzner stack does **not** claim geographic HA — treat as full-region loss drill only.
3. Restore databases and evidence from geographically distinct encrypted backups when available.
4. Record measured RTO/RTO in qualification metrics; do not claim zero loss without PITR proof.