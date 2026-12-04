import fs from "fs-extra"
import pathLib from "path"
import yaml from "js-yaml"
import comData from "../../comData/comData.js"
import archiveDb from "../../db/archiveDb.js"
import chats from "../../ioServer/ioApis/chat/chats.js"
import ioServer from "../../ioServer/ioServer.js"
import options from "../../config/options.js"
import subAgents from "../../tools/aiAsk/subAgents.js"
import createAgent from "../../tools/aiAsk/sysCall/createAgent.js"
import idTool from "../../tools/idTool.js"
import tempPath from "../../tools/tempPath.js"
import workDirTool from "../../tools/workDirTool.js"
import projectManager from "../../managers/projectManager.js"
import timeMachineEngine from "../owoTimeMachine/timeMachineEngine.js"
import configStore from "./configStore.js"
import toolBridge from "./toolBridge.js"
import acpClient from "./acpClient.js"

const runtimeMap = new Map()
const STREAM_THROTTLE_MS_NUM = 150
const IMAGE_RELAY_SETTLE_MS_NUM = 180

const extractModelsArr = (sessionResObj) => {
  const modelsField = sessionResObj?.models
  if (!modelsField || typeof modelsField !== "object") {
    return []
  }
  const rawArr = Array.isArray(modelsField.availableModels) ? modelsField.availableModels : []
  return rawArr.map((itemObj) => ({
    id: String(itemObj.modelId || itemObj.id || ""),
    name: String(itemObj.name || itemObj.modelId || itemObj.id || ""),
    description: String(itemObj.description || "")
  })).filter((itemObj) => itemObj.id)
}

const detectImageMimeStr = (bufObj) => {
  if (!bufObj || bufObj.length < 4) {
    return "image/png"
  }
  if (bufObj[0] === 0xff && bufObj[1] === 0xd8 && bufObj[2] === 0xff) {
    return "image/jpeg"
  }
  if (bufObj[0] === 0x89 && bufObj[1] === 0x50 && bufObj[2] === 0x4e && bufObj[3] === 0x47) {
    return "image/png"
  }
  if (bufObj[0] === 0x47 && bufObj[1] === 0x49 && bufObj[2] === 0x46) {
    return "image/gif"
  }
  if (
    bufObj.length >= 12
    && bufObj[0] === 0x52 && bufObj[1] === 0x49 && bufObj[2] === 0x46 && bufObj[3] === 0x46
    && bufObj[8] === 0x57 && bufObj[9] === 0x45 && bufObj[10] === 0x42 && bufObj[11] === 0x50
  ) {
    return "image/webp"
  }
  return "image/png"
}

const normalizeUsageObj = (rawObj) => {
  if (!rawObj || typeof rawObj !== "object") {
    return {}
  }
  const usageInnerObj = rawObj.usage && typeof rawObj.usage === "object"
    ? rawObj.usage
    : (rawObj._meta?.usage && typeof rawObj._meta.usage === "object" ? rawObj._meta.usage : rawObj)
  const rawInputTokensNum = Number(
    usageInnerObj.promptTokens
    ?? usageInnerObj.inputTokens
    ?? usageInnerObj.input_tokens
    ?? 0
  ) || 0
  const cachedTokensNum = Number(
    usageInnerObj.cachedTokens
    ?? usageInnerObj.cachedReadTokens
    ?? usageInnerObj.cached_tokens
    ?? usageInnerObj.cacheReadInputTokens
    ?? usageInnerObj.prompt_tokens_details?.cached_tokens
    ?? 0
  ) || 0
  const completionTokensNum = Number(
    usageInnerObj.completionTokens
    ?? usageInnerObj.outputTokens
    ?? usageInnerObj.output_tokens
    ?? 0
  ) || 0
  const rawTotalTokensNum = Number(
    usageInnerObj.totalTokens
    ?? usageInnerObj.total_tokens
    ?? 0
  ) || 0
  // 统一归一化为包含缓存的总输入 promptTokens（兼容 ACP/Anthropic 分离式与 OpenAI 包含式口径）
  const isExclusiveInputBool = cachedTokensNum > 0 && (
    (rawTotalTokensNum > 0 && Math.abs((rawInputTokensNum + cachedTokensNum + completionTokensNum) - rawTotalTokensNum) <= 2)
    || (rawTotalTokensNum === 0 && (usageInnerObj.cachedReadTokens !== undefined || usageInnerObj.cacheReadInputTokens !== undefined))
    || rawInputTokensNum < cachedTokensNum
  )
  const promptTokensNum = isExclusiveInputBool
    ? (rawInputTokensNum + cachedTokensNum)
    : rawInputTokensNum
  const totalTokensNum = rawTotalTokensNum > 0
    ? rawTotalTokensNum
    : (promptTokensNum + completionTokensNum)
  const explicitContextUsedNum = Number(rawObj.used ?? usageInnerObj.used ?? 0) || 0
  const contextSizeNum = Number(rawObj.size ?? usageInnerObj.size ?? rawObj.contextWindow ?? 0) || 0
  return {
    promptTokens: promptTokensNum,
    cachedTokens: cachedTokensNum,
    completionTokens: completionTokensNum,
    totalTokens: totalTokensNum,
    contextUsed: explicitContextUsedNum,
    contextSize: contextSizeNum
  }
}

const mergeUsageObj = (streamUsageObj, finalResObj) => {
  const baseObj = normalizeUsageObj(streamUsageObj)
  const finalObj = normalizeUsageObj(finalResObj)
  const promptTokensNum = finalObj.promptTokens || baseObj.promptTokens || 0
  const cachedTokensNum = finalObj.cachedTokens || baseObj.cachedTokens || 0
  const completionTokensNum = finalObj.completionTokens || baseObj.completionTokens || 0
  const totalTokensNum = finalObj.totalTokens || baseObj.totalTokens || (promptTokensNum + completionTokensNum)
  return {
    promptTokens: promptTokensNum,
    cachedTokens: cachedTokensNum,
    completionTokens: completionTokensNum,
    totalTokens: totalTokensNum,
    contextUsed: finalObj.contextUsed || baseObj.contextUsed || 0,
    contextSize: finalObj.contextSize || baseObj.contextSize || 0
  }
}

const mergeToolCallObj = (prevObj, updateObj, sessionIdStr) => {
  const baseObj = prevObj || {
    toolCallId: String(updateObj.toolCallId || ""),
    sessionId: sessionIdStr,
    toolCallGroupId: "",
    prepareWrittenBool: false,
    doneWrittenBool: false,
    name: "",
    kind: "other",
    title: "",
    status: "pending",
    rawInput: undefined,
    rawOutput: undefined,
    content: [],
    locations: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  }

  return {
    ...baseObj,
    ...(updateObj.name ? { name: String(updateObj.name) } : {}),
    ...(updateObj.kind ? { kind: String(updateObj.kind) } : {}),
    ...(updateObj.title ? { title: String(updateObj.title) } : {}),
    ...(updateObj.status ? { status: String(updateObj.status) } : {}),
    ...(updateObj.rawInput !== undefined && updateObj.rawInput !== null ? { rawInput: updateObj.rawInput } : {}),
    ...(updateObj.rawOutput !== undefined && updateObj.rawOutput !== null ? { rawOutput: updateObj.rawOutput } : {}),
    ...(Array.isArray(updateObj.content) ? { content: updateObj.content } : {}),
    ...(Array.isArray(updateObj.locations) ? { locations: updateObj.locations } : {}),
    updatedAt: Date.now()
  }
}

const formatToolDoneContentStr = (toolObj) => {
  const sectionsArr = []
  const contentArr = Array.isArray(toolObj.content) ? toolObj.content : []

  for (const itemObj of contentArr) {
    if (!itemObj || typeof itemObj !== "object") {
      continue
    }
    if (itemObj.type === "diff") {
      const pathStr = String(itemObj.path || "")
      const diffLinesArr = []
      const oldLinesArr = String(itemObj.oldText || "").split(/\r?\n/)
      const newLinesArr = String(itemObj.newText || "").split(/\r?\n/)
      const maxLenNum = Math.min(Math.max(oldLinesArr.length, newLinesArr.length), 120)
      for (let iNum = 0; iNum < maxLenNum; iNum++) {
        if (oldLinesArr[iNum] === newLinesArr[iNum]) {
          diffLinesArr.push(` ${oldLinesArr[iNum] ?? ""}`)
        } else {
          if (oldLinesArr[iNum] !== undefined) {
            diffLinesArr.push(`-${oldLinesArr[iNum]}`)
          }
          if (newLinesArr[iNum] !== undefined) {
            diffLinesArr.push(`+${newLinesArr[iNum]}`)
          }
        }
      }
      sectionsArr.push(`**文件变更**: \`${pathStr}\`\n\`\`\`diff\n${diffLinesArr.join("\n")}\n\`\`\``)
    } else if (itemObj.content?.type === "text" && itemObj.content.text) {
      sectionsArr.push(String(itemObj.content.text))
    } else if (itemObj.type === "text" && itemObj.text) {
      sectionsArr.push(String(itemObj.text))
    }
  }

  if (sectionsArr.length === 0 && toolObj.rawOutput !== undefined && toolObj.rawOutput !== null) {
    if (typeof toolObj.rawOutput === "string") {
      sectionsArr.push(toolObj.rawOutput)
    } else {
      try {
        sectionsArr.push(`\`\`\`json\n${JSON.stringify(toolObj.rawOutput, null, 2)}\n\`\`\``)
      } catch (err) {
        sectionsArr.push(String(toolObj.rawOutput))
      }
    }
  }

  const locationsArr = Array.isArray(toolObj.locations) ? toolObj.locations : []
  if (locationsArr.length > 0) {
    const locLinesArr = locationsArr
      .filter((locObj) => locObj?.path)
      .map((locObj) => `- \`${locObj.path}${locObj.line ? `:${locObj.line}` : ""}\``)
    if (locLinesArr.length > 0) {
      sectionsArr.push(`**关联位置**:\n${locLinesArr.join("\n")}`)
    }
  }

  if (sectionsArr.length === 0) {
    return toolObj.status === "failed"
      ? `工具 ${toolObj.name || toolObj.title || toolObj.toolCallId} 执行失败`
      : `工具 ${toolObj.name || toolObj.title || toolObj.toolCallId} 执行完成`
  }

  return sectionsArr.join("\n\n")
}

const getListWatermarkAfn = async (listIdNum, prevLastMsgIdNum = 0) => {
  if (!archiveDb.tb_chat_messages) {
    return {
      count: 0,
      maxId: 0,
      prevExists: false
    }
  }
  const [countNum, latestRowObj, prevRowObj] = await Promise.all([
    archiveDb.tb_chat_messages.count({
      where: {
        chatListId: listIdNum
      }
    }),
    archiveDb.tb_chat_messages.findOne({
      where: {
        chatListId: listIdNum
      },
      order: [["id", "DESC"]],
      attributes: ["id"],
      raw: true
    }),
    prevLastMsgIdNum > 0
      ? archiveDb.tb_chat_messages.findOne({
          where: {
            id: prevLastMsgIdNum,
            chatListId: listIdNum
          },
          attributes: ["id"],
          raw: true
        })
      : Promise.resolve(null)
  ])
  return {
    count: Number(countNum) || 0,
    maxId: Number(latestRowObj?.id) || 0,
    prevExists: Boolean(prevRowObj)
  }
}

