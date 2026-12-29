import app from '@system.app';
import T9 from '../../common/t9/T9.js';

var input;
var sheet = 0;
var keyLabels = ['清码', '2 ABC', '3 DEF', '4 GHI', '5 JKL', '6 MNO', '7PQRS', '8 TUV', '9WXYZ'];
var modeLabels = { pinyin: '拼音 2-9', numeric: '数字', english: '英文', symbol: '符号' };

// Keep a supplementary character together when a preview line ends.
function boundary(text, index) {
    var unit = text.charCodeAt(index);
    return unit >= 0xdc00 && unit <= 0xdfff ? index + 1 : index;
}

function show(vm, s) {
    var typing = s.mode === 'pinyin' && !!s.code;
    var symbols = s.mode === 'symbol';
    vm.keyboard = true;
    vm.review = false;
    vm.title = s.message || (s.text.length > 7 ? '..' + s.text.slice(boundary(s.text, s.text.length - 6)) : s.text || '量子输入法');
    vm.choosing = false;
    vm.right = typing && s.groups > 1 ? '换拼' : '';
    var name = s.phrase ? '词组' : s.spelling || '无匹配';
    var width = s.phrase ? 7 : s.spelling ? 11 - s.spelling.length : 5;
    var tail = s.code.length > width ? '..' + s.code.slice(2 - width) : s.code;
    vm.code = typing ? tail + ' ' + name : modeLabels[s.mode];
    vm.single = !s.phrase;
    vm.phrase = s.phrase;
    for (var i = 0; i < 4; i++) { vm['c' + i] = symbols ? '' : s.candidates[i] || ''; }
    if (symbols) { vm.c0 = (s.page + 1) + '/' + s.pages; }
    vm.previous = s.pages > 1 ? '<' : '';
    vm.following = s.pages > 1 ? '>' : '';
    for (var key = 1; key <= 9; key++) {
        vm['k' + key] = symbols ? s.candidates[key - 1] || '' : s.numeric ? String(key) : keyLabels[key - 1];
    }
    if (s.mode === 'english') { vm.k1 = s.uppercase ? 'ABC' : 'Aa'; }
    vm.zeroLabel = s.numeric ? '0' : typing ? '首选' : '空格';
}

function press(vm, key) {
    if (vm.keyboard) { show(vm, input.press(key)); }
}

function selectMode(vm, mode) {
    var state = input.state();
    if (state.code && state.mode !== mode) { input.press('cancel'); }
    show(vm, input.press(mode));
}

function read(vm, index, value) {
    var text = value === undefined ? input.state().text : value;
    var count = Math.max(1, Math.ceil(text.length / 32));
    sheet = (index + count) % count;
    var start = sheet * 32;
    vm.keyboard = false;
    vm.review = true;
    vm.choosing = false;
    vm.reading = true;
    vm.turnLeft = '上一页';
    vm.turnRight = '下一页';
    vm.heading = '已输入 ' + (sheet + 1) + '/' + count;
    vm.line1 = text.slice(boundary(text, start), boundary(text, start + 8)) || '暂无内容';
    vm.line2 = text.slice(boundary(text, start + 8), boundary(text, start + 16));
    vm.line3 = text.slice(boundary(text, start + 16), boundary(text, start + 24));
    vm.line4 = text.slice(boundary(text, start + 24), boundary(text, start + 32));
    vm.hasPages = count > 1;
    vm.action = '编辑';
    vm.exitLabel = '退出';
}

export default {
    data: {
        keyboard: true, review: false, title: '', right: '', code: '',
        single: true, phrase: false, c0: '', c1: '', c2: '', c3: '', previous: '', following: '',
        k1: '', k2: '', k3: '', k4: '', k5: '', k6: '', k7: '', k8: '', k9: '', zeroLabel: '',
        heading: '', choosing: false, reading: false, turnLeft: '', turnRight: '', line1: '', line2: '', line3: '', line4: '', hasPages: false, action: '', exitLabel: ''
    },
    onInit: function () {
        input = T9.create('', 128);
        show(this, input.state());
    },
    one: function () { press(this, this.k1 === '清码' ? 'cancel' : '1'); },
    two: function () { press(this, '2'); },
    three: function () { press(this, '3'); },
    four: function () { press(this, '4'); },
    five: function () { press(this, '5'); },
    six: function () { press(this, '6'); },
    seven: function () { press(this, '7'); },
    eight: function () { press(this, '8'); },
    nine: function () { press(this, '9'); },
    zero: function () { press(this, '0'); },
    erase: function () { press(this, 'back'); },
    first: function () { if (this.code !== '符号') { press(this, 0); } },
    second: function () { if (this.code !== '符号') { press(this, 1); } },
    third: function () { if (this.code !== '符号') { press(this, 2); } },
    fourth: function () { if (this.code !== '符号') { press(this, 3); } },
    prev: function () { press(this, 'prev'); },
    next: function () { press(this, 'next'); },
    openModes: function () {
        this.keyboard = false;
        this.review = true;
        this.choosing = true;
        this.reading = false;
        this.hasPages = true;
        this.heading = '选择输入模式';
        this.turnLeft = '中文拼音';
        this.turnRight = '数字';
        this.action = '英文';
        this.exitLabel = '符号';
    },
    after: function () { if (this.right) { press(this, 'nextGroup'); } },
    done: function () {
        var s = input.state();
        if (s.code) { this.title = '请先选择或退格'; return; }
        this.onSubmit(s.text);
    },
    // Replace this demo result screen with the host's submit handler.
    onSubmit: function (value) {
        read(this, 0, value);
    },
    earlier: function () {
        if (this.choosing) { selectMode(this, 'pinyin'); }
        else { read(this, sheet - 1); }
    },
    later: function () {
        if (this.choosing) { selectMode(this, 'numeric'); }
        else { read(this, sheet + 1); }
    },
    primaryAction: function () {
        if (this.choosing) { selectMode(this, 'english'); }
        else { this.edit(); }
    },
    edit: function () { show(this, input.state()); },
    leave: function () {
        if (this.choosing) { selectMode(this, 'symbol'); }
        else { app.terminate(); }
    },
    swipe: function (event) {
        if (event.direction !== 'right') { return; }
        if (this.review) { this.edit(); }
        else if (input.state().code) { press(this, 'cancel'); }
        else if (input.state().text) { this.done(); }
        else { app.terminate(); }
    }
};
