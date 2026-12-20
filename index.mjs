// qq-system-persona — QQ 人设隐身注入（DSH Next Host half）
//
// 目标：模型每轮照常收到人设卡、固定规则与动态上下文，但 DSH 的会话记录/聊天界面里
// 只出现真实聊天（用户原文、助手回复/工具调用），不再出现 system 提示更新卡片或
// runtime-context 快照。实现方式：在 LLM 请求离开 Host、即将进入适配器时，对这次
// 请求的“临时副本”追加文本，不写入 session；不注册 systemPrompt.section/context。
//
// 数据来自 qq-bridge 写出的 state/system-persona.json（按 DSH sessionId 分桶）：
//   stable  — 完整稳定块（向后兼容）      parts — 稳定块分段（设置页逐项开关用）
//   dynamic — 本轮动态上下文（状态、记忆、快照、时间、心情、实况……）
//   role / key / preset — 供设置页显示与会话级角色卡覆盖
//
// 本插件不修改桥接、工具、沙箱、审批或模型参数；设置存于 ~/.dsh/qq-system-persona/settings.json。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createUpdater } from './updater.mjs';
import { createMemoryIntegration, MemoryError } from './memory-bridge.mjs';

export const name = 'qq-persona-shield';
export const inject = ['llm', 'webServer'];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
const BRIDGE_HOME = process.env.QQ_BRIDGE_DIR || path.resolve(__dirname, '../../..');
const BRIDGE_STATE_DIR = process.env.QQ_BRIDGE_STATE_DIR || path.join(BRIDGE_HOME, 'state');
const SNAPSHOT_FILE = process.env.QQ_SYSTEM_PERSONA_FILE || path.join(BRIDGE_STATE_DIR, 'system-persona.json');
const PLUGIN_DIR = path.join(DSH_HOME, 'qq-persona-shield');
const SETTINGS_FILE = path.join(PLUGIN_DIR, 'settings.json');
const STATS_FILE = path.join(PLUGIN_DIR, 'runtime.json');
const DEBUG_LOG = path.join(PLUGIN_DIR, 'debug.log');
const API_PREFIX = '/api/qq-persona-shield';
const MODULE_KEYS = ['persona', 'identity', 'token', 'reply', 'admin', 'antiAi', 'toolGuide', 'proactive', 'stickerPolicy'];
// 其他插件（如 dsh-schema-sanitize）会在 llm/stream waterfall 里再次调用 llm.stream(patched)。
// 可枚举 symbol 会被对象展开带入下一次调用；看到标记就跳过，保证同一请求只装订一次。
const INJECTED_FLAG = Symbol.for('dsh.qqPersonaShield.injected');
const DEFAULT_SETTINGS = Object.freeze({
  enabled: true,
  stable: Object.freeze({ persona: true, identity: true, token: true, reply: true, admin: true, antiAi: true, toolGuide: true, proactive: true, stickerPolicy: true }),
  dynamic: Object.freeze({ enabled: true }),
  role: Object.freeze({ mode: 'auto', fixed: '', overrides: {} }),
  custom: Object.freeze({ text: '' }),
  debugLog: false,
  autoUpdate: true,
  updateCheckMinutes: 360,
});
function defaultsCopy() { return JSON.parse(JSON.stringify(DEFAULT_SETTINGS)); }
function bool(v, d) { return typeof v === 'boolean' ? v : d; }
function normalizeSettings(raw) {
  const d = defaultsCopy();
  if (!raw || typeof raw !== 'object') return d;
  d.enabled = bool(raw.enabled, d.enabled);
  for (const k of MODULE_KEYS) d.stable[k] = bool(raw.stable && raw.stable[k], d.stable[k]);
  d.dynamic.enabled = bool(raw.dynamic && raw.dynamic.enabled, d.dynamic.enabled);
  const r = raw.role && typeof raw.role === 'object' ? raw.role : {};
  d.role.mode = r.mode === 'fixed' ? 'fixed' : 'auto';
  d.role.fixed = typeof r.fixed === 'string' && r.fixed.length <= 120 && !/[\\/:*?"<>|]/.test(r.fixed) && !r.fixed.includes('..') ? r.fixed : '';
  d.role.overrides = {};
  if (r.overrides && typeof r.overrides === 'object' && !Array.isArray(r.overrides)) {
    for (const [key, val] of Object.entries(r.overrides).slice(0, 200)) {
      if (typeof val !== 'string' || !val || val.length > 120 || /[\\/:*?"<>|]/.test(val) || val.includes('..')) continue;
      d.role.overrides[String(key)] = val;
    }
  }
  d.custom.text = typeof raw.custom?.text === 'string' ? raw.custom.text.slice(0, 12000) : '';
  d.debugLog = bool(raw.debugLog, d.debugLog);
  d.autoUpdate = bool(raw.autoUpdate, d.autoUpdate);
  d.updateCheckMinutes = Math.max(1, Math.min(1440, Number.isFinite(Number(raw.updateCheckMinutes)) ? Math.round(Number(raw.updateCheckMinutes)) : d.updateCheckMinutes));
  return d;
}
let updaterInstance = null;
let requestUpdateReload = null;
let memoryIntegration = null;
let settingsCache = null;
let settingsStamp = '';
function getSettings() {
  try {
    const st = fs.statSync(SETTINGS_FILE);
    const stamp = st.mtimeMs + ':' + st.size;
    if (settingsCache && stamp === settingsStamp) return settingsCache;
    settingsCache = normalizeSettings(JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')));
    settingsStamp = stamp;
    return settingsCache;
  } catch {
    if (!settingsCache) { settingsCache = defaultsCopy(); settingsStamp = ''; }
    return settingsCache;
  }
}
function saveSettings(raw) {
  const next = normalizeSettings(raw);
  fs.mkdirSync(PLUGIN_DIR, { recursive: true });
  const tmp = SETTINGS_FILE + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf8');
  fs.renameSync(tmp, SETTINGS_FILE);
  settingsCache = next;
  try { const st = fs.statSync(SETTINGS_FILE); settingsStamp = st.mtimeMs + ':' + st.size; } catch { settingsStamp = ''; }
  return next;
}
function debugLog(msg) {
  try { if (!getSettings().debugLog) return; fs.mkdirSync(PLUGIN_DIR, { recursive: true }); fs.appendFileSync(DEBUG_LOG, `[${new Date().toISOString()}] ${msg}\n`, 'utf8'); } catch { /* ignore */ }
}

let statsCache = null;
const initialStats = () => ({ startedAt: Date.now(), hookInstalled: false, hookError: '', calls: 0, qqRequests: 0, injected: 0, skippedDisabled: 0, skippedPurpose: 0, errors: 0, lastAt: 0, lastSessionId: '', lastKey: '', lastStableChars: 0, lastDynamicChars: 0, lastNativeChars: 0, lastRoleSource: '' });
function getStats() {
  if (statsCache) return statsCache;
  try { statsCache = { ...initialStats(), ...JSON.parse(fs.readFileSync(STATS_FILE, 'utf8')) }; } catch { statsCache = initialStats(); }
  return statsCache;
}
let statsLastWrite = 0;
function persistStats(force = false) {
  const now = Date.now(); if (!force && now - statsLastWrite < 1200) return; statsLastWrite = now;
  try { fs.mkdirSync(PLUGIN_DIR, { recursive: true }); const tmp = STATS_FILE + '.tmp-' + process.pid; fs.writeFileSync(tmp, JSON.stringify(statsCache, null, 2), 'utf8'); fs.renameSync(tmp, STATS_FILE); } catch { /* ignore */ }
}

// ── snapshot ──────────────────────────────────────────────────────────────────
let snapCache = { stamp: '', data: { version: 1, sessions: {} } };
function readSnapshot() {
  try {
    const st = fs.statSync(SNAPSHOT_FILE); const stamp = st.mtimeMs + ':' + st.size;
    if (stamp !== snapCache.stamp) {
      const data = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf8'));
      snapCache = { stamp, data: data && typeof data === 'object' && data.sessions && typeof data.sessions === 'object' ? data : { version: 1, sessions: {} } };
    }
    return snapCache.data;
  } catch { return { version: 1, sessions: {} }; }
}
function recForSession(sessionId) { if (!sessionId) return null; const r = readSnapshot().sessions[String(sessionId)]; return r && typeof r === 'object' ? r : null; }

// ── role cards (多角色适配) ──────────────────────────────────────────────────
const ROLES_DIR = process.env.QQ_ROLES_DIR || path.join(BRIDGE_HOME, 'roles');
const ROLE_STATE_FILE = path.join(BRIDGE_STATE_DIR, 'current-role.json');
let roleLib = null;
try { roleLib = await import(pathToFileURL(path.join(BRIDGE_HOME, 'src', 'role-card.js')).href); } catch (error) { debugLog('role-card.js 不可用：' + (error?.message || error)); }
function safeCardName(name) {
  const s = String(name || '').replace(/\.md$/i, '').trim();
  if (!s || s.length > 120 || s.startsWith('.') || s.includes('..') || /[\\/:*?"<>|\u0000-\u001f]/.test(s)) return '';
  return s;
}
const roleCache = new Map();
function renderRolePart(cardName) {
  const safe = safeCardName(cardName); if (!safe) return '';
  const file = path.join(ROLES_DIR, safe + '.md');
  if (!path.resolve(file).startsWith(path.resolve(ROLES_DIR) + path.sep)) return '';
  let st; try { st = fs.statSync(file); } catch { return ''; }
  const stamp = st.mtimeMs + ':' + st.size;
  let entry = roleCache.get(safe);
  if (!entry || entry.stamp !== stamp) {
    const raw = fs.readFileSync(file, 'utf8');
    let selected = raw;
    try { if (roleLib && typeof roleLib.selectRoleText === 'function') selected = roleLib.selectRoleText(raw, 'v2') || raw; } catch { /* 按原文 */ }
    const cardText = String(selected).trim();
    const text = `【当前角色】${safe}\n以下是你当前的人格卡，必须照它说话（优先级：安全规则/工具协议 > 本卡 > 其它风格提示；不要只记住角色名）：\n${cardText || raw.trim()}\n\n`;
    entry = { stamp, text };
    roleCache.set(safe, entry);
  }
  return entry.text;
}
function listRoles() {
  let files = [];
  try { files = fs.readdirSync(ROLES_DIR, { withFileTypes: true }).filter((d) => d.isFile() && /\.md$/i.test(d.name) && d.name.toLowerCase() !== 'readme.md'); } catch { return []; }
  return files.map((d) => {
    const id = d.name.replace(/\.md$/i, ''); const file = path.join(ROLES_DIR, d.name);
    try {
      const st = fs.statSync(file); const raw = fs.readFileSync(file, 'utf8');
      const heading = /^#\s+(.+)$/m.exec(raw); const title = heading ? heading[1].trim() : id;
      const rendered = renderRolePart(id);
      return { id, title, chars: rendered.length, sourceChars: raw.length, updatedAt: st.mtimeMs };
    } catch { return null; }
  }).filter(Boolean).sort((a, b) => a.id.localeCompare(b.id, 'zh'));
}
function currentBridgeRole() { try { return String(JSON.parse(fs.readFileSync(ROLE_STATE_FILE, 'utf8')).role || ''); } catch { return ''; } }
function roleChoiceFor(rec, settings) {
  const ov = rec.key && settings.role.overrides ? settings.role.overrides[rec.key] : '';
  if (ov) return { card: ov, source: 'override' };
  if (settings.role.mode === 'fixed' && settings.role.fixed) return { card: settings.role.fixed, source: 'fixed' };
  return { card: '', source: 'auto' };
}
function resolveRolePart(rec, settings) {
  const choice = roleChoiceFor(rec, settings);
  if (choice.card) { const t = renderRolePart(choice.card); if (t) return { text: t, source: choice.source, card: choice.card }; }
  if (rec.parts && typeof rec.parts.role === 'string') return { text: rec.parts.role, source: 'auto', card: String(rec.role || '') };
  return { text: typeof rec.stable === 'string' ? rec.stable : '', source: 'legacy', card: String(rec.role || '') };
}

// ── compose ──────────────────────────────────────────────────────────────────
function composeStable(rec, settings) {
  const choice = roleChoiceFor(rec, settings);
  let roleSource = choice.source; let roleCard = choice.card;
  if (!rec.parts || typeof rec.parts !== 'object') {
    if (!settings.stable.persona) return { text: '', roleSource: 'legacy-no-parts', roleCard: '' };
    return { text: String(rec.stable || ''), roleSource: 'legacy-no-parts', roleCard: String(rec.role || '') };
  }
  let out = '';
  if (settings.stable.persona) {
    const resolved = resolveRolePart(rec, settings); out += resolved.text || '';
    roleSource = resolved.source; roleCard = resolved.card;
  }
  for (const k of ['identity', 'token', 'reply', 'admin', 'antiAi', 'toolGuide', 'proactive', 'stickerPolicy']) {
    if (settings.stable[k] && typeof rec.parts[k] === 'string') out += rec.parts[k];
  }
  return { text: out, roleSource, roleCard };
}
function composeAll(rec, settings) {
  const stable = composeStable(rec, settings);
  let stableText = stable.text;
  const custom = String(settings.custom?.text || '').trim();
  if (custom) stableText += (stableText && !stableText.endsWith('\n\n') ? '\n\n' : '') + custom + '\n\n';
  const dynamic = settings.dynamic.enabled ? String(rec.dynamic || '') : '';
  return { stableText, dynamicText: dynamic, roleSource: stable.roleSource, roleCard: stable.roleCard };
}

// ── request hook ─────────────────────────────────────────────────────────────
function systemTextOf(message) {
  const c = message && message.content;
  if (typeof c === 'string') return c;
  if (!Array.isArray(c)) return '';
  return c.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('');
}
function rewriteRequest(options) {
  if (!options || typeof options !== 'object') return options;
  if (options[INJECTED_FLAG]) return options;
  const stats = getStats(); stats.calls += 1;
  const sid = options.sessionId === undefined || options.sessionId === null ? '' : String(options.sessionId);
  const rec = recForSession(sid); if (!rec) return options;
  stats.qqRequests += 1;
  if (options.purpose !== undefined) { stats.skippedPurpose += 1; persistStats(); return options; }
  const settings = getSettings();
  if (!settings.enabled) { stats.skippedDisabled += 1; persistStats(); return options; }
  const composed = composeAll(rec, settings);
  if (!composed.stableText.trim() && !composed.dynamicText.trim()) { persistStats(); return options; }
  const messages = Array.isArray(options.messages) ? options.messages.slice() : [];
  const idx = messages.findIndex((m) => m && m.role === 'system');
  let nativeText = '';
  if (idx >= 0) { try { nativeText = systemTextOf(messages[idx]); } catch { nativeText = ''; } }
  // 旧版 qq-system-persona 曾在已存在的 agent 上留下 complete 人设段（热更新不会重建 agent）。
  // 它组装出的原生 system 以【当前角色】开头；本插件已经接管人设，剔除这份旧段避免双份注入。
  // 其他插件的原生系统提示（不以【当前角色】开头）原样保留。
  const nativeTrim = nativeText.trim();
  if (/^【当前角色】[^\n]*\n以下是你当前的人格卡，必须照它说话/.test(nativeTrim)) nativeText = '';
  // 缓存友好的两段式布局：
  //   1) system 前缀只放稳定块 + 原生 system；逐轮变化的部分不得插在对话历史之前。
  //   2) 动态上下文（时间/天气/未读/记忆等）只在本请求尾部作为临时输入追加，不落会话。
  // 上一轮真正发给模型的前缀因此在下一轮仍逐字不变，稳定块和既有聊天历史都能命中前缀缓存。
  // 旧布局把动态块并进最前面的 system，每轮改一个时间就会让后面全部历史缓存失效。
  const stableSystem = [];
  if (composed.stableText.trim()) stableSystem.push(composed.stableText.replace(/\n+$/, ''));
  if (nativeText.trim()) stableSystem.push(nativeText);
  const systemPrefix = stableSystem.join('\n\n');
  const dynamicTail = composed.dynamicText.trim();
  let next = { ...options, messages, [INJECTED_FLAG]: true };
  if (idx >= 0) {
    const old = messages[idx];
    // 有稳定内容或刚清掉旧版残留时才替换原生 system；否则保留原对象。
    if (stableSystem.length || nativeText.trim() === '') messages[idx] = { ...old, content: [{ type: 'text', text: systemPrefix }] };
  } else if (typeof options.system === 'string') {
    if (composed.stableText.trim()) next.system = systemPrefix;
  } else if (systemPrefix) {
    messages.unshift({ role: 'system', content: [{ type: 'text', text: systemPrefix }] });
  }
  if (dynamicTail) {
    // RequestUserInput：仅用于这一次模型请求的尾部上下文，无 id/source，不写会话事件。
    messages.push({ role: 'user', content: [{ type: 'text', text: dynamicTail }] });
  }
  next = { ...next, messages };
  stats.injected += 1; stats.lastAt = Date.now(); stats.lastSessionId = sid; stats.lastKey = String(rec.key || '');
  stats.lastStableChars = composed.stableText.length; stats.lastDynamicChars = composed.dynamicText.length; stats.lastNativeChars = nativeText.length;
  stats.lastRoleSource = composed.roleSource;
  persistStats();
  let stackHint = '';
  if (settings.debugLog) { try { stackHint = ' stack=' + (new Error().stack || '').split('\n').slice(1, 9).map((s) => s.trim()).join(' <- '); } catch { /* ignore */ } }
  debugLog(`inject sid=${sid} key=${rec.key || ''} layout=cache-tail system=${systemPrefix.length} stable=${composed.stableText.length} dynamicTail=${dynamicTail.length} native=${nativeText.length} role=${composed.roleSource}:${composed.roleCard || ''} total=${systemPrefix.length + dynamicTail.length} nativeHead=${JSON.stringify(nativeText.slice(0, 48))} stableHead=${JSON.stringify(composed.stableText.slice(0, 24))}${stackHint}`);
  return next;
}
function diagLine(msg) { try { fs.mkdirSync(PLUGIN_DIR, { recursive: true }); fs.appendFileSync(path.join(PLUGIN_DIR, 'diag.log'), '[' + new Date().toISOString() + '] ' + msg + '\n', 'utf8'); } catch { /* ignore */ } }
function fnSource(fn) { try { return Function.prototype.toString.call(fn).replace(/\s+/g, ' ').slice(0, 220); } catch { return ''; } }
function installHook(ctx) {
  const llm = ctx.llm || (typeof ctx.get === 'function' ? ctx.get('llm') : null);
  const stats = getStats(); stats.startedAt = Date.now();
  if (!llm) { stats.hookInstalled = false; stats.hookError = 'llm 服务不可用'; persistStats(true); return () => {}; }
  const proto = Object.getPrototypeOf(llm);
  let hadOwn = Object.prototype.hasOwnProperty.call(llm, 'streamWithRegistration');
  let ownBefore = hadOwn ? llm.streamWithRegistration : null;
  let protoBefore = proto && proto.streamWithRegistration;
  diagLine('install: hadOwn=' + hadOwn + ' ownWrapper=' + !!(ownBefore && ownBefore.__qqPersonaWrapper) + ' ownName=' + (ownBefore && ownBefore.name) + ' protoIsOwn=' + !!(proto && Object.prototype.hasOwnProperty.call(proto, 'streamWithRegistration')) + ' protoWrapper=' + !!(protoBefore && protoBefore.__qqPersonaWrapper) + ' protoName=' + (protoBefore && protoBefore.name));
  // 清掉实例上所有历史 wrapper（热重载叠层），只保留原型原始实现。
  for (let i = 0; i < 12 && Object.prototype.hasOwnProperty.call(llm, 'streamWithRegistration'); i++) {
    try { delete llm.streamWithRegistration; diagLine('deleted own #' + (i + 1)); } catch (error) { diagLine('delete own failed: ' + (error && error.message || error)); break; }
  }
  let original = llm.streamWithRegistration;
  if (typeof original !== 'function' && typeof protoBefore === 'function') original = protoBefore;
  if (typeof original !== 'function') { stats.hookInstalled = false; stats.hookError = 'llm 服务没有 streamWithRegistration，无法安装请求钩子'; persistStats(true); return () => {}; }
  const src = fnSource(original);
  if (original.__qqPersonaWrapper || /rewriteRequest|__qqPersonaWrapper/.test(src) || (protoBefore && (protoBefore.__qqPersonaWrapper || protoBefore.name !== 'streamWithRegistration'))) {
    // 旧版曾把 wrapper 写到原型上；此时还原它原本的一行实现（dsh-llm/lib/index.js streamWithRegistration）。
    original = function streamWithRegistration(options, prepared) {
      return this.ctx.waterfall(this, 'llm/stream', options, () => this.adapterStream(options, prepared));
    };
    try { Object.defineProperty(proto, 'streamWithRegistration', { value: original, configurable: true, writable: true }); diagLine('replaced polluted proto method with clean original'); } catch (error) { diagLine('restore proto failed: ' + (error && error.message || error)); }
  }
  let target = proto; let installed = false;
  const originalProtoValue = original; // 原型上的干净原始方法
  const wrapper = function (options, prepared) {
    let next = options;
    try { next = rewriteRequest(options); } catch (error) {
      try { const s = getStats(); s.errors += 1; s.hookError = String(error && error.message || error); persistStats(true); debugLog('rewrite error: ' + (error && error.stack || error)); } catch { /* ignore */ }
    }
    return originalProtoValue.call(this, next, prepared);
  };
  wrapper.__qqPersonaWrapper = true;
  try { Object.defineProperty(proto, 'streamWithRegistration', { value: wrapper, configurable: true, writable: true }); installed = proto.streamWithRegistration === wrapper; target = proto; if (!installed) diagLine('define proto returned but !== wrapper'); } catch (error) { diagLine('install on proto failed: ' + (error && error.message || error)); installed = false; }
  if (!installed) {
    try { Object.defineProperty(llm, 'streamWithRegistration', { value: wrapper, configurable: true, writable: true }); installed = llm.streamWithRegistration === wrapper; target = llm; } catch (error) { diagLine('install on instance failed: ' + (error && error.message || error)); }
  }
  diagLine('install result: installed=' + installed + ' target=' + (target === llm ? 'instance' : 'proto') + ' originalSrc=' + src.slice(0, 140));
  stats.hookInstalled = installed;
  stats.hookError = installed ? '' : '无法挂钩 llm.streamWithRegistration';
  persistStats(true);
  return () => {
    try {
      if (installed && target === proto && proto.streamWithRegistration === wrapper) {
        if (Object.prototype.hasOwnProperty.call(proto, 'streamWithRegistration')) proto.streamWithRegistration = originalProtoValue;
        try { const s = getStats(); s.hookInstalled = false; persistStats(true); } catch { /* ignore */ }
        diagLine('cleanup: restored proto original');
      } else if (installed && target === llm && llm.streamWithRegistration === wrapper) {
        delete llm.streamWithRegistration;
        try { const s = getStats(); s.hookInstalled = false; persistStats(true); } catch { /* ignore */ }
        diagLine('cleanup: removed own wrapper');
      } else { diagLine('cleanup: skipped (not current)'); }
    } catch { /* ignore */ }
  };
}

// ── settings HTTP API (same-origin, used by the settings.section page) ───────
const MAX_BODY = 256 * 1024;
function sendJson(res, code, body) {
  const bytes = Buffer.from(JSON.stringify(body), 'utf8');
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'content-length': String(bytes.length), 'cache-control': 'no-store' });
  res.end(bytes);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    req.on('data', (c) => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error('请求体太大'), { statusCode: 413 })); return; } chunks.push(c); });
    req.on('end', () => { try { const t = Buffer.concat(chunks).toString('utf8'); resolve(t.trim() ? JSON.parse(t) : {}); } catch (e) { reject(Object.assign(new Error('不是合法 JSON'), { statusCode: 400 })); } });
    req.on('error', reject);
  });
}
function maskSecrets(text) {
  return String(text || '')
    .replace(/(【会话令牌】)[^\n（]*/g, '$1••••••••（已隐藏）')
    .replace(/(token\s*[=:：]\s*)[A-Za-z0-9_-]{8,}/gi, '$1••••••••')
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, (m) => (/^[a-f0-9]{32,}$/i.test(m) || /[A-Za-z]/.test(m)) ? m.slice(0, 4) + '…' + m.slice(-4) : m);
}
function previewFor(sid, settings) {
  const rec = recForSession(sid); if (!rec) return null;
  const composed = composeAll(rec, settings);
  return {
    sessionId: sid, key: rec.key || '', role: String(rec.role || ''), roleSource: composed.roleSource, roleCard: composed.roleCard,
    stableChars: composed.stableText.length, dynamicChars: composed.dynamicText.length,
    stableMasked: maskSecrets(composed.stableText), dynamicMasked: maskSecrets(composed.dynamicText),
  };
}
function statePayload() {
  const settings = getSettings(); const snap = readSnapshot(); const stats = getStats(); const roles = listRoles();
  const sessions = [];
  for (const [sid, rec] of Object.entries(snap.sessions)) {
    const choice = roleChoiceFor(rec, settings); const composed = composeAll(rec, settings); const active = !!recForSession(sid);
    let roleTitle = String(rec.role || rec.roleCard || ''); if (choice.card) { const hit = roles.find((r) => r.id === choice.card); roleTitle = hit ? hit.title : choice.card; }
    sessions.push({
      sessionId: sid, key: String(rec.key || ''), preset: String(rec.preset || ''), bridgeRole: String(rec.role || ''), roleTitle, roleMode: choice.card ? choice.source : 'auto',
      roleOverride: String(settings.role.overrides[rec.key] || ''),
      stableChars: composed.stableText.length, dynamicChars: composed.dynamicText.length,
      partChars: rec.parts && typeof rec.parts === 'object' ? Object.fromEntries(Object.entries(rec.parts).map(([k, v]) => [k, typeof v === 'string' ? v.length : 0])) : null,
      updatedAt: Number(rec.updatedAt || 0), hasParts: !!(rec.parts && typeof rec.parts === 'object'),
    });
  }
  sessions.sort((a, b) => a.key.localeCompare(b.key));
  return {
    ok: true, settings, defaults: defaultsCopy(), modules: MODULE_KEYS,
    runtime: { hookInstalled: !!stats.hookInstalled, hookError: stats.hookError || '', calls: stats.calls, qqRequests: stats.qqRequests, injected: stats.injected, skippedDisabled: stats.skippedDisabled, skippedPurpose: stats.skippedPurpose, errors: stats.errors, lastAt: stats.lastAt, lastSessionId: stats.lastSessionId, lastKey: stats.lastKey, lastStableChars: stats.lastStableChars, lastDynamicChars: stats.lastDynamicChars, lastNativeChars: stats.lastNativeChars, lastRoleSource: stats.lastRoleSource, now: Date.now() },
    sessions, roles, bridge: { home: BRIDGE_HOME, stateDir: BRIDGE_STATE_DIR, rolesDir: ROLES_DIR, snapshotFile: SNAPSHOT_FILE, snapshotExists: fs.existsSync(SNAPSHOT_FILE), roleEngineReady: !!roleLib, currentRole: currentBridgeRole(), settingsFile: SETTINGS_FILE },
    uiHiding: true, update: updaterInstance ? updaterInstance.status() : null,
    memory: memoryIntegration ? memoryIntegration.summary() : { available: false, reason: '记忆联动尚未初始化' },
  };
}
function createHandler() {
  return async function handler(req, res) {
    const url = new URL(req.url || '/', 'http://localhost');
    const route = url.pathname.slice(API_PREFIX.length) || '/';
    const method = req.method || 'GET';
    try {
      if (route === '/state' && method === 'GET') return sendJson(res, 200, statePayload());
      if (route === '/settings' && method === 'POST') {
        const body = await readBody(req);
        const saved = saveSettings(body && body.settings ? body.settings : body);
        debugLog('settings saved');
        return sendJson(res, 200, { ...statePayload(), saved: true, savedSettings: saved });
      }
      if (route === '/reset' && method === 'POST') {
        saveSettings(defaultsCopy());
        return sendJson(res, 200, { ...statePayload(), reset: true });
      }
      if (route === '/preview' && method === 'GET') {
        const sid = String(url.searchParams.get('session') || '');
        const settings = getSettings();
        const pv = previewFor(sid, settings);
        if (!pv) return sendJson(res, 404, { ok: false, error: '这个会话还没有桥接快照' });
        return sendJson(res, 200, { ok: true, preview: pv, settingsApplied: settings });
      }
      if (route === '/roles' && method === 'GET') return sendJson(res, 200, { ok: true, roles: listRoles(), rolesDir: ROLES_DIR });
      if (route === '/update/state' && method === 'GET') return sendJson(res, 200, { ok: true, update: updaterInstance ? updaterInstance.status() : null });
      if (route === '/update/check' && method === 'POST') {
        const body = await readBody(req);
        if (!updaterInstance) return sendJson(res, 503, { ok: false, error: '更新器尚未初始化' });
        const st = await updaterInstance.checkAndUpdate({ source: 'manual', apply: body && body.apply !== false });
        if (st.lastResult === 'updated' && requestUpdateReload) requestUpdateReload(800);
        return sendJson(res, 200, { ok: true, update: updaterInstance.status(), state: st });
      }
      if (route === '/memory/list' && method === 'GET') {
        if (!memoryIntegration) return sendJson(res, 503, { ok: false, code: 'MEMORY_UNAVAILABLE', error: '记忆联动尚未初始化' });
        return sendJson(res, 200, await memoryIntegration.list());
      }
      if (route === '/memory/get' && method === 'GET') {
        if (!memoryIntegration) return sendJson(res, 503, { ok: false, code: 'MEMORY_UNAVAILABLE', error: '记忆联动尚未初始化' });
        return sendJson(res, 200, { ok: true, ...(await memoryIntegration.get(String(url.searchParams.get('scope') || 'main'), String(url.searchParams.get('id') || ''))) });
      }
      if (route === '/memory/add' && method === 'POST') {
        if (!memoryIntegration) return sendJson(res, 503, { ok: false, code: 'MEMORY_UNAVAILABLE', error: '记忆联动尚未初始化' });
        const body = await readBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new MemoryError('请求体必须是 JSON 对象。', { status: 400, code: 'MEMORY_INVALID' });
        const result = await memoryIntegration.add(body);
        if (result.kind === 'duplicate') throw new MemoryError('这条记忆已存在（dsh-memory 判定为重复），没有新增。', { status: 409, code: 'MEMORY_DUPLICATE' });
        if (result.kind === 'rejected') throw new MemoryError('dsh-memory 的待重试队列已满，新记忆未写入；旧队列保持原样。', { status: 429, code: 'MEMORY_PENDING_FULL' });
        return sendJson(res, result.kind === 'deferred' ? 202 : 200, { ok: true, result });
      }
      if (route === '/memory/delete' && method === 'POST') {
        if (!memoryIntegration) return sendJson(res, 503, { ok: false, code: 'MEMORY_UNAVAILABLE', error: '记忆联动尚未初始化' });
        const body = await readBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new MemoryError('请求体必须是 JSON 对象。', { status: 400, code: 'MEMORY_INVALID' });
        return sendJson(res, 200, { ok: true, result: await memoryIntegration.remove(String(body.scope || 'main'), String(body.id || '')) });
      }
      return sendJson(res, 404, { ok: false, error: '未知接口：' + route });
    } catch (error) {
      const status = Number(error?.statusCode ?? error?.status);
      const code = status >= 400 && status < 600 ? status : 500;
      return sendJson(res, code, { ok: false, error: String(error?.message || error), ...(error?.code ? { code: String(error.code) } : {}) });
    }
  };
}

