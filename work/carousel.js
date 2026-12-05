/* Image carousels on the case-study pages.
   A carousel with one picture gets no buttons at all. With two or more it gets previous/next buttons,
   dots, swipe and arrow keys, and the other pictures start loading as soon as it scrolls into view. */
(function () {
  function init(w) {
    var track = w.querySelector('.carousel-inner');
    if (!track) return;
    var items = [].slice.call(track.children), n = items.length, i = 0;
    if (n < 2) return;
    w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-roledescription', 'carousel');
    function mk(cls, txt, label) { var b = document.createElement('button'); b.type = 'button'; b.className = 'carousel-btn ' + cls; b.textContent = txt; b.setAttribute('aria-label', label); w.appendChild(b); return b; }
    var prev = mk('btn-prev', '‹', 'Previous picture'), next = mk('btn-next', '›', 'Next picture');
    var dots = document.createElement('div'); dots.className = 'carousel-dots';
    var dotBtns = items.map(function (_, k) { var d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', 'Picture ' + (k + 1) + ' of ' + n); d.onclick = function () { go(k); }; dots.appendChild(d); return d; });
    w.appendChild(dots);
    // let the box follow the picture that is showing, so a wide slide next to a tall one leaves no blank space
    function fit() { track.style.height = items[i].offsetHeight + 'px'; }
    items.forEach(function (it) { [].forEach.call(it.querySelectorAll('img'), function (im) { im.addEventListener('load', fit); }); });
    window.addEventListener('resize', fit);
    function go(k) {
      i = (k + n) % n;
      track.style.transform = 'translateX(' + (-100 * i) + '%)';
      items.forEach(function (it, j) { it.setAttribute('aria-hidden', j === i ? 'false' : 'true'); });
      dotBtns.forEach(function (d, j) { d.setAttribute('aria-current', j === i ? 'true' : 'false'); });
      fit();
    }
    prev.onclick = function () { go(i - 1); }; next.onclick = function () { go(i + 1); };
    w.addEventListener('keydown', function (e) { if (e.key === 'ArrowLeft') go(i - 1); else if (e.key === 'ArrowRight') go(i + 1); });
    var x0 = null;
    w.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; x0 = e.clientX; });
    w.addEventListener('pointerup', function (e) { if (x0 === null) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 40) go(i + (dx < 0 ? 1 : -1)); });
    w.addEventListener('pointercancel', function () { x0 = null; });
    function loadAll() { w.querySelectorAll('img[loading="lazy"]').forEach(function (im) { im.loading = 'eager'; }); }
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { loadAll(); io.disconnect(); } }, { rootMargin: '300px' }); io.observe(w); } else loadAll();
    go(0);
  }
  [].forEach.call(document.querySelectorAll('.carousel-wrapper'), init);
})();
