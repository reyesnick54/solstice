#!/bin/sh
# A mounted disk belongs to root. Hand it to the service user, then drop every
# privilege before any SunRey code runs.
set -eu
data="${SUNREY_TESTNET_DATA_DIR:-/var/lib/sunrey}"
mkdir -p "$data"
if [ "$(id -u)" = "0" ]; then
  chown 65532:65532 "$data"
  chmod 0700 "$data"
  exec setpriv --reuid=65532 --regid=65532 --clear-groups --inh-caps=-all --no-new-privs "$0" "$@"
fi
cd /app
exec node --experimental-strip-types --disable-warning=ExperimentalWarning services/sunrey-testnet/src/main.ts
