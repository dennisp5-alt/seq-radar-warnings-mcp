#!/bin/bash
mkdir -p capdump; cd capdump
A='SEQWeatherIntelligence probe (+https://github.com/dennisp5-alt)'
for u in https://publiccontent-qld-alerts.s3.ap-southeast-2.amazonaws.com/content/Feeds/StormFloodCycloneWarnings/StormWarnings_capau.xml https://publiccontent-gis-psba-qld-gov-au.s3.ap-southeast-2.amazonaws.com/content/Feeds/StormFloodCycloneWarnings/StormWarnings_capau.xml https://publiccontent-gis-psba-qld-gov-au.s3.amazonaws.com/content/Feeds/BushfireCurrentIncidents/bushfireAlert_capau.xml; do
 curl -s -m 40 -A "$A" "$u" -o f.xml; echo "## $(basename $(dirname $u))/$(basename $u) host=$(echo $u|cut -d/ -f3|cut -c1-40) bytes=$(wc -c <f.xml) alerts=$(grep -o '<alert' f.xml|wc -l) info=$(grep -o '<info' f.xml|wc -l) polygons=$(grep -o '<polygon' f.xml|wc -l) cancel=$(grep -o '<msgType>Cancel' f.xml|wc -l) update=$(grep -o '<msgType>Update' f.xml|wc -l) refs=$(grep -o '<references' f.xml|wc -l)"
 cp f.xml "$(basename $(dirname $u))-$(echo $u|cut -d/ -f3|cut -c1-12).xml"
done
curl -s -m 40 -A "$A" https://severeweather.wmo.int/v2/cap-alerts/au-bom-en/rss.xml -o bom-rss.xml; echo "## WMO BOM rss bytes=$(wc -c < bom-rss.xml) items=$(grep -o '<item' bom-rss.xml|wc -l)"
python3 - <<'PY'
import re,urllib.request,os
x=open('bom-rss.xml').read()
items=re.findall(r'<item>(.*?)</item>',x,re.S)
n=0
for it in items:
    t=re.search(r'<title>(.*?)</title>',it,re.S);l=re.search(r'<link>(.*?)</link>',it,re.S)
    title=(t.group(1) if t else '').strip();link=(l.group(1) if l else '').strip()
    if n<40:print('## item',title[:110],'|',link[:120])
    if re.search(r'(?i)queensland|qld|thunderstorm|severe weather',title) and n<12:
        try:
            req=urllib.request.Request(link,headers={'User-Agent':'SEQWeatherIntelligence probe'});c=urllib.request.urlopen(req,timeout=30).read().decode('utf-8','replace')
            fn='bom-cap-%02d.xml'%n;open(fn,'w').write(c)
            g=lambda tag:re.findall(r'<(?:\w+:)?'+tag+r'>(.*?)</(?:\w+:)?'+tag+'>',c,re.S)
            print('##   CAP',fn,'msgType',g('msgType')[:1],'status',g('status')[:1],'event',g('event')[:1],'expires',g('expires')[:1],'refs',[r[:80] for r in g('references')][:1],'polygons',len(g('polygon')),'areaDesc',[a[:50] for a in g('areaDesc')][:3])
        except Exception as e:print('##   fetch fail',e)
    n+=1
PY
ls -la | head -30
