window.ZambiaApp = window.ZambiaApp || {};
window.ZambiaApp.Tabs = window.ZambiaApp.Tabs || {};

(function () {
  "use strict";

  var PROVINCES = [
    "Central", "Copperbelt", "Eastern", "Luapula", "Lusaka",
    "Muchinga", "Northern", "North-Western", "Southern", "Western"
  ];

  var STATUS_COLORS = {
    "Completed": ["#065f46", "#d1fae5"],
    "Under Construction": ["#92400e", "#fef3c7"],
    "Planned": ["#475569", "#f1f5f9"]
  };

  var TECH_COLORS = {
    "Hydro": ["#1e40af", "#dbeafe"],
    "Solar": ["#92400e", "#fef3c7"],
    "Coal": ["#44403c", "#e7e5e4"],
    "HFO": ["#7c2d12", "#fed7aa"],
    "Diesel": ["#6b21a8", "#f3e8ff"],
    "Wind": ["#0e7490", "#cffafe"],
    "Biomass": ["#15803d", "#dcfce7"]
  };

  var PLANT_PROVINCE_MAP = {
    "Kafue Gorge": "Lusaka",
    "Kariba North Bank": "Southern",
    "Victoria Falls": "Southern",
    "Lunzua River": "Northern",
    "Lusiwasi": "Central",
    "Chishimba Falls": "Northern",
    "Musonda Falls": "Luapula",
    "Shiwang'andu": "Muchinga",
    "Lusiwasi Upper": "Central",
    "Kafue Gorge Lower Power Corporation Ltd (KGL)": "Lusaka",
    "KGL Mini Hydro": "Lusaka",
    "Kariba North Bank Extension (KNBE)": "Southern",
    "Itezhi-tezhi": "Southern",
    "Mulungushi": "Central",
    "Lunsemfwa": "Central",
    "Bangweulu": "Lusaka",
    "Ngonye": "Lusaka",
    "Kitwe Riverside": "Copperbelt",
    "Kitwe Itimpi I & II": "Copperbelt",
    "Fitula": "Copperbelt",
    "Luapula, Mansa": "Luapula",
    "Kasupe I": "Lusaka",
    "Chisamba Phase I": "Central",
    "Chisamba Phase II": "Central",
    "NRDC Solar": "Copperbelt",
    "Shangombo Off-grid": "Western",
    "Chongwe Wayleave": "Lusaka",
    "Namalundu Solar Park": "Lusaka",
    "Mailo Phase I": "Lusaka",
    "Mailo Phase II": "Lusaka",
    "Maamba Solar": "Southern",
    "Northrise Ndola": "Copperbelt",
    "Kitumba": "Central",
    "Nambala Mumbwa": "Central",
    "Lunsemfwa Solar": "Central",
    "Mphande": "Lusaka",
    "Eco Energy": "Lusaka",
    "Net Metering Portfolio": "Lusaka",
    "Maamba Thermal Plant": "Southern",
    "Dangote Thermal Plant": "Copperbelt",
    "UCF Thermal Plant": "Copperbelt",
    "Ndola": "Copperbelt",
    "Luano": "Copperbelt",
    "Bancroft": "Copperbelt",
    "Kankoyo": "Copperbelt",
    "Maclaren": "Copperbelt",
    "Shang'ombo": "Western",
    "Lundazi": "Eastern",
    "Chama": "Eastern"
  };

  var STAGES = [
    "Feasibility Study",
    "Under Construction",
    "Awaiting Commissioning",
    "Commissioned"
  ];

  var SECTION_ORDER = [
    "Under Construction",
    "Feasibility Study",
    "Awaiting Commissioning",
    "Commissioned"
  ];

  var STAGE_META = {
    "Under Construction": {
      title: "Under Construction",
      subtitle: "Active builds (pipeline_projects_underconstruction.xlsx)",
      hdrCls: "zp-hdr--uc",
      footer: "Total Under Construction Capacity",
      empty: "No plants under construction"
    },
    "Feasibility Study": {
      title: "Feasibility Studies",
      subtitle: "Pipeline projects under study (pipeline_projects_fsbly.xlsx)",
      hdrCls: "zp-hdr--fs",
      footer: "Total Potential Capacity",
      empty: "No feasibility studies recorded"
    },
    "Awaiting Commissioning": {
      title: "Awaiting Commissioning",
      subtitle: "Projects ready for commissioning",
      hdrCls: "zp-hdr--aw",
      footer: "Total Awaiting Commissioning Capacity",
      empty: "No projects awaiting commissioning"
    },
    "Commissioned": {
      title: "Commissioned",
      subtitle: "Operational generation register",
      hdrCls: "zp-hdr--cm",
      footer: "Total Installed Capacity",
      empty: "No commissioned plants"
    }
  };

  var MANUAL_KEY = "zp_manual_projects_v1";

  // Cached directory handle for the source data folder (Chrome/Edge).
  var cachedDataDirHandle = null;

  /* =====================================================
     1. GENERAL HELPERS
  ===================================================== */

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      }[ch];
    });
  }

  function parseCapacityValue(raw) {
    if (raw == null) return null;

    if (typeof raw === "number") {
      return isFinite(raw) ? raw : null;
    }

    var str = String(raw).trim();
    if (!str) return null;

    str = str.replace(/mw$/i, "").replace(/,/g, "").trim();

    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(str)) {
      var n = parseFloat(str);
      return isFinite(n) ? n : null;
    }

    var normalized = str.replace(/[xX×]/g, "*");

    if (/^[\d\s.+\-*/()]+$/.test(normalized) && /\d/.test(normalized)) {
      try {
        var result = Function('"use strict"; return (' + normalized + ');')();

        if (typeof result === "number" && isFinite(result)) {
          return result;
        }
      } catch (e) {
        return null;
      }
    }

    return null;
  }

  function cleanKey(k) {
    return String(k == null ? "" : k)
      .replace(/^\ufeff/, "")
      .trim()
      .toLowerCase();
  }

  function findColumn(columns, candidates) {
    var lowerMap = {};

    columns.forEach(function (c) {
      lowerMap[cleanKey(c)] = c;
    });

    for (var i = 0; i < candidates.length; i++) {
      if (lowerMap[candidates[i]]) {
        return lowerMap[candidates[i]];
      }
    }

    for (var key in lowerMap) {
      for (var j = 0; j < candidates.length; j++) {
        if (key.indexOf(candidates[j]) !== -1) {
          return lowerMap[key];
        }
      }
    }

    return null;
  }

  function tableToObjects(table) {
    if (!table || !table.length) return [];

    var headerIdx = 0;
    var nameHints = ["name", "plant", "project", "site", "station", "title"];
    var capHints = ["capacity", "mw", "cap"];

    for (var r = 0; r < Math.min(table.length, 10); r++) {
      var row = table[r];

      if (!row || row.length < 2) continue;

      var hasName = false;
      var hasCap = false;

      for (var c = 0; c < row.length; c++) {
        var cell = cleanKey(row[c]);

        if (!hasName && nameHints.some(function (h) {
          return cell.indexOf(h) !== -1;
        })) {
          hasName = true;
        }

        if (!hasCap && capHints.some(function (h) {
          return cell.indexOf(h) !== -1;
        })) {
          hasCap = true;
        }
      }

      if (hasName && hasCap) {
        headerIdx = r;
        break;
      }
    }

    var headers = (table[headerIdx] || []).map(function (h) {
      return String(h == null ? "" : h).trim();
    });

    var objs = [];

    for (var i = headerIdx + 1; i < table.length; i++) {
      var rowData = table[i];

      if (!rowData || !rowData.length) continue;

      var obj = {};

      for (var j = 0; j < headers.length; j++) {
        if (headers[j]) {
          obj[headers[j]] = rowData[j];
        }
      }

      objs.push(obj);
    }

    return objs;
  }

  function ensureObjectRows(rows) {
    if (!rows || !rows.length) return [];

    if (typeof rows[0] === "object" && !Array.isArray(rows[0])) {
      return rows;
    }

    return tableToObjects(rows);
  }

  function inferTypeFromName(name) {
    var n = String(name).toLowerCase();

    if (/(hydro|hydroelectric|hep|falls|dam)/.test(n)) return "Hydro";
    if (/(solar|pv|csp)/.test(n)) return "Solar";
    if (/(coal|thermal)/.test(n)) return "Coal";
    if (/(diesel)/.test(n)) return "Diesel";
    if (/(hfo|heavy fuel)/.test(n)) return "HFO";
    if (/(wind)/.test(n)) return "Wind";
    if (/(biomass)/.test(n)) return "Biomass";

    return "Other";
  }

  function inferProvinceFromName(name) {
    if (PLANT_PROVINCE_MAP[name]) {
      return PLANT_PROVINCE_MAP[name];
    }

    var lower = String(name).toLowerCase();

    for (var key in PLANT_PROVINCE_MAP) {
      if (key.toLowerCase() === lower) {
        return PLANT_PROVINCE_MAP[key];
      }
    }

    return "Not supplied";
  }

  function normalizeStatus(raw) {
    var s = String(raw || "").toLowerCase();

    if (/awaiting commission|ready for commission/.test(s)) {
      return "Awaiting Commissioning";
    }

    if (/under|construct|building/.test(s)) {
      return "Under Construction";
    }

    if (/plan|propos|future|feasib/.test(s)) {
      return "Planned";
    }

    if (/complete|operat|online|running/.test(s)) {
      return "Completed";
    }

    return "Completed";
  }

  function normalizeType(raw, name) {
    var t = String(raw || "").trim();

    if (TECH_COLORS[t]) return t;

    for (var k in TECH_COLORS) {
      if (k.toLowerCase() === t.toLowerCase()) {
        return k;
      }
    }

    var inferred = inferTypeFromName(name);

    return TECH_COLORS[inferred] ? inferred : "Other";
  }

  /* =====================================================
     MANUAL PROJECT STORAGE
  ===================================================== */

  function loadManualProjects() {
    try {
      var raw = localStorage.getItem(MANUAL_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function saveManualProjects(arr) {
    try {
      localStorage.setItem(MANUAL_KEY, JSON.stringify(arr));
    } catch (e) {
      console.warn("[power_plants] Could not save manual projects:", e);
    }
  }

  function clearManualProjects() {
    try {
      localStorage.removeItem(MANUAL_KEY);
    } catch (e) {}
  }

  /* =====================================================
     2. DATA PARSING
  ===================================================== */

  function parsePowerPlants(rawInput) {
    var rawRows = ensureObjectRows(rawInput);

    if (!rawRows.length) return null;

    var keys = Object.keys(rawRows[0]);

    var nameCol = findColumn(keys, [
      "plant name", "project name", "plant", "name",
      "project", "site", "station", "title"
    ]);

    var capCol = findColumn(keys, [
      "installed capacity (mw)", "capacity (mw)",
      "capacity_mw", "capacity", "mw", "installed capacity"
    ]);

    var typeCol = findColumn(keys, [
      "type", "technology", "tech", "fuel"
    ]);

    var ownCol = findColumn(keys, [
      "project developer name", "owner", "developer",
      "company", "operator"
    ]);

    var provCol = findColumn(keys, [
      "province", "region", "location"
    ]);

    var distCol = findColumn(keys, ["district"]);

    var statCol = findColumn(keys, [
      "project status", "status", "state", "stage"
    ]);

    if (!nameCol || !capCol) {
      console.warn("[power_plants] Missing name/capacity columns.", keys);
      return null;
    }

    var out = [];

    rawRows.forEach(function (row) {
      var name = String(row[nameCol] != null ? row[nameCol] : "").trim();

      if (!name) return;

      var capVal = parseCapacityValue(row[capCol]);

      if (capVal === null) return;

      var type = normalizeType(
        typeCol && row[typeCol] ? row[typeCol] : "",
        name
      );

      var province = provCol && row[provCol]
        ? String(row[provCol]).trim()
        : "";

      if (
        !province ||
        province === "Not supplied" ||
        province.toLowerCase() === "nan"
      ) {
        province = inferProvinceFromName(name);
      }

      var district = distCol && row[distCol]
        ? String(row[distCol]).trim()
        : "";

      var rawStatus = statCol && row[statCol]
        ? String(row[statCol]).trim()
        : "";

      var status = rawStatus
        ? normalizeStatus(rawStatus)
        : "Completed";

      out.push({
        "Plant Name": name,
        "Owner": ownCol && row[ownCol]
          ? String(row[ownCol]).trim()
          : "—",
        "Type": type,
        "Capacity (MW)": capVal,
        "Province": province,
        "District": district,
        "Status": status,
        "Raw Status": rawStatus
      });
    });

    if (!out.length) {
      console.warn("[power_plants] Parsed 0 plants.", rawRows[0]);
      return null;
    }

    return out;
  }

  function parsePipelineSheet(rawInput, defaultStatus, defaultRawStatus) {
    var rawRows = ensureObjectRows(rawInput);

    if (!rawRows.length) return [];

    var keys = Object.keys(rawRows[0]);

    var nameCol = findColumn(keys, [
      "project name", "plant name", "name", "project", "title"
    ]);

    var distCol = findColumn(keys, ["district"]);
    var provCol = findColumn(keys, ["province", "region"]);

    var devCol = findColumn(keys, [
      "project developer name", "developer", "owner", "company"
    ]);

    var capCol = findColumn(keys, [
      "installed capacity (mw)", "capacity (mw)", "capacity", "mw"
    ]);

    var statCol = findColumn(keys, [
      "project status", "status", "stage"
    ]);

    var typeCol = findColumn(keys, [
      "type", "technology", "tech", "fuel"
    ]);

    if (!nameCol || !capCol) {
      console.warn("[pipeline] Missing required columns.", keys);
      return [];
    }

    var out = [];

    rawRows.forEach(function (row) {
      var name = String(row[nameCol] != null ? row[nameCol] : "").trim();

      if (!name || /^total$/i.test(name)) return;

      var capVal = parseCapacityValue(row[capCol]);

      if (capVal === null) return;

      var district = distCol && row[distCol] != null
        ? String(row[distCol]).trim()
        : "";

      var province = provCol && row[provCol] != null
        ? String(row[provCol]).trim()
        : "";

      if (!province || province.toLowerCase() === "nan") {
        province = inferProvinceFromName(name);
      }

      var developer = devCol && row[devCol] != null
        ? String(row[devCol]).trim()
        : "—";

      if (!developer || developer.toLowerCase() === "nan") {
        developer = "—";
      }

      var rawStatus = statCol && row[statCol] != null
        ? String(row[statCol]).trim()
        : defaultRawStatus;

      var type = normalizeType(
        typeCol && row[typeCol] ? row[typeCol] : "",
        name
      );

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
    var out = parsePipelineSheet(
      rawInput,
      "Planned",
      "Feasibility Study"
    );

    console.log("[feasibility] Parsed " + out.length + " projects.");

    return out;
  }

  function parseUnderConstructionProjects(rawInput) {
    var out = parsePipelineSheet(
      rawInput,
      "Under Construction",
      "Under Construction"
    );

    console.log("[under_construction] Parsed " + out.length + " projects.");

    return out;
  }

  /* =====================================================
     3. WORKFLOW BRIDGE
  ===================================================== */

  function getWorkflow() {
    var wf = window.ZambiaApp.PowerPlantWorkflow;

    if (!wf || typeof wf.initialize !== "function") {
      throw new Error(
        "PowerPlantWorkflow module was not loaded. Check script order in index.html."
      );
    }

    return wf;
  }

  function stageForRegisterPlant(p) {
    var raw = String(p["Raw Status"] || "").toLowerCase();

    if (/awaiting commission|ready for commission/.test(raw)) {
      return "Awaiting Commissioning";
    }

    if (p["Status"] === "Under Construction") {
      return "Under Construction";
    }

    if (p["Status"] === "Planned") {
      return "Feasibility Study";
    }

    return "Commissioned";
  }

  function mapToWorkflow(p, stage) {
    var note =
      p["Project Status"] ||
      p["Status Note"] ||
      p["Raw Status"] ||
      "";

    if (!note && stage === "Commissioned") {
      note = "Operational";
    }

    return {
      "Project ID": p["Project ID"],
      "Plant Name": p["Plant Name"],
      "Owner": p["Owner"] || "—",
      "Type": p["Type"] || "Other",
      "Capacity (MW)": Number(p["Capacity (MW)"]) || 0,
      "Province": p["Province"] || "",
      "District": p["District"] || "",
      "Workflow Stage": stage,
      "Status Note": note
    };
  }

  function collectSourceProjects(state) {
    var out = [];

    (state.powerPlantsDf || []).forEach(function (p) {
      out.push(mapToWorkflow(p, stageForRegisterPlant(p)));
    });

    (state.underConstructionProjectsDf || []).forEach(function (p) {
      out.push(mapToWorkflow(p, "Under Construction"));
    });

    (state.feasibilityProjectsDf || []).forEach(function (p) {
      out.push(mapToWorkflow(p, "Feasibility Study"));
    });

    loadManualProjects().forEach(function (m) {
      if (!m || !m.name || !m.category) return;

      out.push({
        "Project ID": m.id,
        "Plant Name": m.name,
        "Owner": m.developer || "—",
        "Type": m.tech || "Other",
        "Capacity (MW)": Number(m.mw) || 0,
        "Province": m.province || "",
        "District": m.district || "",
        "Workflow Stage": m.category,
        "Status Note": m.status || ""
      });
    });

    return out;
  }

  function ensureWorkflowProjects(state) {
    var wf = getWorkflow();

    var sig = [
      (state.powerPlantsDf || []).length,
      (state.underConstructionProjectsDf || []).length,
      (state.feasibilityProjectsDf || []).length,
      loadManualProjects().length
    ].join("|");

    var existing = wf.getProjects();

    if (
      state._zpWorkflowDirty ||
      state._zpWorkflowSig !== sig ||
      !existing.length
    ) {
      wf.initialize(collectSourceProjects(state));
      state._zpWorkflowSig = sig;
      state._zpWorkflowDirty = false;
    }

    return wf.getProjects();
  }

  /* =====================================================
     4. CHART — installed capacity by province only
  ===================================================== */

  function buildPowerPlantsChart(projects) {
    if (!projects || !projects.length) {
      return { data: [], layout: {} };
    }

    var totals = {};

    projects.forEach(function (p) {
      if (p["Workflow Stage"] !== "Commissioned") return;

      var prov = p["Province"] || "Not supplied";
      totals[prov] = (totals[prov] || 0) + (Number(p["Capacity (MW)"]) || 0);
    });

    var provinceOrder = Object.keys(totals).sort(function (a, b) {
      return totals[b] - totals[a];
    });

    var yValues = provinceOrder.map(function (prov) {
      return totals[prov];
    });

    var trace = {
      type: "bar",
      x: provinceOrder,
      y: yValues,
      text: yValues.map(function (v) { return v.toFixed(0); }),
      textposition: "outside",
      textfont: { size: 10 },
      marker: { color: "#10b981" },
      hovertemplate: "%{x}<br>Installed: %{y:,.0f} MW<extra></extra>"
    };

    return {
      data: [trace],
      layout: {
        margin: { r: 20, t: 50, l: 50, b: 65 },
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",
        showlegend: false,
        yaxis: {
          title: { text: "Capacity (MW)", font: { size: 11 } },
          tickfont: { size: 10 },
          gridcolor: "#e2e8f0",
          rangemode: "tozero"
        },
        xaxis: {
          title: "",
          tickfont: { size: 10 },
          tickangle: -25,
          gridcolor: "#e2e8f0"
        },
        title: {
          text: "Installed Capacity by Province",
          x: 0.5,
          font: { size: 13 }
        }
      }
    };
  }

  /* =====================================================
     5. STAGE TABLES
  ===================================================== */

  function labelForForward(next) {
    if (next === "Under Construction") return "Move to Construction";
    if (next === "Awaiting Commissioning") return "Mark Ready for Commissioning";
    if (next === "Commissioned") return "Commission Plant";
    return "Move to " + next;
  }

  function labelForBack(prev) {
    if (prev === "Feasibility Study") return "Back to Feasibility Study";
    if (prev === "Under Construction") return "Back to Construction";
    if (prev === "Awaiting Commissioning") return "Back to Awaiting Commissioning";
    return "Back to " + prev;
  }

  function buildStageButtons(stage, id) {
    var idx = STAGES.indexOf(stage);
    var buttons = [];

    if (stage === "Commissioned") {
      buttons.push('<span class="zp-op-label">✓ Operational</span>');
    }

    if (idx > 0) {
      var prev = STAGES[idx - 1];

      buttons.push(
        '<button class="zp-btn zp-btn-back" data-zp-move="' +
        escapeHtml(id) +
        '" data-zp-target="' +
        escapeHtml(prev) +
        '">' + escapeHtml(labelForBack(prev)) + "</button>"
      );
    }

    if (idx >= 0 && idx < STAGES.length - 1) {
      var next = STAGES[idx + 1];

      buttons.push(
        '<button class="zp-btn zp-btn-forward" data-zp-move="' +
        escapeHtml(id) +
        '" data-zp-target="' +
        escapeHtml(next) +
        '">' + escapeHtml(labelForForward(next)) + "</button>"
      );
    }

    return '<div class="zp-actions">' + buttons.join("") + "</div>";
  }

  function renderStageSection(stage, items) {
    var meta = STAGE_META[stage];

    var total = items.reduce(function (s, p) {
      return s + (Number(p["Capacity (MW)"]) || 0);
    }, 0);

    // IMPORTANT:
    // Do not sort this array.
    // The workflow module supplies the correct stage-entry order.
    // Newly moved projects therefore remain at the bottom.

    var rows = "";

    if (!items.length) {
      rows = "<tr><td colspan='6' class='zp-empty'>" +
        escapeHtml(meta.empty) + "</td></tr>";
    } else {
      items.forEach(function (p) {
        var id = p["Project ID"];
        var tc = TECH_COLORS[p["Type"]] || ["#475569", "#f1f5f9"];
        var loc = [p["District"], p["Province"]].filter(Boolean).join(", ");
        var statusText = p["Status Note"] || p["Workflow Stage"] || "—";

        rows += "<tr class='zp-data-row'>" +
          "<td class='zp-c-name'>" + escapeHtml(p["Plant Name"]) + "</td>" +
          "<td class='zp-c-owner'>" + escapeHtml(p["Owner"] || "—") + "</td>" +
          "<td class='zp-c-tech'><span class='zp-tech-badge' style='background:" +
            tc[1] + ";color:" + tc[0] + "'>" +
            escapeHtml(p["Type"] || "Other") + "</span></td>" +
          "<td class='zp-c-mw'>" +
            (Number(p["Capacity (MW)"]) || 0).toFixed(1) + "</td>" +
          "<td class='zp-c-loc'>" + escapeHtml(loc || "—") + "</td>" +
          "<td class='zp-c-status'><span class='zp-status-pill'>" +
            escapeHtml(statusText) + "</span></td>" +
        "</tr>" +
        "<tr class='zp-actions-row'><td colspan='6'>" +
          buildStageButtons(stage, id) +
        "</td></tr>";
      });
    }

    return "<div class='zp-section'>" +
      "<div class='zp-section-header " + meta.hdrCls + "'>" +
        "<div class='zp-section-header-top'>" +
          "<span class='zp-section-title'>" + escapeHtml(meta.title) + "</span>" +
          "<span style='display:flex;align-items:center;gap:8px;'>" +
            "<span class='zp-section-stats'>" + items.length + " projects · " +
              total.toFixed(1) + " MW</span>" +
            "<button class='zp-section-download-btn' data-zp-download='" +
              escapeHtml(stage) +
              "' title='Download this section as Excel'>⬇ Excel</button>" +
          "</span>" +
        "</div>" +
        "<div class='zp-section-sub'>" + escapeHtml(meta.subtitle) + "</div>" +
      "</div>" +
      "<div class='zp-section-body'>" +
        "<table class='zp-table'>" +
          "<colgroup>" +
            "<col><col><col><col><col><col>" +
          "</colgroup>" +
          "<thead><tr>" +
            "<th>Project</th>" +
            "<th>Developer</th>" +
            "<th class='zp-c-tech'>Tech</th>" +
            "<th class='zp-c-mw'>MW</th>" +
            "<th>Location</th>" +
            "<th>Status</th>" +
          "</tr></thead>" +
          "<tbody>" + rows + "</tbody>" +
        "</table>" +
      "</div>" +
      "<div class='zp-section-footer'>" +
        "<span>" + escapeHtml(meta.footer) + "</span>" +
        "<span>" + total.toFixed(1) + " MW</span>" +
      "</div>" +
    "</div>";
  }

  function renderPipelineSections(projects) {
    var byStage = {};

    STAGES.forEach(function (s) {
      byStage[s] = [];
    });

    projects.forEach(function (p) {
      var stage = p["Workflow Stage"];
      if (byStage[stage]) byStage[stage].push(p);
    });

    var html = "<div class='zp-sections-grid'>";

    SECTION_ORDER.forEach(function (stage) {
      html += renderStageSection(stage, byStage[stage].slice());
    });

    html += "</div>";

    return html;
  }

  /* =====================================================
     6. UI BUILDERS
  ===================================================== */

  function buildUploadCard(prominent) {
    return "<div id='power-upload-card' class='zp-upload-card" +
      (prominent ? " zp-upload-card--prominent" : "") + "'>" +
      "<div class='zp-upload-inner'>📁 Drag &amp; Drop or " +
      "<span class='zp-upload-link'>Select CSV / XLSX</span>" +
      "</div></div>";
  }

  function buildOpenMapButton() {
    return "<button id='open-map-btn' class='zp-map-btn'>🗺️ Map + Details</button>";
  }

  function buildRegisterButton() {
    return "<button id='register-project-btn' class='zp-register-btn'>+ Register Project</button>";
  }

  // Save current workflow state back to the source data files.
  function buildSaveButton() {
    return "<button id='zp-save-btn' class='zp-register-btn'" +
      " title='Save the current project state back to the Excel files the dashboard reads from'>" +
      "Save to Excel" +
      "</button>";
  }

  // Build the undo button using the workflow activity log.
  function buildUndoButton(workflow) {
    var activity = workflow.getActivity();

    var hasUndo = activity.some(function (item) {
      return item.action === "Status changed" && !item.undone;
    });

    return "<button id='zp-undo-btn' class='zp-undo-btn'" +
      (hasUndo ? "" : " disabled") +
      " title='" + (hasUndo ? "Undo the most recent project status change" : "There are no changes to undo") +
      "'>" +
      "↶ Undo Last Change" +
      "</button>";
  }

  function totalCapacityKpiCard(completedCap, completedCount, completedProvCount, showingPipeline) {
    var hint = showingPipeline
      ? "Click to view chart"
      : "Chart displayed";

    return "<div id='total-capacity-kpi-card' class='zp-kpi-card zp-kpi-card--total'>" +
      "<div class='zp-kpi-label'>Total Installed Capacity</div>" +
      "<div class='zp-kpi-value'>" + completedCap.toFixed(1) + " MW</div>" +
      "<div class='zp-kpi-sub'>" +
        completedCount + " operational plants across " +
        completedProvCount + " provinces" +
      "</div>" +
      "<div class='zp-kpi-hint'>" + hint + "</div>" +
    "</div>";
  }

  function pipelineKpiCard(stats, showingPipeline) {
    var hint = showingPipeline
      ? "Click to return to chart"
      : "Click to view pipeline lists";

    var activeCls = showingPipeline ? " zp-kpi-card--active" : "";

    var detail =
      stats.ucCount + " under construction (" + stats.ucCap.toFixed(1) + " MW) · " +
      stats.fsCount + " feasibility (" + stats.fsCap.toFixed(1) + " MW)";

    if (stats.awCount > 0) {
      detail += " · " + stats.awCount + " awaiting (" +
        stats.awCap.toFixed(1) + " MW)";
    }

    return "<div id='pipeline-kpi-card' class='zp-kpi-card zp-kpi-card--pipeline" +
      activeCls + "'>" +
      "<div class='zp-kpi-label'>Pipeline Projects</div>" +
      "<div class='zp-kpi-value zp-kpi-value--pipeline'>" +
        stats.totalCap.toFixed(1) + " MW</div>" +
      "<div class='zp-kpi-sub'>" + detail + "</div>" +
      "<div class='zp-kpi-hint'>" + hint + "</div>" +
    "</div>";
  }

  /* =====================================================
     6b. SAVE TO SOURCE EXCEL FILES
  ===================================================== */

  function setSaveStatus(message, isError) {
    var el = document.getElementById("upload-status");
    if (!el) return;

    el.innerHTML =
      "<span style='color:" + (isError ? "#dc2626" : "#047857") +
      ";font-weight:600;'>" + escapeHtml(message) + "</span>";
  }

  function pipelineRow(p) {
    return {
      "Project Name": p["Plant Name"] || "",
      "Developer": p["Owner"] || "",
      "Type": p["Type"] || "",
      "Capacity (MW)": Number(p["Capacity (MW)"]) || 0,
      "District": p["District"] || "",
      "Province": p["Province"] || "",
      "Project Status": p["Status Note"] || ""
    };
  }

  function registerRow(p, statusValue) {
    return {
      "Plant Name": p["Plant Name"] || "",
      "Installed Capacity (MW)": Number(p["Capacity (MW)"]) || 0,
      "Type": p["Type"] || "",
      "Project Developer Name": p["Owner"] || "",
      "Province": p["Province"] || "",
      "District": p["District"] || "",
      "Project Status": statusValue
    };
  }

  function buildWorkbookFromRows(rows, sheetName) {
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(rows),
      sheetName || "Projects"
    );
    return wb;
  }

  function workbookToBlob(wb) {
    var data = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    return new Blob([data], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
  }

  async function writeExcelToDir(dirHandle, filename, rows, sheetName) {
    if (!XLSX) throw new Error("SheetJS is not loaded.");
    var wb = buildWorkbookFromRows(rows, sheetName);
    var blob = workbookToBlob(wb);

    var fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    var writable = await fileHandle.createWritable();
    await writable.write(blob);
    await writable.close();
  }

  function triggerDownload(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  async function saveToSourceFiles() {
    if (!window.XLSX) {
      alert("Excel export requires SheetJS to be loaded.");
      return;
    }

    var wf = getWorkflow();
    var projects = wf.getProjects();

    var byStage = {};
    STAGES.forEach(function (s) { byStage[s] = []; });
    projects.forEach(function (p) {
      var s = p["Workflow Stage"];
      if (byStage[s]) byStage[s].push(p);
    });

    var ucRows = byStage["Under Construction"].map(pipelineRow);
    var fsRows = byStage["Feasibility Study"].map(pipelineRow);

    var registerRows = []
      .concat(byStage["Commissioned"].map(function (p) {
        return registerRow(p, "Commissioned");
      }))
      .concat(byStage["Awaiting Commissioning"].map(function (p) {
        return registerRow(p, "Awaiting Commissioning");
      }));

    // If the browser supports the File System Access API, prompt the user
    // once to pick the data/ folder and then write all three files.
    if (typeof window.showDirectoryPicker === "function") {
      try {
        if (!cachedDataDirHandle) {
          cachedDataDirHandle = await window.showDirectoryPicker({
            id: "zambia-power-data-folder",
            mode: "readwrite"
          });
        }

        await writeExcelToDir(
          cachedDataDirHandle,
          "pipeline_projects_underconstruction.xlsx",
          ucRows,
          "Under Construction"
        );

        await writeExcelToDir(
          cachedDataDirHandle,
          "pipeline_projects_fsbly.xlsx",
          fsRows,
          "Feasibility Study"
        );

        await writeExcelToDir(
          cachedDataDirHandle,
          "ministry_electricity_generation_register.xlsx",
          registerRows,
          "Register"
        );

        // Manual projects are now baked into the source files; clear the
        // localStorage copy so they aren't duplicated on next reload.
        clearManualProjects();

        setSaveStatus(
          "Saved: Under Construction, Feasibility Study and Generation Register Excel files updated.",
          false
        );

        return;
      } catch (err) {
        if (err && (err.name === "AbortError" || err.name === "NotAllowedError")) {
          setSaveStatus("Save cancelled.", true);
          return;
        }
        console.warn(
          "[power_plants] Directory save failed, falling back to downloads:",
          err
        );
      }
    }

    // Fallback (Firefox/Safari): download the three files separately.
    triggerDownload(
      workbookToBlob(buildWorkbookFromRows(ucRows, "Under Construction")),
      "pipeline_projects_underconstruction.xlsx"
    );
    triggerDownload(
      workbookToBlob(buildWorkbookFromRows(fsRows, "Feasibility Study")),
      "pipeline_projects_fsbly.xlsx"
    );
    triggerDownload(
      workbookToBlob(buildWorkbookFromRows(registerRows, "Register")),
      "ministry_electricity_generation_register.xlsx"
    );

    setSaveStatus(
      "Downloaded three Excel files. Place them in the data/ folder to update the dashboard source.",
      false
    );
  }

  /* =====================================================
     7. DATA LOADING
  ===================================================== */

  function loadPipelineFile(state, config) {
    var promiseKey = config.key + "Promise";
    var attemptedKey = config.key + "AutoloadAttempted";
    var dataKey = config.dataKey;

    if (Array.isArray(state[dataKey]) && state[dataKey].length > 0) {
      return Promise.resolve(state[dataKey]);
    }

    if (state[promiseKey]) {
      return state[promiseKey];
    }

    state[attemptedKey] = true;

    if (
      window.ZAMBIA_AUTOLOAD &&
      Array.isArray(window.ZAMBIA_AUTOLOAD[config.rowsKey]) &&
      window.ZAMBIA_AUTOLOAD[config.rowsKey].length > 0
    ) {
      try {
        var parsedRows = config.parser(
          window.ZAMBIA_AUTOLOAD[config.rowsKey]
        );

        if (parsedRows && parsedRows.length > 0) {
          state[dataKey] = parsedRows;
          state[promiseKey] = null;
          return Promise.resolve(parsedRows);
        }
      } catch (err) {
        console.warn("[" + config.label + "] Autoload parsing failed:", err);
      }
    }

    if (typeof XLSX === "undefined") {
      state[attemptedKey] = false;
      state[promiseKey] = null;

      console.warn("[" + config.label + "] SheetJS is not loaded.");

      return Promise.resolve([]);
    }

    var request = fetch(config.url, { cache: "no-cache" })
      .then(function (response) {
        if (!response.ok) {
          throw new Error("HTTP " + response.status);
        }

        return response.arrayBuffer();
      })
      .then(function (payload) {
        var wb = XLSX.read(new Uint8Array(payload), { type: "array" });
        var ws = wb.Sheets[wb.SheetNames[0]];

        var table = XLSX.utils.sheet_to_json(ws, {
          header: 1,
          defval: null
        });

        var rows = tableToObjects(table);
        var parsed = config.parser(rows);

        if (!parsed || !parsed.length) {
          throw new Error("No valid projects found in the file.");
        }

        state[dataKey] = parsed;

        console.log(
          "[" + config.label + "] Loaded " + parsed.length + " projects."
        );

        return parsed;
      })
      .catch(function (err) {
        state[attemptedKey] = false;

        console.warn(
          "[" + config.label + "] Could not load " +
          config.url + ": " + err.message
        );

        return [];
      })
      .then(function (result) {
        state[promiseKey] = null;
        return result;
      });

    state[promiseKey] = request;

    return request;
  }

  function autoLoadUnderConstruction(state) {
    return loadPipelineFile(state, {
      key: "_underConstruction",
      dataKey: "underConstructionProjectsDf",
      rowsKey: "underConstructionRows",
      url: "data/pipeline_projects_underconstruction.xlsx",
      label: "under_construction",
      parser: parseUnderConstructionProjects
    });
  }

  function autoLoadFeasibility(state) {
    return loadPipelineFile(state, {
      key: "_feasibility",
      dataKey: "feasibilityProjectsDf",
      rowsKey: "feasibilityRows",
      url: "data/pipeline_projects_fsbly.xlsx",
      label: "feasibility",
      parser: parseFeasibilityProjects
    });
  }

  function autoLoadRegister(state) {
    if (
      Array.isArray(state.powerPlantsDf) &&
      state.powerPlantsDf.length > 0
    ) {
      return Promise.resolve(state.powerPlantsDf);
    }

    if (state._powerPlantsPromise) {
      return state._powerPlantsPromise;
    }

    state._powerPlantsAutoloadAttempted = true;

    if (
      window.ZAMBIA_AUTOLOAD &&
      Array.isArray(window.ZAMBIA_AUTOLOAD.powerPlantsRows) &&
      window.ZAMBIA_AUTOLOAD.powerPlantsRows.length > 0
    ) {
      var autoParsed = parsePowerPlants(
        window.ZAMBIA_AUTOLOAD.powerPlantsRows
      );

      if (autoParsed && autoParsed.length > 0) {
        state.powerPlantsDf = autoParsed;
        state._powerPlantsLoadError = null;

        console.log(
          "[power_plants] Loaded " + autoParsed.length +
          " plants from ZAMBIA_AUTOLOAD."
        );

        return Promise.resolve(autoParsed);
      }
    }

    var candidates = [
      {
        url: "data/ministry_electricity_generation_register.xlsx",
        isCsv: false
      },
      {
        url: "data/ministry_electricity_generation_register.csv",
        isCsv: true
      }
    ];

    var idx = 0;

    function tryNext() {
      if (idx >= candidates.length) {
        throw new Error(
          location.protocol === "file:"
            ? "Auto-load is blocked on file://. Open the dashboard through http://localhost:8000 or another local web server."
            : "Could not auto-load the ministry register. Check that the XLSX or CSV file exists in the data folder."
        );
      }

      var candidate = candidates[idx++];

      if (candidate.isCsv && typeof Papa === "undefined") {
        console.warn("[power_plants] PapaParse is not loaded.");
        return tryNext();
      }

      if (!candidate.isCsv && typeof XLSX === "undefined") {
        console.warn("[power_plants] SheetJS is not loaded.");
        return tryNext();
      }

      return fetch(candidate.url, { cache: "no-cache" })
        .then(function (response) {
          if (!response.ok) {
            throw new Error("HTTP " + response.status);
          }

          return candidate.isCsv
            ? response.text()
            : response.arrayBuffer();
        })
        .then(function (payload) {
          var rows;

          if (candidate.isCsv) {
            var table = Papa.parse(payload, {
              header: false,
              skipEmptyLines: true
            }).data;

            rows = tableToObjects(table);
          } else {
            var wb = XLSX.read(new Uint8Array(payload), {
              type: "array"
            });

            var ws = wb.Sheets[wb.SheetNames[0]];

            var table = XLSX.utils.sheet_to_json(ws, {
              header: 1,
              defval: null
            });

            rows = tableToObjects(table);
          }

          var parsed = parsePowerPlants(rows);

          if (!parsed || !parsed.length) {
            console.warn(
              "[power_plants] " + candidate.url +
              " returned no valid plants. Trying next source."
            );

            return tryNext();
          }

          state.powerPlantsDf = parsed;
          state._powerPlantsLoadError = null;

          console.log(
            "[power_plants] Loaded " + parsed.length +
            " plants from " + candidate.url
          );

          return parsed;
        })
        .catch(function (err) {
          console.warn(
            "[power_plants] Failed to load " +
            candidate.url + ": " + err.message
          );

          return tryNext();
        });
    }

    var request = Promise.resolve()
      .then(tryNext)
      .catch(function (err) {
        state._powerPlantsLoadError = err.message;
        state._powerPlantsAutoloadAttempted = false;

        console.warn("[power_plants] " + err.message);

        return null;
      })
      .then(function (result) {
        state._powerPlantsPromise = null;
        return result;
      });

    state._powerPlantsPromise = request;

    return request;
  }

  /* =====================================================
     8. CENTRAL LOADING COORDINATOR
  ===================================================== */

  function autoLoadAll(state) {
    if (state._powerPlantsInitialLoadPromise) {
      return state._powerPlantsInitialLoadPromise;
    }

    var registerPromise = autoLoadRegister(state);
    var constructionPromise = autoLoadUnderConstruction(state);
    var feasibilityPromise = autoLoadFeasibility(state);

    var request = Promise.all([
      registerPromise,
      constructionPromise,
      feasibilityPromise
    ]).then(function (results) {
      state._powerPlantsInitialLoadPromise = null;

      var currentPath = window.ZambiaApp.State.currentPath;

      if (
        currentPath === "/projects" &&
        window.ZambiaApp.renderRoute
      ) {
        window.ZambiaApp.renderRoute(currentPath);
      }

      return results;
    });

    state._powerPlantsInitialLoadPromise = request;

    return request;
  }

  /* =====================================================
     9. EMPTY / UPLOAD STATE
  ===================================================== */

  function renderEmptyState(container, state) {
    var initialMsg = state._powerPlantsLoadError ||
      "Loading ministry register…";

    container.innerHTML =
      "<div class='zp-page'>" +
        "<div class='zp-top-row'>" +
          "<h3 class='zp-title'>Power Plants</h3>" +
          buildOpenMapButton() +
        "</div>" +

        "<div id='map-launch-status' class='zp-status-line zp-status-line--map'></div>" +

        "<div class='zp-empty-card'>" +

          "<div id='power-empty-msg' class='zp-empty-msg'>" +
            escapeHtml(initialMsg) +
          "</div>" +

          "<div id='power-retry-container' class='zp-retry-container'>" +
            (state._powerPlantsLoadError
              ? "<button id='power-retry-btn' class='zp-retry-btn'>Retry loading data</button>"
              : "") +
          "</div>" +

          buildUploadCard(true) +

          "<div class='zp-upload-hint'>Minimum: name + capacity columns. Province is auto-inferred if left blank.</div>" +

          "<div id='upload-status' class='zp-upload-status'></div>" +

        "</div>" +
      "</div>";

    wireUpload(container, state);
    wireMapButton(container);

    var retryBtn = container.querySelector("#power-retry-btn");

    if (retryBtn) {
      retryBtn.addEventListener("click", function () {
        state._powerPlantsLoadError = null;
        state._powerPlantsAutoloadAttempted = false;

        var msg = document.getElementById("power-empty-msg");

        if (msg) {
          msg.textContent = "Retrying data load…";
        }

        autoLoadAll(state);
      });
    }

    if (!state._powerPlantsAutoloadAttempted && !state._powerPlantsPromise) {
      autoLoadAll(state);
    }
  }

  /* =====================================================
     10. LOADED STATE
  ===================================================== */

  function rerender(container, state) {
    if (
      window.ZambiaApp &&
      typeof window.ZambiaApp.renderRoute === "function" &&
      window.ZambiaApp.State &&
      window.ZambiaApp.State.currentPath
    ) {
      window.ZambiaApp.renderRoute(window.ZambiaApp.State.currentPath);
    } else if (container) {
      renderLoadedState(container, state);
    }
  }

  function wireStageButtons(container, state) {
    var buttons = container.querySelectorAll("[data-zp-move]");

    buttons.forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();

        var id = btn.getAttribute("data-zp-move");
        var target = btn.getAttribute("data-zp-target");

        var wf = window.ZambiaApp.PowerPlantWorkflow;
        var projects = wf.getProjects();

        var project = null;

        for (var i = 0; i < projects.length; i++) {
          if (projects[i]["Project ID"] === id) {
            project = projects[i];
            break;
          }
        }

        if (!project) {
          alert("The selected project could not be found.");
          return;
        }

        var current = project["Workflow Stage"];

        if (target === "Commissioned") {
          if (!confirm(
            "Commission " + project["Plant Name"] +
            "? Its capacity will be added to operational installed capacity."
          )) {
            return;
          }
        }

        if (current === "Commissioned" && target !== "Commissioned") {
          if (!confirm(
            "Reopen " + project["Plant Name"] +
            "? Its capacity will be removed from operational installed capacity."
          )) {
            return;
          }
        }

        var ok = wf.moveToStage(id, target);

        if (ok) {
          rerender(container, state);
        } else {
          alert("The project status could not be updated.");
        }
      });
    });
  }

  // Wire the undo button to the workflow module.
  function wireUndoButton(container, state) {
    var btn = container.querySelector("#zp-undo-btn");

    if (!btn || btn.disabled) return;

    btn.addEventListener("click", function () {
      var wf = window.ZambiaApp.PowerPlantWorkflow;

      if (!wf || typeof wf.undoLastChange !== "function") {
        alert("The workflow undo function is unavailable.");
        return;
      }

      var success = wf.undoLastChange();

      if (success) {
        rerender(container, state);
      }
    });
  }

  // Wire the Save to Excel button.
  function wireSaveButton(container) {
    var btn = container.querySelector("#zp-save-btn");

    if (!btn) return;

    btn.addEventListener("click", function () {
      saveToSourceFiles();
    });
  }

  // Download a single section (stage) as an Excel workbook.
  function downloadSection(stage) {
    if (!window.XLSX) {
      alert("Excel download requires SheetJS to be loaded.");
      return;
    }

    var wf = getWorkflow();
    var projects = wf.getProjects().filter(function (p) {
      return p["Workflow Stage"] === stage;
    });

    var rows = projects.map(function (p) {
      return {
        "Project": p["Plant Name"] || "",
        "Developer": p["Owner"] || "",
        "Tech": p["Type"] || "",
        "Capacity (MW)": Number(p["Capacity (MW)"]) || 0,
        "District": p["District"] || "",
        "Province": p["Province"] || "",
        "Status": p["Status Note"] || "",
        "Workflow Stage": p["Workflow Stage"] || ""
      };
    });

    var wb = XLSX.utils.book_new();
    var sheetName = stage.replace(/[\[\]:*?\/\\]/g, "").slice(0, 31) || "Section";
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(rows),
      sheetName
    );

    var data = XLSX.write(wb, { bookType: "xlsx", type: "array" });
    var blob = new Blob([data], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });

    var dateStamp = new Date().toISOString().slice(0, 10);
    var filename =
      "Zambia_" +
      stage.replace(/\s+/g, "_") +
      "_" +
      dateStamp +
      ".xlsx";

    triggerDownload(blob, filename);
    setSaveStatus(
      "Downloaded " + filename + " (" + rows.length + " projects).",
      false
    );
  }

  function wireSectionDownloadButtons(container) {
    container.querySelectorAll("[data-zp-download]").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        downloadSection(btn.getAttribute("data-zp-download"));
      });
    });
  }

  function openRegisterModal(container, state) {
    var existing = document.getElementById("zp-register-modal");
    if (existing) existing.remove();

    var techKeys = Object.keys(TECH_COLORS);
    if (techKeys.indexOf("Other") === -1) techKeys.push("Other");

    var techOptions = techKeys.map(function (t) {
      return "<option value='" + escapeHtml(t) + "'>" + escapeHtml(t) + "</option>";
    }).join("");

    var provinceOptions = "<option value=''>Select province</option>" +
      PROVINCES.map(function (p) {
        return "<option value='" + escapeHtml(p) + "'>" + escapeHtml(p) + "</option>";
      }).join("");

    var modalHtml =
      "<div class='zp-modal-backdrop' id='zp-register-modal'>" +
        "<div class='zp-modal' role='dialog' aria-modal='true'>" +
          "<div class='zp-modal-header'>" +
            "<h3>Register New Project</h3>" +
            "<button type='button' class='zp-modal-close' data-zp-modal-close aria-label='Close'>&times;</button>" +
          "</div>" +
          "<form class='zp-modal-body' id='zp-register-form' novalidate>" +
            "<div class='zp-form-grid'>" +
              "<label>Project *<input name='name' required autocomplete='off'></label>" +
              "<label>Developer<input name='developer' autocomplete='off'></label>" +
              "<label>Tech<select name='tech'>" + techOptions + "</select></label>" +
              "<label>Capacity (MW) *<input name='mw' type='number' min='0' step='0.1' required></label>" +
              "<label>District<input name='district' autocomplete='off'></label>" +
              "<label>Province<select name='province'>" + provinceOptions + "</select></label>" +
              "<label class='zp-form-full'>Status<input name='status' placeholder='e.g. Construction progress 45%; IA signed' autocomplete='off'></label>" +
              "<label class='zp-form-full'>Category *" +
                "<select name='category' required>" +
                  "<option value=''>Select category</option>" +
                  "<option value='Feasibility Study'>Feasibility Study</option>" +
                  "<option value='Under Construction'>Under Construction</option>" +
                  "<option value='Awaiting Commissioning'>Awaiting Commissioning</option>" +
                "</select>" +
                "<span class='zp-form-hint'>Commissioned is excluded - commissioning requires top-authority approval.</span>" +
              "</label>" +
            "</div>" +
            "<div class='zp-form-error' id='zp-register-error'></div>" +
            "<div class='zp-modal-actions'>" +
              "<button type='button' class='zp-btn' data-zp-modal-close>Cancel</button>" +
              "<button type='submit' class='zp-btn zp-btn-forward'>Register Project</button>" +
            "</div>" +
          "</form>" +
        "</div>" +
      "</div>";

    document.body.insertAdjacentHTML("beforeend", modalHtml);

    var modal = document.getElementById("zp-register-modal");
    var form = modal.querySelector("#zp-register-form");
    var errorEl = modal.querySelector("#zp-register-error");

    function closeModal() {
      document.removeEventListener("keydown", escHandler);
      if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
    }

    function escHandler(ev) {
      if (ev.key === "Escape") closeModal();
    }

    document.addEventListener("keydown", escHandler);

    modal.addEventListener("click", function (ev) {
      if (ev.target === modal) closeModal();
    });

    modal.querySelectorAll("[data-zp-modal-close]").forEach(function (btn) {
      btn.addEventListener("click", closeModal);
    });

    var nameInput = form.querySelector("input[name='name']");
    if (nameInput) nameInput.focus();

    form.addEventListener("submit", function (ev) {
      ev.preventDefault();

      var name = String(form.querySelector("input[name='name']").value || "").trim();
      var developer = String(form.querySelector("input[name='developer']").value || "").trim();
      var tech = String(form.querySelector("select[name='tech']").value || "Other");
      var mw = parseFloat(form.querySelector("input[name='mw']").value);
      var district = String(form.querySelector("input[name='district']").value || "").trim();
      var province = String(form.querySelector("select[name='province']").value || "");
      var status = String(form.querySelector("input[name='status']").value || "").trim();
      var category = String(form.querySelector("select[name='category']").value || "");

      if (!name) {
        errorEl.textContent = "Project name is required.";
        return;
      }

      if (!isFinite(mw) || mw <= 0) {
        errorEl.textContent = "Capacity must be a positive number.";
        return;
      }

      if (!category) {
        errorEl.textContent = "Please choose a category.";
        return;
      }

      var manual = loadManualProjects();
      var id = "manual-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7);

      manual.push({
        id: id,
        name: name,
        developer: developer,
        tech: tech,
        mw: mw,
        district: district,
        province: province,
        status: status,
        category: category
      });

      saveManualProjects(manual);

      closeModal();

      state._zpWorkflowDirty = true;
      state._powerPlantsShowPipeline = true;

      rerender(container, state);
    });
  }

  function wireRegisterButton(container, state) {
    var btn = container.querySelector("#register-project-btn");

    if (btn) {
      btn.addEventListener("click", function () {
        openRegisterModal(container, state);
      });
    }
  }

  function renderLoadedState(container, state) {
    state._zpContainer = container;

    var wf;

    try {
      wf = getWorkflow();
    } catch (err) {
      container.innerHTML =
        "<div class='zp-error-box'>" + escapeHtml(err.message) + "</div>";
      return;
    }

    if (typeof state._powerPlantsShowPipeline === "undefined") {
      state._powerPlantsShowPipeline = true;
    }

    var projects = ensureWorkflowProjects(state);

    var byStage = {};

    STAGES.forEach(function (s) {
      byStage[s] = [];
    });

    projects.forEach(function (p) {
      var s = p["Workflow Stage"];
      if (byStage[s]) byStage[s].push(p);
    });

    var commissioned = byStage["Commissioned"] || [];

    var completedCap = commissioned.reduce(function (s, p) {
      return s + (Number(p["Capacity (MW)"]) || 0);
    }, 0);

    var completedProvSet = {};

    commissioned.forEach(function (p) {
      if (p["Province"]) completedProvSet[p["Province"]] = true;
    });

    var completedProvCount = Object.keys(completedProvSet).length;

    function sum(arr) {
      return arr.reduce(function (s, p) {
        return s + (Number(p["Capacity (MW)"]) || 0);
      }, 0);
    }

    var uc = byStage["Under Construction"] || [];
    var aw = byStage["Awaiting Commissioning"] || [];
    var fs = byStage["Feasibility Study"] || [];

    var pipelineStats = {
      ucCount: uc.length,
      ucCap: sum(uc),
      awCount: aw.length,
      awCap: sum(aw),
      fsCount: fs.length,
      fsCap: sum(fs),
      totalCap: sum(uc) + sum(aw) + sum(fs)
    };

    var showingPipeline = !!state._powerPlantsShowPipeline;

    var contentSection;

    if (showingPipeline) {
      contentSection =
        "<div class='zp-content-bar'>" +
          "<div class='zp-content-note'>Project pipeline by development stage</div>" +
          "<button id='back-to-chart-btn' class='zp-back-btn'>Back to Chart</button>" +
        "</div>" +

        "<div class='zp-sections-wrap'>" +
          renderPipelineSections(projects) +
        "</div>";
    } else {
      contentSection =
        "<div class='zp-chart-card'>" +
          "<div id='power-plants-chart'></div>" +
        "</div>";
    }

    container.innerHTML =
      "<div class='zp-page'>" +

        "<div class='zp-top-row'>" +
          "<h3 class='zp-title'>" +
            (showingPipeline ? "Power Plant Pipeline" : "Power Plants by Province") +
          "</h3>" +
          buildSaveButton() +
          buildUndoButton(wf) +
          buildRegisterButton() +
          buildOpenMapButton() +
          "<div class='zp-upload-slot'>" +
            buildUploadCard(false) +
          "</div>" +
        "</div>" +

        "<div id='map-launch-status' class='zp-status-line zp-status-line--map'></div>" +
        "<div id='upload-status' class='zp-status-line zp-status-line--upload'></div>" +

        "<div class='zp-kpi-row'>" +
          totalCapacityKpiCard(
            completedCap,
            commissioned.length,
            completedProvCount,
            showingPipeline
          ) +
          pipelineKpiCard(pipelineStats, showingPipeline) +
        "</div>" +

        contentSection +

      "</div>";

    var totalCard = container.querySelector("#total-capacity-kpi-card");

    if (totalCard) {
      totalCard.addEventListener("click", function () {
        state._powerPlantsShowPipeline = false;
        rerender(container, state);
      });
    }

    var pipelineCard = container.querySelector("#pipeline-kpi-card");

    if (pipelineCard) {
      pipelineCard.addEventListener("click", function () {
        state._powerPlantsShowPipeline = !state._powerPlantsShowPipeline;
        rerender(container, state);
      });
    }

    var backBtn = container.querySelector("#back-to-chart-btn");

    if (backBtn) {
      backBtn.addEventListener("click", function () {
        state._powerPlantsShowPipeline = false;
        rerender(container, state);
      });
    }

    if (!showingPipeline) {
      var chartDiv = container.querySelector("#power-plants-chart");

      if (chartDiv && typeof Plotly !== "undefined") {
        var fig = buildPowerPlantsChart(projects);

        Plotly.newPlot(
          chartDiv,
          fig.data,
          fig.layout,
          {
            responsive: true,
            displaylogo: false
          }
        );
      } else if (chartDiv) {
        chartDiv.innerHTML =
          "<div style='padding:30px;text-align:center;color:#94a3b8;font-size:12px;'>Plotly could not be loaded.</div>";
      }
    }

    wireStageButtons(container, state);
    wireUndoButton(container, state);
    wireSaveButton(container);
    wireSectionDownloadButtons(container);
    wireUpload(container, state);
    wireMapButton(container);
    wireRegisterButton(container, state);
  }

  /* =====================================================
     11. UPLOAD EVENTS
  ===================================================== */

  function wireUpload(container, state) {
    var card = container.querySelector("#power-upload-card");

    if (!card) return;

    var fileInput = document.createElement("input");

    fileInput.type = "file";
    fileInput.accept = ".csv,.xlsx,.xls";
    fileInput.style.display = "none";

    card.appendChild(fileInput);

    card.addEventListener("click", function () {
      fileInput.click();
    });

    fileInput.addEventListener("change", function (e) {
      if (e.target.files && e.target.files[0]) {
        handleFile(e.target.files[0], state);
      }

      e.target.value = "";
    });

    card.addEventListener("dragover", function (e) {
      e.preventDefault();
      card.style.backgroundColor = "#eff6ff";
    });

    card.addEventListener("dragleave", function () {
      card.style.backgroundColor = "#f8fafc";
    });

    card.addEventListener("drop", function (e) {
      e.preventDefault();

      card.style.backgroundColor = "#f8fafc";

      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleFile(e.dataTransfer.files[0], state);
      }
    });
  }

  function wireMapButton(container) {
    var btn = container.querySelector("#open-map-btn");

    if (btn) {
      btn.addEventListener("click", function () {
        window.ZambiaApp.navigate("/");
      });
    }
  }

  /* =====================================================
     12. FILE HANDLING
  ===================================================== */

  function handleFile(file, state) {
    if (!file) return;

    var statusEl = document.getElementById("upload-status");
    var isCsv = /\.csv$/i.test(file.name);

    if (statusEl) {
      statusEl.innerHTML =
        "<span style='color:#64748b;font-weight:600;'>Reading " +
        escapeHtml(file.name) + "…</span>";
    }

    if (isCsv) {
      if (typeof Papa === "undefined") {
        if (statusEl) {
          statusEl.innerHTML =
            "<span style='color:#dc2626;font-weight:600;'>PapaParse not loaded.</span>";
        }

        return;
      }

      Papa.parse(file, {
        header: false,
        skipEmptyLines: true,

        complete: function (results) {
          var rows = tableToObjects(results.data);

          processUpload(rows, file.name, state);
        },

        error: function (err) {
          if (statusEl) {
            statusEl.innerHTML =
              "<span style='color:#dc2626;font-weight:600;'>Error: " +
              escapeHtml(err.message) +
              "</span>";
          }
        }
      });

    } else {
      if (typeof XLSX === "undefined") {
        if (statusEl) {
          statusEl.innerHTML =
            "<span style='color:#dc2626;font-weight:600;'>SheetJS not loaded.</span>";
        }

        return;
      }

      var reader = new FileReader();

      reader.onload = function (ev) {
        try {
          var wb = XLSX.read(new Uint8Array(ev.target.result), {
            type: "array"
          });

          var ws = wb.Sheets[wb.SheetNames[0]];

          var table = XLSX.utils.sheet_to_json(ws, {
            header: 1,
            defval: null
          });

          var rows = tableToObjects(table);

          processUpload(rows, file.name, state);

        } catch (err) {
          if (statusEl) {
            statusEl.innerHTML =
              "<span style='color:#dc2626;font-weight:600;'>Error: " +
              escapeHtml(err.message) +
              "</span>";
          }
        }
      };

      reader.onerror = function () {
        if (statusEl) {
          statusEl.innerHTML =
            "<span style='color:#dc2626;font-weight:600;'>Could not read this file.</span>";
        }
      };

      reader.readAsArrayBuffer(file);
    }
  }

  function processUpload(rows, fileName, state) {
    var statusEl = document.getElementById("upload-status");

    if (/under.?construction/i.test(fileName)) {
      var ucParsed = parseUnderConstructionProjects(rows);

      if (!ucParsed.length) {
        if (statusEl) {
          statusEl.innerHTML =
            "<span style='color:#dc2626;font-weight:600;'>No valid under-construction projects found in " +
            escapeHtml(fileName) +
            "</span>";
        }

        return;
      }

      state.underConstructionProjectsDf = ucParsed;
      state._underConstructionAutoloadAttempted = true;
      state._powerPlantsShowPipeline = true;
      state._zpWorkflowDirty = true;

      rerender(state._zpContainer, state);

      return;
    }

    if (/fsbly|feasib/i.test(fileName)) {
      var fsParsed = parseFeasibilityProjects(rows);

      if (!fsParsed.length) {
        if (statusEl) {
          statusEl.innerHTML =
            "<span style='color:#dc2626;font-weight:600;'>No valid feasibility projects found in " +
            escapeHtml(fileName) +
            "</span>";
        }

        return;
      }

      state.feasibilityProjectsDf = fsParsed;
      state._feasibilityAutoloadAttempted = true;
      state._powerPlantsShowPipeline = true;
      state._zpWorkflowDirty = true;

      rerender(state._zpContainer, state);

      return;
    }

    var parsed = parsePowerPlants(rows);

    if (!parsed) {
      if (statusEl) {
        statusEl.innerHTML =
          "<span style='color:#dc2626;font-weight:600;'>Could not parse " +
          escapeHtml(fileName) +
          ". Check that the file contains plant name and capacity columns.</span>";
      }

      return;
    }

    state.powerPlantsDf = parsed;
    state._powerPlantsLoadError = null;
    state._powerPlantsAutoloadAttempted = true;
    state._powerPlantsShowPipeline = true;
    state._zpWorkflowDirty = true;

    rerender(state._zpContainer, state);
  }

  /* =====================================================
     13. TAB REGISTRATION
  ===================================================== */

  window.ZambiaApp.Tabs.power_plants = {
    render: function (container, state) {
      state._zpContainer = container;

      if (
        state.powerPlantsDf &&
        state.powerPlantsDf.length > 0
      ) {
        if (typeof state._powerPlantsShowPipeline === "undefined") {
          state._powerPlantsShowPipeline = true;
        }

        renderLoadedState(container, state);

        var needPipeline =
          (!Array.isArray(state.underConstructionProjectsDf) ||
            !state.underConstructionProjectsDf.length) ||
          (!Array.isArray(state.feasibilityProjectsDf) ||
            !state.feasibilityProjectsDf.length);

        if (needPipeline && !state._powerPlantsInitialLoadPromise) {
          var p1 = autoLoadUnderConstruction(state);
          var p2 = autoLoadFeasibility(state);

          Promise.all([p1, p2]).then(function () {
            rerender(container, state);
          });
        }

      } else {
        renderEmptyState(container, state);
      }
    }
  };

})();