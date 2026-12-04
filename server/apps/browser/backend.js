import electron from "electron"
import fs from "fs"
import fsP from "fs/promises"
import pathLib from "path"
import { trs } from "../../tools/i18n.js"

const BROWSER_PARTITION = "persist:browser"
const PERMISSION_TIMEOUT_MS = 15000
const ERROR_BODY_MAX_CHARS = 512
const ERROR_BODY_READ_BYTES = 16384

const pendingMap = new Map()
const downloadMap = new Map()
const webContentsToAppIdMap = new Map()
const wsWatcherMap = new Map()

const findWebContentsByAppId = (appIdStr) => {
  for (const [wcIdNum, mappedAppIdStr] of webContentsToAppIdMap.entries()) {
    if (mappedAppIdStr === appIdStr) {
      const contents = electron.webContents.fromId(wcIdNum)
      if (contents && !contents.isDestroyed()) {
        return contents
      }
      webContentsToAppIdMap.delete(wcIdNum)
    }
  }
  return null
}

const cleanupWsWatcher = (wcIdNum, appManager, notifyActionStr = "", reasonStr = "") => {
  const entryObj = wsWatcherMap.get(wcIdNum)
  if (!entryObj) {
    return
  }
  wsWatcherMap.delete(wcIdNum)
  const subscribersArr = Array.from(entryObj.subscribersSet)
  entryObj.subscribersSet.clear()

  const contents = entryObj.contents
  if (contents && !contents.isDestroyed()) {
    try {
      contents.debugger.removeListener("message", entryObj.onMessageFn)
      contents.debugger.removeListener("detach", entryObj.onDetachFn)
      if (contents.debugger.isAttached()) {
        contents.debugger.detach()
      }
    } catch (err) {
      console.error("[BrowserBackend] 清理 CDP 调试器失败:", err)
    }
  }

  if (notifyActionStr && appManager) {
    for (const subAppIdStr of subscribersArr) {
      if (appManager.get(subAppIdStr)) {
        appManager.dispatch(subAppIdStr, notifyActionStr, {
          browserAppId: entryObj.browserAppIdStr,
          reason: reasonStr
        }).catch((err) => {
          console.error(`[BrowserBackend] 通知订阅者 ${subAppIdStr} (${notifyActionStr}) 失败:`, err)
        })
      }
    }
  }
}

const createPending = (timeoutMsNum) => {
  const idStr = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  const promise = new Promise((resolve) => {
    const timerNum = setTimeout(() => {
      if (pendingMap.has(idStr)) {
        pendingMap.delete(idStr)
        resolve({
          ok: false,
          msg: `客户端响应超时 (${timeoutMsNum}ms)`
        })
      }
    }, timeoutMsNum)
    pendingMap.set(idStr, {
      resolveFn: resolve,
      timerNum
    })
  })
  return {
    idStr,
    promise
  }
}

const resolvePending = (trackerIdStr, resultObj) => {
  const entryObj = pendingMap.get(trackerIdStr)
  if (!entryObj) {
    return false
  }
  clearTimeout(entryObj.timerNum)
  pendingMap.delete(trackerIdStr)
  entryObj.resolveFn(resultObj)
  return true
}

const getSocketCount = async (io) => {
  let socketArr = []
  if (io.fetchSockets) {
    socketArr = await io.fetchSockets()
  } else if (io.sockets && io.sockets.sockets) {
    socketArr = Array.from(io.sockets.sockets.values())
  }
  return socketArr.length
}

const dispatchToFrontend = async (io, appIdStr, actionStr, argsObj, timeoutMsNum) => {
  const socketCountNum = await getSocketCount(io)
  if (socketCountNum === 0) {
    return {
      ok: false,
      msg: "未检测到已连接的客户端"
    }
  }

  const { idStr, promise } = createPending(timeoutMsNum)
  io.emit("app:dispatch", {
    appId: appIdStr,
    action: actionStr,
    args: argsObj,
    trackerId: idStr
  })

  return await promise
}

const serializeDownload = (entryObj) => ({
  id: entryObj.idStr,
  filename: entryObj.filenameStr,
  url: entryObj.urlStr,
  finalUrl: entryObj.finalUrlStr || entryObj.urlStr,
  savePath: entryObj.savePathStr,
  receivedBytes: entryObj.receivedBytesNum,
  totalBytes: entryObj.totalBytesNum,
  progressPercent: entryObj.totalBytesNum > 0
    ? Math.min(100, Math.round((entryObj.receivedBytesNum / entryObj.totalBytesNum) * 100))
    : (entryObj.stateStr === "completed" ? 100 : 0),
  state: entryObj.stateStr,
  paused: entryObj.pausedBool,
  canResume: Boolean(entryObj.canResumeBool),
  statusCode: entryObj.statusCodeNum ?? null,
  statusText: entryObj.statusTextStr || "",
  errorMsg: entryObj.errorMsgStr || "",
  responseBodySnippet: entryObj.responseBodySnippetStr || "",
  createdAt: entryObj.createdAtNum
})

const getDownloadList = () => Array.from(downloadMap.values())
  .sort((a, b) => b.createdAtNum - a.createdAtNum)
  .map(serializeDownload)

const broadcastDownloads = (manager) => {
  if (!manager || !manager.io) {
    return
  }
  const downloadArr = getDownloadList()
  const browserAppArr = manager.getSummary().filter(a => a.type === "browser")
  for (const browserApp of browserAppArr) {
    manager.io.emit("app:dispatch", {
      appId: browserApp.id,
      action: "downloadsUpdated",
      args: {
        downloads: downloadArr
      }
    })
  }
}

const getUniqueFilePath = (targetFilePathStr) => {
  if (!fs.existsSync(targetFilePathStr)) {
    return targetFilePathStr
  }
  const dirStr = pathLib.dirname(targetFilePathStr)
  const extStr = pathLib.extname(targetFilePathStr)
  const baseStr = pathLib.basename(targetFilePathStr, extStr)
  let indexNum = 1
  while (indexNum < 1000) {
    const candidateStr = pathLib.join(dirStr, `${baseStr} (${indexNum})${extStr}`)
    if (!fs.existsSync(candidateStr)) {
      return candidateStr
    }
    indexNum++
  }
  return pathLib.join(dirStr, `${baseStr}_${Date.now()}${extStr}`)
}

