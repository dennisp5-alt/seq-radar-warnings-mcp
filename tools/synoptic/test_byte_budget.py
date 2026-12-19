# Local test of the byte budget against a fake HTTP server: honoured ranges, ignored ranges, partial and oversize responses.
import os, sys, threading, http.server, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))   # the script's own folder (python3 -I leaves it off the path)
os.environ['SYN_MAX_GB'] = str(3000 / 1e9)       # 3,000-byte allowance
import preserve as p
DATA = bytes(range(256)) * 40                    # 10,240 bytes
MODE = {'m': 'ok'}
class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        rng = self.headers.get('Range'); a, b = map(int, rng.split('=')[1].split('-')) if rng else (0, len(DATA) - 1)
        if MODE['m'] == 'ignore':
            self.send_response(200); self.send_header('Content-Length', str(len(DATA))); self.end_headers(); self.wfile.write(DATA); return
        body = DATA[a:b + 1]
        if MODE['m'] == 'partial': body = body[:len(body) // 2]
        if MODE['m'] == 'oversize': body = DATA[a:b + 200]
        self.send_response(206); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f'http://127.0.0.1:{srv.server_port}/f'
def fresh(limit): p.BUDGET = p.ByteBudget(limit); p.STATS.update(bytes=0, requests=0, retries=0, failed=0)
res = {}
fresh(3000); b = p.get(url, (0, 999)); res['ok'] = (len(b), p.BUDGET.used, p.BUDGET.reserved)
try: p.get(url, (0, 2499)); res['over'] = 'sent!'
except p.BudgetStop as e: res['over'] = ('stopped before sending', p.BUDGET.used, p.BUDGET.reserved)
fresh(3000); MODE['m'] = 'ignore'
try: p.get(url, (0, 99)); res['ignore'] = 'accepted!'
except p.BudgetStop as e: res['ignore'] = ('stopped', p.BUDGET.used)
fresh(3000); MODE['m'] = 'oversize'
try: p.get(url, (0, 99)); res['oversize'] = 'accepted!'
except p.BudgetStop as e: res['oversize'] = ('stopped', p.BUDGET.used)
fresh(3000); MODE['m'] = 'partial'
try: p.get(url, (0, 999), tries=5); res['partial'] = 'accepted!'
except p.BudgetStop as e: res['partial'] = ('stopped before exceeding', p.BUDGET.used, p.STATS['retries'])
except RuntimeError as e: res['partial'] = ('gave up', p.BUDGET.used)
# concurrency: 10 threads x 400-byte ranges against a 3,000 allowance: at most 7 can be sent
fresh(3000); MODE['m'] = 'ok'; sent = []; stopped = []
def w(i):
    try: p.get(url, (i * 400, i * 400 + 399)); sent.append(i)
    except p.BudgetStop: stopped.append(i)
ts = [threading.Thread(target=w, args=(i,)) for i in range(10)]; [t.start() for t in ts]; [t.join() for t in ts]
res['concurrent'] = (len(sent), len(stopped), p.BUDGET.used, p.BUDGET.used <= 3000)
print(json.dumps(res, indent=1))
