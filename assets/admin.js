/* ============================================================
   صفحة الإدارة — مسار ماركت
   بتتكلم مع Apps Script (apiUrl) بالكود: إحصائيات، طلبات،
   تغيير حالة، سجل الأوردر (Order_History)، تصدير، وطباعة فاتورة.
   ============================================================ */
(function () {
  var CFG = window.SITE_CONFIG || {};
  var LS_CODE = "masar_market_admin_code";
  var LS_UNLOCK = "masar_market_admin_v1";

  var $ = function (s) { return document.querySelector(s); };
  var state = { code: "", orders: [], stats: null };

  function money(n) {
    var v = Math.round(Number(n) || 0);
    return v.toLocaleString("ar-EG") + " " + (CFG.currency || "ج.م");
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function apiOn() { return !!(CFG.apiUrl && /^https?:\/\//.test(String(CFG.apiUrl))); }

  var seq = 0;
  // نداء JSONP للسكربت (بيتجاوز CORS)
  function api(params) {
    return new Promise(function (resolve) {
      if (!apiOn()) { resolve(null); return; }
      var cb = "mmCb" + (++seq) + "_" + Date.now();
      var q = Object.keys(params).map(function (k) {
        return encodeURIComponent(k) + "=" + encodeURIComponent(params[k] == null ? "" : params[k]);
      }).join("&");
      var s = document.createElement("script");
      var done = false;
      var t = setTimeout(function () { finish(null); }, 20000);
      function finish(data) {
        if (done) { return; }
        done = true;
        clearTimeout(t);
        try { delete window[cb]; } catch (e) { window[cb] = undefined; }
        if (s.parentNode) { s.parentNode.removeChild(s); }
        resolve(data || null);
      }
      window[cb] = function (d) { finish(d); };
      s.onerror = function () { finish(null); };
      s.src = CFG.apiUrl + (CFG.apiUrl.indexOf("?") >= 0 ? "&" : "?") + q + "&callback=" + cb;
      document.head.appendChild(s);
    });
  }

  function admin(sub, extra) {
    var p = { action: "admin", sub: sub, code: state.code };
    Object.keys(extra || {}).forEach(function (k) { p[k] = extra[k]; });
    return api(p);
  }

  /* ---------- بوابة الكود ---------- */
  function unlock() {
    $("#gate").hidden = true;
    $("#panel").hidden = false;
    load();
  }

  function tryGate() {
    var got = String($("#code").value || "").trim();
    if (!got) { $("#gateMsg").textContent = "اكتب كود الإدارة."; return; }
    $("#gateMsg").textContent = "بنتأكد من الكود…";
    state.code = got;
    admin("stats").then(function (res) {
      if (res && res.ok) {
        try { sessionStorage.setItem(LS_UNLOCK, "1"); sessionStorage.setItem(LS_CODE, got); } catch (e) {}
        $("#gateMsg").textContent = "";
        unlock();
        return;
      }
      var why = (res && res.error === "code") ? "الكود غلط، جرّب تاني."
        : (!apiOn() ? "مفيش خدمة طلبات متظبطة في data/config.js" : "الخدمة مش راضية ترد دلوقتي. جرّب تاني.");
      $("#gateMsg").textContent = why;
      state.code = "";
    });
  }

  /* ---------- تحميل ---------- */
  function load() {
    if (!state.code) { return; }
    $("#countLine").textContent = "بنجيب الطلبات…";
    Promise.all([admin("stats"), admin("list")]).then(function (r) {
      state.stats = r[0] && r[0].ok ? r[0] : null;
      state.orders = (r[1] && r[1].ok && r[1].orders) ? r[1].orders : [];
      renderStats();
      renderOrders();
    });
  }

  function renderStats() {
    var s = state.stats;
    if (!s) {
      $("#stats").innerHTML = '<p class="empty">مفيش أرقام — الخدمة مش بترد.</p>';
      $("#top").innerHTML = "";
      return;
    }
    $("#stats").innerHTML = [
      ["عدد الطلبات", s.count],
      ["إجمالي المبيعات", money(s.sales)],
      ["متوسط الطلب", money(s.avg)],
      ["آخر ٧ أيام", s.week]
    ].map(function (x) {
      return '<div class="stat"><b>' + esc(x[1]) + '</b><span>' + esc(x[0]) + '</span></div>';
    }).join("");

    $("#top").innerHTML = (s.top && s.top.length)
      ? s.top.map(function (t) {
          return '<div class="top-item"><span>' + esc(t[0]) + '</span><b>' + esc(t[1]) + ' قطعة</b></div>';
        }).join("")
      : '<p class="empty">لسه مفيش مبيعات.</p>';
  }

  var STATUSES = ["اتأكد", "اترتب", "اتشحن", "اتسلم", "ملغي"];

  function renderOrders() {
    var list = state.orders;
    $("#countLine").textContent = list.length ? (list.length + " طلب") : "";
    if (!list.length) {
      $("#tbl").innerHTML = '<p class="empty">مفيش طلبات لسه.</p>';
      return;
    }
    var rows = list.map(function (o, i) {
      var opts = STATUSES.map(function (s) {
        return '<option value="' + s + '"' + (String(o.status || "") === s ? " selected" : "") + '>' + s + '</option>';
      }).join("");
      return '<tr>' +
        '<td><b dir="ltr">' + esc(o.no) + '</b><div class="mini">' + esc(o.date || "") + '</div></td>' +
        '<td>' + esc(o.name) + '<div class="mini" dir="ltr">' + esc(o.phone) + '</div></td>' +
        '<td>' + esc(o.gov || "—") + '<div class="mini">' + esc(o.addr || "") + '</div></td>' +
        '<td>' + esc(o.items || "") + '</td>' +
        '<td><b>' + money((Number(o.total) || 0) + (Number(o.ship) || 0)) + '</b>' +
          '<div class="mini">شحن: ' + (o.ship == null ? "—" : money(o.ship)) + '</div></td>' +
        '<td><select class="st" data-i="' + i + '">' + opts + '</select></td>' +
        '<td class="acts">' +
          '<button class="btn btn-ghost small" type="button" data-hist="' + i + '">السجل</button> ' +
          '<button class="btn btn-ghost small" type="button" data-inv="' + i + '">فاتورة</button>' +
        '</td>' +
        '</tr>';
    }).join("");

    $("#tbl").innerHTML = '<table><thead><tr>' +
      '<th>الأوردر</th><th>العميل</th><th>المحافظة والعنوان</th><th>المنتجات</th><th>الإجمالي</th><th>الحالة</th><th>أدوات</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>';

    Array.prototype.forEach.call(document.querySelectorAll("select.st"), function (sel) {
      sel.addEventListener("change", function () {
        var i = Number(sel.getAttribute("data-i"));
        var o = state.orders[i];
        if (!o) { return; }
        sel.disabled = true;
        admin("setStatus", { no: o.no, status: sel.value }).then(function (res) {
          sel.disabled = false;
          if (res && res.ok) { o.status = res.status; load(); }
          else { sel.value = o.status; alert("مش قدرنا نغيّر الحالة. جرّب تاني."); }
        });
      });
    });

    Array.prototype.forEach.call(document.querySelectorAll("[data-hist]"), function (b) {
      b.addEventListener("click", function () {
        var o = state.orders[Number(b.getAttribute("data-hist"))];
        if (o) { showHistory(o); }
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-inv]"), function (b) {
      b.addEventListener("click", function () {
        var o = state.orders[Number(b.getAttribute("data-inv"))];
        if (o) { printInvoice(o); }
      });
    });
  }

  /* ---------- سجل الأوردر ---------- */
  function showHistory(o) {
    var box = $("#histBox");
    box.hidden = false;
    box.innerHTML = '<p class="mini">بنجيب السجل…</p>';
    admin("history", { no: o.no }).then(function (res) {
      if (!res || !res.ok) { box.innerHTML = '<p class="empty">مش قدرنا نجيب السجل.</p>'; return; }
      var rows = res.rows || [];
      box.innerHTML = '<div class="hist-head"><b>سجل الأوردر ' + esc(o.no) + '</b>' +
        '<button class="x" type="button" id="histClose" aria-label="قفل">&times;</button></div>' +
        (rows.length
          ? '<table class="hist-tbl"><thead><tr><th>التاريخ</th><th>الحالة</th><th>ملاحظات</th><th>بواسطة</th></tr></thead><tbody>' +
            rows.map(function (r) {
              return '<tr><td>' + esc(r.date) + '</td><td>' + esc(r.status) + '</td><td>' + esc(r.note) + '</td><td>' + esc(r.by) + '</td></tr>';
            }).join("") + '</tbody></table>'
          : '<p class="empty">مفيش حركات مسجلة.</p>');
      $("#histClose").addEventListener("click", function () { box.hidden = true; });
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  /* ---------- فاتورة للطباعة ---------- */
  function printInvoice(o) {
    var total = (Number(o.total) || 0) + (Number(o.ship) || 0);
    var items = String(o.items || "").split("،").map(function (x) { return x.trim(); }).filter(Boolean);
    var w = window.open("", "_blank");
    if (!w) { alert("المتصفح منع نافذة الطباعة. اسمح بالنوافذ المنبثقة وجرّب تاني."); return; }
    var html = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<title>فاتورة ' + esc(o.no) + '</title><style>' +
      'body{font-family:Tahoma,Arial,sans-serif;padding:24px;color:#1b1712}' +
      'h1{font-size:20px;margin:0 0 4px}.muted{color:#8c7d6d;font-size:12px}' +
      'table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}' +
      'th,td{border-bottom:1px solid #e6dccd;padding:8px;text-align:right}' +
      '.tot{margin-top:14px;font-size:14px}.tot div{display:flex;justify-content:space-between;padding:4px 0}' +
      '.big{font-weight:bold;border-top:1px solid #1b1712;margin-top:6px;padding-top:8px}' +
      '.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #c0552b;padding-bottom:10px}' +
      '</style></head><body>' +
      '<div class="head"><div><h1>' + esc(CFG.brand || "مسار ماركت") + '</h1>' +
      '<div class="muted">' + esc(CFG.tagline || "") + '</div>' +
      '<div class="muted">' + esc(CFG.area || "") + ' — ' + esc(CFG.phone || "") + '</div></div>' +
      '<div class="muted">فاتورة طلب<br><b dir="ltr">' + esc(o.no) + '</b><br>' + esc(o.date || "") + '</div></div>' +
      '<table><tbody>' +
      '<tr><th style="width:120px">الاسم</th><td>' + esc(o.name) + '</td></tr>' +
      '<tr><th>الموبايل</th><td dir="ltr">' + esc(o.phone) + '</td></tr>' +
      '<tr><th>المحافظة</th><td>' + esc(o.gov) + '</td></tr>' +
      '<tr><th>العنوان</th><td>' + esc(o.addr) + '</td></tr>' +
      (o.note ? '<tr><th>ملاحظات</th><td>' + esc(o.note) + '</td></tr>' : '') +
      '</tbody></table>' +
      '<table><thead><tr><th>المنتج</th></tr></thead><tbody>' +
      items.map(function (x) { return '<tr><td>' + esc(x) + '</td></tr>'; }).join("") +
      '</tbody></table>' +
      '<div class="tot">' +
      '<div><span>إجمالي المنتجات</span><b>' + money(o.total) + '</b></div>' +
      '<div><span>الشحن</span><b>' + (o.ship == null ? "—" : money(o.ship)) + '</b></div>' +
      '<div class="big"><span>الإجمالي</span><b>' + money(total) + '</b></div>' +
      '</div>' +
      '<p class="muted" style="margin-top:22px">شكرًا لطلبك من ' + esc(CFG.brand || "") + ' — الدفع عند الاستلام.</p>' +
      '<script>window.onload=function(){setTimeout(function(){window.print();},300);};<\/script>' +
      '</body></html>';
    w.document.open();
    w.document.write(html);
    w.document.close();
  }

  /* ---------- تصدير ---------- */
  function exportCSV() {
    var btn = $("#csvBtn");
    btn.disabled = true;
    admin("export").then(function (res) {
      btn.disabled = false;
      if (!res || !res.ok || !res.csv) { alert("التصدير مش راضي يشتغل دلوقتي. جرّب تاني."); return; }
      var blob = new Blob(["\ufeff" + res.csv], { type: "text/csv;charset=utf-8;" });
      var a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "masar-market-orders-" + new Date().toISOString().slice(0, 10) + ".csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    });
  }

  /* ---------- تشغيل ---------- */
  $("#brandName").textContent = CFG.brand || "مسار ماركت";
  $("#brandMark").textContent = String(CFG.brand || "م").trim().charAt(0);
  document.title = "إدارة المتجر — " + (CFG.brand || "مسار ماركت");
  $("#gateBtn").addEventListener("click", tryGate);
  $("#code").addEventListener("keydown", function (e) { if (e.key === "Enter") { tryGate(); } });
  $("#csvBtn").addEventListener("click", exportCSV);
  $("#reloadBtn").addEventListener("click", load);

  var unlocked = false, saved = "";
  try {
    unlocked = sessionStorage.getItem(LS_UNLOCK) === "1";
    saved = sessionStorage.getItem(LS_CODE) || "";
  } catch (e) {}
  if (unlocked && saved) { state.code = saved; unlock(); }
})();
