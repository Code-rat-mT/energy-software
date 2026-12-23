window.ZambiaApp = window.ZambiaApp || {};
window.ZambiaApp.Tabs = window.ZambiaApp.Tabs || {};

(function () {
  var PARTNERS = ["MOE", "ZESCO", "REA", "ERB", "Zambezi River"];
  var REA_URL = "data/rea_projects_past.xlsx";

  var TECH_COLORS = {
    "hydro":           ["#e0f2fe", "#0369a1"],
    "mini hydro":      ["#e0f2fe", "#0369a1"],
    "solar":           ["#fef3c7", "#b45309"],
    "solar mini grid": ["#fef3c7", "#b45309"],
    "grid":            ["#dcfce7", "#15803d"],
    "grid extension":  ["#dcfce7", "#15803d"],
    "coal":            ["#f1f5f9", "#475569"],
    "diesel":          ["#fce7f3", "#be185d"]
  };

  var ZRA_STATUS_COLORS = {
    "planned":     ["#e0f2fe", "#0369a1"],
    "ongoing":     ["#fef3c7", "#b45309"],
    "under study": ["#f1f5f9", "#475569"],
    "completed":   ["#dcfce7", "#15803d"]
  };

  var ZRA_PROJECTS = [
    {
      name: "Batoka Gorge Hydroelectric Scheme",
      location: "Zambezi River (Zambia / Zimbabwe border)",
      technology: "Hydro",
      capacity_mw: 2400,
      year: 2034,
      status: "Planned",
      connections: 0,
      description: "Proposed 2,400 MW run-of-river hydro scheme on the Zambezi River at Batoka Gorge, jointly developed by Zambia and Zimbabwe."
    },
    {
      name: "Kariba Rehabilitation Project",
      location: "Kariba Dam, Siavonga (Zambia) / Kariba (Zimbabwe)",
      technology: "Hydro",
      capacity_mw: 1080,
      year: 2025,
      status: "Ongoing",
      connections: 0,
      description: "Rehabilitation of the Kariba Dam and associated hydro infrastructure to restore full generation capacity and improve dam safety."
    }
  ];

  /* ==== Helpers ==== */
  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pill(text, bg, fg) {
    return '<span style="background-color:' + bg + ';color:' + fg + ';padding:2px 8px;' +
      'border-radius:6px;font-size:11px;font-weight:600;display:inline-block;white-space:nowrap;">' +
      escapeHtml(text) + '</span>';
  }

  function detail(label, value) {
    return '<div style="display:flex;gap:8px;padding:4px 0;">' +
      '<span style="font-size:12px;color:#64748b;min-width:110px;font-weight:600;">' + escapeHtml(label) + '</span>' +
      '<span style="font-size:13px;color:#1e293b;">' + escapeHtml(String(value)) + '</span>' +
      '</div>';
  }

  function titleCase(s) {
    return String(s).replace(/\w\S*/g, function (t) {
      return t.charAt(0).toUpperCase() + t.substr(1).toLowerCase();
    });
  }

  function toIntOrDash(v) {
    if (v === undefined || v === null || v === "") return "—";
    if (v instanceof Date && !isNaN(v)) return String(v.getFullYear());
    var n = Number(v);
    if (isNaN(n)) {
      var m = String(v).match(/(\d{4})/);
      return m ? m[1] : String(v);
    }
    return String(Math.floor(n));
  }

  function cleanKey(k) {
    return String(k == null ? "" : k).replace(/^\ufeff/, "").trim();
  }

  function hashString(s) {
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = (h * 0x01000193) >>> 0;
    }
    return s.length + ":" + h.toString(16);
  }

  function hashBytes(ab) {
    var b = new Uint8Array(ab);
    var h = 0x811c9dc5;
    for (var i = 0; i < b.length; i++) {
      h ^= b[i];
      h = (h * 0x01000193) >>> 0;
    }
    return b.length + ":" + h.toString(16);
  }

  /* ==== 2D array -> objects (handles title rows / BOM / messy headers) ==== */
  function tableToObjects(table) {
    if (!table || !table.length) return [];
    var headerIdx = 0;
    var hints = ["province", "project", "initial", "connection", "district", "technology", "sn"];

    for (var r = 0; r < Math.min(table.length, 20); r++) {
      var row = table[r];
      if (!row || row.length < 2) continue;
      var hits = 0;
      for (var c = 0; c < row.length; c++) {
        var cell = String(row[c] == null ? "" : row[c]).toLowerCase();
        if (hints.some(function (h) { return cell.indexOf(h) !== -1; })) hits++;
      }
      if (hits >= 2) { headerIdx = r; break; }
    }

    var headers = (table[headerIdx] || []).map(cleanKey);
    var objs = [];
    for (var i = headerIdx + 1; i < table.length; i++) {
      var tr = table[i];
      if (!tr || !tr.length) continue;
      var obj = {};
      for (var j = 0; j < headers.length; j++) {
        if (headers[j]) obj[headers[j]] = tr[j];
      }
      objs.push(obj);
    }
    return objs;
  }

  function ensureObjectRows(rows) {
    if (!rows || !rows.length) return [];
    if (typeof rows[0] === "object" && !Array.isArray(rows[0])) return rows;
    return tableToObjects(rows);
  }

  function findCol(keys, cands) {
    var lower = {};
    keys.forEach(function (k) { lower[cleanKey(k).toLowerCase()] = k; });
    for (var i = 0; i < cands.length; i++) {
      if (lower[cands[i]]) return lower[cands[i]];
    }
    for (var key in lower) {
      for (var j = 0; j < cands.length; j++) {
        if (key.indexOf(cands[j]) !== -1) return lower[key];
      }
    }
    return null;
  }

  /* ==== Parse REA rows ==== */
  function parseReaRows(input) {
    var rows = ensureObjectRows(input);
    if (!rows.length) return [];

    var keys = Object.keys(rows[0]);
    var snC    = findCol(keys, ["sn", "no", "number", "id", "#"]);
    var nameC  = findCol(keys, ["project name", "project", "name", "site", "title"]);
    var distC  = findCol(keys, ["district", "location", "town", "area"]);
    var techC  = findCol(keys, ["technology", "tech", "type", "fuel"]);
    var connC  = findCol(keys, ["initial connections", "connections", "connection", "conn", "initial"]);
    var yearC  = findCol(keys, ["year", "yr", "date"]);
    var provC  = findCol(keys, ["province", "region", "state"]);

    var result = rows.map(function (r) {
      var rawProv = provC ? r[provC] : "";
      var prov = (rawProv !== undefined && rawProv !== null &&
                  String(rawProv).trim() !== "" &&
                  String(rawProv).toLowerCase() !== "nan")
        ? titleCase(String(rawProv).trim())
        : "Unspecified";

      var rawConn = connC ? r[connC] : 0;
      var conn = Number(String(rawConn == null ? "" : rawConn).replace(/,/g, ""));
      if (isNaN(conn)) conn = 0;

      return {
        SN: snC ? r[snC] : null,
        "Project Name": nameC && r[nameC] != null && String(r[nameC]).trim() !== "" ? String(r[nameC]).trim() : "—",
        District: distC && r[distC] != null && String(r[distC]).trim() !== "" ? String(r[distC]).trim() : "—",
        Technology: techC && r[techC] != null && String(r[techC]).trim() !== "" ? String(r[techC]).trim() : "—",
        "Initial Connections": conn,
        Year: yearC ? r[yearC] : null,
        Province: prov
      };
    });

    result.sort(function (a, b) {
      if (a.Province !== b.Province) return a.Province.localeCompare(b.Province);
      var aSN = (a.SN === undefined || a.SN === null || a.SN === "" || isNaN(Number(a.SN)))
        ? Infinity : Number(a.SN);
      var bSN = (b.SN === undefined || b.SN === null || b.SN === "" || isNaN(Number(b.SN)))
        ? Infinity : Number(b.SN);
      return aSN - bSN;
    });

    return result;
  }

  /* ==== Bar chart ==== */
  function buildProvinceChart(reaData) {
    var totals = {};
    reaData.forEach(function (r) {
      var p = r.Province;
      totals[p] = (totals[p] || 0) + Number(r["Initial Connections"] || 0);
    });
    var entries = Object.keys(totals).map(function (p) {
      return { province: p, value: totals[p] };
    });
    entries.sort(function (a, b) { return b.value - a.value; });

    var trace = {
      type: "bar",
      x: entries.map(function (e) { return e.province; }),
      y: entries.map(function (e) { return e.value; }),
      marker: { color: "#0284c7", line: { color: "#0369a1", width: 1 } },
      text: entries.map(function (e) { return Math.floor(e.value).toLocaleString(); }),
      textposition: "outside",
      cliponaxis: false,
      hovertemplate: "<b>%{x}</b><br>%{y:,} connections<extra></extra>"
    };

    return {
      data: [trace],
      layout: {
        title: {
          text: "Initial Connections by Province",
          font: { size: 16, color: "#0f172a" },
          x: 0.02,
          xanchor: "left"
        },
        xaxis: {
          title: { text: "" },
          tickangle: -20,
          tickfont: { size: 12, color: "#475569" },
          showgrid: false
        },
        yaxis: {
          title: { text: "Connections" },
          tickfont: { size: 11, color: "#64748b" },
          gridcolor: "#e2e8f0",
          zeroline: false
        },
        plot_bgcolor: "#ffffff",
        paper_bgcolor: "#ffffff",
        margin: { l: 60, r: 20, t: 50, b: 80 },
        height: 360,
        bargap: 0.35,
        font: { family: "Inter, system-ui, -apple-system, sans-serif" }
      }
    };
  }

  /* ==== Province cards ==== */
  function buildProvinceCards(reaData) {
    var groups = {};
    reaData.forEach(function (r) {
      if (!groups[r.Province]) groups[r.Province] = [];
      groups[r.Province].push(r);
    });
    var provinces = Object.keys(groups).sort();
    var th = "padding:8px 6px;font-size:11px;font-weight:600;color:#64748b;";

    var cards = provinces.map(function (prov) {
      var rows = groups[prov];
      var count = rows.length;
      var totalConn = rows.reduce(function (s, r) {
        return s + Number(r["Initial Connections"] || 0);
      }, 0);

      var rowsHtml = rows.map(function (r) {
        var snVal = (r.SN === undefined || r.SN === null || r.SN === "" || isNaN(Number(r.SN)))
          ? "" : String(Math.floor(Number(r.SN)));
        var yearVal = toIntOrDash(r.Year);
        var tech = String(r.Technology || "—").trim();
        var tc = TECH_COLORS[tech.toLowerCase()] || ["#e0f2fe", "#0369a1"];
        var conn = Math.floor(Number(r["Initial Connections"]) || 0).toLocaleString();

        return '<tr style="border-bottom:1px solid #f1f5f9;">' +
          '<td style="padding:10px 6px;color:#64748b;font-size:12px;">' + snVal + '</td>' +
          '<td style="padding:10px 6px;font-weight:600;color:#1e293b;font-size:13px;">' + escapeHtml(r["Project Name"]) + '</td>' +
          '<td style="padding:10px 6px;color:#64748b;font-size:12px;">' + escapeHtml(r.District) + '</td>' +
          '<td style="padding:10px 6px;text-align:center;">' + pill(tech, tc[0], tc[1]) + '</td>' +
          '<td style="padding:10px 6px;font-weight:600;color:#1e293b;font-size:13px;text-align:right;">' + conn + '</td>' +
          '<td style="padding:10px 6px;text-align:center;">' + pill(yearVal, "#dcfce7", "#15803d") + '</td>' +
          '</tr>';
      }).join("");

      return '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;' +
        'padding:16px 20px;box-shadow:0 1px 3px rgba(0,0,0,0.04);' +
        'break-inside:avoid;page-break-inside:avoid;margin-bottom:18px;' +
        'display:inline-block;width:100%;vertical-align:top;box-sizing:border-box;">' +
        '<div style="display:flex;justify-content:space-between;align-items:baseline;' +
          'padding-bottom:10px;border-bottom:1px solid #e2e8f0;">' +
          '<div>' +
            '<span style="font-weight:700;font-size:16px;color:#0f172a;margin-right:8px;">' + escapeHtml(prov) + '</span>' +
            '<span style="font-size:12px;color:#64748b;">' + count + ' projects</span>' +
          '</div>' +
          '<div><span style="font-weight:700;font-size:14px;color:#0284c7;">' +
            totalConn.toLocaleString() + ' connections</span></div>' +
        '</div>' +
        '<table style="width:100%;border-collapse:collapse;margin-top:4px;">' +
          '<thead><tr style="border-bottom:1px solid #e2e8f0;">' +
            '<th style="text-align:left;' + th + '">SN</th>' +
            '<th style="text-align:left;' + th + '">Project Name</th>' +
            '<th style="text-align:left;' + th + '">District</th>' +
            '<th style="text-align:center;' + th + '">Tech</th>' +
            '<th style="text-align:right;' + th + '">Connections</th>' +
            '<th style="text-align:center;' + th + '">Year</th>' +
          '</tr></thead>' +
          '<tbody>' + rowsHtml + '</tbody>' +
        '</table>' +
      '</div>';
    }).join("");

    return '<div style="column-width:520px;column-gap:18px;margin-top:18px;">' + cards + '</div>';
  }

  /* ==== ZRA view ==== */
  function buildZraView() {
    if (!ZRA_PROJECTS || ZRA_PROJECTS.length === 0) {
      return '<div style="margin-top:30px;font-size:18px;color:#64748b;">No ZRA projects configured.</div>';
    }

    var cards = ZRA_PROJECTS.map(function (p) {
      var tc = TECH_COLORS[String(p.technology || "").toLowerCase()] || ["#e0f2fe", "#0369a1"];
      var sc = ZRA_STATUS_COLORS[String(p.status || "").toLowerCase()] || ["#f1f5f9", "#475569"];
      var cap = p.capacity_mw ? Number(p.capacity_mw).toLocaleString() + " MW" : "—";

      return '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;' +
        'padding:16px 20px;box-shadow:0 1px 3px rgba(0,0,0,0.04);' +
        'break-inside:avoid;page-break-inside:avoid;margin-bottom:18px;' +
        'display:inline-block;width:100%;vertical-align:top;box-sizing:border-box;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;' +
          'padding-bottom:10px;border-bottom:1px solid #e2e8f0;gap:8px;flex-wrap:wrap;">' +
          '<span style="font-weight:700;font-size:16px;color:#0f172a;">' + escapeHtml(p.name) + '</span>' +
          '<div style="display:flex;gap:6px;">' +
            pill(p.technology || "—", tc[0], tc[1]) +
            pill(p.status || "—", sc[0], sc[1]) +
          '</div>' +
        '</div>' +
        '<div style="margin-top:8px;">' +
          detail("Location", p.location || "—") +
          detail("Capacity", cap) +
          detail("Year", String(p.year || "—")) +
          detail("Connections", Math.floor(Number(p.connections || 0)).toLocaleString()) +
          detail("Description", p.description || "—") +
        '</div>' +
      '</div>';
    }).join("");

    return '<div style="margin-top:18px;font-size:14px;color:#64748b;font-weight:600;">' +
        'Zambezi River Authority — ' + ZRA_PROJECTS.length + ' projects</div>' +
      '<div style="column-width:520px;column-gap:18px;margin-top:10px;">' + cards + '</div>';
  }

  /* ==== REA view ==== */
  function buildReaView(ps) {
    if (!ps.reaData || ps.reaData.length === 0) {
      return '<div style="margin-top:20px;">' +
        '<div id="rea-upload-card" style="width:100%;max-width:620px;height:140px;' +
          'border:2px dashed #94a3b8;border-radius:6px;background:#f8fafc;cursor:pointer;' +
          'display:flex;align-items:center;justify-content:center;margin:0 auto;">' +
          '<div style="font-size:13px;color:#334155;">📁 Drag &amp; Drop or ' +
            '<span style="color:#0066cc;font-weight:600;cursor:pointer;">' +
              'Select REA Excel file (rea_projects_past.xlsx)</span></div>' +
        '</div>' +
        '<div id="rea-upload-status" style="margin-top:12px;text-align:center;font-size:12px;color:#64748b;"></div>' +
        '<div style="text-align:center;font-size:11px;color:#94a3b8;margin-top:8px;">' +
          'Expected columns: SN, Project Name, District, Technology, Initial Connections, Year, Province' +
        '</div>' +
      '</div>';
    }

    return '<div>' +
      '<div style="background:#fff;border:1px solid #e2e8f0;border-radius:10px;' +
        'padding:16px 20px 8px 20px;box-shadow:0 1px 3px rgba(0,0,0,0.04);margin-top:18px;">' +
        '<div id="rea-bar-chart" style="width:100%;height:360px;"></div>' +
      '</div>' +
      buildProvinceCards(ps.reaData) +
      '<div style="font-size:11px;color:#64748b;margin-top:8px;text-align:right;">' +
        ps.reaData.length + ' projects loaded' +
        (ps.reaFileName ? ' from ' + escapeHtml(ps.reaFileName) : '') +
      '</div>' +
    '</div>';
  }

  /* ==== Render partner content area ==== */
  function renderPartnerView(container, state) {
    var ps = state.partners;

    container.querySelectorAll(".partner-btn").forEach(function (btn) {
      var active = btn.dataset.partner === ps.active;
      btn.style.backgroundColor = active ? "#0284c7" : "#ffffff";
      btn.style.color = active ? "#ffffff" : "#1e293b";
    });

    var area = container.querySelector("#partners-content-area");
    if (!area) return;

    if (ps.active === "REA") {
      area.innerHTML = buildReaView(ps);
      wireReaUpload(container, state);

      if (ps.reaData && ps.reaData.length > 0) {
        var chartDiv = document.getElementById("rea-bar-chart");
        if (chartDiv && typeof Plotly !== "undefined") {
          var fig = buildProvinceChart(ps.reaData);
          Plotly.newPlot(chartDiv, fig.data, fig.layout, {
            displayModeBar: false,
            responsive: true
          });
          setTimeout(function () {
            if (Plotly.Plots && Plotly.Plots.resize) Plotly.Plots.resize(chartDiv);
          }, 50);
        }
      }
    } else if (ps.active === "Zambezi River" || ps.active === "ZRA") {
      area.innerHTML = buildZraView();
    } else {
      area.innerHTML = '<div style="margin-top:30px;font-size:18px;color:#64748b;">' +
        escapeHtml(ps.active) + ": To be Updated</div>";
    }
  }

  /* ==== Fetch Excel from server (no infinite loop) ==== */
  function autoLoadRea(container, state, force) {
    var ps = state.partners || (state.partners = {
      active: "REA", reaFile: null, reaData: null, reaFileName: null, reaHash: null, loading: false
    });

    if (ps.loading) return;

    function updateViewWithParsed(parsed, sourceName) {
      ps.reaData = parsed;
      ps.reaFileName = sourceName;
      ps._ready = true;
      // Update buttons / view in place — do NOT call renderRoute() here
      var parent = container.querySelector(".partners-root") || container;
      // Update "Load different Excel" / Refresh buttons by toggling visibility if needed
      var loadDiff = container.querySelector("#rea-load-different-btn");
      if (!loadDiff && parsed && parsed.length > 0) {
        var rightDiv = container.querySelector("#partners-right-buttons");
        if (rightDiv) {
          var btn = document.createElement("button");
          btn.id = "rea-load-different-btn";
          btn.textContent = "📂 Load different Excel…";
          btn.style.cssText = "padding:8px 16px;border-radius:6px;border:1px solid #cbd5e1;background-color:#ffffff;cursor:pointer;font-weight:600;font-family:inherit;";
          btn.addEventListener("click", function () {
            var fileInput = document.createElement("input");
            fileInput.type = "file";
            fileInput.accept = ".xlsx,.xls";
            fileInput.style.display = "none";
            document.body.appendChild(fileInput);
            fileInput.addEventListener("change", function (e) {
              if (e.target.files && e.target.files[0]) {
                ps.active = "REA";
                readReaFile(e.target.files[0], container, state);
              }
              document.body.removeChild(fileInput);
            });
            fileInput.click();
          });
          rightDiv.insertBefore(btn, rightDiv.firstChild);
        }
      }
      renderPartnerView(container, state);
    }

    function failAndFallback(msg) {
      console.warn("[partners] " + msg);

      // Baked fallback
      if (window.ZAMBIA_AUTOLOAD && window.ZAMBIA_AUTOLOAD.reaRows &&
          window.ZAMBIA_AUTOLOAD.reaRows.length > 0) {
        var parsedFallback = parseReaRows(window.ZAMBIA_AUTOLOAD.reaRows);
        if (parsedFallback && parsedFallback.length > 0) {
          updateViewWithParsed(parsedFallback, "rea_projects_past.xlsx (baked fallback)");
          return;
        }
      }
      var el = document.getElementById("rea-upload-status");
      if (el) {
        el.innerHTML = '<span style="color:#dc2626;font-weight:600;">' + msg + "</span>";
      }
      renderPartnerView(container, state);
    }

    // file:// mode: use baked fallback
    if (location.protocol === "file:") {
      if (window.ZAMBIA_AUTOLOAD && window.ZAMBIA_AUTOLOAD.reaRows &&
          window.ZAMBIA_AUTOLOAD.reaRows.length > 0) {
        var parsedFile = parseReaRows(window.ZAMBIA_AUTOLOAD.reaRows);
        if (parsedFile && parsedFile.length > 0) {
          updateViewWithParsed(parsedFile, "rea_projects_past.xlsx (baked)");
          return;
        }
      }
      failAndFallback("Auto-load blocked on file://. Launch via start.bat (http://localhost:8000) or GitHub Pages.");
      return;
    }

    ps.loading = true;
    var statusEl = document.getElementById("rea-upload-status");
    if (statusEl) {
      statusEl.textContent = "⏳ Loading data/rea_projects_past.xlsx…";
      statusEl.style.color = "#64748b";
    }

    var url = REA_URL + (force ? "?_=" + Date.now() : "");
    fetch(url, { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("HTTP " + r.status);
        return r.arrayBuffer();
      })
      .then(function (ab) {
        ps.loading = false;
        if (typeof XLSX === "undefined") throw new Error("SheetJS (XLSX) not loaded");

        var h = hashBytes(ab);
        if (!force && ps.reaHash === h && ps.reaData && ps.reaData.length > 0) {
          // Same file content — nothing to redo
          return;
        }
        ps.reaHash = h;

        var wb = XLSX.read(new Uint8Array(ab), { type: "array" });
        var ws = wb.Sheets[wb.SheetNames[0]];

        // Read 2D array first and detect header row
        var table = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
        console.log("[partners] rea xlsx rows:", table.length, "first rows:", table.slice(0, 5));

        var objects = tableToObjects(table);
        var parsed = parseReaRows(objects);

        var meaningful = parsed.filter(function (row) {
          return (row.Province && row.Province !== "Unspecified") ||
                 Number(row["Initial Connections"] || 0) > 0 ||
                 (row["Project Name"] && row["Project Name"] !== "—");
        }).length;

        if (!parsed || parsed.length === 0 || meaningful === 0) {
          console.warn("[partners] Parsed 0 meaningful rows. Headers:", objects[0] ? Object.keys(objects[0]) : "none", "Sample:", objects[0]);
          failAndFallback("Excel loaded but no valid rows. Check column names.");
          return;
        }

        // Keep global cache in sync
        window.ZAMBIA_AUTOLOAD = window.ZAMBIA_AUTOLOAD || {};
        window.ZAMBIA_AUTOLOAD.reaRows = objects;

        updateViewWithParsed(parsed, "rea_projects_past.xlsx (auto)");
      })
      .catch(function (err) {
        ps.loading = false;
        failAndFallback("Failed to load rea_projects_past.xlsx: " + err.message);
      });
  }

  /* ==== Manual upload wiring ==== */
  function wireReaUpload(container, state) {
    var card = container.querySelector("#rea-upload-card");
    if (!card) return;

    var fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = ".xlsx,.xls";
    fileInput.style.display = "none";
    card.appendChild(fileInput);

    card.addEventListener("click", function () { fileInput.click(); });
    fileInput.addEventListener("change", function (e) {
      if (e.target.files && e.target.files[0]) {
        readReaFile(e.target.files[0], container, state);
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
        readReaFile(e.dataTransfer.files[0], container, state);
      }
    });
  }

  function readReaFile(file, container, state) {
    var ps = state.partners;
    var statusEl = container.querySelector("#rea-upload-status");

    if (typeof XLSX === "undefined") {
      if (statusEl) statusEl.innerHTML =
        '<span style="color:#dc2626;font-weight:600;">❌ SheetJS not loaded</span>';
      return;
    }

    var reader = new FileReader();
    reader.onload = function (ev) {
      try {
        var wb = XLSX.read(new Uint8Array(ev.target.result), { type: "array" });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var table = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
        var objects = tableToObjects(table);
        var parsed = parseReaRows(objects);

        if (!parsed || parsed.length === 0) {
          if (statusEl) statusEl.innerHTML =
            '<span style="color:#dc2626;font-weight:600;">❌ No valid rows found</span>';
          return;
        }

        ps.reaFile = file;
        ps.reaData = parsed;
        ps.reaFileName = file.name;
        ps.active = "REA";
        ps._ready = true;
        renderPartnerView(container, state);
      } catch (err) {
        if (statusEl) statusEl.innerHTML =
          '<span style="color:#dc2626;font-weight:600;">❌ Error: ' + err.message + "</span>";
      }
    };
    reader.readAsArrayBuffer(file);
  }

  /* ==== Main render ==== */
  window.ZambiaApp.Tabs.partners = {
    render: function (container, state) {
      window.ZambiaApp.State = window.ZambiaApp.State || {};
      state = state || window.ZambiaApp.State;

      if (!state.partners) {
        state.partners = {
          active: "REA",
          reaFile: null,
          reaData: null,
          reaFileName: null,
          reaHash: null,
          loading: false
        };
      }
      var ps = state.partners;

      // If auto_data.js cleared reaData because the Excel changed, reset our tracking
      // (and let the fetch below re-populate it)
      if (!ps.reaData && !ps.reaFile) {
        ps.reaHash = null;
      }

      var buttonsHtml = PARTNERS.map(function (p) {
        var active = p === ps.active;
        var bg = active ? "#0284c7" : "#ffffff";
        var color = active ? "#ffffff" : "#1e293b";
        return '<button class="partner-btn" data-partner="' + escapeHtml(p) + '" style="' +
          'padding:8px 16px;border-radius:6px;border:1px solid #cbd5e1;' +
          'background-color:' + bg + ';color:' + color + ';cursor:pointer;' +
          'font-weight:600;font-family:inherit;">' + escapeHtml(p) + "</button>";
      }).join("");

      var hasData = ps.reaData && ps.reaData.length > 0;
      var rightButtons =
        (hasData
          ? '<button id="rea-load-different-btn" style="padding:8px 16px;border-radius:6px;' +
            'border:1px solid #cbd5e1;background-color:#ffffff;cursor:pointer;font-weight:600;' +
            'font-family:inherit;">📂 Load different Excel…</button>'
          : "") +
        '<button id="refresh-rea-btn" style="padding:8px 16px;border-radius:6px;' +
          'border:1px solid #cbd5e1;background-color:#ffffff;cursor:pointer;font-weight:600;' +
          'font-family:inherit;' + (hasData ? "" : "margin-left:auto;") + '">🔄 Refresh Excel</button>';

      container.innerHTML =
        '<div class="partners-root" style="padding:20px;background:#f8fafc;min-height:100vh;' +
          'font-family:Inter,system-ui,-apple-system,sans-serif;">' +
          '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">' +
            buttonsHtml +
            '<div id="partners-right-buttons" style="margin-left:auto;display:flex;gap:8px;">' + rightButtons + "</div>" +
          "</div>" +
          '<div id="partners-content-area"></div>' +
        "</div>";

      // Partner buttons
      container.querySelectorAll(".partner-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          ps.active = btn.dataset.partner;
          renderPartnerView(container, state);
        });
      });

      // "Load different Excel"
      var loadDiffBtn = container.querySelector("#rea-load-different-btn");
      if (loadDiffBtn) {
        loadDiffBtn.addEventListener("click", function () {
          var fileInput = document.createElement("input");
          fileInput.type = "file";
          fileInput.accept = ".xlsx,.xls";
          fileInput.style.display = "none";
          document.body.appendChild(fileInput);
          fileInput.addEventListener("change", function (e) {
            if (e.target.files && e.target.files[0]) {
              ps.active = "REA";
              readReaFile(e.target.files[0], container, state);
            }
            document.body.removeChild(fileInput);
          });
          fileInput.click();
        });
      }

      // "Refresh Excel"
      var refreshBtn = container.querySelector("#refresh-rea-btn");
      if (refreshBtn) {
        refreshBtn.addEventListener("click", function () {
          ps.active = "REA";
          if (ps.reaFile) {
            readReaFile(ps.reaFile, container, state);
          } else {
            autoLoadRea(container, state, true);
          }
        });
      }

      // Sync placeholder from baked ZAMBIA_AUTOLOAD if available (so UI isn't blank before fetch resolves)
      if ((!ps.reaData || ps.reaData.length === 0) &&
          window.ZAMBIA_AUTOLOAD && window.ZAMBIA_AUTOLOAD.reaRows &&
          window.ZAMBIA_AUTOLOAD.reaRows.length > 0) {
        var parsedSync = parseReaRows(window.ZAMBIA_AUTOLOAD.reaRows);
        if (parsedSync && parsedSync.length > 0) {
          ps.reaData = parsedSync;
          ps.reaFileName = "rea_projects_past.xlsx (cached)";
        }
      }

      renderPartnerView(container, state);

      // On http(s): always fetch the real Excel from server (unless user uploaded a local file)
      if (location.protocol !== "file:" && !ps.reaFile) {
        autoLoadRea(container, state, false);
      }
    }
  };
})();