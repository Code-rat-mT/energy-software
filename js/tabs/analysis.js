window.ZambiaApp = window.ZambiaApp || {};
window.ZambiaApp.Tabs = window.ZambiaApp.Tabs || {};

(function () {

    "use strict";

    /* =====================================================
       CONFIGURATION
    ===================================================== */

    const FILES = {
        generation: [
            "data/ministry_electricity_generation_register.xlsx",
            "data/ministry_electricity_generation_register.csv"
        ],

        construction: [
            "data/pipeline_projects_underconstruction.xlsx"
        ],

        feasibility: [
            "data/pipeline_projects_fsbly.xlsx"
        ]
    };

    const TECHNOLOGIES = [
        "Hydro",
        "Solar",
        "Coal",
        "HFO",
        "Diesel",
        "Other"
    ];

    const STATUSES = [
        "Completed",
        "Under Construction",
        "Planned"
    ];

    const COLORS = {
        Hydro: "#2563eb",
        Solar: "#f59e0b",
        Coal: "#475569",
        HFO: "#c2410c",
        Diesel: "#9333ea",
        Other: "#10b981"
    };

    const STATUS_COLORS = {
        "Completed": "#16a34a",
        "Under Construction": "#f59e0b",
        "Planned": "#64748b"
    };

    // Illustrative energy-mix scenario, not official forecasts.
    const ENERGY_MIX_PROJECTION = {
        years: [
            2026, 2027, 2028, 2029, 2030,
            2031, 2032, 2033, 2034, 2035,
            2036, 2037, 2038, 2039, 2040
        ],

        hydro: [
            60, 55, 50, 45, 40,
            39, 38, 37.5, 37, 36,
            36, 35.5, 35, 35, 35
        ],

        solar: [
            20, 22, 25, 29, 33,
            34, 35, 36, 37, 38,
            39, 40, 41, 42, 43
        ],

        other: [
            20, 23, 25, 26, 27,
            27, 27, 26.5, 26, 26,
            25, 24.5, 24, 23, 22
        ]
    };

    let cachedData = null;
    let loadingPromise = null;


    /* =====================================================
       GENERAL HELPERS
    ===================================================== */

    function clean(value) {
        return String(value ?? "").trim();
    }


    function normalizeHeader(value) {
        return clean(value)
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "");
    }


    function escapeHTML(value) {
        return String(value ?? "").replace(/[&<>"']/g, function (char) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[char];
        });
    }


    function number(value) {

        if (typeof value === "number") {
            return Number.isFinite(value) ? value : 0;
        }

        let text = clean(value);

        if (!text) return 0;

        text = text.replace(/,/g, "");

        const expression = text
            .replace(/[xX×]/g, "*")
            .replace(/MW/gi, "")
            .trim();

        if (/^[\d.\s+*()-]+$/.test(expression)) {
            try {
                const result = Function(
                    '"use strict"; return (' + expression + ')'
                )();

                if (Number.isFinite(result) && result >= 0) {
                    return result;
                }
            } catch (error) {
                // Continue to ordinary numeric extraction.
            }
        }

        const match = text.match(/[\d.]+/);

        return match ? Number(match[0]) || 0 : 0;
    }


    function formatMW(value) {
        return number(value).toLocaleString("en-US", {
            maximumFractionDigits: 2
        }) + " MW";
    }


    function findValue(row, aliases) {

        const keys = Object.keys(row);

        for (const alias of aliases) {

            const target = normalizeHeader(alias);

            const key = keys.find(function (candidate) {
                return normalizeHeader(candidate) === target;
            });

            if (key !== undefined && clean(row[key]) !== "") {
                return row[key];
            }
        }

        return "";
    }


    /* =====================================================
       TECHNOLOGY CLASSIFICATION
    ===================================================== */

    function getTechnology(value, plantName) {

        const text = (
            clean(value) + " " + clean(plantName)
        ).toLowerCase();

        if (/hydro|hydroelectric|hydropower/.test(text)) {
            return "Hydro";
        }

        if (/solar|photovoltaic|pv/.test(text)) {
            return "Solar";
        }

        if (/coal/.test(text)) {
            return "Coal";
        }

        if (/hfo|heavy fuel|fuel oil/.test(text)) {
            return "HFO";
        }

        if (/diesel|genset/.test(text)) {
            return "Diesel";
        }

        return "Other";
    }


    /* =====================================================
       STATUS CLASSIFICATION
    ===================================================== */

    function getStatus(value, forcedStatus) {

        if (forcedStatus) {
            return forcedStatus;
        }

        const text = clean(value).toLowerCase();

        if (
            /under construction|construction|ongoing|in progress/.test(text)
        ) {
            return "Under Construction";
        }

        if (
            /planned|proposed|feasibility|pipeline|not started/.test(text)
        ) {
            return "Planned";
        }

        if (
            /complete|operational|commissioned|commissioning|existing/.test(text)
        ) {
            return "Completed";
        }

        return "Completed";
    }


    /* =====================================================
       NORMALISE EXCEL RECORDS
    ===================================================== */

    function normalizeRecords(rows, forcedStatus) {

        return rows.map(function (row) {

            const name = findValue(row, [
                "Plant Name",
                "Project Name",
                "Name",
                "Power Plant",
                "Facility Name",
                "Station Name"
            ]);

            const owner = findValue(row, [
                "Owner",
                "Developer",
                "Project Owner",
                "Company",
                "Implementing Agency"
            ]);

            const rawTechnology = findValue(row, [
                "Type",
                "Technology",
                "Generation Type",
                "Source",
                "Fuel Type",
                "Plant Type"
            ]);

            const rawCapacity = findValue(row, [
                "Capacity (MW)",
                "Capacity MW",
                "Installed Capacity (MW)",
                "Installed Capacity",
                "Generation Capacity",
                "Capacity",
                "MW"
            ]);

            const province = findValue(row, [
                "Province",
                "Location Province"
            ]);

            const district = findValue(row, [
                "District",
                "Location District"
            ]);

            const rawStatus = findValue(row, [
                "Status",
                "Project Status",
                "Implementation Status",
                "Development Status"
            ]);

            return {
                name: clean(name) || "Unnamed project",
                owner: clean(owner) || "Not specified",
                technology: getTechnology(rawTechnology, name),
                capacity: number(rawCapacity),
                province: clean(province) || "Not specified",
                district: clean(district) || "Not specified",
                status: getStatus(rawStatus, forcedStatus),
                rawStatus: clean(rawStatus)
            };

        }).filter(function (record) {
            return record.capacity > 0;
        });

    }


    /* =====================================================
       FILE LOADING
    ===================================================== */

    async function fetchWorkbook(path) {

        const response = await fetch(path, {
            cache: "no-cache"
        });

        if (!response.ok) {
            throw new Error(
                "Could not load " + path + " (" + response.status + ")"
            );
        }

        return await response.arrayBuffer();
    }


    async function loadExcel(path, forcedStatus) {

        if (!window.XLSX) {
            throw new Error(
                "SheetJS is not loaded. Check xlsx.full.min.js in index.html."
            );
        }

        const buffer = await fetchWorkbook(path);

        const workbook = XLSX.read(buffer, {
            type: "array"
        });

        const sheetName = workbook.SheetNames[0];

        if (!sheetName) {
            throw new Error("No worksheet found in " + path);
        }

        const worksheet = workbook.Sheets[sheetName];

        const rows = XLSX.utils.sheet_to_json(worksheet, {
            defval: "",
            raw: false
        });

        return normalizeRecords(rows, forcedStatus);
    }


    async function loadCSV(path) {

        if (!window.Papa) {
            throw new Error("PapaParse is not loaded.");
        }

        const response = await fetch(path, {
            cache: "no-cache"
        });

        if (!response.ok) {
            throw new Error("Could not load " + path);
        }

        const csvText = await response.text();

        const parsed = Papa.parse(csvText, {
            header: true,
            skipEmptyLines: true
        });

        return normalizeRecords(parsed.data || []);
    }


    async function loadFirstAvailable(paths, forcedStatus, csvFallback) {

        let lastError = null;

        for (const path of paths) {

            try {

                if (path.toLowerCase().endsWith(".csv")) {
                    return await loadCSV(path);
                }

                return await loadExcel(path, forcedStatus);

            } catch (error) {

                lastError = error;

            }

        }

        if (csvFallback) {

            try {
                return await loadCSV(csvFallback);
            } catch (error) {
                lastError = error;
            }

        }

        throw lastError || new Error("No data file could be loaded.");
    }


    /* =====================================================
       LOAD ALL ANALYSIS DATA

       Independent of the Power Plants tab.
    ===================================================== */

    async function loadAnalysisData() {

        const results = await Promise.allSettled([

            loadFirstAvailable(
                FILES.generation,
                null,
                "data/ministry_electricity_generation_register.csv"
            ),

            loadFirstAvailable(
                FILES.construction,
                "Under Construction"
            ),

            loadFirstAvailable(
                FILES.feasibility,
                "Planned"
            )

        ]);

        const generation = results[0];
        const construction = results[1];
        const feasibility = results[2];

        const errors = [];

        if (generation.status === "rejected") {
            errors.push("Generation register: " + generation.reason.message);
        }

        if (construction.status === "rejected") {
            errors.push("Under-construction projects: " + construction.reason.message);
        }

        if (feasibility.status === "rejected") {
            errors.push("Feasibility projects: " + feasibility.reason.message);
        }

        if (generation.status === "rejected") {
            throw new Error(errors.join("\n"));
        }

        const mainRegister = generation.value;

        const constructionRecords =
            construction.status === "fulfilled" &&
            construction.value.length > 0
                ? construction.value
                : mainRegister.filter(function (record) {
                    return record.status === "Under Construction";
                });

        const feasibilityRecords =
            feasibility.status === "fulfilled" &&
            feasibility.value.length > 0
                ? feasibility.value
                : mainRegister.filter(function (record) {
                    return record.status === "Planned";
                });

        const completedRecords = mainRegister.filter(function (record) {
            return record.status === "Completed";
        });

        const data = {
            completed: completedRecords,
            construction: constructionRecords,
            planned: feasibilityRecords,
            warnings: errors.filter(function (message) {
                return !message.startsWith("Generation register:");
            })
        };

        if (window.ZambiaApp && window.ZambiaApp.State) {

            window.ZambiaApp.State.powerPlantsDf = mainRegister.map(
                function (record) {
                    return {
                        "Plant Name": record.name,
                        "Owner": record.owner,
                        "Type": record.technology,
                        "Capacity (MW)": record.capacity,
                        "Province": record.province,
                        "District": record.district,
                        "Status": record.status,
                        "Raw Status": record.rawStatus
                    };
                }
            );

            window.ZambiaApp.State.underConstructionProjectsDf =
                constructionRecords;

            window.ZambiaApp.State.feasibilityProjectsDf =
                feasibilityRecords;
        }

        return data;
    }


    function ensureDataLoaded() {

        if (cachedData) {
            return Promise.resolve(cachedData);
        }

        if (!loadingPromise) {

            loadingPromise = loadAnalysisData()
                .then(function (data) {

                    cachedData = data;

                    return data;

                })
                .catch(function (error) {

                    loadingPromise = null;

                    throw error;

                });

        }

        return loadingPromise;
    }


    /* =====================================================
       CALCULATIONS
    ===================================================== */

    function sumCapacity(records) {

        return records.reduce(function (total, record) {
            return total + record.capacity;
        }, 0);

    }


    function buildTechnologyTotals(records) {

        const totals = {};

        TECHNOLOGIES.forEach(function (technology) {
            totals[technology] = 0;
        });

        records.forEach(function (record) {

            totals[record.technology] += record.capacity;

        });

        return totals;
    }


    function buildKPIs(data) {

        const operational = sumCapacity(data.completed);
        const construction = sumCapacity(data.construction);
        const planned = sumCapacity(data.planned);

        const totalPipeline = construction + planned;

        const totalPotential = operational + totalPipeline;

        const solarCapacity =
            buildTechnologyTotals(data.completed).Solar;

        const solarShare = operational > 0
            ? (solarCapacity / operational) * 100
            : 0;

        return {
            operational: operational,
            construction: construction,
            planned: planned,
            pipeline: totalPipeline,
            totalPotential: totalPotential,
            plantCount: data.completed.length,
            constructionCount: data.construction.length,
            plannedCount: data.planned.length,
            solarShare: solarShare
        };
    }


    /* =====================================================
       KPI CARDS
    ===================================================== */

    function renderKPIs(kpis) {

        const cards = [

            {
                label: "Operational Capacity",
                value: formatMW(kpis.operational),
                description: kpis.plantCount + " completed facilities",
                icon: "⚡"
            },

            {
                label: "Under Construction",
                value: formatMW(kpis.construction),
                description: kpis.constructionCount + " projects",
                icon: "🏗"
            },

            {
                label: "Planned Capacity",
                value: formatMW(kpis.planned),
                description: kpis.plannedCount + " planned projects",
                icon: "📋"
            },

            {
                label: "Total Pipeline",
                value: formatMW(kpis.pipeline),
                description: "Construction and planned capacity",
                icon: "📈"
            }

        ];

        return cards.map(function (card) {

            return `
                <article class="analysis-kpi-card">

                    <div class="analysis-kpi-top">
                        <span class="analysis-kpi-label">
                            ${card.label}
                        </span>

                        <span class="analysis-kpi-icon">
                            ${card.icon}
                        </span>
                    </div>

                    <div class="analysis-kpi-value">
                        ${card.value}
                    </div>

                    <div class="analysis-kpi-description">
                        ${card.description}
                    </div>

                </article>
            `;

        }).join("");

    }


    /* =====================================================
       DONUT CHART
    ===================================================== */

    function renderDonutChart(data) {

        const totals = buildTechnologyTotals(data.completed);

        const labels = TECHNOLOGIES.filter(function (technology) {
            return totals[technology] > 0;
        });

        const values = labels.map(function (technology) {
            return totals[technology];
        });

        if (!labels.length) {
            document.getElementById("analysis-donut").innerHTML =
                '<div class="analysis-no-chart-data">No operational capacity data available.</div>';
            return;
        }

        Plotly.newPlot(
            "analysis-donut",
            [{
                type: "pie",
                hole: 0.65,
                labels: labels,
                values: values,
                marker: {
                    colors: labels.map(function (technology) {
                        return COLORS[technology];
                    })
                },
                textinfo: "label+percent",
                hovertemplate: "%{label}<br>%{value:,.2f} MW<extra></extra>"
            }],
            {
                margin: {
                    t: 15,
                    b: 15,
                    l: 15,
                    r: 15
                },
                showlegend: true,
                legend: {
                    orientation: "h",
                    y: -0.12
                },
                paper_bgcolor: "transparent",
                plot_bgcolor: "transparent",
                font: {
                    family: "Inter, sans-serif",
                    color: "#475569"
                }
            },
            {
                responsive: true,
                displayModeBar: false
            }
        );

    }


    /* =====================================================
       TECHNOLOGY / STATUS CHART
    ===================================================== */

    function renderTechnologyChart(data) {

        const completed = buildTechnologyTotals(data.completed);
        const construction = buildTechnologyTotals(data.construction);
        const planned = buildTechnologyTotals(data.planned);

        const traces = [

            {
                name: "Completed",
                x: TECHNOLOGIES,
                y: TECHNOLOGIES.map(function (technology) {
                    return completed[technology];
                }),
                type: "bar",
                marker: {
                    color: STATUS_COLORS.Completed
                }
            },

            {
                name: "Under Construction",
                x: TECHNOLOGIES,
                y: TECHNOLOGIES.map(function (technology) {
                    return construction[technology];
                }),
                type: "bar",
                marker: {
                    color: STATUS_COLORS["Under Construction"]
                }
            },

            {
                name: "Planned",
                x: TECHNOLOGIES,
                y: TECHNOLOGIES.map(function (technology) {
                    return planned[technology];
                }),
                type: "bar",
                marker: {
                    color: STATUS_COLORS.Planned
                }
            }

        ];

        Plotly.newPlot(
            "analysis-technology-chart",
            traces,
            {
                barmode: "group",
                margin: {
                    t: 15,
                    b: 50,
                    l: 65,
                    r: 15
                },
                xaxis: {
                    title: "",
                    fixedrange: false
                },
                yaxis: {
                    title: "Capacity (MW)",
                    rangemode: "tozero"
                },
                legend: {
                    orientation: "h",
                    y: 1.12
                },
                paper_bgcolor: "transparent",
                plot_bgcolor: "transparent",
                font: {
                    family: "Inter, sans-serif",
                    color: "#475569"
                }
            },
            {
                responsive: true,
                displayModeBar: false
            }
        );

    }


    /* =====================================================
       PROJECTED ENERGY MIX LINE CHART
    ===================================================== */

    function renderEnergyMixChart() {

        const projection = ENERGY_MIX_PROJECTION;

        const traces = [

            {
                x: projection.years,
                y: projection.hydro,
                type: "scatter",
                mode: "lines",
                name: "Hydro",
                line: {
                    color: "#2563eb",
                    width: 3,
                    shape: "spline",
                    smoothing: 0.7
                },
                hovertemplate: "Year %{x}<br>Hydro: %{y}%<extra></extra>"
            },

            {
                x: projection.years,
                y: projection.solar,
                type: "scatter",
                mode: "lines",
                name: "Solar",
                line: {
                    color: "#eab308",
                    width: 3,
                    shape: "spline",
                    smoothing: 0.7
                },
                hovertemplate: "Year %{x}<br>Solar: %{y}%<extra></extra>"
            },

            {
                x: projection.years,
                y: projection.other,
                type: "scatter",
                mode: "lines",
                name: "Other Sources",
                line: {
                    color: "#16a34a",
                    width: 3,
                    shape: "spline",
                    smoothing: 0.7
                },
                hovertemplate: "Year %{x}<br>Other Sources: %{y}%<extra></extra>"
            }

        ];

        Plotly.newPlot(
            "analysis-energy-mix-chart",
            traces,
            {
                margin: {
                    t: 20,
                    b: 55,
                    l: 55,
                    r: 20
                },

                xaxis: {
                    title: "Year",
                    tickmode: "linear",
                    dtick: 2,
                    tickfont: {
                        size: 11
                    },
                    gridcolor: "#f1f5f9",
                    zeroline: false
                },

                yaxis: {
                    title: "Share (%)",
                    range: [0, 70],
                    ticksuffix: "%",
                    dtick: 10,
                    tickfont: {
                        size: 11
                    },
                    gridcolor: "#e2e8f0",
                    zeroline: false
                },

                legend: {
                    orientation: "h",
                    x: 0,
                    y: 1.12,
                    font: {
                        size: 11
                    }
                },

                hovermode: "x unified",

                paper_bgcolor: "transparent",
                plot_bgcolor: "transparent",

                font: {
                    family: "Inter, sans-serif",
                    color: "#475569"
                }
            },
            {
                responsive: true,
                displayModeBar: false
            }
        );

    }


    /* =====================================================
       TECHNOLOGY TABLE
    ===================================================== */

    function renderTechnologyTable(data) {

        const completed = buildTechnologyTotals(data.completed);
        const construction = buildTechnologyTotals(data.construction);
        const planned = buildTechnologyTotals(data.planned);

        const rows = TECHNOLOGIES.map(function (technology) {

            const total =
                completed[technology] +
                construction[technology] +
                planned[technology];

            return `
                <tr>

                    <td>
                        <span
                            class="analysis-tech-dot"
                            style="background:${COLORS[technology]}"
                        ></span>

                        ${technology}
                    </td>

                    <td>${formatMW(completed[technology])}</td>

                    <td>${formatMW(construction[technology])}</td>

                    <td>${formatMW(planned[technology])}</td>

                    <td><strong>${formatMW(total)}</strong></td>

                </tr>
            `;

        }).join("");

        return `
            <div class="analysis-table-wrapper">

                <table class="analysis-table">

                    <thead>
                        <tr>
                            <th>Technology</th>
                            <th>Operational</th>
                            <th>Under Construction</th>
                            <th>Planned</th>
                            <th>Total Potential</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${rows}
                    </tbody>

                </table>

            </div>
        `;

    }


    /* =====================================================
       INSIGHTS
    ===================================================== */

    function buildInsights(data, kpis) {

        const technologyTotals = buildTechnologyTotals(data.completed);

        const leadingTechnology = TECHNOLOGIES.reduce(
            function (leading, technology) {

                return technologyTotals[technology] >
                    technologyTotals[leading]
                        ? technology
                        : leading;

            },
            TECHNOLOGIES[0]
        );

        const insights = [];

        if (kpis.operational > 0) {

            insights.push(
                "Operational capacity currently stands at " +
                formatMW(kpis.operational) +
                ", across " + kpis.plantCount +
                " completed facilities."
            );

            insights.push(
                leadingTechnology +
                " is the largest contributor to operational capacity."
            );

            insights.push(
                "Solar contributes " +
                kpis.solarShare.toFixed(1) +
                "% of operational capacity."
            );

        } else {

            insights.push(
                "No completed generation capacity was identified in the loaded register."
            );

        }

        if (kpis.pipeline > 0) {

            insights.push(
                "The development pipeline contains " +
                formatMW(kpis.pipeline) +
                " of potential additional capacity."
            );

        }

        if (kpis.constructionCount > 0) {

            insights.push(
                data.construction.length +
                " projects are recorded as under construction."
            );

        }

        if (kpis.plannedCount > 0) {

            insights.push(
                data.planned.length +
                " projects are recorded in the planned or feasibility pipeline."
            );

        }

        return insights;

    }


    /* =====================================================
       MAIN DASHBOARD
    ===================================================== */

    function renderDashboard(container, data) {

        const kpis = buildKPIs(data);

        container.innerHTML = `

            <section class="analysis-dashboard">

                <div class="analysis-heading">

                    <div>
                        <span class="analysis-eyebrow">
                            ELECTRICITY SECTOR
                        </span>

                        <h2>Generation Analysis</h2>

                        <p>
                            Overview of operational generation capacity
                            and the electricity project development pipeline.
                        </p>
                    </div>

                    <div class="analysis-data-status">
                        <span class="analysis-status-dot"></span>
                        Data loaded
                    </div>

                </div>


                ${data.warnings.length ? `
                    <div class="analysis-warning">
                        <strong>Data loading notice</strong>
                        <ul>
                            ${data.warnings.map(function (warning) {
                                return `<li>${escapeHTML(warning)}</li>`;
                            }).join("")}
                        </ul>
                    </div>
                ` : ""}


                <div class="analysis-kpi-grid">

                    ${renderKPIs(kpis)}

                </div>


                <div class="analysis-chart-grid">

                    <section class="analysis-panel">

                        <div class="analysis-panel-heading">

                            <div>
                                <h3>Operational Generation Mix</h3>

                                <p>
                                    Distribution of completed generation capacity.
                                </p>
                            </div>

                        </div>

                        <div
                            id="analysis-donut"
                            class="analysis-chart"
                        ></div>

                    </section>


                    <section class="analysis-panel">

                        <div class="analysis-panel-heading">

                            <div>
                                <h3>Capacity by Technology</h3>

                                <p>
                                    Comparison across project implementation stages.
                                </p>
                            </div>

                        </div>

                        <div
                            id="analysis-technology-chart"
                            class="analysis-chart"
                        ></div>

                    </section>

                </div>


                <section class="analysis-panel analysis-table-panel">

                    <div class="analysis-panel-heading">

                        <div>
                            <h3>Technology Capacity Breakdown</h3>

                            <p>
                                Generation capacity by technology and project status.
                            </p>
                        </div>

                    </div>

                    ${renderTechnologyTable(data)}

                    <p class="analysis-table-note">
                        Total potential capacity combines operational,
                        under-construction and planned capacity. It is not
                        equivalent to currently available generation.
                    </p>

                </section>


                <section class="analysis-panel analysis-insights-panel">

                    <div class="analysis-panel-heading">

                        <div>
                            <h3>Projected Energy Mix (2026–2040)</h3>

                            <p>
                                Illustrative scenario showing a gradual shift
                                in the national energy mix.
                            </p>
                        </div>

                    </div>

                    <div
                        id="analysis-energy-mix-chart"
                        class="analysis-chart"
                        style="height:360px;"
                    ></div>

                    <p class="analysis-table-note">
                        Illustrative scenario only. These values are not
                        measured data or official government forecasts.
                    </p>

                </section>

            </section>

        `;

        renderDonutChart(data);
        renderTechnologyChart(data);
        renderEnergyMixChart();

    }


    /* =====================================================
       LOADING AND ERROR STATES
    ===================================================== */

    function renderLoading(container) {

        container.innerHTML = `

            <section class="analysis-empty-state">

                <div class="analysis-loading-icon">↻</div>

                <h2>Loading Analysis</h2>

                <p>
                    Retrieving the generation register and project pipeline
                    datasets. This may take a moment.
                </p>

            </section>

        `;

    }


    function renderError(container, error) {

        container.innerHTML = `

            <section class="analysis-empty-state">

                <div class="analysis-error-icon">!</div>

                <h2>Unable to Load Analysis Data</h2>

                <p>
                    The analysis dashboard could not retrieve its data files.
                </p>

                <pre class="analysis-error-message">${
                    escapeHTML(error.message)
                }</pre>

                <button
                    class="analysis-retry-btn"
                    id="analysis-retry-btn"
                >
                    Retry Loading
                </button>

            </section>

        `;

        const retryButton = document.getElementById("analysis-retry-btn");

        if (retryButton) {

            retryButton.addEventListener("click", function () {

                cachedData = null;
                loadingPromise = null;

                render(container, window.ZambiaApp.State);

            });

        }

    }


    /* =====================================================
       TAB REGISTRATION
    ===================================================== */

    function render(container, state) {

        renderLoading(container);

        ensureDataLoaded()
            .then(function (data) {

                renderDashboard(container, data);

            })
            .catch(function (error) {

                console.error(
                    "Analysis data loading failed:",
                    error
                );

                renderError(container, error);

            });

    }


    window.ZambiaApp.Tabs.analysis = {
        render: render,
        ensureDataLoaded: ensureDataLoaded
    };


})();
