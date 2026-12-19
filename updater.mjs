// qq-persona-shield — self-updater for GitHub releases (no external dependencies).
//
// Checks https://api.github.com/repos/aasdhiahs/qq-persona-shield/releases/latest,
// compares SemVer with the running package version, downloads the release asset
// (Accept: application/octet-stream), verifies the SHA-256 digest GitHub reports
// for the asset, safely unpacks the npm tarball, backs up and atomically replaces
// the plugin's own files, and lets DSH HMR reload the new Host/Client code.
// Settings/state live in ~/.dsh/qq-persona-shield, so updates never overwrite them.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

export const RELEASE_API = 'https://api.github.com/repos/aasdhiahs/qq-persona-shield/releases/latest';
export const RELEASE_PAGE = 'https://github.com/aasdhiahs/qq-persona-shield/releases/latest';
export const PACKAGE_NAME = 'qq-persona-shield';
const MAX_ASSET_BYTES = 20 * 1024 * 1024;

export function normalizeVersion(tag) {
  const m = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(String(tag || '').trim());
  return m ? `${m[1]}.${m[2]}.${m[3]}${m[4] ? '-' + m[4] : ''}` : '';
}
export function compareSemver(a, b) {
  const pa = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(normalizeVersion(a));
  const pb = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(normalizeVersion(b));
  if (!pa || !pb) throw new Error(`无法比较版本：${a} ↔ ${b}`);
  for (let i = 1; i <= 3; i++) { const d = Number(pa[i]) - Number(pb[i]); if (d) return d > 0 ? 1 : -1; }
  const ra = pa[4] ? pa[4].split('.') : []; const rb = pb[4] ? pb[4].split('.') : [];
  if (!ra.length && !rb.length) return 0;
  if (!ra.length) return 1;
  if (!rb.length) return -1;
  for (let i = 0; i < Math.max(ra.length, rb.length); i++) {
    const x = ra[i], y = rb[i];
    if (x === undefined) return -1; if (y === undefined) return 1;
    const xn = /^\d+$/.test(x), yn = /^\d+$/.test(y);
    if (xn && yn) { const d = Number(x) - Number(y); if (d) return d > 0 ? 1 : -1; }
    else if (xn !== yn) return xn ? -1 : 1;
    else if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}
export function sha256Hex(buffer) { return crypto.createHash('sha256').update(buffer).digest('hex'); }
function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }
function errorDetail(error) {
  const bits = []; let cur = error; let depth = 0;
  while (cur && depth++ < 5) {
    const part = [cur.name, cur.message, cur.code, cur.errno, cur.syscall, cur.hostname].filter((x) => x !== undefined && x !== '').join(' / ');
    if (part && !bits.includes(part)) bits.push(part);
    cur = cur.cause;
  }
  return bits.join(' ← ') || String(error);
}
function nonRetryable(message) { const e = new Error(message); e.retryable = false; return e; }

function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