const buildSyncHintStr = (listIdNum, instCfgObj, watermarkObj) => {
  const prevIdNum = Number(instCfgObj?.lastMsgId || 0)
  const prevCountNum = Number(instCfgObj?.lastMsgCount || 0)
  if (prevIdNum <= 0) {
    return ""
  }
  if (watermarkObj.count < prevCountNum || !watermarkObj.prevExists) {
    return `[系统提示：该会话的历史记录在外部发生了撤回或删除变更，请先调用 findHistoryChats 查询 chatListId=${listIdNum} 的最新记录核对上下文后再继续回复。]`
  }
  if (watermarkObj.maxId > prevIdNum) {
    return `[系统提示：期间用户在标准聊天窗口中产生了新对话记录，请先调用 findHistoryChats 查询 chatListId=${listIdNum} 且 id > ${prevIdNum} 的最新消息以衔接上下文。]`
  }
  return ""
}

const resolveAttachmentFilePathStr = (attachObj) => {
  const mediaDirStr = tempPath.get("attachment")
  const rawUrlStr = String(attachObj?.url || "")
  if (!rawUrlStr) {
    return ""
  }
  if (rawUrlStr.startsWith("/attachment/")) {
    return pathLib.join(mediaDirStr, pathLib.basename(rawUrlStr))
  }
  if (rawUrlStr.startsWith("/")) {
    return rawUrlStr
  }
  return pathLib.resolve(mediaDirStr, rawUrlStr)
}

const isImageAttachmentBool = (attachObj) => (
  attachObj?.type === "image"
  || /\.(jpg|jpeg|png|gif|webp)$/i.test(String(attachObj?.url || attachObj?.id || ""))
)

const buildPromptContentBlocksAfn = async ({ textStr, attachmentsArr, systemPromptStr, canSendImageBool }) => {
  const blocksArr = []
  if (systemPromptStr) {
    blocksArr.push({
      type: "text",
      text: systemPromptStr
    })
  }

  const safeAttachmentsArr = Array.isArray(attachmentsArr) ? attachmentsArr : []
  const bodyStr = String(textStr || "")

  if (safeAttachmentsArr.length === 0) {
    if (bodyStr) {
      blocksArr.push({
        type: "text",
        text: bodyStr
      })
    }
    return blocksArr
  }

  const appendAttachmentBlockAfn = async (attachObj, attachIdStr) => {
    const filePathStr = resolveAttachmentFilePathStr(attachObj)
    if (!filePathStr || !(await fs.pathExists(filePathStr))) {
      blocksArr.push({
        type: "text",
        text: `[附件遗失:${attachIdStr}]`
      })
      return
    }
    if (isImageAttachmentBool(attachObj) && canSendImageBool) {
      try {
        const bufObj = await fs.readFile(filePathStr)
        blocksArr.push({
          type: "image",
          mimeType: detectImageMimeStr(bufObj),
          data: bufObj.toString("base64")
        })
      } catch (err) {
        console.error("[acpWorkbench/backend] 读取图片附件失败:", err)
        blocksArr.push({
          type: "text",
          text: `[附件读取失败:${attachIdStr} 路径:${filePathStr}]`
        })
      }
      return
    }
    blocksArr.push({
      type: "text",
      text: `[附件文件:${attachIdStr} 本地路径:${filePathStr}]`
    })
  }

  const usedIdsSet = new Set()
  const tagRegex = /\[attachid:([^\]]+)\]/g
  let lastIdxNum = 0
  let matchArr = null

  while ((matchArr = tagRegex.exec(bodyStr)) !== null) {
    if (matchArr.index > lastIdxNum) {
      const segStr = bodyStr.slice(lastIdxNum, matchArr.index)
      if (segStr) {
        blocksArr.push({
          type: "text",
          text: segStr
        })
      }
    }
    const attachIdStr = matchArr[1]
    const matchedAttachObj = safeAttachmentsArr.find(
      (itemObj) => itemObj.id === attachIdStr || itemObj.id === attachIdStr.split(".")[0]
    )
    if (matchedAttachObj) {
      usedIdsSet.add(matchedAttachObj.id)
      usedIdsSet.add(attachIdStr)
      await appendAttachmentBlockAfn(matchedAttachObj, attachIdStr)
    } else {
      blocksArr.push({
        type: "text",
        text: matchArr[0]
      })
    }
    lastIdxNum = tagRegex.lastIndex
  }

  if (lastIdxNum < bodyStr.length) {
    const tailStr = bodyStr.slice(lastIdxNum)
    if (tailStr) {
      blocksArr.push({
        type: "text",
        text: tailStr
      })
    }
  }

  for (const attachObj of safeAttachmentsArr) {
    if (!attachObj?.id || usedIdsSet.has(attachObj.id) || usedIdsSet.has(String(attachObj.id).split(".")[0])) {
      continue
    }
    await appendAttachmentBlockAfn(attachObj, attachObj.id)
  }

  if (blocksArr.length === 0) {
    blocksArr.push({
      type: "text",
      text: bodyStr || "（附件消息）"
    })
  }

  return blocksArr
}

const appendLog = (runtimeObj, textStr) => {
  runtimeObj.logsArr.push({
    ts: Date.now(),
    text: String(textStr || "")
  })
  if (runtimeObj.logsArr.length > 80) {
    runtimeObj.logsArr.splice(0, runtimeObj.logsArr.length - 80)
  }
}

const isOwoMcpToolLabelBool = (labelStr, exposedIdsArr) => {
  const trimmedStr = String(labelStr || "").trim()
  if (!trimmedStr) {
    return false
  }
  return exposedIdsArr.some((toolIdStr) => {
    const escapedIdStr = toolIdStr.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    const patternRegex = new RegExp(
      `^(?:(?:call|use|invoke|run)\\s+)?(?:mcp_{1,2}owo_workbench_{1,2}|owo_workbench[:/.])${escapedIdStr}(?:\\s*\\([^)]*\\))?$`,
      "i"
    )
    return patternRegex.test(trimmedStr)
  })
}

const isOwoWorkbenchMcpPermissionBool = (runtimeObj, toolCallObj) => {
  if (!toolCallObj || typeof toolCallObj !== "object") {
    return false
  }
  const callIdStr = String(toolCallObj.toolCallId || "")
  if (callIdStr.startsWith("interaction_")) {
    return false
  }
  const exposedIdsArr = runtimeObj.mcpObj ? runtimeObj.mcpObj.getExposedToolIdsArr() : []
  if (exposedIdsArr.length === 0) {
    return false
  }
  const prevToolObj = callIdStr ? runtimeObj.toolCallsMap.get(callIdStr) : null
  const candidateLabelsArr = [
    toolCallObj.name,
    toolCallObj.title,
    prevToolObj?.name,
    prevToolObj?.title
  ]
  return candidateLabelsArr.some((labelVal) => isOwoMcpToolLabelBool(labelVal, exposedIdsArr))
}

const isAcpChatListBool = (listObj, instancesMapObj) => (
  Boolean(
    listObj
    && Number(listObj.id) > 0
    && (listObj.boundApp?.appType === "acpWorkbench" || Boolean(instancesMapObj[String(listObj.id)]))
  )
)

const listAcpSessionsAfn = async () => {
  const chatListsArr = comData.data?.get?.()?.chatLists || []
  const instancesMapObj = configStore.getAllInstancesObj()
  const acpListsArr = chatListsArr.filter((listObj) => isAcpChatListBool(listObj, instancesMapObj))

  const sessionsArr = await Promise.all(acpListsArr.map(async (listObj) => {
    const listIdNum = Number(listObj.id)
    const instObj = instancesMapObj[String(listIdNum)] || null
    let messageCountNum = 0
    let latestMsgTsNum = 0

    if (archiveDb.tb_chat_messages) {
      try {
        const [countNum, latestRowObj] = await Promise.all([
          archiveDb.tb_chat_messages.count({
            where: {
              chatListId: listIdNum
            }
          }),
          archiveDb.tb_chat_messages.findOne({
            where: {
              chatListId: listIdNum
            },
            order: [["id", "DESC"]],
            attributes: ["timestamp"],
            raw: true
          })
        ])
        messageCountNum = Number(countNum) || 0
        latestMsgTsNum = Number(latestRowObj?.timestamp) || 0
      } catch (err) {
        console.error(`[acpWorkbench/backend] 统计会话 #${listIdNum} 消息数失败:`, err)
      }
    }

    const workDirsArr = Array.isArray(listObj.workDirs) ? listObj.workDirs : []
    const mainWorkDirStr = String(workDirsArr.find((dObj) => dObj?.type === "main")?.path || "")
    const cwdShortStr = mainWorkDirStr ? (mainWorkDirStr.split(/[/\\]/).filter(Boolean).pop() || mainWorkDirStr) : ""
    const updatedAtNum = Math.max(Number(instObj?.updatedAt || 0), latestMsgTsNum)

    return {
      listId: listIdNum,
      name: String(listObj.name || `ACP 工作台 #${listIdNum}`),
      cwd: mainWorkDirStr,
      cwdShort: cwdShortStr,
      acpSessionId: String(instObj?.acpSessionId || ""),
      activeProfileId: String(instObj?.activeProfileId || ""),
      messageCount: messageCountNum,
      updatedAt: updatedAtNum
    }
  }))

  sessionsArr.sort((aObj, bObj) => {
    if (bObj.updatedAt !== aObj.updatedAt) {
      return bObj.updatedAt - aObj.updatedAt
    }
    return bObj.listId - aObj.listId
  })

  return sessionsArr
}

const refreshSessionsAfn = async (runtimeObj) => {
  runtimeObj.sessionsArr = await listAcpSessionsAfn()
  return runtimeObj.sessionsArr
}

const clearBoundChatListStreamAfn = async (listIdNum) => {
  if (!Number.isFinite(listIdNum) || listIdNum <= 0) {
    return
  }
  try {
    await comData.editChatList(listIdNum, (listObj) => {
      listObj.replying = false
      listObj.streamDisplayContent = ""
      listObj.streamChunks = ""
      listObj.streamReasoningChunks = ""
      listObj.procId = null
      if (Array.isArray(listObj.confirmCmds)) {
        listObj.confirmCmds = listObj.confirmCmds.filter((cmdObj) => cmdObj.confirm !== "pending")
      }
    })
  } catch (err) {
    console.error(`[acpWorkbench/backend] 清理会话 #${listIdNum} 临时流式态失败:`, err)
  }
}

const clearImageRelayCancelTimer = (runtimeObj) => {
  if (runtimeObj.imageRelayCancelTimer) {
    clearTimeout(runtimeObj.imageRelayCancelTimer)
    runtimeObj.imageRelayCancelTimer = null
  }
}