export function apply(ctx) {
  fs.mkdirSync(PLUGIN_DIR, { recursive: true });
  getSettings();
  debugLog(`plugin apply ${new Date().toISOString()} bridge=${BRIDGE_HOME}`);
  updaterInstance = createUpdater({ pluginDir: PLUGIN_DIR, targetDir: __dirname, readSettings: getSettings, log: debugLog });
  memoryIntegration = createMemoryIntegration(ctx);
  {
    let reloadTimer = null;
    let disposed = false;
    requestUpdateReload = (delay = 300) => {
      if (disposed) return;
      if (reloadTimer) clearTimeout(reloadTimer);
      reloadTimer = setTimeout(async () => {
        reloadTimer = null;
        if (disposed) return;
        const current = updaterInstance;
        const hmr = typeof ctx.get === 'function' ? ctx.get('hmr') : undefined;
        if (!hmr || typeof hmr.runExclusive !== 'function' || typeof hmr.reconcileProfile !== 'function') {
          current.note({ reloadState: 'unavailable', reloadError: 'HMR 服务不可用，新版将在下次重启 DSH 后加载', reloadedAt: 0 }, 'reload unavailable: HMR service not found; restart DSH to load updated files');
          return;
        }
        current.note({ reloadState: 'reloading', reloadError: '', reloadedAt: 0 }, 'reload: requesting HMR profile reconciliation');
        try {
          // This plugin was itself imported inside an HMR transaction; Node's AsyncLocalStorage
          // keeps that "executing" marker on timers created from here. Leave the stale context
          // before asking HMR for a fresh exclusive reconciliation, otherwise runExclusive()
          // correctly rejects it as a nested transaction ("HMR transactions cannot be nested").
          const reconcile = () => hmr.runExclusive(() => hmr.reconcileProfile([]));
          const out = hmr.executing && typeof hmr.executing.exit === 'function' ? await hmr.executing.exit(reconcile) : await reconcile();
          const pending = Array.isArray(out?.pending) ? out.pending.length : 0;
          if (out?.restartReason) current.note({ reloadState: 'restart-required', reloadError: String(out.restartReason), reloadedAt: 0 }, `reload: restart required (${out.restartReason})`);
          else if (pending) current.note({ reloadState: 'pending', reloadError: `${pending} 个模块需要重启后替换`, reloadedAt: 0 }, `reload: ${pending} changed module(s) pending a restart`);
          else current.note({ reloadState: 'reloaded', reloadError: '', reloadedAt: Date.now() }, 'reload: HMR reconciled the profile and reloaded updated modules');
        } catch (error) {
          const detail = String(error && error.message || error);
          current.note({ reloadState: 'error', reloadError: detail.slice(0, 1000), reloadedAt: 0 }, `reload failed: ${detail}`);
          debugLog('update HMR reconcile failed: ' + detail);
        }
      }, delay);
      if (typeof reloadTimer.unref === 'function') reloadTimer.unref();
    };
    ctx.effect(() => () => { disposed = true; if (reloadTimer) { clearTimeout(reloadTimer); reloadTimer = null; } }, 'qq-persona-shield: updater reload timer');
  }
  ctx.effect(() => installHook(ctx), 'qq-persona-shield: request hook');
  ctx.effect(() => {
    const dispose = ctx.webServer.register({ kind: 'prefix', path: API_PREFIX, handler: createHandler() });
    return () => { if (typeof dispose === 'function') dispose(); };
  }, 'qq-persona-shield: settings http');
  ctx.effect(() => {
    let stopped = false;
    const autoCheck = async () => {
      if (stopped) return;
      const settings = getSettings();
      if (!settings.autoUpdate) return;
      const u = updaterInstance.status();
      if (u.checking) return;
      const intervalMs = Math.max(1, Number(settings.updateCheckMinutes) || 360) * 60000;
      if (u.lastCheckAt && Date.now() - u.lastCheckAt < intervalMs) return;
      const st = await updaterInstance.checkAndUpdate({ source: 'auto', apply: true });
      if (st.lastResult === 'updated' && requestUpdateReload) requestUpdateReload(300);
    };
    // 首次安装/升级后 12 秒做一次，此后每 30 秒看是否到期（默认 6 小时；设置可调）。
    const first = setTimeout(() => { void autoCheck(); }, 12000);
    const timer = setInterval(() => { void autoCheck(); }, 30000);
    if (typeof first.unref === 'function') first.unref();
    if (typeof timer.unref === 'function') timer.unref();
    return () => { stopped = true; clearTimeout(first); clearInterval(timer); };
  }, 'qq-persona-shield: auto update');
  try { ctx.on('dispose', () => { try { const s = getStats(); s.hookInstalled = false; persistStats(true); } catch { /* ignore */ } }); } catch { /* ignore */ }
}
