#!/bin/sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null; then
  echo "Manca Node.js: scaricalo da https://nodejs.org e riprova."
  exit 1
fi
(sleep 2; open "http://localhost:3000/tv") &
node server.js
