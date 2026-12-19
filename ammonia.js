/* Passaic River Water Watch: ammonia screening log for storm drain outfalls. */
(function () {
  'use strict';
  var BENCH = 1.0;
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmtDate(d) {
    var p = d.split('-');
    return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2], 12)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  }
  function ppmText(v, max) {
    if (v == null) return 'not measured';
    return (v >= max ? v.toFixed(1) + '+' : v.toFixed(1)) + ' ppm';
  }
  function shade(v) {
    if (v == null) return { fill: '#ffffff', stroke: '#7b7a74' };
    if (v >= 3) return { fill: '#0d366b', stroke: '#ffffff' };
    if (v >= BENCH) return { fill: '#3987e5', stroke: '#ffffff' };
    return { fill: '#cde2fb', stroke: '#86b6ef' };
  }

  var tip = $('tip');
  function showTip(html, x, y) {
    tip.innerHTML = html; tip.style.display = 'block';
    var w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, x + 14)) + 'px';
    tip.style.top = Math.max(8, (y + h + 24 > window.innerHeight ? y - h - 12 : y + 16)) + 'px';
  }
  function hideTip() { tip.style.display = 'none'; }
  function bindTip(el, html) {
    el.addEventListener('mousemove', function (e) { showTip(html, e.clientX, e.clientY); });
    el.addEventListener('mouseleave', hideTip);
    el.addEventListener('focus', function () { var r = el.getBoundingClientRect(); showTip(html, r.left, r.bottom); });
    el.addEventListener('blur', hideTip);
  }

  function build(d) {
    var sites = {}, order = [];
    d.sites.forEach(function (s) { sites[s.id] = s; order.push(s.id); });
    var max = d.strip_scale_max || 6;

    // flatten readings
    var rows = [];
    d.visits.forEach(function (v) {
      v.readings.forEach(function (r) {
        rows.push({ v: v, r: r, site: sites[r.site] || { id: r.site, name: r.site } });
      });
    });
    var pipeRows = rows.filter(function (x) { return x.r.source !== 'river'; });
    var latest = {};
    pipeRows.forEach(function (x) {
      if (x.r.ammonia_ppm == null || x.v.quality === 'suspect') return;
      var key = x.v.date + ' ' + x.v.time;
      if (!latest[x.r.site] || key >= latest[x.r.site].key) latest[x.r.site] = { key: key, x: x };
    });

    // tiles
    var tested = Object.keys(latest);
    var suspect = d.visits.filter(function (v) { return v.quality === 'suspect'; });
    var lastVisit = d.visits[d.visits.length - 1];
    var flowKnown = tested.filter(function (id) { var f = latest[id].x.r.flow; return latest[id].x.v === lastVisit && f && f !== 'not recorded'; });
    var flowingDry = flowKnown.filter(function (id) { return latest[id].x.r.flow === 'flowing'; }).length;
    var vals = pipeRows.filter(function (x) { return x.v.quality !== 'suspect'; }).map(function (x) { return x.r.ammonia_ppm; }).filter(function (v) { return v != null; });
    var hi = vals.length ? Math.max.apply(null, vals) : null;
    var lastTested = tested.filter(function (id) { return latest[id].x.v === lastVisit; });
    var over = lastTested.filter(function (id) { var v = latest[id].x.r.ammonia_ppm; return v != null && v >= BENCH; }).length;
    var tiles = [
      [String(d.visits.length), d.visits.length === 1 ? 'screening visit' : 'screening visits'],
      [tested.length + ' of ' + order.length, 'mapped pipes tested'],
      [flowKnown.length ? flowingDry + ' of ' + flowKnown.length : 'not recorded', 'tested pipes flowing (latest visit)'],
      [over + ' of ' + lastTested.length, 'pipes at or above 1 ppm on the latest visit'],
      [hi == null ? 'n/a' : ppmText(hi, max), 'highest reading' + (suspect.length ? ' (excluding flagged visits)' : '')]
    ];
    $('tiles').innerHTML = tiles.map(function (t) { return '<div class="tile"><b>' + esc(t[0]) + '</b><span>' + esc(t[1]) + '</span></div>'; }).join('');

    // status callout, computed from the latest visit
    var lv = d.visits[d.visits.length - 1];
    var hasRiver = lv.river_ppm != null || lv.readings.some(function (r) { return r.source === 'river' && r.ammonia_ppm != null; });
    var hasBlank = lv.blank_ppm != null;
    var msg = '<b>Status after ' + fmtDate(lv.date) + ':</b> ';
    if (over) msg += over + ' of ' + lastTested.length + ' tested pipes were flowing in dry weather with ammonia at or above the 1 ppm screening level. This is a lead, not a confirmed sewage source. ';
    else {
      msg += 'No tested pipe was at or above the 1 ppm screening level. ';
      var earlier = d.visits.slice(0, -1).filter(function (v) { return v.quality !== 'suspect' && v.readings.some(function (r) { return r.source !== 'river' && r.ammonia_ppm != null && r.ammonia_ppm >= BENCH; }); });
      if (earlier.length) msg += 'This disagrees with ' + earlier.map(function (v) { return fmtDate(v.date); }).join(', ') + ', when readings were at or above 1 ppm, so the results are inconclusive: the discharge may be intermittent, or one set of readings may be off. More dry-weather visits on different days and times are needed. ';
    }
    var flowedBefore = d.visits.slice(0, -1).some(function (v) { return v.readings.some(function (r) { return r.flow === 'flowing'; }); });
    var dryNow = lv.readings.length && lv.readings.every(function (r) { return r.flow === 'not flowing' || r.flow === 'dry'; });
    if (flowedBefore && dryNow) msg += 'None of the pipes was flowing on this visit, although all were flowing in dry weather on an earlier visit, so any dry-weather flow may be intermittent. ';
    if (suspect.length) msg += 'Strip readings from ' + suspect.map(function (v) { return fmtDate(v.date); }).join(', ') + ' are flagged as a likely testing error and are not used in this summary. ';
    var need = [];
    if (!hasRiver) need.push('a river reading next to each pipe');
    if (!hasBlank) need.push('a blank strip');
    if (need.length) msg += 'Still needed to confirm: ' + need.join(' and ') + ', on a repeat dry-weather visit.';
    else msg += 'Controls were included on this visit.';
    $('status').innerHTML = msg;

    // dot chart
    var chartSites = order.filter(function (id) { return rows.some(function (q) { return q.r.site === id && q.r.ammonia_ppm != null; }); });
    var W = 860, LM = 230, R = 120, rowH = 46, top = 28, H = top + chartSites.length * rowH + 40;
    var x = function (v) { return LM + Math.min(v, max) / max * (W - LM - R); };
    var s = '<svg viewBox="0 0 ' + W + ' ' + H + '" style="min-width:560px;width:100%" role="img" aria-label="Ammonia readings by pipe">';
    [0, 1, 2, 3, 4, 5, 6].forEach(function (t) {
      if (t > max) return;
      s += '<line x1="' + x(t) + '" x2="' + x(t) + '" y1="' + top + '" y2="' + (H - 34) + '" stroke="#eeede8"/>';
      s += '<text x="' + x(t) + '" y="' + (H - 18) + '" text-anchor="middle">' + t + '</text>';
    });
    s += '<text x="' + (LM + (W - LM - R) / 2) + '" y="' + (H - 2) + '" text-anchor="middle">Ammonia (ppm, same as mg/L)</text>';
    s += '<line x1="' + x(BENCH) + '" x2="' + x(BENCH) + '" y1="' + (top - 10) + '" y2="' + (H - 34) + '" stroke="#0b0b0b" stroke-dasharray="4 4"/>';
    s += '<text x="' + (x(BENCH) + 6) + '" y="' + (top - 2) + '" style="fill:#0b0b0b">1 ppm screening level</text>';
    var dots = [];
    chartSites.forEach(function (id, i) {
      var y = top + 16 + i * rowH, site = sites[id];
      s += '<text x="' + (LM - 12) + '" y="' + (y + 4) + '" text-anchor="end" style="fill:#0b0b0b">' + esc(site.name) + '</text>';
      rows.filter(function (q) { return q.r.site === id && q.r.ammonia_ppm != null; }).forEach(function (q) {
        var v = q.r.ammonia_ppm, river = q.r.source === 'river', isLatest = latest[id] && latest[id].x === q;
        var cx = x(v), cy = river ? y + 12 : y;
        var bad = q.v.quality === 'suspect';
        var fill = bad ? '#ffffff' : (river ? '#ffffff' : (isLatest ? '#1c5cab' : '#86b6ef'));
        var di = dots.length; dots.push(q);
        s += '<circle class="dot" data-i="' + di + '" tabindex="0" cx="' + cx + '" cy="' + cy + '" r="7" fill="' + fill + '" stroke="' + (bad ? '#7b7a74' : '#1c5cab') + '" stroke-width="2"' + (bad ? ' stroke-dasharray="3 2"' : '') + '/>';
        if (v >= max) s += '<text x="' + (cx + 11) + '" y="' + (cy + 4) + '">' + (bad ? 'flagged' : 'at top of scale') + '</text>';
        s += '<circle class="dot" data-i="' + di + '" cx="' + cx + '" cy="' + cy + '" r="14" fill="transparent"/>';
      });
    });
    s += '</svg>';
    $('chart').innerHTML = s;
    Array.prototype.forEach.call($('chart').querySelectorAll('.dot'), function (el) {
      var q = dots[+el.getAttribute('data-i')];
      bindTip(el, '<b>' + esc(q.site.name) + '</b><br>' + fmtDate(q.v.date) + ', ' + esc(q.v.time) +
        '<br>' + (q.r.source === 'river' ? 'River next to the pipe' : 'Pipe flow') + ': ' + ppmText(q.r.ammonia_ppm, max) +
        (q.r.flow ? '<br>Pipe: ' + esc(q.r.flow) : '') + '<br>Tide: ' + esc(q.v.tide || 'not noted') +
        (q.r.notes ? '<br><i>' + esc(q.r.notes) + '</i>' : '') + (q.v.quality === 'suspect' ? '<br><b>Flagged:</b> ' + esc(q.v.quality_note) : ''));
    });
    $('chartNote').textContent = 'Dark dots are each pipe\u2019s latest reading, lighter dots are earlier visits, and open dots are river readings taken beside the pipe.' + (suspect.length ? ' Gray dashed dots are flagged readings that are not used in the summary.' : '') + ' Readings at the top of the strip scale are drawn at the scale maximum.';

    // log: one block per visit, newest first
    var t = '';
    d.visits.slice().reverse().forEach(function (v) {
      t += '<div class="visit"><h3>' + fmtDate(v.date) + ', ' + esc(v.time) + '</h3><dl class="meta">' +
        '<dt>Tide</dt><dd>' + esc(v.tide || 'not recorded') + '</dd>' +
        '<dt>Weather before</dt><dd>' + esc(v.rain_before || 'not recorded') + '</dd>' +
        '<dt>Blank</dt><dd>' + (v.blank_ppm == null ? 'not taken' : v.blank_ppm + ' ppm') + '</dd>' +
        '<dt>River</dt><dd>' + (v.river_ppm == null ? 'not taken' : v.river_ppm + ' ppm') + '</dd>' +
        (v.quality === 'suspect' ? '<dt>Flagged</dt><dd>' + esc(v.quality_note) + '</dd>' : '') +
        (v.notes ? '<dt>Notes</dt><dd>' + esc(v.notes) + '</dd>' : '') + '</dl>' +
        '<table><thead><tr><th>Pipe</th><th>Sample</th><th>Pipe flow</th><th class="num">Ammonia</th><th>Notes</th></tr></thead><tbody>';
      v.readings.forEach(function (r) {
        var site = sites[r.site] || { name: r.site };
        t += '<tr><td>' + esc(site.name) + (site.state_id ? '<br><span class="note">' + esc(site.state_id) + '</span>' : '') + '</td><td>' +
          esc(r.source || '') + '</td><td>' + esc(r.flow || '') + '</td><td class="num">' + ppmText(r.ammonia_ppm, max) + '</td><td>' + esc(r.notes || '') + '</td></tr>';
      });
      t += '</tbody></table></div>';
    });
    $('log').innerHTML = t;

    // map
    try {
      var map = L.map('map', { scrollWheelZoom: false }).setView([40.8297, -74.1210], 16);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap contributors' }).addTo(map);
      var bounds = [];
      order.forEach(function (id) {
        var site = sites[id], lt = latest[id], v = lt ? lt.x.r.ammonia_ppm : null, c = shade(lt ? v : null);
        bounds.push([site.lat, site.lon]);
        L.circleMarker([site.lat, site.lon], { radius: lt ? 9 : 7, color: c.stroke, weight: 2, fillColor: c.fill, fillOpacity: 1 })
          .bindPopup('<b>' + esc(site.name) + '</b>' + (site.state_id ? '<br>' + esc(site.state_id) : '') + '<br>' + esc(site.where) +
            '<br>Access: ' + esc(site.access) + '<br>' + (lt ? 'Latest: ' + ppmText(v, max) + ', ' + esc(lt.x.r.flow || '') + ' (' + fmtDate(lt.x.v.date) + ')' : (rows.some(function (q) { return q.r.site === id && q.r.ammonia_ppm != null; }) ? 'Only flagged readings so far (likely testing error); needs a retest' : 'Not tested yet')))
          .addTo(map);
      });
      map.fitBounds(bounds, { padding: [30, 30] });
    } catch (e) { console.error(e); $('map').textContent = 'The map could not load.'; }
  }

  fetch('data/ammonia-log.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(build).catch(function () {
    $('tiles').innerHTML = '<p class="note">The ammonia log did not load. Serve this folder over http(s) rather than opening the file directly.</p>';
  });
})();
