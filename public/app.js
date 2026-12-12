(function () {
  'use strict';
  var WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var main = document.getElementById('main');
  var qIn = document.getElementById('q');
  var docs = [];
  var token = 0;

  function h(tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    }
    return e;
  }
  function bytes(n) { return n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
  function find(id) { for (var i = 0; i < docs.length; i++) if (docs[i].id === id) return docs[i]; return null; }
  function terms(q) { return q.toLowerCase().split(/\s+/).filter(Boolean); }
  function countOf(hay, needle) { var n = 0, i = 0; while ((i = hay.indexOf(needle, i)) !== -1) { n++; i += needle.length; } return n; }
  function esc(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  function matchPages(doc, ts) {
    var out = [];
    for (var i = 0; i < doc.text.length; i++) {
      var l = doc.text[i].toLowerCase(), ok = true, score = 0;
      for (var j = 0; j < ts.length; j++) { var c = countOf(l, ts[j]); if (!c) { ok = false; break; } score += c; }
      if (ok) out.push({ page: i + 1, score: score, idx: l.indexOf(ts[0]) });
    }
    return out;
  }
  function highlight(text, ts) {
    var frag = document.createDocumentFragment();
    if (!ts.length) { frag.appendChild(document.createTextNode(text)); return frag; }
    var parts = text.split(new RegExp('(' + ts.map(esc).join('|') + ')', 'ig'));
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue;
      frag.appendChild(i % 2 === 1 ? h('mark', { text: parts[i] }) : document.createTextNode(parts[i]));
    }
    return frag;
  }
  function snippet(doc, hit) {
    var t = doc.text[hit.page - 1] || '';
    var s = Math.max(0, hit.idx - 70), e = Math.min(t.length, hit.idx + 160);
    return (s > 0 ? '… ' : '') + t.slice(s, e) + (e < t.length ? ' …' : '');
  }

  function openDoc(d, page) { location.hash = '#/read/' + d.id + '/' + (page || 1); }

  function renderList() {
    main.textContent = '';
    var q = qIn.value.trim();
    if (q) return renderResults(q);
    if (!docs.length) {
      main.appendChild(h('div', { class: 'empty' }, h('h2', { text: 'Nothing on this shelf yet' }), h('p', { text: 'Check back once documents have been added.' })));
      return;
    }
    main.appendChild(h('p', { class: 'count', text: docs.length + (docs.length === 1 ? ' document' : ' documents') }));
    var ul = h('ul', { class: 'list' });
    docs.forEach(function (d) {
      var meta = h('div', { class: 'meta', text: d.pages + (d.pages === 1 ? ' page' : ' pages') + ' · ' + bytes(d.size || 0) });
      if (d.noText) meta.appendChild(h('span', { class: 'tag', text: 'no searchable text' }));
      ul.appendChild(h('li', { class: 'row' },
        h('div', { class: 'badge', text: 'PDF' }),
        h('div', { class: 'rowmain' }, h('button', { class: 'rowtitle', type: 'button', onclick: function () { openDoc(d, 1); }, text: d.title }), meta),
        h('button', { class: 'btn primary', type: 'button', onclick: function () { openDoc(d, 1); }, text: 'Read' })));
    });
    main.appendChild(ul);
  }

  function renderResults(q) {
    var ts = terms(q), res = [];
    docs.forEach(function (d) {
      var th = ts.every(function (t) { return d.title.toLowerCase().indexOf(t) !== -1; });
      var ph = matchPages(d, ts);
      if (th || ph.length) res.push({ doc: d, pages: ph.sort(function (a, b) { return b.score - a.score; }), total: ph.reduce(function (a, p) { return a + p.score; }, 0) + (th ? 50 : 0) });
    });
    res.sort(function (a, b) { return b.total - a.total; });
    if (!res.length) {
      main.appendChild(h('div', { class: 'empty' }, h('h2', { text: 'No matches' }), h('p', { text: 'Nothing on the shelf contains “' + q + '”. Try fewer or different words.' })));
      return;
    }
    main.appendChild(h('p', { class: 'count', text: res.length + (res.length === 1 ? ' document matches' : ' documents match') }));
    res.forEach(function (r) {
      var first = r.pages.length ? Math.min.apply(null, r.pages.map(function (p) { return p.page; })) : 1;
      var box = h('div', { class: 'result' });
      box.appendChild(h('button', { class: 'rowtitle', type: 'button', onclick: function () { openDoc(r.doc, first); } }, highlight(r.doc.title, ts)));
      box.appendChild(h('div', { class: 'meta', text: r.pages.length ? r.pages.length + (r.pages.length === 1 ? ' page matches' : ' pages match') : 'Title match' }));
      if (r.pages.length) {
        var sn = h('div', { class: 'snips' });
        r.pages.slice(0, 3).forEach(function (p) {
          sn.appendChild(h('button', { class: 'snip', type: 'button', onclick: function () { openDoc(r.doc, p.page); } },
            h('span', { class: 'snp', text: 'p. ' + p.page }),
            h('span', { class: 'snt' }, highlight(snippet(r.doc, p), ts))));
        });
        box.appendChild(sn);
      }
      main.appendChild(box);
    });
  }

  function pdfReady() {
    return new Promise(function (res, rej) {
      var t = 0;
      (function w() {
        if (window.pdfjsLib) { window.pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER; res(window.pdfjsLib); }
        else if (t++ > 200) rej(new Error('PDF reader did not load'));
        else setTimeout(w, 100);
      })();
    });
  }

  async function renderReader(d, startPage) {
    var my = ++token;
    main.textContent = '';
    main.appendChild(h('div', { class: 'readhead' },
      h('a', { class: 'btn', href: '#/', text: '← All PDFs' }),
      h('h1', { text: d.title }),
      h('button', { class: 'btn', type: 'button', onclick: function (e) { shareDoc(d, e.currentTarget); }, text: 'Share' }),
      h('a', { class: 'btn', href: d.file, target: '_blank', rel: 'noopener', text: 'Open original' })));
    var ts = terms(qIn.value.trim());
    var wrap = h('div', { class: 'pages' });
    if (ts.length) {
      var mp = matchPages(d, ts);
      if (mp.length) {
        var chips = h('div', { class: 'chips' }, h('span', { text: '“' + qIn.value.trim() + '” appears on:' }));
        mp.forEach(function (p) { chips.appendChild(h('button', { class: 'chip', type: 'button', onclick: function () { goPage(wrap, p.page); }, text: 'p. ' + p.page })); });
        main.appendChild(chips);
      }
    }
    main.appendChild(wrap);
    wrap.appendChild(h('div', { class: 'meta', text: 'Loading document…' }));
    var pdf;
    try {
      var lib = await pdfReady();
      pdf = await lib.getDocument(d.file).promise;
    } catch (e) {
      if (my !== token) return;
      wrap.textContent = '';
      wrap.appendChild(h('div', { class: 'empty' }, h('h2', { text: 'This PDF could not be shown here' }),
        h('p', {}, 'Use ', h('a', { href: d.file, target: '_blank', rel: 'noopener', text: 'Open original' }), ' to read it in a new tab.')));
      return;
    }
    if (my !== token) return;
    wrap.textContent = '';
    var first = await pdf.getPage(1), vp = first.getViewport({ scale: 1 });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); drawPage(pdf, en.target, my); } });
    }, { rootMargin: '900px 0px' });
    for (var p = 1; p <= pdf.numPages; p++) {
      var el = h('div', { class: 'pg', 'data-p': String(p), style: 'aspect-ratio:' + (vp.width / vp.height) }, h('span', { text: 'Page ' + p }));
      wrap.appendChild(el); io.observe(el);
    }
    var target = Math.min(Math.max(1, startPage || 1), pdf.numPages);
    if (target > 1) setTimeout(function () { goPage(wrap, target); }, 50); else window.scrollTo(0, 0);
  }
  function shareDoc(d, btn) {
    var url = location.origin + location.pathname + '#/read/' + d.id + '/1';
    if (navigator.share) {
      navigator.share({ title: d.title, url: url }).catch(function () {});
      return;
    }
    var done = function (msg) {
      btn.textContent = msg;
      setTimeout(function () { btn.textContent = 'Share'; }, 2500);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(function () { done('Link copied'); }, function () { done(url); });
    } else {
      done(url);
    }
  }
  function goPage(wrap, n) { var el = wrap.querySelector('[data-p="' + n + '"]'); if (el) el.scrollIntoView({ block: 'start' }); }
  async function drawPage(pdf, el, my) {
    if (my !== token) return;
    try {
      var n = parseInt(el.getAttribute('data-p'), 10);
      var page = await pdf.getPage(n);
      var base = page.getViewport({ scale: 1 });
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var scale = Math.min((el.clientWidth || 800) * dpr, 1800) / base.width;
      var vp = page.getViewport({ scale: scale });
      var c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
      if (my !== token) return;
      el.textContent = ''; el.classList.add('done'); el.style.aspectRatio = c.width + '/' + c.height;
      el.appendChild(c); el.appendChild(h('span', { class: 'no', text: n + ' / ' + pdf.numPages }));
    } catch (e) { el.textContent = 'Page could not be drawn'; }
  }

  function route() {
    var m = /^#\/read\/([a-z0-9-]+)\/(\d+)$/.exec(location.hash);
    if (m) { var d = find(m[1]); if (d) return renderReader(d, parseInt(m[2], 10)); }
    token++; renderList();
  }
  window.addEventListener('hashchange', route);
  var timer;
  qIn.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () { if (/^#\/read\//.test(location.hash)) location.hash = '#/'; else renderList(); }, 140);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && document.activeElement !== qIn) { e.preventDefault(); qIn.focus(); }
  });

  fetch('library.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (data) {
    docs = (data && data.docs) || [];
    route();
  }).catch(function () {
    main.textContent = '';
    main.appendChild(h('div', { class: 'empty' }, h('h2', { text: 'Library not built yet' }), h('p', { text: 'Run the build step so library.json exists.' })));
  });
})();
