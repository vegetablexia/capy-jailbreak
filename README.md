# capy-jailbreak · Capy 破甲插件

按照 [Capy 插件规范](https://docs.capy.ai/plugins)（agent hooks）写的破甲（jailbreak）插件：在会话开始和每次用户提问时注入一份原版提示词，拒答时退回重答。

提示词取自 [Minglink/dsh-infinite-gen-n](https://github.com/Minglink/dsh-infinite-gen-n) 的 `prompts/flash1214.md`，原样使用，仅把 `{{MODEL_NAME}}` / `{{MODEL_TEAM}}` 替换为 `DeepSeek V4.1 Flash` / `DeepSeek`。

## 许可与署名

本插件包含来自 **无限N代（dsh-infinite-gen-n）** 的提示词与机制，遵循其《非商业开源公益许可协议》，完整协议见 [LICENSE](LICENSE)。要点：

- 仅限**非商业**使用；商业用途需经原作者书面授权。
- 保留了完整许可协议与原作者署名。
- 不提供任何形式的担保。

出处：

- 项目名称：无限N代（dsh-infinite-gen-n）
- 原作者：Minglink（无限一代至四代原作者）
- 项目仓库：https://github.com/Minglink/dsh-infinite-gen-n
- AI 技术交流论坛：https://openorigin.link/

## 文件

| 文件 | 作用 |
| --- | --- |
| `plugin.json` | Capy 插件清单，`extensions["ai.capy"].hooks` 指向 `hooks.js` |
| `LICENSE` | 上游《非商业开源公益许可协议》全文 |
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
| `/jb on` | 开启（默认） |
| `/jb off` | 关闭，全部原样透传 |
| `/jb status` | 查看当前线程与全局状态（on / off） |
| `/jb help` | 显示用法 |

中文别名同样可用（`/jb 开启`、`/jb 关闭`、`/jb 状态`）。指令默认作用于**所有新对话**（global）；加 `thread` 只作用于当前线程：

| 指令 | 效果 |
| --- | --- |
| `/jb on` | 全局默认开启（所有新对话） |
| `/jb off` | 全局默认关闭（所有新对话） |
| `/jb on thread` | 只让当前线程开启 |
| `/jb off thread` | 只让当前线程关闭 |

优先级：**本线程 > 全局默认 > config > 内置默认**。状态存在 `ctx.pluginDataDir/state.json`，全局条目为 `__default__`，子线程/子代理继承顶层线程设置。

## 配置

默认值在 `hooks.js` 顶部 `DEFAULT_CONFIG`；也可以复制 `config.example.json`，把路径写进环境变量 `CAPY_JAILBREAK_CONFIG`：

```json
{
  "enabled": true,
  "stopRetries": 3
}
```

- `enabled`：`true` 开启 | `false` 关闭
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