const parseFilenameFromDisposition = (dispositionStr) => {
  if (!dispositionStr) {
    return ""
  }
  const utf8Match = dispositionStr.match(/filename\*\s*=\s*(?:UTF-8''|utf-8'')([^;\n]+)/i)
  if (utf8Match && utf8Match[1]) {
    try {
      return pathLib.basename(decodeURIComponent(utf8Match[1].trim().replace(/^"|"$/g, "")))
    } catch (err) {
      console.error("[BrowserBackend] 解析 UTF-8 Content-Disposition 文件名失败:", err)
    }
  }
  const plainMatch = dispositionStr.match(/filename\s*=\s*"?([^";\n]+)"?/i)
  if (plainMatch && plainMatch[1]) {
    return pathLib.basename(plainMatch[1].trim())
  }
  return ""
}

const inferFilenameFromUrl = (urlStr) => {
  try {
    const parsedUrl = new URL(urlStr)
    const rawNameStr = decodeURIComponent(pathLib.basename(parsedUrl.pathname || ""))
    if (rawNameStr && rawNameStr !== "/" && rawNameStr !== ".") {
      return rawNameStr
    }
  } catch (err) {
    console.error("[BrowserBackend] 解析下载 URL 文件名失败:", err)
  }
  return `download_${Date.now()}`
}

const resolveFetchSavePath = (requestedSavePathStr, rawFilenameStr, electronApp) => {
  if (requestedSavePathStr) {
    const isDirLikeBool = requestedSavePathStr.endsWith(pathLib.sep)
      || requestedSavePathStr.endsWith("/")
      || (fs.existsSync(requestedSavePathStr) && fs.statSync(requestedSavePathStr).isDirectory())
    return isDirLikeBool
      ? getUniqueFilePath(pathLib.join(requestedSavePathStr, rawFilenameStr))
      : requestedSavePathStr
  }
  const downloadsDirStr = electronApp ? electronApp.getPath("downloads") : process.cwd()
  return getUniqueFilePath(pathLib.join(downloadsDirStr, rawFilenameStr))
}

const readLimitedText = async (res, maxBytesNum) => {
  if (!res.body || typeof res.body.getReader !== "function") {
    const rawTextStr = await res.text()
    return rawTextStr.slice(0, maxBytesNum)
  }
  const reader = res.body.getReader()
  const chunkArr = []
  let totalBytesNum = 0
  try {
    while (totalBytesNum < maxBytesNum) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      if (value && value.byteLength > 0) {
        const remainNum = maxBytesNum - totalBytesNum
        const sliceBuf = value.byteLength > remainNum
          ? Buffer.from(value.buffer, value.byteOffset, remainNum)
          : Buffer.from(value)
        chunkArr.push(sliceBuf)
        totalBytesNum += sliceBuf.byteLength
      }
    }
  } finally {
    try {
      await reader.cancel()
    } catch (cancelErr) {
      console.error("[BrowserBackend] 关闭错误响应流失败:", cancelErr)
    }
  }
  return Buffer.concat(chunkArr).toString("utf8")
}

const formatErrorBodySnippet = (rawTextStr, contentTypeStr) => {
  const trimmedStr = String(rawTextStr || "").trim()
  if (!trimmedStr) {
    return ""
  }
  const isHtmlBool = /text\/html|application\/xhtml/i.test(contentTypeStr || "")
    || /^<!doctype\s+html|^<html\b/i.test(trimmedStr)
  if (!isHtmlBool) {
    return trimmedStr.slice(0, ERROR_BODY_MAX_CHARS)
  }
  const titleMatch = trimmedStr.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const titleStr = titleMatch ? titleMatch[1].replace(/\s+/g, " ").trim() : ""
  const bodyMatch = trimmedStr.match(/<body[^>]*>([\s\S]*?)<\/body>/i)
  const bodySourceStr = bodyMatch ? bodyMatch[1] : trimmedStr
  const plainTextStr = bodySourceStr
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
  const combinedStr = titleStr && !plainTextStr.startsWith(titleStr)
    ? `[${titleStr}] ${plainTextStr}`
    : (plainTextStr || titleStr)
  return combinedStr.slice(0, ERROR_BODY_MAX_CHARS)
}

