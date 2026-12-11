#!/usr/bin/env bash
# Mirror and retention probe for ECMWF open data (status codes only).
for d in 20261203 20261207 20261210 20261211; do
  for p in "00z/ifs/0p25/oper/${d}000000-0h-oper-fc.index" "00z/ifs/0p1/oper/${d}000000-0h-oper-fc.index"; do
    for b in https://storage.googleapis.com/ecmwf-open-data https://ecmwf-forecasts.s3.amazonaws.com https://ecmwf-forecasts.s3.eu-central-1.amazonaws.com; do
      echo "$(curl -s -o /dev/null -w '%{http_code}' "$b/$d/$p") $b/$d/$p"
    done
  done
done
tok=$(curl -s https://planetarycomputer.microsoft.com/api/sas/v1/token/ai4edataeuwest/ecmwf | jq -r .token)
echo "azure token length ${#tok}"
for d in 20261203 20261210; do
  u="https://ai4edataeuwest.blob.core.windows.net/ecmwf/$d/00z/ifs/0p25/oper/${d}000000-0h-oper-fc.index"
  echo "$(curl -s -o /dev/null -w '%{http_code}' "$u?$tok") $u"
done
echo "AWS listing:"; curl -s "https://ecmwf-forecasts.s3.amazonaws.com/?list-type=2&prefix=20261203/00z/ifs/&delimiter=/" | head -c 600; echo
echo "GCS listing:"; curl -s "https://storage.googleapis.com/storage/v1/b/ecmwf-open-data/o?prefix=20261210/00z/ifs/&delimiter=/&maxResults=5" | head -c 600; echo
