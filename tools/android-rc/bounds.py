import sys, xml.etree.ElementTree as ET
# Prints where the header's Refresh button is on screen (for the status-bar overlap check).
try: r = ET.parse(sys.argv[1]).getroot()
except Exception: sys.exit(0)
for n in r.iter('node'):
    if n.get('content-desc') == 'Refresh weather for selected location': print('   Refresh button bounds', n.get('bounds'))
