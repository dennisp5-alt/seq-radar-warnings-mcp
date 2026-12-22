"""Structure-only probe of BOM flood-warning rainfall tables. Prints URLs that answer, the table's issue line,
column headings and the rows for four Mooloolah Valley gauges, with every rainfall value masked (#). No values."""
import re, sys, urllib.request, html
GAUGES = ['Landsborough', 'Eudlo', 'Bald Knob', 'Ewen Maddock']
URLS = [f'https://{h}/fwo/{p}.html' for p in ('IDQ60337', 'IDQ60361') for h in ('reg.bom.gov.au', 'www.bom.gov.au')]
URLS += ['https://reg.bom.gov.au/cgi-bin/wrap_fwo.pl?IDQ60337.html']
UA = {'User-Agent': 'Mozilla/5.0 (compatible; SEQ-Weather-research/1.0; +https://github.com/dennisp5-alt/seq-radar-warnings-mcp)'}
cell = re.compile(r'<t[hd][^>]*>(.*?)</t[hd]>', re.S | re.I)
def text(c): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', c))).strip()
def mask(t):
    if re.search(r'\d{1,2}:\d\d|am|pm|Mon|Tue|Wed|Thu|Fri|Sat|Sun|/', t): return t           # times kept
    return re.sub(r'\d+(\.\d+)?', '#', t)
for u in URLS:
    try:
        body = urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=20).read().decode('latin-1')
    except Exception as e:
        print('FAIL', u, str(e)[:100]); continue
    print('\nOK', u, len(body), 'bytes')
    for m in re.findall(r'(?i)(issued at[^<]{0,80}|product\s+IDQ\d+[^<]{0,60}|[^<>]{0,40}(?:hours to|since 9 ?am)[^<]{0,60})', body)[:6]: print('  meta:', text(m))
    rows = re.findall(r'<tr[^>]*>(.*?)</tr>', body, re.S | re.I)
    heads = [r for r in rows if re.search(r'<th', r, re.I)][:3]
    for h in heads: print('  head:', [text(c) for c in cell.findall(h)])
    for r in rows:
        cs = [text(c) for c in cell.findall(r)]
        if cs and any(g.lower() in cs[0].lower() for g in GAUGES): print('  row :', [cs[0]] + [mask(c) for c in cs[1:]])
    links = sorted(set(re.findall(r'href="([^"]+\.(?:txt|xml|json|csv))"', body)))[:8]
    if links: print('  data links:', links)
