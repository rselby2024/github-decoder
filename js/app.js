/**
 * GitHub Decoder — Beta 0.1
 * Application controller: view routing, URL validation, API orchestration,
 * zoom/list controls, workflow playback, and print report assembly.
 */

import { parseGitHubUrl, fetchRepositoryBundle } from "./github-api.js";
import { analyzeRepository } from "./analyzer.js";
import { renderArchitectureDiagram, createWorkflowController } from "./diagrams.js";
import { SAMPLE_BUNDLES } from "./samples.js";

let currentAnalysis = null;
let activeAbortController = null;
let workflowController = null;
let currentZoom = 1;

const $ = (id) => document.getElementById(id);

function setText(id, value) {
  const el = $(id);
  if (el) el.textContent = value;
}

function makeBadge(confidence) {
  const span = document.createElement("span");
  const lower = String(confidence || "Illustrative").toLowerCase();
  const symbol = lower === "detected" ? "●" : lower === "likely" ? "◐" : "○";
  span.className = `badge badge-${lower}`;
  span.textContent = `${symbol} ${confidence}`;
  return span;
}

function formatDate(iso) {
  if (!iso) return "unavailable";
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  } catch {
    return iso;
  }
}

function switchView(viewName) {
  document.querySelectorAll(".view").forEach((section) => {
    const isTarget = section.id === `view-${viewName}`;
    section.classList.toggle("hidden", !isTarget);
    section.classList.toggle("active", isTarget);
  });

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });

  const isLanding = viewName === "landing";
  $("repo-header").classList.toggle("hidden", isLanding);
  $("primary-nav").classList.toggle("hidden", isLanding);

  // Close mobile nav drawer after selection
  $("nav-list").classList.remove("open");
  $("nav-toggle").setAttribute("aria-expanded", "false");

  // Stop workflow timer if navigating away
  if (viewName !== "workflow") {
    workflowController?.stop();
  }
}

function setLoading(isLoading, stage = "", percent = 0) {
  $("btn-decode").disabled = isLoading;
  $("loading-panel").classList.toggle("hidden", !isLoading);
  if (isLoading) {
    setText("loading-stage", stage);
    $("loading-progress-bar").style.width = `${percent}%`;
  }
}

function renderComponentDetails(node) {
  const panel = $("arch-detail-panel");
  panel.innerHTML = "";

  const h3 = document.createElement("h3");
  h3.textContent = node.fullName || node.label;

  const badgeRow = document.createElement("div");
  badgeRow.style.marginBottom = "0.75rem";
  badgeRow.appendChild(makeBadge(node.confidence));

  const cat = document.createElement("p");
  cat.innerHTML = "";
  const catLabel = document.createElement("strong");
  catLabel.textContent = "Category: ";
  cat.append(catLabel, document.createTextNode(node.category));

  const reason = document.createElement("p");
  const reasonLabel = document.createElement("strong");
  reasonLabel.textContent = "Why included: ";
  reason.append(reasonLabel, document.createTextNode(node.reason));

  const exp = document.createElement("p");
  exp.textContent = node.explanation;

  const evHeader = document.createElement("strong");
  evHeader.textContent = "Evidence:";
  const evList = document.createElement("ul");
  evList.style.paddingLeft = "1.1rem";
  evList.style.fontFamily = "var(--font-mono)";
  evList.style.fontSize = "0.82rem";
  (node.evidence || []).forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item;
    evList.appendChild(li);
  });

  panel.append(h3, badgeRow, cat, reason, exp, evHeader, evList);
}

