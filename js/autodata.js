(function () {
  var IS_FILE = location.protocol === 'file:';
  var IS_LOCAL = location.hostname === '127.0.0.1' ||
                 location.hostname === 'localhost';
  var POLL_MS = IS_LOCAL ? 3000 : 45000; // 3s local testing, 45s on GitHub Pages

  var FILES = {
    provinceCsv:          'data/province_data.csv',
    powerPlantsCsv:       'data/ministry_electricity_generation_register.csv',
    powerPlantsXlsx:      'data/ministry_electricity_generation_register.xlsx',
    reaXlsx:              'data/rea_projects_past.xlsx',
    coordsXlsx:           'data/power_plants_coordinates.xlsx',
    feasibilityXlsx:      'data/pipeline_projects_fsbly.xlsx',
    underConstructionXlsx:'data/pipeline_projects_underconstruction.xlsx'
  };

  var lastHashes = {};
  var loadedOnce = false;

  if (IS_FILE) {
    console.warn('[auto_data] file:// mode — auto-fetch disabled. ' +
      'Push to GitHub Pages, or run `python -m http.server 8000` and open ' +
      'http://localhost:8000/index.html');
    if (window.ZambiaApp && window.ZambiaApp.setStatus) {
      setTimeout(function () {
        window.ZambiaApp.setStatus(
          'ℹ️ Static file:// mode. For auto-load: push to GitHub Pages or run a local server.',
          'info'
        );
      }, 300);
    }
    return;
  }

  function bust(url, force) {
    if (!force) return url;
    return url + (url.indexOf('?') === -1 ? '?' : '&') + '_=' + Date.now();
  }

  function fetchText(url, force) {
    return fetch(bust(url, force), { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(r.status + ' ' + r.statusText);
      return r.text();
    });
  }

  function fetchBuffer(url, force) {
    return fetch(bust(url, force), { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error(r.status + ' ' + r.statusText);
      return r.arrayBuffer();
    });
  }

  function hashBytes(ab) {
    var b = new Uint8Array(ab), h = 0x811c9dc5;
    for (var i = 0; i < b.length; i++) { h ^= b[i]; h = (h * 0x01000193) >>> 0; }
    return b.length + ':' + h.toString(16);
  }

  function hashString(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return s.length + ':' + h.toString(16);
  }

  function parseCsv(text) {
    if (typeof Papa === 'undefined') return [];
    return Papa.parse(text, { header: true, skipEmptyLines: true }).data || [];
  }

  function parseXlsx(ab) {
    if (typeof XLSX === 'undefined') return [];
    var wb = XLSX.read(new Uint8Array(ab), { type: 'array' });
    var ws = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(ws, { defval: null });
  }

  function reloadAll(force) {
    var pending = [];
    var fresh = {};

    pending.push(
      fetchText(FILES.provinceCsv, force).then(function (txt) {
        var h = hashString(txt);
        if (!force && lastHashes.province === h) return;
        lastHashes.province = h;
        fresh.provinceRows = parseCsv(txt);
      }).catch(function (e) { console.warn('[auto_data] province_data.csv:', e.message); })
    );

    pending.push(
      fetchText(FILES.powerPlantsCsv, force).then(function (txt) {
        var h = hashString(txt);
        if (!force && lastHashes.power === h) return;
        lastHashes.power = h;
        fresh.powerRows = parseCsv(txt);
      }).catch(function () {
        return fetchBuffer(FILES.powerPlantsXlsx, force).then(function (ab) {
          var h = hashBytes(ab);
          if (!force && lastHashes.power === h) return;
          lastHashes.power = h;
          fresh.powerRows = parseXlsx(ab);
        }).catch(function (e) { console.warn('[auto_data] power plants register:', e.message); });
      })
    );

    pending.push(
      fetchBuffer(FILES.reaXlsx, force).then(function (ab) {
        var h = hashBytes(ab);
        if (!force && lastHashes.rea === h) return;
        lastHashes.rea = h;
        fresh.reaRows = parseXlsx(ab);
      }).catch(function (e) { console.warn('[auto_data] rea_projects_past.xlsx:', e.message); })
    );

    pending.push(
      fetchBuffer(FILES.coordsXlsx, force).then(function (ab) {
        var h = hashBytes(ab);
        if (!force && lastHashes.coords === h) return;
        lastHashes.coords = h;
        fresh.coordsRows = parseXlsx(ab);
      }).catch(function (e) { console.warn('[auto_data] power_plants_coordinates.xlsx:', e.message); })
    );

    pending.push(
      fetchBuffer(FILES.feasibilityXlsx, force).then(function (ab) {
        var h = hashBytes(ab);
        if (!force && lastHashes.feasibility === h) return;
        lastHashes.feasibility = h;
        fresh.feasibilityRows = parseXlsx(ab);
      }).catch(function (e) { console.warn('[auto_data] pipeline_projects_fsbly.xlsx:', e.message); })
    );

    pending.push(
      fetchBuffer(FILES.underConstructionXlsx, force).then(function (ab) {
        var h = hashBytes(ab);
        if (!force && lastHashes.underConstruction === h) return;
        lastHashes.underConstruction = h;
        fresh.underConstructionRows = parseXlsx(ab);
      }).catch(function (e) { console.warn('[auto_data] pipeline_projects_underconstruction.xlsx:', e.message); })
    );

    return Promise.all(pending).then(function () {
      var State = window.ZambiaApp.State;
      window.ZAMBIA_AUTOLOAD = window.ZAMBIA_AUTOLOAD || {};
      var changed = false;

      if (fresh.provinceRows && fresh.provinceRows.length > 0) {
        // Override any legacy 5,000 target_connections in province_data.csv with 12,000 (120,000 / 10 provinces)
        var cleanedProvinceRows = fresh.provinceRows.map(function (row) {
          var copy = Object.assign({}, row);
          var rawTc = Number(copy.target_connections || copy.TARGET_CONNECTIONS);
          if (!rawTc || rawTc === 5000) {
            copy.target_connections = 12000;
          }
          return copy;
        });

        window.ZAMBIA_AUTOLOAD.provinceData = cleanedProvinceRows;
        var prepared = window.ZambiaApp.prepareData(cleanedProvinceRows);
        if (prepared) { State.df = prepared; changed = true; }
      }

      if (fresh.powerRows && fresh.powerRows.length > 0) {
        window.ZAMBIA_AUTOLOAD.powerPlantsRows = fresh.powerRows;
        State.powerPlantsDf = null;
        State._powerPlantsAutoloadAttempted = false;
        changed = true;
      }

      if (fresh.reaRows && fresh.reaRows.length > 0) {
        window.ZAMBIA_AUTOLOAD.reaRows = fresh.reaRows;
        if (!State.partners) State.partners = { active: 'REA', reaFile: null, reaData: null, reaFileName: null };
        State.partners.reaData = null;
        State.partners.reaFileName = null;
        State._reaAutoloadAttempted = false;
        changed = true;
      }

      if (fresh.coordsRows && fresh.coordsRows.length > 0) {
        window.ZAMBIA_AUTOLOAD.coordinatesRows = fresh.coordsRows;
        State.registeredSites = [];
        State._coordsAutoloadAttempted = false;
        changed = true;
      }

      if (fresh.feasibilityRows && fresh.feasibilityRows.length > 0) {
        window.ZAMBIA_AUTOLOAD.feasibilityRows = fresh.feasibilityRows;
        State.feasibilityProjectsDf = null;
        State._feasibilityAutoloadAttempted = false;
        changed = true;
      }

      if (fresh.underConstructionRows && fresh.underConstructionRows.length > 0) {
        window.ZAMBIA_AUTOLOAD.underConstructionRows = fresh.underConstructionRows;
        State.underConstructionProjectsDf = null;
        State._underConstructionAutoloadAttempted = false;
        changed = true;
      }

      if (changed) {
        State.version++;
        window.ZambiaApp.renderRoute(State.currentPath);
        if (!loadedOnce) {
          loadedOnce = true;
          window.ZambiaApp.setStatus('✅ Auto-loaded data from data/ folder', 'success');
        } else {
          window.ZambiaApp.setStatus('🔄 Data files updated — view refreshed', 'info');
        }
      }
    });
  }

  function startPolling() {
    reloadAll(true);
    setInterval(function () { reloadAll(false); }, POLL_MS);
  }

  window.ZambiaAutoData = {
    start: function () {
      if (IS_FILE) return;
      if (document.readyState === 'complete') startPolling();
      else window.addEventListener('load', startPolling);
    },
    reloadNow: function () { reloadAll(true); }
  };

  window.ZambiaAutoData.start();
})();
