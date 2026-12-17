/**
 * GitHub Decoder — Beta 0.1
 * Interactive SVG Architecture Explorer & Animated Workflow Player.
 * Uses safe DOM/SVG APIs (textContent / createElementNS) so untrusted repo text is never injected as raw HTML.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

function strokeForConfidence(confidence) {
  if (confidence === "Detected") return "#34d399";
  if (confidence === "Likely") return "#fbbf24";
  return "#a78bfa";
}

function dashForConfidence(confidence) {
  if (confidence === "Likely") return "6 4";
  if (confidence === "Illustrative") return "3 4";
  return "";
}

/**
 * Renders the Architecture Explorer SVG diagram + accessible list alternative.
 */
export function renderArchitectureDiagram(svg, listEl, archModel, onSelectNode) {
  svg.innerHTML = "";
  listEl.innerHTML = "";

  const defs = svgEl("defs");
  const marker = svgEl("marker", {
    id: "arrow",
    viewBox: "0 0 10 10",
    refX: "8",
    refY: "5",
    markerWidth: "6",
    markerHeight: "6",
    orient: "auto-start-reverse",
  });
  marker.appendChild(svgEl("path", { d: "M 0 0 L 10 5 L 0 10 z", fill: "#64748b" }));
  defs.appendChild(marker);
  svg.appendChild(defs);

  const nodeMap = new Map(archModel.nodes.map((n) => [n.id, n]));

  // Render edges first
  archModel.edges.forEach((edge) => {
    const from = nodeMap.get(edge.from);
    const to = nodeMap.get(edge.to);
    if (!from || !to) return;

    const line = svgEl("path", {
      d: `M ${from.x} ${from.y + 26} Q ${(from.x + to.x) / 2} ${(from.y + to.y) / 2} ${to.x} ${to.y - 26}`,
      class: "svg-edge animated",
      "marker-end": "url(#arrow)",
    });
    svg.appendChild(line);

    const midX = (from.x + to.x) / 2;
    const midY = (from.y + to.y) / 2 - 4;
    const labelBg = svgEl("text", {
      x: midX,
      y: midY,
      "text-anchor": "middle",
      fill: "#94a3b8",
      "font-size": "10",
      "font-family": "system-ui, sans-serif",
    });
    labelBg.textContent = edge.label;
    svg.appendChild(labelBg);
  });

  // Render nodes
  const activateNode = (nodeId) => {
    svg.querySelectorAll(".svg-node").forEach((g) => {
      g.classList.toggle("active", g.dataset.nodeId === nodeId);
    });
    const node = nodeMap.get(nodeId);
    if (node) onSelectNode?.(node);
  };

  archModel.nodes.forEach((node) => {
    const width = 128;
    const height = 52;
    const g = svgEl("g", {
      class: "svg-node",
      "data-node-id": node.id,
      tabindex: "0",
      role: "button",
      "aria-label": `${node.fullName || node.label}, ${node.confidence}`,
    });

    const rectAttrs = {
      x: node.x - width / 2,
      y: node.y - height / 2,
      width,
      height,
      rx: 10,
      fill: "#17223b",
      stroke: strokeForConfidence(node.confidence),
      "stroke-width": 2,
    };
    const dash = dashForConfidence(node.confidence);
    if (dash) rectAttrs["stroke-dasharray"] = dash;

    g.appendChild(svgEl("rect", rectAttrs));

    const title = svgEl("text", {
      x: node.x,
      y: node.y - 3,
      "text-anchor": "middle",
      fill: "#eef2ff",
      "font-size": "12",
      "font-weight": "600",
      "font-family": "system-ui, sans-serif",
    });
    const shortLabel = node.label.length > 16 ? node.label.slice(0, 15) + "…" : node.label;
    title.textContent = shortLabel;
    g.appendChild(title);

    const sub = svgEl("text", {
      x: node.x,
      y: node.y + 14,
      "text-anchor": "middle",
      fill: strokeForConfidence(node.confidence),
      "font-size": "10",
      "font-family": "system-ui, sans-serif",
    });
    sub.textContent = node.confidence;
    g.appendChild(sub);

    g.addEventListener("click", () => activateNode(node.id));
    g.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        activateNode(node.id);
      }
    });

    svg.appendChild(g);

    // Accessible list item alternative
    const li = document.createElement("li");
    li.style.marginBottom = "0.5rem";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "btn btn-secondary btn-sm";
    btn.textContent = `${node.fullName || node.label} — ${node.confidence} (${node.category})`;
    btn.addEventListener("click", () => activateNode(node.id));
    li.appendChild(btn);
    listEl.appendChild(li);
  });

  if (archModel.nodes.length > 0) {
    activateNode(archModel.nodes[0].id);
  }
}

