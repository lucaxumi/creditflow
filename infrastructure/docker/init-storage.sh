#!/bin/sh
# One-shot local bootstrap; the runtime API never receives administrator credentials.
set -eu
if [ "$S3_ADMIN_KEY" = "$S3_ACCESS_KEY" ] || [ "$S3_ADMIN_SECRET" = "$S3_SECRET_KEY" ]; then
  echo 'Storage administrator and application credentials must be distinct.' >&2
  exit 1
fi
attempt=0
until mc alias set creditflow http://storage:9000 "$S3_ADMIN_KEY" "$S3_ADMIN_SECRET" >/dev/null 2>&1 &&
      mc mb --ignore-existing creditflow/creditflow-documents >/dev/null 2>&1; do
  attempt=$((attempt + 1))
  if [ "$attempt" -ge 30 ]; then echo 'Storage did not initialize.' >&2; exit 1; fi
  sleep 2
done
mc anonymous set none creditflow/creditflow-documents >/dev/null
mc admin policy create creditflow creditflow-documents /bootstrap/document-policy.json >/dev/null
mc admin user add creditflow "$S3_ACCESS_KEY" "$S3_SECRET_KEY" >/dev/null
mc admin policy attach creditflow creditflow-documents --user "$S3_ACCESS_KEY" >/dev/null
echo 'Private document bucket and scoped service identity ready.'
