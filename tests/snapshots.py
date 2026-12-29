"""Verify actual Lite output and execute the UI with a matching desktop JerryScript build."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import tempfile

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent / 'entry/src/main/js/default/common/t9'
parser = argparse.ArgumentParser()
parser.add_argument('assets', type=Path, help='assets/js/default from the Lite build')
parser.add_argument('bin', type=Path, help='directory containing jerry and jerry-snapshot')
args = parser.parse_args()
page = args.assets / 'pages/index/index.bc'
for target in ['app', 'pages/index/index']:
    js = (args.assets / (target + '.js')).stat().st_size
    bc = (args.assets / (target + '.bc')).stat().st_size
    print(target, 'JS', js, 'BC', bc)
    if not (0 < js < 1048576 and bc > 0):
        raise RuntimeError('Invalid Lite output')
packed = (SOURCE / 'Packed.js').read_text(encoding='utf8')
raw = page.read_bytes()
import sys
sys.path.insert(0, str(HERE.parent / 'tools'))
from generate import DELTA_ASCII

checks = []
for block in re.findall(r"^    '([^']+)'", packed, re.M):
    if block.encode() not in raw:
        raise RuntimeError('Missing data in snapshot: ' + block[:12])
    head, *rows = block.split('|')
    for row in rows:
        suffix, item = row.split(' ', 1)
        code = (head if head != '00' else '') + suffix
        if ' ' in item:
            _, group = item.split(' ', 1)
            front, encoded, *extended = group.split('~')
            if front:
                first = front[0]
            elif encoded:
                unit = encoded[0]
                delta = DELTA_ASCII.index(unit) if ord(unit) < 127 else ord(unit) - 161 + len(DELTA_ASCII)
                first = chr(0x33ff + delta)
            else:
                first = chr(int(extended[0][:5], 16))
        else:
            first = item
        checks.append([code, first])
assert checks
assert (args.assets / 'common/t9/NOTICE.txt').read_bytes() == (SOURCE / 'NOTICE.txt').read_bytes()
peaks = []
with tempfile.TemporaryDirectory() as folder:
    bridge = Path(folder) / 'bridge.bc'
    step = Path(folder) / 'step.js'
    subprocess.run([args.bin/'jerry-snapshot', 'generate', '-o', bridge, HERE/'prelude.js'], check=True)

    driver = Path(folder) / 'driver.bc'

    def run(js):
        subprocess.run([args.bin/'jerry-snapshot', 'generate', '-o', driver, js],
                       check=True, capture_output=True)
        result = subprocess.run([args.bin/'jerry', '--mem-stats', '--exec-snapshot', bridge,
                                 '--exec-snapshot', page, '--exec-snapshot', driver], capture_output=True, encoding='utf8')
        if result.returncode or 'snapshot OK' not in result.stdout:
            raise RuntimeError((result.returncode, result.stderr, result.stdout, js.read_text(encoding='utf8')[:420]))
        peak = re.search(r'Peak allocated = (\d+)', result.stderr)
        if peak:
            peaks.append(int(peak[1]))

    run(HERE/'smoke.js')
    run(HERE/'limits.js')
    run(HERE/'modes.js')
    run(HERE/'navigation.js')
    print('Interaction peaks', peaks)
    for i in range(0, len(checks), 4):
        step.write_text('var cases = ' + json.dumps(checks[i:i+4], ensure_ascii=False) + ';' + """
page.onInit();
var keys = ['zero','one','two','three','four','five','six','seven','eight','nine'];
for (var i=0;i<cases.length;i++) {
    var code = cases[i][0];
    for (var j=0;j<code.length;j++) { page[keys[+code.charAt(j)]](); }
    for (var n=0;n<32 && page.c0!==cases[i][1];n++) { page.after(); }
    if (page.c0!==cases[i][1]) { throw new Error(code); }
    page.render();
    page.one();
}
print('snapshot OK');
""", encoding='utf8')
        run(step)
print('Checked', len(checks), 'entries, peak bytes', max(peaks) if peaks else 'unavailable')
