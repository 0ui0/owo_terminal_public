import fs from "fs-extra"
import http from "http"
import pathLib from "path"
import { v4 as uuidV4 } from "uuid"
import joiToJson from "joi-to-json"
import comData from "../../comData/comData.js"
import tempPath from "../../tools/tempPath.js"

const LOCAL_HOST_STR = "127.0.0.1"

const detectImageMimeFromBufStr = (buf) => {
  if (!Buffer.isBuffer(buf) || buf.length < 4) {
    return ""
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4E && buf[3] === 0x47) {
    return "image/png"
  }
  if (buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46) {
    return "image/gif"
  }
  if (buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF) {
    return "image/jpeg"
  }
  if (
    buf.length >= 12
    && buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46
    && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return "image/webp"
  }
  return ""
}

const extractImageAttachmentsAfn = async (textStr) => {
  const imagesArr = []
  const attachDirStr = tempPath.get("attachment")
  const tagRegex = /\[attachid:([^\]]+)\]/g
  const seenAttachIdsSet = new Set()
  let matchArr = null

  while ((matchArr = tagRegex.exec(textStr)) !== null) {
    const attachIdStr = String(matchArr[1] || "").trim()
    if (!attachIdStr || seenAttachIdsSet.has(attachIdStr)) {
      continue
    }
    seenAttachIdsSet.add(attachIdStr)

    const safeFileNameStr = pathLib.basename(attachIdStr)
    const candidateNamesArr = safeFileNameStr.includes(".")
      ? [safeFileNameStr]
      : [safeFileNameStr, `${safeFileNameStr}.png`]

    for (const fileNameStr of candidateNamesArr) {
      const targetFilePathStr = pathLib.join(attachDirStr, fileNameStr)
      try {
        if (!(await fs.pathExists(targetFilePathStr))) {
          continue
        }
        const fileBuf = await fs.readFile(targetFilePathStr)
        const mimeTypeStr = detectImageMimeFromBufStr(fileBuf)
        if (!mimeTypeStr) {
          break
        }
        imagesArr.push({
          attachIdStr,
          mimeTypeStr,
          base64Str: fileBuf.toString("base64")
        })
        break
      } catch (err) {
        console.error(`[acpWorkbench/toolBridge] 读取图片附件失败 (${attachIdStr}):`, err)
        break
      }
    }
  }

  return imagesArr
}

// 递归清洗导出的 JSON Schema：剔除 Gemini 等严格校验端不支持的字段与非法 enum 项
const sanitizeInputSchemaVal = (nodeVal) => {
  if (!nodeVal || typeof nodeVal !== "object") {
    return nodeVal
  }
  if (Array.isArray(nodeVal)) {
    return nodeVal.map((itemVal) => sanitizeInputSchemaVal(itemVal))
  }

  const nextObj = {}
  for (const [keyStr, itemVal] of Object.entries(nodeVal)) {
    if (keyStr === "contains") {
      continue
    }
    if (keyStr === "enum" && Array.isArray(itemVal)) {
      const cleanedEnumArr = itemVal.filter((entryVal) => (
        entryVal !== null
        && entryVal !== undefined
        && entryVal !== ""
      ))
      if (cleanedEnumArr.length > 0) {
        nextObj.enum = cleanedEnumArr
      }
      continue
    }
    nextObj[keyStr] = sanitizeInputSchemaVal(itemVal)
  }
  return nextObj
}

const convertJoiToInputSchemaObj = (toolObj) => {
  if (typeof toolObj?.joi !== "function") {
    return {
      type: "object",
      properties: {}
    }
  }
  try {
    const rawSchemaObj = joiToJson(toolObj.joi(), "open-api")
    const schemaObj = sanitizeInputSchemaVal(rawSchemaObj)
    if (schemaObj && typeof schemaObj === "object") {
      return {
        type: "object",
        properties: schemaObj.properties || {},
        ...(Array.isArray(schemaObj.required) && schemaObj.required.length > 0 ? { required: schemaObj.required } : {})
      }
    }
  } catch (err) {
    console.error(`[acpWorkbench/toolBridge] 转换工具 ${toolObj.id} Schema 失败:`, err)
  }
  return {
    type: "object",
    properties: {}
  }
}

