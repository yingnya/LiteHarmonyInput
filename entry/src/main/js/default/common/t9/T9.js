import blocks from './Packed.js';

var DELTA_ASCII = "!#$%&()*+,-./0123456789:;=?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_`abcdefghijklmnopqrstuvwxyz{}";
var PAGE = 4;
var LIMIT = 20;
var SYMBOLS = '，。？！、：；…—“”‘’（）《》·,.?!:;()-+@/#%&_=*[]{}<>$€"\'';
var LETTERS = ['abc', 'def', 'ghi', 'jkl', 'mno', 'pqrs', 'tuv', 'wxyz'];
var MODES = ['pinyin', 'numeric', 'english', 'symbol'];

// Blocks are sorted by two-digit prefix. The special 00 block holds a/e/o/n.
function lower(key) {
    var lo = 0;
    var hi = blocks.length;
    while (lo < hi) {
        var mid = (lo + hi) >> 1;
        if (blocks[mid] < key) { lo = mid + 1; }
        else { hi = mid; }
    }
    return lo;
}

// Search just the relevant bucket. Splitting a whole bucket can exhaust a
// small Lite heap, so extract a string only when a row actually matches.
function collect(block, code, result, partial) {
    var head = block.slice(0, 2);
    var single = head === '00';
    var key = '|' + (single ? code : code.slice(2)) + (partial ? '' : ' ');
    var at = block.indexOf(key);
    while (at >= 0) {
        var end = block.indexOf('|', at + 1);
        if (end < 0) { end = block.length; }
        var row = block.slice(at + 1, end);
        // Phrases omit the middle (spelling) field.
        if (!partial || row.indexOf(' ') !== row.lastIndexOf(' ')) {
            result.push(single ? row : head + row);
        }
        if (partial && result.length === 4) { return; }
        at = block.indexOf(key, end);
    }
}

function matches(code) {
    var result = [];
    if (!code) { return result; }
    var head = code.slice(0, 2);
    var i = lower(head);
    if (code.length === 1) {
        collect(blocks[0], head, result, false);
        if (!result.length) {
            while (i < blocks.length && blocks[i].charAt(0) === head && result.length < 4) {
                collect(blocks[i++], head, result, true);
            }
        }
        return result;
    }
    if (i < blocks.length && blocks[i].indexOf(head) === 0) {
        var block = blocks[i];
        for (var n = code.length; n >= 2; n--) {
            collect(block, code.slice(0, n), result, false);
            if (n === code.length && n < 6 && !result.length) {
                collect(block, code, result, true);
            }
        }
    }
    collect(blocks[0], head.charAt(0), result, false);
    return result;
}

function wrap(value, size) {
    return size ? (value + size) % size : 0;
}

