# ACP 工作台（acpWorkbench）架构与运行机制说明

## 1. 核心定位：嫁接在主系统标准会话之上

`acpWorkbench` 不是一套独立封闭的聊天系统，而是直接**嫁接在宅喵主系统标准会话（`chatList`）之上**的双向协议桥与工作台界面：

- **对上复用主系统基础设施**：复用标准 `chatList`、SQLite 存档库（`archiveDb` / `tb_chat_messages`）、时光机自动快照（`owoTimeMachine`）、Monaco Diff 编辑器审批、两级工具权限（`defaultTools` + `toolAccessMode` / `allowUseTools`）以及原生对话列表与 Markdown 编辑器组件。
- **对下通过双通道连接外部 ACP 代理**（如 `agy acp`、Claude Code、Codex）：
  1. **ACP 通道（`stdio` JSON-RPC，`acpClient.js`）**：发送对话、恢复/新建底层会话、切换模型、接收流式正文/思考/工具调用与权限审批事件。
  2. **MCP 通道（本机 HTTP `/mcp`，`toolBridge.js`）**：按当前会话的 `defaultTools` 向外部代理暴露宅喵工具，并在调用时执行二级运行期权限校验。

## 2. 数据库记录与聊天列表内存的隔离机制

宅喵终端中，**SQLite 数据库（`tb_chat_messages`）与各模型运行期上下文内存是严格隔离的**：

- **数据库本身不直接参与大模型消息发送**：`tb_chat_messages` 仅负责持久化存档、前端历史渲染与 `findHistoryChats` 工具检索。
- **内置 AI 与 ACP 代理各自维护独立上下文内存**：
  - 主系统内置 AI（`subAgents` / `aiAsk`）发送请求时读取的是自身内存中的 `asks` 队列；
  - ACP 代理发送请求时延续的是外部进程按 `acpSessionId` 维护的底层会话上下文。
- **无缝双向切换与上下文续接**：
  - 正因为数据库与模型内存彼此隔离，用户随时可以绕过 ACP 工作台，直接切回主系统标准聊天窗口（或语音对讲机）与内置 AI 对话；
  - 切回主会话后，内置 AI 可通过数据库历史记录与 `findHistoryChats` 工具无缝续接此前的讨论上下文；
  - 当用户再切回 ACP 工作台继续对话时，`backend.js` 的水位检测（`getListWatermarkAfn` / `buildSyncHintStr`）会自动发现期间数据库中的撤回、删除或新增消息，并提示 ACP 代理调用 `findHistoryChats` 核对增量历史，实现双向无损衔接。

## 3. 工具调用来源标识（`callSource`）与带图工具特殊处理

由于同一会话（`listId`）允许用户在「主系统内置 AI」与「ACP 外部代理」之间自由切换，**不能**通过 `chatList.boundApp`（静态归属）或 `!metaData.aiAskInstance`（易掩盖漏传 Bug）来推断当前调用模式，而是通过 `metaData.callSource` 显式区分每次工具调用来源：

- **主系统内置 AI**：`server/tools/aiAsk/aiAsk.coffee` 在 `sysCallRunFns` 中显式传入 `callSource: "system"`。
- **ACP MCP 桥**：`server/apps/acpWorkbench/toolBridge.js` 在 `toolMetaObj` 中显式传入 `callSource: "acpMcp"`（经由 `appCall.js` 代理调用非全局 App 工具时同样原样透传）。

### 带图工具的双模式分流

全系统 5 个带图工具（`captureMainWindow`、`browserScreenshot`、`screenCapture`、`svgEditorScreenshot`、`imageViewerView`）遵循统一契约：

1. **主系统模式（`callSource === "system"`）**：保持原逻辑不变，通过 `metaData.aiAskInstance.addAsk(..., { attachments })` 与 `metaData.onResponse` 将截图插入内置 AI 上下文队列并落库。
2. **ACP 模式（`callSource === "acpMcp"`）**：跳过内置模型的视觉探针与 `addAsk`，直接在工具返回文本末尾追加 `\n[attachid:<附件ID>]`。
3. **带图消息自动接力（`toolBridge.js` + `backend.js`）**：
   - `toolBridge.js` 在 `tools/call` 返回前扫描文本中的 `[attachid:xxx]`，到附件目录读取文件并用魔数校验图片 MIME（PNG / JPEG / GIF / WEBP），通过 `onToolImagesFn` 暂存到后端，而 MCP 响应本身仅返回纯文本（避免外部代理对 MCP 二进制图片做磁盘卸载导致死循环）；
   - 当同批并发工具全部完成并落库后，`backend.js` 主动发送 `session/cancel` 切断当前轮，随即构造一条带标准 `image` 内容块的模拟用户消息（`group: "user"`，同时挂入当前 `procId` 大折叠组与对应工具的 `toolCallGroupId` 小折叠组写入数据库并推给前端），直接通过 `session/prompt` 将原图送入模型视觉完成续接回复。

## 4. Token 统计口径归一化说明

- 宅喵主系统（`ChatItem.js` / `aiAsk`）统一采用 **包含式口径**：`promptTokens` 为总输入（含缓存），`cachedTokens <= promptTokens`，`实际消耗 = totalTokens - cachedTokens`，`缓存命中率 = cachedTokens / promptTokens`。
- 部分 ACP 代理（如 `agy acp`）返回 **分离式口径**（`inputTokens` 不含 `cachedReadTokens`，满足 `inputTokens + cachedReadTokens + outputTokens === totalTokens`）。
- `backend.js` 的 `normalizeUsageObj` 会自动识别分离式口径并将其归一化为总输入 `promptTokens`，同时区分流式单次窗口水位（`usage_update.used`）与轮末累计用量，避免 `缓存命中率` 溢出或底栏上下文水位误跳变。

## 5. 核心模块一览

- `backend.js`：多实例运行态调度（`runtimeMap`）、建连与会话恢复状态机、流式节流、数据库落库、时光机快照与水位同步。
- `acpClient.js`：外部 ACP 子进程生命周期管理与 `stdio` JSON-RPC 帧收发。
- `toolBridge.js`：本地 MCP HTTP 桥接服务、Joi 转 JSON Schema 清洗、两级工具权限校验与图片附件多模态封包。
- `configStore.js`：基于 `comData.appStates.acpWorkbench` 的全局与会话实例配置持久化。
- `frontend.js` / `acpWorkbenchData.js` / `frontendModules/`：前端闭包裹层与主系统 `ChatList`、`ChatInputEditor` 复用集成。
