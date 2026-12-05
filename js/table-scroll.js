/* HC-17.09: wide tables and charts scroll inside their own box, never the page.
 * Every <table> gets a scroll box (an existing wrapper that already scrolls sideways is reused, otherwise
 * one is added). A box that really overflows becomes a keyboard stop (tabindex=0, role=region, named after the
 * table caption or the heading above it) so keyboard users can scroll it; one that fits is left alone.
 * Works for tables drawn later too (a MutationObserver), so each renderer does not have to remember. */
(function () {
  'use strict';
  if (!('MutationObserver' in window)) return;
  var ro = 'ResizeObserver' in window ? new ResizeObserver(function (list) { list.forEach(function (e) { sync(e.target.__tsBox || e.target); }); }) : null;

  function nameFor(el) {
    var t = el.tagName === 'TABLE' ? el : el.querySelector('table');
    var cap = t && t.querySelector('caption');
    if (cap && cap.textContent.trim()) return cap.textContent.trim();
    if (t && t.getAttribute('aria-label')) return t.getAttribute('aria-label');
    var n = el;
    for (var i = 0; i < 6 && n; i++) {
      var p = n.previousElementSibling;
      while (p) {
        var h = /^H[1-6]$/.test(p.tagName) ? p : p.querySelector && p.querySelector('h1,h2,h3,h4,summary');
        if (h && h.textContent.trim()) return h.textContent.trim();
        p = p.previousElementSibling;
      }
      n = n.parentElement;
    }
    return 'Table';
  }

  function sync(box) {
    if (!box || !box.isConnected) return;
    var over = box.scrollWidth > box.clientWidth + 1;
    if (over) {
      if (!box.hasAttribute('tabindex')) { box.setAttribute('tabindex', '0'); box.setAttribute('data-ts-tab', '1'); }
      if (!box.hasAttribute('role')) { box.setAttribute('role', 'region'); box.setAttribute('data-ts-role', '1'); }
      if (!box.hasAttribute('aria-label') && !box.hasAttribute('aria-labelledby')) box.setAttribute('aria-label', nameFor(box) + ', scrolls sideways');
    } else {
      if (box.getAttribute('data-ts-tab')) { box.removeAttribute('tabindex'); box.removeAttribute('data-ts-tab'); }
    }
  }

  function scrolls(el) { var o = getComputedStyle(el).overflowX; return o === 'auto' || o === 'scroll'; }

  function enhance(t) {
    if (t.__tsDone) return;
    t.__tsDone = true;
    var box = t.parentElement;
    if (!box || !scrolls(box)) {
      box = document.createElement('div');
      box.className = 'tbl-scroll';
      t.parentNode.insertBefore(box, t);
      box.appendChild(t);
    }
    box.__tsBox = box;
    if (ro) { ro.observe(box); ro.observe(t); t.__tsBox = box; }
    sync(box);
  }

  function scan(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.tagName === 'TABLE') enhance(root);
    else if (root.querySelectorAll) {
      Array.prototype.forEach.call(root.querySelectorAll('table'), enhance);
      Array.prototype.forEach.call(root.querySelectorAll('.drc-scroll'), function (b) { if (!b.__tsDone) { b.__tsDone = true; b.__tsBox = b; if (ro) ro.observe(b); sync(b); } });
    }
  }

  function start() {
    scan(document.body);
    new MutationObserver(function (muts) { muts.forEach(function (m) { Array.prototype.forEach.call(m.addedNodes, scan); }); })
      .observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', function () { Array.prototype.forEach.call(document.querySelectorAll('.tbl-scroll, .drc-scroll, [data-ts-tab]'), sync); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