/**
 * Creates a controller for the animated Workflow Explorer SVG diagram.
 * Does NOT autoplay on load and respects prefers-reduced-motion.
 */
export function createWorkflowController({ svg, steps, counterEl, progressEl, explanationEl, playBtn }) {
  let currentIndex = 0;
  let timerId = null;
  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
  const stepMs = reducedMotion ? 2600 : 1800;

  const draw = () => {
    svg.innerHTML = "";
    const count = steps.length;
    const spacing = 190;
    const startX = 400 - ((count - 1) * spacing) / 2;
    const y = 130;

    // Edges between sequential workflow stages
    for (let i = 0; i < count - 1; i++) {
      const x1 = startX + i * spacing + 66;
      const x2 = startX + (i + 1) * spacing - 66;
      const isActiveEdge = i < currentIndex;
      const path = svgEl("path", {
        d: `M ${x1} ${y} L ${x2} ${y}`,
        class: `svg-edge ${isActiveEdge ? "active animated" : ""}`,
      });
      svg.appendChild(path);
    }

    // Nodes
    steps.forEach((step, idx) => {
      const x = startX + idx * spacing;
      const isActive = idx === currentIndex;
      const isDone = idx < currentIndex;

      const g = svgEl("g", {
        class: `svg-node ${isActive ? "active" : ""}`,
        tabindex: "0",
        role: "button",
        "aria-label": step.title,
      });

      g.appendChild(
        svgEl("rect", {
          x: x - 66,
          y: y - 34,
          width: 132,
          height: 68,
          rx: 10,
          fill: isActive ? "#1d3054" : "#17223b",
          stroke: isActive ? "#38bdf8" : isDone ? "#34d399" : "#3b4f7a",
          "stroke-width": isActive ? 3 : 2,
          "stroke-dasharray": isActive ? "" : "4 3",
        })
      );

      const label = svgEl("text", {
        x,
        y: y + 4,
        "text-anchor": "middle",
        fill: "#eef2ff",
        "font-size": "11.5",
        "font-weight": "600",
        "font-family": "system-ui, sans-serif",
      });
      label.textContent = step.title.length > 18 ? step.title.slice(0, 17) + "…" : step.title;
      g.appendChild(label);

      g.addEventListener("click", () => {
        stop();
        currentIndex = idx;
        draw();
      });

      svg.appendChild(g);
    });

    // Update UI indicators
    const step = steps[currentIndex];
    counterEl.textContent = `Step ${currentIndex + 1} of ${count}`;
    progressEl.style.width = `${Math.round(((currentIndex + 1) / count) * 100)}%`;

    explanationEl.innerHTML = "";
    const h3 = document.createElement("h3");
    h3.textContent = step.title;
    const p = document.createElement("p");
    p.textContent = step.description;
    const note = document.createElement("p");
    note.className = "muted";
    note.style.fontSize = "0.85rem";
    note.textContent = `Reference: ${step.highlight} (Illustrative workflow — not a verified runtime trace)`;
    explanationEl.append(h3, p, note);
  };

  const stop = () => {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
    playBtn.textContent = "Play";
  };

  const play = () => {
    if (timerId !== null) {
      stop();
      return;
    }
    playBtn.textContent = "Pause";
    timerId = setInterval(() => {
      if (currentIndex < steps.length - 1) {
        currentIndex += 1;
        draw();
      } else {
        stop();
      }
    }, stepMs);
  };

  const restart = () => {
    stop();
    currentIndex = 0;
    draw();
  };

  const prev = () => {
    stop();
    if (currentIndex > 0) {
      currentIndex -= 1;
      draw();
    }
  };

  const next = () => {
    stop();
    if (currentIndex < steps.length - 1) {
      currentIndex += 1;
      draw();
    }
  };

  draw();
  return { play, stop, restart, prev, next };
}