const runFetchDownload = async (entryObj, manager, isResumeBool = false) => {
  const electronApp = electron.app || (electron.remote && electron.remote.app)
  const browserSession = electron.session.fromPartition(BROWSER_PARTITION)
  const abortController = new AbortController()
  entryObj.abortController = abortController
  entryObj.pauseRequestedBool = false
  entryObj.cancelRequestedBool = false
  entryObj.pausedBool = false
  entryObj.stateStr = "progressing"
  entryObj.errorMsgStr = ""
  entryObj.responseBodySnippetStr = ""
  broadcastDownloads(manager)

  let writeStream = null
  try {
    const headersObj = {}
    let resumeOffsetNum = 0
    if (isResumeBool && entryObj.savePathStr && fs.existsSync(entryObj.savePathStr)) {
      const statObj = fs.statSync(entryObj.savePathStr)
      if (statObj.size > 0) {
        resumeOffsetNum = statObj.size
        headersObj.Range = `bytes=${resumeOffsetNum}-`
      }
    }

    const res = await browserSession.fetch(entryObj.urlStr, {
      method: "GET",
      headers: headersObj,
      redirect: "follow",
      signal: abortController.signal
    })

    entryObj.statusCodeNum = res.status
    entryObj.statusTextStr = res.statusText || ""
    entryObj.finalUrlStr = res.url || entryObj.urlStr

    if (!res.ok) {
      let bodySnippetStr = ""
      try {
        const rawTextStr = await readLimitedText(res, ERROR_BODY_READ_BYTES)
        bodySnippetStr = formatErrorBodySnippet(rawTextStr, res.headers.get("content-type") || "")
      } catch (readErr) {
        console.error("[BrowserBackend] 读取下载错误响应体失败:", readErr)
      }
      entryObj.stateStr = "interrupted"
      entryObj.pausedBool = false
      entryObj.canResumeBool = true
      entryObj.errorMsgStr = `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""}`
      entryObj.responseBodySnippetStr = bodySnippetStr
      broadcastDownloads(manager)
      return
    }

    const isPartialBool = res.status === 206 && resumeOffsetNum > 0
    const dispositionNameStr = parseFilenameFromDisposition(res.headers.get("content-disposition") || "")
    const resolvedFilenameStr = dispositionNameStr || inferFilenameFromUrl(entryObj.finalUrlStr)

    if (!isPartialBool) {
      const targetSavePathStr = resolveFetchSavePath(entryObj.requestedSavePathStr, resolvedFilenameStr, electronApp)
      entryObj.savePathStr = targetSavePathStr
      entryObj.filenameStr = pathLib.basename(targetSavePathStr)
      entryObj.receivedBytesNum = 0
    }

    const contentLenNum = Number(res.headers.get("content-length") || 0)
    const contentRangeStr = res.headers.get("content-range") || ""
    const rangeTotalMatch = contentRangeStr.match(/\/(\d+)$/)
    if (rangeTotalMatch && Number(rangeTotalMatch[1]) > 0) {
      entryObj.totalBytesNum = Number(rangeTotalMatch[1])
    } else if (contentLenNum > 0) {
      entryObj.totalBytesNum = isPartialBool ? resumeOffsetNum + contentLenNum : contentLenNum
    }

    await fsP.mkdir(pathLib.dirname(entryObj.savePathStr), {
      recursive: true
    })
    writeStream = fs.createWriteStream(entryObj.savePathStr, {
      flags: isPartialBool ? "a" : "w"
    })
    entryObj.canResumeBool = true
    broadcastDownloads(manager)

    if (!res.body) {
      throw new Error("响应体为空")
    }

    const reader = res.body.getReader()
    let lastBroadcastNum = 0
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      if (value && value.byteLength > 0) {
        const chunkBuf = Buffer.from(value)
        if (!writeStream.write(chunkBuf)) {
          await new Promise((resolve, reject) => {
            writeStream.once("drain", resolve)
            writeStream.once("error", reject)
          })
        }
        entryObj.receivedBytesNum += chunkBuf.byteLength
        const nowNum = Date.now()
        if (nowNum - lastBroadcastNum >= 400) {
          lastBroadcastNum = nowNum
          broadcastDownloads(manager)
        }
      }
    }

    await new Promise((resolve, reject) => {
      writeStream.end(() => resolve())
      writeStream.once("error", reject)
    })
    writeStream = null
    entryObj.abortController = null
    entryObj.stateStr = "completed"
    entryObj.pausedBool = false
    entryObj.canResumeBool = false
    if (entryObj.totalBytesNum <= 0) {
      entryObj.totalBytesNum = entryObj.receivedBytesNum
    }
    broadcastDownloads(manager)
  } catch (err) {
    if (writeStream) {
      try {
        writeStream.destroy()
      } catch (closeErr) {
        console.error("[BrowserBackend] 关闭下载写入流失败:", closeErr)
      }
    }
    entryObj.abortController = null

    if (entryObj.cancelRequestedBool) {
      entryObj.stateStr = "cancelled"
      entryObj.pausedBool = false
      entryObj.canResumeBool = false
      if (entryObj.savePathStr && fs.existsSync(entryObj.savePathStr)) {
        try {
          fs.unlinkSync(entryObj.savePathStr)
        } catch (unlinkErr) {
          console.error("[BrowserBackend] 清理已取消下载文件失败:", unlinkErr)
        }
      }
      broadcastDownloads(manager)
      return
    }

    if (entryObj.pauseRequestedBool) {
      entryObj.stateStr = "progressing"
      entryObj.pausedBool = true
      entryObj.canResumeBool = true
      broadcastDownloads(manager)
      return
    }

    console.error("[BrowserBackend] fetch 下载异常:", err)
    entryObj.stateStr = "interrupted"
    entryObj.pausedBool = false
    entryObj.canResumeBool = true
    entryObj.errorMsgStr = err?.message || String(err)
    broadcastDownloads(manager)
  }
}

const getStandardChromeHeaders = () => {
  const chromeVerStr = process.versions.chrome || "138.0.0.0"
  const chromeMajorStr = chromeVerStr.split(".")[0]
  const platformStr = process.platform === "darwin"
    ? "Macintosh; Intel Mac OS X 10_15_7"
    : process.platform === "win32"
      ? "Windows NT 10.0; Win64; x64"
      : "X11; Linux x86_64"
  return {
    uaStr: `Mozilla/5.0 (${platformStr}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${chromeVerStr} Safari/537.36`,
    secChUaStr: `"Chromium";v="${chromeMajorStr}", "Google Chrome";v="${chromeMajorStr}", "Not=A?Brand";v="24"`
  }
}

