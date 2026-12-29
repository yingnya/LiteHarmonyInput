// Run with Node 14 or newer. Load the watch sources without Babel or npm.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '../entry/src/main/js/default');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
let exited = false;
function load(file) {
    if (file === '@system.app') return { terminate() { exited = true; } };
    const modules = {};
    const src = read(file).replace(/^import (\w+) from '([^']+)';/gm, (_, name, key) => {
        modules[name] = load(key.startsWith('@') ? key : path.posix.join(path.posix.dirname(file), key));
        return 'var ' + name + '=modules.' + name + ';';
    });
    return Function('modules', '"use strict";\n' + src.replace('export default ', 'return '))(modules);
}
const T9 = load('common/t9/T9.js');
const groups = ['abc','def','ghi','jkl','mno','pqrs','tuv','wxyz'];
function digits(py) {
    return Array.from(py, c => groups.findIndex(g => g.includes(c)) + 2).join('');
}
function type(input, code) {
    for (const key of code) input.press(key);
    return input.state();
}
function select(input, test, label) {
    let s = input.state();
    for (let i = 0; i < s.groups; i++) {
        if (test(s)) return s;
        s = input.press('nextGroup');
    }
    assert.fail('Cannot reach ' + label + ' with ' + s.code);
}
const lines = file => read('../../../../../data/' + file + '.txt').trim().split(/\r?\n/)
    .filter(x => x && !x.startsWith('#')).map(x => x.split(/\s+/));
const primary = new Map();
const syllables = new Map();
const words = new Map();
const priority = new Map(lines('priority'));
for (const [py, group] of lines('base').concat(lines('standard-readings'))) {
    syllables.set(py, (syllables.get(py) || '') + group);
    for (const c of group) primary.set(c, py);
}
const bytes = [];
for (let h = 0xb0; h <= 0xd7; h++) {
    for (let l = 0xa1; l <= (h === 0xd7 ? 0xf9 : 0xfe); l++) bytes.push(h,l);
}
const keep = new Set(new TextDecoder('gb18030').decode(Uint8Array.from(bytes)));
assert.strictEqual(keep.size, 3755);
for (const c of lines('common').flat().join('')) keep.add(c);
for (const [py, group] of lines('priority')) {
    for (const c of group) keep.add(c);
    syllables.set(py, [...new Set(group + (syllables.get(py) || ''))].join(''));
    for (const c of group) if (!primary.has(c)) primary.set(c, py);
}
const allPhrases = lines('phrases');
for (const item of allPhrases.flat()) {
    for (const c of item.split('/')[0]) keep.add(c);
}
const standard = read('../../../../../data/standard.txt').replace(/\s/g, '');
assert.strictEqual(new Set(standard).size, 6500);
for (const c of standard) keep.add(c);
const activePhrases = process.argv.includes('--expanded') ? allPhrases : allPhrases.slice(0, 3);
for (const item of activePhrases.flat()) {
    const [word, py] = item.split('/');
    words.set(word, digits(py ? py.split('.').join('') : [...word].map(c => primary.get(c)).join('')));
}
const reachable = new Set();
let readings = 0;
for (const [py, group] of syllables) {
    if (![...group].some(c => keep.has(c))) continue;
    const session = T9.create();
    const code = digits(py);
    type(session, code);
    let s = select(session, s => s.spelling === py, py);
    assert.strictEqual(s.consumed, code.length);
    let found = '';
    for (let i = 0; i < s.pages; i++) {
        assert.strictEqual(s.page, i);
        assert(s.candidates.length > 0 && s.candidates.length <= 4);
        for (const [slot, c] of s.candidates.entries()) {
            const copy = T9.create();
            type(copy, code);
            select(copy, x => x.spelling === py, py);
            for (let j = 0; j < i; j++) copy.press('next');
            const committed = copy.press(slot);
            assert.strictEqual(committed.text, c);
            assert.strictEqual(committed.code, '');
            reachable.add(c);
            readings++;
        }
        found += s.candidates.join('');
        s = session.press('next');
    }
    assert.strictEqual(s.page, 0);
    assert.strictEqual(session.press('prev').page, s.pages - 1);
    const front = priority.get(py) || '';
    const tail = [...group].filter(c => keep.has(c) && !front.includes(c));
    const expected = front + tail.sort().join('');
    assert.strictEqual(found, expected, py);
}
assert.deepStrictEqual(reachable, keep);
for (const [word, code] of words) {
    const session = T9.create();
    type(session, code);
    select(session, s => s.phrase && s.candidates[0] === word, word);
    assert.strictEqual(session.press(0).text, word);
    assert.strictEqual(session.state().code, '');
}
for (const [py, expected] of Object.entries({ni:'你',hao:'好',wo:'我',shi:'是',zhong:'中',nv:'女',lv:'旅绿',xing:'行',hang:'行',chang:'长',zhang:'张长',le:'了乐',chong:'重'})) {
    const t = T9.create();
    type(t, digits(py));
    assert(select(t, s => s.spelling === py, py).candidates.join('').startsWith(expected));
}
let t = T9.create();
assert.strictEqual(type(t, '64426').candidates[0], '你好');
assert.strictEqual(t.press('nextGroup').spelling, 'ni');
assert.strictEqual(t.press(0).code, '426');
assert.strictEqual(t.press('0').text, '你好');
assert.strictEqual(t.press(0).text, '你好，');
assert.strictEqual(t.press('0').text, '你好， ');
assert.strictEqual(type(t, '10123456789').text, '你好， 0123456789');
t.press('pinyin');
assert.strictEqual(type(t, '999').groups, 0);
assert.strictEqual(t.press('back').code, '99');
assert.strictEqual(t.press('1').code, '');
assert.strictEqual(t.press('back').text, '你好， 012345678');
assert.strictEqual(type(t, '9'.repeat(21)).code.length, 20);
assert.strictEqual(t.press('cancel').code, '');
assert.strictEqual(T9.create('a😀').press('back').text, 'a');
const a = T9.create('甲', 2), b = T9.create();
type(a, '64426');
assert.strictEqual(a.press('0').message, '字数已满');
assert.strictEqual(a.state().code, '64426');
assert.strictEqual(b.state().text, '');
assert.strictEqual(b.state().code, '');
assert.strictEqual(type(b,'9').candidates.length > 0, true);
const mixed = T9.create();
assert.strictEqual(type(mixed, '64426').candidates[0], '你好');
assert.strictEqual(mixed.press('mode').code, '64426');
mixed.press(0);
assert.strictEqual(mixed.press('mode').mode, 'numeric');
type(mixed, '102');
assert.strictEqual(mixed.press('mode').mode, 'english');
for (let i = 0; i < groups.length; i++) {
    assert.strictEqual(mixed.press(String(i + 2)).candidates.join(''), groups[i]);
}
assert.strictEqual(mixed.press('1').candidates.join(''), 'WXYZ');
assert.strictEqual(mixed.press(3).text, '你好102Z');
mixed.press('1');
mixed.press('2');
assert.strictEqual(mixed.press(1).text, '你好102Zb');
mixed.press('2');
assert.strictEqual(mixed.press('back').text, '你好102Zb');
assert.strictEqual(mixed.press('0').text, '你好102Zb ');
assert.strictEqual(mixed.press('mode').mode, 'symbol');
const symbols = [];
let symbolPage = mixed.state();
for (let i = 0; i < symbolPage.pages; i++) {
    assert.strictEqual(symbolPage.page, i);
    symbols.push(...symbolPage.candidates);
    symbolPage = mixed.press('next');
}
assert(symbols.includes('，') && symbols.includes(',') && symbols.includes('@'));
assert.strictEqual(mixed.press('1').text, '你好102Zb ，');
assert.strictEqual(mixed.state().page, 0);
mixed.press('prev');
assert.strictEqual(mixed.state().page, symbolPage.pages - 1);
assert.strictEqual(mixed.press('mode').mode, 'pinyin');
type(mixed, '64');
assert.strictEqual(mixed.press(0).text, '你好102Zb ，你');

