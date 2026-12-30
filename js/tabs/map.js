
window.ZambiaApp = window.ZambiaApp || {};
window.ZambiaApp.Tabs = window.ZambiaApp.Tabs || {};

(function () {
  var DEFAULT_SCALE = [
    [0.0,   '#d3d3d3'],
    [0.001, '#b0e0e6'],
    [0.25,  '#87cefa'],
    [0.5,   '#0066cc'],
    [0.75,  '#9932cc'],
    [1.0,   '#e60000']
  ];

  function getScale() {
    return (window.ZAMBIA_CONFIG && window.ZAMBIA_CONFIG.CUSTOM_COLOR_SCALE) || DEFAULT_SCALE;
  }

  function getTargets() {
    var cfg = window.ZAMBIA_CONFIG || {};
    return {
      connections: cfg.TARGET_CONNECTIONS || 120000,
      mw: cfg.TARGET_MW || 10000
    };
  }

  function normalizeProvince(name) {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/\s*province\s*$/i, '')
      .replace(/[^a-z0-9]/g, '');
  }

  /* ==== Winding-order fix ==== */
  function orientRing(ring, wantCW) {
    var area = 0;
    for (var i = 0; i < ring.length - 1; i++) {
      var x1 = ring[i][0], y1 = ring[i][1];
      var x2 = ring[i + 1][0], y2 = ring[i + 1][1];
      area += (x1 * y2 - x2 * y1);
    }
    var isCW = area < 0;
    if (isCW !== wantCW) ring.reverse();
  }

  function orientPolygon(coords) {
    if (!coords || coords.length === 0) return;
    orientRing(coords[0], true);
    for (var i = 1; i < coords.length; i++) orientRing(coords[i], false);
  }

  function orientGeometry(geom) {
    if (!geom) return;
    if (geom.type === 'Polygon') orientPolygon(geom.coordinates);
    else if (geom.type === 'MultiPolygon') geom.coordinates.forEach(orientPolygon);
    else if (geom.type === 'GeometryCollection') geom.geometries.forEach(orientGeometry);
  }

  function orientGeoJSON(geojson) {
    if (!geojson || !geojson.features) return geojson;
    geojson.features.forEach(function (f) {
      if (f.geometry) orientGeometry(f.geometry);
    });
    return geojson;
  }

  /* ==== Fetch with timeout ==== */
  function fetchWithTimeout(url, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (!done) {
          done = true;
          reject(new Error('Request timed out after ' + timeoutMs + 'ms'));
        }
      }, timeoutMs || 15000);

      fetch(url, { cache: 'no-cache' })
        .then(function (r) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve(r);
        })
        .catch(function (e) {
          if (done) return;
          done = true;
          clearTimeout(timer);
          reject(e);
        });
    });
  }

  /* ==== Generic sheet loading ==== */
  function loadSheetRows(url, isCsv, onRows, onError) {
    if (isCsv) {
      if (typeof Papa === 'undefined') return onError('PapaParse missing');

      fetchWithTimeout(url)
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .then(function (txt) {
          var data = Papa.parse(txt, {
            header: false,
            skipEmptyLines: true
          }).data;
          onRows(data);
        })
        .catch(function (e) {
          onError(e.message);
        });

    } else {
      if (typeof XLSX === 'undefined') return onError('SheetJS missing');

      fetchWithTimeout(url)
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.arrayBuffer();
        })
        .then(function (ab) {
          var wb = XLSX.read(new Uint8Array(ab), { type: 'array' });
          var ws = wb.Sheets[wb.SheetNames[0]];
          onRows(XLSX.utils.sheet_to_json(ws, {
            header: 1,
            defval: null
          }));
        })
        .catch(function (e) {
          onError(e.message);
        });
    }
  }

  function tryFiles(candidates, onRows, onFail) {
    var idx = 0;

    (function next() {
      if (idx >= candidates.length) return onFail();

      var c = candidates[idx++];

      loadSheetRows(
        c.url,
        c.isCsv,
        function (rows) {
          onRows(rows, c.url);
        },
        function (err) {
          console.warn('[map] ' + c.url + ': ' + err);
          next();
        }
      );
    })();
  }

  function findHeaderRow(table, hints) {
    for (var i = 0; i < Math.min(table.length, 10); i++) {
      var row = table[i] || [];

      for (var j = 0; j < row.length; j++) {
        var cell = String(row[j] == null ? '' : row[j]).toLowerCase();

        for (var k = 0; k < hints.length; k++) {
          if (cell.indexOf(hints[k]) !== -1) return i;
        }
      }
    }
    return -1;
  }

  function rowsToObjects(table, headerIdx) {
    if (headerIdx < 0) headerIdx = 0;

    var headers = (table[headerIdx] || []).map(function (h) {
      return String(h == null ? '' : h).trim();
    });

    var out = [];

    for (var i = headerIdx + 1; i < table.length; i++) {
      var r = table[i];
      if (!r || !r.length) continue;

      var o = {};

      for (var j = 0; j < headers.length; j++) {
        if (headers[j]) o[headers[j]] = r[j];
      }

      out.push(o);
    }

    return out;
  }

  /* ==== Register parser ==== */
  function parseCapValue(raw) {
    if (raw == null) return null;
    if (typeof raw === 'number') return isFinite(raw) ? raw : null;

    var str = String(raw)
      .trim()
      .replace(/mw$/i, '')
      .replace(/,/g, '')
      .trim();

    if (!str) return null;

    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(str)) {
      var n = parseFloat(str);
      return isFinite(n) ? n : null;
    }

    var normalized = str.replace(/[xX×]/g, '*');

    if (/^[\d\s.+\-*/()]+$/.test(normalized) && /\d/.test(normalized)) {
      try {
        var r = Function('"use strict"; return (' + normalized + ')')();
        if (typeof r === 'number' && isFinite(r)) return r;
      } catch (e) {
        return null;
      }
    }

    return null;
  }

  function normalizeStatus(raw) {
    var s = String(raw || '').toLowerCase();

    if (/under|construct|building/.test(s)) return 'Under Construction';
    if (/plan|propos|future|feasib/.test(s)) return 'Planned';

    return 'Completed';
  }

  function parsePlantsMinimal(table) {
    if (!table || !table.length) return null;

    var hi = -1;

    for (var i = 0; i < Math.min(table.length, 10); i++) {
      var row = table[i] || [];
      var hasName = false, hasCap = false;

      for (var j = 0; j < row.length; j++) {
        var cell = String(row[j] == null ? '' : row[j]).toLowerCase();

        if (/name|plant|project|site|station/.test(cell)) hasName = true;
        if (/capacity|mw|cap/.test(cell)) hasCap = true;
      }

      if (hasName && hasCap) {
        hi = i;
        break;
      }
    }

    if (hi < 0) return null;

    var headers = (table[hi] || []).map(function (h) {
      return String(h == null ? '' : h).trim();
    });

    var keys = headers.filter(function (h) {
      return h;
    });

    var capKey = null, statusKey = null, nameKey = null, provKey = null;

    keys.forEach(function (k) {
      var lk = k.toLowerCase();

      if (!capKey && /capacity|mw/.test(lk)) capKey = k;
      if (!statusKey && /status|state|stage/.test(lk)) statusKey = k;
      if (!nameKey && /name|plant|project|site|station/.test(lk)) nameKey = k;
      if (!provKey && /province|region/.test(lk)) provKey = k;
    });

    if (!capKey) return null;

    var capIdx = headers.indexOf(capKey);
    var statusIdx = statusKey ? headers.indexOf(statusKey) : -1;
    var nameIdx = nameKey ? headers.indexOf(nameKey) : -1;
    var provIdx = provKey ? headers.indexOf(provKey) : -1;

    var out = [];

    for (var i2 = hi + 1; i2 < table.length; i2++) {
      var r = table[i2];
      if (!r || !r.length) continue;

      var capVal = parseCapValue(capIdx >= 0 ? r[capIdx] : null);
      if (capVal === null) continue;

      out.push({
        'Plant Name': nameIdx >= 0 && r[nameIdx] != null
          ? String(r[nameIdx]).trim() : '',

        'Capacity (MW)': capVal,

        'Status': statusIdx >= 0 && r[statusIdx] != null
          ? normalizeStatus(r[statusIdx]) : 'Completed',

        'Province': provIdx >= 0 && r[provIdx] != null
          ? String(r[provIdx]).trim() : ''
      });
    }

    return out.length ? out : null;
  }

  /* ==== Ministry register auto-load ==== */
  function autoLoadRegisterFromMap(state) {
    function succeed(parsed, src) {
      state.powerPlantsDf = parsed;
      state._powerPlantsLoadError = null;
      state._powerPlantsAutoloadAttempted = true;

      console.log('[map] Register loaded (' + parsed.length + ' plants) from ' + src);

      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
    }

    function fail(msg) {
      state._powerPlantsLoadError = msg;
      console.warn('[map] Register: ' + msg);

      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
    }

    if (
      window.ZAMBIA_AUTOLOAD &&
      window.ZAMBIA_AUTOLOAD.powerPlantsRows &&
      window.ZAMBIA_AUTOLOAD.powerPlantsRows.length > 0
    ) {
      var parsed0 = parsePlantsMinimal(window.ZAMBIA_AUTOLOAD.powerPlantsRows);

      if (parsed0 && parsed0.length) {
        return succeed(parsed0, 'ZAMBIA_AUTOLOAD.powerPlantsRows');
      }
    }

    var candidates = [
      { url: 'data/ministry_electricity_generation_register.xlsx', isCsv: false },
      { url: 'data/ministry_electricity_generation_register.csv', isCsv: true }
    ];

    var idx = 0;

    (function next() {
      if (idx >= candidates.length) {
        return fail(
          location.protocol === 'file:'
            ? 'Auto-load is blocked on file://. Open via http://localhost:8000.'
            : 'Could not load ministry register (file not found or unreadable).'
        );
      }

      var c = candidates[idx++];

      loadSheetRows(c.url, c.isCsv, function (table) {
        var parsed = parsePlantsMinimal(table);

        if (parsed && parsed.length) {
          succeed(parsed, c.url);
        } else {
          console.warn('[map] ' + c.url + ' → 0 plants, trying next');
          next();
        }

      }, function (err) {
        console.warn('[map] fetch failed ' + c.url + ': ' + err);
        next();
      });
    })();
  }

  /* ==== Yearly connections parser ==== */
  function parseYearly(table) {
    var hi = findHeaderRow(table, ['year']);
    if (hi < 0) return null;

    var objs = rowsToObjects(table, hi);
    if (!objs.length) return null;

    var headers = Object.keys(objs[0]);
    var yearKey = null;

    for (var i = 0; i < headers.length; i++) {
      if (/year/i.test(headers[i])) {
        yearKey = headers[i];
        break;
      }
    }

    if (!yearKey) return null;

    var instKeys = headers.filter(function (h) {
      return h !== yearKey;
    });

    var out = [];

    objs.forEach(function (o) {
      var y = Number(o[yearKey]);
      if (!isFinite(y) || !y) return;

      var row = { year: y, total: 0 };

      instKeys.forEach(function (k) {
        var v = Number(o[k]);
        if (!isFinite(v)) v = 0;

        row[k] = v;
        row.total += v;
      });

      out.push(row);
    });

    if (!out.length) return null;

    out.sort(function (a, b) {
      return b.year - a.year;
    });

    return out;
  }

  /* ==== Province parser ==== */
  function parseProvince(table) {
    var hi = findHeaderRow(table, ['province']);
    if (hi < 0) return null;

    var objs = rowsToObjects(table, hi);
    if (!objs.length) return null;

    var prepared = window.ZambiaApp.prepareData(objs);
    return prepared || null;
  }

  /* ==== Provincial bar chart ==== */
  function buildBarTrace(df) {
    var targets = getTargets();

    return [{
      type: 'bar',
      x: df.map(function (r) { return r.province; }),
      y: df.map(function (r) { return r.pct_achieved; }),
      text: df.map(function (r) {
        return r.pct_achieved.toFixed(1) + '%';
      }),
      textposition: 'outside',
      textfont: { size: 10 },

      marker: {
        color: df.map(function (r) { return r.color_pct; }),
        colorscale: getScale(),
        cmin: 0,
        cmax: 100,
        showscale: false
      },

      customdata: df.map(function (r) {
        return [r.connections, r.achieved_mw];
      }),

      hovertemplate:
        '%{x} Province<br>' +
        'Connections: %{customdata[0]:,} / ' +
        targets.connections.toLocaleString() + '/yr<br>' +
        'Power: %{customdata[1]:,.1f} / ' +
        targets.mw.toLocaleString() + ' MW<br>' +
        'Progress: %{y:.1f}%<extra></extra>'
    }];
  }

  /* ==== Provincial choropleth ==== */
  function buildChoroplethTrace(df, geojson) {
    var geoLookup = {};

    geojson.features.forEach(function (f) {
      geoLookup[normalizeProvince(f.properties.shapeName)] =
        f.properties.shapeName;
    });

    var matchedLocations = df.map(function (r) {
      var key = normalizeProvince(r.province);
      return geoLookup[key] || r.province;
    });

    return [{
      type: 'choropleth',
      geojson: geojson,
      locations: matchedLocations,
      featureidkey: 'properties.shapeName',

      z: df.map(function (r) { return r.color_pct; }),
      zmin: 0,
      zmax: 100,
      colorscale: getScale(),

      hovertext: df.map(function (r) {
        return r.province;
      }),

      customdata: df.map(function (r) {
        return [
          r.target_connections,
          r.connections,
          r.target_mw,
          r.achieved_mw,
          r.pct_achieved
        ];
      }),

      hovertemplate:
        '<b>%{hovertext} Province</b><br><br>' +
        '<b>Target Connections:</b> %{customdata[0]:,}/yr<br>' +
        '<b>Achieved Connections:</b> %{customdata[1]:,}<br>' +
        '<b>Target Power:</b> %{customdata[2]:,} MW<br>' +
        '<b>Achieved Power:</b> %{customdata[3]:,.1f} MW<br>' +
        '<b>Connection Progress:</b> %{customdata[4]:.1f}%' +
        '<extra></extra>'
    }];
  }

  /* ==== Yearly connections table ==== */
  function getInstitutionKeys(yearly) {
    var skip = { year: 1, total: 1 };
    var set = {};
    var order = [];

    yearly.forEach(function (r) {
      Object.keys(r).forEach(function (k) {
        var lk = k.toLowerCase();

        if (!skip[lk] && !set[k]) {
          set[k] = true;
          order.push(k);
        }
      });
    });

    return order;
  }

  function buildYearlyTable(yearly) {
    yearly = yearly.slice().sort(function (a, b) {
      return b.year - a.year;
    });

    var instKeys = getInstitutionKeys(yearly);

    var cellBase =
      'padding:8px 12px;border-bottom:1px solid #f1f5f9;';

    var thBase =
      'padding:8px 12px;font-size:11px;font-weight:600;' +
      'border-bottom:2px solid #e2e8f0;background:#f8fafc;color:#64748b;';

    var headerCells =
      '<th style="' + thBase + 'text-align:left;">Year</th>';

    instKeys.forEach(function (k) {
      headerCells +=
        '<th style="' + thBase + 'text-align:right;">' + k + '</th>';
    });

    headerCells +=
      '<th style="' + thBase + 'text-align:right;color:#0f172a;">Total</th>';

    var bodyRows = '';
    var colTotals = {};

    instKeys.forEach(function (k) {
      colTotals[k] = 0;
    });

    var grandTotal = 0;

    yearly.forEach(function (r) {
      var rowTotal = 0;

      var cells =
        '<td style="' + cellBase +
        'font-size:12px;font-weight:600;color:#0f172a;">' +
        r.year + '</td>';

      instKeys.forEach(function (k) {
        var v = Number(r[k]) || 0;

        colTotals[k] += v;
        rowTotal += v;

        cells +=
          '<td style="' + cellBase +
          'text-align:right;font-size:12px;color:#334155;">' +
          v.toLocaleString() + '</td>';
      });

      grandTotal += rowTotal;

      cells +=
        '<td style="' + cellBase +
        'text-align:right;font-size:12px;font-weight:600;color:#0f172a;">' +
        rowTotal.toLocaleString() + '</td>';

      bodyRows += '<tr>' + cells + '</tr>';
    });

    var footCell =
      'padding:8px 12px;font-size:12px;font-weight:600;' +
      'color:#0f172a;background:#f8fafc;border-top:2px solid #e2e8f0;';

    var footCells =
      '<td style="' + footCell + 'text-align:left;">Total</td>';

    instKeys.forEach(function (k) {
      footCells +=
        '<td style="' + footCell + 'text-align:right;">' +
        colTotals[k].toLocaleString() + '</td>';
    });

    footCells +=
      '<td style="' + footCell +
      'text-align:right;font-weight:700;">' +
      grandTotal.toLocaleString() + '</td>';

    return '<table style="width:100%;border-collapse:collapse;">' +
      '<thead><tr>' + headerCells + '</tr></thead>' +
      '<tbody>' + bodyRows + '</tbody>' +
      '<tfoot><tr>' + footCells + '</tr></tfoot>' +
      '</table>';
  }

  /* ==== Actual connections vs annual target chart ==== */
  function buildYearlyConnectionsChart(yearly) {
    var data = yearly.slice().sort(function (a, b) {
      return a.year - b.year;
    });

    var years = data.map(function (r) {
      return r.year;
    });

    var actual = data.map(function (r) {
      return Number(r.total) || 0;
    });

    var target = getTargets().connections;

    return [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Actual Connections',

        x: years,
        y: actual,

        line: {
          color: '#0066cc',
          width: 3
        },

        marker: {
          color: '#0066cc',
          size: 7
        },

        hovertemplate:
          '<b>%{x}</b><br>' +
          'Actual connections: %{y:,.0f}' +
          '<extra></extra>'
      },

      {
        type: 'scatter',
        mode: 'lines',
        name: 'Annual Target (' + target.toLocaleString() + ')',

        x: years,
        y: years.map(function () {
          return target;
        }),

        line: {
          color: '#e60000',
          width: 2,
          dash: 'dot'
        },

        hovertemplate:
          '<b>%{x}</b><br>' +
          'Annual target: %{y:,.0f}' +
          '<extra></extra>'
      }
    ];
  }

  /* ==== Power from Ministry register ==== */
  function getRegisterPower(state) {
    var plants = (state && state.powerPlantsDf) || null;

    if (!plants || !plants.length) return null;

    var completedMw = 0;
    var completedCount = 0;
    var pipelineMw = 0;
    var pipelineCount = 0;
    var provSet = {};

    plants.forEach(function (p) {
      var cap = Number(p['Capacity (MW)']) || 0;
      var st = p['Status'] || 'Completed';

      if (st === 'Completed') {
        completedMw += cap;
        completedCount++;
        provSet[p['Province']] = true;
      } else {
        pipelineMw += cap;
        pipelineCount++;
      }
    });

    return {
      mw: completedMw,
      count: completedCount,
      provinces: Object.keys(provSet).length,
      pipelineMw: pipelineMw,
      pipelineCount: pipelineCount
    };
  }

  function fmtMw(v) {
    return (Math.round(v * 10) / 10).toLocaleString(undefined, {
      maximumFractionDigits: 1
    });
  }

  function buildPowerProgressCard(state) {
    var targets = getTargets();

    var baseStyle =
      'background:#fff;border-radius:8px;padding:12px 14px;' +
      'box-shadow:0 2px 6px rgba(0,0,0,0.08);';

    var reg = getRegisterPower(state);

    if (!reg) {
      var msg = state._powerPlantsLoadError
        ? '<span style="color:#dc2626;font-size:11px;font-weight:600;">Power register not loaded: ' +
          state._powerPlantsLoadError + '</span>'
        : '<span style="color:#64748b;font-size:11px;">Loading Ministry of Electricity generation register…</span>';

      return '<div style="' + baseStyle + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">' +
          '<span style="font-size:12px;font-weight:600;color:#334155;">Installed Power Capacity</span>' +
          '<span style="font-size:12px;color:#334155;">— / ' +
          targets.mw.toLocaleString() + ' MW</span>' +
        '</div>' +
        '<div style="height:14px;background:#e2e8f0;border-radius:7px;overflow:hidden;"></div>' +
        '<div style="margin-top:6px;">' + msg + '</div>' +
      '</div>';
    }

    var pct = targets.mw > 0 ? (reg.mw / targets.mw) * 100 : 0;
    var widthPct = Math.min(100, pct);

    var sub =
      reg.count + ' operational plants across ' +
      reg.provinces + ' provinces';

    if (reg.pipelineCount > 0) {
      sub +=
        ' · ' + reg.pipelineCount + ' pipeline project' +
        (reg.pipelineCount === 1 ? '' : 's') +
        ' (' + fmtMw(reg.pipelineMw) + ' MW)';
    }

    return '<div style="' + baseStyle + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px;">' +
        '<span style="font-size:12px;font-weight:600;color:#334155;">Installed Power Capacity <span style="font-weight:400;color:#94a3b8;">(Ministry register)</span></span>' +
        '<span style="font-size:12px;color:#334155;"><b>' +
        fmtMw(reg.mw) + '</b> / ' +
        targets.mw.toLocaleString() + ' MW (' +
        pct.toFixed(1) + '%)</span>' +
      '</div>' +

      '<div style="height:14px;background:#e2e8f0;border-radius:7px;overflow:hidden;">' +
        '<div style="height:100%;width:' + widthPct.toFixed(1) + '%;' +
        'background:linear-gradient(90deg,#0066cc,#9932cc,#e60000);transition:width .4s;"></div>' +
      '</div>' +

      '<div style="margin-top:5px;font-size:10px;color:#64748b;">' +
      sub + '</div>' +
    '</div>';
  }

  /* ==== GeoJSON loading ==== */
  function loadGeoJSONIfNeeded(drawAll) {
    if (window.ZAMBIA_GEOJSON) {
      drawAll(orientGeoJSON(window.ZAMBIA_GEOJSON));
      return;
    }

    fetchWithTimeout('data/zambia.geojson')
      .then(function (r) {
        return r.ok ? r.json() : Promise.reject();
      })
      .then(function (gj) {
        window.ZAMBIA_GEOJSON = orientGeoJSON(gj);
        drawAll(window.ZAMBIA_GEOJSON);
      })
      .catch(function () {
        var mapDiv = document.getElementById('map-choropleth');

        if (mapDiv) {
          mapDiv.innerHTML =
            '<div style="padding:24px;color:#b45309;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;text-align:left;">' +
            '<b>⚠️ Zambia GeoJSON not loaded.</b><br><br>' +
            'Ensure <code>data/zambia_geojson.js</code> is included before <code>js/app.js</code> in <code>index.html</code>.' +
            '</div>';
        }

        drawAll(null);
      });
  }

  function buildColoraxis() {
    var bench =
      (window.ZambiaApp && window.ZambiaApp.PROVINCIAL_BENCHMARK) || 60000;

    function k(p) {
      return Math.round(bench * p / 1000) + 'k';
    }

    return {
      colorbar: {
        title: { text: 'Connections %' },
        tickvals: [0, 25, 50, 75, 100],
        ticktext: [
          '0% (0)',
          '25% (' + k(0.25) + ')',
          '50% (' + k(0.50) + ')',
          '75% (' + k(0.75) + ')',
          '100% (' + Math.round(bench / 1000) + 'k)'
        ]
      }
    };
  }

  /* =========================================================
     MAP TAB
  ========================================================= */

  window.ZambiaApp.Tabs.map = {
    render: function (container, state) {
      var df = state.df || [];
      var targets = getTargets();
      var yearly = Array.isArray(state.yearly) ? state.yearly : null;

      container.innerHTML =
        '<div style="display:flex;flex-direction:column;gap:12px;">' +

          buildPowerProgressCard(state) +

          '<div style="background:#fff;border-radius:8px;padding:10px;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +
            '<div id="map-choropleth" style="height:56vh;"></div>' +
          '</div>' +

          '<div style="background:#fff;border-radius:8px;padding:10px;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +
            '<div id="map-bar" style="height:38vh;"></div>' +
          '</div>' +

          '<div style="background:#fff;border-radius:8px;padding:10px;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +

            '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:8px;padding:0 4px;">' +
              '<div style="font-size:13px;font-weight:600;color:#1e293b;">Connections Made per Year</div>' +
              '<div style="font-size:11px;color:#64748b;">Target: ' +
              targets.connections.toLocaleString() + ' / yr</div>' +
            '</div>' +

            '<div id="map-yearly" style="overflow-x:auto;"></div>' +

            '<div id="map-yearly-chart" style="height:380px;margin-top:24px;"></div>' +

          '</div>' +

        '</div>';

      /* ---- Kick off auto-loads on first visit ---- */

      if (!state.powerPlantsDf && !state._mapRegisterAttempted) {
        state._mapRegisterAttempted = true;
        autoLoadRegisterFromMap(state);
      }

      /* ---- Load yearly connections data ---- */

      if (!state._yearlyAutoloadAttempted) {
        state._yearlyAutoloadAttempted = true;

        tryFiles(
          [
            { url: 'data/connections_made.xlsx', isCsv: false },
            { url: 'data/connections_made.csv', isCsv: true }
          ],

          function (table, src) {
            var parsed = parseYearly(table);

            if (parsed && parsed.length) {
              state.yearly = parsed;
              state._yearlySource = src;

              window.ZambiaApp.renderRoute(
                window.ZambiaApp.State.currentPath
              );
            } else {
              console.warn(
                '[map] connections_made: 0 usable rows from ' + src
              );
            }
          },

          function () {
            console.warn(
              '[map] connections_made file not found (tried .xlsx then .csv).'
            );
          }
        );
      }

      /* ---- Load provincial connections data ---- */

      if (!state._provinceAutoloadAttempted && !state._csvUploaded) {
        state._provinceAutoloadAttempted = true;

        tryFiles(
          [
            { url: 'data/connections_per_province.xlsx', isCsv: false },
            { url: 'data/connections_per_province.csv', isCsv: true }
          ],

          function (table, src) {
            var parsed = parseProvince(table);

            if (parsed && parsed.length) {
              state.df = parsed;
              state._provinceSource = src;

              window.ZambiaApp.renderRoute(
                window.ZambiaApp.State.currentPath
              );
            } else {
              console.warn(
                '[map] connections_per_province: 0 usable rows from ' + src
              );
            }
          },

          function () {
            console.warn(
              '[map] connections_per_province file not found (tried .xlsx then .csv).'
            );
          }
        );
      }

      /* ---- Provincial bar chart ---- */

      var barDiv = document.getElementById('map-bar');

      if (barDiv && typeof Plotly !== 'undefined') {
        var maxPct = df.length
          ? Math.max.apply(null, df.map(function (r) {
              return r.pct_achieved;
            }))
          : 0;

        Plotly.newPlot(
          barDiv,
          buildBarTrace(df),
          {
            margin: {
              r: 15,
              t: 30,
              l: 40,
              b: 30
            },

            yaxis: {
              range: [0, Math.max(120, maxPct + 20)],
              title: {
                text: 'Achieved (%)',
                font: { size: 11 }
              },
              tickfont: { size: 10 }
            },

            xaxis: {
              title: '',
              tickfont: { size: 10 }
            },

            title: {
              text: 'Provincial Connection Target Completion (%)',
              x: 0.5,
              font: { size: 13 }
            }
          },
          {
            responsive: true,
            displaylogo: false
          }
        );
      }

      /* ---- Yearly connections table and graph ---- */

      var yearlyDiv = document.getElementById('map-yearly');
      var yearlyChartDiv = document.getElementById('map-yearly-chart');

      if (yearlyDiv) {
        if (!yearly || yearly.length === 0) {
          yearlyDiv.innerHTML =
            '<div style="padding:24px;color:#64748b;text-align:center;font-size:12px;">' +
              'Yearly connections not loaded. Place <code>data/connections_made.xlsx</code> ' +
              '(columns: <code>Year</code> + one column per institution, e.g. <code>ZESCO</code>, <code>REA</code>).' +
            '</div>';

          if (yearlyChartDiv) {
            yearlyChartDiv.innerHTML = '';
          }

        } else {
          yearlyDiv.innerHTML = buildYearlyTable(yearly);

          if (yearlyChartDiv && typeof Plotly !== 'undefined') {
            Plotly.newPlot(
              yearlyChartDiv,
              buildYearlyConnectionsChart(yearly),
              {
                title: {
                  text: 'Annual Electricity Connections: Actual vs Target',
                  x: 0.5,
                  font: {
                    size: 14,
                    color: '#1e293b'
                  }
                },

                margin: {
                  t: 55,
                  r: 25,
                  b: 65,
                  l: 75
                },

                xaxis: {
                  title: 'Year',
                  tickmode: 'linear',
                  dtick: 1,
                  tickfont: { size: 11 },
                  gridcolor: '#f1f5f9'
                },

                yaxis: {
                  title: 'Number of Connections',
                  tickformat: ',.0f',
                  rangemode: 'tozero',
                  tickfont: { size: 10 },
                  gridcolor: '#e2e8f0'
                },

                legend: {
                  orientation: 'h',
                  x: 0.5,
                  xanchor: 'center',
                  y: -0.25
                },

                paper_bgcolor: '#ffffff',
                plot_bgcolor: '#ffffff',
                hovermode: 'x unified'
              },

              {
                responsive: true,
                displaylogo: false
              }
            );
          }
        }
      }

      /* ---- Zambia choropleth map ---- */

      loadGeoJSONIfNeeded(function (geojson) {
        var mapDiv = document.getElementById('map-choropleth');

        if (!mapDiv || typeof Plotly === 'undefined') return;

        if (!geojson) {
          mapDiv.innerHTML =
            '<div style="padding:24px;color:#64748b;text-align:center;">' +
            'Choropleth map needs the Zambia GeoJSON file.' +
            '</div>';
          return;
        }

        Plotly.newPlot(
          mapDiv,
          buildChoroplethTrace(df, geojson),
          {
            margin: {
              r: 10,
              t: 40,
              l: 10,
              b: 10
            },

            title: {
              text:
                'Zambia Provincial Electrification Map (Target: ' +
                targets.connections.toLocaleString() +
                ' Connections/yr | ' +
                targets.mw.toLocaleString() +
                ' MW)',
              x: 0.5
            },

            geo: {
              fitbounds: 'locations',
              visible: false,
              projection: {
                type: 'mercator'
              }
            },

            coloraxis: buildColoraxis(),

            dragmode: 'pan'
          },

          {
            responsive: true,
            displaylogo: false,

            // Disable scroll-wheel zoom.
            scrollZoom: false,

            // Disable double-click zoom/reset.
            doubleClick: false,

            // Remove zoom controls from the mode bar.
            modeBarButtonsToRemove: [
              'zoom2d',
              'zoomIn2d',
              'zoomOut2d',
              'autoScale2d',
              'resetScale2d'
            ]
          }
        );
      });
    }
  };

})();