const buildToolDescriptionStr = (toolObj) => {
  const docStr = typeof toolObj.getDoc === "function" ? String(toolObj.getDoc() || "").trim() : ""
  const nameStr = String(toolObj.name || toolObj.id || "")
  if (!docStr) {
    return nameStr
  }
  return `${nameStr}\n${docStr}`.slice(0, 4000)
}

const formatToolResultTextStr = (resultVal) => {
  if (typeof resultVal === "string") {
    return resultVal
  }
  try {
    return JSON.stringify(resultVal, null, 2)
  } catch (err) {
    return String(resultVal)
  }
}

const readRequestBodyAfn = (req) => new Promise((resolve, reject) => {
  const chunksArr = []
  req.on("data", (chunkBuf) => {
    chunksArr.push(chunkBuf)
  })
  req.on("end", () => {
    resolve(Buffer.concat(chunksArr).toString("utf-8"))
  })
  req.on("error", (err) => {
    reject(err)
  })
})

const createBridgeServer = ({ getBoundListIdFn, appManagerObj, onToolActivityFn, onToolImagesFn }) => {
  let serverHandle = null
  let portNum = 0
  let inFlightToolCallsNum = 0
  let toolExecChain = Promise.resolve()
  const sessionIdsSet = new Set()

  // 对齐内置 aiAsk 顺序执行模型：所有 MCP tools/call 统一串行排队执行
  const enqueueToolExecAfn = (taskAfn) => {
    inFlightToolCallsNum += 1
    const runPromise = toolExecChain.then(
      async () => {
        try {
          return await taskAfn()
        } finally {
          inFlightToolCallsNum = Math.max(0, inFlightToolCallsNum - 1)
        }
      }
    )
    toolExecChain = runPromise.then(
      () => undefined,
      () => undefined
    )
    return runPromise
  }

  const getBoundChatListObj = () => {
    const listIdNum = Number(getBoundListIdFn())
    if (!Number.isFinite(listIdNum) || listIdNum <= 0) {
      return null
    }
    const listsArr = comData.data.get().chatLists
    return listsArr.find((itemObj) => itemObj.id === listIdNum) || null
  }

  // 第一层权限（防 KV Cache 穿透）：MCP tools/list 严格按 chatList.defaultTools 忠实透传
  const buildExposedToolsArr = () => {
    const chatListObj = getBoundChatListObj()
    if (!chatListObj) {
      return []
    }
    const toolMap = new Map(appManagerObj.getTools().map((toolObj) => [toolObj.id, toolObj]))
    const seenIdsSet = new Set()
    const exposedArr = []

    for (const toolIdStr of chatListObj.defaultTools) {
      if (seenIdsSet.has(toolIdStr)) {
        continue
      }
      seenIdsSet.add(toolIdStr)
      const toolObj = toolMap.get(toolIdStr)
      if (!toolObj) {
        console.error(`[acpWorkbench/toolBridge] 检测到不存在的工具: ${toolIdStr}`)
        continue
      }
      const isHiddenBool = typeof toolObj.hidden === "function"
        ? Boolean(toolObj.hidden(chatListObj.toolsMode))
        : Boolean(toolObj.hidden)
      if (isHiddenBool) {
        continue
      }
      exposedArr.push({
        name: toolObj.id,
        description: buildToolDescriptionStr(toolObj),
        inputSchema: convertJoiToInputSchemaObj(toolObj)
      })
    }

    return exposedArr
  }

  // 第二层权限（运行期执行校验，零缓存穿透）：按 toolAccessMode + allowUseTools 实时校验
  const executeToolCallAfn = async (toolNameStr, argsObj) => {
    const safeArgsObj = argsObj && typeof argsObj === "object" ? argsObj : {}
    const listIdNum = Number(getBoundListIdFn())
    const chatListObj = getBoundChatListObj()
    if (!chatListObj || !Number.isFinite(listIdNum) || listIdNum <= 0) {
      return {
        isError: true,
        textStr: "当前 ACP 工作台尚未选择或新建绑定会话，请先在左侧选择或新建会话。"
      }
    }

    const targetToolObj = appManagerObj.getTools().find((toolObj) => toolObj.id === toolNameStr)
    if (!targetToolObj || typeof targetToolObj.fn !== "function") {
      return {
        isError: true,
        textStr: `未找到可执行的宅喵工具: ${toolNameStr}`
      }
    }

    if (!chatListObj.defaultTools.includes(toolNameStr)) {
      return {
        isError: true,
        textStr: `工具 "${toolNameStr}" 未在当前会话初始工具底座 (defaultTools) 中注册。`
      }
    }

    const toolAccessModeStr = chatListObj.toolAccessMode
    if (toolAccessModeStr === "chatOnly") {
      return {
        isError: true,
        textStr: `当前会话为仅聊天模式，工具 [${toolNameStr}] 调用已被系统拦截。`
      }
    }

    if (!chatListObj.allowUseTools.includes(toolNameStr)) {
      return {
        isError: true,
        textStr: `当前工具 [${toolNameStr}] 不可用，运行期可用工具：[${chatListObj.allowUseTools.join(", ")}]`
      }
    }

    const toolMetaObj = {
      listId: listIdNum,
      callSource: "acpMcp",
      config: {
        toolAccessMode: toolAccessModeStr,
        allowUseTools: chatListObj.allowUseTools
      }
    }

    if (toolAccessModeStr === "readOnly" && targetToolObj.mode) {
      try {
        const isReadBool = typeof targetToolObj.mode.read === "function"
          ? Boolean(await targetToolObj.mode.read(safeArgsObj, toolMetaObj))
          : Boolean(targetToolObj.mode.read)
        const isWriteBool = typeof targetToolObj.mode.write === "function"
          ? Boolean(await targetToolObj.mode.write(safeArgsObj, toolMetaObj))
          : Boolean(targetToolObj.mode.write)
        if (!isReadBool || isWriteBool) {
          return {
            isError: true,
            textStr: `当前会话处于只读模式，写工具 [${toolNameStr}] 已被系统拦截。`
          }
        }
      } catch (modeErr) {
        console.error(`[acpWorkbench/toolBridge] 校验只读模式失败 (${toolNameStr}):`, modeErr)
        return {
          isError: true,
          textStr: `校验工具 [${toolNameStr}] 读写权限失败: ${modeErr.message}`
        }
      }
    }

    if (typeof onToolActivityFn === "function") {
      onToolActivityFn({
        phase: "start",
        toolName: toolNameStr,
        args: safeArgsObj,
        ts: Date.now()
      })
    }

    try {
      const resObj = await targetToolObj.fn.call(targetToolObj, safeArgsObj, toolMetaObj)
      const okBool = resObj?.ok !== false

      if (typeof onToolActivityFn === "function") {
        onToolActivityFn({
          phase: "end",
          toolName: toolNameStr,
          ok: okBool,
          ts: Date.now()
        })
      }

      return {
        isError: !okBool,
        textStr: formatToolResultTextStr(resObj)
      }
    } catch (err) {
      console.error(`[acpWorkbench/toolBridge] 调用工具 ${toolNameStr} 异常:`, err)
      if (typeof onToolActivityFn === "function") {
        onToolActivityFn({
          phase: "end",
          toolName: toolNameStr,
          ok: false,
          error: err.message,
          ts: Date.now()
        })
      }
      return {
        isError: true,
        textStr: `执行工具 ${toolNameStr} 时发生异常: ${err.message}`
      }
    }
  }

  const handleJsonRpcMessageAfn = async (rpcObj) => {
    const idVal = rpcObj.id
    const methodStr = String(rpcObj.method || "")
    const paramsObj = rpcObj.params && typeof rpcObj.params === "object" ? rpcObj.params : {}

    if (methodStr === "initialize") {
      return {
        jsonrpc: "2.0",
        id: idVal,
        result: {
          protocolVersion: "2025-03-26",
          capabilities: {
            tools: {
              listChanged: false
            }
          },
          serverInfo: {
            name: "owo-acp-workbench",
            version: "2.0.0"
          }
        }
      }
    }

    if (methodStr === "notifications/initialized" || methodStr === "notifications/cancelled") {
      return null
    }

    if (methodStr === "ping") {
      return {
        jsonrpc: "2.0",
        id: idVal,
        result: {}
      }
    }

    if (methodStr === "tools/list") {
      return {
        jsonrpc: "2.0",
        id: idVal,
        result: {
          tools: buildExposedToolsArr()
        }
      }
    }

    if (methodStr === "tools/call") {
      const toolNameStr = String(paramsObj.name || "")
      const toolArgsObj = paramsObj.arguments || {}
      return await enqueueToolExecAfn(async () => {
        const callResObj = await executeToolCallAfn(toolNameStr, toolArgsObj)
        if (!callResObj.isError && typeof onToolImagesFn === "function") {
          const imagesArr = await extractImageAttachmentsAfn(callResObj.textStr)
          if (imagesArr.length > 0) {
            onToolImagesFn({
              toolNameStr,
              textStr: callResObj.textStr,
              imagesArr
            })
          }
        }
        return {
          jsonrpc: "2.0",
          id: idVal,
          result: {
            content: [
              {
                type: "text",
                text: callResObj.textStr
              }
            ],
            isError: callResObj.isError
          }
        }
      })
    }

    if (idVal === undefined) {
      return null
    }

    return {
      jsonrpc: "2.0",
      id: idVal,
      error: {
        code: -32601,
        message: `Method not found: ${methodStr}`
      }
    }
  }

  const writeJsonRes = (res, statusNum, payloadObj, extraHeadersObj = {}) => {
    const bodyStr = JSON.stringify(payloadObj)
    res.writeHead(statusNum, {
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeadersObj
    })
    res.end(bodyStr)
  }

  const startAfn = async (desiredPortNum = 0) => {
    if (serverHandle) {
      return portNum
    }

    serverHandle = http.createServer(async (req, res) => {
      try {
        const reqPathStr = String(req.url || "/").split("?")[0]

        if (reqPathStr === "/health") {
          writeJsonRes(res, 200, {
            ok: true,
            port: portNum,
            listId: getBoundListIdFn(),
            tools: buildExposedToolsArr().map((itemObj) => itemObj.name)
          })
          return
        }

        if (reqPathStr !== "/mcp") {
          writeJsonRes(res, 404, {
            ok: false,
            msg: "Not Found"
          })
          return
        }

        if (req.method === "DELETE") {
          const sessionHeaderStr = String(req.headers["mcp-session-id"] || "")
          if (sessionHeaderStr) {
            sessionIdsSet.delete(sessionHeaderStr)
          }
          res.writeHead(200)
          res.end()
          return
        }

        if (req.method === "GET") {
          res.writeHead(200, {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive"
          })
          res.write(": owo-acp-workbench stream ready\n\n")
          const keepAliveTimer = setInterval(() => {
            if (!res.writableEnded) {
              res.write(": ping\n\n")
            }
          }, 15000)
          req.on("close", () => {
            clearInterval(keepAliveTimer)
          })
          return
        }

        if (req.method !== "POST") {
          writeJsonRes(res, 405, {
            ok: false,
            msg: "Method Not Allowed"
          })
          return
        }

        const rawBodyStr = await readRequestBodyAfn(req)
        let parsedVal = null
        try {
          parsedVal = JSON.parse(rawBodyStr || "{}")
        } catch (parseErr) {
          writeJsonRes(res, 400, {
            jsonrpc: "2.0",
            id: null,
            error: {
              code: -32700,
              message: `Parse error: ${parseErr.message}`
            }
          })
          return
        }

        const extraHeadersObj = {}
        const reqSessionIdStr = String(req.headers["mcp-session-id"] || "")
        if (parsedVal && !Array.isArray(parsedVal) && parsedVal.method === "initialize") {
          const newSessionIdStr = reqSessionIdStr || uuidV4()
          sessionIdsSet.add(newSessionIdStr)
          extraHeadersObj["Mcp-Session-Id"] = newSessionIdStr
        } else if (reqSessionIdStr) {
          extraHeadersObj["Mcp-Session-Id"] = reqSessionIdStr
        }

        if (Array.isArray(parsedVal)) {
          const responsesArr = []
          for (const itemObj of parsedVal) {
            const replyObj = await handleJsonRpcMessageAfn(itemObj)
            if (replyObj) {
              responsesArr.push(replyObj)
            }
          }
          if (responsesArr.length === 0) {
            res.writeHead(202, extraHeadersObj)
            res.end()
            return
          }
          writeJsonRes(res, 200, responsesArr, extraHeadersObj)
          return
        }

        const replyObj = await handleJsonRpcMessageAfn(parsedVal)
        if (!replyObj) {
          res.writeHead(202, extraHeadersObj)
          res.end()
          return
        }

        writeJsonRes(res, 200, replyObj, extraHeadersObj)
      } catch (err) {
        console.error("[acpWorkbench/toolBridge] HTTP 处理异常:", err)
        if (!res.headersSent) {
          writeJsonRes(res, 500, {
            jsonrpc: "2.0",
            id: null,
            error: {
              code: -32603,
              message: err.message
            }
          })
        }
      }
    })

    serverHandle.requestTimeout = 0
    serverHandle.headersTimeout = 0
    serverHandle.keepAliveTimeout = 0

    await new Promise((resolve, reject) => {
      serverHandle.once("error", reject)
      serverHandle.listen(Number(desiredPortNum) || 0, LOCAL_HOST_STR, () => {
        serverHandle.off("error", reject)
        const addrObj = serverHandle.address()
        portNum = typeof addrObj === "object" && addrObj ? addrObj.port : 0
        resolve()
      })
    })

    return portNum
  }

  const stopAfn = async () => {
    if (!serverHandle) {
      return
    }
    const closingServer = serverHandle
    serverHandle = null
    portNum = 0
    inFlightToolCallsNum = 0
    toolExecChain = Promise.resolve()
    sessionIdsSet.clear()
    await new Promise((resolve) => {
      closingServer.close(() => resolve())
      if (typeof closingServer.closeAllConnections === "function") {
        closingServer.closeAllConnections()
      }
    })
  }

  const getToolCatalogArr = () => appManagerObj.getTools().map((toolObj) => ({
    id: toolObj.id,
    name: toolObj.name,
    isWrite: Boolean(toolObj.mode?.write),
    source: toolObj.type
  }))

  return {
    startAfn,
    stopAfn,
    getPortNumFn: () => portNum,
    getEndpointUrlFn: () => (portNum > 0 ? `http://${LOCAL_HOST_STR}:${portNum}/mcp` : ""),
    getExposedToolIdsArr: () => buildExposedToolsArr().map((itemObj) => itemObj.name),
    getInFlightToolCallsNumFn: () => inFlightToolCallsNum,
    getToolCatalogArr
  }
}

export default {
  createMcpServer: createBridgeServer
}
