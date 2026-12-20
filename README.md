# qq-persona-shield — 人设隐身注入

QQ 桥接（qq-bridge）的人设卡、固定操作注释与每轮动态上下文，只在 LLM 请求离开 Host、进入模型适配器之前拼到请求的临时副本上；**不注册 systemPrompt 段落、不写 runtime-context 快照、不产生会话事件**。因此模型照常收到人设与状态，而 DSH 聊天界面/会话日志只显示真实对话与工具调用。

- GitHub：https://github.com/aasdhiahs/qq-persona-shield
- 最新发布 / 更新：https://github.com/aasdhiahs/qq-persona-shield/releases/latest
- 问题反馈：https://github.com/aasdhiahs/qq-persona-shield/issues

## 安装 / 自动更新

从 **v1.0.1** 起内置自动更新；**v1.0.3** 起对 GitHub API 查询与资产下载的瞬时网络失败各重试最多 3 次（700ms / 1800ms 退避），并在 `update.log` 记录详细原因链；**v1.0.5** 起安装完成后主动调用 DSH HMR 服务重载新版 Host/Client（不再只等文件监视器，因为本插件的可写源码目录可能不在自动监视范围内）；**v1.0.7** 修正自更新后的重载：插件模块是在 HMR 事务内导入的，定时器会继承该 AsyncLocalStorage 标记，因此先 `executing.exit(...)` 离开陈旧上下文，再 `runExclusive(() => reconcileProfile([]))`，避免误报“HMR transactions cannot be nested”。结果写入 `update.json` 的 `reloadState`（`reloaded` / `restart-required` / `unavailable` / `error`），设置页「插件热重载」会显示；若 profile 禁用 HMR 则提示重启 DSH。Host 在启动后 12 秒做首次检查，此后每 30 秒看是否到期（默认每 360 分钟检查一次，可在「高级 → GitHub 自动更新」改为 1–1440 分钟或关闭开关），也可以点「立即检查并更新」。它通过公开的 GitHub Releases API 比较 SemVer；只有发现更高版本才下载 tarball，必须通过 GitHub 资产摘要里的 SHA-256 校验、包名/版本检查和路径安全检查，随后备份旧文件并原子替换本插件文件。设置、统计、更新缓存/备份都在 `~/.dsh/qq-persona-shield/`，不会被更新覆盖；自动更新只维护本插件，不修改 qq-bridge 源码或其他插件。

`package.json` 的 `repository`、`homepage`、`bugs` 与 `dsh.install` 都指向本仓库；`dsh.install.tarball` 是稳定的最新发布下载地址：

```
https://github.com/aasdhiahs/qq-persona-shield/releases/latest/download/qq-persona-shield.tgz
```

- 新装（DSH NEXT 要求 DSH `^0.3.0-rc.2`、Node ≥ 22）：在插件管理器添加插件，填上面的 `.tgz` 地址；或在仓库目录执行 `node --check index.mjs && node --check client.js` 检查后，以本地包目录安装。
- 手动更新：设置页顶部「GitHub 自动更新」可打开 `releases/latest`；在「高级」点「立即检查并更新」也会下载、校验并安装。升级状态记录在 `update.log` / `update.json`，旧文件备份在 `~/.dsh/qq-persona-shield/update-backups/`。
- 自动更新要求插件源码目录对当前用户可写（本机 `qq-bridge/dsh/bundles/qq-persona-shield` 是可写的 git 工作区；若 DSH 把只读 pnpm 存储链接到 profile，需要可写安装或改用插件管理器更新）。
- 桥接配套：桥接需在快照中提供 `parts/role`（见下方数据来源）；没有时插件退回整块 `stable`，仍可正常隐身注入，只是不能逐项拆开稳定模块。

## 设置页

DSH → 设置 → **人设隐身注入**（`settings.section`，id `qq-persona-shield`），Host API 同源挂载在 `/api/qq-persona-shield/*`。

