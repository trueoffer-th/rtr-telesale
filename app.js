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
  if (CFG.HEADLINE) $('headline').textContent = CFG.HEADLINE;
  if (CFG.SUBHEAD) $('subhead').textContent = CFG.SUBHEAD;
  $('hoursNote').textContent = CFG.HOURS_NOTE ? '* ' + CFG.HOURS_NOTE : '';
  if (CFG.PROMO_IMG) { $('promo').src = CFG.PROMO_IMG; $('promo').hidden = false; }
  if (CFG.PRIVACY_URL) { $('privacyLink').href = CFG.PRIVACY_URL; $('privacyLink').hidden = false; }
  (CFG.PROVINCES || []).forEach(function (p) { var o = document.createElement('option'); o.value = o.textContent = p; $('province').appendChild(o); });
  (CFG.CALL_TIMES || []).forEach(function (t) { var o = document.createElement('option'); o.value = o.textContent = t; $('callTime').appendChild(o); });
  $('packages').innerHTML = (CFG.PACKAGES || []).map(function (p, i) {
    return '<label class="choice"><input type="radio" name="pkg" value="' + esc(p) + '"' + (i === 0 ? '' : '') + '><span>' + esc(p) + '</span></label>';
  }).join('');

  /* ---------- shop search ---------- */
  var shops = null, shopLoading = null, picked = null, shopText = '';
  function loadShops() {
    if (shops) return Promise.resolve(shops);
    if (shopLoading) return shopLoading;
    if (!API) { shops = []; return Promise.resolve(shops); }
    shopLoading = fetch(API + '?action=shops').then(function (r) { return r.json(); })
      .then(function (j) { shops = (j && j.shops) || []; return shops; })
      .catch(function () { shops = []; return shops; });
    return shopLoading;
  }
  function pickShop(s) {
    picked = s; shopText = '';
    $('shopPickedName').textContent = s[1];
    $('shopPickedMeta').textContent = [s[2], s[3]].filter(Boolean).join(' · ') + ' · รหัส ' + s[0];
    $('shopPicked').hidden = false; $('shopSearchBox').hidden = true; $('shopResults').hidden = true;
    track('shop_pick', { shop: s[0] });
  }
  function pickText(t) {
    picked = null; shopText = t;
    $('shopPickedName').textContent = t;
    $('shopPickedMeta').textContent = 'ไม่พบในรายชื่อ ใช้ชื่อที่พิมพ์';
    $('shopPicked').hidden = false; $('shopSearchBox').hidden = true; $('shopResults').hidden = true;
  }
  $('shopClear').addEventListener('click', function () {
    picked = null; shopText = '';
    $('shopPicked').hidden = true; $('shopSearchBox').hidden = false;
    $('shopSearch').value = ''; $('shopSearch').focus();
  });
  var lastResults = [];
  function renderResults(q) {
    q = q.trim();
    var box = $('shopResults');
    if (!q) { box.hidden = true; return; }
    var digits = /^\d+$/.test(q), ql = q.toLowerCase();
    lastResults = (shops || []).filter(function (s) {
      return digits ? s[0].indexOf(q) === 0 : String(s[1]).toLowerCase().indexOf(ql) >= 0;
    }).slice(0, 8);
    var html = lastResults.map(function (s, i) {
      return '<li data-i="' + i + '">' + esc(s[1]) + '<small>' + esc([s[2], s[3]].filter(Boolean).join(' · ')) + ' · รหัส ' + esc(s[0]) + '</small></li>';
    }).join('');
    if (!lastResults.length) {
      html = digits && q.length < 4 ? '<li class="none">พิมพ์รหัสให้ครบ 4 หลัก</li>'
        : (digits ? '<li class="none">ไม่พบรหัสนี้ ลองพิมพ์ชื่อร้านแทน</li>'
          : '<li data-text="1">ใช้ชื่อ “' + esc(q) + '”<small>ไม่พบในรายชื่อร้าน</small></li>');
    }
    box.innerHTML = html; box.hidden = false;
  }
  $('shopSearch').addEventListener('focus', loadShops);
  $('shopSearch').addEventListener('input', function (e) {
    var q = e.target.value;
    loadShops().then(function () { if ($('shopSearch').value === q) renderResults(q); });
  });
  $('shopResults').addEventListener('click', function (e) {
    var li = e.target.closest('li'); if (!li) return;
    if (li.dataset.text) pickText($('shopSearch').value.trim());
    else if (li.dataset.i != null) pickShop(lastResults[Number(li.dataset.i)]);
  });
  var pre = (params.get('s') || params.get('shop') || '').replace(/\D/g, '');
  if (pre.length === 4) loadShops().then(function (list) {
    var hit = list.filter(function (s) { return s[0] === pre; })[0];
    if (hit) pickShop(hit);
  });

  /* ---------- form ---------- */
  var started = false;
  $('leadForm').addEventListener('focusin', function () {
    if (started) return;
    started = true; track('form_start');
    if (document.getElementById('shopSearch')) loadShops();
  });
  $('phone').addEventListener('input', function (e) { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 10); });
  function showError(msg) { $('formError').textContent = msg; $('formError').hidden = !msg; if (msg) $('formError').scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  $('leadForm').addEventListener('input', function () { if (!$('formError').hidden) showError(''); });

  $('leadForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var pkgEl = document.querySelector('input[name=pkg]:checked');
    var data = {
      action: 'lead', sid: sid, src: src, form: ONLINE ? 'online' : 'full', channel: channel,
      name: $('name').value.trim(),
      phone: $('phone').value.replace(/\D/g, ''),
      province: $('province').value,
      district: $('district').value.trim(),
      package: pkgEl ? pkgEl.value : '',
      call_time: $('callTime').value,
      shop_code: picked ? picked[0] : (/^\d{4}$/.test($('shopSearch').value.trim()) ? $('shopSearch').value.trim() : ''),
      shop_text: shopText,
      consent: $('consent').checked,
      website: $('website').value
    };
    if (data.name.length < 2) return showError('กรุณากรอกชื่อ–นามสกุล');
    if (!/^0\d{9}$/.test(data.phone)) return showError('กรุณากรอกเบอร์มือถือ 10 หลัก');
    if (!ONLINE && !data.province) return showError('กรุณาเลือกจังหวัดที่ติดตั้ง');
    if (!ONLINE && !data.package) return showError('กรุณาเลือกแพ็กเกจที่สนใจ');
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
      .then(function () { btn.disabled = false; btn.textContent = 'ส่งข้อมูล ให้ทรูโทรหาฉัน'; });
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
      timer.classList.add('late');
      title.textContent = 'ขออภัยที่ให้รอ';
      text.textContent = 'เจ้าหน้าที่จะติดต่อกลับโดยเร็วที่สุด';
    } else {
      timer.classList.remove('late');
      title.textContent = 'เซลทรูจะโทรหาคุณภายใน';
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
    if (lead.status !== 'waiting') return;
    poll = setInterval(checkStatus, Math.max(10, CFG.POLL_SEC || 20) * 1000);
    setTimeout(checkStatus, 3000);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && lead && lead.status === 'waiting') checkStatus(); });

  $('newLead').addEventListener('click', function () {
    store(STORE_KEY, null); lead = null; clearInterval(tick); clearInterval(poll);
    $('leadForm').reset(); picked = null; shopText = '';
    $('shopPicked').hidden = true; $('shopSearchBox').hidden = false;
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
