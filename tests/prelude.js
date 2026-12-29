// Minimal native bridge for executing the compiled Lite page in JerryScript.
var page, exited = false;
function requireNative(name) {
    if (name === 'system.app') { return { terminate: function () { exited = true; } }; }
    throw new Error(name);
}
function ViewModel(options) {
    page = options.data;
    for (var key in options) {
        if (typeof options[key] === 'function') { page[key] = options[key]; }
    }
}
function _i(test, body) { return test() ? body() : null; }
function _c(name, options) {
    if (options.attrs && typeof options.attrs.value === 'function') { options.attrs.value(); }
    return name;
}
