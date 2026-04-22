const VERSION_URL = "https://docs.openeuler.openatom.cn/docs-version.json";

let cachedVersions = null;
let cacheExpiry = 0;
const CACHE_DURATION = 15 * 60 * 1000;

export async function fetchVersionList() {
  const now = Date.now();
  
  if (cachedVersions && now < cacheExpiry) {
    return cachedVersions;
  }
  
  try {
    const response = await fetch(VERSION_URL, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(15000),
    });
    
    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data)) {
        cachedVersions = data;
        cacheExpiry = now + CACHE_DURATION;
        return data;
      }
    }
  } catch (e) {
    if (cachedVersions) {
      return cachedVersions;
    }
  }
  
  return [];
}

export async function getLatestActiveVersion() {
  const versions = await fetchVersionList();
  const activeVersion = versions.find(v => !v.eom);
  if (activeVersion) {
    return normalizeVersion(activeVersion.value);
  }
  return "24.03_LTS_SP3";
}

export function normalizeVersion(version) {
  if (!version) return version;
  return version.replace(/\s+/g, "_");
}

export async function resolveVersion(version) {
  if (!version) {
    return getLatestActiveVersion();
  }
  return normalizeVersion(version);
}

export async function checkLlmsTxtExists(version) {
  const normalizedVersion = normalizeVersion(version);
  const url = `https://docs.openeuler.openatom.cn/docs/${normalizedVersion}/llms.txt`;
  
  try {
    const response = await fetch(url, {
      method: "HEAD",
      signal: AbortSignal.timeout(10000),
    });
    return response.ok;
  } catch (e) {
    return false;
  }
}

export function getVersionsWithLlmsTxt() {
  return ["24.03_LTS_SP3", "24.03_LTS_SP2", "24.03_LTS_SP1", "22.03_LTS_SP4", "24.03_LTS", "25.03", "25.09", "24.09"];
}

export function clearCache() {
  cachedVersions = null;
  cacheExpiry = 0;
}