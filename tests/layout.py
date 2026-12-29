"""Check the outer rectangles of visible controls in the centered Lite flex layout."""
from math import hypot
from pathlib import Path
import re
import xml.etree.ElementTree as ET

root = Path(__file__).resolve().parents[1]/'entry/src/main/js/default/pages/index'
tree = ET.parse(root/'index.hml').getroot()
styles = {}
for name, body in re.findall(r'\.(\w+)\s*\{([^}]+)\}', (root/'index.css').read_text()):
    styles[name] = dict(re.findall(r'([\w-]+):\s*([^;]+);', body))

def layout(element, x, y, screen, state, points):
    name = element.attrib['class']
    style = styles[name]
    width, height = size(element, screen)
    if element.tag != 'div' or 'onclick' in element.attrib or name in ('horizontal','vertical'):
        distance = hypot(abs(x)+width/2, abs(y)+height/2)
        points.append((screen/2-distance, name))
    children = [e for e in element if 'if' not in e.attrib or e.attrib['if'][2:-2] in state]
    if not children:
        return
    vertical = style.get('flex-direction') == 'column'
    axis = 1 if vertical else 0
    extent = (width,height)[axis]
    lengths = []
    for child in children:
        css = styles[child.attrib['class']]
        sides = ('top','bottom') if vertical else ('left','right')
        margins = sum(int(css.get('margin-'+side, '0px')[:-2]) for side in sides)
        lengths.append(size(child,screen)[axis] + margins)
    free = extent - sum(lengths)
    assert free >= 0, (name, free)
    spread = style.get('justify-content') == 'space-between'
    gap = free/(len(children)-1) if spread else 0
    cursor = -extent/2 if spread else -sum(lengths)/2
    for child, length in zip(children,lengths):
        offset = cursor + length/2
        layout(child, x if vertical else x+offset, y+offset if vertical else y, screen, state, points)
        cursor += length + gap

def size(element, screen):
    css = styles[element.attrib['class']]
    return tuple(screen if css[key]=='100%' else int(css[key][:-2]) for key in ('width','height'))

assert 'font-' not in (root/'index.css').read_text()
for diameter in (416, 466):
    for state in ('keyboard single', 'keyboard phrase', 'review reading', 'review reading hasPages', 'review choosing hasPages'):
        points = []
        layout(tree, 0, 0, diameter, state.split(), points)
        margin, control = min(points)
        assert margin > 0, (diameter, state, margin, control)
        print(diameter, state, control, '%.2f px' % margin)
