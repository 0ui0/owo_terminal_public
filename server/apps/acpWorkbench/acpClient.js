import { spawn } from "child_process"
import os from "os"
import configStore from "./configStore.js"

const quoteWinCmdArgStr = (argStr) => {
  const textStr = String(argStr)
  return /[\s"&|<>^()]/.test(textStr)
    ? `"${textStr.replace(/"/g, '""')}"`
    : textStr
}

const createAcpClient = ({ onSessionUpdateFn, onPermissionRequestFn, onStatusChangeFn, onStderrFn }) => {
  let childProc = null
  let rpcSeqNum = 1
  let stdoutBufStr = ""
  let isInitializedBool = false
  let agentCapabilitiesObj = {}
  const pendingRequestsMap = new Map()
  const pendingPermissionsMap = new Map()

  const emitStatus = (statusStr, msgStr) => {
    if (typeof onStatusChangeFn === "function") {
      onStatusChangeFn({
        status: statusStr,
        msg: String(msgStr || "")
      })
    }
  }

  const writeFrame = (payloadObj) => {
    if (!childProc || !childProc.stdin || childProc.stdin.destroyed) {
      throw new Error("ACP 进程未运行或标准输入已关闭")
    }
    childProc.stdin.write(`${JSON.stringify(payloadObj)}\n`)
  }

  const sendRequestAfn = (methodStr, paramsObj = {}) => new Promise((resolve, reject) => {
    const idNum = rpcSeqNum++
    pendingRequestsMap.set(idNum, {
      resolve,
      reject,
      methodStr
    })
    try {
      writeFrame({
        jsonrpc: "2.0",
        id: idNum,
        method: methodStr,
        params: paramsObj
      })
    } catch (err) {
      pendingRequestsMap.delete(idNum)
      reject(err)
    }
  })

  const sendNotification = (methodStr, paramsObj = {}) => {
    writeFrame({
      jsonrpc: "2.0",
      method: methodStr,
      params: paramsObj
    })
  }

  const handleIncomingFrame = (frameObj) => {
    if (!frameObj || typeof frameObj !== "object") {
      return
    }

    // 1. 响应我们发出的请求
    if (frameObj.id !== undefined && frameObj.method === undefined) {
      const pendingObj = pendingRequestsMap.get(frameObj.id)
      if (!pendingObj) {
        return
      }
      pendingRequestsMap.delete(frameObj.id)
      if (frameObj.error) {
        const errMsgStr = frameObj.error.message || JSON.stringify(frameObj.error)
        pendingObj.reject(new Error(`ACP ${pendingObj.methodStr} 失败: ${errMsgStr}`))
      } else {
        pendingObj.resolve(frameObj.result)
      }
      return
    }

    // 2. Agent 主动推送的通知
    if (frameObj.method === "session/update") {
      if (typeof onSessionUpdateFn === "function") {
        onSessionUpdateFn(frameObj.params || {})
      }
      return
    }

    // 3. Agent 反向请求客户端：权限审批
    if (frameObj.method === "session/request_permission" && frameObj.id !== undefined) {
      const reqIdStr = String(frameObj.id)
      pendingPermissionsMap.set(reqIdStr, {
        rawId: frameObj.id,
        params: frameObj.params || {}
      })
      if (typeof onPermissionRequestFn === "function") {
        onPermissionRequestFn({
          requestId: reqIdStr,
          params: frameObj.params || {}
        })
      }
      return
    }

    // 4. 其他未实现反向请求：返回标准 Method not found，防止 Agent 卡死
    if (frameObj.id !== undefined && frameObj.method) {
      try {
        writeFrame({
          jsonrpc: "2.0",
          id: frameObj.id,
          error: {
            code: -32601,
            message: `Client method not implemented: ${frameObj.method}`
          }
        })
      } catch (err) {
        console.error("[acpWorkbench/acpClient] 回复未实现请求失败:", err)
      }
    }
  }

  const handleStdoutChunk = (chunkBuf) => {
    stdoutBufStr += chunkBuf.toString("utf-8")
    while (true) {
      const nlIdxNum = stdoutBufStr.indexOf("\n")
      if (nlIdxNum === -1) {
        break
      }
      const lineStr = stdoutBufStr.slice(0, nlIdxNum).trim()
      stdoutBufStr = stdoutBufStr.slice(nlIdxNum + 1)
      if (!lineStr) {
        continue
      }
      try {
        const frameObj = JSON.parse(lineStr)
        handleIncomingFrame(frameObj)
      } catch (err) {
        if (typeof onStderrFn === "function") {
          onStderrFn(`[stdout-non-json] ${lineStr}`)
        }
      }
    }
  }

  const startAfn = async ({ profileObj, cwdStr }) => {
    if (childProc) {
      await stopAfn()
    }

    const commandStr = String(profileObj?.command || "").trim()
    if (!commandStr) {
      throw new Error("未配置 ACP 代理可执行命令")
    }

    const probeObj = configStore.resolveCommandPath(commandStr)
    if (!probeObj.found) {
      throw new Error(`未找到命令 "${commandStr}"，请确认已安装或在设置中填写绝对路径`)
    }

    const argsArr = Array.isArray(profileObj?.args) ? profileObj.args : []
    const homeDirStr = os.homedir()
    const envObj = configStore.buildChildEnvObj(profileObj?.env)
    const spawnCwdStr = cwdStr && cwdStr.trim() ? cwdStr.trim() : homeDirStr
    emitStatus("connecting", `正在启动 ${probeObj.resolvedPath} ${argsArr.join(" ")}...`)

    const isWinBool = process.platform === "win32"
    const isWinBatchBool = isWinBool && /\.(cmd|bat)$/i.test(probeObj.resolvedPath)
    const spawnedProc = isWinBatchBool
      ? spawn(
          process.env.ComSpec || "cmd.exe",
          [
            "/d",
            "/s",
            "/c",
            `"${[probeObj.resolvedPath, ...argsArr].map(quoteWinCmdArgStr).join(" ")}"`
          ],
          {
            cwd: spawnCwdStr,
            env: envObj,
            stdio: ["pipe", "pipe", "pipe"],
            windowsHide: true,
            windowsVerbatimArguments: true
          }
        )
      : spawn(probeObj.resolvedPath, argsArr, {
          cwd: spawnCwdStr,
          env: envObj,
          stdio: ["pipe", "pipe", "pipe"],
          windowsHide: true
        })
    childProc = spawnedProc

    stdoutBufStr = ""
    isInitializedBool = false
    agentCapabilitiesObj = {}

    spawnedProc.stdout.on("data", (chunkBuf) => {
      if (childProc !== spawnedProc) {
        return
      }
      handleStdoutChunk(chunkBuf)
    })
    spawnedProc.stderr.on("data", (chunkBuf) => {
      if (childProc !== spawnedProc) {
        return
      }
      const textStr = chunkBuf.toString("utf-8").trim()
      if (textStr && typeof onStderrFn === "function") {
        onStderrFn(textStr)
      }
    })

    spawnedProc.on("error", (err) => {
      if (childProc !== spawnedProc) {
        return
      }
      console.error("[acpWorkbench/acpClient] 子进程错误:", err)
      emitStatus("error", `ACP 进程启动失败: ${err.message}`)
    })

    spawnedProc.on("exit", (codeNum, signalStr) => {
      if (childProc !== spawnedProc) {
        return
      }
      for (const pendingObj of pendingRequestsMap.values()) {
        pendingObj.reject(new Error(`ACP 进程已退出 (code=${codeNum}, signal=${signalStr || "none"})`))
      }
      pendingRequestsMap.clear()
      pendingPermissionsMap.clear()
      childProc = null
      isInitializedBool = false
      agentCapabilitiesObj = {}
      emitStatus("disconnected", `ACP 进程已停止 (code=${codeNum ?? "null"})`)
    })

    const initResultObj = await sendRequestAfn("initialize", {
      protocolVersion: 1,
      clientCapabilities: {
        fs: {
          readTextFile: false,
          writeTextFile: false
        }
      },
      clientInfo: {
        name: "owo-acp-workbench",
        title: "宅喵 ACP 工作台",
        version: "2.0.0"
      }
    })

    if (childProc !== spawnedProc) {
      throw new Error("ACP 连接已被替换或关闭")
    }

    isInitializedBool = true
    agentCapabilitiesObj = initResultObj?.agentCapabilities && typeof initResultObj.agentCapabilities === "object"
      ? initResultObj.agentCapabilities
      : {}
    emitStatus("connecting", `已握手 ${initResultObj?.agentInfo?.name || profileObj.name}，正在加载会话...`)
    return initResultObj
  }

  const newSessionAfn = async ({ cwdStr, mcpUrlStr }) => {
    const mcpServersArr = mcpUrlStr
      ? [
          {
            name: "owo_workbench",
            type: "http",
            url: mcpUrlStr,
            headers: []
          }
        ]
      : []

    return await sendRequestAfn("session/new", {
      cwd: cwdStr || os.homedir(),
      mcpServers: mcpServersArr
    })
  }

  const resumeSessionAfn = async ({ sessionIdStr, cwdStr, mcpUrlStr }) => {
    const mcpServersArr = mcpUrlStr
      ? [
          {
            name: "owo_workbench",
            type: "http",
            url: mcpUrlStr,
            headers: []
          }
        ]
      : []

    try {
      return await sendRequestAfn("session/resume", {
        sessionId: sessionIdStr,
        cwd: cwdStr || os.homedir(),
        mcpServers: mcpServersArr
      })
    } catch (resumeErr) {
      return await sendRequestAfn("session/load", {
        sessionId: sessionIdStr,
        cwd: cwdStr || os.homedir(),
        mcpServers: mcpServersArr
      })
    }
  }

  const setModelAfn = async ({ sessionIdStr, modelIdStr }) => (
    await sendRequestAfn("session/set_model", {
      sessionId: sessionIdStr,
      modelId: modelIdStr
    })
  )

  const promptAfn = async ({ sessionIdStr, textStr, contentBlocksArr }) => {
    const blocksArr = Array.isArray(contentBlocksArr) && contentBlocksArr.length > 0
      ? contentBlocksArr
      : [
          {
            type: "text",
            text: String(textStr || "")
          }
        ]
    return await sendRequestAfn("session/prompt", {
      sessionId: sessionIdStr,
      prompt: blocksArr
    })
  }

  const cancelSession = (sessionIdStr) => {
    if (!childProc || !isInitializedBool) {
      return
    }
    try {
      sendNotification("session/cancel", {
        sessionId: sessionIdStr
      })
    } catch (err) {
      console.error("[acpWorkbench/acpClient] 发送 session/cancel 失败:", err)
    }
  }

  const respondPermission = (requestIdStr, outcomeObj) => {
    const entryObj = pendingPermissionsMap.get(String(requestIdStr))
    if (!entryObj) {
      return false
    }
    pendingPermissionsMap.delete(String(requestIdStr))
    try {
      writeFrame({
        jsonrpc: "2.0",
        id: entryObj.rawId,
        result: {
          outcome: outcomeObj
        }
      })
      return true
    } catch (err) {
      console.error("[acpWorkbench/acpClient] 回复权限请求失败:", err)
      return false
    }
  }

  const stopAfn = async () => {
    if (!childProc) {
      return
    }
    const targetProc = childProc
    childProc = null
    isInitializedBool = false
    agentCapabilitiesObj = {}
    for (const pendingObj of pendingRequestsMap.values()) {
      pendingObj.reject(new Error("ACP 连接已主动关闭"))
    }
    pendingRequestsMap.clear()
    pendingPermissionsMap.clear()
    try {
      if (process.platform === "win32" && targetProc.pid) {
        const killerProc = spawn("taskkill", ["/pid", String(targetProc.pid), "/T", "/F"], {
          windowsHide: true,
          stdio: "ignore"
        })
        killerProc.on("error", () => {
          try {
            targetProc.kill("SIGTERM")
          } catch (killErr) {
            console.error("[acpWorkbench/acpClient] 回退终止子进程失败:", killErr)
          }
        })
      } else {
        targetProc.kill("SIGTERM")
      }
    } catch (err) {
      console.error("[acpWorkbench/acpClient] 终止子进程失败:", err)
    }
    emitStatus("disconnected", "已断开连接")
  }

  return {
    isRunningFn: () => Boolean(childProc && isInitializedBool),
    getCapabilitiesFn: () => agentCapabilitiesObj,
    startAfn,
    stopAfn,
    newSessionAfn,
    resumeSessionAfn,
    setModelAfn,
    promptAfn,
    cancelSession,
    respondPermission
  }
}

export default {
  createAcpClient
}