function create(initial, maxLength) {
    var text = initial || '';
    var limit = maxLength || 128;
    var mode = 'pinyin';
    var uppercase = false;
    var code = '';
    var hits = [];
    var selected = 0;
    var offset = 0;
    var spelling = '';
    var choices = SYMBOLS;
    var encoded = '';
    var extended = '';
    var visible = [];
    var consume = 0;
    var message = '';

    function activate(index) {
        selected = wrap(index, hits.length);
        offset = 0;
        choices = code ? '' : SYMBOLS;
        encoded = '';
        extended = '';
        spelling = '';
        consume = 0;
        if (hits.length) {
            var row = hits[selected].split(' ');
            consume = Math.min(row[0].length, code.length);
            spelling = row.length === 2 ? '*' : row[1];
            if (spelling === '*') {
                choices = row[1];
            } else {
                var parts = row[2].split('~');
                choices = parts[0];
                encoded = parts[1];
                extended = parts[2] || '';
            }
        }
    }

    function update(next) {
        code = next;
        hits = mode === 'pinyin' ? matches(next) : [];
        activate(0);
        if (mode === 'english' || mode === 'numeric') {
            choices = mode === 'english' && code ? LETTERS[+code - 2] : '';
            if (uppercase) { choices = choices.toUpperCase(); }
        }
    }

    function switchMode(next) {
        if (mode === next) { return; }
        if (mode === 'pinyin' && code) {
            message = '请先选字或清码';
            return;
        }
        mode = next;
        update('');
    }

    function pageSize() {
        return mode === 'symbol' ? 9 : PAGE;
    }

    function choiceCount() {
        return choices.length + encoded.length + extended.length / 5;
    }

    function pageCandidates() {
        if (spelling === '*') { return [choices]; }
        var list = [];
        var stop = Math.min(offset + pageSize(), choiceCount());
        var pos = offset;
        while (pos < stop && pos < choices.length) {
            list.push(choices.charAt(pos++));
        }
        var tailStart = choices.length;
        var extendedStart = tailStart + encoded.length;
        var value = 0x33ff;
        for (var i = 0; tailStart + i < stop && i < encoded.length; i++) {
            var unit = encoded.charCodeAt(i);
            value += unit < 127 ? DELTA_ASCII.indexOf(encoded.charAt(i)) : unit - 161 + DELTA_ASCII.length;
            if (tailStart + i >= offset) { list.push(String.fromCharCode(value)); }
        }
        for (pos = Math.max(offset, extendedStart); pos < stop; pos++) {
            var start = (pos - extendedStart) * 5;
            value = parseInt(extended.slice(start, start + 5), 16) - 0x10000;
            list.push(String.fromCharCode(0xd800 + (value >> 10), 0xdc00 + (value & 1023)));
        }
        return list;
    }

    function state() {
        var phrase = spelling === '*';
        visible = pageCandidates();
        return {
            text: text, code: code, mode: mode, numeric: mode === 'numeric', uppercase: uppercase, message: message,
            spelling: phrase ? '' : spelling, phrase: phrase,
            consumed: consume, group: selected, groups: hits.length,
            page: offset / pageSize(), pages: phrase ? 1 : Math.ceil(choiceCount() / pageSize()),
            candidates: visible.slice()
        };
    }

    function insert(value, count) {
        if (value && text.length + value.length > limit) {
            message = '字数已满';
        } else if (value) {
            text += value;
            if (count || mode === 'pinyin') { update(code.slice(count)); }
        }
    }

    function pick(slot) {
        if (slot >= 0 && slot < pageSize() && slot === Math.floor(slot)) {
            insert(visible[slot] || '', mode === 'english' ? code.length : consume);
        }
    }

    function digit(key) {
        if (mode === 'numeric') { insert(key, 0); }
        else if (key === '0') {
            if (mode === 'pinyin' && code) { pick(0); }
            else {
                insert(' ', 0);
                if (mode === 'english' && code && !message) { update(''); }
            }
        } else if (mode === 'symbol') { pick(+key - 1); }
        else if (mode === 'english') {
            if (key === '1') { uppercase = !uppercase; }
            update(key === '1' ? code : key);
        } else if (key === '1') {
            if (code) { update(''); }
            else { switchMode('numeric'); }
        } else if (code.length < LIMIT) { update(code + key); }
        else { message = '请先选字'; }
    }

    // The host owns navigation and persistence. No native modules in this file.
    function press(key) {
        message = '';
        if (typeof key === 'string' && key.length === 1 && '0123456789'.indexOf(key) >= 0) {
            digit(key);
        } else if (MODES.indexOf(key) >= 0) {
            switchMode(key);
        } else if (key === 'mode') {
            switchMode(MODES[wrap(MODES.indexOf(mode) + 1, MODES.length)]);
        } else if (key === 'back') {
            if (code) { update(code.slice(0, -1)); }
            else {
                var end = text.length - 1;
                var unit = text.charCodeAt(end);
                if (unit >= 0xdc00 && unit <= 0xdfff && end > 0) { end--; }
                text = text.slice(0, Math.max(0, end));
            }
        } else if (key === 'cancel') {
            update('');
        } else if ((key === 'prevGroup' || key === 'nextGroup') && mode === 'pinyin') {
            activate(selected + (key === 'nextGroup' ? 1 : -1));
        } else if (key === 'prev' || key === 'next') {
            if (spelling !== '*') {
                var size = pageSize();
                offset = size * wrap(offset / size + (key === 'next' ? 1 : -1), Math.ceil(choiceCount() / size));
            }
        } else if (typeof key === 'number') {
            pick(key);
        }
        return state();
    }

    visible = pageCandidates();
    return { state: state, press: press };
}

export default { create: create };