const options = load('pages/index/index.js');
const vm = Object.assign({}, options, options.data);
const hml = read('pages/index/index.hml');
for (const [,fn] of hml.matchAll(/on(?:click|swipe)="(\w+)"/g)) assert.strictEqual(typeof vm[fn], 'function', fn);
for (const [,key] of hml.matchAll(/{{(\w+)}}/g)) assert(key in options.data, key);
vm.onInit();
vm.six(); vm.four(); vm.four(); vm.two(); vm.six();
assert.strictEqual(vm.c0, '你好');
vm.done();
assert(vm.keyboard && vm.title.includes('选择'));
vm.swipe({direction:'right'});
assert.strictEqual(vm.code, '拼音 2-9');
vm.six(); vm.four();
vm.openModes();
assert(vm.choosing && vm.action === '英文');
vm.edit();
assert.strictEqual(vm.c0, '你');
vm.openModes();
vm.primaryAction();
assert.strictEqual(vm.code, '英文');
vm.two();
assert.strictEqual(vm.c1, 'b');
vm.openModes();
vm.later();
assert.strictEqual(vm.code, '数字');
for (let i=0; i<128; i++) vm.two();
vm.two();
assert.strictEqual(vm.title, '字数已满');
vm.done();
assert.strictEqual(vm.heading, '已输入 1/4');
vm.earlier();
assert.strictEqual(vm.heading, '已输入 4/4');
vm.later();
vm.edit();
vm.swipe({direction:'right'});
assert(vm.review && !exited);
vm.leave();
assert(exited);
console.log(reachable.size, 'characters,', readings, 'readings,', syllables.size, 'syllables,', words.size, 'phrases. All tests passed.');
