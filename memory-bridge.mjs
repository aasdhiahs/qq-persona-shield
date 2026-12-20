// Optional dsh-memory integration for qq-persona-shield.
//
// dsh-memory 2.5.x registers no Cordis service and its own web panel is deliberately
// read-only. We therefore discover the active loader entry, use the exports of the
// already-loaded dsh-memory package, and keep all reads/writes inside that package's
// public storage layer (INDEX/body parsers, validation, archive lock and journaled
// transactions). This file never opens INDEX.md/facts.md directly for mutation.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const MEMORY_PACKAGE = 'dsh-memory';

export class MemoryError extends Error {
  constructor(message, { status = 400, code = 'MEMORY_ERROR' } = {}) {
    super(message);
    this.name = 'MemoryError';
    this.status = status;
    this.code = code;
  }
}

function namespaceOf(value) {
  if (!value || typeof value !== 'object') return null;
  const candidates = [value, value.default];
  for (const candidate of candidates) {
    if (candidate && typeof candidate.rememberCandidate === 'function' && typeof candidate.readIndex === 'function') return candidate;
  }
  return null;
}

function safeMessage(error, roots = []) {
  let text = String(error && error.message ? error.message : error || '未知错误').replace(/\s+/g, ' ').trim();
  for (const root of roots) {
    if (!root) continue;
    const variants = new Set([root, root.replace(/\\/g, '/'), root.replace(/\//g, '\\')]);
    for (const variant of variants) if (variant) text = text.split(variant).join('[memory_root]');
  }
  return text.slice(0, 360) || '未知错误';
}

function canonicalPath(value) {
  const resolved = path.resolve(String(value || ''));
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function readJsonFile(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/** Find the currently active dsh-memory loader entry and its already imported exports. */
function findActiveMemory(ctx) {
  try {
    const loader = typeof ctx?.get === 'function' ? ctx.get('loader') : ctx?.loader;
    if (!loader || typeof loader.entries !== 'function') return null;
    for (const entry of loader.entries()) {
      const name = String(entry?.options?.name || '');
      const id = String(entry?.options?.id || '');
      if (name !== MEMORY_PACKAGE && id !== MEMORY_PACKAGE) continue;
      if (entry.disabled) continue;
      if (!entry.fiber) continue;
      const api = namespaceOf(entry.moduleNamespace);
      if (api) return { entry, api, rawConfig: entry.options?.config && typeof entry.options.config === 'object' ? entry.options.config : {} };
    }
  } catch { /* optional integration: never break persona injection */ }
  return null;
}

function resolveRuntime(active) {
  const { api: dsh, rawConfig } = active;
  const earlyRoot = dsh.resolveMemoryRoot(rawConfig.memory_root);
  // dsh-memory's UI writes behavior settings overrides into <root>/.settings.json.
  // It validates these on load; here we only consume plain values through its resolver.
  const stored = readJsonFile(path.join(earlyRoot, '.settings.json'));
  const storedObject = stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {};
  const effective = { ...rawConfig, ...storedObject };
  const config = dsh.resolvePluginConfig(effective);
  const root = dsh.resolveMemoryRoot(typeof effective.memory_root === 'string' ? effective.memory_root : config.memory_root);
  const banksRaw = typeof rawConfig.banks_file === 'string' ? rawConfig.banks_file.trim() : '';
  const banksFile = banksRaw ? path.resolve(banksRaw) : '';
  const scopes = [{ id: 'main', label: '主库', root }];
  const seen = new Map([[canonicalPath(root), 'main']]);
  if (banksFile) {
    const banks = readJsonFile(banksFile);
    if (banks && banks.banks && typeof banks.banks === 'object') {
      for (const [name, value] of Object.entries(banks.banks)) {
        const target = typeof value?.root === 'string' ? value.root.trim() : '';
        if (!target) continue;
        const abs = path.resolve(target);
        if (!fs.existsSync(abs)) continue;
        const key = canonicalPath(abs);
        if (seen.has(key)) continue;
        const labelKey = String(name || '').trim() || 'default';
        const id = 'bank:' + encodeURIComponent(labelKey);
        if (seen.has(id)) continue;
        seen.set(key, id);
        scopes.push({ id, label: labelKey, root: abs });
      }
    }
  }
  return { dsh, config, root, banksFile, scopes };
}

function memoryView(scope, entry, body = null) {
  return {
    scope: scope.id, scopeLabel: scope.label,
    id: String(entry.id || ''), topic: String(entry.topic || ''), summary: String(entry.summary || ''),
    key: String(body?.key ?? entry.topic ?? ''), value: String(body?.value ?? ''),
    reason: String(body?.reason ?? ''), bodyMissing: body === null,
    zone: String(entry.zone || ''), file: String(entry.file || ''),
    tags: Array.isArray(entry.tags) ? entry.tags.map(String) : [],
    confidence: String(entry.confidence || ''), pin: entry.pin === true, rep: Number(entry.rep) || 0,
    createdAt: entry.createdAt || '', lastReinforcedAt: entry.lastReinforcedAt || '',
    fadeCandidateAt: entry.fadeCandidateAt || null, fadedAt: entry.fadedAt || null,
  };
}

async function readOptionalText(file) {
  try { return await fsp.readFile(file, 'utf8'); }
  catch (error) { if (error && error.code === 'ENOENT') return null; throw error; }
}

function configFailure(dsh, error, roots) {
  if (typeof dsh.isLockBusyError === 'function' && dsh.isLockBusyError(error)) {
    return new MemoryError('dsh-memory 正在归档或处理其他写入，请稍后重试。', { status: 423, code: 'MEMORY_BUSY' });
  }
  return error instanceof MemoryError ? error : new MemoryError(safeMessage(error, roots), { status: 500, code: 'MEMORY_WRITE_FAILED' });
}

/**
 * Transactional exact-id deletion using dsh-memory's exported storage primitives:
 * same archive lock + heartbeat, crash recovery, prepared journal, atomic apply/commit.
 * Removes the INDEX row and primary body line from facts.md/faded.md in one transaction;
 * archive history, pending queue and unrelated entries stay intact. This is a hard delete
 * of this entry's managed index/body record (not a model-side "forget" request).
 */
async function deleteEntry(dsh, root, id, config) {
  const now = new Date().toISOString();
  const runId = `qq-persona-ui-delete-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const lockDir = path.join(root, '.lock');
  return dsh.withArchiveLock(lockDir, { runId, pid: process.pid, acquiredAt: now, heartbeatAt: now }, {
    now, ttlSeconds: config.lock_ttl_s, heartbeatSeconds: config.lock_heartbeat_s, waitMs: 5000, retryMs: 25,
  }, async (assertHeld) => {
    await dsh.recoverBeforeWrite(root);
    const indexOld = await readOptionalText(path.join(root, 'INDEX.md'));
    if (indexOld === null) return { kind: 'not_found' };
    const entries = dsh.parseIndexTable(indexOld);
    const target = entries.find((entry) => entry && entry.id === id);
    if (!target) return { kind: 'not_found' };
    const { bodyTexts, bodies, fileOf } = await dsh.readBodyState(root);
    const nextEntries = entries.filter((entry) => entry.id !== id);
    const indexAfter = dsh.serializeIndexTable(nextEntries);
    const bodyAfter = dsh.applyBodyChanges(bodyTexts, fileOf, new Map(), [], new Set([id]), new Map(), new Map(bodies.map((body) => [body.id, body])));
    const operations = [];
    const add = (phase, targetFile, before, after) => {
      if (after === null || after === before) return;
      operations.push({ sequence: operations.length + 1, phase, target: targetFile,
        beforeHash: dsh.hashContent(before), afterHash: dsh.hashContent(after), payload: after });
    };
    add('index', 'INDEX.md', indexOld, indexAfter);
    for (const file of ['facts.md', 'faded.md']) add('body', file, bodyTexts[file] ?? null, bodyAfter[file] ?? null);
    const transaction = { runId, hour: dsh.archiveHour(now), archiveVersion: '1', operations };
    await assertHeld();
    await dsh.prepareTransaction(root, transaction);
    const applied = await dsh.applyTransaction(root, transaction, { assertHeld });
    if (applied && applied.status === 'reconcile') throw new Error('删除遇到并发写入，已交给 dsh-memory 事务恢复处理；请刷新后重试。');
    // Manual delete is not the hourly archive: never advance its cursor.
    await dsh.commitTransaction(root, transaction, now, { advanceCursor: false, assertHeld });
    return { kind: 'deleted', id, topic: String(target.topic || '') };
  });
}

export function createMemoryIntegration(ctx) {
  function ready() {
    const active = findActiveMemory(ctx);
    if (!active) return null;
    try { return resolveRuntime(active); } catch { return null; }
  }
  function summary() {
    const active = findActiveMemory(ctx);
    if (!active) return { available: false, reason: '未检测到启用的 dsh-memory 插件' };
    try {
      const runtime = resolveRuntime(active);
      return { available: true, provider: MEMORY_PACKAGE, scopes: runtime.scopes.map(({ id, label }) => ({ id, label })) };
    } catch (error) {
      return { available: false, reason: 'dsh-memory 已加载，但读取其运行配置失败：' + safeMessage(error) };
    }
  }
  function requireReady() {
    const active = findActiveMemory(ctx);
    if (!active) throw new MemoryError('未检测到启用的 dsh-memory 插件。', { status: 404, code: 'MEMORY_UNAVAILABLE' });
    try { return resolveRuntime(active); }
    catch (error) { throw new MemoryError('读取 dsh-memory 运行配置失败：' + safeMessage(error), { status: 500, code: 'MEMORY_CONFIG' }); }
  }
  function scopeOf(runtime, scopeId) {
    const scope = runtime.scopes.find((item) => item.id === String(scopeId || 'main')) || null;
    if (!scope) throw new MemoryError('未知的记忆库范围。', { status: 400, code: 'MEMORY_SCOPE' });
    return scope;
  }
  async function list() {
    const active = findActiveMemory(ctx);
    if (!active) return { available: false, reason: '未检测到启用的 dsh-memory 插件', scopes: [], entries: [], total: 0 };
    let runtime;
    try { runtime = resolveRuntime(active); }
    catch (error) { return { available: false, reason: '读取 dsh-memory 运行配置失败：' + safeMessage(error), scopes: [], entries: [], total: 0 }; }
    const results = await Promise.all(runtime.scopes.map(async (scope) => {
      try {
        const [indexRows, bodyState] = await Promise.all([runtime.dsh.readIndex(scope.root), runtime.dsh.readBodyState(scope.root)]);
        const byId = new Map((bodyState.bodies || []).map((body) => [body.id, body]));
        const rows = indexRows.map((row) => memoryView(scope, row, byId.get(row.id) || null));
        return { scope, rows, error: '' };
      } catch { return { scope, rows: [], error: '读取该库的 INDEX.md 失败；未返回不可信的部分内容。' }; }
    }));
    const entries = [];
    const scopes = [];
    const errors = [];
    for (const result of results) {
      entries.push(...result.rows);
      scopes.push({ id: result.scope.id, label: result.scope.label, count: result.rows.length, error: result.error });
      if (result.error) errors.push({ scope: result.scope.id, message: result.error });
    }
    return { available: true, provider: MEMORY_PACKAGE, total: entries.length, entries, scopes, errors };
  }
  async function get(scopeId, id) {
    const runtime = requireReady(); const scope = scopeOf(runtime, scopeId);
    if (typeof id !== 'string' || !id.trim()) throw new MemoryError('缺少记忆 ID。', { status: 400, code: 'MEMORY_ID' });
    let body;
    try { body = await runtime.dsh.readEntry(scope.root, id); }
    catch { throw new MemoryError('读取记忆正文失败。', { status: 500, code: 'MEMORY_READ' }); }
    if (!body) throw new MemoryError('这条记忆不存在，可能已被归档或其他界面删除。', { status: 404, code: 'MEMORY_NOT_FOUND' });
    let meta = null;
    try { meta = (await runtime.dsh.readIndex(scope.root)).find((entry) => entry.id === id) || null; } catch { /* body is already authoritative */ }
    return { scope: { id: scope.id, label: scope.label }, entry: {
      ...memoryView(scope, meta || { id, topic: body.key, summary: body.summary || '', tags: body.tags || [] }),
      key: String(body.key || ''), value: String(body.value || ''), reason: String(body.reason || ''), summary: String(body.summary || meta?.summary || ''),
      tags: Array.isArray(body.tags) ? body.tags.map(String) : [], eventAt: body.eventAt || null,
      observedAt: body.observedAt || '', updatedAt: body.updatedAt || '',
    } };
  }
  async function add(input = {}) {
    const runtime = requireReady(); const scope = scopeOf(runtime, input.scope || 'main');
    const body = input && typeof input === 'object' ? input : {};
    if (typeof body.key !== 'string' || typeof body.value !== 'string') throw new MemoryError('主题与正文必须是文本。', { status: 400, code: 'MEMORY_INVALID' });
    const rawCandidate = {
      key: body.key.trim(), value: body.value.trim(), reason: typeof body.reason === 'string' ? body.reason.trim() : '',
      tags: Array.isArray(body.tags) ? body.tags.filter((tag) => typeof tag === 'string').map((tag) => tag.trim()).filter(Boolean) : [],
      confidence: body.confidence === undefined ? '中' : body.confidence, pin: body.pin === true, event_at: null,
    };
    let candidate;
    try {
      const parsed = runtime.dsh.parseCandidates({ candidates: [rawCandidate] });
      candidate = Array.isArray(parsed) ? parsed[0] : null;
      if (!candidate) throw new Error('候选未通过校验');
    } catch (error) { throw new MemoryError('新增内容不合规：' + safeMessage(error, [runtime.root]), { status: 400, code: 'MEMORY_INVALID' }); }
    const now = new Date().toISOString();
    try {
      const outcome = await runtime.dsh.rememberCandidate(scope.root, candidate, {
        now, runId: `qq-persona-ui-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`, config: runtime.config,
      });
      return { kind: String(outcome?.kind || 'duplicate'), id: outcome?.id || '', reason: outcome?.reason || '', scope: { id: scope.id, label: scope.label } };
    } catch (error) { throw configFailure(runtime.dsh, error, [runtime.root]); }
  }
  async function remove(scopeId, id) {
    const runtime = requireReady(); const scope = scopeOf(runtime, scopeId);
    if (typeof id !== 'string' || !id.trim()) throw new MemoryError('缺少记忆 ID。', { status: 400, code: 'MEMORY_ID' });
    try {
      const outcome = await deleteEntry(runtime.dsh, scope.root, id, runtime.config);
      if (outcome.kind === 'not_found') throw new MemoryError('这条记忆不存在，可能已被归档或其他界面删除。', { status: 404, code: 'MEMORY_NOT_FOUND' });
      return { ...outcome, scope: { id: scope.id, label: scope.label } };
    } catch (error) { throw configFailure(runtime.dsh, error, [runtime.root]); }
  }
  return { summary, list, get, add, remove };
}