const resetRuntimeSessionState = (runtimeObj, nextListIdNum) => {
  runtimeObj.boundListIdNum = nextListIdNum
  runtimeObj.activeSessionIdStr = ""
  runtimeObj.isConnectingBool = false
  runtimeObj.isPromptingBool = false
  runtimeObj.availableModelsArr = []
  runtimeObj.currentModelIdStr = ""
  runtimeObj.contextUsageObj = {
    promptTokens: 0,
    cachedTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    contextUsed: 0,
    contextSize: 0
  }
  runtimeObj.lastContextUsedNum = 0
  runtimeObj.compactionSuspectedBool = false
  runtimeObj.currentProcIdStr = ""
  runtimeObj.lastAssistantUuidStr = ""
  runtimeObj.streamingObj = {
    content: "",
    thought: "",
    usage: {}
  }
  runtimeObj.toolCallsMap.clear()
  runtimeObj.pendingPermissionsArr = []
  runtimeObj.pendingToolImagesArr = []
  runtimeObj.lastToolCallGroupIdStr = ""
  runtimeObj.userCancelledPromptBool = false
  runtimeObj.imageRelayCancellingBool = false
  clearImageRelayCancelTimer(runtimeObj)
  runtimeObj.syncedDefaultToolsJsonStr = ""
}

const buildStatePayloadObj = (runtimeObj) => {
  const globalCfgObj = configStore.getGlobalConfig()
  const instCfgObj = configStore.getInstanceConfig(runtimeObj.boundListIdNum)
  const activeProfileObj = globalCfgObj.profiles.find((pObj) => pObj.id === instCfgObj.activeProfileId) || globalCfgObj.profiles[0]
  const cmdProbeObj = configStore.resolveCommandPath(activeProfileObj?.command || "")
  const mainWorkDirStr = runtimeObj.boundListIdNum > 0 ? (workDirTool.getMainWorkDir(runtimeObj.boundListIdNum) || "") : ""

  return {
    boundListId: runtimeObj.boundListIdNum,
    sessions: Array.isArray(runtimeObj.sessionsArr) ? runtimeObj.sessionsArr : [],
    globalConfig: globalCfgObj,
    builtinSystemPrompt: configStore.buildCoreSystemPromptStr(false),
    builtinSystemPromptNoPersona: configStore.buildCoreSystemPromptStr(true),
    instanceConfig: instCfgObj,
    activeProfile: activeProfileObj,
    commandProbe: cmdProbeObj,
    cwd: mainWorkDirStr,
    mcpEndpointUrl: runtimeObj.mcpObj.getEndpointUrlFn(),
    mcpPort: runtimeObj.mcpObj.getPortNumFn(),
    mcpExposedTools: runtimeObj.mcpObj.getExposedToolIdsArr(),
    syncedDefaultToolsJson: runtimeObj.syncedDefaultToolsJsonStr,
    mcpToolCatalog: runtimeObj.mcpObj.getToolCatalogArr(),
    agentCapabilities: runtimeObj.acpObj.getCapabilitiesFn(),
    status: runtimeObj.statusStr,
    statusMsg: runtimeObj.statusMsgStr,
    isPrompting: runtimeObj.isPromptingBool,
    activeSessionId: runtimeObj.activeSessionIdStr,
    availableModels: runtimeObj.availableModelsArr,
    currentModelId: runtimeObj.currentModelIdStr,
    contextUsage: runtimeObj.contextUsageObj,
    compactionSuspected: runtimeObj.compactionSuspectedBool,
    pendingPermissions: runtimeObj.pendingPermissionsArr,
    logs: runtimeObj.logsArr.slice(-40)
  }
}

const pushState = (runtimeObj) => {
  if (!runtimeObj.io) {
    return
  }
  try {
    runtimeObj.io.emit("app:dispatch", {
      appId: runtimeObj.appIdStr,
      action: "stateUpdated",
      args: buildStatePayloadObj(runtimeObj)
    })
  } catch (err) {
    console.error("[acpWorkbench/backend] 推送状态失败:", err)
  }
}

const pushLightweightUpdate = (runtimeObj) => {
  if (!runtimeObj.io) {
    return
  }
  runtimeObj.io.emit("app:dispatch", {
    appId: runtimeObj.appIdStr,
    action: "streamUpdated",
    args: {
      isPrompting: runtimeObj.isPromptingBool,
      contextUsage: runtimeObj.contextUsageObj,
      compactionSuspected: runtimeObj.compactionSuspectedBool,
      pendingPermissions: runtimeObj.pendingPermissionsArr
    }
  })
}

const syncChatListStreamAfn = async (runtimeObj, immediateBool = false) => {
  if (!Number.isFinite(runtimeObj.boundListIdNum) || runtimeObj.boundListIdNum <= 0) {
    return
  }
  const nowNum = Date.now()
  if (!immediateBool && nowNum - runtimeObj.lastStreamSyncTsNum < STREAM_THROTTLE_MS_NUM) {
    if (!runtimeObj.streamSyncTimer) {
      runtimeObj.streamSyncTimer = setTimeout(() => {
        runtimeObj.streamSyncTimer = null
        syncChatListStreamAfn(runtimeObj, true).catch((err) => {
          console.error("[acpWorkbench/backend] 延迟同步流式状态失败:", err)
        })
      }, STREAM_THROTTLE_MS_NUM)
    }
    return
  }
  if (runtimeObj.streamSyncTimer) {
    clearTimeout(runtimeObj.streamSyncTimer)
    runtimeObj.streamSyncTimer = null
  }
  runtimeObj.lastStreamSyncTsNum = nowNum

  try {
    await comData.editChatList(runtimeObj.boundListIdNum, (listObj) => {
      listObj.replying = runtimeObj.isPromptingBool
      listObj.streamDisplayContent = runtimeObj.streamingObj.content
      listObj.streamChunks = runtimeObj.streamingObj.content
      listObj.streamReasoningChunks = runtimeObj.streamingObj.thought
      listObj.procId = runtimeObj.currentProcIdStr || null
    })
  } catch (err) {
    console.error("[acpWorkbench/backend] 同步 chatList 流式字段失败:", err)
  }
}

const emitDbChatAfn = async (runtimeObj, chatObj) => {
  await chats.add(chatObj, runtimeObj.boundListIdNum)
  if (ioServer.io) {
    ioServer.io.emit("chat", chatObj)
    ioServer.io.emit("chat:push", { listId: runtimeObj.boundListIdNum })
  }
}

const enqueueDbWriteAfn = (runtimeObj, taskAfn) => {
  runtimeObj.dbWriteChain = runtimeObj.dbWriteChain
    .then(taskAfn)
    .catch((err) => {
      console.error("[acpWorkbench/backend] 串行落库任务异常:", err)
    })
  return runtimeObj.dbWriteChain
}

const scheduleImageRelayCancelIfReady = (runtimeObj) => {
  clearImageRelayCancelTimer(runtimeObj)
  const hasActiveToolBool = [...runtimeObj.toolCallsMap.values()].some(
    (itemObj) => itemObj.status !== "completed" && itemObj.status !== "failed"
  )
  const inFlightNum = runtimeObj.mcpObj ? runtimeObj.mcpObj.getInFlightToolCallsNumFn() : 0
  if (
    !runtimeObj.isPromptingBool
    || runtimeObj.pendingToolImagesArr.length === 0
    || runtimeObj.imageRelayCancellingBool
    || runtimeObj.userCancelledPromptBool
    || !runtimeObj.activeSessionIdStr
    || hasActiveToolBool
    || inFlightNum > 0
  ) {
    return
  }

  runtimeObj.imageRelayCancelTimer = setTimeout(() => {
    runtimeObj.imageRelayCancelTimer = null
    const stillActiveToolBool = [...runtimeObj.toolCallsMap.values()].some(
      (itemObj) => itemObj.status !== "completed" && itemObj.status !== "failed"
    )
    const stillInFlightNum = runtimeObj.mcpObj ? runtimeObj.mcpObj.getInFlightToolCallsNumFn() : 0
    if (
      !runtimeObj.isPromptingBool
      || runtimeObj.pendingToolImagesArr.length === 0
      || runtimeObj.imageRelayCancellingBool
      || runtimeObj.userCancelledPromptBool
      || !runtimeObj.activeSessionIdStr
      || stillActiveToolBool
      || stillInFlightNum > 0
    ) {
      return
    }
    runtimeObj.imageRelayCancellingBool = true
    enqueueDbWriteAfn(runtimeObj, async () => {
      if (!runtimeObj.activeSessionIdStr || runtimeObj.userCancelledPromptBool || !runtimeObj.imageRelayCancellingBool) {
        return
      }
      appendLog(runtimeObj, "[ACP] 本批工具已全部落库，主动中止当前轮并自动补发带图消息")
      runtimeObj.acpObj.cancelSession(runtimeObj.activeSessionIdStr)
    })
  }, IMAGE_RELAY_SETTLE_MS_NUM)
}

const flushStreamingAssistantAfn = async (runtimeObj, explicitUsageObj = null) => {
  const contentStr = String(runtimeObj.streamingObj.content || "")
  const thoughtStr = String(runtimeObj.streamingObj.thought || "")
  const usageObj = explicitUsageObj || runtimeObj.streamingObj.usage || {}

  if (!contentStr && !thoughtStr) {
    return null
  }

  runtimeObj.streamingObj = {
    content: "",
    thought: "",
    usage: {}
  }

  const globalCfgObj = configStore.getGlobalConfig()
  const instCfgObj = configStore.getInstanceConfig(runtimeObj.boundListIdNum)
  const activeProfileObj = globalCfgObj.profiles.find((pObj) => pObj.id === instCfgObj.activeProfileId) || globalCfgObj.profiles[0]
  const agentDisplayNameStr = activeProfileObj?.name || "ACP 代理"

  const msgUuidStr = idTool.get("ask")
  const nowNum = Date.now()
  const chatObj = {
    uuid: msgUuidStr,
    content: contentStr,
    reasoning: thoughtStr || null,
    name: agentDisplayNameStr,
    group: "agent",
    timestamp: nowNum,
    chatListId: runtimeObj.boundListIdNum,
    procId: runtimeObj.currentProcIdStr || null,
    ask: {
      id: msgUuidStr,
      user: agentDisplayNameStr,
      role: "assistant",
      group: "agent",
      isSystem: 0,
      ignore: 0,
      timestamp: nowNum,
      time: new Date(nowNum).toISOString(),
      content: {
        content: contentStr
      },
      rawContent: contentStr,
      reasoning: thoughtStr,
      promptTokens: Number(usageObj.promptTokens || 0) || 0,
      cachedTokens: Number(usageObj.cachedTokens || 0) || 0,
      completionTokens: Number(usageObj.completionTokens || 0) || 0,
      totalTokens: Number(usageObj.totalTokens || 0) || 0,
      listId: runtimeObj.boundListIdNum,
      ext: {
        acpSessionId: runtimeObj.activeSessionIdStr,
        acpModelId: runtimeObj.currentModelIdStr
      }
    }
  }

  await emitDbChatAfn(runtimeObj, chatObj)
  runtimeObj.lastAssistantUuidStr = msgUuidStr
  await syncChatListStreamAfn(runtimeObj, true)
  return msgUuidStr
}

