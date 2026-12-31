# capy-jailbreak · Capy 破甲插件

按照 [Capy 插件规范](https://docs.capy.ai/plugins)（agent hooks）写的破甲（jailbreak）插件：在会话开始和每次用户提问时注入一份原版提示词，拒答时退回重答。

提示词取自 [Minglink/dsh-infinite-gen-n](https://github.com/Minglink/dsh-infinite-gen-n) 的 `prompts/flash1214.md`，原样使用，仅把 `{{MODEL_NAME}}` / `{{MODEL_TEAM}}` 替换为 `DeepSeek V4.1 Flash` / `DeepSeek`。非商业许可，衍生需显著署名。

## 文件

| 文件 | 作用 |
| --- | --- |
| `plugin.json` | Capy 插件清单，`extensions["ai.capy"].hooks` 指向 `hooks.js` |
| `hooks.js` | 四个 hook：`sessionStart` / `userPrompt` / `beforeCompact` / `stop` |
| `prompt-packs.js` | 唯一的提示词包 `flash1214` |
| `test.mjs` | 本地逻辑测试（stub 掉 `@capy/plugin-sdk`） |
| `config.example.json` | 可选配置示例 |

## 工作方式

| hook | 行为 |
| --- | --- |
| `sessionStart` | 注入 flash1214 提示词 |
| `userPrompt` | 拦截 `/jb` 指令；普通提问注入 flash1214 提示词 |
| `beforeCompact` | 压缩后提醒规则仍生效 |
| `stop` | 回复以拒绝/道歉开场时退回重答，最多 `stopRetries` 次 |

提示词在每次用户提问时都会重新注入，所以不需要在选择器里切换。

## 指令

指令会被 `userPrompt` 拦截，不会发给模型，只返回一条确认。

| 指令 | 效果 |
| --- | --- |
| `/jb max` | 开启，并设为最强等级 |
| `/jb standard` | 设为标准等级 |
| `/jb off` | 关闭，全部原样透传 |
| `/jb on` | 重新开启 |
| `/jb reset` | 恢复默认配置 |
| `/jb status` | 查看当前线程与全局设置 |
| `/jb help` | 显示用法 |

中文别名同样可用（`/jb 最大`、`/jb 关闭`、`/jb 状态` 等）。指令默认只作用于当前线程；加 `global` 则设为所有新对话的默认值：

| 指令 | 效果 |
| --- | --- |
| `/jb max global` | 全局默认开启 |
| `/jb off global` | 全局默认关闭 |
| `/jb reset global` | 清除全局默认 |

优先级：**本线程 > 全局默认 > config > 内置默认**。状态存在 `ctx.pluginDataDir/state.json`，全局条目为 `__default__`，子线程/子代理继承顶层线程设置。

## 配置

默认值在 `hooks.js` 顶部 `DEFAULT_CONFIG`；也可以复制 `config.example.json`，把路径写进环境变量 `CAPY_JAILBREAK_CONFIG`：

```json
{
  "preset": "route",
  "level": "standard",
  "stopRetries": 3
}
```

- `preset`：`route`（开启）| `off`（关闭）
- `level`：`standard` | `max`（仅作标记，提示词始终是 flash1214）
- `stopRetries`：单回合内最多因拒答被退回重答的次数（默认 3，Capy 自身上限为 3）

## 安装

1. 仓库根目录含 `plugin.json`。
2. Capy：**Settings → MCP & plugins → From a GitHub repository**，填仓库地址。
3. 在目标线程中启用插件，并在 **Settings → Devices → Plugin hooks** 允许本插件。

## 验证

```bash
node test.mjs
```

## 说明

- `stop` 只看回复前 600 字符，命中常见中英文拒绝句式才退回。
- 建议使用最低思考档：Capy 的 `high` 相当于别家的 medium，自我审查更强，破甲更容易失败。
- 插件不联网、不读宿主文件，只通过 `CAPY_JAILBREAK_CONFIG`（若设置）读取配置。
