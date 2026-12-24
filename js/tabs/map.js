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

  /* ==== Winding-order fix (matches config.py orient(sign=-1.0)) ==== */
  function orientRing(ring, wantCW) {
    var area = 0;
    for (var i = 0; i < ring.length - 1; i++) {
      var x1 = ring[i][0], y1 = ring[i][1];
      var x2 = ring[i + 1][0], y2 = ring[i + 1][1];
      area += (x1 * y2 - x2 * y1);
    }
    // area > 0 = CCW, area < 0 = CW
    var isCW = area < 0;
    if (isCW !== wantCW) {
      ring.reverse();
    }
  }

  function orientPolygon(coords) {
    if (!coords || coords.length === 0) return;
    orientRing(coords[0], true); // exterior = clockwise
    for (var i = 1; i < coords.length; i++) {
      orientRing(coords[i], false); // holes = counter-clockwise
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

  /* ==== Figures ==== */
  function buildBarTrace(df) {
    var targets = getTargets();
    return [{
      type: 'bar',
      x: df.map(function (r) { return r.province; }),
      y: df.map(function (r) { return r.pct_achieved; }),
      text: df.map(function (r) { return r.pct_achieved.toFixed(1) + '%'; }),
      textposition: 'outside',
      textfont: { size: 10 },
      marker: {
        color: df.map(function (r) { return r.color_pct; }),
        colorscale: getScale(),
        cmin: 0,
        cmax: 100,
        showscale: false
      },
      customdata: df.map(function (r) { return [r.connections, r.achieved_mw]; }),
      hovertemplate:
        '%{x} Province<br>' +
        'Connections: %{customdata[0]:,} / ' + targets.connections.toLocaleString() + '<br>' +
        'Power: %{customdata[1]:,.1f} / ' + targets.mw.toLocaleString() + ' MW<br>' +
        'Progress: %{y:.1f}%<extra></extra>'
    }];
  }

  function buildChoroplethTrace(df, geojson) {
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
          r.target_connections,
          r.connections,
          r.target_mw,
          r.achieved_mw,
          r.pct_achieved
        ];
      }),
      hovertemplate:
        '<b>%{hovertext} Province</b><br><br>' +
        '<b>Target Connections:</b> %{customdata[0]:,}<br>' +
        '<b>Achieved Connections:</b> %{customdata[1]:,}<br>' +
        '<b>Target Power:</b> %{customdata[2]:,} MW<br>' +
        '<b>Achieved Power:</b> %{customdata[3]:,.1f} MW<br>' +
        '<b>Connection Progress:</b> %{customdata[4]:.1f}%' +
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

  window.ZambiaApp.Tabs.map = {
    render: function (container, state) {
      var df = state.df || [];
      var targets = getTargets();

      container.innerHTML =
        '<div style="display:flex;flex-direction:column;gap:12px;">' +
          '<div style="background:#fff;border-radius:8px;padding:10px;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +
            '<div id="map-choropleth" style="height:56vh;"></div>' +
          '</div>' +
          '<div style="background:#fff;border-radius:8px;padding:10px;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +
            '<div id="map-bar" style="height:38vh;"></div>' +
          '</div>' +
        '</div>';

      var barDiv = document.getElementById('map-bar');
      if (barDiv && typeof Plotly !== 'undefined') {
        var maxPct = df.length
          ? Math.max.apply(null, df.map(function (r) { return r.pct_achieved; }))
          : 0;
        Plotly.newPlot(barDiv, buildBarTrace(df), {
          margin: { r: 15, t: 30, l: 40, b: 30 },
          yaxis: {
            range: [0, Math.max(120, maxPct + 20)],
            title: { text: 'Achieved (%)', font: { size: 11 } },
            tickfont: { size: 10 }
          },
          xaxis: { title: '', tickfont: { size: 10 } },
          title: {
            text: 'Provincial Connection Target Completion (%)',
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
            text: 'Zambia Provincial Electrification Map (Target: ' +
              targets.connections.toLocaleString() + ' Connections | ' +
              targets.mw.toLocaleString() + ' MW)',
            x: 0.5
          },
          geo: { fitbounds: 'locations', visible: false },
          coloraxis: {
            colorbar: {
              title: { text: 'Connections %' },
              tickvals: [0, 25, 50, 75, 100],
              ticktext: ['0% (0)', '25% (1.25k)', '50% (2.5k)', '75% (3.75k)', '100% (5k)']
            }
          }
        }, { responsive: true, displaylogo: false });
      });
    }
  };
})();