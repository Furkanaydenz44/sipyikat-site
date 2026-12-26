// Injected into the home page by build.mjs (the source HTML is not changed).
// Links with href="#" (the Şıpyıkat logo, footer placeholders) scroll to the top
// but no longer leave "sipyikat.com/#" in the address bar. Section links such as
// #sss or #nasil are untouched.
(function () {
  var clear = function () {
    if (location.href.slice(-1) === "#") {
      history.replaceState(history.state, "", location.pathname + location.search);
    }
  };
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href="#"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    window.scrollTo({ top: 0 });
    clear();
  });
  addEventListener("hashchange", clear);
  clear();
})();