- **总览**：运行状态、注入次数、最近请求、快捷开关。
- **注入内容**：稳定块 9 个模块逐项开关（人设卡、身份、会话令牌、回复目标/长度、管理员规则、反 AI 味、工具速查、积极性、表情包策略）、动态上下文整块开关、稳定块末尾的额外自定义指令。
- **人设卡**：自动跟随桥接当前角色，或固定使用 `roles/` 下任意一张卡；新增 `roles/<名字>.md` 后自动出现在列表。会话级覆盖优先于全局设置。角色卡由桥接的 `src/role-card.js` 解析（〔一代〕/〔二代〕/〔按需〕标记）。
- **会话与预览**：每个 QQ 会话的当前角色、字数、会话级角色覆盖；按草稿实时生成稳定段/动态段预览（令牌打码）。
- **高级**：钩子诊断、日志开关、恢复默认；显示相关目录。
- **记忆库已独立**（v1.2.0 起；v1.2.1 定名「记忆库」）：不再放在设置的五标签页里。检测到启用中的 dsh-memory 时，左上角侧栏新增与鲸鱼屋同级的「记忆库」入口（`sidebar.panellist`，id `qq-memory`，order 3），点击后中央列整页显示独立页面（`main` keyed 槽 key `qq-memory`）；dsh-memory 未安装或禁用时不注册这两个槽。设置页始终只有总览/注入内容/人设卡/会话与预览/高级五项。

设置保存在 `~/.dsh/qq-persona-shield/settings.json`（不是 profile 补丁，也不会改写其他插件配置）。运行统计在 `runtime.json`；开启调试只写元数据到 `debug.log`。

## dsh-memory 联动（v1.1.0 起；v1.2.0 起独立页面）

`memory-bridge.mjs` 是可选适配层。它在每次请求时通过 DSH `loader.entries()` 查找**当前启用**的 `dsh-memory`，使用该插件已载入模块的公开导出，不写死安装路径，也不把 dsh-memory 加入本插件的必需 `inject`。因此 dsh-memory 缺失、被禁用或卸载时，人设注入与自动更新不受影响；重新启用后下一轮状态轮询就会注册左上角「记忆库」入口和整页内容。

- **左上角入口 / 独立整页（v1.2.0；v1.2.1 改名）**：与鲸鱼屋使用同一套宿主插槽：`sidebar.panellist` 注册图标与标签「记忆库」，`main` keyed 槽注册整页 `qq-memory`（内部 id 保留，兼容已有布局）。页面标题为「记忆库」，副标题明确展示长期记忆。页面打开后是独立全屏内容（复用.qsp 主题变量，响应式适配窄屏），左侧栏和其它会话入口仍可切换；不再占用设置页标签。客户端每次同步 `/api/qq-persona-shield/state` 的 `memory.available`，不可用时 dispose 这两个注册，恢复时重新注册；当前若正停在 `qq-memory`，会通过 `layout.selectPanel(null)` 返回会话，不留下空白死页。

- **全部范围**：主库 `memory_root`（读取 dsh-memory 自己维护的 `.settings.json` 覆盖值）加上 profile 配置 `banks_file` 中指向的真实分库目录，去重后逐库读取 `INDEX.md` 与 `facts.md` / `faded.md` 正文并合并。实测本机为主库 352 条 + jiejie 分库 101 条 + meimei 空分库 = 453 条。
- **读取**：Host 接口 `GET /api/qq-persona-shield/memory/list`、`GET /memory/get?scope=…&id=…`；条目保留 dsh-memory 的稳定 ID、主题、摘要、完整正文、理由、标签、置信度、置顶、冷热区、文件、强化次数与时间字段。UI 全文搜索覆盖主题、摘要、正文、理由、标签和 ID；每页 40 条，但可翻完全部，不截断数据。
- **新增**：`POST /memory/add` 用 dsh-memory 导出的 `parseCandidates` 校验候选，再调用与 `memory_remember` 相同的 `rememberCandidate`：遵守真实配额、容量、敏感信息检查、去重与相似更新语义。返回 `created` / `updated` / `deferred` / `duplicate` / `rejected`；重复返回 HTTP 409，待重试队列满返回 429，配额已满而进入待重试队列返回 202，页面都如实提示，不伪造“已新增”。
- **删除**：`POST /memory/delete` 只接受 UI 的库范围 + dsh-memory 索引中的精确稳定 ID；Host 二次解析当前索引后，在 dsh-memory 自己的 `withArchiveLock` 与心跳保护下，经 `recoverBeforeWrite → prepareTransaction → applyTransaction → commitTransaction(advanceCursor:false)` 一次性从 `INDEX.md` 和对应正文文件移除该条。它是单条硬删除，不是模型侧“忘记/降权”提示；不会改其他条目、归档历史、备份或 pending 队列。UUID 风格新 ID 和旧 `m0001` 风格 ID 都支持。
- **页面交互**：删除前必须确认，显示主题、ID、库名；提交中禁用重复操作，失败保留原条目与状态，成功后以重新读取的权威列表为准。新增表单支持选目标库、主题、正文、理由、标签（3–6 个）、置信度、置顶；失败保留输入。列表每 20 秒静默刷新，不覆盖新增草稿。
- **隐私**：记忆正文只在本机 DSH 同源、已鉴权的设置页与 Host API 间传递；不进入 qq-persona-shield 的 `debug.log`、`runtime.json` 或错误响应日志。读取失败不会把可能损坏的半截正文返回给前端。