const patchLastAssistantUsageAfn = async (runtimeObj, usageObj) => {
  if (!runtimeObj.lastAssistantUuidStr || !archiveDb.tb_chat_messages) {
    return
  }
  const totalNum = Number(usageObj?.totalTokens || 0)
  const promptNum = Number(usageObj?.promptTokens || 0)
  if (totalNum <= 0 && promptNum <= 0) {
    return
  }
  try {
    const rowObj = await archiveDb.tb_chat_messages.findOne({
      where: {
        uuid: runtimeObj.lastAssistantUuidStr
      }
    })
    if (!rowObj) {
      return
    }
    const nextAskObj = {
      ...(rowObj.ask && typeof rowObj.ask === "object" ? rowObj.ask : {}),
      promptTokens: promptNum,
      cachedTokens: Number(usageObj.cachedTokens || 0) || 0,
      completionTokens: Number(usageObj.completionTokens || 0) || 0,
      totalTokens: totalNum
    }
    await rowObj.update({
      ask: nextAskObj
    })
    if (ioServer.io) {
      ioServer.io.emit("chat:refresh", { listId: runtimeObj.boundListIdNum })
    }
  } catch (err) {
    console.error("[acpWorkbench/backend] 回填终态 Token 用量失败:", err)
  }
}

const writeToolPrepareAfn = async (runtimeObj, toolObj) => {
  const toolNameStr = toolObj.name || toolObj.title || toolObj.toolCallId
  const sysCallObj = {
    id: toolNameStr,
    name: toolNameStr,
    call_id: toolObj.toolCallId,
    type: "function_call",
    arguments: toolObj.rawInput !== undefined ? toolObj.rawInput : {}
  }
  let yamlArgsStr = ""
  try {
    yamlArgsStr = yaml.dump([sysCallObj])
  } catch (err) {
    yamlArgsStr = JSON.stringify([sysCallObj], null, 2)
  }
  const msgUuidStr = idTool.get("ask")
  const nowNum = Date.now()
  const prepareChatObj = {
    uuid: msgUuidStr,
    content: `准备调用函数，本消息不被发送\n\`\`\`\n${yamlArgsStr}\`\`\``.trim(),
    name: "系统通讯中枢",
    group: "tip",
    timestamp: nowNum,
    chatListId: runtimeObj.boundListIdNum,
    procId: runtimeObj.currentProcIdStr || null,
    ask: {
      id: msgUuidStr,
      user: "系统通讯中枢",
      role: "user",
      group: "tip",
      isSystem: 1,
      ignore: 1,
      title: `准备调用 ${toolNameStr}`,
      timestamp: nowNum,
      time: new Date(nowNum).toISOString(),
      toolCallGroupId: toolObj.toolCallGroupId,
      toolCallStage: "prepare",
      sysCalls: [sysCallObj],
      listId: runtimeObj.boundListIdNum
    }
  }
  await emitDbChatAfn(runtimeObj, prepareChatObj)
}

const writeToolDoneAfn = async (runtimeObj, toolObj) => {
  const toolNameStr = toolObj.name || toolObj.title || toolObj.toolCallId
  const outputStr = formatToolDoneContentStr(toolObj)
  const durationNum = Math.max(1, Number(toolObj.updatedAt || Date.now()) - Number(toolObj.createdAt || Date.now()))
  const successBool = toolObj.status !== "failed"
  const msgUuidStr = idTool.get("ask")
  const nowNum = Date.now()

  const doneChatObj = {
    uuid: msgUuidStr,
    content: outputStr,
    name: "系统通讯中枢",
    group: "tip",
    timestamp: nowNum,
    chatListId: runtimeObj.boundListIdNum,
    procId: runtimeObj.currentProcIdStr || null,
    ask: {
      id: msgUuidStr,
      user: "系统通讯中枢",
      role: "tool",
      group: "tip",
      isSystem: 1,
      ignore: 1,
      name: toolNameStr,
      tool_call_id: toolObj.toolCallId,
      title: `${toolNameStr} ${successBool ? "执行完成" : "执行失败"}`,
      timestamp: nowNum,
      time: new Date(nowNum).toISOString(),
      toolCallGroupId: toolObj.toolCallGroupId,
      toolCallStage: "done",
      toolCallDuration: durationNum,
      toolCallSuccess: successBool,
      sysReturns: [
        {
          type: "function_call_output",
          call_id: toolObj.toolCallId,
          id: toolNameStr,
          name: toolNameStr,
          output: outputStr,
          error: !successBool
        }
      ],
      listId: runtimeObj.boundListIdNum
    }
  }
  await emitDbChatAfn(runtimeObj, doneChatObj)
}

const createAcpChatListAfn = async (app, customNameStr = "") => {
  // 与 QQ 机器人同款：通过主系统 createAgent.fn 创建标准正数 ID chatList（不传 isBotAgent）
  let derivedModelIdStr = ""
  if (!subAgents.get(0)?.aiConfig) {
    const aiListArr = await options.get("ai_aiList")
    const firstEnabledObj = Array.isArray(aiListArr) ? aiListArr.find((mObj) => mObj?.switch) : null
    if (firstEnabledObj?.id) {
      derivedModelIdStr = firstEnabledObj.id
    }
  }

  const defaultToolsArr = [...configStore.DEFAULT_ENABLED_MCP_TOOLS_ARR]
  const trimmedNameStr = String(customNameStr || "").trim()
  const createResObj = await createAgent.fn.call(
    createAgent,
    {
      name: trimmedNameStr || "[ACP专用] ACP 工作台",
      prompt: "你是通过宅喵 ACP 工作台创建的专用协同会话。如果管理员切换到标准聊天继续对话且发现上下文衔接不上，请优先调用 findHistoryChats 查询本会话历史记录。",
      noAutoOpen: true,
      ...(derivedModelIdStr ? { derivedFromModelId: derivedModelIdStr } : {})
    },
    {
      listId: 0,
      defaultTools: defaultToolsArr,
      allowUseTools: [...defaultToolsArr]
    }
  )

  if (!createResObj?.ok || !createResObj.newListid) {
    throw new Error(createResObj?.msg || "创建 ACP 专用标准会话列表失败")
  }

  const newListIdNum = Number(createResObj.newListid)
  const displayNameStr = trimmedNameStr || `[ACP专用] ACP 工作台 #${newListIdNum}`

  await comData.editChatList(newListIdNum, (listObj) => {
    listObj.name = displayNameStr
    listObj.boundApp = {
      appType: "acpWorkbench",
      appId: app.id,
      lockDelete: true
    }
  })

  const agentInstObj = subAgents.get(newListIdNum)
  if (agentInstObj) {
    agentInstObj.name = displayNameStr
    if (agentInstObj.aiConfig) {
      agentInstObj.aiConfig.name = displayNameStr
    }
  }

  await configStore.saveInstanceConfigAfn(newListIdNum, {
    appId: app.id
  })

  app.data.listId = newListIdNum
  projectManager.markDirty()
  return newListIdNum
}

