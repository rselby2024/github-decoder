/**
 * GitHub Decoder — Beta 0.1
 * Lightweight client-side wrapper around the public GitHub REST API.
 * No authentication tokens or secrets are used.
 */

const GITHUB_API_BASE = "https://api.github.com";
const MAX_README_CHARS = 12000;

// In-memory cache to reduce repeat unauthenticated API calls during a session.
const bundleCache = new Map();

export class GitHubApiError extends Error {
  constructor(message, { status = null, code = "API_ERROR", retryAfter = null } = {}) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

/**
 * Validates and normalizes a public GitHub repository URL.
 * Accepts canonical URLs like:
 *   https://github.com/owner/repo
 *   https://github.com/owner/repo.git
 *   https://github.com/owner/repo/tree/main/...
 * Rejects non-GitHub URLs, malformed paths, and URLs containing credentials/tokens.
 */
export function parseGitHubUrl(rawInput) {
  const input = String(rawInput ?? "").trim();
  if (!input) {
    return { valid: false, error: "Please enter a public GitHub repository URL (e.g., https://github.com/owner/repo)." };
  }

  let parsed;
  try {
    parsed = new URL(input);
  } catch {
    return { valid: false, error: "That doesn't look like a valid URL. Example: https://github.com/owner/repo" };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, error: "URLs containing credentials or tokens are not allowed." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, error: "Only https://github.com/... URLs are supported." };
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== "github.com" && host !== "www.github.com") {
    return { valid: false, error: "Please enter a URL hosted on github.com." };
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  if (segments.length < 2) {
    return { valid: false, error: "Include both the owner and repository name (e.g., https://github.com/owner/repo)." };
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, "");

  // Conservative GitHub owner/repo character validation
  const ownerPattern = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
  const repoPattern = /^[A-Za-z0-9._-]+$/;

  if (!ownerPattern.test(owner) || !repoPattern.test(repo) || repo === "." || repo === "..") {
    return { valid: false, error: "Owner or repository name contains invalid characters." };
  }

  return {
    valid: true,
    owner,
    repo,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
  };
}

/**
 * Helper to execute a GitHub REST API GET request with rate-limit handling.
 */
async function githubGet(path, { signal } = {}) {
  let response;
  try {
    response = await fetch(`${GITHUB_API_BASE}${path}`, {
      method: "GET",
      headers: {
        Accept: "application/vnd.github+json",
      },
      signal,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      throw new GitHubApiError("Request cancelled.", { code: "ABORTED" });
    }
    throw new GitHubApiError(
      "Network error while contacting GitHub. Check your connection and try again.",
      { code: "NETWORK_ERROR" }
    );
  }

  if (response.status === 404) {
    throw new GitHubApiError(
      "Repository not found. It may be misspelled or private (Beta 0.1 supports public repositories only).",
      { status: 404, code: "NOT_FOUND" }
    );
  }

  if (response.status === 403 || response.status === 429) {
    const remaining = response.headers.get("X-RateLimit-Remaining");
    const resetEpoch = response.headers.get("X-RateLimit-Reset");
    const resetTime = resetEpoch
      ? new Date(Number(resetEpoch) * 1000).toLocaleTimeString()
      : null;

    if (remaining === "0" || response.status === 429) {
      throw new GitHubApiError(
        `GitHub API rate limit reached.${resetTime ? ` Try again after ${resetTime}.` : " Please wait and try again."} You can still explore a sample repository.`,
        { status: response.status, code: "RATE_LIMIT", retryAfter: resetTime }
      );
    }

    throw new GitHubApiError(
      "Access to this GitHub resource was forbidden.",
      { status: response.status, code: "FORBIDDEN" }
    );
  }

  if (!response.ok) {
    throw new GitHubApiError(
      `GitHub API returned an unexpected error (HTTP ${response.status}).`,
      { status: response.status, code: "HTTP_ERROR" }
    );
  }

  return response.json();
}

/**
 * Safely decodes Base64 UTF-8 content returned by GitHub's README endpoint.
 */
function decodeBase64Utf8(base64) {
  const clean = String(base64 || "").replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder("utf-8").decode(bytes);
}

/**
 * Retrieves repository metadata, languages, recursive Git tree, and optional README excerpt.
 * Calls onStage({ label, percent }) to drive the UI loading progress bar.
 */
export async function fetchRepositoryBundle(owner, repo, { signal, onStage, useCache = true } = {}) {
  const cacheKey = `${owner.toLowerCase()}/${repo.toLowerCase()}`;
  if (useCache && bundleCache.has(cacheKey)) {
    onStage?.({ label: "Loaded from session cache", percent: 100 });
    return bundleCache.get(cacheKey);
  }

  onStage?.({ label: "Checking repository…", percent: 25 });
  const metadata = await githubGet(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { signal });

  const defaultBranch = metadata.default_branch || "main";

  onStage?.({ label: "Reading file structure…", percent: 55 });
  const [treeResult, languagesResult] = await Promise.allSettled([
    githubGet(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
      { signal }
    ),
    githubGet(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/languages`,
      { signal }
    ),
  ]);

  if (treeResult.status === "rejected") {
    throw treeResult.reason;
  }

  const rawTree = treeResult.value;
  const tree = Array.isArray(rawTree?.tree) ? rawTree.tree : [];
  const treeTruncated = Boolean(rawTree?.truncated);
  const languages = languagesResult.status === "fulfilled" ? languagesResult.value : {};

  onStage?.({ label: "Identifying technologies…", percent: 85 });

  // Optionally fetch README excerpt (plain text only — caller MUST escape/render via textContent)
  let readmeExcerpt = null;
  try {
    const readmeData = await githubGet(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/readme`,
      { signal }
    );
    if (readmeData?.content && readmeData?.encoding === "base64") {
      readmeExcerpt = decodeBase64Utf8(readmeData.content).slice(0, MAX_README_CHARS);
    }
  } catch (err) {
    // Missing README or non-critical error shouldn't block decoding.
    if (err.code === "ABORTED") throw err;
  }

  const bundle = {
    metadata: {
      owner: metadata.owner?.login ?? owner,
      name: metadata.name ?? repo,
      fullName: metadata.full_name ?? `${owner}/${repo}`,
      description: metadata.description ?? null,
      defaultBranch,
      primaryLanguage: metadata.language ?? null,
      stars: typeof metadata.stargazers_count === "number" ? metadata.stargazers_count : null,
      forks: typeof metadata.forks_count === "number" ? metadata.forks_count : null,
      updatedAt: metadata.updated_at ?? null,
      htmlUrl: metadata.html_url ?? `https://github.com/${owner}/${repo}`,
      isPublic: !metadata.private,
    },
    languages,
    tree,
    treeTruncated,
    readmeExcerpt,
    fetchedAt: new Date().toISOString(),
  };

  bundleCache.set(cacheKey, bundle);
  onStage?.({ label: "Ready", percent: 100 });
  return bundle;
}
