#!/usr/bin/env bash
# One bounded IGRA2 acquisition (owner approval 1 Jan 2027). Same steps and order as .github/workflows/dwie-igra2.yml,
# callable from dwie-probe.yml (task igra2), which GitHub can dispatch from a branch.
# Order: approval gate -> ledger reservation -> downloads (size-capped) -> settlement (always) -> store unmodified.
set -euo pipefail
RUN="igra2:${GITHUB_RUN_ID:-local}:${GITHUB_RUN_ATTEMPT:-1}"
node --input-type=module -e "import { requireApproval } from './dwie/approvals.js'; requireApproval('igra2_fetch');"
node tools/dwie/ledger-cli.mjs reserve-archive "$RUN" 60000000 "IGRA2 y2d listing + 94578 + 94510"
W=/tmp/igra2; mkdir -p "$W"; REQ=0
settle() {
  node -e "const fs=require('fs');const s=fs.readdirSync('$W').filter(f=>/\.zip$|listing\.html$/.test(f)).reduce((a,f)=>a+fs.statSync('$W/'+f).size,0);fs.writeFileSync('$W/report.json',JSON.stringify({resources:{downloaded_bytes:s,requests:$REQ,failed_requests:0,refused_reservations:0}}))"
  node tools/dwie/ledger-cli.mjs settle-archive "$RUN" "$W/report.json"
}
trap settle EXIT
BASE="https://www.ncei.noaa.gov/data/integrated-global-radiosonde-archive/access/data-y2d/"
UA='SEQWeatherIntelligence-DWIE/0.4 (research; bounded IGRA2 fetch)'
REQ=1; curl -sS --fail --max-filesize 20000000 -A "$UA" -D "$W/listing.headers" -o "$W/listing.html" "$BASE"
for ID in ASM00094578 ASM00094510; do
  NAMES=$(grep -oE "${ID}-data-beg[0-9]{4}\.txt\.zip" "$W/listing.html" | sort -u || true)
  N=$(printf '%s' "$NAMES" | grep -c . || true)
  if [ "$N" -ne 1 ]; then echo "expected exactly one y2d file for $ID, found $N: $NAMES"; exit 1; fi
  REQ=$((REQ+1)); curl -sS --fail --max-filesize 20000000 -A "$UA" -D "$W/$NAMES.headers" -o "$W/$NAMES" "$BASE$NAMES"
  echo "$BASE$NAMES" > "$W/$NAMES.url"
done
(cd "$W" && sha256sum ./*.zip listing.html | tee sha256.txt)
T=$(date -u +%Y%m%dT%H%MZ); D="docs/dwie/soundings/igra2-$T"; mkdir -p "$D"
cp "$W"/*.zip "$W"/*.headers "$W"/*.url "$W/sha256.txt" "$D/"
node -e "
const fs=require('fs');const d='$D';
const h=n=>Object.fromEntries(fs.readFileSync(d+'/'+n,'utf8').split(/\r?\n/).filter(l=>/^(last-modified|etag|content-length|content-type|date):/i.test(l)).map(l=>[l.split(':')[0].toLowerCase(),l.slice(l.indexOf(':')+1).trim()]));
const files=fs.readdirSync(d).filter(f=>f.endsWith('.zip'));
fs.writeFileSync(d+'/SOURCE.json',JSON.stringify({archive:'IGRA2 (NOAA NCEI Integrated Global Radiosonde Archive, version 2)',
 citation:'Durre, I., X. Yin, R. S. Vose, S. Applequist, J. Arnfield (2016): Integrated Global Radiosonde Archive (IGRA), Version 2. NOAA NCEI.',
 licence:'NOAA open data',approval:'owner, 1 Jan 2027 acceptance review item 3',run:'$RUN',retrieved_utc:new Date().toISOString(),
 listing_headers:h('listing.headers'),files:files.map(f=>({file:f,url:fs.readFileSync(d+'/'+f+'.url','utf8').trim(),bytes:fs.statSync(d+'/'+f).size,http:h(f+'.headers')})),
 sha256:fs.readFileSync(d+'/sha256.txt','utf8').trim().split('\n')},null,1));"
echo "stored in $D"
