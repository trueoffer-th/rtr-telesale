(function () {
  'use strict';
  var CFG = window.APP_CONFIG || {};
  var API = CFG.API_URL || '';
  var STORE_KEY = 'rtr_tele_lead_v1';
  var CIRC = 2 * Math.PI * 52;

  function $(id) { var el = document.getElementById(id); if (el) return el; el = document.createElement('div'); el.value = ''; return el; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function sget(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sset(k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  var params = new URLSearchParams(location.search);
  var sid = sget('rtr_sid');
  if (!sid) { sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 8); sset('rtr_sid', sid); }
  var src = params.get('src') || params.get('utm_source') || '';
  var ONLINE = document.body.getAttribute('data-form') === 'online';
  var channel = String(params.get('ch') || (ONLINE ? 'online' : 'shop')).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);

  function track(ev, extra) {
    if (!API) return;
    var body = JSON.stringify(Object.assign({ action: 'track', event: ev, sid: sid, channel: channel }, extra || {}));
    try {
      if (navigator.sendBeacon) navigator.sendBeacon(API, new Blob([body], { type: 'text/plain' }));
      else fetch(API, { method: 'POST', body: body, keepalive: true });
    } catch (e) {}
  }

  /* ---------- render static parts ---------- */
  if (CFG.NOTICE) $('notice').innerHTML = CFG.NOTICE.map(esc).join('<br>');
  if (CFG.PRIVACY_URL) { $('privacyLink').href = CFG.PRIVACY_URL; $('privacyLink').hidden = false; }
  (CFG.PROVINCES || []).forEach(function (p) { var o = document.createElement('option'); o.value = o.textContent = p; $('province').appendChild(o); });


  /* ---------- shop search: รายชื่อร้านเป็นไฟล์ shops.json บน GitHub Pages (โหลดครั้งเดียวตอนเปิดหน้า ค้นในเครื่อง) ---------- */
  var BASE = (document.currentScript && document.currentScript.src || location.href).replace(/[^\/]*(\?.*)?$/, '');
  var SHOPS = null, picked = null, anyProv = false; // anyProv = ลูกค้ากดค้นร้านจากจังหวัดอื่น (แนะนำแล้วติดตั้งข้ามจังหวัด)
  function norm(t) { return String(t || '').toLowerCase().replace(/[\s.\-_'"()]/g, ''); }
  function fromApi() { // สำรอง: ถ้าไม่มีไฟล์ shops.json ดึงจากระบบแทน (ช้ากว่า ~2 วิ)
    return fetch(API + '?action=shops').then(function (r) { return r.json(); }).then(function (j) {
      var p = [], idx = {};
      return { p: p, s: (j.shops || []).map(function (r) { if (!(r[3] in idx)) { idx[r[3]] = p.length; p.push(r[3]); } return [r[0], r[1], r[2], idx[r[3]]]; }) };
    });
  }
  var shopsReady = fetch(BASE + 'shops.json?v=1').then(function (r) { if (!r.ok) throw new Error('no file'); return r.json(); }).catch(fromApi).then(function (j) {
    SHOPS = (j.s || []).map(function (r) { return { c: r[0], n: r[1], d: r[2], p: j.p[r[3]] || '', k: norm(r[1]) }; });
    var q = $('shopSearch').value; if (q && document.activeElement === $('shopSearch')) renderResults(q);
    return SHOPS;
  }).catch(function () { SHOPS = []; return SHOPS; });

  function shopMeta(s) { return [s.d, s.p].filter(Boolean).join(' · ') + ' · รหัส ' + s.c; }
  function pickShop(s) {
    var prov0 = $('province').value;
    picked = s;
    picked.cross = !!(prov0 && s.p && s.p !== prov0); // ร้านอยู่คนละจังหวัดกับที่ติดตั้ง
    $('shopPickedName').textContent = s.n;
    $('shopPickedMeta').textContent = shopMeta(s) + (picked.cross ? ' · ร้านต่างจังหวัด' : '');
    $('shopPicked').hidden = false; $('shopSearchBox').hidden = true; $('shopResults').hidden = true;
    var sel = $('province'); if (sel && s.p && !sel.value) { sel.value = s.p; } // ยังไม่เลือกจังหวัด → ตั้งจังหวัดตามร้าน
    shopHint();
    if (!$('formError').hidden) showError('');
    track('shop_pick', { shop: s.c });
  }
  $('shopClear').addEventListener('click', function () {
    picked = null; anyProv = false; shopHint();
    $('shopPicked').hidden = true; $('shopSearchBox').hidden = false;
    $('shopSearch').value = ''; $('shopSearch').focus();
  });
  var lastResults = [];
  // ร้านผูกกับจังหวัด: เลือกจังหวัดแล้ว → ค้นเฉพาะร้านในจังหวัดนั้น · ยังไม่เลือก → ค้นทุกจังหวัด แล้วตั้งจังหวัดตามร้านที่เลือก
  function shopHint() {
    var prov = $('province').value;
    $('shopSearch').placeholder = prov && !anyProv ? 'ค้นร้านใน' + prov + ' (ชื่อร้าน หรือรหัส 4 หลัก)' : 'พิมพ์ชื่อร้าน หรือรหัส 4 หลัก (ทุกจังหวัด)';
  }
  function renderResults(raw) {
    var box = $('shopResults'), q = norm(raw);
    if (!q) { box.hidden = true; return; }
    if (!SHOPS) { box.innerHTML = '<li class="none">กำลังโหลดรายชื่อร้าน…</li>'; box.hidden = false; return; }
    var prov = $('province').value, digits = /^\d+$/.test(q), hits = [];
    for (var i = 0; i < SHOPS.length; i++) {
      var s = SHOPS[i];
      if (prov && !anyProv && s.p !== prov) continue;
      var at = digits ? (s.c.indexOf(q) === 0 ? 0 : -1) : s.k.indexOf(q);
      if (at < 0) continue;
      hits.push({ s: s, r: (prov && s.p !== prov ? 2 : 0) + (at === 0 ? 0 : 1) });
    }
    hits.sort(function (a, b) { return a.r - b.r || a.s.n.length - b.s.n.length; });
    lastResults = hits.slice(0, 8).map(function (h) { return h.s; });
    box.innerHTML = lastResults.length
      ? lastResults.map(function (s, i) { return '<li data-i="' + i + '">' + esc(s.n) + '<small>' + esc(shopMeta(s)) + '</small></li>'; }).join('')
      : '<li class="none">' + (digits && q.length < 4 ? 'พิมพ์รหัสให้ครบ 4 หลัก'
        : 'ไม่พบร้านนี้' + (prov && !anyProv ? 'ใน' + esc(prov) + ' ลองพิมพ์ชื่อให้สั้นลง หรือค้นจากจังหวัดอื่นด้านล่าง' : ' ลองพิมพ์ชื่อให้สั้นลง หรือดูชื่อร้านบนป้าย')) + '</li>';
    // ปุ่มท้ายรายการ: สลับค้นร้านจากจังหวัดอื่น / กลับมาค้นเฉพาะจังหวัดที่ติดตั้ง
    if (prov) box.innerHTML += anyProv
      ? '<li class="more" data-more="0">← ค้นเฉพาะร้านใน' + esc(prov) + '</li>'
      : '<li class="more" data-more="1">ร้านที่แนะนำอยู่จังหวัดอื่น? แตะเพื่อค้นทุกจังหวัด</li>';
    box.hidden = false;
  }
  $('shopSearch').addEventListener('input', function (e) { renderResults(e.target.value); });
  $('shopSearch').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); if (lastResults.length === 1) pickShop(lastResults[0]); } });
  $('province').addEventListener('change', function () {
    var prov = $('province').value;
    anyProv = false;
    if (picked && prov && picked.p !== prov && !picked.cross) { // เปลี่ยนจังหวัดแล้วร้านเดิมไม่ได้อยู่จังหวัดนี้ → ล้างร้าน ให้เลือกใหม่ (ยกเว้นตั้งใจเลือกร้านต่างจังหวัด)
      picked = null;
      $('shopPicked').hidden = true; $('shopSearchBox').hidden = false; $('shopSearch').value = '';
    }
    if (picked) { picked.cross = !!(prov && picked.p !== prov); $('shopPickedMeta').textContent = shopMeta(picked) + (picked.cross ? ' · ร้านต่างจังหวัด' : ''); }
    shopHint();
    if ($('shopSearch').value) renderResults($('shopSearch').value);
  });
  $('shopResults').addEventListener('click', function (e) {
    var li = e.target.closest('li'); if (!li) return;
    if (li.dataset.more != null) { anyProv = li.dataset.more === '1'; shopHint(); renderResults($('shopSearch').value); $('shopSearch').focus(); return; }
    if (li.dataset.i == null) return;
    pickShop(lastResults[Number(li.dataset.i)]);
  });
  var pre = (params.get('s') || params.get('shop') || '').replace(/\D/g, '');
  if (pre.length === 4) shopsReady.then(function (list) {
    var hit = list.filter(function (s) { return s.c === pre; })[0];
    if (hit) pickShop(hit);
  });

  /* ---------- form ---------- */
  var started = false;
  $('leadForm').addEventListener('focusin', function () {
    if (started) return;
    started = true; track('form_start');
  });
  ['phone', 'phone2'].forEach(function (k) { $(k).addEventListener('input', function (e) { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); }); });
  function showError(msg) { $('formError').textContent = msg; $('formError').hidden = !msg; if (msg) $('formError').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  $('leadForm').addEventListener('input', function () { if (!$('formError').hidden) showError(''); });

  $('leadForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var fn = $('fname').value.trim(), ln = $('lname').value.trim(), p2 = $('phone2').value.replace(/\D/g, '');
    var data = {
      action: 'lead', sid: sid, src: src, form: 'online', channel: channel,
      name: (fn + ' ' + ln).trim() + (p2 ? ' (เบอร์อื่น ' + p2 + ')' : ''),
      phone: $('phone').value.replace(/\D/g, ''),
      province: $('province').value,
      shop_code: picked ? picked.c : '',
      consent: $('consent').checked,
      website: $('website').value
    };
    if (!fn) { $('fname').focus(); return showError('กรุณาระบุชื่อ'); }
    if (!ln) { $('lname').focus(); return showError('กรุณาระบุนามสกุล'); }
    if (!/^0\d{9}$/.test(data.phone)) { $('phone').focus(); return showError('กรุณาระบุเบอร์โทรศัพท์ 10 หลัก'); }
    if (p2 && !/^0\d{8,9}$/.test(p2)) { $('phone2').focus(); return showError('เบอร์โทรศัพท์อื่นไม่ถูกต้อง (หรือเว้นว่างไว้)'); }
    if (!data.province) return showError('กรุณาเลือกจังหวัดที่ติดตั้ง');
    if (!data.consent) return showError('กรุณาติ๊กยินยอมให้ติดต่อกลับ');
    if (!API) return showError('ระบบยังไม่พร้อม กรุณาลองใหม่ภายหลัง');
    track('submit');
    var btn = $('submitBtn'); btn.disabled = true; btn.textContent = 'กำลังส่ง…';
    showSending();
    fetch(API, { method: 'POST', body: JSON.stringify(data) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) throw new Error((j && j.error) || 'ส่งไม่สำเร็จ');
        var lead = { id: j.id, token: j.token, mode: j.mode, due: j.due, text: j.text || '', skew: (j.now || Date.now()) - Date.now(), status: j.status || 'waiting', savedAt: Date.now() };
        store(STORE_KEY, lead);
        showDone(lead);
      })
      .catch(function (err) {
        $('doneView').hidden = true; $('formView').hidden = false;
        showError(/[ก-๙]/.test(err.message) ? err.message : 'ส่งไม่สำเร็จ กรุณาลองใหม่อีกครั้ง');
      })
      .then(function () { btn.disabled = false; btn.textContent = 'ยืนยัน'; });
  });

  /* ---------- done / countdown ---------- */
  var tick = null, poll = null, lead = null;
  function showSending() {
    $('formView').hidden = true; $('doneView').hidden = false; window.scrollTo(0, 0);
    $('timerBox').hidden = true; $('okIcon').hidden = true;
    $('doneTitle').textContent = 'กำลังส่งข้อมูล…';
    $('doneText').textContent = 'ใช้เวลาไม่กี่วินาที กรุณาอย่าปิดหน้านี้';
    $('leadId').textContent = '…';
  }
  function now() { return Date.now() + (lead ? lead.skew || 0 : 0); }

  function showDone(l) {
    lead = l;
    $('formView').hidden = true; $('doneView').hidden = false;
    window.scrollTo(0, 0);
    $('leadId').textContent = l.id || '-';
    render();
    clearInterval(tick); tick = setInterval(render, 1000);
    startPoll();
  }

  function render() {
    if (!lead) return;
    var claimed = lead.status === 'claimed' || lead.status === 'closed';
    var title = $('doneTitle'), text = $('doneText'), timer = $('timerBox'), ok = $('okIcon');
    if (claimed) {
      timer.hidden = true; ok.hidden = false;
      title.textContent = 'เจ้าหน้าที่รับเรื่องแล้ว';
      text.textContent = lead.status === 'closed' ? 'ขอบคุณที่สนใจบริการของทรู' : 'กำลังโทรหาคุณ เตรียมรับสายได้เลย';
      clearInterval(tick);
      return;
    }
    ok.hidden = true;
    if (lead.mode !== 'countdown') {
      timer.hidden = true;
      title.textContent = 'รับข้อมูลเรียบร้อยแล้ว';
      text.textContent = lead.text || 'เจ้าหน้าที่จะติดต่อกลับโดยเร็วที่สุด';
      return;
    }
    timer.hidden = false;
    var left = Math.max(0, lead.due - now());
    var total = (CFG.SLA_MIN || 30) * 60000;
    var s = Math.ceil(left / 1000);
    $('mmss').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    $('ring').style.strokeDashoffset = String(CIRC * (1 - Math.min(1, left / total)));
    if (left <= 0) {
      timer.hidden = true;
      title.textContent = 'เจ้าหน้าที่กำลังติดต่อกลับ';
      text.textContent = 'กรุณารอรับสายจากเจ้าหน้าที่ทรู';
      clearInterval(tick);
    } else {
      timer.classList.remove('late');
      title.textContent = 'เจ้าหน้าที่จะโทรหาคุณภายใน';
      text.textContent = 'เตรียมรับสายได้เลย';
    }
  }

  function checkStatus() {
    if (!lead || !lead.token || !API || document.hidden) return;
    if (now() > (lead.due || 0) + 3 * 3600000) { clearInterval(poll); return; }
    fetch(API + '?action=status&t=' + encodeURIComponent(lead.token))
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) return;
        if (j.now) lead.skew = j.now - Date.now();
        if (j.status !== 'waiting' && lead.status === 'waiting') track('claimed_seen');
        lead.status = j.status;
        store(STORE_KEY, lead);
        render();
        if (j.status !== 'waiting') clearInterval(poll);
      }).catch(function () {});
  }
  function startPoll() {
    clearInterval(poll);
    if (!CFG.STATUS_POLL) return; // รับเคสใน Teams แล้ว ชีทไม่รู้สถานะทันที → ไม่ต้องเช็กสถานะ (เปิดใหม่ได้ด้วย STATUS_POLL: true ใน config.js)
    if (lead.status !== 'waiting') return;
    poll = setInterval(checkStatus, Math.max(10, CFG.POLL_SEC || 20) * 1000);
    setTimeout(checkStatus, 3000);
  }
  document.addEventListener('visibilitychange', function () { if (CFG.STATUS_POLL && !document.hidden && lead && lead.status === 'waiting') checkStatus(); });

  $('newLead').addEventListener('click', function () {
    store(STORE_KEY, null); lead = null; clearInterval(tick); clearInterval(poll);
    $('leadForm').reset(); picked = null; anyProv = false;
    $('shopPicked').hidden = true; $('shopSearchBox').hidden = false; shopHint();
    $('doneView').hidden = true; $('formView').hidden = false;
  });

  /* ---------- start ---------- */
  var saved = store(STORE_KEY);
  if (saved && saved.token && Date.now() - (saved.savedAt || 0) < 24 * 3600000) {
    showDone(saved);
  } else {
    store(STORE_KEY, null);
    track('scan');
  }
})();
