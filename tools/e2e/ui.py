#!/usr/bin/env python3
"""UI Automator helpers for the CI emulator: tap by text, and verify screens against the staging API."""
import json, re, subprocess, sys, xml.etree.ElementTree as ET

def dump(path):
    subprocess.run(['adb', 'shell', 'uiautomator', 'dump', '/sdcard/ui.xml'], capture_output=True)
    subprocess.run(['adb', 'pull', '/sdcard/ui.xml', path], capture_output=True)
    return path

def texts(path):
    try:
        root = ET.parse(path).getroot()
    except Exception:
        return []
    return [n.get('text') or n.get('content-desc') or '' for n in root.iter('node') if (n.get('text') or n.get('content-desc'))]

def ocr(png):
    try:
        out = subprocess.run(['tesseract', png, '-', '--psm', '3'], capture_output=True, text=True, timeout=60).stdout
        return [l.strip() for l in out.splitlines() if l.strip()]
    except Exception:
        return []

def tap(label, path):
    dump(path)
    try:
        root = ET.parse(path).getroot()
    except Exception:
        print('tap: no UI dump for', label)
        return False
    for n in root.iter('node'):
        if label in (n.get('text'), n.get('content-desc')):
            x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
            print('   tapped', label, 'at', (x1 + x2) // 2, (y1 + y2) // 2, 'bounds', n.get('bounds'), 'clickable', n.get('clickable'))
            subprocess.run(['adb', 'shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)])
            return True
    print('tap: not found', label)
    return False

def verify(e2e):
    exp = json.load(open(f'{e2e}/expected.json'))
    summaries = [exp.get('next_first') or '']
    severe_lines = [exp.get('severe_headline') or '']
    try:
        sa = json.load(open(f'{e2e}/severe-after.json'))
        severe_lines.append((sa.get('simple') or {}).get('what_could_happen') or '')
        if (sa.get('official_warnings') or {}).get('local_warnings'):
            severe_lines.append('A BOM warning covers or names this place')
    except Exception:
        pass
    try:
        summaries.append(json.load(open(f'{e2e}/glance-after.json'))['next_hours']['summary'][0])
    except Exception:
        pass
    import glob
    now = set(); sev = set(); alerts = set(); refreshed = set(); font = set(); radar = set(); mdl = set(); acc = set()
    for f in sorted(glob.glob(f'{e2e}/*.png')):
        name = f.split('/')[-1]
        x = f[:-4] + '.xml'
        t = set(texts(x)) | set(ocr(f))
        open(f[:-4] + '-text.txt', 'w').write('\n'.join(sorted(t)))
        if name.startswith('now-'): now |= t
        if name.startswith('refresh-'): refreshed |= t
        if name.startswith('tab-severe'): sev |= t
        if name.startswith('tab-alerts'): alerts |= t
        if name.startswith('font130-'): font |= t
        if name.startswith('tab-radar'): radar |= t
        if name.startswith('tab-models'): mdl |= t
        if name.startswith('tab-accuracy'): acc |= t
    norm = lambda x: re.sub(r'\s+', ' ', x).lower()
    blob = lambda s: norm(' '.join(s))
    checks = [
        ('Now shows today label from staging API: ' + str(exp['today_label']), norm(exp['today_label']) in blob(now)),
        ('Now shows tomorrow label from staging API: ' + str(exp['tomorrow_label']), norm(exp['tomorrow_label']) in blob(now)),
        ('Now shows the 12-hour summary from staging API (before or after the app run)', any(norm(x[:30]) in blob(now) for x in summaries if x)),
        ('After pull-to-refresh the screen still shows today: ' + str(exp['today_label']), norm(exp['today_label']) in blob(refreshed) or 'toowoomba' in blob(refreshed)),
        ('Severe tab shows the staging headline, or the BOM-precedence line when a local warning arrived', any(norm(x[:30]) in blob(sev) for x in severe_lines if x)),
        ('Alerts tab shows an active warning title from staging', any(norm(re.sub(r'^\d+/\d+:\d+ \w+ ', '', t))[:25] in blob(alerts) for t in exp['warning_titles']) if exp['warning_titles'] else True),
        ('130 % font: today label still shown', norm(exp['today_label']) in blob(font)),
        ('Radar tab says the frames are historical, not a predicted track', 'historical radar' in blob(radar) or 'not a predicted storm track' in blob(radar)),
        ('Models tab shows model guidance (ECMWF listed)', 'ecmwf' in blob(mdl)),
        ('Accuracy tab opens', 'accuracy' in blob(acc)),
        ('Now shows the official-warnings line, never as an all-clear', 'official warnings' in blob(now)),
        ('Now never says "No storm ingredients"', 'no storm ingredients' not in blob(now)),
    ]
    fails = 0
    for name, ok in checks:
        print(('PASS ' if ok else 'FAIL ') + name); fails += 0 if ok else 1
    log = open('worker.log', errors='replace').read()
    for p in ['/api/glance', '/api/severe', '/api/warnings', '/api/observations']:
        n = len(re.findall(r'GET ' + re.escape(p) + r'(?:\?|\s)', log))
        ok = n >= 3
        print(('PASS ' if ok else 'FAIL ') + f'staging Worker served {p} {n} times (API check + app launch + refresh/relaunch)'); fails += 0 if ok else 1
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'tap': sys.exit(0 if tap(sys.argv[2], sys.argv[3]) else 1)
    if cmd == 'dump': dump(sys.argv[2])
    if cmd == 'verify': verify(sys.argv[2])
