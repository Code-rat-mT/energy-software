/* =========================================================
   Zambia Electrification Monitoring System — App Shell
   No Python, no server. Everything runs in the browser.
   ========================================================= */

window.ZambiaApp = window.ZambiaApp || {};
window.ZambiaApp.Tabs  = window.ZambiaApp.Tabs  || {};

window.ZambiaApp.NATIONAL_ANNUAL_TARGET = 120000;
window.ZambiaApp.PROVINCIAL_BENCHMARK   = 60000;

/* ---------- Shared state ---------- */
window.ZambiaApp.State = {
  df: [],
  version: 0,
  currentPath: '/',
  powerPlantsDf: null,
  yearly: null,
  registeredSites: [],

  // NEW: Stores the Home page HTML so it survives navigation
  homeTemplate: null
};

/* ---------- Routes: pathname → tab module name ---------- */
window.ZambiaApp.routes = {
  '/home':      'home',       // NEW
  '/':          'overview',
  '/map':       'map',
  '/projects':  'power_plants',
  '/partners':  'partners',
  '/analysis':  'analysis',
};

/* ---------- Sample dataset (placeholder until real CSV is loaded) ---------- */
window.ZambiaApp.SAMPLE_DF = [
  { province: 'Central',        connections: 2100, target_connections: 60000, achieved_mw: 320, target_mw: 1000 },
  { province: 'Copperbelt',     connections: 3800, target_connections: 60000, achieved_mw: 680, target_mw: 1000 },
  { province: 'Eastern',        connections: 1450, target_connections: 60000, achieved_mw: 180, target_mw: 1000 },
  { province: 'Luapula',        connections: 1200, target_connections: 60000, achieved_mw: 120, target_mw: 1000 },
  { province: 'Lusaka',         connections: 4400, target_connections: 60000, achieved_mw: 800, target_mw: 1000 },
  { province: 'Muchinga',       connections:  950, target_connections: 60000, achieved_mw: 100, target_mw: 1000 },
  { province: 'Northern',       connections: 1100, target_connections: 60000, achieved_mw: 160, target_mw: 1000 },
  { province: 'North-Western',  connections:  900, target_connections: 60000, achieved_mw: 110, target_mw: 1000 },
  { province: 'Southern',       connections: 2950, target_connections: 60000, achieved_mw: 520, target_mw: 1000 },
  { province: 'Western',        connections:  750, target_connections: 60000, achieved_mw:  90, target_mw: 1000 },
];

/* ---------- Derived-column computation ---------- */
window.ZambiaApp.enrichRow = function (row) {
  var defaultProvTarget = window.ZambiaApp.PROVINCIAL_BENCHMARK;
  var nationalTarget    = window.ZambiaApp.NATIONAL_ANNUAL_TARGET;

  var rawTc = Number(row.target_connections);
  var tc    = (!rawTc || rawTc === 60000) ? defaultProvTarget : rawTc;
  var tmw   = Number(row.target_mw) || 1000;
  var conn  = Number(row.connections) || 0;
  var amw   = Number(row.achieved_mw) || 0;

  var pctConn     = tc > 0 ? (conn / tc) * 100 : 0;
  var pctNational = nationalTarget > 0 ? (conn / nationalTarget) * 100 : 0;

  return {
    province:           row.province,
    connections:        conn,
    target_connections: tc,
    achieved_mw:        amw,
    target_mw:          tmw,
    pct_achieved:       pctConn,
    pct_of_national:    pctNational,
    color_pct:          Math.min(100, Math.max(0, pctConn)),
  };
};

/* ---------- Validate + prepare a raw array ---------- */
window.ZambiaApp.prepareData = function (rawRows) {
  if (!Array.isArray(rawRows) || rawRows.length === 0) return null;

  var keys = Object.keys(rawRows[0]);
  var lowerMap = {};

  keys.forEach(function (k) {
    lowerMap[k.toLowerCase().trim()] = k;
  });

  var provKey = lowerMap['province'];
  var connKey = lowerMap['connections'];

  if (!provKey || !connKey) return null;

  var out = [];

  rawRows.forEach(function (row) {
    var prov = String(
      row[provKey] !== undefined ? row[provKey] : ''
    ).trim();

    if (!prov) return;

    var rawTc = Number(row[lowerMap['target_connections']]);
    var record = { province: prov };

    record.connections = Number(row[connKey]) || 0;

    record.target_connections =
      (!rawTc || rawTc === 60000)
        ? window.ZambiaApp.PROVINCIAL_BENCHMARK
        : rawTc;

    record.achieved_mw =
      Number(row[lowerMap['achieved_mw']]) || 0;

    record.target_mw =
      Number(row[lowerMap['target_mw']]) || 1000;

    out.push(window.ZambiaApp.enrichRow(record));
  });

  return out.length ? out : null;
};

/* ---------- Status label ---------- */
window.ZambiaApp.setStatus = function (text, tone) {
  var el = document.getElementById('status-label');

  if (!el) return;

  el.textContent = text;
  el.className = 'status-label' + (tone ? ' ' + tone : '');
};