function populateOverview(analysis) {
  const { metadata, stats, technologies, topLevelPreview, plainSummary } = analysis;

  setText("header-repo-name", metadata.fullName);
  setText("header-branch", `branch: ${metadata.defaultBranch}`);
  setText("header-updated", `updated: ${formatDate(metadata.updatedAt)}`);
  const ghLink = $("header-github-link");
  ghLink.href = metadata.htmlUrl;

  setText(
    "overview-description",
    metadata.description || "No repository description provided on GitHub."
  );
  setText("stat-language", metadata.primaryLanguage || "Unavailable");
  setText("stat-tech-count", String(stats.techCount));
  setText("stat-file-count", String(stats.fileCount));
  setText("stat-dir-count", String(stats.dirCount));
  setText("overview-plain-explanation", plainSummary);

  const techList = $("tech-stack-list");
  techList.innerHTML = "";
  if (technologies.length === 0) {
    const li = document.createElement("li");
    li.textContent = "No specific stack manifests matched Beta 0.1 rules.";
    techList.appendChild(li);
  } else {
    technologies.forEach((tech) => {
      const li = document.createElement("li");
      li.style.marginBottom = "0.55rem";
      const name = document.createElement("strong");
      name.textContent = `${tech.name} `;
      li.append(name, makeBadge(tech.confidence));
      const detail = document.createElement("div");
      detail.className = "muted";
      detail.style.fontSize = "0.82rem";
      detail.textContent = `${tech.reason} (${tech.evidence[0]})`;
      li.appendChild(detail);
      techList.appendChild(li);
    });
  }

  const treeList = $("repo-tree-preview");
  treeList.innerHTML = "";
  treeList.style.fontFamily = "var(--font-mono)";
  treeList.style.fontSize = "0.85rem";
  topLevelPreview.forEach((entry) => {
    const li = document.createElement("li");
    li.textContent = entry;
    treeList.appendChild(li);
  });
}

function populateImplementation(steps) {
  const container = $("implementation-steps");
  container.innerHTML = "";

  steps.forEach((step) => {
    const li = document.createElement("li");
    li.className = "panel";
    li.style.listStylePosition = "inside";

    const h3 = document.createElement("h3");
    h3.style.display = "inline";
    h3.textContent = step.title;

    const obj = document.createElement("p");
    const objLabel = document.createElement("strong");
    objLabel.textContent = "Objective: ";
    obj.append(objLabel, document.createTextNode(step.objective));

    const exp = document.createElement("p");
    exp.textContent = step.explanation;

    li.append(h3, obj, exp);

    if (step.files?.length > 0) {
      const fp = document.createElement("p");
      const fl = document.createElement("strong");
      fl.textContent = "Relevant files: ";
      const code = document.createElement("code");
      code.textContent = step.files.join(", ");
      fp.append(fl, code);
      li.appendChild(fp);
    }

    if (step.command) {
      const cp = document.createElement("p");
      const cl = document.createElement("strong");
      cl.textContent = `${step.command.label}: `;
      const pre = document.createElement("pre");
      pre.style.background = "var(--bg-shell)";
      pre.style.padding = "0.65rem";
      pre.style.borderRadius = "6px";
      pre.style.overflowX = "auto";
      const code = document.createElement("code");
      code.textContent = step.command.text;
      pre.appendChild(code);
      cp.append(cl, pre);
      li.appendChild(cp);
    }

    const out = document.createElement("p");
    out.className = "muted";
    const outLabel = document.createElement("strong");
    outLabel.textContent = "Expected outcome: ";
    out.append(outLabel, document.createTextNode(step.outcome));
    li.appendChild(out);

    container.appendChild(li);
  });
}

function populateReport(analysis) {
  setText("report-repo-title", `${analysis.metadata.fullName} — Repository Report`);
  setText(
    "report-meta",
    `Generated: ${formatDate(analysis.generatedAt)} | Source: ${analysis.metadata.htmlUrl} | Branch: ${analysis.metadata.defaultBranch}`
  );

  const body = $("report-body");
  body.innerHTML = "";

  const summaryH = document.createElement("h3");
  summaryH.textContent = "Executive Overview";
  const summaryP = document.createElement("p");
  summaryP.textContent = analysis.plainSummary;

  const stackH = document.createElement("h3");
  stackH.textContent = "Detected & Likely Technologies";
  const stackUl = document.createElement("ul");
  analysis.technologies.forEach((t) => {
    const li = document.createElement("li");
    li.textContent = `${t.name} [${t.confidence}] — ${t.reason}`;
    stackUl.appendChild(li);
  });

  const archH = document.createElement("h3");
  archH.textContent = "Architecture Relationships (Text Summary)";
  const archUl = document.createElement("ul");
  analysis.architecture.edges.forEach((e) => {
    const li = document.createElement("li");
    li.textContent = `${e.from} — (${e.label}, ${e.confidence}) → ${e.to}`;
    archUl.appendChild(li);
  });

  body.append(summaryH, summaryP, stackH, stackUl, archH, archUl);
}

