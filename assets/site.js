/* 栏目切换 + 分面板筛选：渐进增强，无 JS 时全部栏目依次堆叠、所有条目依然可读 */
(function () {
  'use strict';

  var tabbarInner = document.querySelector('.tabbar-inner');
  var panesHost = document.querySelector('.tabs-panels');
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab[data-pane-target]'));
  var panes = Array.prototype.slice.call(document.querySelectorAll('.pane[data-pane]'));
  if (!tabs.length || !panes.length) return;

  /* ---------- 手动排序：拖动标签后写入 localStorage，刷新后保留 ---------- */
  var ORDER_KEY = 'daily-news-tab-order-v1';

  function keyOf(el) { return el.getAttribute('data-pane-target') || el.getAttribute('data-pane'); }
  function refreshLists() {
    tabs = Array.prototype.slice.call(document.querySelectorAll('.tab[data-pane-target]'));
    panes = Array.prototype.slice.call(document.querySelectorAll('.pane[data-pane]'));
  }
  function applyOrder(keys) {
    if (!tabbarInner || !panesHost || !Array.isArray(keys) || !keys.length) return;
    var tabByKey = {}, paneByKey = {};
    tabs.forEach(function (t) { tabByKey[keyOf(t)] = t; });
    panes.forEach(function (p) { paneByKey[keyOf(p)] = p; });
    var used = {};
    function place(k) {
      if (!k || used[k] || !tabByKey[k]) return;
      tabbarInner.appendChild(tabByKey[k]);
      if (paneByKey[k]) panesHost.appendChild(paneByKey[k]);
      used[k] = true;
    }
    keys.forEach(place);
    tabs.forEach(function (t) { place(keyOf(t)); });
    refreshLists();
  }
  function loadOrder() {
    try {
      var raw = window.localStorage.getItem(ORDER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveOrder() {
    try {
      window.localStorage.setItem(ORDER_KEY, JSON.stringify(tabs.map(keyOf)));
    } catch (e) { /* 隐私模式下忽略 */ }
  }
  applyOrder(loadOrder());

  var defaultTab = tabs[0].getAttribute('data-pane-target');

  /* ---------- 筛选白名单：从该面板实际渲染的按钮推导，不写死栏目 ---------- */
  function allowedDirs(paneName) {
    var pane = document.querySelector('.pane[data-pane="' + paneName + '"]');
    var dirs = ['all'];
    if (pane) {
      pane.querySelectorAll('.filter[data-dir]').forEach(function (btn) {
        var d = btn.getAttribute('data-dir');
        if (d && dirs.indexOf(d) < 0) dirs.push(d);
      });
    }
    return dirs;
  }

  function apply(paneName, dir) {
    var pane = document.querySelector('.pane[data-pane="' + paneName + '"]');
    if (!pane) return;
    var allowed = allowedDirs(paneName);
    if (allowed.indexOf(dir) < 0) dir = 'all';
    pane.querySelectorAll('.card[data-dir]').forEach(function (card) {
      card.hidden = dir !== 'all' && card.getAttribute('data-dir') !== dir;
    });
    pane.querySelectorAll('.filter').forEach(function (btn) {
      var on = btn.getAttribute('data-dir') === dir;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function dirFromUrl(paneName) {
    var v = new URLSearchParams(window.location.search).get('dir');
    var allowed = allowedDirs(paneName);
    return allowed.indexOf(v) >= 0 ? v : 'all';
  }

  document.querySelectorAll('.filter').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var pane = btn.closest('.pane');
      var paneName = pane ? pane.getAttribute('data-pane') : defaultTab;
      var dir = btn.getAttribute('data-dir') || 'all';
      apply(paneName, dir);
      try {
        var url = new URL(window.location.href);
        if (dir === 'all') { url.searchParams.delete('dir'); }
        else { url.searchParams.set('dir', dir); }
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch (e) { /* 忽略不支持 History API 的环境 */ }
    });
  });

  /* ---------- 栏目切换：菜单项与面板均由配置生成 ---------- */
  function valid(name) {
    return tabs.some(function (t) { return t.getAttribute('data-pane-target') === name; });
  }

  function fromUrl() {
    var v = new URLSearchParams(window.location.search).get('tab');
    return valid(v) ? v : defaultTab;
  }

  function select(name, push) {
    if (!valid(name)) name = defaultTab;
    tabs.forEach(function (t) {
      var on = t.getAttribute('data-pane-target') === name;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    panes.forEach(function (p) {
      p.hidden = p.getAttribute('data-pane') !== name;
    });
    apply(name, dirFromUrl(name));
    if (push) {
      try {
        var url = new URL(window.location.href);
        if (name === defaultTab) { url.searchParams.delete('tab'); }
        else { url.searchParams.set('tab', name); }
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch (e) { /* 忽略不支持 History API 的环境 */ }
    }
  }

  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      select(t.getAttribute('data-pane-target'), true);
    });
  });

  /* ---------- 左右箭头：循环切换当前栏目并滚动到可见位置 ---------- */
  function stepTab(step) {
    if (!tabs.length) return;
    var i = 0;
    tabs.forEach(function (t, idx) { if (t.classList.contains('active')) i = idx; });
    var target = tabs[(i + step + tabs.length) % tabs.length];
    select(target.getAttribute('data-pane-target'), true);
    if (target.scrollIntoView) {
      target.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }
  document.querySelectorAll('.tab-arrow[data-tab-step]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var step = parseInt(btn.getAttribute('data-tab-step'), 10) || 0;
      stepTab(step);
    });
  });

  /* ---------- 拖动排序：HTML5 DnD（鼠标），同步面板顺序并持久化 ---------- */
  var dragging = null;
  function clearDropHints() {
    tabs.forEach(function (t) { t.classList.remove('drop-before', 'drop-after'); });
  }
  function paneFor(tab) {
    var key = keyOf(tab);
    for (var i = 0; i < panes.length; i++) {
      if (keyOf(panes[i]) === key) return panes[i];
    }
    return null;
  }
  tabs.forEach(function (t) {
    t.draggable = true;
    t.setAttribute('title', '按住拖动可调整栏目顺序');
    t.addEventListener('dragstart', function (e) {
      dragging = t;
      t.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
      try { e.dataTransfer.setData('text/plain', keyOf(t)); } catch (err) {}
    });
    t.addEventListener('dragover', function (e) {
      if (!dragging || dragging === t) return;
      e.preventDefault();
      var rect = t.getBoundingClientRect();
      var after = e.clientX > rect.left + rect.width / 2;
      clearDropHints();
      t.classList.add(after ? 'drop-after' : 'drop-before');
    });
    t.addEventListener('dragleave', function () { clearDropHints(); });
    t.addEventListener('drop', function (e) {
      if (!dragging || dragging === t) return;
      e.preventDefault();
      var rect = t.getBoundingClientRect();
      var after = e.clientX > rect.left + rect.width / 2;
      var movingPane = paneFor(dragging);
      var targetPane = paneFor(t);
      tabbarInner.insertBefore(dragging, after ? t.nextSibling : t);
      if (movingPane && panesHost && targetPane) {
        panesHost.insertBefore(movingPane, after ? targetPane.nextSibling : targetPane);
      }
      clearDropHints();
      dragging.classList.remove('dragging');
      dragging = null;
      refreshLists();
      saveOrder();
    });
    t.addEventListener('dragend', function () {
      if (dragging) dragging.classList.remove('dragging');
      clearDropHints();
      dragging = null;
    });
  });

  /* ---------- 天气：点击城市名切换，15 天预报以 5 天为窗口翻页 ---------- */
  var cityBtns = Array.prototype.slice.call(document.querySelectorAll('.weather-city-btn[data-city]'));
  var cityPanels = Array.prototype.slice.call(document.querySelectorAll('.weather-city-panel[data-city]'));
  function showCity(name) {
    cityBtns.forEach(function (btn) {
      var on = btn.getAttribute('data-city') === name;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    cityPanels.forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-city') !== name;
    });
  }
  cityBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      showCity(btn.getAttribute('data-city'));
    });
  });

  /* ---------- 真实日期：以访问者浏览器本地时间为准，而非构建/上传时写入的数据日期 ---------- */
  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  var realToday = (function () {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  })();
  /* 按真实日期重标 is-today，返回匹配项下标；找不到时清除旧标记并返回 -1 */
  function markRealToday(cards, dateSel) {
    var found = -1;
    cards.forEach(function (c, i) {
      var el = c.querySelector(dateSel);
      var hit = !!el && el.textContent.trim() === realToday;
      c.classList.toggle('is-today', hit);
      if (hit && found < 0) found = i;
    });
    return found;
  }

  /* ---------- 红框详情：把日历当日详情、天气当日概况换成真实日期 ---------- */
  var CAL_LOOKUP = window.__CALENDAR_LOOKUP__ || { byDate: {}, today: {} };
  var WX_LOOKUP = window.__WEATHER_LOOKUP__ || {};
  function dateDiff(a, b) {
    var ta = Date.parse(a + 'T00:00:00Z'), tb = Date.parse(b + 'T00:00:00Z');
    return isNaN(ta) || isNaN(tb) ? 0 : Math.round((tb - ta) / 86400000);
  }
  var GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
  var ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  function ganziAt(idx) { idx = ((idx % 60) + 60) % 60; return GAN[idx % 10] + ZHI[idx % 12]; }
  var WEEK_FULL = {
    '周一': '星期一', '周二': '星期二', '周三': '星期三', '周四': '星期四',
    '周五': '星期五', '周六': '星期六', '周日': '星期日',
  };

  /* 日历当日详情（红框） */
  (function updateCalendarToday() {
    var box = document.querySelector('.calendar-today');
    if (!box) return;
    var base = CAL_LOOKUP.today || {};
    var info = (CAL_LOOKUP.byDate || {})[realToday];
    if (!info && !base.date) return;
    var diff = base.date ? dateDiff(base.date, realToday) : 0;
    var dateEl = box.querySelector('.calendar-date');
    var weekEl = box.querySelector('.calendar-week');
    if (dateEl) dateEl.textContent = realToday;
    if (weekEl) weekEl.textContent = WEEK_FULL[info.weekday] || info.weekday || base.weekday || '';
    var spans = box.querySelectorAll('.calendar-meta span');
    function setB(i, v) { var b = spans[i] && spans[i].querySelector('b'); if (b) b.textContent = v; }
    setB(0, info.lunar || base.lunar || '—');
    /* 干支：以基准日干支推进 diff 天（年/月干支在数日内不变，日干支按 60 甲子推进） */
    var parts = (base.ganzhi || '').split(' ');
    var raw = (parts[2] || '').replace('日', '');
    var gi = GAN.indexOf(raw.charAt(0)), zi = ZHI.indexOf(raw.charAt(1));
    var idx = -1;
    for (var i = 0; i < 60; i++) { if (i % 10 === gi && i % 12 === zi) { idx = i; break; } }
    var newDayGZ = idx >= 0 ? ganziAt(idx + diff) : raw;
    setB(1, (parts[0] ? parts[0] + ' ' : '') + (parts[1] ? parts[1] + ' ' : '') + newDayGZ + '日');
    setB(2, base.zodiac || '—');
    setB(3, '第 ' + ((Number(base.day_of_year) || 0) + diff) + ' 天');
    setB(4, ((Number(base.days_left) || 0) - diff) + ' 天');
    var holidayEl = box.querySelector('.calendar-holiday');
    if (holidayEl) {
      var t = info.type || base.type || '';
      holidayEl.textContent = info.holiday ? (t + ' · ' + info.holiday) : t;
    }
  })();

  function findForecastCard(panel, date) {
    var cards = panel.querySelectorAll('.forecast-day[data-idx]');
    for (var i = 0; i < cards.length; i++) {
      var el = cards[i].querySelector('.f-date');
      if (el && el.textContent.trim() === date) return cards[i];
    }
    return null;
  }

  /* 天气当日概况（红框）：按城市 + 真实日期取详情；当日有观测显示完整，预报日显示区间 */
  cityPanels.forEach(function (panel) {
    var box = panel.querySelector('.weather-today');
    if (!box) return;
    var city = panel.getAttribute('data-city');
    var d = (WX_LOOKUP[city] || {})[realToday];
    if (!d) return; /* 真实日期不在数据内，保留构建值 */
    var dateEl = box.querySelector('.weather-date');
    var iconEl = box.querySelector('.weather-icon');
    var tempEl = box.querySelector('.weather-temp');
    var descEl = box.querySelector('.weather-desc');
    var metaEl = box.querySelector('.weather-meta');
    if (dateEl) dateEl.textContent = realToday;
    var card = findForecastCard(panel, realToday);
    if (d.temp != null) {
      if (iconEl) iconEl.textContent = card ? (card.querySelector('.f-icon') || {}).textContent : iconEl.textContent;
      if (tempEl) tempEl.textContent = d.temp + '°';
      if (descEl) descEl.textContent = (card ? (card.querySelector('.f-weather') || {}).textContent : '') + ' · 体感 ' + d.feels_like + '°';
      if (metaEl) metaEl.textContent = '湿度 ' + d.humidity + '% · 风速 ' + d.wind + ' km/h';
    } else {
      if (iconEl) iconEl.textContent = card ? (card.querySelector('.f-icon') || {}).textContent : '🌡️';
      if (tempEl) tempEl.textContent = (d.tmin != null ? d.tmin + '° / ' + d.tmax + '°'
                                        : (card ? (card.querySelector('.f-temp') || {}).textContent : '—'));
      if (descEl) descEl.textContent = card ? (card.querySelector('.f-weather') || {}).textContent : '当日预报';
      if (metaEl) metaEl.textContent = '当日预报';
    }
  });

  cityPanels.forEach(function (panel) {
    var days = Array.prototype.slice.call(panel.querySelectorAll('.forecast-day[data-idx]'));
    if (!days.length) return;
    var winSize = 5;
    var maxOffset = Math.max(0, days.length - winSize);
    /* 先记下构建时写入的日期，再按访问者真实日期重新标记当日 */
    var builtIdx = days.findIndex(function (d) { return d.classList.contains('is-today'); });
    var todayIdx = markRealToday(days, '.f-date');
    if (todayIdx < 0 && builtIdx >= 0) {
      days[builtIdx].classList.add('is-today');
      todayIdx = builtIdx;
    }
    /* 默认让「当日」落在 5 天窗口中间，与日历一致 */
    var defaultOffset = todayIdx >= 0 ? Math.max(0, Math.min(maxOffset, todayIdx - 2))
                                      : Math.max(0, Math.min(maxOffset, 5));
    var offset = defaultOffset;
    var rangeLabel = panel.querySelector('.forecast-range');
    var arrows = Array.prototype.slice.call(panel.querySelectorAll('.weather-arrow[data-forecast-step]'));
    function renderForecast() {
      days.forEach(function (d, i) {
        d.hidden = i < offset || i >= offset + winSize;
      });
      arrows.forEach(function (btn) {
        var step = parseInt(btn.getAttribute('data-forecast-step'), 10);
        btn.disabled = step < 0 ? offset <= 0 : offset >= maxOffset;
      });
      if (rangeLabel) {
        var first = days[offset];
        var last = days[Math.min(offset + winSize - 1, days.length - 1)];
        var fd = first ? (first.querySelector('.f-date') || {}).textContent : '';
        var ld = last ? (last.querySelector('.f-date') || {}).textContent : '';
        rangeLabel.textContent = fd && ld && fd !== ld ? fd + ' — ' + ld : (fd || '近 5 天');
      }
    }
    arrows.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var step = parseInt(btn.getAttribute('data-forecast-step'), 10) || 0;
        offset = Math.max(0, Math.min(maxOffset, offset + step));
        renderForecast();
      });
    });
    var weatherTodayBtn = panel.querySelector('.weather-today-btn');
    if (weatherTodayBtn) {
      weatherTodayBtn.textContent = '回到 ' + realToday;
      weatherTodayBtn.setAttribute('aria-label', '回到 ' + realToday);
      weatherTodayBtn.addEventListener('click', function () {
        offset = defaultOffset;
        renderForecast();
      });
    }
    renderForecast();
  });

  /* ---------- 日历：当日前后 15 天，以 5 天为窗口左右翻页 ---------- */
  var calDays = Array.prototype.slice.call(document.querySelectorAll('.calendar-strip .cal-day[data-idx]'));
  if (calDays.length) {
    var calWin = 5;
    var calMax = Math.max(0, calDays.length - calWin);
    var builtIdx = calDays.findIndex(function (d) { return d.classList.contains('is-today'); });
    var todayIdx = markRealToday(calDays, '.cal-date');
    if (todayIdx < 0 && builtIdx >= 0) {
      calDays[builtIdx].classList.add('is-today');
      todayIdx = builtIdx;
    }
    if (todayIdx < 0) todayIdx = Math.floor(calDays.length / 2);
    var calOffset = Math.max(0, Math.min(calMax, todayIdx - 2));
    var calRange = document.querySelector('.calendar-range');
    var calArrows = Array.prototype.slice.call(document.querySelectorAll('.weather-arrow[data-calendar-step]'));
    function renderCalendar() {
      calDays.forEach(function (d, i) {
        d.hidden = i < calOffset || i >= calOffset + calWin;
      });
      calArrows.forEach(function (btn) {
        var step = parseInt(btn.getAttribute('data-calendar-step'), 10);
        btn.disabled = step < 0 ? calOffset <= 0 : calOffset >= calMax;
      });
      if (calRange) {
        var first = calDays[calOffset];
        var last = calDays[Math.min(calOffset + calWin - 1, calDays.length - 1)];
        var fd = first ? (first.querySelector('.cal-date') || {}).textContent : '';
        var ld = last ? (last.querySelector('.cal-date') || {}).textContent : '';
        calRange.textContent = fd && ld && fd !== ld ? fd + ' — ' + ld : (fd || '近 5 天');
      }
    }
    calArrows.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var step = parseInt(btn.getAttribute('data-calendar-step'), 10) || 0;
        calOffset = Math.max(0, Math.min(calMax, calOffset + step));
        renderCalendar();
      });
    });
    renderCalendar();
    var todayBtn = document.querySelector('.calendar-today-btn');
    if (todayBtn) {
      todayBtn.textContent = '回到 ' + realToday;
      todayBtn.setAttribute('aria-label', '回到 ' + realToday);
      todayBtn.addEventListener('click', function () {
        calOffset = Math.max(0, Math.min(calMax, todayIdx - 2));
        renderCalendar();
      });
    }
  }

  window.addEventListener('popstate', function () {
    select(fromUrl(), false);
  });

  /* 初始化：各面板先各自套用筛选，再按 URL 选中栏目 */
  panes.forEach(function (p) {
    var name = p.getAttribute('data-pane');
    apply(name, dirFromUrl(name));
  });
  select(fromUrl(), false);
})();

