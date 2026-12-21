#!/usr/bin/env bash
# Hides what must not appear in a public log or comment (the repository is public):
# email addresses (the owner's, in tags and alert receivers) and Azure GUIDs
# (subscription, tenant, object and resource ids). Reads stdin, writes stdout.
set -euo pipefail
sed -E \
  -e 's/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/<email>/g' \
  -e 's/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/<id>/g'
