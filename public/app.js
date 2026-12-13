(function () {
  'use strict';
  var WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var main = document.getElementById('main');
  var qIn = document.getElementById('q');
  var docs = [];
  var token = 0;
  var ORD = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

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

  /* ---------- folders ---------- */
  function rank(name) {
    var l = name.toLowerCase();
    for (var i = 0; i < ORD.length; i++) if (new RegExp('\\b' + ORD[i] + '\\b').test(l)) return i;
    var m = /^(\d+)/.exec(l);
    if (m) return parseInt(m[1], 10) - 1;
    return Infinity;
  }
  function cmpNames(a, b) {
    var ra = rank(a), rb = rank(b);
    if (ra !== rb) return ra < rb ? -1 : 1;
    return a.localeCompare(b, undefined, { numeric: true });
  }
  function folderHash(p) { return p.length ? '#/f/' + p.map(encodeURIComponent).join('/') : '#/'; }
  function startsWith(p, base) {
    if (p.length < base.length) return false;
    for (var i = 0; i < base.length; i++) if (p[i] !== base[i]) return false;
    return true;
  }

  /* ---------- search helpers ---------- */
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

  /* ---------- download with site link stamped on first and last page ---------- */
  function siteUrl() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
  async function stampPdf(buf) {
    var L = window.PDFLib;
    if (!L) throw new Error('pdf-lib not loaded');
    var pdf = await L.PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
    var font = await pdf.embedFont(L.StandardFonts.Helvetica);
    var text = siteUrl(), size = 8;
    var tw = font.widthOfTextAtSize(text, size);
    var pages = pdf.getPages();
    var idx = pages.length > 1 ? [0, pages.length - 1] : [0];
    idx.forEach(function (i) {
      var pg = pages[i], box = pg.getCropBox();
      var x0 = box.x, y0 = box.y, w = box.width, hh = box.height;
      var a = ((pg.getRotation().angle % 360) + 360) % 360, x, y;
      if (a === 90) { x = x0 + w - 14; y = y0 + (hh - tw) / 2; }
      else if (a === 180) { x = x0 + (w + tw) / 2; y = y0 + hh - 14; }
      else if (a === 270) { x = x0 + 14; y = y0 + (hh + tw) / 2; }
      else { x = x0 + (w - tw) / 2; y = y0 + 14; }
      pg.drawText(text, { x: x, y: y, size: size, font: font, color: L.rgb(0, 0, 0), rotate: L.degrees(a) });
    });
    return await pdf.save();
  }
  function saveBlob(blob, name) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = u; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  async function downloadDoc(d, btn) {
    var label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Preparing…';
    var ok = true;
    try {
      var res = await fetch(d.file);
      if (!res.ok) throw new Error('fetch failed');
      var buf = await res.arrayBuffer();
      var out;
      try { out = await stampPdf(buf); } catch (e) { out = buf; }
      saveBlob(new Blob([out], { type: 'application/pdf' }), (d.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'document') + '.pdf');
    } catch (e) { ok = false; }
    btn.disabled = false;
    btn.textContent = ok ? label : 'Try again';
    if (!ok) setTimeout(function () { btn.textContent = label; }, 2500);
  }
  function dlButton(d, small) {
    return h('button', { class: 'btn', type: 'button', onclick: function (e) { downloadDoc(d, e.currentTarget); }, text: 'Download' });
  }

  /* ---------- folder view ---------- */
  function crumbs(base) {
    var nav = h('nav', { class: 'crumbs', 'aria-label': 'Folders' });
    if (!base.length) nav.appendChild(h('span', { class: 'cur', text: 'Home' }));
    else nav.appendChild(h('a', { href: '#/', text: 'Home' }));
    base.forEach(function (name, i) {
      nav.appendChild(h('span', { text: '›' }));
      if (i === base.length - 1) nav.appendChild(h('span', { class: 'cur', text: name }));
      else nav.appendChild(h('a', { href: folderHash(base.slice(0, i + 1)), text: name }));
    });
    return nav;
  }
  function docRow(d) {
    var meta = h('div', { class: 'meta', text: d.pages + (d.pages === 1 ? ' page' : ' pages') + ' · ' + bytes(d.size || 0) });
    if (d.noText) meta.appendChild(h('span', { class: 'tag', text: 'no searchable text' }));
    return h('li', { class: 'row' },
      h('div', { class: 'badge', text: 'PDF' }),
      h('div', { class: 'rowmain' }, h('button', { class: 'rowtitle', type: 'button', onclick: function () { openDoc(d, 1); }, text: d.title }), meta),
      h('div', { class: 'rowact' },
        h('button', { class: 'btn primary', type: 'button', onclick: function () { openDoc(d, 1); }, text: 'Read' }),
        dlButton(d)));
  }
  function renderFolder(base) {
    main.textContent = '';
    if (!docs.length) {
      main.appendChild(h('div', { class: 'empty' }, h('h2', { text: 'Nothing here yet' }), h('p', { text: 'Check back once documents have been added.' })));
      return;
    }
    var inside = docs.filter(function (d) { return startsWith(d.path, base); });
    if (base.length && !inside.length) {
      main.appendChild(h('div', { class: 'empty' }, h('h2', { text: 'Folder not found' }), h('p', {}, h('a', { href: '#/', text: 'Go to Home' }))));
      return;
    }
    main.appendChild(crumbs(base));
    var subs = {}, direct = [];
    inside.forEach(function (d) {
      if (d.path.length === base.length) direct.push(d);
      else { var n = d.path[base.length]; subs[n] = (subs[n] || 0) + 1; }
    });
    var names = Object.keys(subs).sort(cmpNames);
    if (names.length) {
      main.appendChild(h('p', { class: 'count', text: names.length + (names.length === 1 ? ' folder' : ' folders') }));
      var fl = h('ul', { class: 'list' });
      names.forEach(function (n) {
        var go = function () { location.hash = folderHash(base.concat(n)); };
        fl.appendChild(h('li', { class: 'row' },
          h('div', { class: 'badge folder' }),
          h('div', { class: 'rowmain' }, h('button', { class: 'rowtitle', type: 'button', onclick: go, text: n }),
            h('div', { class: 'meta', text: subs[n] + (subs[n] === 1 ? ' document' : ' documents') })),
          h('div', { class: 'rowact' }, h('button', { class: 'btn primary', type: 'button', onclick: go, text: 'Open' }))));
      });
      main.appendChild(fl);
    }
    if (direct.length) {
      direct.sort(function (a, b) { return a.title.localeCompare(b.title, undefined, { numeric: true }); });
      main.appendChild(h('p', { class: 'count', text: direct.length + (direct.length === 1 ? ' document' : ' documents') }));
      var dl = h('ul', { class: 'list' });
      direct.forEach(function (d) { dl.appendChild(docRow(d)); });
      main.appendChild(dl);
    }
  }

  /* ---------- search results ---------- */
  function renderResults(q) {
    main.textContent = '';
    var ts = terms(q), res = [];
    docs.forEach(function (d) {
      var th = ts.every(function (t) { return d.title.toLowerCase().indexOf(t) !== -1; });
      var ph = matchPages(d, ts);
      if (th || ph.length) res.push({ doc: d, pages: ph.sort(function (a, b) { return b.score - a.score; }), total: ph.reduce(function (a, p) { return a + p.score; }, 0) + (th ? 50 : 0) });
    });
    res.sort(function (a, b) { return b.total - a.total; });
    if (!res.length) {
      main.appendChild(h('div', { class: 'empty' }, h('h2', { text: 'No matches' }), h('p', { text: 'Nothing on the site contains “' + q + '”. Try fewer or different words.' })));
      return;
    }
    main.appendChild(h('p', { class: 'count', text: res.length + (res.length === 1 ? ' document matches' : ' documents match') }));
    res.forEach(function (r) {
      var first = r.pages.length ? Math.min.apply(null, r.pages.map(function (p) { return p.page; })) : 1;
      var box = h('div', { class: 'result' });
      box.appendChild(h('div', { class: 'resulthead' },
        h('button', { class: 'rowtitle', type: 'button', onclick: function () { openDoc(r.doc, first); } }, highlight(r.doc.title, ts)),
        dlButton(r.doc)));
      var where = r.doc.path.length ? r.doc.path.join(' › ') + ' · ' : '';
      box.appendChild(h('div', { class: 'meta', text: where + (r.pages.length ? r.pages.length + (r.pages.length === 1 ? ' page matches' : ' pages match') : 'Title match') }));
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

  /* ---------- reader ---------- */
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
  async function renderReader(d, startPage) {
    var my = ++token;
    main.textContent = '';
    main.appendChild(h('div', { class: 'readhead' },
      h('a', { class: 'btn', href: folderHash(d.path), text: '← Back' }),
      h('h1', { text: d.title }),
      h('button', { class: 'btn', type: 'button', onclick: function (e) { shareDoc(d, e.currentTarget); }, text: 'Share' }),
      h('button', { class: 'btn primary', type: 'button', onclick: function (e) { downloadDoc(d, e.currentTarget); }, text: 'Download' })));
    if (d.path.length) main.appendChild(h('p', { class: 'meta', text: d.path.join(' › ') }));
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
        h('p', { text: 'Use the Download button to save it and read it on your device.' })));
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

  /* ---------- routing ---------- */
  function route() {
    var hash = location.hash;
    var m = /^#\/read\/([a-z0-9-]+)\/(\d+)$/.exec(hash);
    if (m) { var d = find(m[1]); if (d) return renderReader(d, parseInt(m[2], 10)); }
    token++;
    var f = /^#\/f\/(.+)$/.exec(hash);
    if (f) {
      qIn.value = '';
      var parts = f[1].split('/').map(function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } });
      return renderFolder(parts);
    }
    var q = qIn.value.trim();
    if (q) return renderResults(q);
    renderFolder([]);
  }
  window.addEventListener('hashchange', route);
  var timer;
  qIn.addEventListener('input', function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (location.hash === '' || location.hash === '#' || location.hash === '#/') route();
      else location.hash = '#/';
    }, 140);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && document.activeElement !== qIn) { e.preventDefault(); qIn.focus(); }
  });

  fetch('library.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (data) {
    docs = ((data && data.docs) || []).map(function (d) { d.path = d.path || []; return d; });
    route();
  }).catch(function () {
    main.textContent = '';
    main.appendChild(h('div', { class: 'empty' }, h('h2', { text: 'Library not built yet' }), h('p', { text: 'Run the build step so library.json exists.' })));
  });
})();
