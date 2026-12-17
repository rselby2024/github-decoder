/**
 * GitHub Decoder — Beta 0.1
 * Transparent rule-based repository analyzer.
 * Every finding carries an explicit evidence label:
 *   - "Detected"     : directly supported by API metadata or exact file path
 *   - "Likely"       : inferred from naming conventions or partial signals
 *   - "Illustrative" : generic example for learning (not verified in repo)
 */

const RULES = [
  {
    id: "nodejs",
    name: "Node.js / JavaScript",
    category: "Runtime / Language",
    confidence: "Likely",
    match: (p) => p === "package.json" || p.endsWith("/package.json"),
    reason: "Found package.json manifest file.",
    explanation: "Defines JavaScript/TypeScript packages, scripts, and dependencies for Node.js tooling.",
  },
  {
    id: "typescript",
    name: "TypeScript",
    category: "Language",
    confidence: "Detected",
    match: (p) => p === "tsconfig.json" || p.endsWith(".ts") || p.endsWith(".tsx"),
    reason: "Found TypeScript source or tsconfig.json.",
    explanation: "Adds static typing on top of JavaScript for safer refactoring and editor support.",
  },
  {
    id: "python",
    name: "Python",
    category: "Language / Runtime",
    confidence: "Detected",
    match: (p) =>
      p.endsWith("requirements.txt") ||
      p.endsWith("pyproject.toml") ||
      p.endsWith(".py"),
    reason: "Found Python manifest or .py source files.",
    explanation: "Used for backend services, automation scripts, data processing, or AI workflows.",
  },
  {
    id: "docker",
    name: "Docker Container Build",
    category: "Containerization",
    confidence: "Detected",
    match: (p) => /(^|\/)Dockerfile(\.|$)/i.test(p),
    reason: "Found Dockerfile.",
    explanation: "Packages the application and its runtime dependencies into a reproducible container image.",
  },
  {
    id: "compose",
    name: "Docker Compose",
    category: "Local Orchestration",
    confidence: "Detected",
    match: (p) => /(^|\/)(docker-compose|compose)\.ya?ml$/i.test(p),
    reason: "Found Compose YAML definition.",
    explanation: "Coordinates multiple containers locally with shared networks, volumes, and environment variables.",
  },
  {
    id: "terraform",
    name: "Terraform (IaC)",
    category: "Infrastructure as Code",
    confidence: "Detected",
    match: (p) => p.endsWith(".tf"),
    reason: "Found Terraform (.tf) files.",
    explanation: "Declares cloud infrastructure resources as version-controlled configuration files.",
  },
  {
    id: "helm",
    name: "Helm Chart",
    category: "Kubernetes Packaging",
    confidence: "Detected",
    match: (p) => p.endsWith("Chart.yaml"),
    reason: "Found Chart.yaml.",
    explanation: "Templates and packages Kubernetes manifests into reusable, versioned releases.",
  },
  {
    id: "kustomize",
    name: "Kustomize",
    category: "Kubernetes Packaging",
    confidence: "Detected",
    match: (p) => p.endsWith("kustomization.yaml") || p.endsWith("kustomization.yml"),
    reason: "Found kustomization.yaml.",
    explanation: "Applies environment-specific overlays on top of base Kubernetes YAML manifests.",
  },
  {
    id: "kubernetes",
    name: "Kubernetes Manifests",
    category: "Container Orchestration",
    confidence: "Likely",
    match: (p) => /(k8s|kubernetes|manifests|deploy)\/.*\.ya?ml$/i.test(p),
    reason: "Found YAML files inside a Kubernetes-style directory.",
    explanation: "Likely declares cluster workloads, services, configs, or monitoring resources.",
  },
  {
    id: "github-actions",
    name: "GitHub Actions CI/CD",
    category: "Automation",
    confidence: "Detected",
    match: (p) => p.startsWith(".github/workflows/") && /\.ya?ml$/i.test(p),
    reason: "Found workflow YAML under .github/workflows/.",
    explanation: "Automates checks, tests, builds, or deployments when code is pushed or PRs are opened.",
  },
  {
    id: "tests",
    name: "Automated Tests",
    category: "Quality",
    confidence: "Likely",
    match: (p) => /(^|\/)tests?\/|\.test\.|\.spec\./i.test(p),
    reason: "Found test directory or test-named files.",
    explanation: "Helps verify core behavior and prevent regressions when code changes.",
  },
  {
    id: "web-frontend",
    name: "Static Web Frontend",
    category: "Frontend",
    confidence: "Likely",
    match: (p) => p.endsWith("index.html") || p.endsWith(".css"),
    reason: "Found HTML/CSS entry files.",
    explanation: "Delivers the user interface directly in the browser, often suitable for static hosting.",
  },
];

function formatTopLevelPreview(tree) {
  const dirs = [];
  const files = [];
  for (const item of tree) {
    if (!item?.path || item.path.includes("/")) continue;
    if (item.type === "tree") dirs.push(item.path + "/");
    else files.push(item.path);
  }
  return [...dirs.sort(), ...files.sort()].slice(0, 18);
}