function applyAnalysis(analysis) {
  currentAnalysis = analysis;
  currentZoom = 1;
  $("arch-svg").style.transform = "scale(1)";

  populateOverview(analysis);
  renderArchitectureDiagram(
    $("arch-svg"),
    $("arch-accessible-list"),
    analysis.architecture,
    renderComponentDetails
  );

  workflowController?.stop();
  workflowController = createWorkflowController({
    svg: $("workflow-svg"),
    steps: analysis.workflow,
    counterEl: $("wf-counter"),
    progressEl: $("wf-progress-bar"),
    explanationEl: $("wf-step-explanation"),
    playBtn: $("wf-play-pause"),
  });

  populateImplementation(analysis.implementationSteps);
  populateReport(analysis);
  switchView("overview");
}

async function handleRepoSubmit(event) {
  event.preventDefault();
  const validationEl = $("url-validation-msg");
  validationEl.textContent = "";

  const parsed = parseGitHubUrl($("repo-url-input").value);
  if (!parsed.valid) {
    validationEl.textContent = parsed.error;
    return;
  }

  activeAbortController?.abort();
  activeAbortController = new AbortController();
  setLoading(true, "Checking repository…", 15);

  try {
    const bundle = await fetchRepositoryBundle(parsed.owner, parsed.repo, {
      signal: activeAbortController.signal,
      onStage: ({ label, percent }) => setLoading(true, label, percent),
    });
    const analysis = analyzeRepository(bundle);
    setLoading(false);
    applyAnalysis(analysis);
  } catch (err) {
    setLoading(false);
    if (err.code !== "ABORTED") {
      validationEl.textContent = err.message || "Unable to decode repository.";
    }
  }
}

function wireEvents() {
  $("repo-form").addEventListener("submit", handleRepoSubmit);

  $("btn-cancel-fetch").addEventListener("click", () => {
    activeAbortController?.abort();
    setLoading(false);
    setText("url-validation-msg", "Request cancelled.");
  });

  $("btn-change-repo").addEventListener("click", () => {
    workflowController?.stop();
    switchView("landing");
  });

  // Sample repo buttons
  document.querySelectorAll("[data-sample]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const sample = SAMPLE_BUNDLES[btn.dataset.sample];
      if (!sample) return;
      setText("url-validation-msg", "");
      applyAnalysis(analyzeRepository(sample));
    });
  });

  // Navigation buttons
  document.querySelectorAll(".nav-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  document.querySelectorAll("[data-goto]").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.goto));
  });

  // Mobile nav toggle
  $("nav-toggle").addEventListener("click", () => {
    const list = $("nav-list");
    const open = list.classList.toggle("open");
    $("nav-toggle").setAttribute("aria-expanded", String(open));
  });

  // Architecture help toggle
  $("btn-arch-help").addEventListener("click", () => {
    const panel = $("arch-help-panel");
    const hidden = panel.classList.toggle("hidden");
    $("btn-arch-help").setAttribute("aria-expanded", String(!hidden));
  });

  // Architecture zoom & list toggle
  const applyZoom = () => {
    const svg = $("arch-svg");
    svg.style.transformOrigin = "center center";
    svg.style.transform = `scale(${currentZoom.toFixed(2)})`;
  };
  $("btn-zoom-in").addEventListener("click", () => {
    currentZoom = Math.min(1.6, currentZoom + 0.15);
    applyZoom();
  });
  $("btn-zoom-out").addEventListener("click", () => {
    currentZoom = Math.max(0.7, currentZoom - 0.15);
    applyZoom();
  });
  $("btn-zoom-fit").addEventListener("click", () => {
    currentZoom = 1;
    applyZoom();
  });

  $("btn-toggle-list-view").addEventListener("click", () => {
    const svg = $("arch-svg");
    const list = $("arch-accessible-list");
    const showingList = !list.classList.contains("hidden");
    list.classList.toggle("hidden", showingList);
    svg.classList.toggle("hidden", !showingList);
    $("btn-toggle-list-view").textContent = showingList ? "List View" : "Diagram View";
  });

  // Workflow controls
  $("wf-restart").addEventListener("click", () => workflowController?.restart());
  $("wf-prev").addEventListener("click", () => workflowController?.prev());
  $("wf-play-pause").addEventListener("click", () => workflowController?.play());
  $("wf-next").addEventListener("click", () => workflowController?.next());

  // Print report
  $("btn-print-report").addEventListener("click", () => window.print());
}

document.addEventListener("DOMContentLoaded", wireEvents);
