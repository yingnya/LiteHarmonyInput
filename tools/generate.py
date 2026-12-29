"""Build the runtime index offline. --source refreshes base.txt from pinyin-data."""
import argparse
import hashlib
import re
import unicodedata
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'data'
OUT = ROOT / 'entry/src/main/js/default/common/t9/Packed.js'
PIN = '6170ab4ff7c9740fe765b1d35e6d3ad43554dd02874199388db513c44dcddf9d'
DELTA_ASCII = '!#$%&()*+,-./0123456789:;=?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{}'
KEYS = str.maketrans('abcdefghijklmnopqrstuvwxyz', '22233344455566677778889999')


def gb2312():
    for high in range(0xb0, 0xf8):
        for low in range(0xa1, 0xff):
            yield from bytes([high, low]).decode('gb2312', 'ignore')


def refresh(source):
    raw = source.read_bytes().replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != PIN:
        raise ValueError('Expected pinyin-data v0.15.0 pinyin.txt')
    pairs = re.findall(r'^U\+([A-F0-9]+): ([^ ,]+)', raw.decode(), re.M)
    first = {chr(int(cp, 16)): py for cp, py in pairs}

    def by_reading(characters):
        readings = defaultdict(str)
        for ch in characters:
            py = unicodedata.normalize('NFD', first[ch]).replace('u\u0308', 'v')
            readings[re.sub('[^a-z]', '', py)] += ch
        return ''.join(k + ' ' + readings[k] + '\n' for k in sorted(readings))

    gb = list(gb2312())
    extra = sorted(set(standard_chars()) - set(gb))
    return by_reading(gb), by_reading(extra)


def rows(name):
    for line in (DATA / name).read_text(encoding='utf8').splitlines():
        if line.strip() and not line.startswith('#'):
            yield line.split()


def standard_chars():
    chars = ''.join((DATA / 'standard.txt').read_text(encoding='utf8').split())
    if len(chars) != 6500 or len(set(chars)) != 6500:
        raise ValueError('Expected 6,500 distinct standard characters')
    return chars


def pack_chars(group, front):
    # Keep curated ranks, then use sorted code-point deltas for the remaining characters.
    def deltas(chars):
        previous = 0x33ff
        result = []
        for ch in sorted(chars):
            delta = ord(ch) - previous
            previous = ord(ch)
            result.append(DELTA_ASCII[delta] if delta < len(DELTA_ASCII)
                          else chr(161 + delta - len(DELTA_ASCII)))
        return ''.join(result)

    tail = set(group) - set(front)
    extended = {ch for ch in tail if ord(ch) > 0xffff}
    tail -= extended
    result = front + '~' + deltas(tail)
    if extended:
        result += '~' + ''.join(format(ord(ch), '05x') for ch in sorted(extended))
    return result


def build(expanded=False):
    primary, chars, order = {}, {}, {}
    for py, group in rows('base.txt'):
        chars[py] = group
        primary.update(dict.fromkeys(group, py))
    if len(primary) != 6763 or set(primary) != set(gb2312()):
        raise ValueError('base.txt must cover both GB 2312 levels')
    standard = set(standard_chars())
    supplemental = {}
    for py, group in rows('standard-readings.txt'):
        chars[py] = chars.get(py, '') + group
        supplemental.update(dict.fromkeys(group, py))
    if set(supplemental) != standard - set(primary):
        raise ValueError('Supplemental readings must cover the non-GB 2312 standard characters')
    primary.update(supplemental)
    priority = dict(rows('priority.txt'))
    for py, front in rows('priority.txt'):
        if py in order:
            raise ValueError('Repeated priority: ' + py)
        order[py] = len(order)
        chars[py] = ''.join(dict.fromkeys(front + chars.get(py, '')))
        for ch in front:
            primary.setdefault(ch, py)
    # Keep both common sets. Extra GB level-2 characters can be opted in via common.txt.
    common = set(list(gb2312())[:3755])
    common.update(''.join((DATA / 'common.txt').read_text(encoding='utf8').split()))
    for _, front in rows('priority.txt'):
        common.update(front)
    for words in rows('phrases.txt'):
        for item in words:
            common.update(item.partition('/')[0])
    included = common | standard
    if included.difference(primary):
        raise ValueError('Add readings in priority.txt: ' + ''.join(sorted(included.difference(primary))))
    chars = {py: ''.join(c for c in group if c in included) for py, group in chars.items()}
    chars = {py: group for py, group in chars.items() if group}
    index = []
    for py, group in chars.items():
        if not re.fullmatch('[a-z]{1,6}', py) or not re.fullmatch('[〇㐀-鿿\U00020000-\U000323af]+', group):
            raise ValueError(py)
        index.append((py.translate(KEYS), order.get(py, 999), py, pack_chars(group, priority.get(py, ''))))
    phrases = {}
    phrase_lines = list(rows('phrases.txt'))
    for line in (phrase_lines if expanded else phrase_lines[:3]):
        for item in line:
            word, _, manual = item.partition('/')
            parts = manual.split('.') if manual else [primary[ch] for ch in word]
            if (word in phrases or not 2 <= len(word) <= 5 or len(parts) != len(word)
                    or any(ch not in chars.get(py, '') for ch, py in zip(word, parts))):
                raise ValueError(item)
            py = ''.join(parts)
            if len(py) > 20:
                raise ValueError('Over 20 digits: ' + word)
            phrases[word] = py
            index.append((py.translate(KEYS), len(phrases) - 10000, '*', word))
    # Bucket by the first two digits. Limit the number of JS literal constants
    # and keep long homophone lists as strings instead of per-character objects.
    buckets = defaultdict(list)
    for code, _, py, group in sorted(index):
        head = code[:2] if len(code) > 1 else '00'
        suffix = code[2:] if len(code) > 1 else code
        buckets[head].append(suffix + ' ' + (py + ' ' if py != '*' else '') + group)
    lines = ["    '" + head + '|' + '|'.join(buckets[head]) + "'" for head in sorted(buckets)]
    result = ('// Generated by tools/generate.py. Contains pinyin-data (MIT), see licenses/pinyin-data.txt.\n'
              'export default [\n' + ',\n'.join(lines) + '\n];\n')
    print(len(set(''.join(chars.values()))), 'characters,', len(chars), 'syllables,',
          len(phrases), 'phrases,', len(result.encode()), 'bytes')
    return result


def emit(path, value, check):
    if check:
        if path.read_bytes() != value.encode():
            raise SystemExit('Stale file: ' + path.name)
    else:
        path.write_bytes(value.encode())


if __name__ == '__main__':
    args = argparse.ArgumentParser()
    args.add_argument('--source', type=Path, help='Original pinyin.txt from v0.15.0')
    args.add_argument('--check', action='store_true')
    args.add_argument('--expanded', action='store_true', help='Include all phrase rows')
    options = args.parse_args()
    if options.source:
        base, extra = refresh(options.source)
        emit(DATA / 'base.txt', base, options.check)
        emit(DATA / 'standard-readings.txt', extra, options.check)
    emit(OUT, build(options.expanded), options.check)
