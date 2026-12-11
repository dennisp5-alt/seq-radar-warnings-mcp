#!/usr/bin/env bash
# Mirror and stream probe for ECMWF open data (listings only).
for p in 20261210/18z/ifs/0p25/ 20261210/18z/ifs/0p25/oper/ 20261210/18z/ifs/0p25/scda/ 20261210/00z/ifs/0p25/oper/; do
  echo "== $p"; curl -s "https://storage.googleapis.com/storage/v1/b/ecmwf-open-data/o?prefix=$p&delimiter=/&maxResults=8&fields=prefixes,items(name,size)" | jq -c '.prefixes, [.items[]?|.name+" "+.size]'
done