export default {
  // 全局初始化 (每次 AppManager 加载/热重载时重新绑定，避免 HMR 监听脱节)
  setup({ manager }) {
    const electronApp = electron.app || (electron.remote && electron.remote.app)
    if (!electronApp) {
      console.error("[BrowserBackend] Electron app not found in setup")
      return
    }

    const browserSession = electron.session.fromPartition(BROWSER_PARTITION)

    // 1. 伪装标准 Chrome 请求头（每次 setup 覆盖注册，支持热重载）
    const { uaStr, secChUaStr } = getStandardChromeHeaders()
    browserSession.setUserAgent(uaStr)
    browserSession.webRequest.onBeforeSendHeaders((details, callback) => {
      const headersObj = details.requestHeaders || {}
      for (const keyStr of Object.keys(headersObj)) {
        const lowerStr = keyStr.toLowerCase()
        if (lowerStr === "user-agent") {
          headersObj[keyStr] = uaStr
        } else if (lowerStr === "sec-ch-ua") {
          headersObj[keyStr] = secChUaStr
        }
      }
      callback({
        requestHeaders: headersObj
      })
    })



    // 2. 限时权限请求审批（严格按 webContents.id 精准匹配对应浏览器窗口实例）
    browserSession.setPermissionRequestHandler(async (webContents, permission, callback, details) => {
      try {
        const targetAppIdStr = webContentsToAppIdMap.get(webContents.id) || ""
        if (!manager.io || !targetAppIdStr || !manager.get(targetAppIdStr)) {
          callback(false)
          return
        }

        const { idStr, promise } = createPending(PERMISSION_TIMEOUT_MS)
        manager.io.emit("app:dispatch", {
          appId: targetAppIdStr,
          action: "requestPermission",
          args: {
            requestId: idStr,
            permission,
            origin: details?.requestingUrl || webContents.getURL(),
            timeoutMs: PERMISSION_TIMEOUT_MS
          }
        })

        const resObj = await promise
        callback(Boolean(resObj && resObj.ok && resObj.allowed))
      } catch (err) {
        console.error("[BrowserBackend] 权限请求处理失败:", err)
        callback(false)
      }
    })

    // 3. 接管下载事件（先卸载旧 will-download 监听，保证 HMR 热重载后写入当前 downloadMap）
    browserSession.removeAllListeners("will-download")
    browserSession.on("will-download", (event, item) => {
      try {
        const itemUrlStr = item.getURL()
        const rawFilenameStr = item.getFilename() || `download_${Date.now()}`
        const downloadIdStr = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        const entryObj = {
          idStr: downloadIdStr,
          modeStr: "electron",
          filenameStr: rawFilenameStr,
          urlStr: itemUrlStr,
          finalUrlStr: itemUrlStr,
          requestedSavePathStr: "",
          savePathStr: item.getSavePath() || "",
          receivedBytesNum: item.getReceivedBytes() || 0,
          totalBytesNum: item.getTotalBytes() || 0,
          stateStr: "progressing",
          pausedBool: item.isPaused(),
          canResumeBool: typeof item.canResume === "function" ? item.canResume() : false,
          statusCodeNum: null,
          statusTextStr: "",
          errorMsgStr: "",
          responseBodySnippetStr: "",
          createdAtNum: Date.now(),
          item
        }
        downloadMap.set(downloadIdStr, entryObj)
        broadcastDownloads(manager)

        let lastBroadcastNum = 0
        item.on("updated", (e, state) => {
          entryObj.receivedBytesNum = item.getReceivedBytes() || 0
          entryObj.totalBytesNum = item.getTotalBytes() || 0
          entryObj.pausedBool = item.isPaused()
          entryObj.canResumeBool = typeof item.canResume === "function" ? item.canResume() : false
          entryObj.stateStr = state === "interrupted" ? "interrupted" : "progressing"
          const currentSavePathStr = item.getSavePath()
          if (currentSavePathStr) {
            entryObj.savePathStr = currentSavePathStr
            entryObj.filenameStr = pathLib.basename(currentSavePathStr)
          }

          const nowNum = Date.now()
          if (state === "interrupted" || nowNum - lastBroadcastNum >= 400) {
            lastBroadcastNum = nowNum
            broadcastDownloads(manager)
          }
        })

        item.once("done", (e, state) => {
          entryObj.receivedBytesNum = item.getReceivedBytes() || 0
          entryObj.totalBytesNum = item.getTotalBytes() || 0
          entryObj.pausedBool = false
          entryObj.canResumeBool = false
          entryObj.stateStr = state
          const finalPathStr = item.getSavePath()
          if (finalPathStr) {
            entryObj.savePathStr = finalPathStr
            entryObj.filenameStr = pathLib.basename(finalPathStr)
          }
          broadcastDownloads(manager)
        })
      } catch (err) {
        console.error("[BrowserBackend] will-download 处理失败:", err)
      }
    })

    // 4. 拦截 webview 弹窗与网页原生右键菜单（按具名函数清理旧监听，不污染 electronApp 属性）
    for (const existingListenerFn of electronApp.listeners("web-contents-created")) {
      if (existingListenerFn.name === "owoBrowserWebContentsCreated") {
        electronApp.removeListener("web-contents-created", existingListenerFn)
      }
    }

    const owoBrowserWebContentsCreated = (event, contents) => {
      if (contents.getType() !== "webview" || contents.session !== browserSession) {
        return
      }

      // 4.1 弹窗分流：OAuth/脚本弹窗保留 window.opener 同分区打开，普通外链由浏览器 App 打开
      contents.setWindowOpenHandler((details) => {
        const isOAuthOrPopupBool = !details.url
          || details.url === "about:blank"
          || details.disposition === "new-window"
          || /graph\.qq\.com|ptlogin2\.qq\.com|open\.weixin\.qq\.com|oauth|passport\.|login\.|accounts\./i.test(details.url)

        if (isOAuthOrPopupBool) {
          return {
            action: "allow",
            overrideBrowserWindowOptions: {
              width: 900,
              height: 680,
              autoHideMenuBar: true,
              webPreferences: {
                partition: BROWSER_PARTITION,
                nodeIntegration: false,
                contextIsolation: true
              }
            }
          }
        }

        if (details.url) {
          manager.launch("browser", {
            data: {
              url: details.url
            }
          })
        }
        return {
          action: "deny"
        }
      })

      // 4.2 原生右键菜单（全量走后端 trs 国际化）
      contents.on("context-menu", (ctxEvent, params) => {
        try {
          const templateArr = []

          if (params.selectionText) {
            templateArr.push({
              label: trs("浏览器/右键/复制", {
                cn: "复制",
                en: "Copy"
              }),
              click: () => contents.copy()
            })
          }

          if (params.isEditable) {
            templateArr.push(
              {
                label: trs("浏览器/右键/剪切", {
                  cn: "剪切",
                  en: "Cut"
                }),
                enabled: params.editFlags?.canCut,
                click: () => contents.cut()
              },
              {
                label: trs("浏览器/右键/复制", {
                  cn: "复制",
                  en: "Copy"
                }),
                enabled: params.editFlags?.canCopy,
                click: () => contents.copy()
              },
              {
                label: trs("浏览器/右键/粘贴", {
                  cn: "粘贴",
                  en: "Paste"
                }),
                enabled: params.editFlags?.canPaste,
                click: () => contents.paste()
              },
              {
                label: trs("浏览器/右键/全选", {
                  cn: "全选",
                  en: "Select All"
                }),
                click: () => contents.selectAll()
              }
            )
          }

          if (params.linkURL) {
            if (templateArr.length > 0) {
              templateArr.push({
                type: "separator"
              })
            }
            templateArr.push(
              {
                label: trs("浏览器/右键/新窗口打开链接", {
                  cn: "在新浏览器窗口打开链接",
                  en: "Open Link in New Browser Window"
                }),
                click: () => manager.launch("browser", {
                  data: {
                    url: params.linkURL
                  }
                })
              },
              {
                label: trs("浏览器/右键/复制链接", {
                  cn: "复制链接地址",
                  en: "Copy Link Address"
                }),
                click: () => electron.clipboard.writeText(params.linkURL)
              }
            )
          }

          if (params.mediaType === "image" && params.srcURL) {
            if (templateArr.length > 0) {
              templateArr.push({
                type: "separator"
              })
            }
            templateArr.push(
              {
                label: trs("浏览器/右键/图片另存为", {
                  cn: "图片另存为...",
                  en: "Save Image As..."
                }),
                click: () => contents.downloadURL(params.srcURL)
              },
              {
                label: trs("浏览器/右键/复制图片地址", {
                  cn: "复制图片地址",
                  en: "Copy Image Address"
                }),
                click: () => electron.clipboard.writeText(params.srcURL)
              }
            )
          }

          if (templateArr.length > 0) {
            templateArr.push({
              type: "separator"
            })
          }

          templateArr.push(
            {
              label: trs("浏览器/右键/后退", {
                cn: "后退",
                en: "Back"
              }),
              enabled: contents.navigationHistory ? contents.navigationHistory.canGoBack() : contents.canGoBack(),
              click: () => contents.navigationHistory ? contents.navigationHistory.goBack() : contents.goBack()
            },
            {
              label: trs("浏览器/右键/前进", {
                cn: "前进",
                en: "Forward"
              }),
              enabled: contents.navigationHistory ? contents.navigationHistory.canGoForward() : contents.canGoForward(),
              click: () => contents.navigationHistory ? contents.navigationHistory.goForward() : contents.goForward()
            },
            {
              label: trs("浏览器/右键/重新加载", {
                cn: "重新加载",
                en: "Reload"
              }),
              click: () => contents.reload()
            },
            {
              type: "separator"
            },
            {
              label: trs("浏览器/右键/检查元素", {
                cn: "检查元素",
                en: "Inspect Element"
              }),
              click: () => contents.inspectElement(params.x, params.y)
            }
          )

          const menu = electron.Menu.buildFromTemplate(templateArr)
          const hostWin = electron.BrowserWindow.fromWebContents(contents.hostWebContents || contents)
          menu.popup(hostWin ? { window: hostWin } : {})
        } catch (err) {
          console.error("[BrowserBackend] 弹出右键菜单失败:", err)
        }
      })

      // 4.3 网页销毁时自动清理实例映射
      contents.once("destroyed", () => {
        webContentsToAppIdMap.delete(contents.id)
      })
    }

    electronApp.on("web-contents-created", owoBrowserWebContentsCreated)
  },

  // 初始化 (每次启动 App 实例调用)
  init(app, manager) {
    app.data.url = app.data.url || "about:blank"
    app.data.title = ""
    app.data.content = ""
  },

  // 销毁
  destroy(app, manager) {
    for (const [wcIdNum, entryObj] of wsWatcherMap.entries()) {
      if (entryObj.browserAppIdStr === app.id) {
        cleanupWsWatcher(wcIdNum, manager, "onBrowserWsClosed", "browser_closed")
      }
    }
    for (const [wcIdNum, mappedAppIdStr] of webContentsToAppIdMap.entries()) {
      if (mappedAppIdStr === app.id) {
        webContentsToAppIdMap.delete(wcIdNum)
      }
    }
  },

  // 后端处理前端 appDispatch 与 AI 指令分发
  async dispatch({ app, action, args, appManager, io }) {
    switch (action) {
      case "resolvePermission": {
        const {
          requestId = "",
          allowed = false
        } = args || {}
        const resolvedBool = resolvePending(requestId, {
          ok: true,
          allowed: Boolean(allowed)
        })
        return {
          ok: true,
          msg: resolvedBool ? "权限审批结果已回传" : "权限请求已过期或不存在"
        }
      }

      case "resolveDispatch": {
        const {
          trackerId = "",
          res = {
            ok: false,
            msg: "空响应"
          }
        } = args || {}
        const resolvedBool = resolvePending(trackerId, res)
        return {
          ok: true,
          msg: resolvedBool ? "指令结果已回传" : "追踪请求已过期或不存在"
        }
      }

      case "openExternal": {
        try {
          const targetUrlStr = String(args?.url || "").trim()
          if (!/^https?:\/\//i.test(targetUrlStr)) {
            return {
              ok: false,
              msg: "仅支持在外部浏览器打开 http/https 链接"
            }
          }
          await electron.shell.openExternal(targetUrlStr)
          return {
            ok: true,
            msg: "已在系统默认浏览器打开"
          }
        } catch (err) {
          console.error("[BrowserBackend] 外部浏览器打开失败:", err)
          return {
            ok: false,
            msg: `外部打开失败: ${err.message}`
          }
        }
      }

      case "getDownloads": {
        return {
          ok: true,
          msg: "获取下载列表成功",
          data: getDownloadList()
        }
      }

      case "pauseDownload": {
        const entryObj = downloadMap.get(args?.id)
        if (!entryObj) {
          return {
            ok: false,
            msg: "未找到对应的下载任务"
          }
        }
        try {
          if (entryObj.modeStr === "fetch") {
            if (entryObj.stateStr === "progressing" && !entryObj.pausedBool && entryObj.abortController) {
              entryObj.pauseRequestedBool = true
              entryObj.abortController.abort()
            }
          } else if (entryObj.item && entryObj.stateStr === "progressing" && !entryObj.item.isPaused()) {
            entryObj.item.pause()
            entryObj.pausedBool = true
            broadcastDownloads(appManager)
          }
          return {
            ok: true,
            msg: "已暂停下载",
            data: getDownloadList()
          }
        } catch (err) {
          console.error("[BrowserBackend] 暂停下载失败:", err)
          return {
            ok: false,
            msg: `暂停失败: ${err.message}`
          }
        }
      }

      case "resumeDownload": {
        const entryObj = downloadMap.get(args?.id)
        if (!entryObj) {
          return {
            ok: false,
            msg: "未找到对应的下载任务"
          }
        }
        try {
          if (entryObj.modeStr === "fetch") {
            if (entryObj.stateStr === "completed") {
              return {
                ok: false,
                msg: "该下载任务已完成，无需继续",
                data: serializeDownload(entryObj)
              }
            }
            if (entryObj.stateStr === "progressing" && !entryObj.pausedBool) {
              return {
                ok: true,
                msg: "该下载任务正在进行中",
                data: getDownloadList()
              }
            }
            runFetchDownload(entryObj, appManager, true)
            return {
              ok: true,
              msg: "已异步继续/重试下载，请稍后查看下载列表进度",
              data: getDownloadList()
            }
          }

          if (entryObj.item && typeof entryObj.item.canResume === "function" && entryObj.item.canResume()) {
            entryObj.item.resume()
            entryObj.pausedBool = false
            entryObj.stateStr = "progressing"
            entryObj.canResumeBool = false
            broadcastDownloads(appManager)
            return {
              ok: true,
              msg: "已继续下载",
              data: getDownloadList()
            }
          }
          if (entryObj.stateStr === "interrupted" || entryObj.stateStr === "cancelled") {
            const retryUrlStr = entryObj.urlStr
            downloadMap.delete(entryObj.idStr)
            broadcastDownloads(appManager)
            const browserSession = electron.session.fromPartition(BROWSER_PARTITION)
            browserSession.downloadURL(retryUrlStr)
            return {
              ok: true,
              msg: "该任务不支持断点续传，已按原链接异步重新发起下载",
              data: getDownloadList()
            }
          }
          return {
            ok: false,
            msg: "该下载任务当前无法继续/恢复",
            data: serializeDownload(entryObj)
          }
        } catch (err) {
          console.error("[BrowserBackend] 恢复下载失败:", err)
          return {
            ok: false,
            msg: `恢复失败: ${err.message}`
          }
        }
      }

      case "cancelDownload": {
        const entryObj = downloadMap.get(args?.id)
        if (!entryObj) {
          return {
            ok: false,
            msg: "未找到对应的下载任务"
          }
        }
        try {
          if (entryObj.modeStr === "fetch") {
            entryObj.cancelRequestedBool = true
            if (entryObj.abortController) {
              entryObj.abortController.abort()
            } else {
              entryObj.stateStr = "cancelled"
              entryObj.pausedBool = false
              entryObj.canResumeBool = false
              if (entryObj.savePathStr && fs.existsSync(entryObj.savePathStr)) {
                try {
                  fs.unlinkSync(entryObj.savePathStr)
                } catch (unlinkErr) {
                  console.error("[BrowserBackend] 清理已取消下载文件失败:", unlinkErr)
                }
              }
              broadcastDownloads(appManager)
            }
          } else if (entryObj.item && (entryObj.stateStr === "progressing" || entryObj.stateStr === "interrupted")) {
            entryObj.item.cancel()
            entryObj.canResumeBool = false
            entryObj.pausedBool = false
            entryObj.stateStr = "cancelled"
            broadcastDownloads(appManager)
          }
          return {
            ok: true,
            msg: "已取消下载",
            data: getDownloadList()
          }
        } catch (err) {
          console.error("[BrowserBackend] 取消下载失败:", err)
          return {
            ok: false,
            msg: `取消失败: ${err.message}`
          }
        }
      }

      case "openDownloadFile": {
        const entryObj = downloadMap.get(args?.id)
        if (!entryObj || !entryObj.savePathStr) {
          return {
            ok: false,
            msg: "未找到可打开的下载文件"
          }
        }
        try {
          const openErrStr = await electron.shell.openPath(entryObj.savePathStr)
          if (openErrStr) {
            return {
              ok: false,
              msg: `打开文件失败: ${openErrStr}`
            }
          }
          return {
            ok: true,
            msg: "已打开文件"
          }
        } catch (err) {
          console.error("[BrowserBackend] 打开下载文件失败:", err)
          return {
            ok: false,
            msg: `打开文件失败: ${err.message}`
          }
        }
      }

      case "openDownloadFolder": {
        try {
          const entryObj = args?.id ? downloadMap.get(args.id) : null
          if (entryObj && entryObj.savePathStr && fs.existsSync(entryObj.savePathStr)) {
            electron.shell.showItemInFolder(entryObj.savePathStr)
            return {
              ok: true,
              msg: "已在文件管理器中定位文件"
            }
          }
          const electronApp = electron.app || (electron.remote && electron.remote.app)
          const downloadsDirStr = electronApp.getPath("downloads")
          await electron.shell.openPath(downloadsDirStr)
          return {
            ok: true,
            msg: "已打开系统下载目录"
          }
        } catch (err) {
          console.error("[BrowserBackend] 打开下载目录失败:", err)
          return {
            ok: false,
            msg: `打开下载目录失败: ${err.message}`
          }
        }
      }

      case "clearDownloads": {
        for (const [idStr, entryObj] of downloadMap.entries()) {
          if (entryObj.stateStr !== "progressing") {
            downloadMap.delete(idStr)
          }
        }
        broadcastDownloads(appManager)
        return {
          ok: true,
          msg: "已清空非进行中的下载记录",
          data: getDownloadList()
        }
      }

      case "downloadUrl": {
        try {
          const targetUrlStr = String(args?.url || "").trim()
          if (!/^https?:\/\//i.test(targetUrlStr)) {
            return {
              ok: false,
              msg: "下载地址必须以 http:// 或 https:// 开头"
            }
          }
          const savePathStr = String(args?.savePath || "").trim()
          if (savePathStr) {
            const parentDirStr = savePathStr.endsWith(pathLib.sep) || savePathStr.endsWith("/")
              ? savePathStr
              : pathLib.dirname(savePathStr)
            await fsP.mkdir(parentDirStr, {
              recursive: true
            })
          }

          const electronApp = electron.app || (electron.remote && electron.remote.app)
          const initialFilenameStr = inferFilenameFromUrl(targetUrlStr)
          const initialSavePathStr = resolveFetchSavePath(savePathStr, initialFilenameStr, electronApp)
          const downloadIdStr = `dl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
          const entryObj = {
            idStr: downloadIdStr,
            modeStr: "fetch",
            filenameStr: pathLib.basename(initialSavePathStr),
            urlStr: targetUrlStr,
            finalUrlStr: targetUrlStr,
            requestedSavePathStr: savePathStr,
            savePathStr: initialSavePathStr,
            receivedBytesNum: 0,
            totalBytesNum: 0,
            stateStr: "progressing",
            pausedBool: false,
            canResumeBool: true,
            statusCodeNum: null,
            statusTextStr: "",
            errorMsgStr: "",
            responseBodySnippetStr: "",
            createdAtNum: Date.now(),
            abortController: null,
            pauseRequestedBool: false,
            cancelRequestedBool: false,
            item: null
          }
          downloadMap.set(downloadIdStr, entryObj)
          runFetchDownload(entryObj, appManager, false)

          return {
            ok: true,
            msg: "下载任务已通过浏览器会话异步发起，请调用 browserDownloadManage(action='list') 查看下载进度与状态",
            data: serializeDownload(entryObj)
          }
        } catch (err) {
          console.error("[BrowserBackend] downloadUrl 失败:", err)
          return {
            ok: false,
            msg: `下载失败: ${err.message}`,
            rawResponse: {
              error: err.message,
              stack: err.stack || ""
            }
          }
        }
      }

      case "registerWebContents": {
        const webContentsIdNum = Number(args?.webContentsId || 0)
        if (!webContentsIdNum) {
          return {
            ok: false,
            msg: "缺少有效的 webContentsId"
          }
        }
        for (const [wcIdNum, mappedAppIdStr] of webContentsToAppIdMap.entries()) {
          if (mappedAppIdStr === app.id && wcIdNum !== webContentsIdNum) {
            webContentsToAppIdMap.delete(wcIdNum)
          }
        }
        webContentsToAppIdMap.set(webContentsIdNum, app.id)
        return {
          ok: true,
          msg: "已绑定浏览器实例与网页内核"
        }
      }

      case "setMuted": {
        try {
          const {
            webContentsId = 0,
            muted = false
          } = args || {}
          const contents = electron.webContents.fromId(webContentsId)
          if (!contents) {
            return {
              ok: false,
              msg: "未找到对应的 webContents 实例"
            }
          }
          contents.setAudioMuted(Boolean(muted))
          return {
            ok: true,
            msg: "已更新静音状态",
            data: {
              muted: contents.isAudioMuted()
            }
          }
        } catch (err) {
          console.error("[BrowserBackend] setMuted 失败:", err)
          return {
            ok: false,
            msg: `切换静音失败: ${err.message}`
          }
        }
      }

      case "toggleDevTools": {
        const { mainWebContentsId } = args || {}
        try {
          if (!mainWebContentsId) {
            return {
              ok: false,
              msg: "缺少 mainWebContentsId"
            }
          }
          const mainContents = electron.webContents.fromId(mainWebContentsId)
          if (!mainContents) {
            return {
              ok: false,
              msg: "未找到对应的 WebContents 实例"
            }
          }
          if (mainContents.isDevToolsOpened()) {
            mainContents.closeDevTools()
            return {
              ok: true,
              msg: "DevTools 已关闭"
            }
          }
          mainContents.openDevTools({
            mode: "detach"
          })
          return {
            ok: true,
            msg: "DevTools 开启成功"
          }
        } catch (err) {
          console.error("[BrowserBackend] DevTools 操作失败:", err)
          return {
            ok: false,
            msg: `DevTools 操作失败: ${err.message}`
          }
        }
      }

      case "updateState":
        if (args.url) app.data.url = args.url
        if (args.title) app.data.title = args.title
        if (args.content) app.data.content = args.content
        return {
          ok: true,
          msg: "状态更新成功"
        }

      case "getState":
        return {
          ok: true,
          msg: "获取实时状态成功",
          data: app.data
        }

      case "getCookies": {
        try {
          const resObj = await dispatchToFrontend(io, app.id, "getCookies", args, 10000)
          if (!resObj.ok) {
            return resObj
          }

          const { webContentsId } = resObj
          if (!webContentsId) {
            return {
              ok: false,
              msg: "未获取到 webContentsId"
            }
          }

          const contents = electron.webContents.fromId(webContentsId)
          if (!contents) {
            return {
              ok: false,
              msg: "未找到对应的 webContents 实例"
            }
          }

          const cookieArr = await contents.session.cookies.get({
            url: contents.getURL()
          })
          const cookieStr = cookieArr.map(c => `${c.name}=${c.value}`).join("; ")
          return {
            ok: true,
            msg: "获取 Cookies 成功",
            data: {
              cookieString: cookieStr,
              cookies: cookieArr
            }
          }
        } catch (err) {
          console.error("[BrowserBackend] 获取 Cookies 失败:", err)
          return {
            ok: false,
            msg: `获取 Cookies 失败: ${err.message}`
          }
        }
      }

      case "getHTMLWithFrames": {
        try {
          const trackerResObj = await dispatchToFrontend(io, app.id, "getWebContentsId", args, 15000)
          if (!trackerResObj.ok) {
            return trackerResObj
          }

          const { webContentsId } = trackerResObj
          if (!webContentsId) {
            return {
              ok: false,
              msg: "未获取到 webContentsId"
            }
          }

          const contents = electron.webContents.fromId(webContentsId)
          if (!contents) {
            return {
              ok: false,
              msg: "未找到对应的 webContents 实例"
            }
          }

          const frameArr = contents.mainFrame.framesInSubtree
          const frameResultArr = await Promise.all(frameArr.map(async (frame) => {
            try {
              const htmlStr = await frame.executeJavaScript("document.documentElement.outerHTML")
              return {
                url: frame.url || (typeof frame.getURL === "function" ? frame.getURL() : ""),
                isMain: frame.parent === null,
                html: htmlStr
              }
            } catch (err) {
              console.error("[BrowserBackend] 获取框架 HTML 失败:", err)
              return {
                url: frame.url || (typeof frame.getURL === "function" ? frame.getURL() : "未知"),
                isMain: frame.parent === null,
                html: `<!-- 获取框架 HTML 失败 (Error: ${err.message || String(err)}) -->`
              }
            }
          }))

          return {
            ok: true,
            msg: "获取多框架 HTML 成功",
            data: frameResultArr
          }
        } catch (err) {
          console.error("[BrowserBackend] 获取多框架 HTML 失败:", err)
          return {
            ok: false,
            msg: `获取多框架 HTML 失败: ${err.message}`
          }
        }
      }

      case "navigate":
      case "getContent":
      case "getHTML":
      case "executeJS":
      case "click":
      case "type":
      case "pressKey":
      case "screenshot":
      case "scroll": {
        try {
          return await dispatchToFrontend(io, app.id, action, args, 30000)
        } catch (err) {
          console.error(`[BrowserBackend] 分发动作 ${action} 失败:`, err)
          return {
            ok: false,
            msg: `指令执行失败: ${err.message}`
          }
        }
      }

      case "subscribeWsFrames": {
        try {
          const subscriberAppIdStr = String(args?.subscriberAppId || "").trim()
          if (!subscriberAppIdStr) {
            return {
              ok: false,
              msg: "缺少 subscriberAppId"
            }
          }
          let contents = findWebContentsByAppId(app.id)
          if (!contents) {
            const wcResObj = await dispatchToFrontend(io, app.id, "getWebContentsId", {}, 8000)
            const wcIdNum = Number(wcResObj?.webContentsId || 0)
            if (wcResObj?.ok && wcIdNum) {
              webContentsToAppIdMap.set(wcIdNum, app.id)
              contents = electron.webContents.fromId(wcIdNum)
            }
          }
          if (!contents || contents.isDestroyed()) {
            return {
              ok: false,
              msg: "浏览器网页尚未就绪，请等待页面加载完成后重试"
            }
          }

          const wcIdNum = contents.id
          let entryObj = wsWatcherMap.get(wcIdNum)
          if (!entryObj) {
            if (!contents.debugger.isAttached()) {
              contents.debugger.attach("1.3")
            }
            await contents.debugger.sendCommand("Network.enable")

            const subscribersSet = new Set()
            const onMessageFn = (_evt, methodStr, paramsObj) => {
              if (methodStr === "Network.webSocketFrameReceived") {
                const payloadBase64Str = String(paramsObj?.response?.payloadData || "")
                if (!payloadBase64Str) {
                  return
                }
                const reqIdStr = String(paramsObj?.requestId || "")
                const opcodeNum = Number(paramsObj?.response?.opcode ?? 0)
                const curUrlStr = contents && !contents.isDestroyed() ? contents.getURL() : ""
                for (const subIdStr of Array.from(subscribersSet)) {
                  if (!appManager.get(subIdStr)) {
                    subscribersSet.delete(subIdStr)
                    continue
                  }
                  appManager.dispatch(subIdStr, "onBrowserWsFrame", {
                    browserAppId: app.id,
                    requestId: reqIdStr,
                    payloadBase64: payloadBase64Str,
                    opcode: opcodeNum,
                    url: curUrlStr
                  }).catch((err) => {
                    console.error(`[BrowserBackend] 推送 WS 帧至 ${subIdStr} 失败:`, err)
                  })
                }
                if (subscribersSet.size === 0) {
                  cleanupWsWatcher(wcIdNum, appManager)
                }
                return
              }
              if (methodStr === "Network.webSocketClosed") {
                const reqIdStr = String(paramsObj?.requestId || "")
                for (const subIdStr of Array.from(subscribersSet)) {
                  if (!appManager.get(subIdStr)) {
                    subscribersSet.delete(subIdStr)
                    continue
                  }
                  appManager.dispatch(subIdStr, "onBrowserWsSocketClosed", {
                    browserAppId: app.id,
                    requestId: reqIdStr
                  }).catch((err) => {
                    console.error(`[BrowserBackend] 推送 WS 断开事件至 ${subIdStr} 失败:`, err)
                  })
                }
              }
            }
            const onDetachFn = (_evt, reasonStr) => {
              cleanupWsWatcher(wcIdNum, appManager, "onBrowserWsDetached", String(reasonStr || "detached"))
            }

            contents.debugger.on("message", onMessageFn)
            contents.debugger.on("detach", onDetachFn)
            contents.once("destroyed", () => {
              cleanupWsWatcher(wcIdNum, appManager, "onBrowserWsClosed", "destroyed")
            })

            entryObj = {
              contents,
              browserAppIdStr: app.id,
              subscribersSet,
              onMessageFn,
              onDetachFn
            }
            wsWatcherMap.set(wcIdNum, entryObj)
          }

          entryObj.subscribersSet.add(subscriberAppIdStr)
          return {
            ok: true,
            msg: "已挂载浏览器 WebSocket 帧旁观",
            data: {
              browserAppId: app.id,
              webContentsId: wcIdNum,
              url: contents.getURL(),
              title: contents.getTitle()
            }
          }
        } catch (err) {
          console.error("[BrowserBackend] subscribeWsFrames 失败:", err)
          return {
            ok: false,
            msg: `挂载浏览器 WebSocket 帧旁观失败: ${err?.message || String(err)}`
          }
        }
      }

      case "unsubscribeWsFrames": {
        try {
          const subscriberAppIdStr = String(args?.subscriberAppId || "").trim()
          if (!subscriberAppIdStr) {
            return {
              ok: false,
              msg: "缺少 subscriberAppId"
            }
          }
          for (const [wcIdNum, entryObj] of wsWatcherMap.entries()) {
            if (entryObj.browserAppIdStr === app.id) {
              entryObj.subscribersSet.delete(subscriberAppIdStr)
              if (entryObj.subscribersSet.size === 0) {
                cleanupWsWatcher(wcIdNum, appManager)
              }
            }
          }
          return {
            ok: true,
            msg: "已取消浏览器 WebSocket 帧旁观"
          }
        } catch (err) {
          console.error("[BrowserBackend] unsubscribeWsFrames 失败:", err)
          return {
            ok: false,
            msg: `取消订阅失败: ${err?.message || String(err)}`
          }
        }
      }

      default:
        return {
          ok: false,
          msg: "未知的操作"
        }
    }
  }
}
