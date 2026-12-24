window.ZambiaApp = window.ZambiaApp || {};
window.ZambiaApp.Tabs = window.ZambiaApp.Tabs || {};

(function () {
  var NATIONAL_ANNUAL_TARGET = 120000;
  var PROVINCIAL_BENCHMARK = 12000;

  var DEFAULT_SCALE = [
    [0.0,   '#d3d3d3'],
    [0.001, '#b0e0e6'],
    [0.25,  '#87cefa'],
    [0.5,   '#0066cc'],
    [0.75,  '#9932cc'],
    [1.0,   '#e60000']
  ];

  // Force global config override so no other script falls back to 5,000
  window.ZAMBIA_CONFIG = window.ZAMBIA_CONFIG || {};
  if (!window.ZAMBIA_CONFIG.TARGET_CONNECTIONS || window.ZAMBIA_CONFIG.TARGET_CONNECTIONS === 5000) {
    window.ZAMBIA_CONFIG.TARGET_CONNECTIONS = NATIONAL_ANNUAL_TARGET;
  }
  if (!window.ZAMBIA_CONFIG.PROVINCIAL_TARGET_CONNECTIONS || window.ZAMBIA_CONFIG.PROVINCIAL_TARGET_CONNECTIONS === 5000) {
    window.ZAMBIA_CONFIG.PROVINCIAL_TARGET_CONNECTIONS = PROVINCIAL_BENCHMARK;
  }

  function getScale() {
    return (window.ZAMBIA_CONFIG && window.ZAMBIA_CONFIG.CUSTOM_COLOR_SCALE) || DEFAULT_SCALE;
  }

  function getTargets() {
    var cfg = window.ZAMBIA_CONFIG || {};
    var totalTarget = Number(cfg.TARGET_CONNECTIONS);
    if (!totalTarget || totalTarget === 5000) {
      totalTarget = NATIONAL_ANNUAL_TARGET;
    }
    var provTarget = Number(cfg.PROVINCIAL_TARGET_CONNECTIONS);
    if (!provTarget || provTarget === 5000) {
      provTarget = Math.round(totalTarget / 10);
    }
    return {
      totalConnections: totalTarget,
      provincialConnections: provTarget,
      mw: Number(cfg.TARGET_MW) || 1000
    };
  }

  function normalizeProvince(name) {
    return String(name || '')
      .trim()
      .toLowerCase()
      .replace(/\s*province\s*$/i, '')
      .replace(/[^a-z0-9]/g, '');
  }

  function formatCompact(n) {
    if (n >= 1000) {
      var k = n / 1000;
      return (k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)) + 'k';
    }
    return String(Math.round(n));
  }

  /* ==== Enrich rows with 120,000/yr universal access metrics ==== */
  function enrichProgressData(rawDf) {
    var targets = getTargets();
    var totalTarget = targets.totalConnections;
    var defaultProvTarget = targets.provincialConnections;

    return (rawDf || []).map(function (r) {
      var connections = Number(r.connections) || 0;
      var achievedMw = Number(r.achieved_mw) || 0;
      var rawTarget = Number(r.target_connections);

      // Override legacy 5,000 per-province placeholder with 12,000 (120,000 / 10)
      var provTarget = (!rawTarget || rawTarget === 5000) ? defaultProvTarget : rawTarget;

      var pctOfNational = totalTarget > 0 ? (connections / totalTarget) * 100 : 0;
      var pctOfProv = provTarget > 0 ? (connections / provTarget) * 100 : 0;
      var colorPct = Math.min(100, Math.max(0, pctOfProv));

      return {
        province: r.province,
        connections: connections,
        target_connections: provTarget,
        achieved_mw: achievedMw,
        target_mw: Number(r.target_mw) || targets.mw,
        pct_of_national: pctOfNational,
        pct_achieved: pctOfProv,
        color_pct: colorPct
      };
    });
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
    if (isCW !== wantCW) {
      ring.reverse();
    }
  }

  function orientPolygon(coords) {
    if (!coords || coords.length === 0) return;
    orientRing(coords[0], true);
    for (var i = 1; i < coords.length; i++) {
      orientRing(coords[i], false);
    }
  }

  function orientGeometry(geom) {
    if (!geom) return;
    if (geom.type === 'Polygon') {
      orientPolygon(geom.coordinates);
    } else if (geom.type === 'MultiPolygon') {
      geom.coordinates.forEach(orientPolygon);
    } else if (geom.type === 'GeometryCollection') {
      geom.geometries.forEach(orientGeometry);
    }
  }

  function orientGeoJSON(geojson) {
    if (!geojson || !geojson.features) return geojson;
    geojson.features.forEach(function (f) {
      if (f.geometry) orientGeometry(f.geometry);
    });
    return geojson;
  }

  /* ==== Summary Banner ==== */
  function buildSummaryHeader(df) {
    var targets = getTargets();
    var totalTarget = targets.totalConnections;
    var totalAchieved = df.reduce(function (s, r) { return s + r.connections; }, 0);
    var remaining = Math.max(0, totalTarget - totalAchieved);
    var overallPct = totalTarget > 0 ? (totalAchieved / totalTarget) * 100 : 0;
    var barWidth = Math.min(100, Math.max(0, overallPct)).toFixed(1);

    return '<div style="background:#fff;border-radius:8px;padding:14px 18px;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +
      '<div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:8px;margin-bottom:8px;">' +
        '<div>' +
          '<h3 style="margin:0;font-size:17px;color:#0f172a;font-weight:700;">Progress Made Towards Universal Access</h3>' +
          '<div style="font-size:12px;color:#64748b;margin-top:2px;">Annual National Electrification Target: <b>' + totalTarget.toLocaleString() + ' connections/year</b> across 10 provinces</div>' +
        '</div>' +
        '<div style="text-align:right;">' +
          '<span style="font-size:20px;font-weight:700;color:#0284c7;">' + totalAchieved.toLocaleString() + '</span>' +
          '<span style="font-size:12px;color:#64748b;"> / ' + totalTarget.toLocaleString() + ' connections (' + overallPct.toFixed(1) + '%)</span>' +
        '</div>' +
      '</div>' +
      '<div style="width:100%;height:10px;background:#e2e8f0;border-radius:999px;overflow:hidden;">' +
        '<div style="width:' + barWidth + '%;height:100%;background:linear-gradient(90deg,#0284c7,#10b981);border-radius:999px;"></div>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;font-size:11px;color:#64748b;margin-top:6px;">' +
        '<span>Provincial Benchmark: <b>' + targets.provincialConnections.toLocaleString() + '</b> connections/province</span>' +
        '<span>Remaining to Annual Target: <b>' + remaining.toLocaleString() + '</b> connections</span>' +
      '</div>' +
    '</div>';
  }

  /* ==== Figures ==== */
  function buildBarTrace(df) {
    var targets = getTargets();
    var sorted = df.slice().sort(function (a, b) { return b.connections - a.connections; });

    return [{
      type: 'bar',
      x: sorted.map(function (r) { return r.province; }),
      y: sorted.map(function (r) { return r.connections; }),
      text: sorted.map(function (r) {
        return r.connections.toLocaleString() + ' (' + r.pct_of_national.toFixed(1) + '%)';
      }),
      textposition: 'outside',
      cliponaxis: false,
      textfont: { size: 10, color: '#1e293b' },
      marker: {
        color: sorted.map(function (r) { return r.color_pct; }),
        colorscale: getScale(),
        cmin: 0,
        cmax: 100,
        showscale: false
      },
      customdata: sorted.map(function (r) {
        return [
          r.target_connections,
          r.pct_achieved,
          r.pct_of_national,
          r.achieved_mw
        ];
      }),
      hovertemplate:
        '<b>%{x} Province</b><br>' +
        'Connections Made: %{y:,}<br>' +
        'Share of ' + targets.totalConnections.toLocaleString() + ' National Target: %{customdata[2]:.1f}%<br>' +
        'Provincial Benchmark (' + targets.provincialConnections.toLocaleString() + '): %{customdata[1]:.1f}%<br>' +
        'Achieved Power: %{customdata[3]:,.1f} MW<extra></extra>'
    }];
  }

  function buildChoroplethTrace(df, geojson) {
    var targets = getTargets();
    var geoLookup = {};
    geojson.features.forEach(function (f) {
      var key = normalizeProvince(f.properties.shapeName);
      geoLookup[key] = f.properties.shapeName;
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
      hovertext: df.map(function (r) { return r.province; }),
      customdata: df.map(function (r) {
        return [
          r.connections,
          r.target_connections,
          r.pct_achieved,
          r.pct_of_national,
          r.achieved_mw
        ];
      }),
      hovertemplate:
        '<b>%{hovertext} Province</b><br><br>' +
        '<b>Connections Made:</b> %{customdata[0]:,}<br>' +
        '<b>Provincial Benchmark:</b> %{customdata[1]:,}<br>' +
        '<b>Provincial Progress:</b> %{customdata[2]:.1f}%<br>' +
        '<b>Share of ' + targets.totalConnections.toLocaleString() + ' Target:</b> %{customdata[3]:.1f}%<br>' +
        '<b>Achieved Power:</b> %{customdata[4]:,.1f} MW' +
        '<extra></extra>'
    }];
  }

  function loadGeoJSONIfNeeded(drawAll) {
    if (window.ZAMBIA_GEOJSON) {
      drawAll(orientGeoJSON(window.ZAMBIA_GEOJSON));
      return;
    }
    fetch('data/zambia.geojson')
      .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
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

  function renderMapModule(container, state) {
    var rawDf = (state && state.df) || [];
    var df = enrichProgressData(rawDf);
    var targets = getTargets();
    var provT = targets.provincialConnections;

    container.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:12px;">' +
        buildSummaryHeader(df) +
        '<div style="background:#fff;border-radius:8px;padding:10px;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +
          '<div id="map-choropleth" style="height:52vh;"></div>' +
        '</div>' +
        '<div style="background:#fff;border-radius:8px;padding:10px;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +
          '<div id="map-bar" style="height:38vh;"></div>' +
        '</div>' +
      '</div>';

    var barDiv = document.getElementById('map-bar');
    if (barDiv && typeof Plotly !== 'undefined') {
      var maxConn = df.length
        ? Math.max.apply(null, df.map(function (r) { return r.connections; }))
        : 0;
      Plotly.newPlot(barDiv, buildBarTrace(df), {
        margin: { r: 20, t: 40, l: 55, b: 35 },
        yaxis: {
          range: [0, Math.max(provT * 1.2, maxConn * 1.18)],
          title: { text: 'Connections Made', font: { size: 11 } },
          tickfont: { size: 10 }
        },
        xaxis: { title: '', tickfont: { size: 10 } },
        title: {
          text: 'Connections Made by Province (Annual Target: ' + targets.totalConnections.toLocaleString() + ' Connections)',
          x: 0.5,
          font: { size: 13 }
        }
      }, { responsive: true, displaylogo: false });
    }

    loadGeoJSONIfNeeded(function (geojson) {
      var mapDiv = document.getElementById('map-choropleth');
      if (!mapDiv || typeof Plotly === 'undefined') return;
      if (!geojson) {
        mapDiv.innerHTML = '<div style="padding:24px;color:#64748b;text-align:center;">Choropleth map needs the Zambia GeoJSON file.</div>';
        return;
      }
      Plotly.newPlot(mapDiv, buildChoroplethTrace(df, geojson), {
        margin: { r: 10, t: 40, l: 10, b: 10 },
        title: {
          text: 'Progress Made Towards Universal Access — Provincial Connections (Annual Target: ' +
            targets.totalConnections.toLocaleString() + ')',
          x: 0.5,
          font: { size: 14 }
        },
        geo: { fitbounds: 'locations', visible: false },
        coloraxis: {
          colorbar: {
            title: { text: 'Connections' },
            tickvals: [0, 25, 50, 75, 100],
            ticktext: [
              '0% (0)',
              '25% (' + formatCompact(provT * 0.25) + ')',
              '50% (' + formatCompact(provT * 0.50) + ')',
              '75% (' + formatCompact(provT * 0.75) + ')',
              '100% (' + formatCompact(provT) + ')'
            ]
          }
        }
      }, { responsive: true, displaylogo: false });
    });
  }

  // Register under all common route keys so whichever tab name app.js calls is updated
  var mapModule = { render: renderMapModule };
  window.ZambiaApp.Tabs.map = mapModule;
  window.ZambiaApp.Tabs.performance = mapModule;
  window.ZambiaApp.Tabs.overview = mapModule;
})();
