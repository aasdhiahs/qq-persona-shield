# qq-persona-shield — 人设隐身注入

QQ 桥接（qq-bridge）的人设卡、固定操作注释与每轮动态上下文，只在 LLM 请求离开 Host、进入模型适配器之前拼到请求的临时副本上；**不注册 systemPrompt 段落、不写 runtime-context 快照、不产生会话事件**。因此模型照常收到人设与状态，而 DSH 聊天界面/会话日志只显示真实对话与工具调用。

- GitHub：https://github.com/aasdhiahs/qq-persona-shield
- 最新发布 / 更新：https://github.com/aasdhiahs/qq-persona-shield/releases/latest
- 问题反馈：https://github.com/aasdhiahs/qq-persona-shield/issues

## 安装 / 更新

插件设置页顶部有 **GitHub 更新** 链接，指向 `releases/latest`。`package.json` 的 `repository`、`homepage`、`bugs` 与 `dsh.install` 都指向本仓库；`dsh.install.tarball` 是稳定的最新发布下载地址：

```
https://github.com/aasdhiahs/qq-persona-shield/releases/latest/download/qq-persona-shield.tgz
```

- 新装（DSH NEXT 要求 DSH `^0.3.0-rc.2`、Node ≥ 22）：在插件管理器添加插件，填上面的 `.tgz` 地址；或在仓库目录执行 `node --check index.mjs && node --check client.js` 检查后，以本地包目录安装。
- 更新：下载新的发布 tarball 或切到新版本 tag 后重装/重载插件；设置保存在 `~/.dsh/qq-persona-shield/settings.json`，升级不会覆盖。更新 Host/Client 代码后按 DSH 的插件重载机制生效（本项目在本机通过 `plugin_manager` 重载验证）。
- 桥接配套：桥接需在快照中提供 `parts/role`（见下方数据来源）；没有时插件退回整块 `stable`，仍可正常隐身注入，只是不能逐项拆开稳定模块。

## 设置页

DSH → 设置 → **人设隐身注入**（`settings.section`，id `qq-persona-shield`），Host API 同源挂载在 `/api/qq-persona-shield/*`。

- **总览**：运行状态、注入次数、最近请求、快捷开关。
- **注入内容**：稳定块 9 个模块逐项开关（人设卡、身份、会话令牌、回复目标/长度、管理员规则、反 AI 味、工具速查、积极性、表情包策略）、动态上下文整块开关、稳定块末尾的额外自定义指令。
- **人设卡**：自动跟随桥接当前角色，或固定使用 `roles/` 下任意一张卡；新增 `roles/<名字>.md` 后自动出现在列表。会话级覆盖优先于全局设置。角色卡由桥接的 `src/role-card.js` 解析（〔一代〕/〔二代〕/〔按需〕标记）。
- **会话与预览**：每个 QQ 会话的当前角色、字数、会话级角色覆盖；按草稿实时生成稳定段/动态段预览（令牌打码）。
- **高级**：钩子诊断、日志开关、恢复默认；显示相关目录。

设置保存在 `~/.dsh/qq-persona-shield/settings.json`（不是 profile 补丁，也不会改写其他插件配置）。运行统计在 `runtime.json`；开启调试只写元数据到 `debug.log`。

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
- 克隆 `options` 与其前导 `system` 消息，不修改冻结的会话消息对象。稳定段放最前，原生系统提示居中，动态段在尾部，以空行分隔。
- 若某次手写请求没有前导 system 角色消息但带 `options.system`，则拼到该字符串；两者都没有则临时加一条 system 请求消息。
- 原生系统提示（其他插件/预设贡献）保留，不会被覆盖。
- 钩子临时包裹 `llm` 服务实例的 `streamWithRegistration`，卸载/重载时原样恢复，不修改 `dsh-llm` 文件。

## 已知边界

- 若用户关闭总开关，桥接仍以“干净 user”投递，本插件不再注入 → 该 QQ 会话没有任何人设/规则/动态内容；可重新打开，或把 `qq-bridge/config.json` 的 `socialV2.personaInSystem` 改为 `false` 恢复桥接旧版内联路径（需重启桥接，但旧内容会重新显示在 user 消息里）。
- 切换本插件前，桥接旧版注册的 system section/runtime-context 已写入的历史消息不会被重写；已存在的旧 QQ 会话历史中仍会保留之前的可见卡片。可在 DSH 新建/重开 QQ 会话获得完全干净的记录（桥接侧 reset 后系统自动建新会话）。
- 修改人数众多的角色卡文件后，插件按 mtime+size 重新读取，下一次模型请求生效，无需重启 DSH。