/** Minimal, strict reader for npm-pack ustar tarballs. Rejects links, absolute paths and traversal. */
export function extractNpmTarball(gzipBuffer, destDir) {
  if (!Buffer.isBuffer(gzipBuffer) || gzipBuffer.length < 2 || gzipBuffer[0] !== 0x1f || gzipBuffer[1] !== 0x8b) throw new Error('更新包不是 gzip 格式');
  const tar = zlib.gunzipSync(gzipBuffer, { maxOutputLength: 32 * 1024 * 1024 });
  const root = path.resolve(destDir) + path.sep;
  fs.mkdirSync(destDir, { recursive: true });
  let off = 0; let files = 0; let pendingLongName = '';
  while (off + 512 <= tar.length) {
    const h = tar.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const rawName = h.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const prefix = h.subarray(345, 500).toString('utf8').replace(/\0.*$/, '');
    let name = pendingLongName || (prefix ? prefix + '/' + rawName : rawName); pendingLongName = '';
    const sizeText = h.subarray(124, 136).toString('ascii').replace(/\0.*$/, '').trim();
    const size = parseInt(sizeText || '0', 8);
    if (!Number.isSafeInteger(size) || size < 0 || size > 32 * 1024 * 1024) throw new Error('更新包条目大小非法');
    const type = String.fromCharCode(h[156] || 48);
    off += 512;
    const data = tar.subarray(off, off + size);
    off += Math.ceil(size / 512) * 512;
    if (type === 'x' || type === 'g') {
      const rec = data.toString('utf8'); const m = /(?:^|\n)\d+ path=([^\n]+)\n/.exec(rec); if (type === 'x' && m && !pendingLongName) pendingLongName = m[1]; continue;
    }
    if (type === 'L') { pendingLongName = data.toString('utf8').replace(/\0+$/, ''); continue; }
    if (type !== '0' && type !== '\0' && type !== '5') throw new Error(`更新包含不允许的条目类型：${type}`);
    let rel = name.replace(/^\.\//, '');
    if (!rel.startsWith('package/')) throw new Error('更新包顶层目录必须是 package/');
    rel = rel.slice('package/'.length);
    if (!rel || type === '5' || rel.endsWith('/')) continue; // directories are created on demand
    if (rel.includes('\\') || rel.includes('\0') || rel.startsWith('/') || rel.split('/').includes('..') || /^[A-Za-z]:/.test(rel)) throw new Error(`更新包路径非法：${rel}`);
    const dst = path.resolve(destDir, ...rel.split('/'));
    if (!dst.startsWith(root)) throw new Error('更新包路径越界');
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.writeFileSync(dst, data);
    files++;
  }
  if (!files) throw new Error('更新包为空或格式无法识别');
  return files;
}

/** Copy only package-owned source files from the verified staging directory; backup first. */
export function applyStagedPackage(stageDir, targetDir, newVersion, oldVersion, backupRoot) {
  const stagedRoot = path.resolve(stageDir);
  const pkg = JSON.parse(fs.readFileSync(path.join(stagedRoot, 'package.json'), 'utf8'));
  if (pkg.name !== PACKAGE_NAME) throw new Error(`更新包名称不符：${pkg.name}`);
  if (pkg.version !== newVersion) throw new Error(`更新包版本不符：${pkg.version} != ${newVersion}`);
  for (const required of ['index.mjs', 'client.js', 'package.json', 'cordis.patch.yml']) if (!fs.existsSync(path.join(stagedRoot, required))) throw new Error(`更新包缺少 ${required}`);
  const list = [];
  (function walk(dir, rel) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === '.git') continue;
      const child = path.join(dir, ent.name); const r = rel ? rel + '/' + ent.name : ent.name;
      if (ent.isDirectory()) walk(child, r);
      else if (ent.isFile() && (ent.name !== 'updater.mjs' || r === 'updater.mjs')) list.push(r);
      else throw new Error(`更新包包含非普通文件：${r}`);
    }
  })(stagedRoot, '');
  if (!list.includes('updater.mjs')) throw new Error('更新包缺少 updater.mjs');
  // assets/docs first, entry code+manifest last (smallest possible HMR reload window)
  const priority = (r) => r === 'index.mjs' ? 30 : r === 'package.json' ? 25 : r === 'client.js' ? 20 : r === 'updater.mjs' ? 15 : 1;
  list.sort((a, b) => priority(a) - priority(b));
  const backupDir = path.join(backupRoot, `v${oldVersion}-to-v${newVersion}-${Date.now()}`);
  fs.mkdirSync(backupDir, { recursive: true });
  for (const rel of list) {
    const src = path.join(stagedRoot, ...rel.split('/'));
    const dst = path.join(targetDir, ...rel.split('/'));
    if (!path.resolve(dst).startsWith(path.resolve(targetDir) + path.sep)) throw new Error('目标路径越界');
    const bk = path.join(backupDir, ...rel.split('/'));
    if (fs.existsSync(dst)) { fs.mkdirSync(path.dirname(bk), { recursive: true }); fs.copyFileSync(dst, bk); }
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const tmp = dst + '.qsp-update-' + process.pid + '-' + Date.now();
    fs.writeFileSync(tmp, fs.readFileSync(src));
    fs.renameSync(tmp, dst);
  }
  return { files: list, backupDir };
}

