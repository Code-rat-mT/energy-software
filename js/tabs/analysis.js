
/* ==========================================================================
   ZAMBIA ELECTRIFICATION MONITORING SYSTEM
   ANALYSIS TAB — analysis.js
   Uses shared data from power_plants.js
   ========================================================================== */

(function () {
    'use strict';

    window.ZambiaApp = window.ZambiaApp || {};
    window.ZambiaApp.Tabs = window.ZambiaApp.Tabs || {};

    /* ---------------------------------------------------------
       TECHNOLOGY CONFIGURATION
    --------------------------------------------------------- */

    var TECH_CATEGORIES = [
        "Hydro",
        "Solar",
        "Coal",
        "HFO",
        "Diesel",
        "Other"
    ];

    var TECH_COLORS = {
        "Hydro": "#2563eb",
        "Solar": "#f59e0b",
        "Coal": "#475569",
        "HFO": "#c2410c",
        "Diesel": "#9333ea",
        "Other": "#10b981"
    };

    var STATUS_CATEGORIES = [
        "Completed",
        "Under Construction",
        "Planned"
    ];

    var STATUS_COLORS = {
        "Completed": "#10b981",
        "Under Construction": "#f59e0b",
        "Planned": "#94a3b8"
    };


    /* ---------------------------------------------------------
       GENERAL HELPERS
    --------------------------------------------------------- */

    function number(value) {
        var n = Number(value);
        return isFinite(n) ? n : 0;
    }

    function formatMW(value) {
        return number(value).toLocaleString("en-US", {
            minimumFractionDigits: 1,
            maximumFractionDigits: 1
        });
    }

    function escapeHTML(value) {
        return String(value == null ? "" : value).replace(/[&<>"']/g, function (c) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            }[c];
        });
    }

    function getType(plant) {
        var raw = String(plant["Type"] || "Other").trim().toLowerCase();

        if (raw === "hydro") return "Hydro";
        if (raw === "solar") return "Solar";
        if (raw === "coal") return "Coal";
        if (raw === "hfo") return "HFO";
        if (raw === "diesel") return "Diesel";

        return "Other";
    }

    function getCapacity(plant) {
        return number(plant["Capacity (MW)"]);
    }


    /* ---------------------------------------------------------
       DATA COLLECTION

       Completed plants come from the main register.

       Pipeline datasets are taken from their dedicated shared
       state arrays when available, otherwise from the main
       register's status values.
    --------------------------------------------------------- */

    function getAnalysisData(state) {

        var plants = Array.isArray(state.powerPlantsDf)
            ? state.powerPlantsDf
            : [];

        var completed = plants.filter(function (p) {
            return p["Status"] === "Completed";
        });

        var underConstruction =
            Array.isArray(state.underConstructionProjectsDf) &&
            state.underConstructionProjectsDf.length > 0
                ? state.underConstructionProjectsDf.slice()
                : plants.filter(function (p) {
                    return p["Status"] === "Under Construction";
                });

        var planned =
            Array.isArray(state.feasibilityProjectsDf) &&
            state.feasibilityProjectsDf.length > 0
                ? state.feasibilityProjectsDf.slice()
                : plants.filter(function (p) {
                    return p["Status"] === "Planned";
                });

        return {
            completed: completed,
            underConstruction: underConstruction,
            planned: planned
        };
    }


    /* ---------------------------------------------------------
       CALCULATE TECHNOLOGY TOTALS
    --------------------------------------------------------- */

    function buildTechnologyTotals(data) {

        var totals = {};

        TECH_CATEGORIES.forEach(function (tech) {
            totals[tech] = {
                completed: 0,
                underConstruction: 0,
                planned: 0,
                total: 0
            };
        });

        function addPlants(plants, statusKey) {

            plants.forEach(function (plant) {

                var tech = getType(plant);
                var capacity = getCapacity(plant);

                totals[tech][statusKey] += capacity;
                totals[tech].total += capacity;

            });
        }

        addPlants(data.completed, "completed");
        addPlants(data.underConstruction, "underConstruction");
        addPlants(data.planned, "planned");

        return totals;
    }


    /* ---------------------------------------------------------
       CALCULATE KPI VALUES
    --------------------------------------------------------- */

    function buildKPIs(data) {

        var operationalCapacity = data.completed.reduce(function (sum, p) {
            return sum + getCapacity(p);
        }, 0);

        var constructionCapacity = data.underConstruction.reduce(function (sum, p) {
            return sum + getCapacity(p);
        }, 0);

        var plannedCapacity = data.planned.reduce(function (sum, p) {
            return sum + getCapacity(p);
        }, 0);

        var totalPipeline = constructionCapacity + plannedCapacity;

        var solarCapacity = data.completed
            .filter(function (p) {
                return getType(p) === "Solar";
            })
            .reduce(function (sum, p) {
                return sum + getCapacity(p);
            }, 0);

        var hydroCapacity = data.completed
            .filter(function (p) {
                return getType(p) === "Hydro";
            })
            .reduce(function (sum, p) {
                return sum + getCapacity(p);
            }, 0);

        var solarShare = operationalCapacity > 0
            ? solarCapacity / operationalCapacity * 100
            : 0;

        var hydroShare = operationalCapacity > 0
            ? hydroCapacity / operationalCapacity * 100
            : 0;

        return {
            operationalCapacity: operationalCapacity,
            constructionCapacity: constructionCapacity,
            plannedCapacity: plannedCapacity,
            totalPipeline: totalPipeline,
            operationalCount: data.completed.length,
            constructionCount: data.underConstruction.length,
            plannedCount: data.planned.length,
            solarShare: solarShare,
            hydroShare: hydroShare
        };
    }


    /* ---------------------------------------------------------
       CHART 1 — OPERATIONAL GENERATION MIX
    --------------------------------------------------------- */

    function renderDonutChart(totals) {

        var values = TECH_CATEGORIES.map(function (tech) {
            return totals[tech].completed;
        });

        var labels = TECH_CATEGORIES.filter(function (tech) {
            return totals[tech].completed > 0;
        });

        var filteredValues = labels.map(function (tech) {
            return totals[tech].completed;
        });

        var colors = labels.map(function (tech) {
            return TECH_COLORS[tech];
        });

        var div = document.getElementById("analysis-donut-chart");

        if (!div || typeof Plotly === "undefined") return;

        if (filteredValues.length === 0) {
            div.innerHTML =
                '<div class="analysis-no-chart-data">No operational capacity data available.</div>';
            return;
        }

        Plotly.newPlot(div, [{
            type: "pie",
            labels: labels,
            values: filteredValues,
            hole: 0.58,
            sort: false,
            marker: {
                colors: colors,
                line: {
                    color: "#ffffff",
                    width: 2
                }
            },
            textinfo: "label+percent",
            hovertemplate:
                "<b>%{label}</b><br>" +
                "%{value:,.1f} MW<br>" +
                "%{percent}<extra></extra>"
        }], {
            margin: {
                t: 15,
                b: 15,
                l: 15,
                r: 15
            },
            showlegend: true,
            legend: {
                orientation: "h",
                x: 0.5,
                xanchor: "center",
                y: -0.08,
                font: {
                    size: 11
                }
            },
            paper_bgcolor: "rgba(0,0,0,0)",
            plot_bgcolor: "rgba(0,0,0,0)",
            font: {
                family: "Inter, Arial, sans-serif",
                color: "#475569"
            }
        }, {
            responsive: true,
            displaylogo: false
        });
    }


    /* ---------------------------------------------------------
       CHART 2 — CAPACITY BY TECHNOLOGY AND PROJECT STATUS
    --------------------------------------------------------- */

    function renderTechnologyChart(totals) {

        var div = document.getElementById("analysis-technology-chart");

        if (!div || typeof Plotly === "undefined") return;

        var traces = STATUS_CATEGORIES.map(function (status) {

            var key = status === "Completed"
                ? "completed"
                : status === "Under Construction"
                    ? "underConstruction"
                    : "planned";

            return {
                type: "bar",
                name: status,
                x: TECH_CATEGORIES,
                y: TECH_CATEGORIES.map(function (tech) {
                    return totals[tech][key];
                }),
                marker: {
                    color: STATUS_COLORS[status]
                },
                hovertemplate:
                    "<b>%{x}</b><br>" +
                    status + ": %{y:,.1f} MW" +
                    "<extra></extra>"
            };
        });

        Plotly.newPlot(div, traces, {
            barmode: "group",
            margin: {
                t: 15,
                b: 55,
                l: 60,
                r: 15
            },
            xaxis: {
                title: "",
                tickfont: {
                    size: 11
                }
            },
            yaxis: {
                title: "Capacity (MW)",
                rangemode: "tozero",
                gridcolor: "#e2e8f0",
                zerolinecolor: "#cbd5e1"
            },
            legend: {
                orientation: "h",
                x: 0.5,
                xanchor: "center",
                y: 1.12
            },
            paper_bgcolor: "rgba(0,0,0,0)",
            plot_bgcolor: "rgba(0,0,0,0)",
            font: {
                family: "Inter, Arial, sans-serif",
                color: "#475569"
            }
        }, {
            responsive: true,
            displaylogo: false
        });
    }


    /* ---------------------------------------------------------
       TABLE — TECHNOLOGY CAPACITY BREAKDOWN
    --------------------------------------------------------- */

    function renderTechnologyTable(totals) {

        var rows = TECH_CATEGORIES.map(function (tech) {

            var t = totals[tech];

            if (t.total === 0) return "";

            return `
                <tr>
                    <td>
                        <span class="analysis-tech-dot"
                              style="background:${TECH_COLORS[tech]}"></span>
                        <strong>${tech}</strong>
                    </td>

                    <td>${formatMW(t.completed)}</td>
                    <td>${formatMW(t.underConstruction)}</td>
                    <td>${formatMW(t.planned)}</td>
                    <td><strong>${formatMW(t.total)}</strong></td>
                </tr>
            `;
        }).join("");

        var grandTotals = {
            completed: 0,
            underConstruction: 0,
            planned: 0,
            total: 0
        };

        TECH_CATEGORIES.forEach(function (tech) {
            grandTotals.completed += totals[tech].completed;
            grandTotals.underConstruction += totals[tech].underConstruction;
            grandTotals.planned += totals[tech].planned;
            grandTotals.total += totals[tech].total;
        });

        return `
            <div class="analysis-table-wrapper">
                <table class="analysis-table">

                    <thead>
                        <tr>
                            <th>Technology</th>
                            <th>Operational (MW)</th>
                            <th>Under Construction (MW)</th>
                            <th>Planned (MW)</th>
                            <th>Total Potential (MW)</th>
                        </tr>
                    </thead>

                    <tbody>
                        ${rows || `
                            <tr>
                                <td colspan="5" class="analysis-empty-cell">
                                    No capacity records available.
                                </td>
                            </tr>
                        `}
                    </tbody>

                    <tfoot>
                        <tr>
                            <td>All Technologies</td>
                            <td>${formatMW(grandTotals.completed)}</td>
                            <td>${formatMW(grandTotals.underConstruction)}</td>
                            <td>${formatMW(grandTotals.planned)}</td>
                            <td>${formatMW(grandTotals.total)}</td>
                        </tr>
                    </tfoot>

                </table>
            </div>
        `;
    }


    /* ---------------------------------------------------------
       AUTOMATIC INSIGHTS
    --------------------------------------------------------- */

    function buildInsights(data, kpis, totals) {

        var insights = [];

        if (kpis.operationalCapacity > 0) {

            insights.push(
                "The operational generation register contains " +
                formatMW(kpis.operationalCapacity) +
                " MW across " + kpis.operationalCount +
                " completed plants."
            );

            if (kpis.hydroShare >= 50) {
                insights.push(
                    "Hydropower accounts for " +
                    kpis.hydroShare.toFixed(1) +
                    "% of recorded operational capacity."
                );
            }

            if (kpis.solarShare > 0) {
                insights.push(
                    "Solar accounts for " +
                    kpis.solarShare.toFixed(1) +
                    "% of recorded operational capacity."
                );
            }

        } else {

            insights.push(
                "No completed plant capacity is currently available in the register."
            );
        }

        if (kpis.totalPipeline > 0) {

            insights.push(
                "The recorded development pipeline contains " +
                formatMW(kpis.totalPipeline) +
                " MW: " +
                formatMW(kpis.constructionCapacity) +
                " MW under construction and " +
                formatMW(kpis.plannedCapacity) +
                " MW in feasibility or planned projects."
            );

        } else {

            insights.push(
                "No separate pipeline capacity is currently recorded."
            );
        }

        var largestTech = TECH_CATEGORIES.reduce(function (best, tech) {
            return totals[tech].completed > totals[best].completed
                ? tech
                : best;
        }, TECH_CATEGORIES[0]);

        if (totals[largestTech].completed > 0) {
            insights.push(
                largestTech +
                " is the largest technology category in the operational register."
            );
        }

        return insights;
    }


    /* ---------------------------------------------------------
       MAIN RENDER FUNCTION
    --------------------------------------------------------- */

    window.ZambiaApp.Tabs.analysis = {

        render: function (container, state) {

            if (!container || !state) return;

            var plants = Array.isArray(state.powerPlantsDf)
                ? state.powerPlantsDf
                : [];

            /* No plant data available yet */

            if (plants.length === 0) {

                container.innerHTML = `
                    <section class="analysis-dashboard">

                        <div class="analysis-heading">
                            <div>
                                <div class="analysis-eyebrow">ENERGY SECTOR</div>
                                <h2>Generation Analysis</h2>
                                <p>
                                    Analysis of Zambia's operational generation
                                    capacity and project development pipeline.
                                </p>
                            </div>
                        </div>

                        <div class="analysis-empty-state">
                            <div class="analysis-empty-icon">📊</div>
                            <h3>Generation data not yet available</h3>
                            <p>
                                Open the Power Plants tab to load the Ministry
                                generation register and project pipeline.
                                Once loaded, return here to view the analysis.
                            </p>
                            <button id="analysis-open-plants">
                                Open Power Plants
                            </button>
                        </div>

                    </section>
                `;

                var openBtn = document.getElementById("analysis-open-plants");

                if (openBtn) {
                    openBtn.addEventListener("click", function () {
                        window.ZambiaApp.navigate("/projects");
                    });
                }

                return;
            }


            /* Prepare analysis */

            var data = getAnalysisData(state);
            var totals = buildTechnologyTotals(data);
            var kpis = buildKPIs(data);
            var insights = buildInsights(data, kpis, totals);


            /* Render dashboard */

            container.innerHTML = `

                <section class="analysis-dashboard">

                    <!-- PAGE HEADER -->

                    <div class="analysis-heading">
                        <div>
                            <div class="analysis-eyebrow">
                                ENERGY SECTOR
                            </div>

                            <h2>Generation Analysis</h2>

                            <p>
                                An overview of operational generation capacity,
                                technology composition and the development pipeline.
                            </p>
                        </div>

                        <div class="analysis-data-status">
                            <span class="analysis-status-dot"></span>
                            Ministry Generation Register
                        </div>
                    </div>


                    <!-- KPI CARDS -->

                    <div class="analysis-kpi-grid">

                        <div class="analysis-kpi-card">
                            <div class="analysis-kpi-label">
                                Operational Capacity
                            </div>

                            <div class="analysis-kpi-value">
                                ${formatMW(kpis.operationalCapacity)}
                                <span>MW</span>
                            </div>

                            <div class="analysis-kpi-description">
                                ${kpis.operationalCount} completed plants
                            </div>
                        </div>


                        <div class="analysis-kpi-card">
                            <div class="analysis-kpi-label">
                                Under Construction
                            </div>

                            <div class="analysis-kpi-value">
                                ${formatMW(kpis.constructionCapacity)}
                                <span>MW</span>
                            </div>

                            <div class="analysis-kpi-description">
                                ${kpis.constructionCount} projects
                            </div>
                        </div>


                        <div class="analysis-kpi-card">
                            <div class="analysis-kpi-label">
                                Planned Capacity
                            </div>

                            <div class="analysis-kpi-value">
                                ${formatMW(kpis.plannedCapacity)}
                                <span>MW</span>
                            </div>

                            <div class="analysis-kpi-description">
                                ${kpis.plannedCount} feasibility projects
                            </div>
                        </div>


                        <div class="analysis-kpi-card">
                            <div class="analysis-kpi-label">
                                Solar Share
                            </div>

                            <div class="analysis-kpi-value">
                                ${kpis.solarShare.toFixed(1)}
                                <span>%</span>
                            </div>

                            <div class="analysis-kpi-description">
                                Of operational capacity
                            </div>
                        </div>

                    </div>


                    <!-- CHARTS -->

                    <div class="analysis-chart-grid">

                        <div class="analysis-panel">
                            <div class="analysis-panel-heading">
                                <h3>Operational Generation Mix</h3>
                                <p>
                                    Technology share of completed plant capacity
                                </p>
                            </div>

                            <div id="analysis-donut-chart"
                                 class="analysis-chart"></div>
                        </div>


                        <div class="analysis-panel">
                            <div class="analysis-panel-heading">
                                <h3>Capacity by Technology &amp; Status</h3>
                                <p>
                                    Comparison of operational and pipeline capacity
                                </p>
                            </div>

                            <div id="analysis-technology-chart"
                                 class="analysis-chart"></div>
                        </div>

                    </div>


                    <!-- CAPACITY TABLE -->

                    <div class="analysis-panel analysis-table-panel">

                        <div class="analysis-panel-heading">
                            <h3>Technology Capacity Breakdown</h3>
                            <p>
                                Capacity recorded across the three project stages
                            </p>
                        </div>

                        ${renderTechnologyTable(totals)}

                        <div class="analysis-table-note">
                            Total potential includes operational, under-construction
                            and planned capacity. It is not equivalent to installed
                            or currently available generation capacity.
                        </div>

                    </div>


                    <!-- INSIGHTS -->

                    <div class="analysis-panel analysis-insights-panel">

                        <div class="analysis-panel-heading">
                            <h3>Key Observations</h3>
                            <p>
                                Automatically generated from the current register
                            </p>
                        </div>

                        <ul class="analysis-insights-list">
                            ${insights.map(function (item) {
                                return "<li>" + escapeHTML(item) + "</li>";
                            }).join("")}
                        </ul>

                    </div>

                </section>
            `;


            /* Render charts after HTML has been inserted */

            if (typeof Plotly !== "undefined") {
                renderDonutChart(totals);
                renderTechnologyChart(totals);
            } else {
                console.warn("[analysis] Plotly is not loaded.");
            }

        }

    };

})();
