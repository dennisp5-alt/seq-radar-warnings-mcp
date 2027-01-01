#!/usr/bin/env bash
# One bounded download of the IGRA2 station list (owner approval 1 Jan 2027, item 7). Approval gate -> ledger
# reservation -> size-capped download -> settlement (always) -> stored unmodified with HTTP metadata and checksum.
set -euo pipefail
RUN="igra2-stations:${GITHUB_RUN_ID:-local}:${GITHUB_RUN_ATTEMPT:-1}"
node --input-type=module -e "import { requireApproval } from './dwie/approvals.js'; requireApproval('igra2_fetch');"
node tools/dwie/ledger-cli.mjs reserve-archive "$RUN" 10000000 "IGRA2 station list"
W=/tmp/igra2s; mkdir -p "$W"; REQ=0
settle() {
  node -e "const fs=require('fs');const f='$W/igra2-station-list.txt';const s=fs.existsSync(f)?fs.statSync(f).size:0;fs.writeFileSync('$W/report.json',JSON.stringify({resources:{downloaded_bytes:s,requests:$REQ,failed_requests:0,refused_reservations:0}}))"
  node tools/dwie/ledger-cli.mjs settle-archive "$RUN" "$W/report.json"
}
trap settle EXIT
URL="https://www.ncei.noaa.gov/data/integrated-global-radiosonde-archive/doc/igra2-station-list.txt"
REQ=1; curl -sS --fail --max-filesize 10000000 -A 'SEQWeatherIntelligence-DWIE/0.4 (research; bounded IGRA2 fetch)' -D "$W/igra2-station-list.txt.headers" -o "$W/igra2-station-list.txt" "$URL"
T=$(date -u +%Y%m%dT%H%MZ); D="docs/dwie/soundings/igra2-stations-$T"; mkdir -p "$D"
cp "$W"/igra2-station-list.txt "$W"/igra2-station-list.txt.headers "$D/"
(cd "$D" && sha256sum igra2-station-list.txt > sha256.txt)
node -e "
const fs=require('fs');const d='$D';
const h=Object.fromEntries(fs.readFileSync(d+'/igra2-station-list.txt.headers','utf8').split(/\r?\n/).filter(l=>/^(last-modified|etag|content-length|content-type|date):/i.test(l)).map(l=>[l.split(':')[0].toLowerCase(),l.slice(l.indexOf(':')+1).trim()]));
fs.writeFileSync(d+'/SOURCE.json',JSON.stringify({archive:'IGRA2 station list (NOAA NCEI)',url:'$URL',citation:'Durre, I., X. Yin, R. S. Vose, S. Applequist, J. Arnfield (2016): Integrated Global Radiosonde Archive (IGRA), Version 2. NOAA NCEI.',
 licence:'NOAA open data',approval:'owner, 1 Jan 2027 deep-profile acceptance, item 7',run:'$RUN',retrieved_utc:new Date().toISOString(),bytes:fs.statSync(d+'/igra2-station-list.txt').size,http:h,sha256:fs.readFileSync(d+'/sha256.txt','utf8').trim()},null,1));"
echo "stored in $D"
