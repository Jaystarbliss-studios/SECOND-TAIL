#!/usr/bin/env node
/**
 * SECOND TAIL asset pipeline.
 * Downloads 30 Mint CC0 GLB cars, indexes up to 1,000 ambientCG assets,
 * downloads a compact starter PBR/terrain subset, and fetches Poly Haven HDRIs.
 * The 1,000-entry index is metadata-first; it is not a bulk download of every file.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const PUBLIC = path.join(ROOT, "public/assets");
const CATALOG_DIR = path.join(PUBLIC, "catalog");
const vehicleManifestPath = path.join(ROOT, "src/assets/vehicle-library.json");
const USER_AGENT = "SecondTail-AssetPipeline/1.0 (https://github.com/Jaystarbliss-studios/SECOND-TAIL; browser racing game asset pipeline)";

function parseArgs(argv) {
  const out = { cars: 30, catalogLimit: 1000, coreMaterials: 18, coreHdris: 5, downloadAllCatalog: false, skipCars: false, skipAmbientCG: false, skipPolyHaven: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = argv[i + 1];
    if (a === "--cars" && next) out.cars = Math.max(0, Number(next));
    else if (a === "--catalog-limit" && next) out.catalogLimit = Math.max(0, Number(next));
    else if (a === "--core-materials" && next) out.coreMaterials = Math.max(0, Number(next));
    else if (a === "--core-hdris" && next) out.coreHdris = Math.max(0, Number(next));
    else if (a === "--download-all-catalog") out.downloadAllCatalog = true;
    else if (a === "--skip-cars") out.skipCars = true;
    else if (a === "--skip-ambientcg") out.skipAmbientCG = true;
    else if (a === "--skip-polyhaven") out.skipPolyHaven = true;
  }
  return out;
}
const options = parseArgs(process.argv.slice(2));

async function ensureDir(dir) { await fs.mkdir(dir, { recursive: true }); }
async function fetchWithRetry(url, init = {}, attempts = 3) {
  let lastError;
  for (let n = 1; n <= attempts; n++) {
    try {
      const response = await fetch(url, {
        ...init,
        headers: { "User-Agent": USER_AGENT, ...(init.headers || {}) },
        signal: AbortSignal.timeout(120000)
      });
      if (!response.ok) throw new Error("HTTP " + response.status + " for " + url);
      return response;
    } catch (error) {
      lastError = error;
      if (n < attempts) await new Promise(resolve => setTimeout(resolve, n * 1500));
    }
  }
  throw lastError;
}
async function fetchJson(url, init = {}) { return (await fetchWithRetry(url, init)).json(); }
function safeName(value) {
  return String(value || "asset").normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 120);
}
async function downloadBinary(url, destination, expectedType = null) {
  await ensureDir(path.dirname(destination));
  const response = await fetchWithRetry(url);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error("Empty download: " + url);
  if (expectedType === "glb" && bytes.subarray(0, 4).toString("ascii") !== "glTF") {
    throw new Error("Response is not a GLB file: " + url);
  }
  await fs.writeFile(destination, bytes);
  return { bytes: bytes.length, contentType: response.headers.get("content-type") || "" };
}

async function downloadMintCars() {
  const manifest = JSON.parse(await fs.readFile(vehicleManifestPath, "utf8"));
  const vehicles = manifest.vehicles.slice(0, options.cars);
  const results = [];
  console.log("\n[MINT] Downloading " + vehicles.length + " CC0 vehicle GLBs...");
  for (const vehicle of vehicles) {
    try {
      const page = await fetchWithRetry(vehicle.sourceUrl);
      const html = await page.text();
      if (!/CC0\s*1\.0|CC0/i.test(html)) throw new Error("Could not verify CC0 licence text on model page.");
      const match = html.match(/<model-viewer\b[^>]*\bsrc=["']([^"']+)["']/i) ||
        html.match(/https:\/\/cdn\.mint\.gg\/owned-artifacts\/[a-zA-Z0-9_-]+/i);
      if (!match) throw new Error("Could not locate original GLB URL on model page.");
      const remoteUrl = Array.isArray(match) ? (match[1] || match[0]) : match[0];
      const file = await downloadBinary(remoteUrl, path.join(ROOT, vehicle.localPath), "glb");
      results.push({ id: vehicle.id, label: vehicle.label, sourceUrl: vehicle.sourceUrl, localPath: vehicle.localPath, licence: "CC0-1.0", status: "downloaded", bytes: file.bytes, contentType: file.contentType });
      console.log("  ✓ " + vehicle.label + " (" + (file.bytes / 1048576).toFixed(2) + " MB)");
    } catch (error) {
      results.push({ id: vehicle.id, label: vehicle.label, sourceUrl: vehicle.sourceUrl, localPath: vehicle.localPath, licence: "CC0-1.0", status: "failed", error: error.message });
      console.error("  ✗ " + vehicle.label + ": " + error.message);
    }
  }
  return results;
}

function getAssetArray(data) {
  if (Array.isArray(data.assets)) return data.assets;
  if (Array.isArray(data.results)) return data.results;
  if (Array.isArray(data)) return data;
  if (data && typeof data === "object") return Object.entries(data)
    .filter(([key, value]) => value && typeof value === "object" && key !== "nextPageHttp")
    .map(([id, value]) => ({ id, ...value }));
  return [];
}
function normalizeAmbientAsset(asset) {
  const id = asset.id || asset.assetId || asset.name || "unknown";
  return {
    id: String(id),
    type: String(asset.type || asset.assetType || asset.dataType || "unknown").toLowerCase(),
    title: asset.title || asset.name || String(id),
    description: asset.shortDescription || asset.description || "",
    pageUrl: asset.url || ("https://ambientcg.com/a/" + id),
    tags: Array.isArray(asset.tags) ? asset.tags.map(tag => typeof tag === "string" ? tag : tag.name || tag.id || "") : [],
    maps: asset.maps || null,
    downloads: asset.downloads || null,
    previews: asset.previews || null,
    thumbnails: asset.thumbnails || null
  };
}
async function fetchAmbientCatalog(limit) {
  const all = [], pageSize = 500;
  const include = ["type", "title", "url", "tags", "shortDescription", "maps", "downloads", "previews", "thumbnails"].join(",");
  for (let offset = 0; offset < limit; offset += pageSize) {
    const pageLimit = Math.min(pageSize, limit - offset);
    const url = new URL("https://ambientCG.com/api/v3/assets");
    url.searchParams.set("type", "material,terrain,hdri,3d-model");
    url.searchParams.set("sort", "popular");
    url.searchParams.set("limit", String(pageLimit));
    url.searchParams.set("offset", String(offset));
    url.searchParams.set("include", include);
    console.log("[ambientCG] Fetching catalogue page at offset " + offset + "...");
    const data = await fetchJson(url.toString());
    const page = getAssetArray(data).map(normalizeAmbientAsset);
    all.push(...page);
    if (!page.length || page.length < pageLimit) break;
  }
  return Array.from(new Map(all.filter(x => x.id !== "unknown").map(x => [x.id, x])).values()).slice(0, limit);
}

function collectUrls(value, keyPath = "", out = []) {
  if (!value) return out;
  if (typeof value === "string") {
    if (/^https?:\/\//i.test(value)) out.push({ url: value, keyPath });
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => collectUrls(entry, keyPath + "[" + index + "]", out));
    return out;
  }
  if (typeof value === "object") {
    for (const [key, child] of Object.entries(value)) collectUrls(child, keyPath ? keyPath + "." + key : key, out);
  }
  return out;
}
function chooseAmbientDownload(asset) {
  const urls = Array.from(new Map(collectUrls(asset.downloads || {}).map(x => [x.url, x])).values());
  return urls.map(item => {
    const text = (item.keyPath + " " + item.url).toLowerCase();
    let score = 0;
    if (/downloadlink|rawlink|downloadurl/.test(text)) score += 30;
    if (/1k/.test(text)) score += 25;
    if (/2k/.test(text)) score += 15;
    if (/jpg|jpeg/.test(text)) score += 6;
    if (/zip/.test(text)) score += 10;
    if (/8k|16k|4k/.test(text)) score -= 8;
    return { ...item, score };
  }).sort((a, b) => b.score - a.score)[0] || null;
}
function isTextureOrTerrain(asset) { return ["material", "terrain"].includes(asset.type); }

function relevanceScore(asset) {
  const text = (asset.id + " " + asset.title + " " + asset.tags.join(" ")).toLowerCase();
  const words = [["asphalt",20],["road",18],["tarmac",18],["terrain",16],["ground",12],["gravel",12],["grass",11],["concrete",10],["pavement",10],["rock",8],["dirt",8],["mud",8],["soil",8],["metal",5],["rubber",5],["sand",4],["stone",4],["bark",3],["foliage",3]];
  return words.reduce((score, item) => score + (text.includes(item[0]) ? item[1] : 0), 0);
}

function selectAmbientCore(catalog, limit) {
  const available = catalog.filter(isTextureOrTerrain);
  const selected = [];
  const selectedIds = new Set();
  const buckets = [
    { ratio: 0.28, tokens: ["asphalt", "road", "tarmac", "pavement"] },
    { ratio: 0.22, tokens: ["ground", "soil", "dirt", "mud", "terrain", "earth"] },
    { ratio: 0.17, tokens: ["grass", "bark", "leaf", "leaves", "foliage", "moss", "forest"] },
    { ratio: 0.17, tokens: ["gravel", "rock", "stone", "pebble", "sand"] },
    { ratio: 0.16, tokens: ["concrete", "metal", "paving", "brick", "steel", "curb"] }
  ];

  for (const bucket of buckets) {
    const quota = Math.max(1, Math.round(limit * bucket.ratio));
    const candidates = available
      .filter(asset => !selectedIds.has(asset.id))
      .filter(asset => {
        const text = (asset.id + " " + asset.title).toLowerCase();
        return bucket.tokens.some(token => text.includes(token));
      })
      .sort((a, b) => relevanceScore(b) - relevanceScore(a));
    for (const asset of candidates.slice(0, quota)) {
      selected.push(asset);
      selectedIds.add(asset.id);
    }
  }

  if (selected.length < limit) {
    const remainder = available
      .filter(asset => !selectedIds.has(asset.id))
      .sort((a, b) => relevanceScore(b) - relevanceScore(a));
    for (const asset of remainder.slice(0, limit - selected.length)) {
      selected.push(asset);
      selectedIds.add(asset.id);
    }
  }
  return selected.slice(0, limit);
}

async function extractZip(zipPath, destination) {
  await ensureDir(destination);
  try {
    execFileSync("unzip", ["-o", zipPath, "-d", destination], { stdio: "ignore" });
    return true;
  } catch {
    try { execFileSync("tar", ["-xf", zipPath, "-C", destination], { stdio: "ignore" }); return true; }
    catch { return false; }
  }
}

async function listTextureMaps(dir, out = []) {
  const allowed = new Set([".jpg", ".jpeg", ".png", ".webp", ".tif", ".tiff", ".exr", ".hdr"]);
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await listTextureMaps(full, out);
    } else {
      const ext = path.extname(entry.name).toLowerCase();
      if (allowed.has(ext)) {
        out.push(path.relative(ROOT, full).replaceAll(path.sep, "/"));
      } else if (ext !== ".zip") {
        await fs.rm(full, { force: true });
      }
    }
  }
  return out;
}

async function downloadAmbientAsset(asset) {
  const selected = chooseAmbientDownload(asset);
  if (!selected) return { id: asset.id, status: "catalogue-only", reason: "No direct download URL in API metadata." };
  const folder = path.join(PUBLIC, asset.type === "terrain" ? "terrain" : "textures", "ambientcg", safeName(asset.id));
  await ensureDir(folder);
  const isZip = /\.zip(?:[?#]|$)|zip/i.test(selected.url + " " + selected.keyPath);
  const extension = isZip ? ".zip" : (path.extname(new URL(selected.url).pathname) || ".bin");
  const destination = path.join(folder, safeName(asset.id) + extension);
  const downloaded = await downloadBinary(selected.url, destination);

  if (isZip) {
    const extracted = await extractZip(destination, folder);
    if (extracted) {
      const localFiles = await listTextureMaps(folder);
      if (localFiles.length > 0) {
        await fs.rm(destination, { force: true });
        return {
          id: asset.id,
          title: asset.title,
          type: asset.type,
          sourceUrl: asset.pageUrl,
          downloadUrl: selected.url,
          localPath: path.relative(ROOT, folder).replaceAll(path.sep, "/"),
          localFiles,
          mapCount: localFiles.length,
          bytes: downloaded.bytes,
          extracted: true,
          archiveRemoved: true,
          status: "downloaded"
        };
      }
    }
    return {
      id: asset.id,
      title: asset.title,
      type: asset.type,
      sourceUrl: asset.pageUrl,
      downloadUrl: selected.url,
      localPath: path.relative(ROOT, destination).replaceAll(path.sep, "/"),
      bytes: downloaded.bytes,
      extracted,
      archiveRemoved: false,
      status: "downloaded"
    };
  }

  return {
    id: asset.id,
    title: asset.title,
    type: asset.type,
    sourceUrl: asset.pageUrl,
    downloadUrl: selected.url,
    localPath: path.relative(ROOT, destination).replaceAll(path.sep, "/"),
    bytes: downloaded.bytes,
    extracted: false,
    status: "downloaded"
  };
}

async function downloadAmbientCore(catalog) {
  // Replace only the downloader-managed ambientCG folders, not user-added environment assets.
  await fs.rm(path.join(PUBLIC, "textures", "ambientcg"), { recursive: true, force: true });
  await fs.rm(path.join(PUBLIC, "terrain", "ambientcg"), { recursive: true, force: true });

  const selected = options.downloadAllCatalog
    ? catalog.filter(isTextureOrTerrain)
    : selectAmbientCore(catalog, options.coreMaterials);
  const results = [];
  console.log("\\n[ambientCG] Downloading " + selected.length + " balanced PBR/terrain packages...");
  for (const asset of selected) {
    try {
      const result = await downloadAmbientAsset(asset);
      results.push(result);
      console.log("  " + (result.status === "downloaded" ? "✓ " : "· ") + asset.title +
        (result.mapCount ? " (" + result.mapCount + " maps)" : ""));
    } catch (error) {
      results.push({ id: asset.id, title: asset.title, status: "failed", error: error.message });
      console.error("  ✗ " + asset.id + ": " + error.message);
    }
  }
  return results;
}

async function downloadPolyHavenHdris(limit) {
  const assets = await fetchJson("https://api.polyhaven.com/assets?type=hdris");
  const entries = Object.entries(assets || {}).map(([id, meta]) => ({ id, ...meta }));
  const words = ["outdoor", "sunset", "overcast", "cloud", "sky", "road", "city", "industrial"];
  const score = asset => {
    const text = (asset.id + " " + (asset.name || "") + " " + (asset.category || "") + " " + (asset.tags || []).join(" ")).toLowerCase();
    return words.reduce((sum, word, index) => sum + (text.includes(word) ? 10 - index : 0), 0);
  };
  entries.sort((a, b) => score(b) - score(a));
  const results = [];
  for (const asset of entries.slice(0, limit)) {
    try {
      const tree = await fetchJson("https://api.polyhaven.com/files/" + encodeURIComponent(asset.id));
      const hdri = tree.hdri || tree;
      let file = null;
      for (const resolution of ["2k", "1k", "4k", "8k"]) {
        const formats = hdri[resolution];
        if (!formats) continue;
        if (formats.hdr && formats.hdr.url) { file = { ...formats.hdr, resolution, format: "hdr" }; break; }
        if (formats.exr && formats.exr.url) { file = { ...formats.exr, resolution, format: "exr" }; break; }
      }
      if (!file) throw new Error("No suitable HDRI file URL returned.");
      const filename = "polyhaven_" + safeName(asset.id) + "_" + file.resolution + "." + file.format;
      const destination = path.join(PUBLIC, "hdri", filename);
      const downloaded = await downloadBinary(file.url, destination);
      results.push({ id: asset.id, title: asset.name || asset.id, sourceUrl: "https://polyhaven.com/a/" + asset.id, localPath: path.relative(ROOT, destination).replaceAll(path.sep, "/"), licence: "CC0-1.0", resolution: file.resolution, format: file.format, bytes: downloaded.bytes, status: "downloaded" });
      console.log("  ✓ Poly Haven: " + (asset.name || asset.id));
    } catch (error) {
      results.push({ id: asset.id, status: "failed", error: error.message });
      console.error("  ✗ Poly Haven " + asset.id + ": " + error.message);
    }
  }
  return results;
}

async function main() {
  for (const folder of [CATALOG_DIR, path.join(PUBLIC, "vehicles"), path.join(PUBLIC, "textures"), path.join(PUBLIC, "terrain"), path.join(PUBLIC, "hdri")]) await ensureDir(folder);
  const downloads = { vehicles: [], ambientCG: [], polyHaven: [] };
  let ambientCatalog = [];

  if (!options.skipCars && options.cars > 0) downloads.vehicles = await downloadMintCars();

  if (!options.skipAmbientCG && options.catalogLimit > 0) {
    try {
      ambientCatalog = await fetchAmbientCatalog(options.catalogLimit);
      await fs.writeFile(path.join(CATALOG_DIR, "ambientcg-library.json"), JSON.stringify({
        generatedAt: new Date().toISOString(),
        source: "ambientCG API v3",
        requestedEntries: options.catalogLimit,
        totalCatalogEntries: ambientCatalog.length,
        licence: "CC0-1.0",
        categories: ["material", "terrain", "hdri", "3d-model"],
        assets: ambientCatalog
      }, null, 2));
      console.log("\n[ambientCG] Saved " + ambientCatalog.length + " searchable asset records.");
      downloads.ambientCG = await downloadAmbientCore(ambientCatalog);
    } catch (error) {
      console.error("[ambientCG] Catalogue stage failed: " + error.message);
    }
  }

  if (!options.skipPolyHaven && options.coreHdris > 0) {
    try { downloads.polyHaven = await downloadPolyHavenHdris(options.coreHdris); }
    catch (error) { console.error("[Poly Haven] HDRI stage failed: " + error.message); }
  }

  const vehicleSource = JSON.parse(await fs.readFile(vehicleManifestPath, "utf8"));
  await fs.writeFile(path.join(CATALOG_DIR, "vehicle-library.json"), JSON.stringify(vehicleSource, null, 2));

  const actual = {
    vehicleModelsDownloaded: downloads.vehicles.filter(x => x.status === "downloaded").length,
    ambientCGAssetsCatalogued: ambientCatalog.length,
    ambientCGFilesDownloaded: downloads.ambientCG.filter(x => x.status === "downloaded").length,
    polyHavenHdrisDownloaded: downloads.polyHaven.filter(x => x.status === "downloaded").length
  };
  const manifest = {
    generatedAt: new Date().toISOString(),
    project: "SECOND TAIL",
    requested: options,
    actual,
    sources: { mint: "https://mint.gg/free-realistic-3d-car-models", ambientCG: "https://ambientcg.com/", polyHaven: "https://polyhaven.com/" },
    note: "The ambientCG catalogue is metadata-first. Only the starter subset is downloaded unless --download-all-catalog is explicitly supplied.",
    downloads
  };
  await fs.writeFile(path.join(CATALOG_DIR, "download-manifest.json"), JSON.stringify(manifest, null, 2));
  const credits = [
    "# SECOND TAIL — Asset Credits",
    "",
    "This file is generated by scripts/download-assets.mjs.",
    "",
    "## Mint",
    "- Free realistic vehicle GLBs listed in src/assets/vehicle-library.json.",
    "- Licence: CC0 1.0 Universal. Re-check each model page before redistribution.",
    "- Source index: https://mint.gg/free-realistic-3d-car-models",
    "",
    "## ambientCG",
    "- Materials, terrains, HDRIs and 3D assets listed in public/assets/catalog/ambientcg-library.json.",
    "- Licence: CC0 1.0 Universal, including commercial use and inclusion of raw files in games.",
    "- Source: https://ambientcg.com/",
    "",
    "## Poly Haven",
    "- HDRIs in public/assets/hdri/.",
    "- Asset licence: CC0 1.0. Projects using the live API should identify Poly Haven; this project acknowledges the source here.",
    "- Source: https://polyhaven.com/",
    "",
    "See public/assets/catalog/download-manifest.json for actual downloaded files and statuses."
  ].join("\n");
  await fs.writeFile(path.join(ROOT, "ASSET_CREDITS.md"), credits + "\n");

  console.log("\nSECOND TAIL asset pipeline complete.");
  console.log(JSON.stringify(actual, null, 2));
  console.log("Manifest: public/assets/catalog/download-manifest.json");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
