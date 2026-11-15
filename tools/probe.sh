#!/bin/bash
mkdir -p capdump; cd capdump
for f in StormWarnings_capau.xml-publicconte.xml; do :; done
for f in *.xml; do echo "## $f bytes=$(wc -c <$f) alerts=$(grep -oE '<([a-z]+:)?alert[ >]' $f|wc -l) polygons=$(grep -oE '<([a-z]+:)?polygon>' $f|wc -l) circles=$(grep -oE '<([a-z]+:)?circle>' $f|wc -l) cancel=$(grep -oE 'msgType>Cancel' $f|wc -l) geocode=$(grep -oE '<([a-z]+:)?geocode>' $f|wc -l) root=$(head -c 300 $f | tr '\n' ' ' | cut -c1-200)"; done
python3 - <<'PY'
import re,urllib.request
x=open('bom-rss.xml').read()
items=re.findall(r'<item>(.*?)</item>',x,re.S)
k=0
for it in items:
    title=re.search(r'<title>(.*?)</title>',it,re.S).group(1).strip();link=re.search(r'<link>(.*?)</link>',it,re.S).group(1).strip()
    if not re.search(r'Darling Downs|Granite Belt|Greater Brisbane|Queensland|Southeast Coast|Condamine|Warrill|Logan|Wide Bay|Capricornia',title):continue
    if k>=30:break
    try:
        c=urllib.request.urlopen(urllib.request.Request(link,headers={'User-Agent':'SEQWeatherIntelligence probe'}),timeout=30).read().decode('utf-8','replace')
    except Exception as e:print('## fail',e);continue
    fn='qld-%02d.xml'%k;open(fn,'w').write(c);k+=1
    g=lambda tag:re.findall(r'<(?:\w+:)?'+tag+r'>(.*?)</(?:\w+:)?'+tag+'>',c,re.S)
    print('##',fn,'|',title[:90],'| type',g('msgType')[:1],'sent',g('sent')[:1],'exp',g('expires')[:1],'poly',len(g('polygon')),'geocode',len(g('geocode')),'refs',len(g('references')))
PY
