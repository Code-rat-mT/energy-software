window.ZambiaApp = window.ZambiaApp || {};
window.ZambiaApp.Tabs = window.ZambiaApp.Tabs || {};

(function () {
  var PROVINCES = [
    "Central", "Copperbelt", "Eastern", "Luapula", "Lusaka",
    "Muchinga", "Northern", "North-Western", "Southern", "Western"
  ];

  var STATUS_COLORS = {
    "Completed":          ["#065f46", "#d1fae5"],
    "Under Construction": ["#92400e", "#fef3c7"],
    "Planned":            ["#475569", "#f1f5f9"]
  };

  var TECH_COLORS = {
    "Hydro":  ["#1e40af", "#dbeafe"],
    "Solar":  ["#92400e", "#fef3c7"],
    "Coal":   ["#44403c", "#e7e5e4"],
    "HFO":    ["#7c2d12", "#fed7aa"],
    "Diesel": ["#6b21a8", "#f3e8ff"]
  };

  var PLANT_PROVINCE_MAP = {
    "Kafue Gorge": "Lusaka", "Kariba North Bank": "Southern", "Victoria Falls": "Southern",
    "Lunzua River": "Northern", "Lusiwasi": "Central", "Chishimba Falls": "Northern",
    "Musonda Falls": "Luapula", "Shiwang'andu": "Muchinga", "Lusiwasi Upper": "Central",
    "Kafue Gorge Lower Power Corporation Ltd (KGL)": "Lusaka", "KGL Mini Hydro": "Lusaka",
    "Kariba North Bank Extension (KNBE)": "Southern", "Itezhi-tezhi": "Southern",
    "Mulungushi": "Central", "Lunsemfwa": "Central", "Bangweulu": "Lusaka", "Ngonye": "Lusaka",
    "Kitwe Riverside": "Copperbelt", "Kitwe Itimpi I & II": "Copperbelt", "Fitula": "Copperbelt",
    "Luapula, Mansa": "Luapula", "Kasupe I": "Lusaka", "Chisamba Phase I": "Central",
    "Chisamba Phase II": "Central", "NRDC Solar": "Copperbelt", "Shangombo Off-grid": "Western",
    "Chongwe Wayleave": "Lusaka", "Namalundu Solar Park": "Lusaka", "Mailo Phase I": "Lusaka",
    "Mailo Phase II": "Lusaka", "Maamba Solar": "Southern", "Northrise Ndola": "Copperbelt",
    "Kitumba": "Central", "Nambala Mumbwa": "Central", "Lunsemfwa Solar": "Central",
    "Mphande": "Lusaka", "Eco Energy": "Lusaka", "Net Metering Portfolio": "Lusaka",
    "Maamba Thermal Plant": "Southern", "Dangote Thermal Plant": "Copperbelt",
    "UCF Thermal Plant": "Copperbelt", "Ndola": "Copperbelt", "Luano": "Copperbelt",
    "Bancroft": "Copperbelt", "Kankoyo": "Copperbelt", "Maclaren": "Copperbelt",
    "Shang'ombo": "Western", "Lundazi": "Eastern", "Chama": "Eastern"
  };

  /* -------- Capacity Math & Number Parser -------- */
  function parseCapacityValue(raw) {
    if (raw == null) return null;
    if (typeof raw === 'number') {
      return isFinite(raw) ? raw : null;
    }

    var str = String(raw).trim();
    if (!str) return null;

    // Strip trailing units like "MW" or commas in numbers
    str = str.replace(/mw$/i, '').replace(/,/g, '').trim();

    // Standard plain number
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(str)) {
      var n = parseFloat(str);
      return isFinite(n) ? n : null;
    }

    // Mathematical expressions like "2x135", "2 x 135", "2*135", "100 + 50"
    var normalized = str.replace(/[xX×]/g, '*');
    if (/^[\d\s.+\-*/()]+$/.test(normalized) && /\d/.test(normalized)) {
      try {
        var result = Function('"use strict"; return (' + normalized + ');')();
        if (typeof result === 'number' && isFinite(result)) {
          return result;
        }
      } catch (e) {
        return null;
      }
    }

    // Non-numeric text (e.g., "TBD", "N/A") -> skip
    return null;
  }

  /* -------- Column detection -------- */
  function cleanKey(k) {
    return String(k == null ? '' : k).replace(/^\ufeff/, '').trim().toLowerCase();
  }

  function findColumn(columns, candidates) {
    var lowerMap = {};
    columns.forEach(function (c) { lowerMap[cleanKey(c)] = c; });
    for (var i = 0; i < candidates.length; i++) {
      if (lowerMap[candidates[i]]) return lowerMap[candidates[i]];
    }
    for (var key in lowerMap) {
      for (var j = 0; j < candidates.length; j++) {
        if (key.indexOf(candidates[j]) !== -1) return lowerMap[key];
      }
    }
    return null;
  }

  function tableToObjects(table) {
    if (!table || !table.length) return [];
    var headerIdx = 0;
    var nameHints = ['name', 'plant', 'project', 'site', 'station', 'title'];
    var capHints  = ['capacity', 'mw', 'cap'];
    for (var r = 0; r < Math.min(table.length, 10); r++) {
      var row = table[r];
      if (!row || row.length < 2) continue;
      var hasName = false, hasCap = false;
      for (var c = 0; c < row.length; c++) {
        var cell = cleanKey(row[c]);
        if (!hasName && nameHints.some(function (h) { return cell.indexOf(h) !== -1; })) hasName = true;
        if (!hasCap  && capHints.some(function (h) { return cell.indexOf(h) !== -1; })) hasCap = true;
      }
      if (hasName && hasCap) { headerIdx = r; break; }
    }
    var headers = (table[headerIdx] || []).map(function (h) { return String(h == null ? '' : h).trim(); });
    var objs = [];
    for (var i = headerIdx + 1; i < table.length; i++) {
      var r = table[i];
      if (!r || !r.length) continue;
      var obj = {};
      for (var j = 0; j < headers.length; j++) {
        if (headers[j]) obj[headers[j]] = r[j];
      }
      objs.push(obj);
    }
    return objs;
  }

  function ensureObjectRows(rows) {
    if (!rows || !rows.length) return [];
    if (typeof rows[0] === 'object' && !Array.isArray(rows[0])) return rows;
    return tableToObjects(rows);
  }

  function inferTypeFromName(name) {
    var n = String(name).toLowerCase();
    if (/(hydro|hydroelectric|hep|falls|dam)/.test(n)) return "Hydro";
    if (/(solar|pv|csp)/.test(n)) return "Solar";
    if (/(coal|thermal)/.test(n)) return "Coal";
    if (/(diesel)/.test(n)) return "Diesel";
    if (/(hfo|heavy fuel)/.test(n)) return "HFO";
    return "Other";
  }

  function inferProvinceFromName(name) {
    if (PLANT_PROVINCE_MAP[name]) return PLANT_PROVINCE_MAP[name];
    var lower = name.toLowerCase();
    for (var key in PLANT_PROVINCE_MAP) {
      if (key.toLowerCase() === lower) return PLANT_PROVINCE_MAP[key];
    }
    return "Not supplied";
  }

  function normalizeStatus(raw) {
    var s = String(raw || "").toLowerCase();
    if (/under|construct|building/.test(s)) return "Under Construction";
    if (/plan|propos|future|feasib/.test(s)) return "Planned";
    if (/complete|operat|online|running/.test(s)) return "Completed";
    return "Completed";
  }

  function normalizeType(raw, name) {
    var t = String(raw || "").trim();
    if (TECH_COLORS[t]) return t;
    for (var k in TECH_COLORS) {
      if (k.toLowerCase() === t.toLowerCase()) return k;
    }
    var inferred = inferTypeFromName(name);
    return TECH_COLORS[inferred] ? inferred : "Other";
  }

  /* -------- parse_power_plants equivalent -------- */
  function parsePowerPlants(rawInput) {
    var rawRows = ensureObjectRows(rawInput);
    if (!rawRows.length) return null;
    var keys = Object.keys(rawRows[0]);

    var nameCol = findColumn(keys, ["plant name", "project name", "plant", "name", "project", "site", "station", "title"]);
    var capCol  = findColumn(keys, ["installed capacity (mw)", "capacity (mw)", "capacity_mw", "capacity", "mw", "installed capacity"]);
    var typeCol = findColumn(keys, ["type", "technology", "tech", "fuel"]);
    var ownCol  = findColumn(keys, ["project developer name", "owner", "developer", "company", "operator"]);
    var provCol = findColumn(keys, ["province", "region", "location"]);
    var distCol = findColumn(keys, ["district"]);
    var statCol = findColumn(keys, ["project status", "status", "state", "stage"]);

    if (!nameCol || !capCol) {
      console.warn('[power_plants] Missing name/capacity columns. Keys found:', keys);
      return null;
    }

    var out = [];
    rawRows.forEach(function (row) {
      var name = String(row[nameCol] != null ? row[nameCol] : "").trim();
      if (!name) return;

      var capVal = parseCapacityValue(row[capCol]);
      if (capVal === null) return;

      var type = normalizeType(typeCol && row[typeCol] ? row[typeCol] : "", name);

      var province = provCol && row[provCol] ? String(row[provCol]).trim() : "";
      if (!province || province === "Not supplied" || province.toLowerCase() === "nan") {
        province = inferProvinceFromName(name);
      }

      var district = distCol && row[distCol] ? String(row[distCol]).trim() : "";
      var rawStatus = statCol && row[statCol] ? String(row[statCol]).trim() : "";
      var status = rawStatus ? normalizeStatus(rawStatus) : "Completed";

      out.push({
        "Plant Name": name,
        "Owner": ownCol && row[ownCol] ? String(row[ownCol]).trim() : "—",
        "Type": type,
        "Capacity (MW)": capVal,
        "Province": province,
        "District": district,
        "Status": status,
        "Raw Status": rawStatus
      });
    });

    if (!out.length) {
      console.warn('[power_plants] Parsed 0 plants. Sample row:', rawRows[0]);
      return null;
    }
    return out;
  }

  /* -------- Parse pipeline Excel (Feasibility or Under Construction) -------- */
  function parsePipelineSheet(rawInput, defaultStatus, defaultRawStatus) {
    var rawRows = ensureObjectRows(rawInput);
    if (!rawRows.length) return [];
    var keys = Object.keys(rawRows[0]);

    var nameCol = findColumn(keys, ["project name", "plant name", "name", "project", "title"]);
    var distCol = findColumn(keys, ["district"]);
    var provCol = findColumn(keys, ["province", "region"]);
    var devCol  = findColumn(keys, ["project developer name", "developer", "owner", "company"]);
    var capCol  = findColumn(keys, ["installed capacity (mw)", "capacity (mw)", "capacity", "mw"]);
    var statCol = findColumn(keys, ["project status", "status", "stage"]);
    var typeCol = findColumn(keys, ["type", "technology", "tech", "fuel"]);

    if (!nameCol || !capCol) {
      console.warn('[pipeline] Missing required columns. Keys:', keys);
      return [];
    }

    var out = [];
    rawRows.forEach(function (row) {
      var name = String(row[nameCol] != null ? row[nameCol] : "").trim();
      if (!name || /^total$/i.test(name)) return;

      // Evaluates math like "2x135" -> 270; skips non-numeric cells
      var capVal = parseCapacityValue(row[capCol]);
      if (capVal === null) return;

      var district = distCol && row[distCol] != null ? String(row[distCol]).trim() : "";
      var province = provCol && row[provCol] != null ? String(row[provCol]).trim() : "";
      if (!province || province.toLowerCase() === "nan") {
        province = inferProvinceFromName(name);
      }

      var developer = devCol && row[devCol] != null ? String(row[devCol]).trim() : "—";
      if (!developer || developer.toLowerCase() === "nan") developer = "—";

      var rawStatus = statCol && row[statCol] != null ? String(row[statCol]).trim() : defaultRawStatus;
      var type = normalizeType(typeCol && row[typeCol] ? row[typeCol] : "", name);

      out.push({
        "Plant Name": name,
        "District": district,
        "Province": province,
        "Owner": developer,
        "Type": type,
        "Capacity (MW)": capVal,
        "Raw Capacity": String(row[capCol]).trim(),
        "Status": defaultStatus,
        "Project Status": rawStatus || defaultRawStatus
      });
    });

    return out;
  }

  function parseFeasibilityProjects(rawInput) {
    var out = parsePipelineSheet(rawInput, "Planned", "Feasibility Study");
    console.log('[feasibility] Parsed ' + out.length + ' feasibility projects.');
    return out;
  }

  function parseUnderConstructionProjects(rawInput) {
    var out = parsePipelineSheet(rawInput, "Under Construction", "Under Construction");
    console.log('[under_construction] Parsed ' + out.length + ' under construction projects.');
    return out;
  }

  /* -------- Helpers to get pipeline lists -------- */
  function getUnderConstructionItems(plants, state) {
    if (state && Array.isArray(state.underConstructionProjectsDf) && state.underConstructionProjectsDf.length > 0) {
      return state.underConstructionProjectsDf.slice();
    }
    return (plants || []).filter(function (p) { return p["Status"] === "Under Construction"; });
  }

  function getFeasibilityItems(plants, state) {
    if (state && Array.isArray(state.feasibilityProjectsDf) && state.feasibilityProjectsDf.length > 0) {
      return state.feasibilityProjectsDf.slice();
    }
    return (plants || []).filter(function (p) { return p["Status"] === "Planned"; });
  }

  /* -------- Chart -------- */
  function buildPowerPlantsChart(plants) {
    if (!plants || !plants.length) return { data: [], layout: {} };
    var grouped = {}, provTotals = {};
    plants.forEach(function (p) {
      var prov = p["Province"], status = p["Status"], cap = Number(p["Capacity (MW)"]) || 0;
      if (!grouped[prov]) grouped[prov] = {};
      grouped[prov][status] = (grouped[prov][status] || 0) + cap;
      provTotals[prov] = (provTotals[prov] || 0) + cap;
    });
    var provinceOrder = Object.keys(provTotals).sort(function (a, b) { return provTotals[b] - provTotals[a]; });
    var statusOrder = ["Completed", "Under Construction", "Planned"];
    var statusColors = { "Completed": "#10b981", "Under Construction": "#f59e0b", "Planned": "#94a3b8" };
    var traces = [];
    statusOrder.forEach(function (status) {
      var yValues = provinceOrder.map(function (prov) { return (grouped[prov] && grouped[prov][status]) || 0; });
      if (yValues.every(function (v) { return v === 0; })) return;
      traces.push({
        type: 'bar', name: status, x: provinceOrder, y: yValues,
        text: yValues.map(function (v) { return v > 0 ? v.toFixed(0) : ''; }),
        textposition: 'inside', textfont: { size: 10 },
        marker: { color: statusColors[status] }
      });
    });
    return {
      data: traces,
      layout: {
        barmode: 'stack',
        margin: { r: 20, t: 40, l: 45, b: 35 },
        yaxis: { title: { text: 'Capacity (MW)', font: { size: 11 } }, tickfont: { size: 10 } },
        xaxis: { title: '', tickfont: { size: 10 } },
        title: { text: 'Installed Capacity by Province & Status', x: 0.5, font: { size: 13 } },
        legend: { orientation: 'h', yanchor: 'bottom', y: 1.02, xanchor: 'right', x: 1, font: { size: 10 } }
      }
    };
  }

  /* -------- Pipeline lists -------- */
  function renderPipelineLists(plants, state) {
    var underConstruction = getUnderConstructionItems(plants, state);
    var feasibility       = getFeasibilityItems(plants, state);

    function buildList(items, emptyMsg) {
      if (!items.length) {
        return '<div style="padding:24px;color:#94a3b8;text-align:center;font-style:italic;font-size:12px;">' + emptyMsg + '</div>';
      }
      items.sort(function (a, b) { return (Number(b["Capacity (MW)"]) || 0) - (Number(a["Capacity (MW)"]) || 0); });

      var rows = items.map(function (p) {
        var tc = TECH_COLORS[p["Type"]] || ["#475569", "#f1f5f9"];
        var locText = p["District"] && p["Province"] && p["Province"] !== "Not supplied"
          ? p["District"] + ', ' + p["Province"]
          : (p["Province"] || p["District"] || '—');
        var statusText = p["Project Status"] || p["Raw Status"] || p["Status"] || '—';

        return '<tr style="border-top:1px solid #f1f5f9;">' +
          '<td style="padding:6px 8px;font-weight:500;font-size:11px;color:#0f172a;word-break:break-word;">' + p["Plant Name"] + '</td>' +
          '<td style="padding:6px 8px;font-size:10px;color:#64748b;word-break:break-word;">' + p["Owner"] + '</td>' +
          '<td style="padding:6px 8px;text-align:center;"><span style="padding:1px 5px;border-radius:3px;font-size:9px;background:' + tc[1] + ';color:' + tc[0] + ';font-weight:600;white-space:nowrap;">' + p["Type"] + '</span></td>' +
          '<td style="padding:6px 8px;text-align:right;font-size:11px;color:#0f172a;white-space:nowrap;">' + Number(p["Capacity (MW)"]).toFixed(1) + '</td>' +
          '<td style="padding:6px 8px;font-size:10px;color:#64748b;">' + locText + '</td>' +
          '<td style="padding:6px 8px;font-size:10px;color:#475569;"><span style="padding:1px 5px;border-radius:3px;font-size:9px;background:#f1f5f9;color:#334155;font-weight:500;">' + statusText + '</span></td>' +
          '</tr>';
      }).join('');

      return '<table style="width:100%;border-collapse:collapse;">' +
        '<thead><tr>' +
        '<th style="padding:6px 8px;text-align:left;font-size:10px;color:#64748b;font-weight:600;border-bottom:1px solid #e2e8f0;">Project</th>' +
        '<th style="padding:6px 8px;text-align:left;font-size:10px;color:#64748b;font-weight:600;border-bottom:1px solid #e2e8f0;">Developer</th>' +
        '<th style="padding:6px 8px;text-align:center;font-size:10px;color:#64748b;font-weight:600;border-bottom:1px solid #e2e8f0;">Tech</th>' +
        '<th style="padding:6px 8px;text-align:right;font-size:10px;color:#64748b;font-weight:600;border-bottom:1px solid #e2e8f0;">MW</th>' +
        '<th style="padding:6px 8px;text-align:left;font-size:10px;color:#64748b;font-weight:600;border-bottom:1px solid #e2e8f0;">Location</th>' +
        '<th style="padding:6px 8px;text-align:left;font-size:10px;color:#64748b;font-weight:600;border-bottom:1px solid #e2e8f0;">Status</th>' +
        '</tr></thead><tbody>' + rows + '</tbody></table>';
    }

    function buildColumn(title, subtitle, items, headerColor, emptyMsg, totalFooterLabel) {
      var total = items.reduce(function (s, p) { return s + (Number(p["Capacity (MW)"]) || 0); }, 0);
      return '<div style="flex:1;min-width:0;background:#fff;border:1px solid #e2e8f0;border-radius:6px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.05);">' +
        '<div style="padding:10px 12px;border-bottom:1px solid #e2e8f0;background:' + headerColor + ';">' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
            '<span style="font-weight:600;color:white;font-size:13px;">' + title + '</span>' +
            '<span style="font-weight:600;color:white;font-size:11px;white-space:nowrap;">' + items.length + ' projects · ' + total.toFixed(1) + ' MW</span>' +
          '</div>' +
          '<div style="font-size:10px;color:rgba(255,255,255,0.9);margin-top:2px;">' + subtitle + '</div>' +
        '</div>' +
        '<div style="max-height:380px;overflow-y:auto;">' + buildList(items, emptyMsg) + '</div>' +
        '<div style="padding:8px 12px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:11px;font-weight:600;color:#0f172a;">' +
          '<span>' + totalFooterLabel + '</span>' +
          '<span>' + total.toFixed(1) + ' MW</span>' +
        '</div>' +
      '</div>';
    }

    return '<div style="display:flex;gap:12px;align-items:flex-start;flex-wrap:wrap;">' +
      buildColumn('Under Construction', 'Active builds (pipeline_projects_underconstruction.xlsx)', underConstruction, '#f59e0b', 'No plants under construction', 'Total Under Construction Capacity') +
      buildColumn('Feasibility Studies', 'Pipeline projects under study (pipeline_projects_fsbly.xlsx)', feasibility, '#64748b', 'No feasibility studies recorded', 'Total Potential Capacity') +
    '</div>';
  }

  /* -------- UI builders -------- */
  function buildUploadCard(prominent) {
    var h = prominent ? 140 : 52;
    return '<div id="power-upload-card" data-prominent="' + (prominent ? '1' : '0') + '" ' +
      'style="width:100%;height:' + h + 'px;border:2px dashed #94a3b8;border-radius:6px;' +
      'background:#f8fafc;cursor:pointer;display:flex;align-items:center;justify-content:center;">' +
      '<div style="font-size:13px;color:#334155;">📁 Drag &amp; Drop or ' +
      '<span style="color:#0066cc;font-weight:600;cursor:pointer;">Select CSV / XLSX</span></div></div>';
  }

  function buildOpenMapButton() {
    return '<button id="open-map-btn" style="background:#0066cc;color:white;font-weight:600;' +
      'font-size:12px;padding:8px 14px;border:none;border-radius:6px;cursor:pointer;' +
      'white-space:nowrap;margin-right:12px;">🗺️ Map + Details</button>';
  }

  function totalCapacityKpiCard(completedCap, completedCount, completedProvCount, showingPipeline) {
    var hint = showingPipeline ? 'Click to view chart ←' : 'Chart displayed';
    var borderColor = '#0066cc';
    return '<div id="total-capacity-kpi-card" style="background:#fff;border-radius:8px;padding:8px 12px;box-shadow:0 2px 6px rgba(0,0,0,0.08);flex:1;text-align:center;border-top:4px solid ' + borderColor + ';cursor:pointer;">' +
      '<div style="color:#64748b;font-size:11px;">Total Installed Capacity</div>' +
      '<div style="margin:2px 0;color:#0f172a;font-size:19px;font-weight:600;">' + completedCap.toFixed(1) + ' MW</div>' +
      '<div style="color:#64748b;font-size:10px;">' + completedCount + ' operational plants across ' + completedProvCount + ' provinces</div>' +
      '<div style="color:#0066cc;font-size:10px;margin-top:3px;font-weight:600;">' + hint + '</div>' +
    '</div>';
  }

  function pipelineKpiCard(plants, state, showingPipeline) {
    var uc = getUnderConstructionItems(plants, state);
    var fs = getFeasibilityItems(plants, state);
    var ucCap = uc.reduce(function (s, p) { return s + (Number(p["Capacity (MW)"]) || 0); }, 0);
    var fsCap = fs.reduce(function (s, p) { return s + (Number(p["Capacity (MW)"]) || 0); }, 0);
    var totalCap = ucCap + fsCap;
    var hint = showingPipeline ? 'Click to return to chart ←' : 'Click to view pipeline lists →';
    var borderColor = showingPipeline ? '#0066cc' : '#f59e0b';
    return '<div id="pipeline-kpi-card" style="background:#fff;border-radius:8px;padding:8px 12px;box-shadow:0 2px 6px rgba(0,0,0,0.08);flex:1;text-align:center;border-top:4px solid ' + borderColor + ';cursor:pointer;">' +
      '<div style="color:#64748b;font-size:11px;">Pipeline Projects</div>' +
      '<div style="margin:2px 0;color:#f59e0b;font-size:19px;font-weight:600;">' + totalCap.toFixed(1) + ' MW</div>' +
      '<div style="color:#64748b;font-size:10px;">' + uc.length + ' under construction (' + ucCap.toFixed(1) + ' MW) · ' + fs.length + ' feasibility (' + fsCap.toFixed(1) + ' MW)</div>' +
      '<div style="color:#0066cc;font-size:10px;margin-top:3px;font-weight:600;">' + hint + '</div>' +
    '</div>';
  }

  /* -------- Auto-load Under Construction Excel -------- */
  function autoLoadUnderConstruction(state) {
    if (state._underConstructionAutoloadAttempted) return;
    state._underConstructionAutoloadAttempted = true;

    if (window.ZAMBIA_AUTOLOAD && window.ZAMBIA_AUTOLOAD.underConstructionRows && window.ZAMBIA_AUTOLOAD.underConstructionRows.length > 0) {
      state.underConstructionProjectsDf = parseUnderConstructionProjects(window.ZAMBIA_AUTOLOAD.underConstructionRows);
      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
      return;
    }

    if (typeof XLSX === 'undefined') {
      console.warn('[under_construction] SheetJS (XLSX) not loaded');
      return;
    }

    fetch('data/pipeline_projects_underconstruction.xlsx', { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .then(function (payload) {
        var wb = XLSX.read(new Uint8Array(payload), { type: 'array' });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var table = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
        var rows = tableToObjects(table);
        var parsed = parseUnderConstructionProjects(rows);
        if (parsed && parsed.length > 0) {
          state.underConstructionProjectsDf = parsed;
          window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
        }
      })
      .catch(function (err) {
        console.warn('[under_construction] Could not auto-load data/pipeline_projects_underconstruction.xlsx:', err.message);
      });
  }

  /* -------- Auto-load Feasibility Excel -------- */
  function autoLoadFeasibility(state) {
    if (state._feasibilityAutoloadAttempted) return;
    state._feasibilityAutoloadAttempted = true;

    if (window.ZAMBIA_AUTOLOAD && window.ZAMBIA_AUTOLOAD.feasibilityRows && window.ZAMBIA_AUTOLOAD.feasibilityRows.length > 0) {
      state.feasibilityProjectsDf = parseFeasibilityProjects(window.ZAMBIA_AUTOLOAD.feasibilityRows);
      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
      return;
    }

    if (typeof XLSX === 'undefined') {
      console.warn('[feasibility] SheetJS (XLSX) not loaded');
      return;
    }

    fetch('data/pipeline_projects_fsbly.xlsx', { cache: 'no-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.arrayBuffer();
      })
      .then(function (payload) {
        var wb = XLSX.read(new Uint8Array(payload), { type: 'array' });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var table = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
        var rows = tableToObjects(table);
        var parsed = parseFeasibilityProjects(rows);
        if (parsed && parsed.length > 0) {
          state.feasibilityProjectsDf = parsed;
          window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
        }
      })
      .catch(function (err) {
        console.warn('[feasibility] Could not auto-load data/pipeline_projects_fsbly.xlsx:', err.message);
      });
  }

  /* -------- Auto-load Register -------- */
  function autoLoadRegister(container, state) {
    state._powerPlantsAutoloadAttempted = true;
    autoLoadUnderConstruction(state);
    autoLoadFeasibility(state);

    function applyParsed(parsed, source) {
      state.powerPlantsDf = parsed;
      state._powerPlantsLoadError = null;
      console.log('[power_plants] Loaded ' + parsed.length + ' plants from ' + source);
      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
    }

    function fail(msg) {
      state._powerPlantsLoadError = msg;
      console.warn('[power_plants] ' + msg);
      var el = document.getElementById('upload-status');
      if (el) el.innerHTML = '<span style="color:#dc2626;font-weight:600;">' + msg + '</span>';
      var msgEl = document.getElementById('power-empty-msg');
      if (msgEl) msgEl.textContent = msg;
    }

    if (window.ZAMBIA_AUTOLOAD && window.ZAMBIA_AUTOLOAD.powerPlantsRows && window.ZAMBIA_AUTOLOAD.powerPlantsRows.length > 0) {
      var parsed = parsePowerPlants(window.ZAMBIA_AUTOLOAD.powerPlantsRows);
      if (parsed && parsed.length > 0) {
        applyParsed(parsed, 'ZAMBIA_AUTOLOAD.powerPlantsRows');
        return;
      }
    }

    var candidates = [
      { url: 'data/ministry_electricity_generation_register.xlsx', isCsv: false },
      { url: 'data/ministry_electricity_generation_register.csv',  isCsv: true }
    ];
    var idx = 0;

    function tryNext() {
      if (idx >= candidates.length) {
        if (location.protocol === 'file:') {
          fail('Auto-load is blocked on file:// (browser security). Open via http://localhost:8000 or GitHub Pages.');
        } else {
          fail('Could not auto-load ministry register (file not found or unreadable).');
        }
        return;
      }
      var c = candidates[idx++];
      if (c.isCsv && typeof Papa === 'undefined') { console.warn('[power_plants] PapaParse missing'); return tryNext(); }
      if (!c.isCsv && typeof XLSX === 'undefined') { console.warn('[power_plants] SheetJS missing'); return tryNext(); }

      fetch(c.url, { cache: 'no-cache' })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return c.isCsv ? r.text() : r.arrayBuffer(); })
        .then(function (payload) {
          var rows;
          if (c.isCsv) {
            var table = Papa.parse(payload, { header: false, skipEmptyLines: true }).data;
            rows = tableToObjects(table);
          } else {
            var wb = XLSX.read(new Uint8Array(payload), { type: 'array' });
            var ws = wb.Sheets[wb.SheetNames[0]];
            var table = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
            rows = tableToObjects(table);
          }
          var parsed = parsePowerPlants(rows);
          if (parsed && parsed.length > 0) {
            applyParsed(parsed, c.url);
          } else {
            console.warn('[power_plants] ' + c.url + ' → parsed 0 plants, trying next…');
            tryNext();
          }
        })
        .catch(function (err) {
          console.warn('[power_plants] fetch failed ' + c.url + ': ' + err.message);
          tryNext();
        });
    }

    tryNext();
  }

  /* -------- Empty / upload state -------- */
  function renderEmptyState(container, state) {
    var initialMsg = state._powerPlantsLoadError || 'Loading ministry register…';
    container.innerHTML =
      '<div>' +
        '<div style="display:flex;gap:12px;align-items:center;margin-bottom:10px;">' +
          '<h3 style="margin:0;color:#1e293b;font-size:17px;flex:1;">Power Plants</h3>' +
          buildOpenMapButton() +
        '</div>' +
        '<div id="map-launch-status" style="font-size:11px;margin-bottom:8px;min-height:14px;"></div>' +
        '<div style="background:#fff;border-radius:8px;padding:40px 24px;max-width:640px;margin:40px auto;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +
          '<div id="power-empty-msg" style="font-size:14px;color:#475569;margin-bottom:14px;text-align:center;font-weight:500;">' + initialMsg + '</div>' +
          buildUploadCard(true) +
          '<div style="font-size:10px;color:#94a3b8;margin-top:10px;text-align:center;">Minimum: name + capacity columns. Province is auto-inferred if left blank.</div>' +
          '<div id="upload-status" style="margin-top:12px;text-align:center;font-size:12px;"></div>' +
        '</div>' +
      '</div>';
    wireUpload(container, state);
    wireMapButton(container);

    if (!state._powerPlantsAutoloadAttempted) {
      autoLoadRegister(container, state);
    }
  }

  /* -------- Loaded state (chart or pipeline lists) -------- */
  function renderLoadedState(container, state) {
    if (!state._underConstructionAutoloadAttempted) {
      autoLoadUnderConstruction(state);
    }
    if (!state._feasibilityAutoloadAttempted) {
      autoLoadFeasibility(state);
    }

    var plants = state.powerPlantsDf || [];
    var completed = plants.filter(function (p) { return p["Status"] === "Completed"; });
    var completedCap = completed.reduce(function (s, p) { return s + (Number(p["Capacity (MW)"]) || 0); }, 0);
    var completedProvSet = {};
    completed.forEach(function (p) { completedProvSet[p["Province"]] = true; });
    var completedProvCount = Object.keys(completedProvSet).length;
    var showingPipeline = !!state._powerPlantsShowPipeline;

    var contentSection;
    if (showingPipeline) {
      contentSection =
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">' +
          '<div style="font-size:12px;color:#64748b;">Pipeline projects under construction &amp; feasibility studies</div>' +
          '<button id="back-to-chart-btn" style="background:#fff;color:#0066cc;font-weight:600;font-size:11px;padding:6px 12px;border:1px solid #cbd5e1;border-radius:6px;cursor:pointer;">← Back to Chart</button>' +
        '</div>' +
        '<div style="margin-bottom:10px;">' + renderPipelineLists(plants, state) + '</div>';
    } else {
      contentSection =
        '<div style="background:#fff;border-radius:8px;padding:6px;margin-bottom:10px;box-shadow:0 2px 6px rgba(0,0,0,0.08);">' +
          '<div id="power-plants-chart" style="height:420px;"></div>' +
        '</div>';
    }

    container.innerHTML =
      '<div>' +
        '<div style="display:flex;gap:12px;align-items:center;margin-bottom:6px;">' +
          '<h3 style="margin:0;color:#1e293b;font-size:17px;flex:1;">' + (showingPipeline ? 'Pipeline Projects' : 'Power Plants by Province') + '</h3>' +
          buildOpenMapButton() +
          '<div style="width:340px;">' + buildUploadCard(false) + '</div>' +
        '</div>' +
        '<div id="map-launch-status" style="font-size:11px;margin-bottom:4px;min-height:14px;"></div>' +
        '<div id="upload-status" style="font-size:11px;margin-bottom:8px;text-align:right;min-height:14px;"></div>' +
        '<div style="display:flex;gap:10px;margin-bottom:10px;">' +
          totalCapacityKpiCard(completedCap, completed.length, completedProvCount, showingPipeline) +
          pipelineKpiCard(plants, state, showingPipeline) +
        '</div>' +
        contentSection +
      '</div>';

    var totalCard = document.getElementById('total-capacity-kpi-card');
    if (totalCard) totalCard.addEventListener('click', function () {
      state._powerPlantsShowPipeline = false;
      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
    });

    var pk = document.getElementById('pipeline-kpi-card');
    if (pk) pk.addEventListener('click', function () {
      state._powerPlantsShowPipeline = !state._powerPlantsShowPipeline;
      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
    });

    var backBtn = document.getElementById('back-to-chart-btn');
    if (backBtn) backBtn.addEventListener('click', function () {
      state._powerPlantsShowPipeline = false;
      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
    });

    if (!showingPipeline) {
      var chartDiv = document.getElementById('power-plants-chart');
      if (chartDiv && typeof Plotly !== 'undefined') {
        var fig = buildPowerPlantsChart(plants);
        Plotly.newPlot(chartDiv, fig.data, fig.layout, { responsive: true, displaylogo: false });
      }
    }

    wireUpload(container, state);
    wireMapButton(container);
  }

  function wireUpload(container, state) {
    var card = container.querySelector('#power-upload-card');
    if (!card) return;
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.csv,.xlsx,.xls';
    fileInput.style.display = 'none';
    card.appendChild(fileInput);
    card.addEventListener('click', function () { fileInput.click(); });
    fileInput.addEventListener('change', function (e) {
      if (e.target.files && e.target.files[0]) handleFile(e.target.files[0], state);
      e.target.value = '';
    });
    card.addEventListener('dragover', function (e) { e.preventDefault(); card.style.backgroundColor = '#eff6ff'; });
    card.addEventListener('dragleave', function () { card.style.backgroundColor = '#f8fafc'; });
    card.addEventListener('drop', function (e) {
      e.preventDefault();
      card.style.backgroundColor = '#f8fafc';
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0], state);
    });
  }

  function wireMapButton(container) {
    var btn = container.querySelector('#open-map-btn');
    if (btn) btn.addEventListener('click', function () { window.ZambiaApp.navigate('/'); });
  }

  function handleFile(file, state) {
    if (!file) return;
    var statusEl = document.getElementById('upload-status');
    var isCsv = /\.csv$/i.test(file.name);

    if (isCsv) {
      if (typeof Papa === 'undefined') { if (statusEl) statusEl.innerHTML = '<span style="color:#dc2626;font-weight:600;">❌ PapaParse not loaded</span>'; return; }
      Papa.parse(file, {
        header: false, skipEmptyLines: true,
        complete: function (results) {
          var rows = tableToObjects(results.data);
          processUpload(rows, file.name, state);
        },
        error: function (err) { if (statusEl) statusEl.innerHTML = '<span style="color:#dc2626;font-weight:600;">❌ Error: ' + err.message + '</span>'; }
      });
    } else {
      if (typeof XLSX === 'undefined') { if (statusEl) statusEl.innerHTML = '<span style="color:#dc2626;font-weight:600;">❌ SheetJS not loaded</span>'; return; }
      var reader = new FileReader();
      reader.onload = function (ev) {
        try {
          var wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array' });
          var ws = wb.Sheets[wb.SheetNames[0]];
          var table = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
          var rows = tableToObjects(table);
          processUpload(rows, file.name, state);
        } catch (err) {
          if (statusEl) statusEl.innerHTML = '<span style="color:#dc2626;font-weight:600;">❌ Error: ' + err.message + '</span>';
        }
      };
      reader.readAsArrayBuffer(file);
    }
  }

  function processUpload(rows, fileName, state) {
    var statusEl = document.getElementById('upload-status');

    if (/under.?construction/i.test(fileName)) {
      var ucParsed = parseUnderConstructionProjects(rows);
      if (!ucParsed.length) {
        if (statusEl) statusEl.innerHTML = '<span style="color:#dc2626;font-weight:600;">❌ No valid under-construction projects found in ' + fileName + '</span>';
        return;
      }
      state.underConstructionProjectsDf = ucParsed;
      state._powerPlantsShowPipeline = true;
      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
      var ucStatusEl = document.getElementById('upload-status');
      if (ucStatusEl) ucStatusEl.innerHTML = '<span style="color:#065f46;font-weight:600;">✅ Loaded ' + ucParsed.length + ' under-construction projects from ' + fileName + '</span>';
      return;
    }

    if (/fsbly|feasib/i.test(fileName)) {
      var fsParsed = parseFeasibilityProjects(rows);
      if (!fsParsed.length) {
        if (statusEl) statusEl.innerHTML = '<span style="color:#dc2626;font-weight:600;">❌ No valid feasibility projects found in ' + fileName + '</span>';
        return;
      }
      state.feasibilityProjectsDf = fsParsed;
      state._powerPlantsShowPipeline = true;
      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
      var newStatusEl = document.getElementById('upload-status');
      if (newStatusEl) newStatusEl.innerHTML = '<span style="color:#065f46;font-weight:600;">✅ Loaded ' + fsParsed.length + ' feasibility projects from ' + fileName + '</span>';
      return;
    }

    var parsed = parsePowerPlants(rows);
    if (!parsed) {
      if (statusEl) statusEl.innerHTML = '<span style="color:#dc2626;font-weight:600;">❌ Could not parse ' + fileName + '</span>';
      return;
    }
    state.powerPlantsDf = parsed;
    window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
    var updatedStatus = document.getElementById('upload-status');
    if (updatedStatus) updatedStatus.innerHTML = '<span style="color:#065f46;font-weight:600;">✅ Loaded ' + parsed.length + ' plants from ' + fileName + '</span>';
  }

  window.ZambiaApp.Tabs.power_plants = {
    render: function (container, state) {
      if (state.powerPlantsDf && state.powerPlantsDf.length > 0) {
        renderLoadedState(container, state);
      } else {
        renderEmptyState(container, state);
      }
    }
  };
})();
