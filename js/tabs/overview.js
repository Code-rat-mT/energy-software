window.ZambiaApp = window.ZambiaApp || {};
window.ZambiaApp.Tabs = window.ZambiaApp.Tabs || {};

(function () {
  "use strict";

  // ═══════════════════════════════════════════════════════════════════════
  // Constants (mirrors the top of the Python module)
  // ═══════════════════════════════════════════════════════════════════════

  var MAP_CENTER = { lat: -13.45, lon: 27.85 };
  var MAP_ZOOM = 5.15;

  var TECH_COLORS = {
    "Hydro": "#2563eb",
    "Solar": "#f59e0b",
    "Coal": "#57534e",
    "HFO": "#92400e",
    "Diesel": "#7c3aed",
    "Wind": "#0891b2",
    "Biomass": "#65a30d",
    "Geothermal": "#dc2626",
    "Other": "#64748b"
  };

  var DETAILED_MARKER_SIZE = 13;
  var REGISTERED_MARKER_SIZE = 8;
  var REGISTERED_MARKER_OPACITY = 0.65;

  var DEFAULT_COORD_FILES = [
    "power_plants_coordinates.xlsx",
    "power_plants_coordinates.xls",
    "power_plants_coordinates.csv"
  ];

  var REGISTER_FILE_CANDIDATES = [
    { url: "data/ministry_electricity_generation_register.xlsx", isCsv: false },
    { url: "data/ministry_electricity_generation_register.csv", isCsv: true }
  ];

  var POWER_STATIONS = [
    // ---------- Hydro (15) ----------
    { name: "Kafue Gorge", owner: "ZESCO", type: "Hydro", mw: 990.0, province: "Lusaka", lat: -15.78, lon: 28.42, status: "Completed" },
    { name: "Kariba North Bank", owner: "ZESCO", type: "Hydro", mw: 720.0, province: "Southern", lat: -16.52, lon: 28.76, status: "Completed" },
    { name: "Victoria Falls", owner: "ZESCO", type: "Hydro", mw: 108.0, province: "Southern", lat: -17.92, lon: 25.86, status: "Completed" },
    { name: "Lunzua River", owner: "ZESCO", type: "Hydro", mw: 14.8, province: "Northern", lat: -8.55, lon: 31.15, status: "Completed" },
    { name: "Lusiwasi", owner: "ZESCO", type: "Hydro", mw: 12.0, province: "Central", lat: -13.05, lon: 30.22, status: "Completed" },
    { name: "Chishimba Falls", owner: "ZESCO", type: "Hydro", mw: 6.0, province: "Northern", lat: -10.10, lon: 31.15, status: "Completed" },
    { name: "Musonda Falls", owner: "ZESCO", type: "Hydro", mw: 10.0, province: "Luapula", lat: -9.68, lon: 29.03, status: "Completed" },
    { name: "Shiwang'andu", owner: "ZESCO", type: "Hydro", mw: 1.0, province: "Muchinga", lat: -10.68, lon: 31.68, status: "Completed" },
    { name: "Lusiwasi Upper", owner: "ZESCO", type: "Hydro", mw: 15.0, province: "Central", lat: -13.06, lon: 30.23, status: "Completed" },
    { name: "Kafue Gorge Lower Power Corporation Ltd (KGL)", owner: "KGL", type: "Hydro", mw: 750.0, province: "Lusaka", lat: -15.80, lon: 28.41, status: "Completed" },
    { name: "KGL Mini Hydro", owner: "KGL", type: "Hydro", mw: 12.0, province: "Lusaka", lat: -15.79, lon: 28.40, status: "Completed" },
    { name: "Kariba North Bank Extension (KNBE)", owner: "KNBE Power Corporation Ltd", type: "Hydro", mw: 360.0, province: "Southern", lat: -16.53, lon: 28.77, status: "Completed" },
    { name: "Itezhi-tezhi", owner: "Itezhi-tezhi Power Corporation", type: "Hydro", mw: 120.0, province: "Southern", lat: -15.74, lon: 26.02, status: "Completed" },
    { name: "Mulungushi", owner: "Lusemfwa Hydro Power Company", type: "Hydro", mw: 32.0, province: "Central", lat: -14.47, lon: 28.43, status: "Completed" },
    { name: "Lunsemfwa", owner: "Lusemfwa Hydro Power Company", type: "Hydro", mw: 24.0, province: "Central", lat: -14.67, lon: 29.12, status: "Completed" },

    // ---------- Solar (23) ----------
    { name: "Bangweulu", owner: "Bangweulu Power Company Ltd", type: "Solar", mw: 54.0, province: "Lusaka", lat: -15.42, lon: 28.32, status: "Completed" },
    { name: "Ngonye", owner: "Ngonye Power Limited", type: "Solar", mw: 34.0, province: "Lusaka", lat: -15.43, lon: 28.34, status: "Completed" },
    { name: "Kitwe Riverside", owner: "CEC Renewables", type: "Solar", mw: 34.0, province: "Copperbelt", lat: -12.82, lon: 28.22, status: "Completed" },
    { name: "Kitwe Itimpi I & II", owner: "—", type: "Solar", mw: 196.0, province: "Copperbelt", lat: -12.85, lon: 28.20, status: "Completed" },
    { name: "Fitula", owner: "—", type: "Solar", mw: 12.0, province: "Copperbelt", lat: -12.87, lon: 28.18, status: "Completed" },
    { name: "Luapula, Mansa", owner: "ZESCO", type: "Solar", mw: 50.0, province: "Luapula", lat: -11.20, lon: 28.88, status: "Completed" },
    { name: "Kasupe I", owner: "—", type: "Solar", mw: 7.5, province: "Lusaka", lat: -15.42, lon: 28.28, status: "Completed" },
    { name: "Chisamba Phase I", owner: "ZESCO (as supplied)", type: "Solar", mw: 100.0, province: "Central", lat: -14.98, lon: 28.40, status: "Completed" },
    { name: "Chisamba Phase II", owner: "To be confirmed", type: "Solar", mw: 100.0, province: "Central", lat: -14.99, lon: 28.41, status: "Under Construction" },
    { name: "NRDC Solar", owner: "Kiyona Energy Limited (as supplied)", type: "Solar", mw: 22.0, province: "Copperbelt", lat: -12.97, lon: 28.63, status: "Completed" },
    { name: "Shangombo Off-grid", owner: "—", type: "Solar", mw: 2.0, province: "Western", lat: -16.32, lon: 22.02, status: "Completed" },
    { name: "Chongwe Wayleave", owner: "—", type: "Solar", mw: 10.0, province: "Lusaka", lat: -15.33, lon: 28.68, status: "Completed" },
    { name: "Namalundu Solar Park", owner: "CNNE (KGRTC)", type: "Solar", mw: 10.0, province: "Lusaka", lat: -15.35, lon: 28.30, status: "Completed" },
    { name: "Mailo Phase I", owner: "Solarcentury", type: "Solar", mw: 25.0, province: "Lusaka", lat: -15.30, lon: 28.30, status: "Completed" },
    { name: "Mailo Phase II", owner: "Solarcentury", type: "Solar", mw: 35.0, province: "Lusaka", lat: -15.31, lon: 28.31, status: "Under Construction" },
    { name: "Maamba Solar", owner: "Maamba Solar Energy Limited", type: "Solar", mw: 100.0, province: "Southern", lat: -17.27, lon: 27.32, status: "Completed" },
    { name: "Northrise Ndola", owner: "Lifesong", type: "Solar", mw: 16.0, province: "Copperbelt", lat: -12.96, lon: 28.64, status: "Completed" },
    { name: "Kitumba", owner: "Sinomine", type: "Solar", mw: 20.0, province: "Central", lat: -14.40, lon: 28.30, status: "Under Construction" },
    { name: "Nambala Mumbwa", owner: "Sunshare Energy Limited", type: "Solar", mw: 100.0, province: "Central", lat: -15.05, lon: 27.78, status: "Under Construction" },
    { name: "Lunsemfwa Solar", owner: "Lusemfwa Hydro Power Company", type: "Solar", mw: 27.0, province: "Central", lat: -14.68, lon: 29.13, status: "Completed" },
    { name: "Mphande", owner: "Mphande Clean Energy", type: "Solar", mw: 36.0, province: "Lusaka", lat: -15.41, lon: 28.36, status: "Under Construction" },
    { name: "Eco Energy", owner: "Eco Energy", type: "Solar", mw: 5.0, province: "Lusaka", lat: -15.44, lon: 28.30, status: "Completed" },
    { name: "Net Metering Portfolio", owner: "—", type: "Solar", mw: 32.0, province: "Lusaka", lat: -15.40, lon: 28.33, status: "Completed" },

    // ---------- Coal (3) ----------
    { name: "Maamba Thermal Plant", owner: "Maamba Energy Limited", type: "Coal", mw: 300.0, province: "Southern", lat: -17.28, lon: 27.31, status: "Completed" },
    { name: "Dangote Thermal Plant", owner: "Dangote Cement Zambia Limited", type: "Coal", mw: 30.0, province: "Copperbelt", lat: -12.98, lon: 28.62, status: "Completed" },
    { name: "UCF Thermal Plant", owner: "United Capital Fertilizers", type: "Coal", mw: 85.0, province: "Copperbelt", lat: -12.95, lon: 28.60, status: "Completed" },

    // ---------- HFO (1) ----------
    { name: "Ndola", owner: "Ndola Energy Corporation Limited", type: "HFO", mw: 105.0, province: "Copperbelt", lat: -12.94, lon: 28.65, status: "Completed" },

    // ---------- Diesel (7) ----------
    { name: "Luano", owner: "CEC", type: "Diesel", mw: 40.0, province: "Copperbelt", lat: -12.81, lon: 28.23, status: "Completed" },
    { name: "Bancroft", owner: "CEC", type: "Diesel", mw: 20.0, province: "Copperbelt", lat: -12.83, lon: 28.25, status: "Completed" },
    { name: "Kankoyo", owner: "CEC", type: "Diesel", mw: 10.0, province: "Copperbelt", lat: -12.86, lon: 28.24, status: "Completed" },
    { name: "Maclaren", owner: "CEC", type: "Diesel", mw: 10.0, province: "Copperbelt", lat: -12.80, lon: 28.21, status: "Completed" },
    { name: "Shang'ombo", owner: "ZESCO", type: "Diesel", mw: 1.6, province: "Western", lat: -16.31, lon: 22.03, status: "Completed" },
    { name: "Lundazi", owner: "ZESCO", type: "Diesel", mw: 1.75, province: "Eastern", lat: -12.29, lon: 33.18, status: "Completed" },
    { name: "Chama", owner: "ZESCO", type: "Diesel", mw: 1.45, province: "Eastern", lat: -11.21, lon: 33.15, status: "Completed" }
  ];

  var DETAILED_STATIONS = POWER_STATIONS.map(function (station, index) {
    return Object.assign({}, station, {
      id: "station-" + (index + 1),
      source: "Detailed generation-station list"
    });
  });

  var KPI_CARD_STYLE =
    "background-color:#ffffff;border-radius:8px;padding:12px 16px;" +
    "box-shadow:0 1px 4px rgba(15,23,42,0.06);border:1px solid #e2e8f0;" +
    "flex:1;text-align:left;display:flex;flex-direction:column;justify-content:space-between;";

  // Fallback colour scale. If your app defines window.ZambiaApp.CUSTOM_COLOR_SCALE
  // (equivalent of config.CUSTOM_COLOR_SCALE), it will be picked up at call time.
  function getColorScale() {
    if (window.ZambiaApp && window.ZambiaApp.CUSTOM_COLOR_SCALE) {
      return window.ZambiaApp.CUSTOM_COLOR_SCALE;
    }
    return [
      [0, "#dc2626"],
      [0.5, "#f59e0b"],
      [1, "#16a34a"]
    ];
  }

  // ═══════════════════════════════════════════════════════════════════════
  // build_bar_figure
  // ═══════════════════════════════════════════════════════════════════════
  function buildBarFigure(df) {
    var provinces = df.map(function (r) { return r.province; });
    var pctAchieved = df.map(function (r) { return Number(r.pct_achieved); });
    var colorVals = df.map(function (r) { return Number(r.color_pct); });
    var connections = df.map(function (r) { return Number(r.connections); });
    var achievedMw = df.map(function (r) { return Number(r.achieved_mw); });
    var text = pctAchieved.map(function (x) { return x.toFixed(1) + "%"; });
    var maxVal = Math.max.apply(null, pctAchieved.concat([120]));

    return {
      data: [{
        type: "bar",
        x: provinces,
        y: pctAchieved,
        text: text,
        textposition: "outside",
        textfont: { size: 10 },
        marker: {
          color: colorVals,
          colorscale: getColorScale(),
          cmin: 0,
          cmax: 100
        },
        customdata: connections.map(function (c, i) { return [c, achievedMw[i]]; }),
        hovertemplate:
          "%{x} Province<br>" +
          "Connections: %{customdata[0]:,} / 5,000<br>" +
          "Power: %{customdata[1]:,.1f} / 1,000 MW<br>" +
          "Progress: %{y:.1f}%" +
          "<extra></extra>"
      }],
      layout: {
        margin: { r: 15, t: 30, l: 40, b: 30 },
        yaxis: {
          range: [0, maxVal],
          title: "Achieved (%)",
          titlefont: { size: 11 },
          tickfont: { size: 10 }
        },
        xaxis: { title: "", tickfont: { size: 10 } },
        title: {
          text: "Provincial Connection Target Completion (%)",
          x: 0.5,
          font: { size: 13 }
        },
        showlegend: false
      }
    };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // infer_technology
  // ═══════════════════════════════════════════════════════════════════════
  function inferTechnology(projectName) {
    var name = String(projectName || "").toLowerCase();
    if (/hydro|hydroelectric|hep|falls|dam/.test(name)) return "Hydro";
    if (/solar|pv|csp/.test(name)) return "Solar";
    if (/coal|thermal/.test(name)) return "Coal";
    if (/diesel|hfo|heavy fuel/.test(name)) {
      return name.indexOf("diesel") !== -1 ? "Diesel" : "HFO";
    }
    if (name.indexOf("wind") !== -1) return "Wind";
    if (/biomass|waste to energy|bioenergy/.test(name)) return "Biomass";
    if (name.indexOf("geothermal") !== -1) return "Geothermal";
    return "Other";
  }

  // ═══════════════════════════════════════════════════════════════════════
  // _find_column
  // ═══════════════════════════════════════════════════════════════════════
  function findColumn(columns, candidates) {
    var lowerMap = {};
    columns.forEach(function (col) {
      lowerMap[String(col).trim().toLowerCase()] = col;
    });
    for (var i = 0; i < candidates.length; i++) {
      if (lowerMap[candidates[i]] !== undefined) return lowerMap[candidates[i]];
    }
    for (var k in lowerMap) {
      for (var j = 0; j < candidates.length; j++) {
        if (k.indexOf(candidates[j]) !== -1) return lowerMap[k];
      }
    }
    return null;
  }

  function cleanKey(k) {
    return String(k == null ? "" : k).replace(/^\ufeff/, "").trim();
  }

  // Accepts either header-row arrays (from Papa.parse) or objects (from XLSX).
  function normalizeRowObjects(rows) {
    if (!rows || !rows.length) return [];
    if (Array.isArray(rows[0])) {
      var headers = rows[0].map(cleanKey);
      var out = [];
      for (var i = 1; i < rows.length; i++) {
        var r = rows[i];
        if (!r || !r.length) continue;
        var obj = {};
        for (var j = 0; j < headers.length; j++) {
          if (headers[j]) obj[headers[j]] = r[j];
        }
        out.push(obj);
      }
      return out;
    }
    return rows.map(function (row) {
      var obj = {};
      Object.keys(row || {}).forEach(function (k) {
        obj[cleanKey(k)] = row[k];
      });
      return obj;
    });
  }

  // ═══════════════════════════════════════════════════════════════════════
  // _parse_dataframe_to_sites
  // ═══════════════════════════════════════════════════════════════════════
  function parseDataframeToSites(inputRows, filename) {
    var rows = normalizeRowObjects(inputRows);
    if (!rows.length) {
      return { sites: [], msg: "❌ " + filename + ": No rows found." };
    }
    var cols = Object.keys(rows[0]);
    var nameCol = findColumn(cols, ["name", "project", "site", "station", "title"]);
    var latCol  = findColumn(cols, ["latitude", "lat", "y"]);
    var lonCol  = findColumn(cols, ["longitude", "lon", "long", "lng", "x"]);
    var techCol = findColumn(cols, ["technology", "tech", "type"]);
    var ownerCol = findColumn(cols, ["owner", "developer", "company"]);
    var provCol  = findColumn(cols, ["province", "region", "district"]);
    var mwCol    = findColumn(cols, ["mw", "capacity"]);

    if (!latCol || !lonCol) {
      if (cols.length >= 3) {
        nameCol = cols[0];
        latCol = cols[1];
        lonCol = cols[2];
      } else {
        return { sites: [], msg: "❌ " + filename + ": Could not detect Latitude and Longitude columns." };
      }
    }

    var sites = [];
    var seen = {};
    var duplicatesRemoved = 0;

    rows.forEach(function (row, idx) {
      var rawName = nameCol && row[nameCol] != null && String(row[nameCol]).trim() !== ""
        ? String(row[nameCol]).trim()
        : "Site " + (idx + 1);
      if (!rawName || rawName.toLowerCase() === "nan") return;

      var lat = parseFloat(row[latCol]);
      var lon = parseFloat(row[lonCol]);
      if (isNaN(lat) || isNaN(lon)) return;
      if (lat < -18.5 || lat > -8.0 || lon < 21.0 || lon > 34.5) return;

      var dedupKey = rawName.toLowerCase() + "|" + lat.toFixed(6) + "|" + lon.toFixed(6);
      if (seen[dedupKey]) {
        duplicatesRemoved++;
        return;
      }
      seen[dedupKey] = true;

      var tech = techCol && row[techCol] != null && String(row[techCol]).trim() !== ""
        ? String(row[techCol]).trim()
        : inferTechnology(rawName);
      if (!TECH_COLORS[tech]) tech = inferTechnology(rawName);
      if (!TECH_COLORS[tech]) tech = "Other";

      var owner = ownerCol && row[ownerCol] != null && String(row[ownerCol]).trim() !== ""
        ? String(row[ownerCol]).trim()
        : "Not supplied";
      var province = provCol && row[provCol] != null && String(row[provCol]).trim() !== ""
        ? String(row[provCol]).trim()
        : "Not supplied";

      var mwVal = null;
      if (mwCol && row[mwCol] != null && row[mwCol] !== "") {
        var m = parseFloat(row[mwCol]);
        if (!isNaN(m)) mwVal = m;
      }

      sites.push({
        id: "registered-" + (sites.length + 1),
        name: rawName,
        owner: owner,
        type: tech,
        mw: mwVal,
        province: province,
        lat: lat,
        lon: lon,
        status: "Registered",
        source: "File (" + filename + ")"
      });
    });

    var statusMsg = "✅ Loaded " + sites.length + " sites from " + filename +
      " (" + duplicatesRemoved + " duplicates removed).";
    return { sites: sites, msg: statusMsg };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // parse_uploaded_spreadsheet
  // Mirrors the Python signature: `contents` is a Data-URL string
  // ("data:...;base64,...."). Returns { sites, msg }.
  // ═══════════════════════════════════════════════════════════════════════
  function parseUploadedSpreadsheet(contents, filename) {
    var commaIdx = contents.indexOf(",");
    var contentString = commaIdx >= 0 ? contents.slice(commaIdx + 1) : contents;
    var decoded = atob(contentString);
    var bytes = new Uint8Array(decoded.length);
    for (var i = 0; i < decoded.length; i++) {
      bytes[i] = decoded.charCodeAt(i);
    }
    var rows;
    if (filename.toLowerCase().slice(-4) === ".csv") {
      var text = new TextDecoder("utf-8").decode(bytes);
      rows = Papa.parse(text, { header: true, skipEmptyLines: true }).data;
    } else {
      var wb = XLSX.read(bytes, { type: "array" });
      var ws = wb.Sheets[wb.SheetNames[0]];
      rows = XLSX.utils.sheet_to_json(ws, { defval: null });
    }
    return parseDataframeToSites(rows, filename);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // load_default_coordinates
  // ═══════════════════════════════════════════════════════════════════════
  function loadDefaultCoordinates() {
    return new Promise(function (resolve) {
      var idx = 0;

      function tryNext() {
        if (idx >= DEFAULT_COORD_FILES.length) {
          resolve({ sites: [], msg: "" });
          return;
        }
        var fname = DEFAULT_COORD_FILES[idx++];
        var url = "data/" + fname;
        var isCsv = fname.toLowerCase().slice(-4) === ".csv";

        if (isCsv && typeof Papa === "undefined") return tryNext();
        if (!isCsv && typeof XLSX === "undefined") return tryNext();

        fetch(url, { cache: "no-cache" })
          .then(function (r) {
            if (!r.ok) throw new Error("HTTP " + r.status);
            return isCsv ? r.text() : r.arrayBuffer();
          })
          .then(function (payload) {
            var rows;
            if (isCsv) {
              rows = Papa.parse(payload, { header: true, skipEmptyLines: true }).data;
            } else {
              var wb = XLSX.read(new Uint8Array(payload), { type: "array" });
              var ws = wb.Sheets[wb.SheetNames[0]];
              rows = XLSX.utils.sheet_to_json(ws, { defval: null });
            }
            var result = parseDataframeToSites(rows, fname);
            if (result.sites && result.sites.length > 0) {
              resolve(result);
            } else {
              tryNext();
            }
          })
          .catch(function () { tryNext(); });
      }
      tryNext();
    });
  }

  // Initial state populated asynchronously at module load.
  var INITIAL_COORDINATE_SITES = [];
  var INITIAL_COORD_STATUS = "";

  if (window.ZAMBIA_AUTOLOAD && window.ZAMBIA_AUTOLOAD.coordinatesRows &&
      window.ZAMBIA_AUTOLOAD.coordinatesRows.length > 0) {
    var _parsedSync = parseDataframeToSites(
      window.ZAMBIA_AUTOLOAD.coordinatesRows,
      "power_plants_coordinates.xlsx"
    );
    if (_parsedSync.sites.length > 0) {
      INITIAL_COORDINATE_SITES = _parsedSync.sites;
      INITIAL_COORD_STATUS = _parsedSync.msg;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Register auto-loader (so Overview reads the register even if the
  // Power Plants tab hasn't been opened yet).
  // ═══════════════════════════════════════════════════════════════════════
  function tableToObjectsSimple(table) {
    if (!table || !table.length) return [];
    var headerIdx = 0;
    var nameHints = ["name", "plant", "project", "site", "station", "title"];
    var capHints = ["capacity", "mw", "cap"];
    for (var r = 0; r < Math.min(table.length, 10); r++) {
      var row = table[r];
      if (!row || row.length < 2) continue;
      var hasName = false, hasCap = false;
      for (var c = 0; c < row.length; c++) {
        var cell = String(row[c] == null ? "" : row[c]).trim().toLowerCase();
        if (!hasName && nameHints.some(function (h) { return cell.indexOf(h) !== -1; })) hasName = true;
        if (!hasCap && capHints.some(function (h) { return cell.indexOf(h) !== -1; })) hasCap = true;
      }
      if (hasName && hasCap) { headerIdx = r; break; }
    }
    var headers = (table[headerIdx] || []).map(function (h) {
      return String(h == null ? "" : h).trim();
    });
    var objs = [];
    for (var i = headerIdx + 1; i < table.length; i++) {
      var rd = table[i];
      if (!rd || !rd.length) continue;
      var obj = {};
      for (var j = 0; j < headers.length; j++) {
        if (headers[j]) obj[headers[j]] = rd[j];
      }
      objs.push(obj);
    }
    return objs;
  }

  function loadRegisterFromFiles(state) {
    if (state._overviewRegisterPromise) return state._overviewRegisterPromise;

    var idx = 0;

    function tryNext() {
      if (idx >= REGISTER_FILE_CANDIDATES.length) return Promise.resolve(null);
      var c = REGISTER_FILE_CANDIDATES[idx++];

      if (c.isCsv && typeof Papa === "undefined") return tryNext();
      if (!c.isCsv && typeof XLSX === "undefined") return tryNext();
      if (typeof fetch !== "function") return Promise.resolve(null);

      return fetch(c.url, { cache: "no-cache" })
        .then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return c.isCsv ? r.text() : r.arrayBuffer();
        })
        .then(function (payload) {
          var rows;
          if (c.isCsv) {
            var table = Papa.parse(payload, { header: false, skipEmptyLines: true }).data;
            rows = tableToObjectsSimple(table);
          } else {
            var wb = XLSX.read(new Uint8Array(payload), { type: "array" });
            var ws = wb.Sheets[wb.SheetNames[0]];
            var table = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
            rows = tableToObjectsSimple(table);
          }
          if (!rows || !rows.length) throw new Error("Empty register");
          return rows;
        })
        .catch(function () { return tryNext(); });
    }

    var promise = tryNext().then(function (rows) {
      state._overviewRegisterPromise = null;
      if (rows && rows.length) {
        state.powerPlantsDf = rows;
        state._powerPlantsLoadError = null;
        return rows;
      }
      return null;
    });

    state._overviewRegisterPromise = promise;
    return promise;
  }

  // ═══════════════════════════════════════════════════════════════════════
  // build_stations_map_figure
  // ═══════════════════════════════════════════════════════════════════════
  function buildStationsMapFigure(registeredSites) {
    var registered = registeredSites || [];
    var traces = [];

    Object.keys(TECH_COLORS).forEach(function (technology) {
      var subset = registered.filter(function (item) { return item.type === technology; });
      if (!subset.length) return;
      traces.push({
        type: "scattermap",
        lat: subset.map(function (item) { return item.lat; }),
        lon: subset.map(function (item) { return item.lon; }),
        mode: "markers",
        name: technology + " · registered (" + subset.length + ")",
        marker: {
          size: REGISTERED_MARKER_SIZE,
          color: TECH_COLORS[technology],
          symbol: "triangle",
          opacity: REGISTERED_MARKER_OPACITY
        },
        customdata: subset.map(function (item) {
          return [
            item.name,
            item.type,
            item.status,
            item.owner,
            item.province,
            item.mw != null ? item.mw : "—",
            item.source,
            item.id
          ];
        }),
        hovertemplate:
          "%{customdata[0]}<br>" +
          "Technology: %{customdata[1]}<br>" +
          "Status: Registered<br>" +
          "Coordinates: %{lat:.4f}, %{lon:.4f}" +
          "<extra>Registered site</extra>"
      });
    });

    Object.keys(TECH_COLORS).forEach(function (technology) {
      var subset = DETAILED_STATIONS.filter(function (item) { return item.type === technology; });
      if (!subset.length) return;
      traces.push({
        type: "scattermap",
        lat: subset.map(function (item) { return item.lat; }),
        lon: subset.map(function (item) { return item.lon; }),
        mode: "markers",
        name: technology + " (" + subset.length + ")",
        marker: {
          size: DETAILED_MARKER_SIZE,
          color: TECH_COLORS[technology],
          symbol: "triangle",
          opacity: 0.98
        },
        customdata: subset.map(function (item) {
          return [
            item.name,
            item.type,
            item.status,
            item.owner,
            item.province,
            item.mw,
            item.source,
            item.id
          ];
        }),
        hovertemplate:
          "%{customdata[0]}<br>" +
          "Technology: %{customdata[1]}<br>" +
          "Capacity: %{customdata[5]:,.1f} MW<br>" +
          "Province: %{customdata[4]}<br>" +
          "Status: %{customdata[2]}" +
          "<extra></extra>"
      });
    });

    return {
      data: traces,
      layout: {
        map: {
          style: "carto-voyager",
          center: MAP_CENTER,
          zoom: MAP_ZOOM
        },
        dragmode: false,
        clickmode: "event",
        margin: { l: 0, r: 0, t: 0, b: 0 },
        legend: {
          title: { text: "Technology", font: { size: 11 } },
          orientation: "v",
          x: 0.01,
          y: 0.99,
          bgcolor: "rgba(255,255,255,0.92)",
          bordercolor: "#cbd5e1",
          borderwidth: 1,
          font: { size: 10 }
        },
        uirevision: "overview-power-map",
        paper_bgcolor: "#ffffff",
        font: { family: "Segoe UI, Arial, sans-serif", color: "#0f172a" }
      }
    };
  }

  // ═══════════════════════════════════════════════════════════════════════
  // build_detail_sidebar
  // ═══════════════════════════════════════════════════════════════════════
  function buildDetailSidebar(clickData) {
    if (!clickData || !clickData.points || !clickData.points.length) {
      return "<div>" +
        "<div style=\"font-size:10px;font-weight:700;letter-spacing:1.2px;color:#2563eb;\">SELECT A MAP MARKER</div>" +
        "<h4 style=\"margin:6px 0 8px 0;color:#0f172a;font-size:16px;\">Asset details</h4>" +
        "<p style=\"font-size:12px;color:#64748b;line-height:1.5;margin:0;\">Click any triangle marker on the map to inspect the power station or registered site. Use 'Load Coordinates' above to replace with your own Excel (.xlsx) or CSV file anytime.</p>" +
        "</div>";
    }

    var point = clickData.points[0];
    var custom = point.customdata || [];
    if (custom.length < 8) {
      return "<div style=\"font-size:12px;color:#64748b;\">No additional details available.</div>";
    }

    var name = custom[0];
    var technology = custom[1];
    var status = custom[2];
    var owner = custom[3];
    var province = custom[4];
    var capacity = custom[5];
    var source = custom[6];

    var isRegistered = status === "Registered";
    var techColor = TECH_COLORS[technology] || "#2563eb";

    var capDisplay = (capacity === null || capacity === undefined || capacity === "—")
      ? "Not supplied"
      : Number(capacity).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " MW";

    var rows = [
      ["Technology", technology + (isRegistered ? " (inferred)" : "")],
      ["Status", status],
      ["Owner / Developer", owner],
      ["Province", province],
      ["Capacity", capDisplay],
      ["Coordinates", Number(point.lat || 0).toFixed(5) + ", " + Number(point.lon || 0).toFixed(5)],
      ["Dataset", source]
    ];

    var detailItemsHtml = rows.map(function (r) {
      return "<div style=\"margin-top:8px;\">" +
        "<div style=\"font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.4px;\">" + r[0] + "</div>" +
        "<div style=\"font-size:12px;color:#0f172a;margin-top:1px;word-break:break-word;\">" + r[1] + "</div>" +
        "</div>";
    }).join("");

    return "<div>" +
      "<div style=\"font-size:10px;font-weight:700;letter-spacing:1.2px;color:#2563eb;\">" +
        (isRegistered ? "REGISTERED SITE" : "GENERATION STATION") +
      "</div>" +
      "<h4 style=\"margin:4px 0 8px 0;color:#0f172a;font-size:15px;line-height:1.3;\">" + name + "</h4>" +
      "<div style=\"display:flex;flex-wrap:wrap;gap:6px;margin-bottom:8px;\">" +
        "<span style=\"background-color:" + techColor + ";color:#ffffff;padding:3px 8px;border-radius:99px;font-size:10px;font-weight:700;\">" + technology + "</span>" +
        "<span style=\"background-color:#f1f5f9;color:#334155;padding:3px 8px;border-radius:99px;font-size:10px;font-weight:700;\">" + status + "</span>" +
      "</div>" +
      "<hr style=\"border:none;border-top:1px solid #e2e8f0;margin:8px 0;\">" +
      detailItemsHtml +
      "</div>";
  }

  // ═══════════════════════════════════════════════════════════════════════
  // _kpi_card
  // ═══════════════════════════════════════════════════════════════════════
  function kpiCard(title, value, subtitle) {
    return "<div style=\"" + KPI_CARD_STYLE + "\">" +
      "<div style=\"color:#64748b;font-size:10px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;\">" + title + "</div>" +
      "<div style=\"margin:6px 0 4px 0;color:#0f172a;font-size:22px;font-weight:700;line-height:1.15;\">" + value + "</div>" +
      "<div style=\"color:#64748b;font-size:11px;\">" + subtitle + "</div>" +
      "</div>";
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Triangle SDF sprite
  // ═══════════════════════════════════════════════════════════════════════
  function makeTriangleSDF(size) {
    var w = size, h = size;
    var data = new Uint8Array(w * h * 4);
    var pad = 1.5;
    var ax = w / 2, ay = pad;
    var bx = w - pad, by = h - pad;
    var cx = pad, cy = h - pad;

    function distToSeg(px, py, x1, y1, x2, y2) {
      var dx = x2 - x1, dy = y2 - y1;
      var len2 = dx * dx + dy * dy;
      var t = len2 === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      var rx = px - (x1 + t * dx), ry = py - (y1 + t * dy);
      return Math.sqrt(rx * rx + ry * ry);
    }
    function edgeSign(px, py, x1, y1, x2, y2) {
      return (px - x2) * (y1 - y2) - (x1 - x2) * (py - y2);
    }

    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var px = x + 0.5, py = y + 0.5;
        var d1 = distToSeg(px, py, ax, ay, bx, by);
        var d2 = distToSeg(px, py, bx, by, cx, cy);
        var d3 = distToSeg(px, py, cx, cy, ax, ay);
        var minD = Math.min(d1, d2, d3);
        var s1 = edgeSign(px, py, ax, ay, bx, by);
        var s2 = edgeSign(px, py, bx, by, cx, cy);
        var s3 = edgeSign(px, py, cx, cy, ax, ay);
        var inside = (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
        var dist = inside ? minD : -minD;
        var alpha = Math.round(192 + dist * 24);
        alpha = Math.max(0, Math.min(255, alpha));
        var i = (y * w + x) * 4;
        data[i] = 255;
        data[i + 1] = 255;
        data[i + 2] = 255;
        data[i + 3] = alpha;
      }
    }
    return { width: w, height: h, data: data };
  }

  function findMapLibre(gd) {
    if (!gd || !gd._fullLayout) return null;
    var fl = gd._fullLayout;
    var tries = [];
    if (fl.map) {
      if (fl.map._subplot) tries.push(fl.map._subplot._map, fl.map._subplot.map);
      tries.push(fl.map._map, fl.map.map);
    }
    if (fl.mapbox) {
      if (fl.mapbox._subplot) tries.push(fl.mapbox._subplot._map, fl.mapbox._subplot.map);
      tries.push(fl.mapbox._map, fl.mapbox.map);
    }
    for (var i = 0; i < tries.length; i++) {
      var m = tries[i];
      if (m && typeof m.on === "function" && typeof m.addImage === "function") return m;
    }
    return null;
  }

  function attachTriangleSprites(mapDiv) {
    if (!mapDiv) return;

    function tryAttach() {
      var m = findMapLibre(mapDiv);
      if (!m) return false;
      if (m.__triangleFixAttached) return true;
      m.__triangleFixAttached = true;

      m.on("styleimagemissing", function (e) {
        var id = e && e.id;
        if (!id || id.indexOf("triangle") === -1) return;
        var match = /(\d+)$/.exec(id);
        var size = match ? parseInt(match[1], 10) : 15;
        if (size < 8) size = 8;
        if (size > 64) size = 64;
        try {
          if (!m.hasImage(id)) m.addImage(id, makeTriangleSDF(size), { sdf: true });
        } catch (err) {}
      });

      ["triangle-8", "triangle-9", "triangle-13", "triangle-15", "triangle-17"].forEach(function (id) {
        try {
          if (!m.hasImage(id)) {
            var sz = parseInt(id.split("-")[1], 10) || 15;
            m.addImage(id, makeTriangleSDF(sz), { sdf: true });
          }
        } catch (err) {}
      });

      try {
        var style = m.getStyle();
        if (style && style.layers) {
          style.layers.forEach(function (layer) {
            if (layer.type === "symbol") {
              m.setLayoutProperty(layer.id, "icon-allow-overlap", true);
              m.setLayoutProperty(layer.id, "icon-ignore-placement", true);
            }
          });
        }
      } catch (err) {}

      try { m.triggerRepaint(); } catch (err) {}
      return true;
    }

    if (!tryAttach()) {
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        if (tryAttach() || tries > 60) clearInterval(timer);
      }, 50);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // setupMapInteraction
  // ═══════════════════════════════════════════════════════════════════════
  function setupMapInteraction(mapDiv) {
    if (!mapDiv) return;

    function trySetup() {
      var m = findMapLibre(mapDiv);
      if (!m) return false;

      ["dragPan", "scrollZoom", "touchZoomRotate", "doubleClickZoom", "keyboard"]
        .forEach(function (h) {
          try {
            if (m[h] && typeof m[h].enable === "function") m[h].enable();
          } catch (err) {}
        });

      try {
        if (m.dragRotate && typeof m.dragRotate.disable === "function") {
          m.dragRotate.disable();
        }
      } catch (err) {}

      try {
        var canvas = m.getCanvas && m.getCanvas();
        if (canvas) canvas.style.pointerEvents = "auto";
      } catch (err) {}

      try {
        mapDiv.querySelectorAll(".main-svg").forEach(function (el) {
          el.style.pointerEvents = "none";
        });
      } catch (err) {}

      try {
        var enabled = (m.dragPan && m.dragPan.isEnabled && m.dragPan.isEnabled()) ? "YES" : "NO";
        console.log("[overview-map] MapLibre found, dragPan enabled:", enabled);
      } catch (err) {}

      return true;
    }

    if (!trySetup()) {
      var tries = 0;
      var timer = setInterval(function () {
        tries++;
        if (trySetup() || tries > 60) clearInterval(timer);
      }, 100);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // handle_overview_upload   (callback equivalent)
  // ═══════════════════════════════════════════════════════════════════════
  function handleOverviewUpload(contents, filename) {
    if (!contents || !filename) return null;
    return parseUploadedSpreadsheet(contents, filename);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // update_overview_map      (callback equivalent)
  // ═══════════════════════════════════════════════════════════════════════
  function updateOverviewMap(mapDiv, uploadedSites) {
    if (!mapDiv || typeof Plotly === "undefined") return;
    var fig = buildStationsMapFigure(uploadedSites || []);
    Plotly.react(mapDiv, fig.data, fig.layout, {
      displaylogo: false,
      responsive: true
    });
    attachTriangleSprites(mapDiv);
    setupMapInteraction(mapDiv);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // update_overview_station_detail (callback equivalent)
  // ═══════════════════════════════════════════════════════════════════════
  function updateOverviewStationDetail(sidebarEl, clickData) {
    if (!sidebarEl) return;
    sidebarEl.innerHTML = buildDetailSidebar(clickData);
  }

  // ═══════════════════════════════════════════════════════════════════════
  // render  (mirrors render(df) in the Python module)
  // ═══════════════════════════════════════════════════════════════════════
  function render(container, state) {
    window.ZambiaApp.State = window.ZambiaApp.State || {};
    state = state || window.ZambiaApp.State;

    // ── Registered sites: prefer state, fall back to preloaded data ──
    if (!state.registeredSites || state.registeredSites.length === 0) {
      if (INITIAL_COORDINATE_SITES.length > 0) {
        state.registeredSites = INITIAL_COORDINATE_SITES;
      }
    }

    // ── KPI numbers, read from the register ──
    var plantsDf = state.powerPlantsDf;

    if (!plantsDf || plantsDf.length === 0) {
      if (window.ZAMBIA_AUTOLOAD && window.ZAMBIA_AUTOLOAD.powerPlantsRows &&
          window.ZAMBIA_AUTOLOAD.powerPlantsRows.length > 0) {
        plantsDf = normalizeRowObjects(window.ZAMBIA_AUTOLOAD.powerPlantsRows);
        state.powerPlantsDf = plantsDf;
      }
    }

    // If still no register, fetch it asynchronously from the data folder.
    if ((!plantsDf || plantsDf.length === 0) &&
        !state._overviewRegisterLoadAttempted &&
        typeof fetch === "function") {
      state._overviewRegisterLoadAttempted = true;
      loadRegisterFromFiles(state).then(function (rows) {
        if (rows && rows.length > 0 &&
            window.ZambiaApp && window.ZambiaApp.State &&
            window.ZambiaApp.State.currentPath === "/" &&
            typeof window.ZambiaApp.renderRoute === "function") {
          window.ZambiaApp.renderRoute("/");
        }
      });
    }

    var registerEntries, registerTotalMw, hydroMw, solarMw, installedMw;

    if (plantsDf && plantsDf.length > 0) {
      var cols = Object.keys(plantsDf[0]);
      var capCol = findColumn(cols, [
        "capacity (mw)", "capacity_mw", "capacity", "mw", "installed capacity"
      ]);
      var typeCol = findColumn(cols, ["type", "technology", "tech", "fuel"]);
      var statusCol = findColumn(cols, ["status", "project status", "state", "stage"]);

      registerEntries = plantsDf.length;
      registerTotalMw = 0;
      hydroMw = 0;
      solarMw = 0;
      installedMw = 0;

      plantsDf.forEach(function (r) {
        var mw = capCol ? parseFloat(r[capCol]) : 0;
        if (isNaN(mw)) mw = 0;
        registerTotalMw += mw;

        // National installed capacity = operational entries only.
        // Entries with an empty status are treated as operational
        // (the ministry register defaults to completed plants).
        var st = statusCol && r[statusCol] != null
          ? String(r[statusCol]).trim().toLowerCase()
          : "";
        var operational =
          !st || /complete|operat|online|running|commissioned/.test(st);
        if (operational) installedMw += mw;

        var t = typeCol && r[typeCol] != null
          ? String(r[typeCol]).trim().toLowerCase()
          : "";
        if (t.indexOf("hydro") !== -1) hydroMw += mw;
        if (t.indexOf("solar") !== -1) solarMw += mw;
      });
    } else {
      registerEntries = POWER_STATIONS.length;
      registerTotalMw = POWER_STATIONS.reduce(function (s, x) { return s + (x.mw || 0); }, 0);
      hydroMw = POWER_STATIONS
        .filter(function (x) { return x.type === "Hydro"; })
        .reduce(function (s, x) { return s + (x.mw || 0); }, 0);
      solarMw = POWER_STATIONS
        .filter(function (x) { return x.type === "Solar"; })
        .reduce(function (s, x) { return s + (x.mw || 0); }, 0);
      installedMw = POWER_STATIONS
        .filter(function (x) { return x.status === "Completed"; })
        .reduce(function (s, x) { return s + (x.mw || 0); }, 0);
    }

    // If the workflow module has projects loaded (i.e. the Power Plants tab
    // has run at least once), prefer its live operational capacity so stage
    // changes and manual registrations are reflected here too.
    var workflowInstalled = null;
    try {
      var wf = window.ZambiaApp.PowerPlantWorkflow;
      if (wf && typeof wf.getProjects === "function" &&
          typeof wf.getOperationalCapacity === "function") {
        var wfProjects = wf.getProjects();
        if (wfProjects && wfProjects.length > 0) {
          workflowInstalled = wf.getOperationalCapacity();
        }
      }
    } catch (e) {}

    var installedDisplay = (workflowInstalled != null)
      ? workflowInstalled
      : installedMw;

    var initialStatusMsg = state._initialCoordStatus || INITIAL_COORD_STATUS || "";

    // ── Build container HTML ──
    container.innerHTML =
      "<div style=\"padding:0;margin:0;width:100%;box-sizing:border-box;\">" +

        // Header row (title + status + upload button)
        "<div style=\"display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;\">" +
          "<h3 style=\"margin:0;color:#0f172a;font-size:17px;font-weight:700;\">National Electricity Generation Overview</h3>" +
          "<div style=\"display:flex;align-items:center;\">" +
            "<span id=\"overview-upload-status\" style=\"font-size:11px;font-weight:600;color:#047857;margin-right:10px;\">" +
              initialStatusMsg +
            "</span>" +
            "<label for=\"overview-upload-coordinates\" style=\"height:30px;border:1px dashed #2563eb;border-radius:6px;background-color:#eff6ff;color:#1d4ed8;padding:0 12px;font-size:12px;font-weight:600;cursor:pointer;display:inline-flex;align-items:center;white-space:nowrap;\">📂 Load Coordinates (Excel / CSV)</label>" +
            "<input id=\"overview-upload-coordinates\" type=\"file\" accept=\".xlsx,.xls,.csv\" hidden>" +
          "</div>" +
        "</div>" +

        // 5-card KPI row
        "<div style=\"display:flex;gap:12px;margin-bottom:12px;\">" +
          kpiCard("NATIONAL INSTALLED CAPACITY",
            installedDisplay.toLocaleString(undefined, {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1
            }) + " MW",
            workflowInstalled != null
              ? "Operational plants (workflow)"
              : "Operational plants from register") +
          kpiCard("REGISTERED GENERATION ENTRIES", String(registerEntries), "Entries in working register") +
          kpiCard("REGISTER CAPACITY TOTAL",
            registerTotalMw.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " MW",
            "Calculated from listed entries") +
          kpiCard("HYDRO CAPACITY",
            hydroMw.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " MW",
            "Working register") +
          kpiCard("SOLAR CAPACITY",
            solarMw.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " MW",
            "Working register") +
        "</div>" +

        // Map + detail sidebar
        "<div style=\"display:flex;gap:10px;height:calc(100vh - 225px);min-height:280px;background-color:#ffffff;border-radius:8px;padding:8px;box-shadow:0 2px 6px rgba(0,0,0,0.08);box-sizing:border-box;\">" +
          "<div style=\"flex:1;min-width:0;height:100%;border-radius:6px;overflow:hidden;border:1px solid #e2e8f0;\">" +
            "<div id=\"overview-stations-map\" style=\"height:100%;width:100%;\"></div>" +
          "</div>" +
          "<div id=\"overview-station-detail\" style=\"width:290px;flex-shrink:0;height:100%;background-color:#f8fafc;border-radius:6px;border:1px solid #e2e8f0;padding:14px;overflow-y:auto;box-sizing:border-box;\">" +
            buildDetailSidebar(null) +
          "</div>" +
        "</div>" +

      "</div>";

    // ── Attach behaviours ──
    var mapDiv = document.getElementById("overview-stations-map");
    var statusEl = document.getElementById("overview-upload-status");
    var sidebarEl = document.getElementById("overview-station-detail");
    var fileInput = document.getElementById("overview-upload-coordinates");

    if (mapDiv && typeof Plotly !== "undefined") {
      var fig = buildStationsMapFigure(state.registeredSites || []);
      Plotly.newPlot(mapDiv, fig.data, fig.layout, {
        displaylogo: false,
        responsive: true
      });

      attachTriangleSprites(mapDiv);
      setupMapInteraction(mapDiv);

      mapDiv.on("plotly_afterplot", function () {
        attachTriangleSprites(mapDiv);
        setupMapInteraction(mapDiv);
      });

      mapDiv.on("plotly_click", function (data) {
        updateOverviewStationDetail(sidebarEl, data);
      });

      var resizeTimer = null;
      window.addEventListener("resize", function () {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(function () {
          if (!mapDiv || !document.body.contains(mapDiv)) return;
          var m = findMapLibre(mapDiv);
          if (m && typeof m.resize === "function") {
            try { m.resize(); } catch (err) {}
          }
        }, 150);
      });
    }

    if ((!state.registeredSites || state.registeredSites.length === 0) &&
        !state._coordsAutoloadAttempted) {
      state._coordsAutoloadAttempted = true;
      loadDefaultCoordinates().then(function (result) {
        if (result.sites && result.sites.length > 0) {
          state.registeredSites = result.sites;
          state._initialCoordStatus = result.msg;
          if (statusEl) {
            statusEl.textContent = result.msg;
            statusEl.style.color = "#047857";
          }
          if (mapDiv) updateOverviewMap(mapDiv, result.sites);
        } else {
          if (statusEl) {
            statusEl.textContent =
              location.protocol === "file:"
                ? "Run via start.bat (http://localhost:8000) or GitHub Pages for auto-load."
                : "❌ Could not auto-load coordinates.";
            statusEl.style.color = location.protocol === "file:" ? "#b45309" : "#dc2626";
          }
        }
      });
    }

    if (fileInput) {
      fileInput.addEventListener("change", function (e) {
        var file = e.target.files && e.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function (ev) {
          var result = handleOverviewUpload(ev.target.result, file.name);
          if (!result) return;
          state.registeredSites = result.sites;
          state._initialCoordStatus = result.msg;
          if (statusEl) {
            statusEl.textContent = result.msg;
            statusEl.style.color = "#047857";
          }
          if (mapDiv) updateOverviewMap(mapDiv, result.sites);
        };
        reader.readAsDataURL(file);
        e.target.value = "";
      });
    }
  }

  // ═══════════════════════════════════════════════════════════════════════
  // Export
  // ═══════════════════════════════════════════════════════════════════════
  window.ZambiaApp.Tabs.overview = {
    render: function (container, state) {
      return render(container, state);
    },
    buildBarFigure: buildBarFigure,
    buildStationsMapFigure: buildStationsMapFigure,
    buildDetailSidebar: buildDetailSidebar,
    inferTechnology: inferTechnology,
    parseDataframeToSites: parseDataframeToSites,
    parseUploadedSpreadsheet: parseUploadedSpreadsheet,
    loadDefaultCoordinates: loadDefaultCoordinates,
    handleOverviewUpload: handleOverviewUpload,
    updateOverviewMap: updateOverviewMap,
    updateOverviewStationDetail: updateOverviewStationDetail,
    TECH_COLORS: TECH_COLORS,
    POWER_STATIONS: POWER_STATIONS,
    DETAILED_STATIONS: DETAILED_STATIONS
  };
})();