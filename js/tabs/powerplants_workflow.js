
window.ZambiaApp = window.ZambiaApp || {};

(function () {
    "use strict";

    const STORAGE_KEY = "zambia_powerplant_workflow_v1";

    const STAGES = [
        "Feasibility Study",
        "Under Construction",
        "Awaiting Commissioning",
        "Commissioned"
    ];

    let projects = [];
    let activity = [];
    let listeners = [];

    /* =========================================
       GENERAL HELPERS
    ========================================= */

    function clean(value) {
        return String(value ?? "").trim();
    }

    function key(value) {
        return clean(value).toLowerCase()
            .replace(/[^a-z0-9]+/g, " ")
            .trim();
    }

    function getProjectId(project) {
        const suppliedId =
            project["Project ID"] ||
            project["Plant ID"] ||
            project.ID ||
            project.id;

        if (suppliedId) return clean(suppliedId);

        return [
            key(project["Plant Name"] || project.Project || project.Name),
            key(project.Owner || project.Developer),
            key(project.District),
            key(project.Province)
        ].join("|");
    }

    function getName(project) {
        return clean(
            project["Plant Name"] ||
            project.Project ||
            project.Name ||
            project["Project Name"] ||
            "Unnamed Project"
        );
    }

    function getCapacity(project) {
        const raw =
            project["Capacity (MW)"] ??
            project["Capacity MW"] ??
            project.Capacity ??
            project.MW ??
            0;

        const number = Number(
            String(raw).replace(/,/g, "").replace(/[^\d.-]/g, "")
        );

        return Number.isFinite(number) ? number : 0;
    }

    function inferStage(raw) {
        const value = key(raw);

        if (
            value.includes("awaiting commissioning") ||
            value.includes("ready for commissioning") ||
            value.includes("awaiting commission")
        ) {
            return "Awaiting Commissioning";
        }

        if (
            value.includes("commissioned") ||
            value.includes("operational") ||
            value.includes("completed") ||
            value.includes("online")
        ) {
            return "Commissioned";
        }

        if (
            value.includes("construction") ||
            value.includes("under construction") ||
            value.includes("building")
        ) {
            return "Under Construction";
        }

        if (
            value.includes("feasibility") ||
            value.includes("feasib") ||
            value.includes("planned") ||
            value.includes("proposed")
        ) {
            return "Feasibility Study";
        }

        return "Feasibility Study";
    }

    function normalizeProject(project) {
        const copy = { ...project };

        const name = getName(copy);
        const explicitStage = clean(copy["Workflow Stage"]);

        const rawStage =
            explicitStage ||
            copy["Project Status"] ||
            copy.Status ||
            copy["Raw Status"] ||
            "Feasibility Study";

        copy["Plant Name"] = name;
        copy["Capacity (MW)"] = getCapacity(copy);

        copy["Workflow Stage"] = STAGES.includes(explicitStage)
            ? explicitStage
            : inferStage(rawStage);

        copy["Project ID"] = getProjectId(copy);

        copy.Owner = clean(copy.Owner || copy.Developer);
        copy.Type = clean(copy.Type || copy.Technology || copy["Plant Type"]);
        copy.Province = clean(copy.Province);
        copy.District = clean(copy.District);

        const note = clean(copy["Status Note"]);
        const fallbackStatus = clean(copy.Status);

        copy["Status Note"] = note || (
            fallbackStatus &&
            !STAGES.some(stage => key(stage) === key(fallbackStatus))
                ? fallbackStatus
                : ""
        );

        delete copy.Status;

        return copy;
    }

    /* =========================================
       ORDERING HELPERS
    ========================================= */

    function getStageIndex(projectId, stage) {
        let index = 0;

        for (const project of projects) {
            if (project["Workflow Stage"] !== stage) continue;

            if (project["Project ID"] === projectId) {
                return index;
            }

            index++;
        }

        return -1;
    }

    function removeProjectFromArray(project) {
        const index = projects.findIndex(
            item => item["Project ID"] === project["Project ID"]
        );

        if (index !== -1) {
            projects.splice(index, 1);
        }

        return index;
    }

    function insertProjectAtStagePosition(project, stage, position) {
        project["Workflow Stage"] = stage;

        let stageIndex = 0;
        let insertAt = projects.length;

        for (let i = 0; i < projects.length; i++) {
            if (projects[i]["Workflow Stage"] !== stage) continue;

            if (stageIndex === position) {
                insertAt = i;
                break;
            }

            stageIndex++;
        }

        projects.splice(insertAt, 0, project);
    }

    /* =========================================
       STORAGE
    ========================================= */

    function loadStorage() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return;

            const saved = JSON.parse(raw);
            if (!saved) return;

            activity = Array.isArray(saved.activity)
                ? saved.activity
                : [];

            const savedProjects = Array.isArray(saved.projects)
                ? saved.projects
                : [];

            const currentById = new Map(
                projects.map(project => [
                    project["Project ID"],
                    project
                ])
            );

            const reordered = [];
            const usedIds = new Set();

            savedProjects.forEach(savedProject => {
                const id = savedProject["Project ID"];
                const existing = currentById.get(id);

                if (!existing) return;

                Object.assign(existing, savedProject);

                reordered.push(existing);
                usedIds.add(id);
            });

            // Keep newly imported projects after the saved projects.
            projects.forEach(project => {
                if (!usedIds.has(project["Project ID"])) {
                    reordered.push(project);
                }
            });

            projects = reordered;

        } catch (error) {
            console.warn(
                "Could not load power plant workflow data:",
                error
            );
        }
    }

    function saveStorage() {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                    projects,
                    activity
                })
            );
        } catch (error) {
            console.error("Could not save workflow data:", error);

            alert(
                "Your browser could not save the changes. " +
                "Check available storage."
            );
        }
    }

    /* =========================================
       PROJECT INITIALISATION
    ========================================= */

    function initialize(sourceProjects) {
        const incoming = Array.isArray(sourceProjects)
            ? sourceProjects
            : [];

        const existingOverrides = new Map(
            projects.map(project => [
                project["Project ID"],
                project["Workflow Stage"]
            ])
        );

        const merged = new Map();

        incoming.forEach(rawProject => {
            if (!rawProject || typeof rawProject !== "object") return;

            const project = normalizeProject(rawProject);
            const id = project["Project ID"];

            if (!id || !project["Plant Name"]) return;

            if (merged.has(id)) {
                const previous = merged.get(id);

                Object.keys(project).forEach(field => {
                    if (
                        project[field] !== "" &&
                        project[field] !== null &&
                        project[field] !== undefined
                    ) {
                        previous[field] = project[field];
                    }
                });

                merged.set(id, previous);

            } else {
                merged.set(id, project);
            }
        });

        projects = Array.from(merged.values());

        // Preserve changes made during the current session.
        projects.forEach(project => {
            if (existingOverrides.has(project["Project ID"])) {
                project["Workflow Stage"] =
                    existingOverrides.get(project["Project ID"]);
            }
        });

        // Restore saved stages, ordering and activity.
        loadStorage();

        notify();
    }

    function getProjects() {
        return projects.map(project => ({ ...project }));
    }

    function getByStage(stage) {
        return getProjects().filter(
            project => project["Workflow Stage"] === stage
        );
    }

    /* =========================================
       WORKFLOW TRANSITIONS
    ========================================= */

    function moveToStage(projectId, newStage) {
        if (!STAGES.includes(newStage)) {
            console.error("Invalid workflow stage:", newStage);
            return false;
        }

        const project = projects.find(
            p => p["Project ID"] === projectId
        );

        if (!project) return false;

        const oldStage = project["Workflow Stage"];

        if (oldStage === newStage) return false;

        // Record the project's exact position in its original stage.
        const previousIndex = getStageIndex(projectId, oldStage);

        const change = {
            id: Date.now() + "-" + Math.random().toString(36).slice(2, 8),
            projectId,
            projectName: project["Plant Name"],
            from: oldStage,
            to: newStage,
            previousIndex,
            timestamp: new Date().toISOString(),
            action: "Status changed",
            undone: false
        };

        // Remove it from its old position.
        removeProjectFromArray(project);

        // Update its stage.
        project["Workflow Stage"] = newStage;
        project["Project Status"] = newStage;

        // Append it to the bottom of the destination stage.
        projects.push(project);

        activity.push(change);

        saveStorage();
        notify();

        return true;
    }

    function moveToNextStage(projectId) {
        const project = projects.find(
            p => p["Project ID"] === projectId
        );

        if (!project) return false;

        const currentIndex = STAGES.indexOf(
            project["Workflow Stage"]
        );

        if (currentIndex < 0 || currentIndex >= STAGES.length - 1) {
            return false;
        }

        return moveToStage(
            projectId,
            STAGES[currentIndex + 1]
        );
    }

    /* =========================================
       UNDO
    ========================================= */

    function undoLastChange() {
        const lastChange = [...activity]
            .reverse()
            .find(item =>
                item.action === "Status changed" &&
                !item.undone
            );

        if (!lastChange) {
            alert("There are no changes available to undo.");
            return false;
        }

        const project = projects.find(
            p => p["Project ID"] === lastChange.projectId
        );

        if (!project) return false;

        // Confirm before removing capacity from the operational total.
        if (lastChange.to === "Commissioned") {
            const confirmed = confirm(
                "This will reverse the commissioning of " +
                lastChange.projectName +
                " and remove its capacity from the operational total. Continue?"
            );

            if (!confirmed) return false;
        }

        // Remove the project from its current stage position.
        removeProjectFromArray(project);

        // Restore its previous stage and position.
        project["Workflow Stage"] = lastChange.from;
        project["Project Status"] = lastChange.from;

        const previousIndex = Number.isInteger(lastChange.previousIndex)
            ? lastChange.previousIndex
            : Number.MAX_SAFE_INTEGER;

        insertProjectAtStagePosition(
            project,
            lastChange.from,
            previousIndex
        );

        lastChange.undone = true;

        activity.push({
            id: Date.now() + "-undo",
            projectId: lastChange.projectId,
            projectName: lastChange.projectName,
            from: lastChange.to,
            to: lastChange.from,
            timestamp: new Date().toISOString(),
            action: "Undo",
            undone: false
        });

        saveStorage();
        notify();

        return true;
    }

    /* =========================================
       NATIONAL CAPACITY
    ========================================= */

    function getOperationalCapacity() {
        return projects
            .filter(project =>
                project["Workflow Stage"] === "Commissioned"
            )
            .reduce((total, project) => {
                return total + getCapacity(project);
            }, 0);
    }

    function getPipelineCapacity() {
        return projects
            .filter(project =>
                project["Workflow Stage"] !== "Commissioned"
            )
            .reduce((total, project) => {
                return total + getCapacity(project);
            }, 0);
    }

    function getStageSummary() {
        return STAGES.map(stage => {
            const items = getByStage(stage);

            return {
                stage,
                count: items.length,
                capacity: items.reduce(
                    (total, project) => total + getCapacity(project),
                    0
                )
            };
        });
    }

    /* =========================================
       ACTIVITY LOG
    ========================================= */

    function getActivity() {
        return [...activity].reverse();
    }

    /* =========================================
       CHANGE NOTIFICATIONS
    ========================================= */

    function subscribe(callback) {
        if (typeof callback === "function") {
            listeners.push(callback);
        }

        return function unsubscribe() {
            listeners = listeners.filter(
                item => item !== callback
            );
        };
    }

    function notify() {
        listeners.forEach(callback => {
            try {
                callback(getProjects());
            } catch (error) {
                console.error("Workflow listener error:", error);
            }
        });
    }

    /* =========================================
       PUBLIC API
    ========================================= */

    window.ZambiaApp.PowerPlantWorkflow = {
        stages: STAGES,
        initialize,
        getProjects,
        getByStage,
        moveToStage,
        moveToNextStage,
        undoLastChange,
        getOperationalCapacity,
        getPipelineCapacity,
        getStageSummary,
        getActivity,
        subscribe
    };

})();

console.log(
    "PowerPlantWorkflow loaded:",
    window.ZambiaApp.PowerPlantWorkflow
);
