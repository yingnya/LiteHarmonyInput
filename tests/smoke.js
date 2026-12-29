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
page.render();
type('64426');
check(page.c0 === '你好', 'nihao');
page.after();
check(page.c0 === '你', 'ni');
page.first();
check(page.c0 === '好', 'hao');
page.zero();
page.first();
type('94664486');
check(page.c0 === '中国', 'zhongguo');
page.first();
page.fourth();
page.done();
page.render();
check(page.line1 === '你好，中国！', 'submit');
print('snapshot OK');