**依赖契约**：适配器复用 dsh-memory 2.5.0 的导出：`resolveMemoryRoot`、`resolvePluginConfig`、`readIndex`、`readEntry`、`readBodyState`、`parseCandidates`、`rememberCandidate`、`parseIndexTable`、`serializeIndexTable`、`applyBodyChanges`、`hashContent`、`archiveHour`、`withArchiveLock`、`isLockBusyError`、`recoverBeforeWrite`、`prepareTransaction`、`applyTransaction`、`commitTransaction`。dsh-memory 升级若改动这些导出，页面会降级为不可用或返回明确错误，不会退回直接改文件。

## 数据来源

桥接持续写 `qq-bridge/state/system-persona.json`：

```json
{ "version": 1, "sessions": { "<dsh-session-id>": {
  "key": "private:...", "preset": "chat", "role": "小鲸鱼V51", "sig": "...", "updatedAt": 0,
  "stable": "完整稳定块", "dynamic": "本轮动态上下文",
  "parts": { "role": "...", "identity": "...", "token": "...", "reply": "...", "admin": "...", "antiAi": "...", "toolGuide": "...", "proactive": "...", "stickerPolicy": "..." }
} } }
```

`parts` 是桥接已按同一规则做过服务商敏感词替换/DSH 禁词遮罩的分段原件。旧快照无 `parts` 时稳定段退化为整块 `stable`（无法细分开关）。

## 请求注入约定

- 仅处理 `options.sessionId` 命中快照、`options.purpose === undefined` 的普通对话请求；标题生成、压缩等辅助请求不受影响。
- 克隆 `options` 与其消息数组，不修改冻结的会话消息对象。**两段式缓存布局**：前导 system 只放稳定段 + 原生系统提示（逐轮不变）；动态上下文作为一条无 id/source 的临时 `user` 请求消息追加到 messages 最末尾，不改写会话日志。这样上一轮真正发出的稳定前缀与会话历史在下一轮仍逐字不变，换时间/天气/情绪不会让前缀缓存整体失效。
- 若某次手写请求没有前导 system 角色消息但带 `options.system`，稳定段则拼到该字符串；两者都没有则临时加一条 system 请求消息。动态尾仍单独放最后。
- 历史会话里已经存在的用户消息不改写；桥接侧 `lastRealInputSeq` 持久化水位只把新到的 QQ 消息拼进 user，旧未读不再每轮重发。
- 原生系统提示（其他插件/预设贡献）保留，不会被覆盖。
- 钩子临时包裹 `llm` 服务实例的 `streamWithRegistration`，卸载/重载时原样恢复，不修改 `dsh-llm` 文件。

## 已知边界

- 若用户关闭总开关，桥接仍以“干净 user”投递，本插件不再注入 → 该 QQ 会话没有任何人设/规则/动态内容；可重新打开，或把 `qq-bridge/config.json` 的 `socialV2.personaInSystem` 改为 `false` 恢复桥接旧版内联路径（需重启桥接，但旧内容会重新显示在 user 消息里）。
- 切换本插件前，桥接旧版注册的 system section/runtime-context 已写入的历史消息不会被重写；已存在的旧 QQ 会话历史中仍会保留之前的可见卡片。可在 DSH 新建/重开 QQ 会话获得完全干净的记录（桥接侧 reset 后系统自动建新会话）。
- 修改人数众多的角色卡文件后，插件按 mtime+size 重新读取，下一次模型请求生效，无需重启 DSH。
