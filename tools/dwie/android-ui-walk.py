#!/usr/bin/env python3
"""Find a visible UI element by its exact text (or content description) in a uiautomator dump and print the centre
of its bounds as "x y". Usage: android-ui-walk.py <dump.xml> <text> [--last]. Exit 1 if not found."""
import re, sys, xml.etree.ElementTree as ET
path, text = sys.argv[1], sys.argv[2]
last = '--last' in sys.argv
hits = []
for n in ET.parse(path).iter('node'):
    if n.get('text') == text or n.get('content-desc') == text:
        m = re.match(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]', n.get('bounds', ''))
        if m:
            x1, y1, x2, y2 = map(int, m.groups())
            if x2 > x1 and y2 > y1:
                hits.append(((x1 + x2) // 2, (y1 + y2) // 2))
if not hits:
    sys.exit(1)
x, y = hits[-1] if last else hits[0]
print(x, y)
