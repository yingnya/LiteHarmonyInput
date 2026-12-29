function check(ok, label) {
    if (!ok) { throw new Error(label); }
}
function type(code) {
    var names = ['zero','one','two','three','four','five','six','seven','eight','nine'];
    for (var i = 0; i < code.length; i++) {
        page[names[+code.charAt(i)]]();
        page.render();
    }
}
page.onInit();
type('64');
page.after();
check(page.c0 === '米', 'mi');
for (var g = 0; g < 8 && page.c0 !== '你'; g++) { page.after(); }
page.next();
check(page.c0 === '拟', 'next');
page.prev();
page.one();
page.openModes(); page.later();
type('012');
page.done();
check(page.line1 === '012', 'digits');
page.edit();
page.openModes(); page.earlier();
for (var k = 0; k < 10; k++) {
    type('744');
    page.next();
    page.first();
    page.erase();
}
page.done();
page.leave();
check(exited, 'exit');
print('snapshot OK');