/* ---------- Render current route ---------- */
window.ZambiaApp.renderRoute = function (path) {

  var routeName = window.ZambiaApp.routes[path] || 'overview';
  var container = document.getElementById('page-content');

  if (!container) return;


  /* =========================================
     NEW: SAVE HOME PAGE TEMPLATE
     Capture it before clearing page-content.
  ========================================= */

  if (!window.ZambiaApp.State.homeTemplate) {

    var homeElement = document.getElementById('home-page-content');

    if (homeElement) {
      window.ZambiaApp.State.homeTemplate =
        homeElement.cloneNode(true);
    }

  }


  /* =========================================
     NEW: HOME PAGE RENDERING
  ========================================= */

  if (routeName === 'home') {

    container.innerHTML = '';

    if (window.ZambiaApp.State.homeTemplate) {

      var homePage =
        window.ZambiaApp.State.homeTemplate.cloneNode(true);

      homePage.hidden = false;

      container.appendChild(homePage);

    } else {

      container.innerHTML =
        '<div class="tab-placeholder">' +
          '<h3>Home page content not found.</h3>' +
          '<p>Check that home-page-content exists in index.html.</p>' +
        '</div>';

    }

    return;
  }


  /* =========================================
     EXISTING TAB RENDERING
  ========================================= */

  var tabModule = window.ZambiaApp.Tabs[routeName];

  if (!tabModule || typeof tabModule.render !== 'function') {

    container.innerHTML =
      '<div class="tab-placeholder">' +
        '<h3>Tab "' + routeName + '" is not implemented yet.</h3>' +
        '<p>This module will be built next.</p>' +
      '</div>';

    return;
  }

  container.innerHTML = '';

  try {

    tabModule.render(container, window.ZambiaApp.State);

  } catch (err) {

    console.error('Render failed for', routeName, err);

    container.innerHTML =
      '<pre style="padding:16px;color:#dc2626;white-space:pre-wrap;">' +
      'Render error: ' + err.message + '\n' + (err.stack || '') +
      '</pre>';

  }

};

/* ---------- Tab bar highlighting ---------- */
window.ZambiaApp.updateTabBar = function (path) {

  document.querySelectorAll('.tab-btn').forEach(function (btn) {

    btn.classList.toggle(
      'active',
      btn.dataset.path === path
    );

  });

};

/* ---------- Navigation ---------- */
window.ZambiaApp.navigate = function (path) {

  if (!window.ZambiaApp.routes[path]) path = '/';

  window.location.hash = '#' + path;

};

window.ZambiaApp.currentPath = function () {
    var hash = window.location.hash;

    if (!hash || hash === '#' || hash === '#/') {
        return '/home';
    }

    hash = hash.slice(1);

    return window.ZambiaApp.routes[hash] ? hash : '/home';
};
window.ZambiaApp.onHashChange = function () {

  var path = window.ZambiaApp.currentPath();

  window.ZambiaApp.State.currentPath = path;

  window.ZambiaApp.updateTabBar(path);

  window.ZambiaApp.renderRoute(path);

};

/* ---------- CSV upload ---------- */
window.ZambiaApp.handleCsvFile = function (file) {

  if (!file) return;

  if (typeof Papa === 'undefined') {

    window.ZambiaApp.setStatus(
      '❌ PapaParse is not loaded (check vendor/).',
      'error'
    );

    return;
  }

  Papa.parse(file, {

    header: true,
    skipEmptyLines: true,

    complete: function (results) {

      if (results.errors && results.errors.length > 0) {
        console.warn('CSV parse warnings:', results.errors);
      }

      var prepared =
        window.ZambiaApp.prepareData(results.data);

      if (!prepared) {

        window.ZambiaApp.setStatus(
          'Invalid CSV format. Ensure "province" and numeric "connections" columns exist.',
          'error'
        );

        return;
      }

      window.ZambiaApp.State.df = prepared;
      window.ZambiaApp.State._csvUploaded = true;
      window.ZambiaApp.State.version++;

      window.ZambiaApp.setStatus(
        '✅ Loaded: ' + file.name,
        'success'
      );

      window.ZambiaApp.renderRoute(
        window.ZambiaApp.State.currentPath
      );

    },

    error: function (err) {

      window.ZambiaApp.setStatus(
        '❌ Error reading file: ' + err.message,
        'error'
      );

    },

  });

};

/* ---------- Boot ---------- */
window.ZambiaApp.boot = function () {

  var seed =
    window.ZambiaApp.prepareData(window.ZambiaApp.SAMPLE_DF);

  window.ZambiaApp.State.df = seed || [];


  /* ---------- Main tab navigation ---------- */

  document.querySelectorAll('.tab-btn').forEach(function (btn) {

    btn.addEventListener('click', function () {

      window.ZambiaApp.navigate(btn.dataset.path);

    });

  });


  /* ---------- CSV upload ---------- */

  var fileInput = document.getElementById('csv-upload');

  if (fileInput) {

    fileInput.addEventListener('change', function (e) {

      if (e.target.files && e.target.files[0]) {
        window.ZambiaApp.handleCsvFile(e.target.files[0]);
      }

      e.target.value = '';

    });

  }


  /* ---------- Refresh button ---------- */

  var refreshBtn = document.getElementById('refresh-btn');

  if (refreshBtn) {

    refreshBtn.addEventListener('click', function () {

      window.ZambiaApp.State.version++;

      window.ZambiaApp.setStatus(
        '🔄 Views refreshed',
        'info'
      );

      window.ZambiaApp.renderRoute(
        window.ZambiaApp.State.currentPath
      );

    });

  }


  /* ---------- Detach button ---------- */

  var detachBtn = document.getElementById('detach-btn');

  if (detachBtn) {

    detachBtn.addEventListener('click', function () {

      var path = window.ZambiaApp.State.currentPath;

      var url = window.location.pathname + '#' + path;

      window.open(url, '_blank');

    });

  }


  /* ---------- Listen for navigation changes ---------- */

  window.addEventListener(
    'hashchange',
    window.ZambiaApp.onHashChange
  );


  /* ---------- Initial page rendering ---------- */

  window.ZambiaApp.onHashChange();

};
