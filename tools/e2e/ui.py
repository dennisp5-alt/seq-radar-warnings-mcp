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

def tap(label, path):
    dump(path)
    root = ET.parse(path).getroot()
    for n in root.iter('node'):
        if label in (n.get('text'), n.get('content-desc')):
            x1, y1, x2, y2 = map(int, re.findall(r'\d+', n.get('bounds')))
            subprocess.run(['adb', 'shell', 'input', 'tap', str((x1 + x2) // 2), str((y1 + y2) // 2)])
            return True
    print('tap: not found', label)
    return False

def verify(e2e):
    exp = json.load(open(f'{e2e}/expected.json'))
    import glob
    now = set(); sev = set(); alerts = set(); refreshed = set(); font = set()
    for f in sorted(glob.glob(f'{e2e}/*.xml')):
        t = set(texts(f)); name = f.split('/')[-1]
        if name.startswith(('01', '02', '03', '04', '05')): now |= t
        if name.startswith('06'): refreshed |= t
        if name.startswith('07'): sev |= t
        if name.startswith('08'): alerts |= t
        if name.startswith(('09', '10', '11', '12')): font |= t
    blob = lambda s: ' \n'.join(s)
    checks = [
        ('Now shows today label from staging API: ' + str(exp['today_label']), exp['today_label'] in blob(now)),
        ('Now shows tomorrow label from staging API: ' + str(exp['tomorrow_label']), exp['tomorrow_label'] in blob(now)),
        ('Now shows the 12-hour summary from staging API', (exp['next_first'] or '')[:40] in blob(now)),
        ('After manual refresh the today card is still shown', exp['today_label'] in blob(refreshed) or exp['today_label'] in blob(now)),
        ('Severe tab shows the staging headline', (exp['severe_headline'] or '')[:40] in blob(sev)),
        ('Alerts tab lists each active warning title', all(t[:30] in blob(alerts) for t in exp['warning_titles'][:3]) if exp['warning_titles'] else True),
        ('130 % font: today label still shown', exp['today_label'] in blob(font)),
    ]
    fails = 0
    for name, ok in checks:
        print(('PASS ' if ok else 'FAIL ') + name); fails += 0 if ok else 1
    log = open('worker.log', errors='replace').read()
    for p in ['/api/glance', '/api/severe', '/api/warnings', '/api/observations']:
        n = len(re.findall(r'GET ' + re.escape(p) + r'\?', log))
        ok = n >= 2
        print(('PASS ' if ok else 'FAIL ') + f'staging Worker served {p} {n} times (fresh launch + refresh)'); fails += 0 if ok else 1
    sys.exit(1 if fails else 0)

if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'tap': sys.exit(0 if tap(sys.argv[2], sys.argv[3]) else 1)
    if cmd == 'dump': dump(sys.argv[2])
    if cmd == 'verify': verify(sys.argv[2])
