/**
 * GitHub Decoder — Beta 0.1
 * Preloaded sample repository bundles so the beta works offline or under API rate limits.
 * Note: Sample trees represent illustrative structures modeled on common AWS/EKS and Bedrock projects.
 */

export const SAMPLE_BUNDLES = {
  "eks-monitoring": {
    metadata: {
      owner: "rselby2024",
      name: "EKS-monitoring--stack",
      fullName: "rselby2024/EKS-monitoring--stack",
      description: "Full-stack observability and monitoring stack on Amazon EKS (sample snapshot).",
      defaultBranch: "main",
      primaryLanguage: "HCL",
      stars: null,
      forks: null,
      updatedAt: "2026-12-01T00:00:00Z",
      htmlUrl: "https://github.com/rselby2024/EKS-monitoring--stack",
      isPublic: true,
      isSample: true,
    },
    languages: {
      HCL: 48200,
      YAML: 31500,
      Shell: 6400,
    },
    tree: [
      { path: "README.md", type: "blob" },
      { path: "terraform", type: "tree" },
      { path: "terraform/main.tf", type: "blob" },
      { path: "terraform/variables.tf", type: "blob" },
      { path: "terraform/outputs.tf", type: "blob" },
      { path: "k8s", type: "tree" },
      { path: "k8s/namespace.yaml", type: "blob" },
      { path: "k8s/prometheus-values.yaml", type: "blob" },
      { path: "k8s/grafana-dashboard.yaml", type: "blob" },
      { path: "charts", type: "tree" },
      { path: "charts/monitoring/Chart.yaml", type: "blob" },
      { path: "scripts", type: "tree" },
      { path: "scripts/deploy.sh", type: "blob" },
      { path: ".github/workflows", type: "tree" },
      { path: ".github/workflows/ci.yml", type: "blob" },
    ],
    treeTruncated: false,
    readmeExcerpt:
      "# EKS Monitoring Stack\n\nSample repository snapshot demonstrating infrastructure-as-code and Kubernetes observability manifests for Amazon EKS with Prometheus and Grafana.",
    fetchedAt: new Date().toISOString(),
  },

  "bedrock-summarizer": {
    metadata: {
      owner: "rselby2024",
      name: "aws-bedrock-meeting-summarizer",
      fullName: "rselby2024/aws-bedrock-meeting-summarizer",
      description: "Meeting transcript summarization workflow using Python and AWS Bedrock (sample snapshot).",
      defaultBranch: "main",
      primaryLanguage: "Python",
      stars: null,
      forks: null,
      updatedAt: "2026-12-01T00:00:00Z",
      htmlUrl: "https://github.com/rselby2024/aws-bedrock-meeting-summarizer",
      isPublic: true,
      isSample: true,
    },
    languages: {
      Python: 36400,
      HCL: 14200,
      YAML: 4800,
    },
    tree: [
      { path: "README.md", type: "blob" },
      { path: "requirements.txt", type: "blob" },
      { path: "Dockerfile", type: "blob" },
      { path: "src", type: "tree" },
      { path: "src/app.py", type: "blob" },
      { path: "src/summarizer.py", type: "blob" },
      { path: "src/schemas.py", type: "blob" },
      { path: "infra", type: "tree" },
      { path: "infra/main.tf", type: "blob" },
      { path: "tests", type: "tree" },
      { path: "tests/test_summarizer.py", type: "blob" },
      { path: ".github/workflows", type: "tree" },
      { path: ".github/workflows/test.yml", type: "blob" },
    ],
    treeTruncated: false,
    readmeExcerpt:
      "# AWS Bedrock Meeting Summarizer\n\nSample repository snapshot showing a Python service that processes meeting transcripts and generates structured summaries.",
    fetchedAt: new Date().toISOString(),
  },
};
