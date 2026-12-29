"""Generate a single offline HTML preview from the watch page, without npm."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = ROOT / 'entry/src/main/js/default'


def read(name):
    return (JS / name).read_text(encoding='utf8')


def module(name, file):
    code = re.sub(r'^import .*?;$', '', read(file), flags=re.M)
    return 'const ' + name + ' = (function(){\n' + code.replace('export default ', 'return ') + '\n})();\n'


page = 'pages/index/index.'
hml = read(page + 'hml').replace(' onclick=', ' data-action=').replace(' if=', ' data-if=')
hml = hml.replace(' onswipe="swipe"', '').replace('<text ', '<span ').replace('</text>', '</span>')
hml = re.sub(r'data-if="{{(\w+)}}"', r'data-if="\1"', hml)
hml = re.sub(r'>{{(\w+)}}</span>', r' data-bind="\1"></span>', hml)
script = module('blocks', 'common/t9/Packed.js') + module('T9', 'common/t9/T9.js') + module('options', page + 'js')
template = Path(__file__).with_name('preview.html').read_text(encoding='utf8')
output = Path(sys.argv[1] if len(sys.argv) > 1 else '../QuantumT9-preview.html')
output.write_text(template.replace('/*LITE_CSS*/', read(page + 'css'))
                  .replace('<!--HML-->', hml).replace('/*SOURCES*/', script)
                  .replace('<!--NOTICE-->', '<!--\n' + read('common/t9/NOTICE.txt') + '-->'), encoding='utf8')
print(output, output.stat().st_size, 'bytes')