/* 股票面板：走势图 + 区间切换 + 点击查看日期与股价（独立于栏目切换，归档页同样生效） */
(function () {
  'use strict';
  var panel = document.querySelector('.stock-panel');
  if (!panel) return;
  var svg = panel.querySelector('.stock-chart');
  var tooltip = panel.querySelector('.stock-tooltip');
  var rangeNote = panel.querySelector('.stock-range-note');
  var stockBtns = Array.prototype.slice.call(panel.querySelectorAll('.stock-btn[data-code]'));
  var quoteEls = Array.prototype.slice.call(panel.querySelectorAll('.stock-quote[data-code]'));
  var rangeBtns = Array.prototype.slice.call(panel.querySelectorAll('.stock-range[data-range]'));
  var pickerViewport = panel.querySelector('.stock-picker-viewport');
  var pickerPrev = panel.querySelector('.stock-picker-prev');
  var pickerNext = panel.querySelector('.stock-picker-next');
  if (!svg || !stockBtns.length) return;

  function updatePickerArrows() {
    if (!pickerViewport) return;
    var max = pickerViewport.scrollWidth - pickerViewport.clientWidth;
    if (pickerPrev) pickerPrev.disabled = pickerViewport.scrollLeft <= 1;
    if (pickerNext) pickerNext.disabled = pickerViewport.scrollLeft >= max - 1;
  }
  function pickerScroll(dir) {
    if (!pickerViewport) return;
    var first = stockBtns[0];
    var step = first ? first.getBoundingClientRect().width + 6 : 120;
    pickerViewport.scrollBy({ left: dir * step, behavior: 'smooth' });
  }
  if (pickerPrev) pickerPrev.addEventListener('click', function () { pickerScroll(-1); });
  if (pickerNext) pickerNext.addEventListener('click', function () { pickerScroll(1); });
  if (pickerViewport) pickerViewport.addEventListener('scroll', updatePickerArrows, { passive: true });
  window.addEventListener('resize', updatePickerArrows);
  updatePickerArrows();

  var W = 432, H = 170, ML = 46, MR = 8, MT = 10, MB = 22;
  var NS = 'http://www.w3.org/2000/svg';
  var state = { code: stockBtns[0].getAttribute('data-code'), range: 'day', stocks: [], geom: null, pinned: false };

  function el(name, attrs) {
    var e = document.createElementNS(NS, name);
    for (var k in attrs) if (Object.prototype.hasOwnProperty.call(attrs, k)) e.setAttribute(k, attrs[k]);
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function stockOf(code) {
    for (var i = 0; i < state.stocks.length; i++) if (state.stocks[i].code === code) return state.stocks[i];
    return null;
  }
  function fmtPrice(v) { return (typeof v === 'number' && isFinite(v)) ? v.toFixed(2) : '—'; }

  function buildSeries(stock, range) {
    if (!stock) return { kind: 'daily', points: [], note: '' };
    if (range === 'day') {
      var intra = stock.intraday || {};
      var pts = intra.points || [];
      var date = intra.date || (stock.quote || {}).date || '';
      if (pts.length) {
        return {
          kind: 'intraday', note: date + ' 分时', base: (stock.quote || {}).prev_close || null,
          points: pts.map(function (p) {
            var t = String(p[0] || '');
            var label = t.length >= 4 ? t.slice(0, 2) + ':' + t.slice(2, 4) : t;
            return { date: date, label: label, price: Number(p[1]), tip: date + ' ' + label + ' · ' + fmtPrice(Number(p[1])) };
          }),
        };
      }
      var daily0 = stock.daily || [];
      var last = daily0[daily0.length - 1];
      if (!last) return { kind: 'daily', points: [], note: '' };
      return { kind: 'daily', note: last[0] + ' 收盘', points: [{ date: last[0], label: last[0], price: last[2], tip: last[0] + ' 收盘 · ' + fmtPrice(last[2]) }] };
    }
    var daily = stock.daily || [];
    var n = range === 'week' ? 5 : range === 'month' ? 22 : range === 'year' ? 250 : daily.length;
    var slice = daily.slice(Math.max(0, daily.length - n));
    var note = slice.length ? (slice[0][0] + ' — ' + slice[slice.length - 1][0] + ' 收盘') : '';
    return {
      kind: 'daily', note: note,
      points: slice.map(function (d) { return { date: d[0], label: d[0], price: d[2], tip: d[0] + ' 收盘 · ' + fmtPrice(d[2]) }; }),
    };
  }

  function draw(series) {
    clear(svg);
    state.geom = null;
    if (tooltip) tooltip.hidden = true;
    var pts = series.points || [];
    if (!pts.length) {
      var t = el('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', 'class': 'axis-label' });
      t.textContent = '暂无走势数据';
      svg.appendChild(t);
      return;
    }
    var prices = pts.map(function (p) { return p.price; });
    if (series.base != null) prices.push(series.base);
    var min = Math.min.apply(null, prices), max = Math.max.apply(null, prices);
    if (!(max > min)) { max = min + 0.01; min = min - 0.01; }
    var pad = (max - min) * 0.08; min -= pad; max += pad;
    var plotW = W - ML - MR, plotH = H - MT - MB, bottom = MT + plotH;
    function xOf(i) { return pts.length === 1 ? ML + plotW / 2 : ML + plotW * i / (pts.length - 1); }
    function yOf(v) { return MT + plotH * (1 - (v - min) / (max - min)); }

    for (var g = 0; g <= 2; g++) {
      var v = max - (max - min) * g / 2;
      var gy = yOf(v);
      svg.appendChild(el('line', { x1: ML, x2: W - MR, y1: gy.toFixed(1), y2: gy.toFixed(1), 'class': 'grid' }));
      var gl = el('text', { x: ML - 4, y: (gy + 3).toFixed(1), 'text-anchor': 'end', 'class': 'axis-label' });
      gl.textContent = fmtPrice(v);
      svg.appendChild(gl);
    }
    var ticks = pts.length === 1 ? [0] : [0, Math.floor((pts.length - 1) / 2), pts.length - 1];
    var seen = {};
    ticks.forEach(function (idx) {
      if (seen[idx]) return; seen[idx] = 1;
      var anchor = idx === 0 ? 'start' : (idx === pts.length - 1 ? 'end' : 'middle');
      var xl = el('text', { x: xOf(idx).toFixed(1), y: H - 6, 'text-anchor': anchor, 'class': 'axis-label' });
      var p = pts[idx];
      xl.textContent = series.kind === 'intraday' ? p.label : (pts.length > 120 ? p.date.slice(0, 7) : p.date.slice(5));
      svg.appendChild(xl);
    });

    if (series.base != null) {
      var by = yOf(series.base);
      svg.appendChild(el('line', { x1: ML, x2: W - MR, y1: by.toFixed(1), y2: by.toFixed(1), 'class': 'prev' }));
      var bl = el('text', { x: W - MR, y: (by - 3).toFixed(1), 'text-anchor': 'end', 'class': 'axis-label' });
      bl.textContent = '昨收 ' + fmtPrice(series.base);
      svg.appendChild(bl);
    }

    var d = '';
    pts.forEach(function (p, i) { d += (i ? ' L' : 'M') + xOf(i).toFixed(1) + ' ' + yOf(p.price).toFixed(1); });
    var areaD = d + ' L' + xOf(pts.length - 1).toFixed(1) + ' ' + bottom.toFixed(1) + ' L' + xOf(0).toFixed(1) + ' ' + bottom.toFixed(1) + ' Z';
    var up = pts[pts.length - 1].price >= (series.base != null ? series.base : pts[0].price);
    var tone = up ? ' up' : ' down';
    svg.appendChild(el('path', { d: areaD, 'class': 'area' + tone }));
    svg.appendChild(el('path', { d: d, 'class': 'line' + tone }));

    state.geom = {
      pts: pts, xs: pts.map(function (_, i) { return xOf(i); }), ys: pts.map(function (p) { return yOf(p.price); }),
      top: MT, bottom: bottom, tone: tone,
    };
  }

  function clearMarks() {
    var marks = svg.querySelectorAll('.cursor, .dot');
    for (var i = 0; i < marks.length; i++) marks[i].parentNode.removeChild(marks[i]);
  }

  function showTip(clientX, clientY) {
    var g = state.geom;
    if (!g || !g.pts.length || !tooltip) return;
    var rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    var sx = (clientX - rect.left) / rect.width * W;
    var idx = 0, best = Infinity;
    for (var i = 0; i < g.xs.length; i++) {
      var dd = Math.abs(g.xs[i] - sx);
      if (dd < best) { best = dd; idx = i; }
    }
    clearMarks();
    svg.appendChild(el('line', { x1: g.xs[idx].toFixed(1), x2: g.xs[idx].toFixed(1), y1: g.top, y2: g.bottom.toFixed(1), 'class': 'cursor' }));
    svg.appendChild(el('circle', { cx: g.xs[idx].toFixed(1), cy: g.ys[idx].toFixed(1), r: 3.5, 'class': 'dot' }));
    var p = g.pts[idx];
    tooltip.textContent = p.tip;
    tooltip.hidden = false;
    var px = g.xs[idx] / W * rect.width;
    var py = g.ys[idx] / H * rect.height;
    var tw = tooltip.offsetWidth || 120;
    px = Math.max(tw / 2 + 2, Math.min(rect.width - tw / 2 - 2, px));
    tooltip.style.left = px + 'px';
    tooltip.style.top = Math.max(py - 8, tooltip.offsetHeight + 2) + 'px';
  }

  function render() {
    var stock = stockOf(state.code);
    if (!stock) return;
    var series = buildSeries(stock, state.range);
    if (rangeNote) rangeNote.textContent = series.note || '';
    state.pinned = false;
    draw(series);
  }

  stockBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.code = btn.getAttribute('data-code');
      stockBtns.forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      quoteEls.forEach(function (q) { q.hidden = q.getAttribute('data-code') !== state.code; });
      if (btn.scrollIntoView) btn.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      render();
    });
  });
  rangeBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.range = btn.getAttribute('data-range') || 'day';
      rangeBtns.forEach(function (b) { b.classList.toggle('active', b === btn); });
      render();
    });
  });

  svg.addEventListener('pointermove', function (ev) { showTip(ev.clientX, ev.clientY); });
  svg.addEventListener('pointerdown', function (ev) { showTip(ev.clientX, ev.clientY); });
  svg.addEventListener('click', function (ev) { state.pinned = true; showTip(ev.clientX, ev.clientY); });
  svg.addEventListener('pointerleave', function () {
    if (state.pinned) return;
    clearMarks();
    if (tooltip) tooltip.hidden = true;
  });

  fetch('/data/stock.json', { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (data) {
      state.stocks = data.stocks || [];
      render();
      updatePickerArrows();
    })
    .catch(function () {
      if (rangeNote) rangeNote.textContent = '走势数据加载失败';
    });
})();