export function analyzeRepository(bundle) {
  const { metadata, languages = {}, tree = [], treeTruncated = false, readmeExcerpt = null } = bundle;
  const blobs = tree.filter((item) => item.type === "blob");
  const trees = tree.filter((item) => item.type === "tree");

  const technologies = [];
  for (const rule of RULES) {
    const matches = blobs.map((b) => b.path).filter(rule.match);
    if (matches.length > 0) {
      technologies.push({
        id: rule.id,
        name: rule.name,
        category: rule.category,
        confidence: rule.confidence,
        reason: rule.reason,
        explanation: rule.explanation,
        evidence: matches.slice(0, 5),
        matchCount: matches.length,
      });
    }
  }

  // Build normalized architecture model (kept compact & readable)
  const nodes = [
    {
      id: "repo",
      label: metadata.name,
      category: "Repository Root",
      confidence: "Detected",
      reason: "Retrieved directly from GitHub REST API metadata.",
      explanation: `Public repository ${metadata.fullName} on branch "${metadata.defaultBranch}".`,
      evidence: [metadata.htmlUrl],
      x: 400,
      y: 65,
    },
  ];

  const edges = [];
  const techNodes = technologies.slice(0, 6);
  const count = techNodes.length;

  if (count > 0) {
    const spacing = Math.min(130, 680 / Math.max(count, 1));
    const startX = 400 - ((count - 1) * spacing) / 2;

    techNodes.forEach((tech, idx) => {
      const nodeId = `tech-${tech.id}`;
      nodes.push({
        id: nodeId,
        label: tech.name.split(" ")[0],
        fullName: tech.name,
        category: tech.category,
        confidence: tech.confidence,
        reason: tech.reason,
        explanation: tech.explanation,
        evidence: tech.evidence,
        x: Math.round(startX + idx * spacing),
        y: idx % 2 === 0 ? 225 : 335,
      });

      const edgeLabel =
        tech.category.includes("Infrastructure") || tech.category.includes("Automation")
          ? "configuration for"
          : tech.confidence === "Detected"
          ? "contains"
          : "likely depends on";

      edges.push({
        from: "repo",
        to: nodeId,
        label: edgeLabel,
        confidence: tech.confidence,
      });
    });

    // Add one clean illustrative link if both infra/k8s or docker/app exist
    const hasTf = techNodes.some((t) => t.id === "terraform");
    const hasK8s = techNodes.some((t) => t.id === "kubernetes" || t.id === "helm");
    if (hasTf && hasK8s) {
      edges.push({
        from: "tech-terraform",
        to: techNodes.some((t) => t.id === "helm") ? "tech-helm" : "tech-kubernetes",
        label: "likely depends on",
        confidence: "Likely",
      });
    }
  } else {
    nodes.push({
      id: "source-generic",
      label: "Source Files",
      category: "Generic Component",
      confidence: "Illustrative",
      reason: "No specific manifest rules matched the retrieved tree.",
      explanation: "Represents general files in the repository. Inspect the README and top-level directory manually.",
      evidence: blobs.slice(0, 3).map((b) => b.path),
      x: 400,
      y: 250,
    });
    edges.push({ from: "repo", to: "source-generic", label: "contains", confidence: "Detected" });
  }

  // Plain-language summary
  const detectedNames = technologies
    .filter((t) => t.confidence === "Detected")
    .map((t) => t.name);
  const langLabel = metadata.primaryLanguage || Object.keys(languages)[0] || "mixed/unlisted languages";

  let plainSummary = metadata.description
    ? `${metadata.description} `
    : `This is a public repository primarily using ${langLabel}. `;

  if (detectedNames.length > 0) {
    plainSummary += `File analysis directly detected ${detectedNames.join(", ")}. `;
  } else {
    plainSummary += "No standard build or cloud manifests were directly matched by Beta 0.1 rules (general interpretation). ";
  }

  if (readmeExcerpt) {
    const firstParagraph = readmeExcerpt
      .split(/\n\s*\n/)
      .map((s) => s.replace(/^#+\s*/, "").trim())
      .find((s) => s.length > 20);
    if (firstParagraph) {
      plainSummary += `README excerpt: "${firstParagraph.slice(0, 220)}${firstParagraph.length > 220 ? "…" : ""}"`;
    }
  }

  // Predefined illustrative workflow
  const workflow = [
    {
      id: "wf-1",
      title: "1. Inspect Source",
      description: "Start at the repository root and README to understand goals, inputs, and prerequisites.",
      highlight: metadata.htmlUrl,
    },
    {
      id: "wf-2",
      title: "2. Configure & Install",
      description:
        technologies.some((t) => t.id === "terraform")
          ? "Review infrastructure definitions (.tf files) and variables before running any cloud provisioning."
          : "Prepare your local runtime and install only the dependencies declared in repository manifests.",
      highlight: technologies[0]?.evidence?.[0] || "README.md",
    },
    {
      id: "wf-3",
      title: "3. Build / Run Locally",
      description: "Follow documented repository commands to run services, apply configs, or execute scripts.",
      highlight: blobs[0]?.path || "source directory",
    },
    {
      id: "wf-4",
      title: "4. Verify & Deploy",
      description:
        technologies.some((t) => t.id === "github-actions")
          ? "Check .github/workflows/ to see how automated checks or deployments are triggered."
          : "Validate outputs against tests or expected logs before deploying to a target environment.",
      highlight: technologies.find((t) => t.id === "github-actions")?.evidence?.[0] || "deployment step",
    },
  ];

  // 7-step implementation guide (FR-08 & Screen E)
  const filePaths = blobs.map((b) => b.path);
  const findFirst = (fn) => filePaths.find(fn) || null;
  const manifestFile = findFirst((p) =>
    ["package.json", "requirements.txt", "pyproject.toml"].includes(p.split("/").pop())
  );
  const tfFile = findFirst((p) => p.endsWith(".tf"));
  const ciFile = findFirst((p) => p.startsWith(".github/workflows/"));

  const implementationSteps = [
    {
      title: "Understand prerequisites",
      objective: "Identify tools and access needed before modifying or running the project.",
      explanation: `Primary language signal: ${langLabel}. Confirm required runtimes, CLIs, and cloud permissions documented in the repository.`,
      files: [findFirst((p) => /^readme/i.test(p))].filter(Boolean),
      command: null,
      outcome: "You know which local tools and accounts are needed.",
    },
    {
      title: "Inspect repository structure",
      objective: "Orient yourself across the project layout.",
      explanation: `This repository snapshot contains ${blobs.length} files across ${trees.length} directories${treeTruncated ? " (tree truncated by GitHub API limits)" : ""}.`,
      files: formatTopLevelPreview(tree).slice(0, 6),
      command: null,
      outcome: "You can locate source code, configuration, and documentation quickly.",
    },
    {
      title: "Prepare local environment",
      objective: "Clone the repository locally on the default branch.",
      explanation: "Use Git to download a local working copy. This command is a standard example.",
      files: [],
      command: { text: `git clone ${metadata.htmlUrl}.git && cd ${metadata.name}`, label: "Example command" },
      outcome: `A local folder named "${metadata.name}" is ready for inspection.`,
    },
    {
      title: "Install dependencies",
      objective: "Install packages only where supported by repository manifest files.",
      explanation: manifestFile
        ? `Detected manifest file (${manifestFile}). Follow its package manager instructions.`
        : "No standard package manifest (package.json, requirements.txt, pyproject.toml) was detected at a supported path.",
      files: manifestFile ? [manifestFile] : [],
      command: manifestFile?.endsWith("requirements.txt")
        ? { text: "python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt", label: "Example command" }
        : manifestFile?.endsWith("package.json")
        ? { text: "npm install", label: "Example command" }
        : null,
      outcome: "Required libraries are available locally without polluting global environments.",
    },
    {
      title: "Understand major components",
      objective: "Connect the detected stack items to their actual files.",
      explanation:
        technologies.length > 0
          ? `Key detected/likely components: ${technologies.map((t) => `${t.name} (${t.confidence})`).join(", ")}.`
          : "Review the main source directory to map entry points and modules.",
      files: technologies.flatMap((t) => t.evidence).slice(0, 6),
      command: null,
      outcome: "You understand how folders and manifests relate to the architecture diagram.",
    },
    {
      title: "Run or test the project",
      objective: "Verify behavior using repository-documented instructions.",
      explanation:
        "Beta 0.1 does not execute repository code or verify custom scripts. Check the README and test folder for exact run/test commands.",
      files: [findFirst((p) => /(^|\/)tests?\//i.test(p))].filter(Boolean),
      command: null,
      outcome: "You can confirm the project runs or passes checks locally.",
    },
    {
      title: "Understand deployment",
      objective: "See how changes move toward production or cloud infrastructure.",
      explanation: tfFile || ciFile
        ? `Found deployment/automation configuration (${[tfFile, ciFile].filter(Boolean).join(", ")}). Review carefully before applying to any live environment.`
        : "No Terraform or GitHub Actions workflow files were detected. Check documentation for manual or external hosting steps.",
      files: [tfFile, ciFile].filter(Boolean),
      command: null,
      outcome: "You know what automation or manual steps govern deployment.",
    },
  ];

  return {
    metadata,
    languages,
    stats: {
      fileCount: blobs.length,
      dirCount: trees.length,
      techCount: technologies.length,
      treeTruncated,
    },
    technologies,
    topLevelPreview: formatTopLevelPreview(tree),
    plainSummary,
    architecture: { nodes, edges },
    workflow,
    implementationSteps,
    generatedAt: new Date().toISOString(),
  };
}