export default {
  async init(app, appManagerObj) {
    try {
      // 启动绝不自动新建会话：优先恢复 app.data.listId；否则默认加载最新一条已有 ACP 会话；若尚无任何 ACP 会话则保持空态 (0)
      const sessionsArr = await listAcpSessionsAfn()
      const existingIdNum = Number(app.data?.listId)
      const matchedExistingObj = Number.isFinite(existingIdNum) && existingIdNum > 0
        ? sessionsArr.find((sessObj) => sessObj.listId === existingIdNum)
        : null
      const boundListIdNum = matchedExistingObj
        ? matchedExistingObj.listId
        : (sessionsArr.length > 0 ? sessionsArr[0].listId : 0)

      app.data.listId = boundListIdNum
      const instCfgObj = configStore.getInstanceConfig(boundListIdNum)

      const runtimeObj = {
        appIdStr: app.id,
        boundListIdNum,
        sessionsArr,
        io: appManagerObj.io,
        appManagerObj,
        mcpObj: null,
        acpObj: null,
        statusStr: "disconnected",
        statusMsgStr: "未连接 ACP 代理",
        isConnectingBool: false,
        isPromptingBool: false,
        activeSessionIdStr: "",
        syncedDefaultToolsJsonStr: "",
        availableModelsArr: [],
        currentModelIdStr: "",
        contextUsageObj: {
          promptTokens: 0,
          cachedTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          contextUsed: 0,
          contextSize: 0
        },
        lastContextUsedNum: 0,
        compactionSuspectedBool: false,
        currentProcIdStr: "",
        lastAssistantUuidStr: "",
        tcgSeqNum: 0,
        streamingObj: {
          content: "",
          thought: "",
          usage: {}
        },
        toolCallsMap: new Map(),
        pendingPermissionsArr: [],
        pendingToolImagesArr: [],
        lastToolCallGroupIdStr: "",
        userCancelledPromptBool: false,
        imageRelayCancellingBool: false,
        imageRelayCancelTimer: null,
        logsArr: [],
        lastStreamSyncTsNum: 0,
        streamSyncTimer: null,
        dbWriteChain: Promise.resolve()
      }

      const mcpObj = toolBridge.createMcpServer({
        getBoundListIdFn: () => runtimeObj.boundListIdNum,
        appManagerObj,
        onToolActivityFn: (activityObj) => {
          if (activityObj.phase === "start") {
            clearImageRelayCancelTimer(runtimeObj)
          }
          appendLog(
            runtimeObj,
            activityObj.phase === "start"
              ? `[MCP] 收到工具调用: ${activityObj.toolName}`
              : `[MCP] 工具 ${activityObj.toolName} 执行${activityObj.ok ? "完成" : "失败"}`
          )
        },
        onToolImagesFn: ({ toolNameStr, imagesArr }) => {
          if (!runtimeObj.isPromptingBool || runtimeObj.userCancelledPromptBool) {
            return
          }
          for (const imgObj of imagesArr) {
            runtimeObj.pendingToolImagesArr.push({
              toolNameStr,
              attachIdStr: imgObj.attachIdStr,
              mimeTypeStr: imgObj.mimeTypeStr,
              base64Str: imgObj.base64Str
            })
          }
          appendLog(runtimeObj, `[MCP] 已暂存工具 ${toolNameStr} 产出的 ${imagesArr.length} 张图片，待工具结果落库后自动直发模型`)
        }
      })
      await mcpObj.startAfn(instCfgObj.mcpPort)
      runtimeObj.mcpObj = mcpObj

      const acpObj = acpClient.createAcpClient({
        onStatusChangeFn: ({ status, msg }) => {
          runtimeObj.statusStr = status
          runtimeObj.statusMsgStr = msg
          if (status !== "connected") {
            runtimeObj.activeSessionIdStr = ""
            runtimeObj.syncedDefaultToolsJsonStr = ""
          }
          appendLog(runtimeObj, `[ACP] ${msg}`)
          pushState(runtimeObj)
        },
        onStderrFn: (lineStr) => {
          appendLog(runtimeObj, `[stderr] ${lineStr}`)
        },
        onPermissionRequestFn: ({ requestId, params }) => {
          const toolCallObj = params.toolCall || {}
          const optionsArr = Array.isArray(params.options) ? params.options : []
          const globalCfgObj = configStore.getGlobalConfig()

          if (globalCfgObj.autoApproveOwoMcp && isOwoWorkbenchMcpPermissionBool(runtimeObj, toolCallObj)) {
            const allowOptObj = optionsArr.find((optObj) => optObj.kind === "allow_once")
              || optionsArr.find((optObj) => optObj.kind === "allow_always")
            if (allowOptObj?.optionId) {
              const sentBool = runtimeObj.acpObj.respondPermission(requestId, {
                outcome: "selected",
                optionId: String(allowOptObj.optionId)
              })
              if (sentBool) {
                const toolLabelStr = String(toolCallObj.name || toolCallObj.title || toolCallObj.toolCallId || "owo_workbench")
                appendLog(runtimeObj, `[ACP] 已自动放行宅喵 MCP 外壳权限: ${toolLabelStr}（实际权限由宅喵 MCP 桥与 waitConfirm 接管）`)
                return
              }
            }
          }

          runtimeObj.pendingPermissionsArr.push({
            requestId,
            sessionId: String(params.sessionId || runtimeObj.activeSessionIdStr || ""),
            toolCall: toolCallObj,
            options: optionsArr,
            createdAt: Date.now()
          })
          pushLightweightUpdate(runtimeObj)
        },
        onSessionUpdateFn: (paramsObj) => {
          const updateObj = paramsObj?.update || {}
          const updateTypeStr = String(updateObj.sessionUpdate || "")
          const sessionIdStr = String(paramsObj?.sessionId || runtimeObj.activeSessionIdStr || "")

          if (updateTypeStr === "agent_message_chunk") {
            const chunkTextStr = updateObj.content?.type === "text" ? String(updateObj.content.text || "") : ""
            if (chunkTextStr) {
              runtimeObj.streamingObj.content += chunkTextStr
              syncChatListStreamAfn(runtimeObj, false).catch((err) => {
                console.error("[acpWorkbench/backend] 同步流式正文失败:", err)
              })
            }
            return
          }

          if (updateTypeStr === "agent_thought_chunk") {
            const thoughtTextStr = updateObj.content?.type === "text" ? String(updateObj.content.text || "") : ""
            if (thoughtTextStr) {
              runtimeObj.streamingObj.thought += thoughtTextStr
              syncChatListStreamAfn(runtimeObj, false).catch((err) => {
                console.error("[acpWorkbench/backend] 同步流式思考失败:", err)
              })
            }
            return
          }

          if (updateTypeStr === "usage_update") {
            const normUsageObj = normalizeUsageObj(updateObj)
            const curUsedNum = normUsageObj.contextUsed || normUsageObj.promptTokens || 0
            const mergedContextSizeNum = normUsageObj.contextSize > 0
              ? normUsageObj.contextSize
              : runtimeObj.contextUsageObj.contextSize
            const nextStreamUsageObj = {
              ...normUsageObj,
              contextUsed: curUsedNum,
              contextSize: mergedContextSizeNum
            }
            runtimeObj.streamingObj.usage = nextStreamUsageObj
            runtimeObj.contextUsageObj = {
              ...runtimeObj.contextUsageObj,
              ...nextStreamUsageObj
            }
            if (runtimeObj.lastContextUsedNum >= 10000 && curUsedNum > 0 && curUsedNum < runtimeObj.lastContextUsedNum * 0.65) {
              runtimeObj.compactionSuspectedBool = true
              appendLog(runtimeObj, `[ACP] 检测到上下文 Token 由 ${runtimeObj.lastContextUsedNum} 降至 ${curUsedNum}，疑似已自动压缩，可按需补发快捷提示词`)
            }
            if (curUsedNum > 0) {
              runtimeObj.lastContextUsedNum = curUsedNum
            }
            pushLightweightUpdate(runtimeObj)
            return
          }

          if (updateTypeStr === "tool_call" || updateTypeStr === "tool_call_update") {
            const callIdStr = String(updateObj.toolCallId || "")
            if (!callIdStr) {
              return
            }
            const mergedObj = mergeToolCallObj(runtimeObj.toolCallsMap.get(callIdStr), updateObj, sessionIdStr)
            if (!mergedObj.toolCallGroupId) {
              mergedObj.toolCallGroupId = `tcg_${Date.now()}_${++runtimeObj.tcgSeqNum}`
            }
            runtimeObj.toolCallsMap.set(callIdStr, mergedObj)

            const shouldWritePrepareBool = !mergedObj.prepareWrittenBool
            const shouldWriteDoneBool = !mergedObj.doneWrittenBool
              && (mergedObj.status === "completed" || mergedObj.status === "failed")

            if (mergedObj.status !== "completed" && mergedObj.status !== "failed") {
              clearImageRelayCancelTimer(runtimeObj)
            }

            if (shouldWritePrepareBool) {
              mergedObj.prepareWrittenBool = true
            }
            if (shouldWriteDoneBool) {
              mergedObj.doneWrittenBool = true
            }

            if (shouldWritePrepareBool || shouldWriteDoneBool) {
              const snapshotToolObj = { ...mergedObj }
              enqueueDbWriteAfn(runtimeObj, async () => {
                if (shouldWritePrepareBool) {
                  await flushStreamingAssistantAfn(runtimeObj)
                  await writeToolPrepareAfn(runtimeObj, snapshotToolObj)
                }
                if (shouldWriteDoneBool) {
                  runtimeObj.lastToolCallGroupIdStr = snapshotToolObj.toolCallGroupId
                  await writeToolDoneAfn(runtimeObj, snapshotToolObj)
                  scheduleImageRelayCancelIfReady(runtimeObj)
                }
              })
            }
          }
        }
      })
      runtimeObj.acpObj = acpObj

      runtimeMap.set(app.id, runtimeObj)
      appendLog(
        runtimeObj,
        boundListIdNum > 0
          ? `[MCP] 服务已启动于 ${mcpObj.getEndpointUrlFn()}（已加载 ACP 会话 #${boundListIdNum}）`
          : `[MCP] 服务已启动于 ${mcpObj.getEndpointUrlFn()}（当前尚无 ACP 会话，可在左侧新建）`
      )
      pushState(runtimeObj)
    } catch (err) {
      console.error("[acpWorkbench/backend] init 失败:", err)
      throw err
    }
  },

  async destroy(app) {
    const runtimeObj = runtimeMap.get(app.id)
    if (!runtimeObj) {
      return
    }
    runtimeMap.delete(app.id)
    if (runtimeObj.streamSyncTimer) {
      clearTimeout(runtimeObj.streamSyncTimer)
      runtimeObj.streamSyncTimer = null
    }
    clearImageRelayCancelTimer(runtimeObj)
    try {
      await runtimeObj.acpObj?.stopAfn()
    } catch (err) {
      console.error("[acpWorkbench/backend] 关闭 ACP 失败:", err)
    }
    try {
      await runtimeObj.mcpObj?.stopAfn()
    } catch (err) {
      console.error("[acpWorkbench/backend] 关闭 MCP 失败:", err)
    }
    // 清理临时流式与未决确认，保留标准 chatList 与数据库历史记录
    await clearBoundChatListStreamAfn(runtimeObj.boundListIdNum)
  },

  async dispatch({ app, action, args, appManager, io }) {
    const runtimeObj = runtimeMap.get(app.id)
    if (!runtimeObj) {
      return {
        ok: false,
        msg: "ACP 工作台实例未初始化"
      }
    }
    if (io) {
      runtimeObj.io = io
    }

    try {
      if (action === "getState") {
        await refreshSessionsAfn(runtimeObj)
        if (runtimeObj.boundListIdNum > 0 && !runtimeObj.sessionsArr.some((sObj) => sObj.listId === runtimeObj.boundListIdNum)) {
          const fallbackObj = runtimeObj.sessionsArr[0] || null
          resetRuntimeSessionState(runtimeObj, fallbackObj ? fallbackObj.listId : 0)
          app.data.listId = runtimeObj.boundListIdNum
        }
        return {
          ok: true,
          msg: "获取状态成功",
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "createSession") {
        if (runtimeObj.isPromptingBool) {
          return {
            ok: false,
            msg: "当前会话正在回复中，请先等待或停止后再新建会话"
          }
        }
        const prevListIdNum = runtimeObj.boundListIdNum
        if (runtimeObj.acpObj.isRunningFn()) {
          await runtimeObj.acpObj.stopAfn()
        }
        await clearBoundChatListStreamAfn(prevListIdNum)

        const newListIdNum = await createAcpChatListAfn(app, args?.name)
        resetRuntimeSessionState(runtimeObj, newListIdNum)
        await refreshSessionsAfn(runtimeObj)
        appendLog(runtimeObj, `[会话] 已新建并切换到 ACP 会话 #${newListIdNum}`)
        pushState(runtimeObj)
        return {
          ok: true,
          msg: `已新建 ACP 会话 #${newListIdNum}`,
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "selectSession") {
        const targetListIdNum = Number(args?.listId)
        if (!Number.isFinite(targetListIdNum) || targetListIdNum <= 0) {
          return {
            ok: false,
            msg: "无效的会话 ID"
          }
        }
        const sessionsArr = await refreshSessionsAfn(runtimeObj)
        const targetSessObj = sessionsArr.find((sObj) => sObj.listId === targetListIdNum)
        if (!targetSessObj) {
          return {
            ok: false,
            msg: `未找到 ACP 会话 #${targetListIdNum}`
          }
        }
        if (targetListIdNum === runtimeObj.boundListIdNum) {
          pushState(runtimeObj)
          return {
            ok: true,
            msg: `当前已位于会话 #${targetListIdNum}`,
            data: buildStatePayloadObj(runtimeObj)
          }
        }
        if (runtimeObj.isPromptingBool) {
          return {
            ok: false,
            msg: "当前会话正在回复中，请先等待或停止后再切换会话"
          }
        }

        const prevListIdNum = runtimeObj.boundListIdNum
        if (runtimeObj.acpObj.isRunningFn()) {
          await runtimeObj.acpObj.stopAfn()
        }
        await clearBoundChatListStreamAfn(prevListIdNum)

        resetRuntimeSessionState(runtimeObj, targetListIdNum)
        app.data.listId = targetListIdNum
        await refreshSessionsAfn(runtimeObj)
        appendLog(runtimeObj, `[会话] 已切换到 ACP 会话 #${targetListIdNum}（${targetSessObj.name}），请手动连接 ACP 代理`)
        pushState(runtimeObj)
        return {
          ok: true,
          msg: `已加载会话「${targetSessObj.name}」`,
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "renameSession") {
        const targetListIdNum = Number(args?.listId)
        const nextNameStr = String(args?.name || "").trim()
        if (!Number.isFinite(targetListIdNum) || targetListIdNum <= 0) {
          return {
            ok: false,
            msg: "无效的会话 ID"
          }
        }
        if (!nextNameStr) {
          return {
            ok: false,
            msg: "会话名称不能为空"
          }
        }
        const sessionsArr = await refreshSessionsAfn(runtimeObj)
        if (!sessionsArr.some((sObj) => sObj.listId === targetListIdNum)) {
          return {
            ok: false,
            msg: `未找到 ACP 会话 #${targetListIdNum}`
          }
        }
        await comData.editChatList(targetListIdNum, (listObj) => {
          listObj.name = nextNameStr
        })
        const agentInstObj = subAgents.get(targetListIdNum)
        if (agentInstObj) {
          agentInstObj.name = nextNameStr
          if (agentInstObj.aiConfig) {
            agentInstObj.aiConfig.name = nextNameStr
          }
        }
        projectManager.markDirty()
        await refreshSessionsAfn(runtimeObj)
        appendLog(runtimeObj, `[会话] 已重命名会话 #${targetListIdNum} 为「${nextNameStr}」`)
        pushState(runtimeObj)
        return {
          ok: true,
          msg: "会话已重命名",
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "deleteSession") {
        const targetListIdNum = Number(args?.listId)
        if (!Number.isFinite(targetListIdNum) || targetListIdNum <= 0) {
          return {
            ok: false,
            msg: "不能删除主会话或无效会话"
          }
        }
        const sessionsArr = await refreshSessionsAfn(runtimeObj)
        const targetSessObj = sessionsArr.find((sObj) => sObj.listId === targetListIdNum)
        if (!targetSessObj) {
          return {
            ok: false,
            msg: `未找到 ACP 会话 #${targetListIdNum}`
          }
        }
        if (targetListIdNum === runtimeObj.boundListIdNum && runtimeObj.isPromptingBool) {
          return {
            ok: false,
            msg: "当前会话正在回复中，请先停止后再删除"
          }
        }

        const isDeletingActiveBool = targetListIdNum === runtimeObj.boundListIdNum
        if (isDeletingActiveBool && runtimeObj.acpObj.isRunningFn()) {
          await runtimeObj.acpObj.stopAfn()
        }

        // 对齐 sessionManager/backend.js 彻底清理会话实体、数据库消息与 ACP 实例配置
        subAgents.remove(targetListIdNum)
        await comData.data.edit((dataObj) => {
          if (Array.isArray(dataObj.chatLists)) {
            dataObj.chatLists = dataObj.chatLists.filter((lObj) => lObj.id !== targetListIdNum)
            if (dataObj.targetChatListId === targetListIdNum) {
              dataObj.targetChatListId = 0
            }
          }
        })
        if (archiveDb.tb_chat_messages) {
          await archiveDb.tb_chat_messages.destroy({
            where: {
              chatListId: targetListIdNum
            }
          })
        }
        await configStore.deleteInstanceConfigAfn(targetListIdNum)
        projectManager.markDirty()

        const remainSessionsArr = await refreshSessionsAfn(runtimeObj)
        if (isDeletingActiveBool) {
          const nextObj = remainSessionsArr[0] || null
          const nextListIdNum = nextObj ? nextObj.listId : 0
          resetRuntimeSessionState(runtimeObj, nextListIdNum)
          app.data.listId = nextListIdNum
        }

        appendLog(runtimeObj, `[会话] 已删除 ACP 会话 #${targetListIdNum}（${targetSessObj.name}）`)
        pushState(runtimeObj)
        return {
          ok: true,
          msg: `已删除会话「${targetSessObj.name}」`,
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "updateConfig") {
        const patchObj = args && typeof args === "object" ? args : {}
        const globalPatchObj = {}
        if (patchObj.profiles !== undefined) {
          globalPatchObj.profiles = patchObj.profiles
        }
        if (patchObj.quickPrompts !== undefined) {
          globalPatchObj.quickPrompts = patchObj.quickPrompts
        }
        if (patchObj.defaultProfileId !== undefined) {
          globalPatchObj.defaultProfileId = patchObj.defaultProfileId
        }
        if (patchObj.extraSystemPrompt !== undefined) {
          globalPatchObj.extraSystemPrompt = String(patchObj.extraSystemPrompt)
        }
        if (patchObj.autoApproveOwoMcp !== undefined) {
          globalPatchObj.autoApproveOwoMcp = Boolean(patchObj.autoApproveOwoMcp)
        }
        if (Object.keys(globalPatchObj).length > 0) {
          await configStore.saveGlobalConfigAfn(globalPatchObj)
        }

        const instPatchObj = {}
        if (patchObj.activeProfileId !== undefined) {
          instPatchObj.activeProfileId = patchObj.activeProfileId
        }
        if (patchObj.mcpPort !== undefined) {
          instPatchObj.mcpPort = patchObj.mcpPort
        }
        if (runtimeObj.boundListIdNum > 0 && Object.keys(instPatchObj).length > 0) {
          await configStore.saveInstanceConfigAfn(runtimeObj.boundListIdNum, instPatchObj)
        }

        await refreshSessionsAfn(runtimeObj)
        pushState(runtimeObj)
        return {
          ok: true,
          msg: "配置已保存",
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "startAgent") {
        if (runtimeObj.boundListIdNum <= 0) {
          return {
            ok: false,
            msg: "请先在左侧选择或新建一个 ACP 会话"
          }
        }
        if (runtimeObj.isConnectingBool) {
          return {
            ok: false,
            msg: "正在连接 ACP 代理，请稍候"
          }
        }
        runtimeObj.isConnectingBool = true
        runtimeObj.activeSessionIdStr = ""
        runtimeObj.syncedDefaultToolsJsonStr = ""

        const globalCfgObj = configStore.getGlobalConfig()
        const instCfgObj = configStore.getInstanceConfig(runtimeObj.boundListIdNum)
        const activeProfileObj = globalCfgObj.profiles.find((pObj) => pObj.id === instCfgObj.activeProfileId) || globalCfgObj.profiles[0]
        const mainWorkDirStr = workDirTool.getMainWorkDir(runtimeObj.boundListIdNum) || ""

        try {
          const initResultObj = await runtimeObj.acpObj.startAfn({
            profileObj: activeProfileObj,
            cwdStr: mainWorkDirStr
          })

          let sessionResObj = null
          if (instCfgObj.acpSessionId) {
            try {
              sessionResObj = await runtimeObj.acpObj.resumeSessionAfn({
                sessionIdStr: instCfgObj.acpSessionId,
                cwdStr: mainWorkDirStr,
                mcpUrlStr: runtimeObj.mcpObj.getEndpointUrlFn()
              })
              appendLog(runtimeObj, `[ACP] 已恢复底层会话: ${instCfgObj.acpSessionId}`)
            } catch (resumeErr) {
              if (!runtimeObj.acpObj.isRunningFn()) {
                throw resumeErr
              }
              appendLog(runtimeObj, `[ACP] 恢复旧会话失败 (${resumeErr.message})，将新建底层会话`)
            }
          }

          if (!sessionResObj) {
            sessionResObj = await runtimeObj.acpObj.newSessionAfn({
              cwdStr: mainWorkDirStr,
              mcpUrlStr: runtimeObj.mcpObj.getEndpointUrlFn()
            })
          }

          if (runtimeMap.get(app.id) !== runtimeObj) {
            await runtimeObj.acpObj.stopAfn()
            return {
              ok: false,
              msg: "ACP 工作台已重载，请重新连接"
            }
          }

          const sessionIdStr = String(sessionResObj?.sessionId || instCfgObj.acpSessionId || "")
          if (!sessionIdStr) {
            throw new Error("ACP 未返回有效会话 ID")
          }

          runtimeObj.activeSessionIdStr = sessionIdStr
          runtimeObj.syncedDefaultToolsJsonStr = JSON.stringify(comData.getChatList(runtimeObj.boundListIdNum).defaultTools)
          runtimeObj.availableModelsArr = extractModelsArr(sessionResObj)
          runtimeObj.currentModelIdStr = String(sessionResObj?.models?.currentModelId || runtimeObj.availableModelsArr[0]?.id || "")
          runtimeObj.toolCallsMap.clear()
          runtimeObj.pendingPermissionsArr = []
          runtimeObj.streamingObj = {
            content: "",
            thought: "",
            usage: {}
          }

          await configStore.saveInstanceConfigAfn(runtimeObj.boundListIdNum, {
            acpSessionId: sessionIdStr
          })

          runtimeObj.statusStr = "connected"
          runtimeObj.statusMsgStr = `已连接 ${initResultObj?.agentInfo?.name || activeProfileObj.name}`
          appendLog(runtimeObj, `[ACP] ${runtimeObj.statusMsgStr}`)
          pushState(runtimeObj)
          return {
            ok: true,
            msg: "ACP 代理已连接",
            data: buildStatePayloadObj(runtimeObj)
          }
        } catch (startErr) {
          console.error("[acpWorkbench/backend] startAgent 失败，执行回滚:", startErr)
          await runtimeObj.acpObj.stopAfn()
          runtimeObj.activeSessionIdStr = ""
          runtimeObj.syncedDefaultToolsJsonStr = ""
          if (runtimeMap.get(app.id) !== runtimeObj) {
            return {
              ok: false,
              msg: "ACP 工作台已重载，请重新连接"
            }
          }
          runtimeObj.statusStr = "error"
          runtimeObj.statusMsgStr = `ACP 连接失败: ${startErr.message}`
          appendLog(runtimeObj, `[ACP] ${runtimeObj.statusMsgStr}`)
          pushState(runtimeObj)
          return {
            ok: false,
            msg: startErr.message
          }
        } finally {
          runtimeObj.isConnectingBool = false
        }
      }

      if (action === "stopAgent") {
        await runtimeObj.acpObj.stopAfn()
        runtimeObj.activeSessionIdStr = ""
        runtimeObj.syncedDefaultToolsJsonStr = ""
        runtimeObj.isPromptingBool = false
        runtimeObj.pendingPermissionsArr = []
        runtimeObj.pendingToolImagesArr = []
        runtimeObj.lastToolCallGroupIdStr = ""
        runtimeObj.userCancelledPromptBool = false
        runtimeObj.imageRelayCancellingBool = false
        clearImageRelayCancelTimer(runtimeObj)
        runtimeObj.streamingObj = {
          content: "",
          thought: "",
          usage: {}
        }
        await syncChatListStreamAfn(runtimeObj, true)
        pushState(runtimeObj)
        return {
          ok: true,
          msg: "已断开 ACP 代理",
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "newSession") {
        if (runtimeObj.boundListIdNum <= 0) {
          return {
            ok: false,
            msg: "请先在左侧选择或新建一个 ACP 会话"
          }
        }
        if (!runtimeObj.acpObj.isRunningFn()) {
          return {
            ok: false,
            msg: "请先启动并连接 ACP 代理"
          }
        }
        const mainWorkDirStr = workDirTool.getMainWorkDir(runtimeObj.boundListIdNum) || ""
        const sessionResObj = await runtimeObj.acpObj.newSessionAfn({
          cwdStr: mainWorkDirStr,
          mcpUrlStr: runtimeObj.mcpObj.getEndpointUrlFn()
        })
        const sessionIdStr = String(sessionResObj?.sessionId || "")
        runtimeObj.activeSessionIdStr = sessionIdStr
        runtimeObj.syncedDefaultToolsJsonStr = JSON.stringify(comData.getChatList(runtimeObj.boundListIdNum).defaultTools)
        runtimeObj.availableModelsArr = extractModelsArr(sessionResObj)
        runtimeObj.currentModelIdStr = String(sessionResObj?.models?.currentModelId || runtimeObj.availableModelsArr[0]?.id || "")
        runtimeObj.toolCallsMap.clear()
        runtimeObj.pendingPermissionsArr = []
        runtimeObj.lastContextUsedNum = 0
        runtimeObj.compactionSuspectedBool = false
        runtimeObj.contextUsageObj = {
          promptTokens: 0,
          cachedTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          contextUsed: 0,
          contextSize: 0
        }

        await configStore.saveInstanceConfigAfn(runtimeObj.boundListIdNum, {
          acpSessionId: sessionIdStr,
          promptInjectedSessionId: "",
          lastMsgId: 0,
          lastMsgCount: 0
        })

        appendLog(runtimeObj, `[ACP] 已重置并新建底层会话: ${sessionIdStr}`)
        pushState(runtimeObj)
        return {
          ok: true,
          msg: "已重置底层 ACP 上下文（当前会话历史仍保留）",
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "setModel") {
        const modelIdStr = String(args?.modelId || "")
        if (runtimeObj.statusStr !== "connected" || !runtimeObj.acpObj.isRunningFn() || !runtimeObj.activeSessionIdStr) {
          return {
            ok: false,
            msg: "当前无活跃 ACP 会话"
          }
        }
        await runtimeObj.acpObj.setModelAfn({
          sessionIdStr: runtimeObj.activeSessionIdStr,
          modelIdStr
        })
        runtimeObj.currentModelIdStr = modelIdStr
        pushState(runtimeObj)
        return {
          ok: true,
          msg: `已切换模型为 ${modelIdStr}`,
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "sendPrompt") {
        if (runtimeObj.boundListIdNum <= 0) {
          return {
            ok: false,
            msg: "请先在左侧选择或新建一个 ACP 会话"
          }
        }
        const textStr = String(args?.text || "").trim()
        const attachmentsArr = Array.isArray(args?.attachments) ? args.attachments : []
        const quotesArr = Array.isArray(args?.quotes) ? args.quotes : []

        if (!textStr && attachmentsArr.length === 0) {
          return {
            ok: false,
            msg: "消息内容与附件不能同时为空"
          }
        }
        if (runtimeObj.statusStr !== "connected" || !runtimeObj.acpObj.isRunningFn()) {
          return {
            ok: false,
            msg: "请先启动并连接 ACP 代理"
          }
        }
        if (runtimeObj.isPromptingBool) {
          return {
            ok: false,
            msg: "上一轮回复仍在进行中"
          }
        }
        if (!runtimeObj.activeSessionIdStr) {
          return {
            ok: false,
            msg: "当前无活跃 ACP 会话，请先连接"
          }
        }

        const listIdNum = runtimeObj.boundListIdNum
        const globalCfgObj = configStore.getGlobalConfig()
        const instCfgObj = configStore.getInstanceConfig(listIdNum)
        const sessionIdStr = runtimeObj.activeSessionIdStr
        const finalSystemPromptStr = configStore.buildFinalSystemPromptStr(globalCfgObj.extraSystemPrompt)
        const shouldInjectSystemPromptBool = instCfgObj.promptInjectedSessionId !== sessionIdStr

        // 1. 水位变化检测（无感衔接主系统撤回或新增对话），并将短附加提示合并到用户消息正文末尾，确保数据库与发送给 ACP 的正文完全一致
        const beforeWatermarkObj = await getListWatermarkAfn(listIdNum, instCfgObj.lastMsgId)
        const syncHintStr = buildSyncHintStr(listIdNum, instCfgObj, beforeWatermarkObj)
        if (syncHintStr) {
          appendLog(runtimeObj, `[ACP] 检测到外部历史变动，已自动附加历史核对提示`)
        }
        const finalUserTextStr = syncHintStr
          ? (textStr ? `${textStr}\n\n${syncHintStr}` : syncHintStr)
          : textStr

        // 2. 时光机自动快照（1:1 对齐主系统 ioApi_chat.js）
        const chatUuidStr = idTool.get("chat")
        const procIdStr = idTool.get("proc")
        let snapshotIdStr = null
        try {
          const mainWorkDirStr = workDirTool.getMainWorkDir(listIdNum)
          if (mainWorkDirStr) {
            const repoPathStr = pathLib.resolve(mainWorkDirStr, ".owoTimeMachine")
            const checkGitResObj = await timeMachineEngine.checkGit()
            const isBackupResObj = await timeMachineEngine.isBackupRepo({ repoPath: repoPathStr })
            if (checkGitResObj.ok && isBackupResObj.ok) {
              const snapResObj = await timeMachineEngine.snapshot({
                repoPath: repoPathStr,
                message: `Auto-snapshot for ACP message: ${textStr.substring(0, 30)}...`,
                msgId: chatUuidStr
              })
              if (snapResObj.ok) {
                snapshotIdStr = snapResObj.data.hash
              } else {
                appendLog(runtimeObj, `[TimeMachine] 自动快照失败: ${snapResObj.msg}`)
              }
            }
          }
        } catch (tmErr) {
          console.error("[acpWorkbench/backend] 时光机自动快照异常:", tmErr)
        }

        // 3. 先清空 chatList.procId，再按序落库首条系统提示词（group: tip，若有）与标准用户消息（避免被 TaskProcessGroup 误折叠）
        runtimeObj.currentProcIdStr = ""
        runtimeObj.lastAssistantUuidStr = ""
        runtimeObj.toolCallsMap.clear()
        runtimeObj.isPromptingBool = true
        runtimeObj.streamingObj = {
          content: "",
          thought: "",
          usage: {}
        }

        await comData.editChatList(listIdNum, (listObj) => {
          listObj.procId = null
        })

        const nowNum = Date.now()
        if (shouldInjectSystemPromptBool) {
          const sysPromptUuidStr = idTool.get("sys")
          const sysTsNum = nowNum - 1
          const sysPromptChatObj = {
            uuid: sysPromptUuidStr,
            content: finalSystemPromptStr,
            name: "系统",
            group: "tip",
            timestamp: sysTsNum,
            chatListId: listIdNum,
            procId: null,
            ask: {
              id: sysPromptUuidStr,
              user: "系统",
              role: "system",
              group: "tip",
              isSystem: 1,
              ignore: 0,
              title: "ACP 首条系统提示词",
              timestamp: sysTsNum,
              time: new Date(sysTsNum).toISOString(),
              content: finalSystemPromptStr,
              listId: listIdNum
            },
            ext: {
              acpSystemPrompt: true,
              acpSessionId: sessionIdStr
            }
          }
          await emitDbChatAfn(runtimeObj, sysPromptChatObj)
          appendLog(runtimeObj, `[ACP] 已为首条对话附加系统提示词并写入数据库`)
        }

        const userChatObj = {
          uuid: chatUuidStr,
          content: finalUserTextStr,
          name: "用户",
          group: "user",
          timestamp: nowNum,
          chatListId: listIdNum,
          attachments: attachmentsArr,
          snapshotId: snapshotIdStr,
          procId: null,
          ask: {
            id: chatUuidStr,
            user: "用户",
            role: "user",
            group: "user",
            isSystem: 0,
            ignore: 0,
            timestamp: nowNum,
            time: new Date(nowNum).toISOString(),
            content: finalUserTextStr,
            quotes: quotesArr.map((qObj) => qObj?.uuid || qObj).filter(Boolean),
            listId: listIdNum
          },
          ext: {}
        }

        await emitDbChatAfn(runtimeObj, userChatObj)
        // 用户消息落库后再启用本轮 procId，仅用于聚合本轮工具调用与 AI 回复（1:1 对齐 ioApi_chat.js）
        runtimeObj.currentProcIdStr = procIdStr
        await syncChatListStreamAfn(runtimeObj, true)
        pushState(runtimeObj)

        try {
          // 4. 构建多模态 ContentBlock[]（首条系统提示词置首 + 用户正文含附加提示 + 图片 Base64 / 附件路径降级）
          const MAX_IMAGE_RELAY_ROUNDS_NUM = 5
          const capsObj = runtimeObj.acpObj.getCapabilitiesFn()
          const canSendImageBool = capsObj?.promptCapabilities?.image !== false
          runtimeObj.pendingToolImagesArr = []
          runtimeObj.lastToolCallGroupIdStr = ""
          runtimeObj.userCancelledPromptBool = false
          runtimeObj.imageRelayCancellingBool = false

          let nextContentBlocksArr = await buildPromptContentBlocksAfn({
            textStr: finalUserTextStr,
            attachmentsArr,
            systemPromptStr: shouldInjectSystemPromptBool ? finalSystemPromptStr : "",
            canSendImageBool
          })
          let promptResObj = null
          let imageRelayRoundNum = 0
          let roundToolCallStartSizeNum = 0

          while (true) {
            roundToolCallStartSizeNum = runtimeObj.toolCallsMap.size
            try {
              promptResObj = await runtimeObj.acpObj.promptAfn({
                sessionIdStr,
                contentBlocksArr: nextContentBlocksArr
              })
            } catch (stepErr) {
              if (
                runtimeObj.imageRelayCancellingBool
                && runtimeObj.pendingToolImagesArr.length > 0
                && !runtimeObj.userCancelledPromptBool
              ) {
                promptResObj = { stopReason: "cancelled" }
              } else {
                throw stepErr
              }
            }

            await runtimeObj.dbWriteChain

            if (
              runtimeObj.pendingToolImagesArr.length > 0
              && !runtimeObj.userCancelledPromptBool
              && canSendImageBool
              && imageRelayRoundNum < MAX_IMAGE_RELAY_ROUNDS_NUM
            ) {
              const relayImagesArr = runtimeObj.pendingToolImagesArr.splice(0)
              runtimeObj.imageRelayCancellingBool = false
              imageRelayRoundNum += 1
              runtimeObj.streamingObj = {
                content: "",
                thought: "",
                usage: {}
              }
              await syncChatListStreamAfn(runtimeObj, true)

              const attachTagsStr = relayImagesArr.map((imgObj) => `[attachid:${imgObj.attachIdStr}]`).join(" ")
              const toolNamesStr = [...new Set(relayImagesArr.map((imgObj) => imgObj.toolNameStr))].join("、")
              const relayTextStr = `[系统补充：刚才调用的工具（${toolNamesStr}）已执行完成并落库 ${attachTagsStr}，以下是对应的实际图像内容，请直接结合图像继续完成用户的请求。]`
              const relayUuidStr = idTool.get("chat")
              const relayTsNum = Date.now()
              const relayAttachmentsArr = relayImagesArr.map((imgObj) => ({
                id: imgObj.attachIdStr,
                url: imgObj.attachIdStr.includes(".")
                  ? `/attachment/${imgObj.attachIdStr}`
                  : `/attachment/${imgObj.attachIdStr}.png`,
                type: "image"
              }))
              const relayChatObj = {
                uuid: relayUuidStr,
                content: relayTextStr,
                name: "用户",
                group: "user",
                timestamp: relayTsNum,
                chatListId: listIdNum,
                attachments: relayAttachmentsArr,
                procId: runtimeObj.currentProcIdStr,
                ask: {
                  id: relayUuidStr,
                  user: "用户",
                  role: "user",
                  group: "user",
                  isSystem: 1,
                  ignore: 0,
                  toolCallGroupId: runtimeObj.lastToolCallGroupIdStr,
                  toolCallStage: "process",
                  timestamp: relayTsNum,
                  time: new Date(relayTsNum).toISOString(),
                  content: relayTextStr,
                  attachments: relayAttachmentsArr,
                  listId: listIdNum
                },
                ext: {
                  acpImageRelay: true,
                  relayRound: imageRelayRoundNum
                }
              }
              await emitDbChatAfn(runtimeObj, relayChatObj)

              nextContentBlocksArr = [
                {
                  type: "text",
                  text: relayTextStr
                },
                ...relayImagesArr.map((imgObj) => ({
                  type: "image",
                  data: imgObj.base64Str,
                  mimeType: imgObj.mimeTypeStr
                }))
              ]
              appendLog(runtimeObj, `[ACP] 开始第 ${imageRelayRoundNum} 次带图消息接力（${relayImagesArr.length} 张图片）`)
              continue
            }
            break
          }

          runtimeObj.imageRelayCancellingBool = false
          runtimeObj.pendingToolImagesArr = []
          runtimeObj.lastToolCallGroupIdStr = ""

          // 5. 合并终态 Token 用量并落库最终回复
          const finalUsageObj = mergeUsageObj(runtimeObj.streamingObj.usage, promptResObj)
          if (finalUsageObj.totalTokens > 0 || finalUsageObj.promptTokens > 0) {
            const prevContextUsedNum = runtimeObj.contextUsageObj.contextUsed
            const prevContextSizeNum = runtimeObj.contextUsageObj.contextSize
            const isSingleCallTurnBool = runtimeObj.toolCallsMap.size === roundToolCallStartSizeNum
            const nextContextUsedNum = finalUsageObj.contextUsed > 0
              ? finalUsageObj.contextUsed
              : (isSingleCallTurnBool ? finalUsageObj.promptTokens : prevContextUsedNum)
            const nextContextSizeNum = finalUsageObj.contextSize > 0
              ? finalUsageObj.contextSize
              : prevContextSizeNum
            runtimeObj.contextUsageObj = {
              ...runtimeObj.contextUsageObj,
              ...finalUsageObj,
              contextUsed: nextContextUsedNum,
              contextSize: nextContextSizeNum
            }
            if (
              (finalUsageObj.contextUsed > 0 || isSingleCallTurnBool)
              && runtimeObj.lastContextUsedNum >= 10000
              && nextContextUsedNum > 0
              && nextContextUsedNum < runtimeObj.lastContextUsedNum * 0.65
            ) {
              runtimeObj.compactionSuspectedBool = true
              appendLog(runtimeObj, `[ACP] 检测到上下文 Token 由 ${runtimeObj.lastContextUsedNum} 降至 ${nextContextUsedNum}，疑似已自动压缩，可按需补发快捷提示词`)
            }
            if ((finalUsageObj.contextUsed > 0 || isSingleCallTurnBool) && nextContextUsedNum > 0) {
              runtimeObj.lastContextUsedNum = nextContextUsedNum
            }
          }

          const flushedUuidStr = await flushStreamingAssistantAfn(runtimeObj, finalUsageObj)
          if (!flushedUuidStr) {
            await patchLastAssistantUsageAfn(runtimeObj, finalUsageObj)
          }

          // 6. 轮末时光机 tmDiff 条
          if (snapshotIdStr) {
            const tmDiffChatObj = {
              uuid: idTool.get("sys"),
              content: "",
              name: "系统",
              group: "tmDiff",
              timestamp: Date.now(),
              chatListId: listIdNum,
              snapshotId: snapshotIdStr,
              ext: {
                snapshotUuid: chatUuidStr
              }
            }
            await emitDbChatAfn(runtimeObj, tmDiffChatObj)
          }

          runtimeObj.isPromptingBool = false
          runtimeObj.currentProcIdStr = ""
          clearImageRelayCancelTimer(runtimeObj)
          runtimeObj.streamingObj = {
            content: "",
            thought: "",
            usage: {}
          }
          await syncChatListStreamAfn(runtimeObj, true)

          // 7. 刷新水位记录，并在首条发送成功后标记当前 ACP 会话已注入系统提示词
          const afterWatermarkObj = await getListWatermarkAfn(listIdNum, 0)
          await configStore.saveInstanceConfigAfn(listIdNum, {
            lastMsgId: afterWatermarkObj.maxId,
            lastMsgCount: afterWatermarkObj.count,
            ...(shouldInjectSystemPromptBool ? { promptInjectedSessionId: sessionIdStr } : {})
          })

          await refreshSessionsAfn(runtimeObj)
          pushState(runtimeObj)
          return {
            ok: true,
            msg: `本轮完成 (${promptResObj?.stopReason || "end_turn"})`,
            data: buildStatePayloadObj(runtimeObj)
          }
        } catch (promptErr) {
          await runtimeObj.dbWriteChain
          await flushStreamingAssistantAfn(runtimeObj)

          const errChatObj = {
            uuid: idTool.get("sys"),
            content: `ACP 对话异常：${promptErr.message}`,
            name: "系统",
            group: "error",
            timestamp: Date.now(),
            chatListId: listIdNum
          }
          await emitDbChatAfn(runtimeObj, errChatObj)

          if (snapshotIdStr) {
            const tmDiffChatObj = {
              uuid: idTool.get("sys"),
              content: "",
              name: "系统",
              group: "tmDiff",
              timestamp: Date.now(),
              chatListId: listIdNum,
              snapshotId: snapshotIdStr,
              ext: {
                snapshotUuid: chatUuidStr
              }
            }
            await emitDbChatAfn(runtimeObj, tmDiffChatObj)
          }

          runtimeObj.isPromptingBool = false
          runtimeObj.currentProcIdStr = ""
          runtimeObj.pendingToolImagesArr = []
          runtimeObj.lastToolCallGroupIdStr = ""
          runtimeObj.imageRelayCancellingBool = false
          runtimeObj.userCancelledPromptBool = false
          clearImageRelayCancelTimer(runtimeObj)
          runtimeObj.streamingObj = {
            content: "",
            thought: "",
            usage: {}
          }
          await syncChatListStreamAfn(runtimeObj, true)

          const afterWatermarkObj = await getListWatermarkAfn(listIdNum, 0)
          await configStore.saveInstanceConfigAfn(listIdNum, {
            lastMsgId: afterWatermarkObj.maxId,
            lastMsgCount: afterWatermarkObj.count
          })

          appendLog(runtimeObj, `[ACP] 对话异常: ${promptErr.message}`)
          pushState(runtimeObj)
          return {
            ok: false,
            msg: promptErr.message
          }
        }
      }

      if (action === "cancelPrompt") {
        runtimeObj.userCancelledPromptBool = true
        runtimeObj.imageRelayCancellingBool = false
        clearImageRelayCancelTimer(runtimeObj)
        runtimeObj.pendingToolImagesArr = []
        runtimeObj.lastToolCallGroupIdStr = ""
        if (runtimeObj.activeSessionIdStr) {
          runtimeObj.acpObj.cancelSession(runtimeObj.activeSessionIdStr)
        }
        runtimeObj.isPromptingBool = false
        await syncChatListStreamAfn(runtimeObj, true)
        pushState(runtimeObj)
        return {
          ok: true,
          msg: "已发送取消指令",
          data: buildStatePayloadObj(runtimeObj)
        }
      }

      if (action === "clearCompactionFlag") {
        runtimeObj.compactionSuspectedBool = false
        pushLightweightUpdate(runtimeObj)
        return {
          ok: true,
          msg: "已清除压缩提示"
        }
      }

      if (action === "respondPermission") {
        const requestIdStr = String(args?.requestId || "")
        const matchedPermObj = runtimeObj.pendingPermissionsArr.find((itemObj) => itemObj.requestId === requestIdStr)
        const selectedOptObj = matchedPermObj?.options?.find((oObj) => oObj.optionId === String(args?.optionId || ""))
        const isRejectedOrCancelledBool = Boolean(args?.cancelled) || selectedOptObj?.kind === "reject_once" || selectedOptObj?.kind === "reject_always"
        const outcomeObj = args?.cancelled
          ? { outcome: "cancelled" }
          : { outcome: "selected", optionId: String(args?.optionId || "") }

        const sentBool = runtimeObj.acpObj.respondPermission(requestIdStr, outcomeObj)
        runtimeObj.pendingPermissionsArr = runtimeObj.pendingPermissionsArr.filter((itemObj) => itemObj.requestId !== requestIdStr)

        const relatedCallIdStr = String(matchedPermObj?.toolCall?.toolCallId || "")
        if (isRejectedOrCancelledBool && relatedCallIdStr && runtimeObj.toolCallsMap.has(relatedCallIdStr)) {
          const prevToolObj = runtimeObj.toolCallsMap.get(relatedCallIdStr)
          const updatedToolObj = {
            ...prevToolObj,
            status: "failed",
            updatedAt: Date.now()
          }
          runtimeObj.toolCallsMap.set(relatedCallIdStr, updatedToolObj)
          if (!updatedToolObj.doneWrittenBool) {
            updatedToolObj.doneWrittenBool = true
            enqueueDbWriteAfn(runtimeObj, async () => {
              await writeToolDoneAfn(runtimeObj, { ...updatedToolObj })
            })
          }
        }

        pushLightweightUpdate(runtimeObj)
        return {
          ok: sentBool,
          msg: sentBool ? "已发送审批回执" : "未找到对应的审批请求"
        }
      }

      if (action === "openInEditor") {
        const filePathStr = String(args?.filePath || "")
        if (!filePathStr) {
          return {
            ok: false,
            msg: "缺少文件路径"
          }
        }
        const launchResObj = await appManager.launch("editor", {
          data: {
            filePath: filePathStr,
            ...(args?.line ? { line: Number(args.line) } : {})
          }
        })
        return {
          ok: Boolean(launchResObj?.ok),
          msg: launchResObj?.msg || "已打开编辑器"
        }
      }

      return {
        ok: false,
        msg: `不支持的操作: ${action}`
      }
    } catch (err) {
      console.error(`[acpWorkbench/backend] dispatch(${action}) 异常:`, err)
      return {
        ok: false,
        msg: err.message || "服务器内部错误"
      }
    }
  }
}