export function createUpdater({ pluginDir, targetDir, readSettings, log = () => {} }) {
  const stateFile = path.join(pluginDir, 'update.json');
  const cacheDir = path.join(pluginDir, 'update-cache');
  const backupRoot = path.join(pluginDir, 'update-backups');
  const fileLog = (msg) => { try { fs.mkdirSync(pluginDir, { recursive: true }); fs.appendFileSync(path.join(pluginDir, 'update.log'), `[${new Date().toISOString()}] ${msg}\n`, 'utf8'); } catch { /* ignore */ } };
  const empty = { latestVersion: '', latestTag: '', latestUrl: RELEASE_PAGE, releasePublishedAt: '', lastCheckAt: 0, lastCheckSource: '', lastResult: 'idle', lastError: '', updatedAt: 0, fromVersion: '', toVersion: '', backupDir: '', downloadedAt: 0, checking: false, reloadState: '', reloadError: '', reloadedAt: 0 };
  function currentVersion() { try { return String(JSON.parse(fs.readFileSync(path.join(targetDir, 'package.json'), 'utf8')).version || ''); } catch { return ''; } }
  function readState() { try { return { ...empty, ...JSON.parse(fs.readFileSync(stateFile, 'utf8')) }; } catch { return { ...empty }; } }
  function save(patch) { const s = { ...readState(), ...patch }; try { writeJsonAtomic(stateFile, s); } catch { /* ignore */ } return s; }
  let active = null;
  let lastState = readState();

  async function fetchLatest() {
    let lastError;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const res = await fetch(RELEASE_API, { headers: { 'User-Agent': PACKAGE_NAME + '-updater', Accept: 'application/vnd.github+json', 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(15000) });
        if (!res.ok) {
          let detail = ''; try { const j = await res.json(); detail = j && j.message ? `：${j.message}` : ''; } catch { /* ignore */ }
          const httpError = [408, 429].includes(res.status) || res.status >= 500 ? new Error(`GitHub Releases 查询失败 HTTP ${res.status}${detail}`) : nonRetryable(`GitHub Releases 查询失败 HTTP ${res.status}${detail}`);
          throw httpError;
        }
        const rel = await res.json();
        if (!rel || !rel.tag_name) throw new Error('GitHub Releases 响应缺少 tag_name');
        if (rel.draft) throw nonRetryable('最新 release 仍是草稿');
        if (attempt > 1) fileLog(`release check succeeded on attempt ${attempt}/3`);
        return rel;
      } catch (error) {
        lastError = error;
        if (error && error.retryable === false) throw error;
        if (attempt < 3) { fileLog(`release check attempt ${attempt}/3 failed: ${errorDetail(error)}; retrying`); await sleep(attempt === 1 ? 700 : 1800); }
      }
    }
    throw lastError;
  }
  async function downloadAsset(asset, dest) {
    if (!asset || typeof asset.url !== 'string' || !/^https:\/\/api\.github\.com\/repos\/aasdhiahs\/qq-persona-shield\/releases\/assets\/\d+$/.test(asset.url)) throw new Error('更新资产地址异常');
    const expected = String(asset.digest || '').replace(/^sha256:/i, '').toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error('GitHub 未提供资产 SHA-256 摘要，拒绝自动更新');
    let lastError;
    for (let attempt = 1; attempt <= 3; attempt++) {
      let res = null;
      try {
        // GitHub API asset endpoint answers 302 to release-assets.githubusercontent.com; undici follows it.
        res = await fetch(asset.url, { headers: { 'User-Agent': PACKAGE_NAME + '-updater', Accept: 'application/octet-stream', 'Cache-Control': 'no-cache' }, redirect: 'follow', signal: AbortSignal.timeout(45000) });
        if (!res.ok) {
          const msg = `下载更新包失败 HTTP ${res.status}`;
          throw [408, 429].includes(res.status) || res.status >= 500 ? new Error(msg) : nonRetryable(msg);
        }
        if (Number(res.headers.get('content-length') || 0) > MAX_ASSET_BYTES) throw nonRetryable('更新包过大');
        const chunks = []; let total = 0; for await (const chunk of res.body) { total += chunk.length; if (total > MAX_ASSET_BYTES) throw nonRetryable('更新包超过大小上限'); chunks.push(Buffer.from(chunk)); }
        const buf = Buffer.concat(chunks); const actual = sha256Hex(buf);
        if (actual !== expected) throw nonRetryable(`更新包 SHA-256 不匹配（期望 ${expected.slice(0, 12)}… 实际 ${actual.slice(0, 12)}…）`);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        const tmp = dest + '.part-' + process.pid; fs.writeFileSync(tmp, buf); fs.renameSync(tmp, dest);
        if (attempt > 1) fileLog(`download succeeded on attempt ${attempt}/3 (${buf.length} bytes sha256=${actual})`);
        return { bytes: buf.length, sha256: actual, buffer: buf };
      } catch (error) {
        lastError = error;
        try { if (res && res.body && typeof res.body.cancel === 'function') await res.body.cancel(); } catch { /* ignore */ }
        if (error && error.retryable === false) throw error;
        if (attempt < 3) { fileLog(`download attempt ${attempt}/3 failed: ${errorDetail(error)}; retrying`); await sleep(attempt === 1 ? 700 : 1800); }
      }
    }
    throw lastError;
  }

  async function checkAndUpdate({ source = 'manual', apply = true } = {}) {
    if (active) return active;
    active = (async () => {
      const cur = currentVersion();
      let st = save({ checking: true, lastCheckAt: Date.now(), lastCheckSource: source, lastError: '', lastResult: 'checking' });
      fileLog(`check start source=${source} current=${cur}`);
      try {
        const rel = await fetchLatest();
        const latest = normalizeVersion(rel.tag_name);
        if (!latest) throw new Error(`无法解析 release 标签：${rel.tag_name}`);
        const assets = Array.isArray(rel.assets) ? rel.assets : [];
        const asset = assets.find((a) => a && a.name === `${PACKAGE_NAME}.tgz`) || assets.find((a) => a && a.name === `${PACKAGE_NAME}-${latest}.tgz`);
        st = save({ latestVersion: latest, latestTag: String(rel.tag_name), latestUrl: rel.html_url || RELEASE_PAGE, releasePublishedAt: rel.published_at || '', checking: false, lastError: '' });
        const cmp = compareSemver(latest, cur);
        if (cmp <= 0) { st = save({ lastResult: 'up-to-date', checking: false }); fileLog(`check: up-to-date ${cur} (latest ${latest})`); return st; }
        if (!apply) { st = save({ lastResult: 'available', checking: false }); fileLog(`check: update available ${cur} -> ${latest}`); return st; }
        if (!asset) throw new Error(`release ${rel.tag_name} 缺少 ${PACKAGE_NAME}.tgz 资产`);
        fileLog(`update available ${cur} -> ${latest}; downloading ${asset.name} (${asset.size || '?'} bytes)`);
        const archive = path.join(cacheDir, `${PACKAGE_NAME}-${latest}.tgz`);
        const { buffer } = await downloadAsset(asset, archive);
        st = save({ downloadedAt: Date.now(), checking: false });
        const stage = path.join(cacheDir, `stage-${latest}-${Date.now()}`);
        try { fs.rmSync(stage, { recursive: true, force: true }); } catch { /* ignore */ }
        extractNpmTarball(buffer, stage);
        fileLog(`downloaded+verified sha256=${sha256Hex(buffer)} extracting done`);
        const res = applyStagedPackage(stage, targetDir, latest, cur, backupRoot);
        st = save({ lastResult: 'updated', updatedAt: Date.now(), fromVersion: cur, toVersion: latest, backupDir: res.backupDir, lastError: '', checking: false });
        fileLog(`applied ${cur} -> ${latest}; files=${res.files.length}; backup=${res.backupDir}; HMR will reload`);
        return st;
      } catch (error) {
        const message = errorDetail(error);
        st = save({ lastResult: 'error', lastError: message, checking: false });
        fileLog(`check/update failed: ${message}`);
        return st;
      } finally { active = null; }
    })();
    const result = await active; lastState = result; try { log(`update ${result.lastResult}: ${result.lastError || result.latestVersion || ''}`); } catch { /* ignore */ }
    return lastState;
  }
  function status() { const s = readState(); return { ...s, checking: !!active || s.checking, currentVersion: currentVersion(), autoUpdate: readSettings().autoUpdate !== false, checkMinutes: readSettings().updateCheckMinutes, releasePage: RELEASE_PAGE }; }
  /** Persist reload outcome written by the Host that requested HMR reconciliation. */
  function note(patch, logLine) {
    const next = save(patch); lastState = next;
    if (logLine) fileLog(logLine);
    return next;
  }
  return { checkAndUpdate, status, currentVersion, stateFile, note };
}
