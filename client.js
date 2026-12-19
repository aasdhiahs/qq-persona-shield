/**
 * qq-persona-shield — 浏览器半侧（手写 __ModuleLoader__ bundle，无需构建）。
 * 设置 → 人设隐身注入：总览 / 注入内容 / 人设卡 / 会话与预览 / 高级。
 * 与 Host 半侧只走同源 fetch（/api/qq-system-persona/*）。
 */
window.__ModuleLoader__.load({
  id: 'qq-persona-shield',
  factory: function (require) {
    var module = { exports: {} };
    var React = require('react');
    var h = React.createElement;
    var useState = React.useState;
    var useEffect = React.useEffect;
    var useCallback = React.useCallback;
    var useMemo = React.useMemo;
    var useRef = React.useRef;
    var API = '/api/qq-persona-shield';
    var REPO_URL = 'https://github.com/aasdhiahs/qq-persona-shield';
    var UPDATE_URL = REPO_URL + '/releases/latest';
    var MODULE_META = [
      { key: 'persona', label: '人设卡内容', desc: '角色卡标题与正文——人格、语气、表达习惯和关系分寸的核心来源。', badge: '核心' },
      { key: 'identity', label: '身份说明', desc: 'QQ 昵称与账号；让模型知道别人 @、叫名字或引用时指的就是自己。' },
      { key: 'token', label: '会话令牌', desc: '调用 QQ 状态工具的凭据。关闭后发消息、发表情等工具可能调用失败。', badge: '工具依赖' },
      { key: 'reply', label: '回复目标与长度', desc: '当前平台与会话 key、发送限制，以及每次回复的句数/字数建议。' },
      { key: 'admin', label: '管理员私聊 · 特权模式', desc: '仅在管理员私聊出现：授权操作本机的说明和边界。' },
      { key: 'antiAi', label: '反 AI 味', desc: '别当客服、少用绝对化套话等通用语气约束。' },
      { key: 'toolGuide', label: '工具速查', desc: 'QQ 发言、出图、表情包、联网、浏览器与记忆工具的入口说明。' },
      { key: 'proactive', label: '积极性提示', desc: '私聊与群聊不同的主动参与、接话和收尾倾向。' },
      { key: 'stickerPolicy', label: '表情包策略', desc: '何时主动发表情、频率、选择与禁忌。' },
    ];
    var TABS = [
      { id: 'overview', label: '总览', icon: 'spark' },
      { id: 'modules', label: '注入内容', icon: 'layers' },
      { id: 'roles', label: '人设卡', icon: 'id' },
      { id: 'sessions', label: '会话与预览', icon: 'eye' },
      { id: 'advanced', label: '高级', icon: 'sliders' },
    ];
    var ICONS = {
      spark: 'M12 2.5l1.9 5.4 5.6 1.6-5.6 1.6L12 16.5l-1.9-5.4L4.5 9.5l5.6-1.6L12 2.5z M18.5 14.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1z M5 15l.8 1.7L7.5 17.5 5.8 18.3 5 20l-.8-1.7L2.5 17.5l1.7-.8L5 15z',
      layers: 'M12 3l9 5-9 5-9-5 9-5z M3 12.5l9 5 9-5 M3 17l9 5 9-5',
      id: 'M4 5h16a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V6a1 1 0 011-1z M8.5 9.5a2 2 0 100 4 2 2 0 000-4z M5.5 16.2c.4-1.7 1.6-2.7 3-2.7s2.6 1 3 2.7 M14 9h4 M14 12h3 M14 15h2',
      eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z M12 9.2a2.8 2.8 0 100 5.6 2.8 2.8 0 000-5.6z',
      sliders: 'M4 6h9 M17 6h3 M4 12h3 M11 12h9 M4 18h11 M19 18h1 M13 4v4 M7 10v4 M15 16v4',
      shield: 'M12 3l7 3v5c0 4.5-2.8 8-7 10-4.2-2-7-5.5-7-10V6l7-3z M8.5 12l2.3 2.3 4.7-4.6',
      save: 'M5 3h11l3 3v15H5V3z M8 3v6h8V3 M8 21v-8h8v8',
      reset: 'M4 12a8 8 0 102.3-5.7 M4 4v4h4',
      folder: 'M3 6a1 1 0 011-1h5l2 2h9a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V6z',
      bolt: 'M13 2L4 14h6l-1 8 9-12h-6l1-8z',
      lock: 'M6 11V8a6 6 0 1112 0v3 M5 11h14v10H5V11z M12 15v2',
      check: 'M4.5 12.5l5 5 10-11',
    };
    function Icon(props) {
      var name = props.name || 'spark'; var size = props.size || 16;
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: props.strokeWidth || 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', style: { flex: '0 0 auto', display: 'block' } }, h('path', { d: ICONS[name] || ICONS.spark }));
    }
    function clone(v) { return JSON.parse(JSON.stringify(v)); }
    function cx() { var r = []; for (var i = 0; i < arguments.length; i++) if (arguments[i]) r.push(arguments[i]); return r.join(' '); }
    function errText(e) { return e && e.message ? e.message : String(e); }
    function readJson(res) {
      return res.text().then(function (t) {
        var d = null; try { d = t === '' ? null : JSON.parse(t); } catch (e) { d = null; }
        if (!res.ok) throw new Error(d && d.error ? d.error : 'HTTP ' + res.status);
        return d;
      });
    }
    function apiGet(path) { return fetch(API + path, { cache: 'no-store' }).then(readJson); }
    function apiPost(path, body) { return fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) }).then(readJson); }
    function fmtTime(ms) {
      if (!ms) return '尚未发生';
      var d = new Date(Number(ms)); if (isNaN(d.getTime())) return '—';
      var now = Date.now(); var diff = now - ms;
      var p = function (n) { return String(n).padStart(2, '0'); };
      var hm = p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
      if (diff >= 0 && diff < 60000) return '刚刚 · ' + hm; if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前 · ' + hm;
      return d.getMonth() + 1 + '/' + d.getDate() + ' ' + hm;
    }
    function fmtChars(n) { n = Number(n) || 0; if (n >= 10000) return (n / 1000).toFixed(1) + 'k'; return String(n); }
    function pct(a, b) { if (!b) return 0; return Math.max(0, Math.min(100, Math.round(a / b * 100))); }
    function updateLabel(u) {
      if (!u) return '尚未检查';
      if (u.checking) return '正在检查 / 更新…';
      return ({ idle: '尚未检查', checking: '正在检查…', 'up-to-date': '已是最新', updated: '已自动更新', available: '有新版本可用', error: '检查失败' }[u.lastResult] || u.lastResult || '尚未检查');
    }
    function updateTone(u) {
      if (!u) return 'off';
      if (u.lastResult === 'updated') return 'ok';
      if (u.lastResult === 'up-to-date') return 'ok';
      if (u.lastResult === 'error') return 'err';
      if (u.checking || u.lastResult === 'checking') return 'warn';
      return 'off';
    }
    function reloadLabel(u) {
      if (!u || !u.reloadState) return '尚未触发';
      return ({ reloading: '正在请求 DSH HMR 重载…', reloaded: '已热重载（HMR）', unavailable: 'HMR 不可用，重启 DSH 后生效', 'restart-required': '需要重启 DSH', pending: '部分模块等待重启替换', error: 'HMR 重载失败' }[u.reloadState] || u.reloadState);
    }
    function reloadNeedsRestart(u) { return !!(u && ['unavailable', 'restart-required', 'pending', 'error'].includes(u.reloadState)); }

    var CSS = `
    .qsp-root{--qsp-bg:var(--dsw-alias-bg-base,var(--dsw-alias-bg-layer-1,#f6f5f3));--qsp-card:var(--dsw-alias-bg-layer-1,#fff);--qsp-raised:var(--dsw-alias-bg-layer-2,#f0efec);--qsp-field:var(--dsw-alias-bg-layer-3,var(--dsw-alias-bg-layer-2,#faf9f7));--qsp-fg:var(--dsw-alias-label-primary,#1c1b19);--qsp-muted:var(--dsw-alias-label-secondary,#6b675f);--qsp-faint:var(--dsw-alias-label-tertiary,#918c83);--qsp-line:var(--dsw-alias-border-l2,#e5e1d9);--qsp-line-soft:var(--dsw-alias-border-l1,#efebe4);--qsp-brand:var(--dsw-alias-brand-primary,var(--dsw-alias-button-primary-fill,#3b5bdb));--qsp-brand-ink:var(--dsw-alias-label-primary-foreground,#fff);--qsp-ok:var(--dsw-alias-state-success-primary,#2f7a52);--qsp-warn:var(--dsw-alias-state-warn-primary,#9a6b23);--qsp-err:var(--dsw-alias-state-error-primary,#b54436);--qsp-hover:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.08));color:var(--qsp-fg);font-family:var(--dsw-font-sans,-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif);font-size:14px;line-height:1.55;max-width:960px;margin:0 auto;padding:4px 4px 48px;box-sizing:border-box}
    .qsp-root *,.qsp-root *::before,.qsp-root *::after{box-sizing:border-box}
    .qsp-hero{position:relative;overflow:hidden;border:1px solid var(--qsp-line-soft);border-radius:22px;padding:22px 24px 20px;background:linear-gradient(140deg,color-mix(in srgb,var(--qsp-brand) 10%,var(--qsp-card)) 0%,var(--qsp-card) 48%,color-mix(in srgb,var(--qsp-brand) 5%,var(--qsp-card)) 100%);box-shadow:0 1px 2px rgba(0,0,0,.03),0 12px 34px -24px rgba(0,0,0,.28)}
    .qsp-hero::after{content:"";position:absolute;right:-70px;top:-90px;width:250px;height:250px;border-radius:50%;background:radial-gradient(circle,color-mix(in srgb,var(--qsp-brand) 15%,transparent),transparent 68%);pointer-events:none}
    .qsp-hero-top{display:flex;align-items:flex-start;gap:14px;position:relative;z-index:1}
    .qsp-mark{width:44px;height:44px;border-radius:14px;display:grid;place-items:center;color:var(--qsp-brand-ink);background:linear-gradient(145deg,var(--qsp-brand),color-mix(in srgb,var(--qsp-brand) 72%,#000));box-shadow:0 6px 14px -8px color-mix(in srgb,var(--qsp-brand) 70%,transparent);flex:0 0 auto}
    .qsp-hero-title{flex:1;min-width:0}
    .qsp-kicker{font-size:11px;font-weight:650;letter-spacing:.11em;text-transform:uppercase;color:var(--qsp-brand);margin-bottom:3px}
    .qsp-h1{margin:0;font-size:23px;line-height:1.25;font-weight:680;letter-spacing:-.015em}
    .qsp-sub{margin:6px 0 0;color:var(--qsp-muted);font-size:13px;max-width:620px}
    .qsp-hero-actions{display:flex;align-items:center;gap:8px;flex:0 0 auto;position:relative;z-index:1}
    .qsp-pill{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:999px;font-size:12px;font-weight:600;white-space:nowrap;border:1px solid transparent}
    .qsp-pill-on{color:var(--qsp-ok);background:color-mix(in srgb,var(--qsp-ok) 11%,transparent);border-color:color-mix(in srgb,var(--qsp-ok) 24%,transparent)}
    .qsp-pill-off{color:var(--qsp-muted);background:var(--qsp-raised);border-color:var(--qsp-line)}
    .qsp-pill-warn{color:var(--qsp-warn);background:color-mix(in srgb,var(--qsp-warn) 11%,transparent);border-color:color-mix(in srgb,var(--qsp-warn) 25%,transparent)}
    .qsp-dot{width:6px;height:6px;border-radius:50%;background:currentColor;box-shadow:0 0 0 3px color-mix(in srgb,currentColor 16%,transparent)}
    .qsp-hero-meta{display:flex;flex-wrap:wrap;gap:6px 8px;margin-top:15px;position:relative;z-index:1}
    .qsp-chip{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--qsp-muted);background:color-mix(in srgb,var(--qsp-card) 72%,transparent);border:1px solid var(--qsp-line-soft);padding:4px 9px;border-radius:8px}
    .qsp-link{text-decoration:none;cursor:pointer;transition:border-color .15s,color .15s,background .15s}
    .qsp-link:hover{color:var(--qsp-brand);border-color:color-mix(in srgb,var(--qsp-brand) 34%,transparent);background:var(--qsp-card)}
    .qsp-link:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--qsp-brand) 24%,transparent)}
    .qsp-btn{appearance:none;border:1px solid var(--qsp-line);background:var(--qsp-card);color:var(--qsp-fg);height:34px;padding:0 14px;border-radius:10px;font:inherit;font-size:13px;font-weight:570;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;transition:background .15s,border-color .15s,transform .1s,box-shadow .15s}
    .qsp-btn:hover{background:var(--qsp-hover)} .qsp-btn:active{transform:translateY(1px)}
    .qsp-btn:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--qsp-brand) 22%,transparent)}
    .qsp-btn[disabled]{opacity:.5;cursor:not-allowed}
    .qsp-btn-primary{background:var(--qsp-brand);border-color:var(--qsp-brand);color:var(--qsp-brand-ink)}
    .qsp-btn-primary:hover{background:color-mix(in srgb,var(--qsp-brand) 88%,#000);border-color:transparent}
    .qsp-btn-ghost{background:transparent;border-color:transparent;color:var(--qsp-muted)} .qsp-btn-ghost:hover{color:var(--qsp-fg)}
    .qsp-btn-sm{height:28px;padding:0 10px;border-radius:8px;font-size:12px}
    .qsp-btn-danger{color:var(--qsp-err);border-color:color-mix(in srgb,var(--qsp-err) 28%,transparent);background:color-mix(in srgb,var(--qsp-err) 5%,transparent)}
    .qsp-tabs{display:flex;gap:2px;margin:16px 0 14px;padding:3px;border:1px solid var(--qsp-line-soft);background:var(--qsp-raised);border-radius:13px;overflow-x:auto;scrollbar-width:none}
    .qsp-tabs::-webkit-scrollbar{display:none}
    .qsp-tab{appearance:none;border:0;background:transparent;color:var(--qsp-muted);height:32px;padding:0 13px;border-radius:10px;font:inherit;font-size:13px;font-weight:560;display:inline-flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap;flex:1;justify-content:center;transition:color .15s,background .15s}
    .qsp-tab:hover{color:var(--qsp-fg)}
    .qsp-tab[aria-selected="true"]{color:var(--qsp-fg);background:var(--qsp-card);box-shadow:0 1px 3px rgba(0,0,0,.08),0 0 0 1px rgba(0,0,0,.02)}
    .qsp-tab:focus-visible{outline:2px solid var(--qsp-brand);outline-offset:-2px}
    .qsp-grid{display:grid;gap:12px}
    .qsp-grid-4{grid-template-columns:repeat(4,minmax(0,1fr))}
    .qsp-grid-2{grid-template-columns:repeat(2,minmax(0,1fr))}
    .qsp-card{border:1px solid var(--qsp-line-soft);background:var(--qsp-card);border-radius:16px;box-shadow:0 1px 2px rgba(0,0,0,.025)}
    .qsp-card-pad{padding:18px}
    .qsp-stat{padding:14px 15px;border-radius:14px;border:1px solid var(--qsp-line-soft);background:var(--qsp-card);min-width:0}
    .qsp-stat-label{font-size:11.5px;color:var(--qsp-faint);font-weight:560;letter-spacing:.02em;margin-bottom:5px}
    .qsp-stat-value{font-size:21px;line-height:1.2;font-weight:680;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
    .qsp-stat-note{font-size:11.5px;color:var(--qsp-muted);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .qsp-ok{color:var(--qsp-ok)} .qsp-warn{color:var(--qsp-warn)} .qsp-err{color:var(--qsp-err)} .qsp-muted{color:var(--qsp-muted)} .qsp-faint{color:var(--qsp-faint)}
    .qsp-section-title{font-size:15px;font-weight:660;margin:0;display:flex;align-items:center;gap:7px}
    .qsp-section-desc{margin:4px 0 0;color:var(--qsp-muted);font-size:12.5px}
    .qsp-mb{margin-bottom:14px} .qsp-mt{margin-top:14px} .qsp-mt-s{margin-top:8px}
    .qsp-flow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
    .qsp-flow-step{position:relative;padding:14px 14px 13px;border-radius:14px;background:var(--qsp-raised);border:1px solid var(--qsp-line-soft);min-width:0}
    .qsp-flow-num{width:22px;height:22px;border-radius:7px;background:var(--qsp-card);border:1px solid var(--qsp-line);display:grid;place-items:center;font-size:11px;font-weight:700;color:var(--qsp-brand);margin-bottom:9px}
    .qsp-flow-title{font-weight:620;font-size:13px;margin-bottom:3px}
    .qsp-flow-desc{font-size:12px;color:var(--qsp-muted);line-height:1.55}
    .qsp-toggle-row{display:flex;align-items:center;gap:14px;padding:13px 16px;border-bottom:1px solid var(--qsp-line-soft);min-width:0}
    .qsp-toggle-row:last-child{border-bottom:0}
    .qsp-toggle-main{flex:1;min-width:0}
    .qsp-toggle-label{display:flex;align-items:center;gap:7px;font-size:13.5px;font-weight:590;flex-wrap:wrap}
    .qsp-toggle-desc{font-size:12px;color:var(--qsp-muted);margin-top:3px;line-height:1.55}
    .qsp-count{font-size:11.5px;font-variant-numeric:tabular-nums;color:var(--qsp-faint);margin-left:auto;white-space:nowrap}
    .qsp-badge{font-size:10.5px;font-weight:620;line-height:1;padding:3px 6px;border-radius:6px;color:var(--qsp-brand);background:color-mix(in srgb,var(--qsp-brand) 10%,transparent);border:1px solid color-mix(in srgb,var(--qsp-brand) 16%,transparent)}
    .qsp-badge-warn{color:var(--qsp-warn);background:color-mix(in srgb,var(--qsp-warn) 10%,transparent);border-color:color-mix(in srgb,var(--qsp-warn) 18%,transparent)}
    .qsp-switch{appearance:none;flex:0 0 auto;width:42px;height:25px;border-radius:999px;border:1px solid var(--qsp-line);background:var(--qsp-raised);position:relative;cursor:pointer;padding:0;transition:background .18s,border-color .18s}
    .qsp-switch::after{content:"";position:absolute;top:2px;left:2px;width:19px;height:19px;border-radius:50%;background:var(--qsp-card);box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .2s cubic-bezier(.3,1.3,.6,1)}
    .qsp-switch[aria-checked="true"]{background:var(--qsp-brand);border-color:var(--qsp-brand)}
    .qsp-switch[aria-checked="true"]::after{transform:translateX(17px);background:#fff}
    .qsp-switch:focus-visible{outline:none;box-shadow:0 0 0 3px color-mix(in srgb,var(--qsp-brand) 24%,transparent)}
    .qsp-switch[disabled]{opacity:.45;cursor:not-allowed}
    .qsp-field{width:100%;border:1px solid var(--qsp-line);background:var(--qsp-field);color:var(--qsp-fg);border-radius:11px;padding:10px 12px;font:inherit;font-size:13px;line-height:1.6;outline:none;transition:border-color .15s,box-shadow .15s;min-width:0}
    .qsp-field:focus{border-color:var(--qsp-brand);box-shadow:0 0 0 3px color-mix(in srgb,var(--qsp-brand) 16%,transparent)}
    textarea.qsp-field{resize:vertical;min-height:92px;font-family:var(--dsw-font-mono,ui-monospace,SFMono-Regular,Consolas,monospace);font-size:12.5px}
    select.qsp-select{appearance:auto;width:100%;border:1px solid var(--qsp-line);background:var(--qsp-field);color:var(--qsp-fg);border-radius:9px;padding:6px 8px;font:inherit;font-size:12.5px;outline:none;min-width:0;height:32px}
    select.qsp-select:focus{border-color:var(--qsp-brand);box-shadow:0 0 0 3px color-mix(in srgb,var(--qsp-brand) 16%,transparent)}
    .qsp-radio-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .qsp-choice{appearance:none;text-align:left;font:inherit;color:var(--qsp-fg);background:var(--qsp-card);border:1px solid var(--qsp-line);border-radius:13px;padding:13px 14px;cursor:pointer;display:flex;gap:10px;align-items:flex-start;transition:border-color .15s,background .15s,box-shadow .15s}
    .qsp-choice:hover{background:var(--qsp-hover)}
    .qsp-choice[aria-pressed="true"]{border-color:var(--qsp-brand);background:color-mix(in srgb,var(--qsp-brand) 6%,var(--qsp-card));box-shadow:0 0 0 1px var(--qsp-brand)}
    .qsp-radio{width:16px;height:16px;border-radius:50%;border:1.5px solid var(--qsp-line);display:grid;place-items:center;margin-top:2px;flex:0 0 auto}
    .qsp-choice[aria-pressed="true"] .qsp-radio{border-color:var(--qsp-brand)} .qsp-choice[aria-pressed="true"] .qsp-radio::after{content:"";width:8px;height:8px;border-radius:50%;background:var(--qsp-brand)}
    .qsp-role-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
    .qsp-role-card{appearance:none;text-align:left;font:inherit;color:var(--qsp-fg);background:var(--qsp-card);border:1px solid var(--qsp-line-soft);border-radius:13px;padding:13px 14px;cursor:pointer;display:flex;align-items:center;gap:11px;min-width:0;transition:border-color .15s,background .15s,box-shadow .15s}
    .qsp-role-card:hover{background:var(--qsp-hover);border-color:var(--qsp-line)}
    .qsp-role-card[aria-pressed="true"]{border-color:var(--qsp-brand);background:color-mix(in srgb,var(--qsp-brand) 6%,var(--qsp-card));box-shadow:0 0 0 1px var(--qsp-brand)}
    .qsp-role-avatar{width:34px;height:34px;border-radius:10px;display:grid;place-items:center;flex:0 0 auto;color:var(--qsp-brand);background:color-mix(in srgb,var(--qsp-brand) 10%,transparent);font-weight:700;font-size:14px}
    .qsp-role-main{min-width:0;flex:1}
    .qsp-role-name{font-weight:610;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .qsp-role-meta{font-size:11.5px;color:var(--qsp-muted);margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .qsp-session-layout{display:grid;grid-template-columns:minmax(0,0.9fr) minmax(0,1.1fr);gap:12px;align-items:start}
    .qsp-session-list{display:flex;flex-direction:column;gap:8px}
    .qsp-session{text-align:left;font:inherit;color:var(--qsp-fg);background:var(--qsp-card);border:1px solid var(--qsp-line-soft);border-radius:13px;padding:12px 13px;cursor:pointer;display:block;width:100%;transition:border-color .15s,background .15s,box-shadow .15s}
    .qsp-session:hover{background:var(--qsp-hover)}
    .qsp-session[aria-pressed="true"]{border-color:var(--qsp-brand);background:color-mix(in srgb,var(--qsp-brand) 5%,var(--qsp-card));box-shadow:0 0 0 1px var(--qsp-brand)}
    .qsp-session-top{display:flex;align-items:center;gap:6px;min-width:0}
    .qsp-session-key{font-family:var(--dsw-font-mono,ui-monospace,Consolas,monospace);font-weight:600;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .qsp-session-role{font-size:12px;color:var(--qsp-muted);margin-top:3px;display:flex;gap:5px;align-items:center;flex-wrap:wrap}
    .qsp-session-nums{font-size:11.5px;color:var(--qsp-faint);margin-top:5px;font-variant-numeric:tabular-nums}
    .qsp-session-override{margin-top:9px}
    .qsp-preview-card{padding:0;overflow:hidden}
    .qsp-preview-head{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid var(--qsp-line-soft);flex-wrap:wrap}
    .qsp-preview-title{font-weight:630;font-size:13px}
    .qsp-pre{margin:0;padding:12px 14px;max-height:220px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font-family:var(--dsw-font-mono,ui-monospace,SFMono-Regular,Consolas,monospace);font-size:11.5px;line-height:1.62;color:var(--qsp-muted);background:var(--qsp-field);border-bottom:1px solid var(--qsp-line-soft);tab-size:2}
    .qsp-pre:last-child{border-bottom:0}
    .qsp-pre-label{position:sticky;top:-12px;display:inline-flex;align-items:center;gap:5px;font-family:var(--dsw-font-sans,sans-serif);font-size:11px;font-weight:650;color:var(--qsp-fg);background:var(--qsp-raised);border:1px solid var(--qsp-line-soft);padding:2px 7px;border-radius:6px;margin-bottom:8px}
    .qsp-kv{display:grid;grid-template-columns:150px minmax(0,1fr);gap:0;border:1px solid var(--qsp-line-soft);border-radius:12px;overflow:hidden}
    .qsp-kv>div{padding:9px 12px;border-bottom:1px solid var(--qsp-line-soft);font-size:12.5px;min-width:0;overflow-wrap:anywhere}
    .qsp-kv>div:nth-last-child(-n+2){border-bottom:0}
    .qsp-kv>div:nth-child(odd){background:var(--qsp-raised);color:var(--qsp-muted);font-weight:540}
    .qsp-kv code,.qsp-code{font-family:var(--dsw-font-mono,ui-monospace,SFMono-Regular,Consolas,monospace);font-size:12px;background:var(--qsp-raised);border:1px solid var(--qsp-line-soft);padding:1px 5px;border-radius:5px;overflow-wrap:anywhere}
    .qsp-note{display:flex;gap:9px;align-items:flex-start;padding:11px 13px;border-radius:11px;font-size:12.5px;line-height:1.6;background:var(--qsp-raised);border:1px solid var(--qsp-line-soft);color:var(--qsp-muted)}
    .qsp-note-brand{background:color-mix(in srgb,var(--qsp-brand) 6%,transparent);border-color:color-mix(in srgb,var(--qsp-brand) 16%,transparent);color:var(--qsp-fg)}
    .qsp-note-warn{background:color-mix(in srgb,var(--qsp-warn) 8%,transparent);border-color:color-mix(in srgb,var(--qsp-warn) 20%,transparent);color:var(--qsp-warn)}
    .qsp-note-err{background:color-mix(in srgb,var(--qsp-err) 8%,transparent);border-color:color-mix(in srgb,var(--qsp-err) 22%,transparent);color:var(--qsp-err)}
    .qsp-empty{text-align:center;padding:30px 16px;color:var(--qsp-muted);font-size:13px}
    .qsp-empty-icon{width:42px;height:42px;border-radius:13px;margin:0 auto 9px;background:var(--qsp-raised);display:grid;place-items:center;color:var(--qsp-faint)}
    .qsp-loading{padding:52px 20px;text-align:center;color:var(--qsp-muted);font-size:13px}
    .qsp-skeleton{height:16px;border-radius:6px;background:var(--qsp-raised);margin:12px 0;animation:qsp-pulse 1.4s ease-in-out infinite}
    @keyframes qsp-pulse{0%,100%{opacity:.55}50%{opacity:1}}
    .qsp-toast{position:sticky;bottom:10px;z-index:5;margin:12px 0 0;display:flex;align-items:center;gap:8px;padding:10px 13px;border-radius:11px;font-size:12.5px;font-weight:540;background:var(--qsp-fg);color:var(--qsp-card);box-shadow:0 8px 22px -12px rgba(0,0,0,.45);animation:qsp-in .18s ease}
    .qsp-toast-err{background:var(--qsp-err);color:#fff}
    .qsp-update-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 0}
    .qsp-input-num{width:110px;text-align:right;font-variant-numeric:tabular-nums}
    .qsp-update-msg{margin-top:8px}
    @keyframes qsp-in{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
    .qsp-savebar{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-top:14px}
    .qsp-dirty{font-size:12px;color:var(--qsp-warn);display:flex;align-items:center;gap:5px}
    .qsp-divider{height:1px;background:var(--qsp-line-soft);margin:16px 0}
    .qsp-big-toggle{display:flex;align-items:center;gap:12px}
    .qsp-big-toggle .qsp-switch{width:48px;height:28px}.qsp-big-toggle .qsp-switch::after{width:22px;height:22px}.qsp-big-toggle .qsp-switch[aria-checked="true"]::after{transform:translateX(19px)}
    @media(max-width:760px){.qsp-grid-4{grid-template-columns:repeat(2,minmax(0,1fr))}.qsp-session-layout{grid-template-columns:1fr}.qsp-flow{grid-template-columns:1fr}.qsp-kv{grid-template-columns:112px minmax(0,1fr)}}
    @media(max-width:560px){.qsp-hero{padding:18px 16px}.qsp-hero-top{flex-wrap:wrap}.qsp-hero-actions{width:100%}.qsp-radio-grid,.qsp-role-grid,.qsp-grid-2{grid-template-columns:1fr}.qsp-tab{flex:0 0 auto}.qsp-h1{font-size:20px}}
    @media(prefers-reduced-motion:reduce){.qsp-root *{animation:none!important;transition:none!important}}
    `;
    // ── atoms ────────────────────────────────────────────────────────────────
    function Switch(props) {
      return h('button', { type: 'button', role: 'switch', className: 'qsp-switch', 'aria-checked': props.checked ? 'true' : 'false', 'aria-label': props.label || undefined, disabled: !!props.disabled, onClick: function () { if (!props.disabled) props.onChange(!props.checked); } });
    }
    function ToggleRow(props) {
      return h('div', { className: 'qsp-toggle-row' }, [
        h('div', { key: 'm', className: 'qsp-toggle-main' }, [
          h('div', { key: 'l', className: 'qsp-toggle-label' }, [
            props.title,
            props.badge ? h('span', { key: 'b', className: cx('qsp-badge', props.badgeWarn && 'qsp-badge-warn') }, props.badge) : null,
          ]),
          props.desc ? h('div', { key: 'd', className: 'qsp-toggle-desc' }, props.desc) : null,
        ]),
        typeof props.count === 'number' ? h('span', { key: 'c', className: 'qsp-count' }, fmtChars(props.count) + ' 字') : null,
        h(Switch, { key: 's', checked: !!props.checked, onChange: props.onChange, disabled: props.disabled, label: props.title }),
      ]);
    }
    function Stat(props) {
      return h('div', { className: 'qsp-stat' }, [
        h('div', { key: 'l', className: 'qsp-stat-label' }, props.label),
        h('div', { key: 'v', className: 'qsp-stat-value ' + (props.tone || '') }, props.value),
        props.note ? h('div', { key: 'n', className: 'qsp-stat-note', title: props.note }, props.note) : null,
      ]);
    }
    function Card(props) {
      var children = props.children;
      // h(Card, null, [a, b]) 这种无 JSX 写法里，顶层数组元素可能没写 key；在这统一补齐，避免控制台噪音。
      if (Array.isArray(children)) children = children.map(function (c, i) { return c && React.isValidElement(c) && c.key == null ? React.cloneElement(c, { key: 'qsp-c-' + i }) : c; });
      return h('section', { className: cx('qsp-card', props.className), style: props.style || undefined }, children);
    }
    function SectionHead(props) {
      return h('div', { className: props.mb === false ? '' : 'qsp-mb' }, [
        h('h3', { key: 't', className: 'qsp-section-title' }, [props.icon ? h(Icon, { key: 'i', name: props.icon, size: 15 }) : null, props.title]),
        props.desc ? h('p', { key: 'd', className: 'qsp-section-desc' }, props.desc) : null,
      ]);
    }
    function Note(props) {
      return h('div', { className: 'qsp-note ' + (props.tone ? 'qsp-note-' + props.tone : ''), role: props.tone === 'err' ? 'alert' : undefined }, [
        props.icon ? h(Icon, { key: 'i', name: props.icon, size: 15 }) : null,
        h('div', { key: 't', style: { minWidth: 0 } }, props.children),
      ]);
    }
    function Empty(props) {
      return h('div', { className: 'qsp-empty' }, [h('div', { key: 'i', className: 'qsp-empty-icon' }, h(Icon, { name: props.icon || 'layers', size: 19 })), h('div', { key: 't', style: { fontWeight: 580, color: 'var(--qsp-fg)', marginBottom: 3 } }, props.title), props.desc ? h('div', { key: 'd' }, props.desc) : null]);
    }

    // ── tabs ─────────────────────────────────────────────────────────────────
    function OverviewTab(props) {
      var data = props.data; var draft = props.draft; var rt = data.runtime; var sessions = data.sessions || [];
      var active = draft.enabled && rt.hookInstalled; var first = sessions[0];
      var stableTotal = sessions.reduce(function (a, s) { return a + s.stableChars; }, 0);
      return h('div', { className: 'qsp-grid' }, [
        h('div', { key: 'stats', className: 'qsp-grid qsp-grid-4' }, [
          h(Stat, { key: 'state', label: '当前状态', value: active ? '已生效' : (rt.hookInstalled ? '总开关已关' : '钩子未安装'), tone: active ? 'qsp-ok' : 'qsp-warn', note: active ? '请求期注入 · 仅模型可见' : (rt.hookError || '在「高级」查看诊断') }),
          h(Stat, { key: 'injected', label: '累计已隐身注入', value: fmtChars(rt.injected), note: rt.lastAt ? '最近 ' + fmtTime(rt.lastAt) : '等待下一次 QQ 请求' }),
          h(Stat, { key: 'last', label: '最近一次注入', value: rt.lastAt ? fmtChars(rt.lastStableChars) + ' + ' + fmtChars(rt.lastDynamicChars) : '—', note: rt.lastAt ? '稳定 + 动态字符' : '尚未发生' }),
          h(Stat, { key: 'sessions', label: '已接入的 QQ 会话', value: String(sessions.length), note: sessions.length ? '稳定块合计 ' + fmtChars(stableTotal) + ' 字' : '等待桥接发布快照' }),
        ]),
        !rt.hookInstalled ? h(Note, { key: 'hookerr', tone: 'err', icon: 'bolt' }, '请求钩子没有装上：' + (rt.hookError || '未知原因') + '。请到「高级」查看诊断。') : null,
        h(Card, { key: 'master', className: 'qsp-card-pad' }, [
          h('div', { className: 'qsp-big-toggle' }, [
            h(Icon, { key: 'i', name: 'shield', size: 24 }),
            h('div', { key: 'm', style: { flex: 1, minWidth: 0 } }, [
              h('div', { key: 't', style: { fontWeight: 650, fontSize: 14 } }, '启用隐身注入'),
              h('div', { key: 'd', className: 'qsp-toggle-desc', style: { marginTop: 2 } }, '总开关：只影响本插件。关闭后桥接仍以“干净 user”投递，QQ 会话将收不到任何由本插件提供的人设、规则或动态上下文。'),
            ]),
            h(Switch, { key: 's', checked: !!draft.enabled, onChange: function (v) { props.patch(function (d) { d.enabled = v; }); }, label: '启用隐身注入' }),
          ]),
        ]),
        h(Card, { key: 'how', className: 'qsp-card-pad' }, [
          h(SectionHead, { title: '隐身是怎么做到的', desc: '不靠前端遮罩，而是从源头不往会话写这些内容。', icon: 'spark' }),
          h('div', { className: 'qsp-flow' }, [
            ['1', '桥接给素材', '角色卡、固定注释和本轮动态上下文写进 system-persona.json；user 只留真实输入。'],
            ['2', '请求前装订', '插件在请求离开 Host、进入模型适配器前，把启用的模块合并到这份请求的临时副本。'],
            ['3', '界面只见对话', 'session 日志里没有 system 提示更新、没有 runtime-context 快照——界面只剩真实聊天和工具调用。'],
          ].map(function (it) { return h('div', { key: it[0], className: 'qsp-flow-step' }, [h('div', { key: 'n', className: 'qsp-flow-num' }, it[0]), h('div', { key: 't', className: 'qsp-flow-title' }, it[1]), h('div', { key: 'd', className: 'qsp-flow-desc' }, it[2])]); })),
          h('div', { className: 'qsp-mt' }, h(Note, { tone: 'brand', icon: 'lock' }, [h('b', { key: 'b' }, '只有模型看得到。'), ' 注入文本不落 session、不生成可见消息，也不进聊天记录；它是每轮实时装订的。'])),
        ]),
        h(Card, { key: 'quick', className: 'qsp-card-pad' }, [
          h(SectionHead, { title: '常用开关', desc: '详细项在「注入内容」页；修改后点右上角保存即可立即生效。', icon: 'sliders' }),
          h('div', { className: 'qsp-grid qsp-grid-2' }, [
            h('div', { key: 'p', className: 'qsp-note', style: { alignItems: 'center' } }, [h(Icon, { key: 'i', name: 'id', size: 15 }), h('span', { key: 't', style: { flex: 1 } }, '人设卡内容'), h(Switch, { key: 's', checked: !!draft.stable.persona, onChange: function (v) { props.patch(function (d) { d.stable.persona = v; }); }, label: '人设卡内容' })]),
            h('div', { key: 'd', className: 'qsp-note', style: { alignItems: 'center' } }, [h(Icon, { key: 'i', name: 'bolt', size: 15 }), h('span', { key: 't', style: { flex: 1 } }, '动态上下文'), h(Switch, { key: 's', checked: !!draft.dynamic.enabled, onChange: function (v) { props.patch(function (d) { d.dynamic.enabled = v; }); }, label: '动态上下文' })]),
          ]),
        ]),
      ]);
    }

    function ModulesTab(props) {
      var draft = props.draft; var data = props.data; var ref = (data.sessions || [])[0] || null; var partChars = ref && ref.partChars ? ref.partChars : {};
      var enabledStable = Object.keys(draft.stable).filter(function (k) { return draft.stable[k]; }).length;
      return h('div', { className: 'qsp-grid' }, [
        !draft.enabled ? h(Note, { key: 'moff', tone: 'warn', icon: 'bolt' }, '总开关已关闭：下面的选择会保存，但不会生效。') : null,
        h('div', { key: 'stable' }, [
          h(SectionHead, { key: 'head', title: '稳定注入块', desc: '每轮固定的内容，可逐项开关；' + (ref ? '右侧字数为会话 ' + ref.key + ' 的当前快照。' : '等待桥接收到快照后显示字数。'), icon: 'layers' }),
          h(Card, { key: 'list' }, MODULE_META.map(function (m) {
            return h(ToggleRow, { key: m.key, title: m.label, desc: m.desc, badge: m.badge, badgeWarn: m.badge === '工具依赖', checked: !!draft.stable[m.key], count: ref ? partChars[m.key] : undefined, onChange: function (v) { props.patch(function (d) { d.stable[m.key] = v; }); } });
          })),
          h('div', { key: 'count', className: 'qsp-mt-s' }, h('span', { className: 'qsp-faint', style: { fontSize: 12 } }, '已启用 ' + enabledStable + ' / ' + MODULE_META.length + ' 个稳定模块')),
        ]),
        h('div', { key: 'dyn' }, [
          h(SectionHead, { key: 'head', title: '动态上下文', desc: '每轮随 QQ 状态变化的内容，整体一个开关。', icon: 'bolt' }),
          h(Card, { key: 'list' }, h(ToggleRow, { title: '动态上下文', desc: '等待与观察提示、可用表情包摘要、此刻状态（未读/最近一条/上次发言）、当前唤醒、进行中的话题、对群友的印象、参与度、唤醒原因与行动提示、天气、消息快照与最近上下文、当前时间、心情、这次回多少、标记协议、身体/情绪实况。', badge: '整块', checked: !!draft.dynamic.enabled, count: ref ? ref.dynamicChars : undefined, onChange: function (v) { props.patch(function (d) { d.dynamic.enabled = v; }); } })),
          h('div', { key: 'tip', className: 'qsp-mt-s' }, h(Note, { tone: 'warn', icon: 'bolt' }, '关闭后她不会自动知道时间、未读、天气、情绪或实况；工具仍可主动查询。')),
        ]),
        h('div', { key: 'custom' }, [
          h(SectionHead, { key: 'head', title: '额外注入', desc: '稳定的人设补充指令（可选），每轮附在稳定块末尾，同样只给模型看、不写会话。', icon: 'spark' }),
          h(Card, { key: 'edit', className: 'qsp-card-pad' }, [
            h('textarea', { key: 'ta', className: 'qsp-field', value: draft.custom.text, placeholder: '例如：无论群聊多热闹，回复里都不要提及其他 AI、代码或提示词。', maxLength: 12000, spellCheck: false, onChange: function (e) { props.patch(function (d) { d.custom.text = e.target.value; }); } }),
            h('div', { key: 'foot', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 } }, [h('span', { key: 'h', className: 'qsp-faint', style: { fontSize: 11.5 } }, '纯文本 · 按原样注入'), h('span', { key: 'c', className: 'qsp-count' }, draft.custom.text.length + ' / 12000 字')]),
          ]),
        ]),
      ]);
    }

    function RolesTab(props) {
      var draft = props.draft; var data = props.data; var roles = data.roles || []; var b = data.bridge || {};
      return h('div', { className: 'qsp-grid' }, [
        h(Card, { key: 'head', className: 'qsp-card-pad' }, [
          h(SectionHead, { key: 'head', title: '角色卡来源', desc: '不同人的角色卡长得不一样：新增一张 roles/<名字>.md，它就会自动出现在这里。', icon: 'id' }),
          h('div', { key: 'modes', className: 'qsp-radio-grid' }, [
            h('button', { key: 'auto', type: 'button', className: 'qsp-choice', 'aria-pressed': draft.role.mode === 'auto' ? 'true' : 'false', onClick: function () { props.patch(function (d) { d.role.mode = 'auto'; }); } }, [h('span', { key: 'r', className: 'qsp-radio' }), h('span', { key: 't', style: { minWidth: 0 } }, [h('span', { key: 'a', style: { display: 'block', fontWeight: 620, fontSize: 13 } }, '自动跟随桥接'), h('span', { key: 'b', style: { display: 'block', fontSize: 12, color: 'var(--qsp-muted)', marginTop: 2 } }, '每个会话使用桥接当前快照里的人格卡（当前：' + (b.currentRole || '未识别') + '），换角色无需改插件。')])]),
            h('button', { key: 'fixed', type: 'button', className: 'qsp-choice', 'aria-pressed': draft.role.mode === 'fixed' ? 'true' : 'false', onClick: function () { props.patch(function (d) { d.role.mode = 'fixed'; if (!d.role.fixed && roles.length) d.role.fixed = roles[0].id; }); } }, [h('span', { key: 'r', className: 'qsp-radio' }), h('span', { key: 't', style: { minWidth: 0 } }, [h('span', { key: 'a', style: { display: 'block', fontWeight: 620, fontSize: 13 } }, '固定使用一张角色卡'), h('span', { key: 'b', style: { display: 'block', fontSize: 12, color: 'var(--qsp-muted)', marginTop: 2 } }, '所有未单独覆盖的会话都注入下面选中的卡；只替换人设卡内容，其他模块照常按开关走。')])]),
          ]),
          draft.role.mode === 'fixed' ? h('div', { key: 'pick', className: 'qsp-mt' }, [
            h('label', { key: 'l', style: { display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 5 } }, '固定角色卡'),
            h('select', { key: 's', className: 'qsp-select', value: draft.role.fixed, onChange: function (e) { props.patch(function (d) { d.role.fixed = e.target.value; }); } }, [h('option', { key: '', value: '' }, '— 请选择 —')].concat(roles.map(function (r) { return h('option', { key: r.id, value: r.id }, r.title + '（' + r.id + '）'); }))),
          ]) : null,
        ]),
        h('div', { key: 'catalog' }, [
          h(SectionHead, { key: 'head', title: '已检索到的角色卡', desc: '目录：' + (b.rolesDir || '—') + '　·　共 ' + roles.length + ' 张　·　' + (b.roleEngineReady ? '已载入 role-card.js（识别 〔一代〕/〔二代〕/〔按需〕 标记）' : '未载入 role-card.js，按原文注入') }),
          roles.length === 0 ? h(Card, { key: 'empty' }, h(Empty, { icon: 'id', title: '这个目录里还没有角色卡', desc: '放入一个 UTF-8 的 .md 文件后刷新即可。' })) : h('div', { key: 'grid', className: 'qsp-role-grid' }, roles.map(function (r) {
            var selected = draft.role.mode === 'fixed' && draft.role.fixed === r.id; var initial = (r.title || r.id).replace(/^#+\s*/, '').trim().charAt(0) || '角';
            return h('button', { key: r.id, type: 'button', className: 'qsp-role-card', 'aria-pressed': selected ? 'true' : 'false', title: '设为全局固定角色卡', onClick: function () { props.patch(function (d) { d.role.mode = 'fixed'; d.role.fixed = r.id; }); } }, [
              h('span', { key: 'a', className: 'qsp-role-avatar' }, initial),
              h('span', { key: 'm', className: 'qsp-role-main' }, [h('span', { key: 'n', className: 'qsp-role-name', style: { display: 'block' } }, r.title), h('span', { key: 'd', className: 'qsp-role-meta', style: { display: 'block' } }, r.id + ' · 注入 ' + r.chars + ' 字 · 源 ' + r.sourceChars + ' 字')]),
              selected ? h('span', { key: 'c', className: 'qsp-badge' }, '全局') : null,
            ]);
          })),
        ]),
        h('div', { key: 'tip' }, h(Note, { tone: 'brand', icon: 'spark' }, '想给不同会话用不同的人设？在「会话与预览」里给单个会话指定角色卡；会话级覆盖的优先级高于这里的全局设置。')),
      ]);
    }

    function SessionsTab(props) {
      var data = props.data; var draft = props.draft; var sessions = data.sessions || []; var roles = data.roles || [];
      var selected = props.selectedSession; var pv = props.preview;
      useEffect(function () { if (sessions.length && !sessions.some(function (s) { return s.sessionId === selected; })) props.onSelect(sessions[0].sessionId); }, [sessions.length, selected]);
      function overrideOf(key) { return (draft.role.overrides && draft.role.overrides[key]) || ''; }
      return h('div', { className: 'qsp-grid' }, [
        sessions.length === 0 ? h(Card, { key: 'empty' }, h(Empty, { icon: 'eye', title: '还没有可预览的会话', desc: '等桥接投递/发布一轮 QQ 消息，或到「高级」检查快照文件是否存在。' })) : null,
        sessions.length ? h('div', { key: 'layout', className: 'qsp-session-layout' }, [
          h('div', { key: 'list', className: 'qsp-session-list' }, sessions.map(function (s) {
            var active = s.sessionId === selected; var effectiveRole = s.roleMode === 'override' ? '会话覆盖' : (s.roleMode === 'fixed' ? '全局固定' : '自动');
            return h('div', { key: s.sessionId, className: 'qsp-session', role: 'button', tabIndex: 0, 'aria-pressed': active ? 'true' : 'false', style: active ? { borderColor: 'var(--qsp-brand)', background: 'color-mix(in srgb,var(--qsp-brand) 5%,var(--qsp-card))', boxShadow: '0 0 0 1px var(--qsp-brand)' } : null, onClick: function () { props.onSelect(s.sessionId); }, onKeyDown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); props.onSelect(s.sessionId); } } }, [
              h('div', { key: 'top', className: 'qsp-session-top' }, [h('span', { key: 'k', className: 'qsp-session-key', style: { flex: 1 } }, s.key || s.sessionId), h('span', { key: 'p', className: 'qsp-pill qsp-pill-off', style: { height: 21, padding: '0 7px', fontSize: 11 } }, s.preset || '未记录预设')]),
              h('div', { key: 'role', className: 'qsp-session-role' }, [h(Icon, { key: 'i', name: 'id', size: 13 }), h('span', { key: 'r' }, (s.roleTitle || s.bridgeRole || '未知角色') + ' · ' + effectiveRole)]),
              h('div', { key: 'nums', className: 'qsp-session-nums' }, '稳定 ' + fmtChars(s.stableChars) + ' 字 + 动态 ' + fmtChars(s.dynamicChars) + ' 字 · 快照 ' + fmtTime(s.updatedAt)),
              h('div', { key: 'ov', className: 'qsp-session-override', onClick: function (e) { e.stopPropagation(); } }, [
                h('label', { key: 'l', className: 'qsp-faint', style: { display: 'block', fontSize: 11, marginBottom: 3 } }, '此会话的角色卡'),
                h('select', { key: 'sel', className: 'qsp-select', value: overrideOf(s.key), onClick: function (e) { e.stopPropagation(); }, onChange: function (e) { var v = e.target.value; props.patch(function (d) { d.role.overrides = d.role.overrides || {}; if (v) d.role.overrides[s.key] = v; else delete d.role.overrides[s.key]; }); } }, [h('option', { key: '', value: '' }, '跟随全局（' + (draft.role.mode === 'fixed' && draft.role.fixed ? draft.role.fixed : '自动') + '）')].concat(roles.map(function (r) { return h('option', { key: r.id, value: r.id }, r.title + '（' + r.id + '）'); }))),
              ]),
              !s.hasParts ? h('div', { key: 'warn', className: 'qsp-warn', style: { fontSize: 11.5, marginTop: 6 } }, '快照没有分段数据：重启桥接后即可逐项开关。') : null,
            ]);
          })),
          h('div', { key: 'preview', className: 'qsp-grid', style: { gap: 10 } }, [
            h(Card, { key: 'pc', className: 'qsp-card-preview qsp-card', style: null }, [
              h('div', { key: 'head', className: 'qsp-preview-head' }, [
                h(Icon, { key: 'i', name: 'eye', size: 15 }),
                h('span', { key: 't', className: 'qsp-preview-title', style: { flex: 1 } }, '实时预览'),
                pv && pv.preview ? h('span', { key: 'b', className: 'qsp-badge' }, '仅模型可见 · 不写会话') : null,
              ]),
              pv && pv.error ? h('div', { key: 'e', style: { padding: 14 } }, h(Note, { tone: 'err', icon: 'bolt' }, pv.error)) : null,
              !pv && !pv?.error ? h('div', { className: 'qsp-loading', style: { padding: '24px 14px' } }, '正在读取当前快照…') : null,
              pv && pv.preview ? h('div', { key: 'body' }, [
                h('div', { key: 'stats', style: { display: 'flex', gap: 8, padding: '10px 14px 0', flexWrap: 'wrap' } }, [
                  h('span', { key: 's', className: 'qsp-chip' }, '稳定段 ' + pv.preview.stableChars + ' 字'),
                  h('span', { key: 'd', className: 'qsp-chip' }, '动态段 ' + pv.preview.dynamicChars + ' 字'),
                  h('span', { key: 'r', className: 'qsp-chip' }, '角色来源：' + ({ auto: '桥接自动', fixed: '全局固定', override: '会话覆盖', 'legacy-no-parts': '旧快照' }[pv.preview.roleSource] || pv.preview.roleSource)),
                ]),
                h('div', { key: 'warn', style: { padding: '8px 14px 0', fontSize: 11.5, color: 'var(--qsp-muted)' } }, '以下为按当前草稿即时拼接的结果；令牌已打码，实际注入用真实值。保存后下一轮生效。'),
                h('pre', { key: 'stable', className: 'qsp-pre', 'aria-label': '稳定注入块预览' }, [h('span', { key: 'l', className: 'qsp-pre-label' }, '稳定段 · system 前部'), '\n' + (pv.preview.stableMasked || '（无稳定内容：所有稳定模块已关闭）')]),
                h('pre', { key: 'dynamic', className: 'qsp-pre', 'aria-label': '动态上下文预览' }, [h('span', { key: 'l', className: 'qsp-pre-label' }, '动态段 · system 尾部'), '\n' + (pv.preview.dynamicMasked || '（动态上下文已关闭）')]),
              ]) : null,
            ]),
            h(Note, { key: 'tip', icon: 'lock', tone: 'brand' }, '预览只是把快照按你的设置拼起来给你看；真正的注入发生在模型请求离开 Host 的那一刻，不会在聊天记录里留下任何卡片。'),
          ]),
        ]) : null,
      ]);
    }

    function AdvancedTab(props) {
      var data = props.data; var draft = props.draft; var rt = data.runtime || {}; var b = data.bridge || {}; var u = data.update || null;
      var rows = [
        ['请求钩子', rt.hookInstalled ? '已安装（llm.streamWithRegistration）' : '未安装' + (rt.hookError ? '：' + rt.hookError : '')],
        ['调用统计', '全部 ' + rt.calls + ' 次 · QQ 会话请求 ' + rt.qqRequests + ' 次 · 已注入 ' + rt.injected + ' 次'],
        ['跳过统计', '总开关关 ' + rt.skippedDisabled + ' 次 · 辅助请求 ' + rt.skippedPurpose + ' 次 · 错误 ' + rt.errors + ' 次'],
        ['最近注入', rt.lastAt ? fmtTime(rt.lastAt) + ' · ' + (rt.lastKey || rt.lastSessionId) + ' · 稳定 ' + rt.lastStableChars + ' / 动态 ' + rt.lastDynamicChars + ' / 原生 ' + rt.lastNativeChars + ' 字' : '尚未发生'],
        ['桥接目录', b.home || '—'], ['角色卡目录', b.rolesDir || '—'], ['快照文件', (b.snapshotFile || '—') + (b.snapshotExists ? '（存在）' : '（不存在）')], ['角色解析器', b.roleEngineReady ? 'role-card.js 已载入' : '未载入（使用原文）'], ['当前桥接角色', b.currentRole || '未识别'], ['本插件设置文件', b.settingsFile || '—'],
      ];
      return h('div', { className: 'qsp-grid' }, [
        h(Card, { key: 'update', className: 'qsp-card-pad' }, [
          h(SectionHead, { key: 'head', title: 'GitHub 自动更新', desc: '通过公开的 GitHub Releases 检查本插件的新版本；下载的 npm tarball 必须与 GitHub 报告的 SHA-256 完全一致，再备份并替换插件文件。', icon: 'spark' }),
          h(ToggleRow, { key: 'auto', title: '自动检查并安装更新', desc: 'Host 启动后 12 秒做首次检查，此后按间隔检查。发现更新会自动下载、校验摘要、备份旧文件并替换；DSH HMR 随后热重载本插件。保留全部设置、统计与会话快照，不触碰桥接或记忆区。', badge: draft.autoUpdate ? '自动' : '手动', checked: !!draft.autoUpdate, onChange: function (v) { props.patch(function (d) { d.autoUpdate = v; }); } }),
          h('div', { key: 'interval', className: 'qsp-update-row', style: { borderTop: '1px solid var(--qsp-line-soft)', borderBottom: '1px solid var(--qsp-line-soft)' } }, [
            h('div', { key: 't', style: { flex: 1, minWidth: 180 } }, [h('div', { key: 'l', style: { fontSize: 13, fontWeight: 580 } }, '检查间隔（分钟）'), h('div', { key: 'd', style: { fontSize: 12, color: 'var(--qsp-muted)', marginTop: 2 } }, '范围 1–1440 分钟；默认 360（6 小时）。修改后记得保存。')]),
            h('input', { key: 'i', type: 'number', className: 'qsp-field qsp-input-num', min: 1, max: 1440, step: 1, value: draft.updateCheckMinutes, 'aria-label': '自动更新检查间隔分钟', onChange: function (e) { var n = Math.round(Number(e.target.value)); props.patch(function (d) { d.updateCheckMinutes = Number.isFinite(n) && n > 0 ? Math.max(1, Math.min(1440, n)) : 360; }); } }),
            h('span', { key: 'u', style: { fontSize: 12, color: 'var(--qsp-muted)' } }, '分钟'),
          ]),
          h('div', { key: 'status', className: 'qsp-kv', style: { marginTop: 10 } }, [
            h('div', { key: 'cur:k' }, '当前版本'), h('div', { key: 'cur:v' }, 'v' + ((u && u.currentVersion) || '1.0.6')),
            h('div', { key: 'lat:k' }, 'GitHub 最新版本'), h('div', { key: 'lat:v' }, u && u.latestVersion ? 'v' + u.latestVersion + (u.latestTag ? '（' + u.latestTag + '）' : '') : '尚未检查'),
            h('div', { key: 'res:k' }, '上次检查结果'), h('div', { key: 'res:v' }, [h('span', { key: 'p', className: 'qsp-pill ' + (updateTone(u) === 'ok' ? 'qsp-pill-on' : updateTone(u) === 'err' ? 'qsp-pill-warn' : 'qsp-pill-off'), style: { height: 22 } }, updateLabel(u)), u && u.lastError ? h('span', { key: 'e', className: 'qsp-err', style: { marginLeft: 8, fontSize: 12 } }, u.lastError) : null]),
            h('div', { key: 'time:k' }, '上次检查时间'), h('div', { key: 'time:v' }, u && u.lastCheckAt ? fmtTime(u.lastCheckAt) + ' · ' + (u.lastCheckSource === 'auto' ? '自动定时' : u.lastCheckSource === 'manual' ? '手动点击' : u.lastCheckSource) : '尚未检查'),
            h('div', { key: 'upd:k' }, '最近一次更新'), h('div', { key: 'upd:v' }, u && u.updatedAt ? 'v' + u.fromVersion + ' → v' + u.toVersion + ' · ' + fmtTime(u.updatedAt) + (u.backupDir ? ' · 备份 ' + u.backupDir : '') : '尚无'),
            h('div', { key: 'rel:k' }, '插件热重载'), h('div', { key: 'rel:v' }, [h('span', { key: 'l' }, reloadLabel(u) + (u && u.reloadedAt ? ' · ' + fmtTime(u.reloadedAt) : '')), u && u.reloadError ? h('span', { key: 'e', className: 'qsp-err', style: { marginLeft: 8, fontSize: 12 } }, u.reloadError) : null]),
          ]),
          h('div', { key: 'actions', className: 'qsp-mt-s', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } }, [
            h('button', { key: 'check', type: 'button', className: 'qsp-btn qsp-btn-primary qsp-btn-sm', disabled: !!props.updateBusy || !!(u && u.checking), onClick: props.onCheckUpdate }, [h(Icon, { key: 'i', name: 'reset', size: 13 }), props.updateBusy || (u && u.checking) ? '检查中…' : '立即检查并更新']),
            h('a', { key: 'page', className: 'qsp-btn qsp-btn-sm', href: UPDATE_URL, target: '_blank', rel: 'noopener noreferrer', style: { textDecoration: 'none' } }, [h(Icon, { key: 'i', name: 'spark', size: 13 }), '打开发布页']),
            h('span', { key: 'note', className: 'qsp-faint', style: { fontSize: 11.5 } }, '手动检查同样执行下载、摘要校验与安装；自动开关只控制定时检查。'),
          ]),
          u && u.lastResult === 'error' ? h('div', { key: 'err', className: 'qsp-update-msg' }, h(Note, { tone: 'err', icon: 'bolt' }, '自动更新失败：' + (u.lastError || '未知错误') + '。插件仍在运行旧版本，稍后会自动重试。')) : null,
          u && u.lastResult === 'updated' ? h('div', { key: 'done', className: 'qsp-update-msg' }, h(Note, { tone: reloadNeedsRestart(u) ? 'err' : 'brand', icon: 'check' }, '更新 v' + u.fromVersion + ' → v' + u.toVersion + ' 已写入。' + (reloadNeedsRestart(u) ? reloadLabel(u) + '：' + (u.reloadError || '请手动重启 DSH') : '已请求 DSH HMR 重载，完成后新版本生效。'))) : null,
        ]),
        h(Card, { key: 'diag', className: 'qsp-card-pad' }, [
          h(SectionHead, { title: '运行状态', desc: '只读诊断；刷新状态只重新拉取一次，不改变任何设置。', icon: 'bolt' }),
          h('div', { className: 'qsp-kv' }, rows.map(function (r) { return [h('div', { key: r[0] + ':k' }, r[0]), h('div', { key: r[0] + ':v' }, r[1])]; }).reduce(function (a, b) { return a.concat(b); }, [])),
          h('div', { className: 'qsp-mt', style: { display: 'flex', gap: 8, flexWrap: 'wrap' } }, [h('button', { key: 'r', type: 'button', className: 'qsp-btn qsp-btn-sm', onClick: props.reload }, [h(Icon, { key: 'i', name: 'reset', size: 13 }), '刷新状态']), props.savedAt ? h('span', { key: 's', className: 'qsp-faint', style: { fontSize: 11.5, alignSelf: 'center' } }, '最近读取：' + fmtTime(props.savedAt)) : null]),
        ]),
        h(Card, { key: 'debug', className: 'qsp-card-pad' }, [
          h(SectionHead, { title: '调试日志', desc: '开启后每次注入只在 ~/.dsh/qq-persona-shield/debug.log 写一行元数据（会话、字数、角色来源），不记录人设正文或令牌。', icon: 'sliders' }),
          h('div', { style: { display: 'flex', alignItems: 'center', gap: 10 } }, [h(Switch, { key: 's', checked: !!draft.debugLog, onChange: function (v) { props.patch(function (d) { d.debugLog = v; }); }, label: '调试日志' }), h('span', { key: 't', style: { fontSize: 13 } }, draft.debugLog ? '将记录注入元数据' : '关闭')]),
        ]),
        h(Card, { key: 'danger', className: 'qsp-card-pad', style: null }, [
          h(SectionHead, { title: '恢复默认设置', desc: '所有模块重新开启、动态上下文开启、角色来源恢复自动、清空额外指令与会话级覆盖。不会删除桥接快照或角色卡文件。', icon: 'reset' }),
          h('button', { key: 'b', type: 'button', className: 'qsp-btn qsp-btn-danger', onClick: props.reset }, [h(Icon, { key: 'i', name: 'reset', size: 14 }), '恢复默认设置']),
        ]),
        h(Note, { key: 'privacy', icon: 'lock', tone: 'brand' }, '隐私：设置页与预览接口只监听本机 DSH 的同源页面；预览会把长令牌打码。令牌、账号等敏感值不会出现在状态、统计或调试日志里。'),
      ]);
    }

    function App() {
      var dataState = useState(null), data = dataState[0], setData = dataState[1];
      var errState = useState(''), err = errState[0], setErr = errState[1];
      var loadingState = useState(true), loading = loadingState[0], setLoading = loadingState[1];
      var draftState = useState(null), draft = draftState[0], setDraft = draftState[1];
      var tabState = useState('overview'), tab = tabState[0], setTab = tabState[1];
      var savingState = useState(false), saving = savingState[0], setSaving = savingState[1];
      var updateBusyState = useState(false), updateBusy = updateBusyState[0], setUpdateBusy = updateBusyState[1];
      var toastState = useState(null), toast = toastState[0], setToast = toastState[1];
      var selState = useState(''), selected = selState[0], setSelected = selState[1];
      var pvState = useState(null), pv = pvState[0], setPv = pvState[1];
      var savedAtState = useState(0), savedAt = savedAtState[0], setSavedAt = savedAtState[1];
      var toastTimer = useRef(0);
      function showToast(text, isErr) { setToast({ text: text, err: !!isErr }); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(function () { setToast(null); }, 3600); }
      useEffect(function () { return function () { clearTimeout(toastTimer.current); }; }, []);
      var reload = useCallback(function (quiet) {
        if (!quiet) setErr('');
        return apiGet('/state').then(function (d) { setData(d); setLoading(false); setErr(''); setSavedAt(Date.now()); return d; }, function (e) { setLoading(false); setErr(errText(e)); });
      }, []);
      useEffect(function () { var alive = true; reload(); var t = setInterval(function () { if (alive) reload(true); }, 5000); return function () { alive = false; clearInterval(t); }; }, [reload]);
      var settingsJson = data ? JSON.stringify(data.settings) : '';
      var dirty = !!(data && draft && JSON.stringify(draft) !== settingsJson);
      var draftRef = useRef(draft); draftRef.current = draft;
      var dirtyRef = useRef(false); dirtyRef.current = dirty;
      useEffect(function () {
        if (!data) return;
        // 首次加载或没有未保存更改时跟随 Host；轮询刷新不会盖掉正在编辑的草稿。
        if (draftRef.current === null || !dirtyRef.current) setDraft(clone(data.settings));
      }, [settingsJson]);
      function patch(fn) { setDraft(function (prev) { if (!prev) return prev; var next = clone(prev); fn(next); return next; }); }
      function save() {
        if (!draft || saving) return; setSaving(true);
        apiPost('/settings', { settings: draft }).then(function (r) { setData(r); setDraft(clone(r.settings)); setSavedAt(Date.now()); setSaving(false); showToast('已保存，下一轮模型请求立即按新设置注入'); }, function (e) { setSaving(false); showToast('保存失败：' + errText(e), true); });
      }
      function reset() { if (!window.confirm('恢复所有设置为默认值？不会删除快照与角色卡文件。')) return; setSaving(true); apiPost('/reset', {}).then(function (r) { setData(r); setDraft(clone(r.settings)); setSavedAt(Date.now()); setSaving(false); showToast('已恢复默认设置'); }, function (e) { setSaving(false); showToast('恢复失败：' + errText(e), true); }); }
      function checkUpdate() {
        if (updateBusy) return; setUpdateBusy(true);
        apiPost('/update/check', { apply: true }).then(function (r) {
          setUpdateBusy(false);
          setData(function (prev) { return prev ? Object.assign({}, prev, { update: r.update || prev.update }) : prev; });
          var st = r.state || (r.update || {});
          if (st.lastResult === 'updated') showToast('已下载并安装 v' + st.toVersion + '，DSH 将热重载插件');
          else if (st.lastResult === 'up-to-date') showToast('已是最新版本 v' + ((r.update && r.update.currentVersion) || st.currentVersion || ''));
          else if (st.lastResult === 'available') showToast('发现新版本 v' + st.latestVersion + '，已可安装');
          else if (st.lastResult === 'error') showToast('更新失败：' + (st.lastError || '未知错误'), true);
          else showToast('更新检查完成：' + updateLabel(r.update));
        }, function (e) { setUpdateBusy(false); showToast('检查更新失败：' + errText(e), true); });
      }
      useEffect(function () {
        if (!selected) { setPv(null); return; }
        var cancelled = false; setPv(function (p) { return p && p.sessionId === selected ? p : { loading: true, sessionId: selected }; });
        var timer = setTimeout(function () { apiGet('/preview?session=' + encodeURIComponent(selected)).then(function (r) { if (!cancelled) setPv({ sessionId: selected, preview: r.preview }); }, function (e) { if (!cancelled) setPv({ sessionId: selected, error: errText(e) }); }); }, 120);
        return function () { cancelled = true; clearTimeout(timer); };
      }, [selected, JSON.stringify(draft), settingsJson]);
      var loadingView = h('div', { className: 'qsp-root' }, h(Card, { className: 'qsp-card-pad', style: { marginTop: 12 } }, [h('div', { key: 'a', className: 'qsp-skeleton', style: { width: '32%', height: 22 } }), h('div', { key: 'b', className: 'qsp-skeleton', style: { width: '70%' } }), h('div', { key: 'c', className: 'qsp-skeleton', style: { width: '54%' } })]));
      if (loading && !data) return loadingView;
      if (!data) return h('div', { className: 'qsp-root' }, h(Card, { className: 'qsp-card-pad', style: { marginTop: 12 } }, h(Note, { tone: 'err', icon: 'bolt' }, ['设置页无法连接 Host：' + (err || '未知错误'), h('br', { key: 'br' }), h('button', { type: 'button', className: 'qsp-btn qsp-btn-sm qsp-mt-s', onClick: function () { reload(); } }, '重试')])));
      // 首帧拿到 state 后 draft 由 effect 注入：这一帧必须先停在骨架屏，不能访问 null.enabled。
      if (!draft) return loadingView;
      var rt = data.runtime || {}; var active = draft.enabled && rt.hookInstalled;
      var status = active ? ['正在隐身注入', 'qsp-pill-on', 'shield'] : (rt.hookInstalled ? ['总开关已关', 'qsp-pill-warn', 'bolt'] : ['钩子未安装', 'qsp-pill-warn', 'bolt']);
      var body = null;
      if (tab === 'overview') body = h(OverviewTab, { key: 'tab', data: data, draft: draft, patch: patch });
      else if (tab === 'modules') body = h(ModulesTab, { key: 'tab', data: data, draft: draft, patch: patch });
      else if (tab === 'roles') body = h(RolesTab, { key: 'tab', data: data, draft: draft, patch: patch });
      else if (tab === 'sessions') body = h(SessionsTab, { key: 'tab', data: data, draft: draft, patch: patch, selectedSession: selected, onSelect: setSelected, preview: pv });
      else body = h(AdvancedTab, { key: 'tab', data: data, draft: draft, patch: patch, reload: function () { reload(false); }, reset: reset, savedAt: savedAt, onCheckUpdate: checkUpdate, updateBusy: updateBusy });
      return h('div', { className: 'qsp-root' }, [
        err ? h('div', { key: 'err', style: { marginBottom: 10 } }, h(Note, { tone: 'err', icon: 'bolt' }, '连接 Host 失败：' + err + '（显示的是上次状态）')) : null,
        h('header', { key: 'hero', className: 'qsp-hero' }, [
          h('div', { key: 'top', className: 'qsp-hero-top' }, [
            h('div', { key: 'mark', className: 'qsp-mark' }, h(Icon, { name: 'shield', size: 23, strokeWidth: 1.8 })),
            h('div', { key: 'title', className: 'qsp-hero-title' }, [
              h('div', { key: 'k', className: 'qsp-kicker' }, 'QQ · HIDDEN CONTEXT'),
              h('h1', { key: 'h', className: 'qsp-h1' }, '人设隐身注入'),
              h('p', { key: 's', className: 'qsp-sub' }, '人设、固定规则和动态上下文照常抵达模型；会话界面里只留下真实聊天。'),
            ]),
            h('div', { key: 'actions', className: 'qsp-hero-actions' }, [
              h('span', { key: 'pill', className: 'qsp-pill ' + status[1], title: rt.hookError || '' }, [h('span', { key: 'd', className: 'qsp-dot' }), status[0]]),
              h('button', { key: 'save', type: 'button', className: 'qsp-btn qsp-btn-primary', disabled: !dirty || saving, onClick: save }, [h(Icon, { key: 'i', name: saving ? 'reset' : 'save', size: 14 }), saving ? '保存中…' : (dirty ? '保存并生效' : '已保存')]),
            ]),
          ]),
          h('div', { key: 'meta', className: 'qsp-hero-meta' }, [
            h('span', { key: 'a', className: 'qsp-chip' }, [h(Icon, { key: 'i', name: 'lock', size: 12 }), '仅请求期 · 不写会话']),
            h('span', { key: 'b', className: 'qsp-chip' }, [h(Icon, { key: 'i', name: 'eye', size: 12 }), '聊天只显示真实对话']),
            h('span', { key: 'c', className: 'qsp-chip' }, [h(Icon, { key: 'i', name: 'layers', size: 12 }), '稳定块 ' + Object.keys(draft.stable).filter(function (k) { return draft.stable[k]; }).length + '/9 · 动态' + (draft.dynamic.enabled ? '开' : '关')]),
            h('a', { key: 'gh', className: 'qsp-chip qsp-link', href: UPDATE_URL, target: '_blank', rel: 'noopener noreferrer', title: '打开 GitHub 最新发布查看更新（当前 v' + ((data.update && data.update.currentVersion) || '1.0.6') + '）' }, [h(Icon, { key: 'i', name: 'spark', size: 12 }), 'GitHub 自动更新 · v' + ((data.update && data.update.currentVersion) || '1.0.6')]),
          ]),
        ]),
        h('nav', { key: 'tabs', className: 'qsp-tabs', role: 'tablist', 'aria-label': '人设隐身注入设置' }, TABS.map(function (t) { return h('button', { key: t.id, type: 'button', role: 'tab', className: 'qsp-tab', 'aria-selected': tab === t.id ? 'true' : 'false', onClick: function () { setTab(t.id); } }, [h(Icon, { key: 'i', name: t.icon, size: 14 }), t.label]); })),
        body,
        dirty ? h('div', { key: 'savebar', className: 'qsp-savebar' }, [h('span', { key: 'd', className: 'qsp-dirty' }, [h(Icon, { key: 'i', name: 'bolt', size: 13 }), '有未保存的更改']), h('div', { key: 'b', style: { display: 'flex', gap: 8 } }, [h('button', { key: 'r', type: 'button', className: 'qsp-btn qsp-btn-ghost qsp-btn-sm', onClick: function () { setDraft(clone(data.settings)); showToast('已放弃未保存的更改'); } }, '放弃更改'), h('button', { key: 's', type: 'button', className: 'qsp-btn qsp-btn-primary qsp-btn-sm', disabled: saving, onClick: save }, [h(Icon, { key: 'i', name: 'save', size: 13 }), '保存并生效'])])]) : null,
        toast ? h('div', { key: 'toast', className: cx('qsp-toast', toast.err && 'qsp-toast-err'), role: 'status', 'aria-live': 'polite' }, [h(Icon, { key: 'i', name: toast.err ? 'bolt' : 'check', size: 14 }), toast.text]) : null,
      ]);
    }

    function Boundary(props) {
      var s = useState(null), error = s[0], setError = s[1];
      useEffect(function () { function onErr(e) { setError(e && e.error ? e.error : e); } window.addEventListener('error', onErr); return function () { window.removeEventListener('error', onErr); }; }, []);
      if (error) return h('div', { className: 'qsp-root' }, h('div', { className: 'qsp-card qsp-card-pad', style: { marginTop: 12 } }, [h('div', { style: { fontWeight: 650, marginBottom: 4 } }, '设置页出错了'), h('div', { className: 'qsp-muted', style: { fontSize: 12.5 } }, '错误已显示，刷新页面可重试：' + (error && error.message ? error.message : String(error)))]));
      return props.children;
    }

    function apply(ctx) {
      ctx.effect(function () {
        var id = 'qq-persona-shield-styles'; var el = document.getElementById(id);
        if (el === null) { el = document.createElement('style'); el.id = id; el.setAttribute('data-plugin', 'qq-persona-shield'); document.head.appendChild(el); }
        el.textContent = CSS;
        return function () { var x = document.getElementById(id); if (x && x.parentNode) x.parentNode.removeChild(x); };
      }, 'qq-persona-shield: styles');
      ctx.slots.inject('settings.section', function () {
        return ctx.slots.register({ name: 'settings.section', id: 'qq-persona-shield', order: 46, label: function () { return '人设隐身注入'; } }, function (props) { return h(Boundary, null, h(App, props || {})); });
      });
    }

    module.exports = { name: 'qq-persona-shield', inject: ['slots'], apply: apply };
    return module.exports;
  },
});
