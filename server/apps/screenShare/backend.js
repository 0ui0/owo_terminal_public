import electron from "electron"
import axios from "axios"
import { execFile } from "child_process"
import { promisify } from "util"
import fsP from "fs/promises"
import os from "os"
import pathLib from "path"
import tempPath from "../../tools/tempPath.js"
import ioServer from "../../ioServer/ioServer.js"
import sendChatMessage from "../../crossFuncs/sendChatMessage.js"

const execFileAsync = promisify(execFile)

const MAX_HISTORY_COUNT = 12
const FRAME_REQUEST_TIMEOUT_MS = 1800

// 按实例 appId 完全隔离状态（严禁单例，支持多窗口/多智能体并行共享不同画面）
const instanceStateMap = new Map()

// 等待指定实例前端实时 <video> 回传帧的回调表
const pendingFrameMap = new Map()

const createDefaultState = (targetListIdNum = 0) => ({
  sharingEnabled: false,
  selectedSourceId: "",
  selectedSourceName: "",
  selectedSourceType: "screen",
  targetListId: Number(targetListIdNum) || 0,
  lastCapture: null,
  history: []
})

const getInstanceState = (appIdStr, fallbackListIdNum = 0) => {
  const keyStr = String(appIdStr || "")
  if (!instanceStateMap.has(keyStr)) {
    instanceStateMap.set(keyStr, createDefaultState(fallbackListIdNum))
  }
  return instanceStateMap.get(keyStr)
}

const getScreenPermissionStatus = () => {
  if (process.platform !== "darwin") {
    return "granted"
  }
  try {
    if (electron?.systemPreferences?.getMediaAccessStatus) {
      return electron.systemPreferences.getMediaAccessStatus("screen") || "unknown"
    }
  } catch (err) {
    console.error("[ScreenShare] 查询屏幕录制权限失败:", err)
  }
  return "unknown"
}

const buildStateSnapshot = (appIdStr) => {
  const stateObj = getInstanceState(appIdStr)
  return {
    appId: appIdStr,
    sharingEnabled: stateObj.sharingEnabled,
    selectedSourceId: stateObj.selectedSourceId,
    selectedSourceName: stateObj.selectedSourceName,
    selectedSourceType: stateObj.selectedSourceType,
    targetListId: stateObj.targetListId,
    permissionStatus: getScreenPermissionStatus(),
    platform: process.platform,
    lastCapture: stateObj.lastCapture ? { ...stateObj.lastCapture } : null,
    history: stateObj.history.slice(0, MAX_HISTORY_COUNT)
  }
}

const broadcastState = (manager, appIdStr) => {
  if (!manager || !manager.io || !appIdStr) {
    return
  }
  manager.io.emit("app:dispatch", {
    appId: appIdStr,
    action: "stateUpdated",
    args: buildStateSnapshot(appIdStr)
  })
}

const uploadPngBufferToAttachmentApi = async (pngBuf, widthNum = 0, heightNum = 0) => {
  const portNum = ioServer.server?.info?.port
  if (!portNum) {
    throw new Error("无法获取后端服务端口，无法调用附件上传接口")
  }

  const formData = new FormData()
  formData.append("file", new Blob([pngBuf], { type: "image/png" }), `screenshare_${Date.now()}.png`)

  const uploadRes = await axios.post(`http://localhost:${portNum}/api/attachments/set`, formData, {
    timeout: 30000
  })
  if (!uploadRes?.data?.id) {
    throw new Error("附件上传接口未返回有效的附件 ID")
  }

  return {
    id: uploadRes.data.id,
    filename: uploadRes.data.filename || uploadRes.data.id,
    url: uploadRes.data.url || `/attachment/${uploadRes.data.id}`,
    type: uploadRes.data.type || "image",
    width: widthNum,
    height: heightNum,
    timestamp: Date.now()
  }
}

const saveNativeImageAsAttachment = async (nativeImg, cropRatioObj = null) => {
  let targetImg = nativeImg
  const origSizeObj = targetImg?.getSize?.()
  if (!origSizeObj || origSizeObj.width <= 0 || origSizeObj.height <= 0) {
    throw new Error("捕获到的画面为空（请检查系统屏幕录制权限）")
  }

  // 支持前端传入归一化选区 { x, y, width, height } (0~1)
  if (cropRatioObj && typeof cropRatioObj === "object") {
    const rxNum = Math.max(0, Math.min(1, Number(cropRatioObj.x) || 0))
    const ryNum = Math.max(0, Math.min(1, Number(cropRatioObj.y) || 0))
    const rwNum = Math.max(0, Math.min(1 - rxNum, Number(cropRatioObj.width) || 0))
    const rhNum = Math.max(0, Math.min(1 - ryNum, Number(cropRatioObj.height) || 0))
    const cropWNum = Math.max(16, Math.round(origSizeObj.width * rwNum))
    const cropHNum = Math.max(16, Math.round(origSizeObj.height * rhNum))
    const cropXNum = Math.min(origSizeObj.width - cropWNum, Math.max(0, Math.round(origSizeObj.width * rxNum)))
    const cropYNum = Math.min(origSizeObj.height - cropHNum, Math.max(0, Math.round(origSizeObj.height * ryNum)))
    if (rwNum > 0.01 && rhNum > 0.01) {
      targetImg = targetImg.crop({
        x: cropXNum,
        y: cropYNum,
        width: cropWNum,
        height: cropHNum
      })
    }
  }

  const croppedSizeObj = targetImg.getSize()
  const pngBuf = targetImg.toPNG()
  return uploadPngBufferToAttachmentApi(pngBuf, croppedSizeObj.width, croppedSizeObj.height)
}

const saveDataUrlAsAttachment = async (dataUrlStr, cropRatioObj = null) => {
  const nativeImg = electron.nativeImage.createFromDataURL(String(dataUrlStr || ""))
  if (!nativeImg || nativeImg.isEmpty()) {
    throw new Error("无效的视频帧图像数据")
  }
  return saveNativeImageAsAttachment(nativeImg, cropRatioObj)
}

const fetchDesktopSources = async (thumbWidthNum = 384, thumbHeightNum = 216, typesArr = ["screen", "window"]) => {
  if (!electron?.desktopCapturer?.getSources) {
    throw new Error("当前运行环境不支持 Electron desktopCapturer")
  }
  try {
    const sourceArr = await electron.desktopCapturer.getSources({
      types: typesArr,
      thumbnailSize: {
        width: thumbWidthNum,
        height: thumbHeightNum
      },
      fetchWindowIcons: false
    })
    return sourceArr
  } catch (err) {
    const rawMsgStr = err?.message || String(err || "未知错误")
    const permStr = getScreenPermissionStatus()
    if (process.platform === "darwin" && permStr !== "granted") {
      throw new Error(`未获得 macOS「屏幕录制」权限（当前状态: ${permStr}），请在系统设置 → 隐私与安全性 → 录屏与系统录音中勾选启动终端并重启`)
    }
    throw new Error(`获取桌面画面失败：${rawMsgStr}`)
  }
}

// 向指定实例已连接的 Electron 前端实时 <video> 请求当前帧
const requestLiveFrameFromFrontend = (appManager, appIdStr, cropRatioObj = null) => {
  if (!appManager?.io || !appIdStr) {
    return Promise.resolve(null)
  }
  const trackerIdStr = `ss_frame_${appIdStr}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
  return new Promise((resolve) => {
    const timerNum = setTimeout(() => {
      pendingFrameMap.delete(trackerIdStr)
      resolve(null)
    }, FRAME_REQUEST_TIMEOUT_MS)

    pendingFrameMap.set(trackerIdStr, {
      resolve: (resObj) => {
        clearTimeout(timerNum)
        pendingFrameMap.delete(trackerIdStr)
        resolve(resObj)
      }
    })

    appManager.io.emit("app:dispatch", {
      appId: appIdStr,
      action: "grabVideoFrame",
      trackerId: trackerIdStr,
      args: {
        crop: cropRatioObj || null
      }
    })
  })
}

// macOS 原生 screencapture 兜底（兼容整屏与指定窗口，且支持手机浏览器远程访问）
const captureViaMacOsScreencapture = async (sourceIdStr = "") => {
  if (process.platform !== "darwin") {
    return null
  }
  const tmpFileStr = pathLib.join(os.tmpdir(), `owo_ss_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.png`)
  try {
    const cliArgsArr = ["-x", "-t", "png"]
    const winMatch = /^window:(\d+):/.exec(String(sourceIdStr || ""))
    if (winMatch && winMatch[1]) {
      cliArgsArr.push("-o", "-l", winMatch[1])
    }
    cliArgsArr.push(tmpFileStr)

    await execFileAsync("/usr/sbin/screencapture", cliArgsArr, { timeout: 8000 })
    const nativeImg = electron.nativeImage.createFromPath(tmpFileStr)
    if (nativeImg && !nativeImg.isEmpty()) {
      const sizeObj = nativeImg.getSize()
      if (sizeObj.width > 0 && sizeObj.height > 0) {
        return nativeImg
      }
    }
    return null
  } catch (err) {
    console.warn("[ScreenShare] macOS screencapture 兜底失败:", err?.message || err)
    return null
  } finally {
    await fsP.unlink(tmpFileStr).catch(() => {})
  }
}

// 宿主机端兜底抓图（手机浏览器远程控制或前端无实时流时使用）
const captureNativeImageOnHost = async (stateObj, requestedIdStr = "") => {
  const targetTypeStr = requestedIdStr.startsWith("window:")
    ? "window"
    : (requestedIdStr.startsWith("screen:") ? "screen" : "")
  const typesArr = targetTypeStr ? [targetTypeStr] : ["screen", "window"]

  let matchedMetaObj = {
    id: requestedIdStr || stateObj.selectedSourceId || "screen:0:0",
    name: stateObj.selectedSourceName || "整个屏幕"
  }

  try {
    const rawArr = await fetchDesktopSources(1280, 720, typesArr)
    if (rawArr && rawArr.length > 0) {
      const matchedObj = (requestedIdStr && rawArr.find((s) => s.id === requestedIdStr))
        || rawArr.find((s) => s.id.startsWith("screen:"))
        || rawArr[0]
      if (matchedObj) {
        matchedMetaObj = {
          id: matchedObj.id,
          name: matchedObj.name || matchedObj.id
        }
        const sizeObj = matchedObj.thumbnail?.getSize?.()
        if (sizeObj && sizeObj.width > 0 && sizeObj.height > 0) {
          return {
            nativeImg: matchedObj.thumbnail,
            meta: matchedMetaObj
          }
        }
      }
    }
  } catch (err) {
    console.warn("[ScreenShare] desktopCapturer 抓图异常，尝试系统兜底:", err?.message || err)
  }

  const macImg = await captureViaMacOsScreencapture(matchedMetaObj.id)
  if (macImg) {
    return {
      nativeImg: macImg,
      meta: matchedMetaObj
    }
  }

  throw new Error("捕获到的画面为空（请检查系统屏幕录制权限，或确认目标窗口未被最小化）")
}

export default {
  async init(app) {
    const ownerListIdNum = Number(app.data?.listId ?? app.data?.targetListId ?? 0) || 0
    app.data.listId = ownerListIdNum
    const stateObj = getInstanceState(app.id, ownerListIdNum)
    stateObj.targetListId = ownerListIdNum
    app.data.ready = true
  },

  async destroy(app) {
    instanceStateMap.delete(String(app.id || ""))
  },

  async dispatch({ app, action, args, appManager }) {
    const appIdStr = String(app?.id || "")
    const stateObj = getInstanceState(appIdStr, app?.data?.targetListId)
    try {
      switch (action) {
        case "getState": {
          return {
            ok: true,
            msg: "获取共享屏幕状态成功",
            data: buildStateSnapshot(appIdStr)
          }
        }

        case "resolveVideoFrame": {
          const trackerIdStr = String(args?.trackerId || "")
          const pendingObj = pendingFrameMap.get(trackerIdStr)
          if (pendingObj) {
            pendingObj.resolve(args?.res || { ok: false })
          }
          return { ok: true }
        }

        case "listSources": {
          const thumbWNum = Math.max(160, Math.min(1280, Number(args?.width) || 400))
          const thumbHNum = Math.max(90, Math.min(720, Number(args?.height) || 240))
          const rawArr = await fetchDesktopSources(thumbWNum, thumbHNum, ["screen", "window"])
          const listArr = rawArr.map((srcObj) => ({
            id: srcObj.id,
            name: srcObj.name || srcObj.id,
            kind: srcObj.id.startsWith("screen:") ? "screen" : "window",
            thumbnailDataUrl: args?.includeThumbnails === false ? "" : srcObj.thumbnail.toDataURL()
          }))

          if (!stateObj.selectedSourceId && listArr.length > 0) {
            const firstScreenObj = listArr.find((item) => item.kind === "screen") || listArr[0]
            stateObj.selectedSourceId = firstScreenObj.id
            stateObj.selectedSourceName = firstScreenObj.name
            stateObj.selectedSourceType = firstScreenObj.kind
            broadcastState(appManager, appIdStr)
          }

          return {
            ok: true,
            msg: "获取可用画面列表成功",
            data: listArr
          }
        }

        case "setShareState": {
          if (args?.sharingEnabled !== undefined) {
            stateObj.sharingEnabled = Boolean(args.sharingEnabled)
          }
          if (args?.selectedSourceId !== undefined) {
            stateObj.selectedSourceId = String(args.selectedSourceId || "")
          }
          if (args?.selectedSourceName !== undefined) {
            stateObj.selectedSourceName = String(args.selectedSourceName || "")
          }
          if (args?.selectedSourceType !== undefined) {
            stateObj.selectedSourceType = String(args.selectedSourceType || "screen")
          }
          if (args?.targetListId !== undefined) {
            const nextListIdNum = Number(args.targetListId) || 0
            stateObj.targetListId = nextListIdNum
            if (app?.data) {
              app.data.listId = nextListIdNum
            }
          }
          broadcastState(appManager, appIdStr)
          return {
            ok: true,
            msg: "已更新共享屏幕状态",
            data: buildStateSnapshot(appIdStr)
          }
        }

        case "captureNow": {
          // 严格锁定：AI 调用只允许截取当前实例中用户选中的共享画面
          const requestedIdStr = args?.fromAi
            ? String(stateObj.selectedSourceId || "")
            : String(args?.sourceId || stateObj.selectedSourceId || "")

          let captureObj = null
          let sourceMetaObj = {
            id: requestedIdStr || stateObj.selectedSourceId || "screen:0:0",
            name: stateObj.selectedSourceName || "整个屏幕"
          }

          // 1. 若前端直接传来了实时 <video> 帧，直接走附件上传接口
          if (args?.frameDataUrl && typeof args.frameDataUrl === "string") {
            captureObj = await saveDataUrlAsAttachment(args.frameDataUrl, null)
          }

          // 2. 若未直传（如 AI 主动调工具），优先向当前实例的桌面端实时 <video> 取帧
          if (!captureObj && !args?.skipFrontendFrame) {
            const liveFrameRes = await requestLiveFrameFromFrontend(appManager, appIdStr, args?.crop || null)
            if (liveFrameRes?.ok && liveFrameRes.dataUrl) {
              captureObj = await saveDataUrlAsAttachment(liveFrameRes.dataUrl, null)
            }
          }

          // 3. 兜底：宿主机后端直接抓图（兼容手机浏览器远程访问、桌面窗口最小化等场景）
          if (!captureObj) {
            const hostRes = await captureNativeImageOnHost(stateObj, requestedIdStr)
            sourceMetaObj = hostRes.meta
            captureObj = await saveNativeImageAsAttachment(hostRes.nativeImg, args?.crop || null)
          }

          captureObj.sourceId = sourceMetaObj.id
          captureObj.sourceName = sourceMetaObj.name || sourceMetaObj.id

          if (!stateObj.selectedSourceId && sourceMetaObj.id) {
            stateObj.selectedSourceId = sourceMetaObj.id
            stateObj.selectedSourceName = captureObj.sourceName
            stateObj.selectedSourceType = sourceMetaObj.id.startsWith("screen:") ? "screen" : "window"
          }
          stateObj.lastCapture = captureObj
          stateObj.history.unshift(captureObj)
          if (stateObj.history.length > MAX_HISTORY_COUNT) {
            stateObj.history.length = MAX_HISTORY_COUNT
          }
          broadcastState(appManager, appIdStr)

          return {
            ok: true,
            msg: "截图成功",
            data: captureObj
          }
        }

        case "copyToClipboard": {
          const attachIdStr = String(args?.attachId || stateObj.lastCapture?.id || "").trim()
          if (!attachIdStr) {
            return { ok: false, msg: "没有可复制的截图" }
          }
          const filePathStr = pathLib.join(tempPath.get("attachment"), pathLib.basename(attachIdStr))
          const nativeImg = electron.nativeImage.createFromPath(filePathStr)
          if (nativeImg.isEmpty()) {
            return { ok: false, msg: "读取截图文件失败" }
          }
          electron.clipboard.writeImage(nativeImg)
          return {
            ok: true,
            msg: "截图已复制到剪贴板"
          }
        }

        case "sendCaptureToChat": {
          const attachObj = args?.capture || stateObj.lastCapture
          if (!attachObj?.id || !attachObj?.url) {
            return { ok: false, msg: "请先截取一张画面" }
          }
          const targetListIdNum = args?.targetListId !== undefined
            ? Number(args.targetListId) || 0
            : stateObj.targetListId
          const noteStr = String(args?.note || "").trim()
          const bodyTextStr = noteStr || `请查看我刚截取的画面（${attachObj.sourceName || "屏幕"}）`
          const attachTagStr = `[attachid:${attachObj.id}]`
          const suffixStr = appIdStr
            ? `\n[通过共享屏幕发送] [refAppid:${appIdStr}]`
            : ""
          const finalTextStr = `${bodyTextStr}\n${attachTagStr}${suffixStr}`

          const sendResObj = await sendChatMessage.func({
            inputText: finalTextStr,
            targetChatListId: targetListIdNum,
            attachments: [
              {
                id: attachObj.id,
                filename: attachObj.filename || attachObj.id,
                url: attachObj.url,
                type: "image"
              }
            ]
          })
          if (!sendResObj?.ok) {
            return {
              ok: false,
              msg: `发送截图失败: ${sendResObj?.msg || "未知错误"}`
            }
          }
          return {
            ok: true,
            msg: "截图已发送给 AI",
            data: {
              targetListId: targetListIdNum,
              attachId: attachObj.id
            }
          }
        }

        case "openScreenPermissionSettings": {
          if (process.platform === "darwin") {
            await electron.shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture")
            return {
              ok: true,
              msg: "已打开 macOS 屏幕录制权限设置"
            }
          }
          return {
            ok: false,
            msg: "仅 macOS 需要手动打开系统录屏权限设置"
          }
        }

        default: {
          return {
            ok: false,
            msg: `未知的操作: ${action}`
          }
        }
      }
    } catch (err) {
      const errMsgStr = err?.message || String(err || "未知错误")
      console.error("[ScreenShareBackend] dispatch 异常:", err)
      return {
        ok: false,
        msg: `共享屏幕执行失败: ${errMsgStr}`
      }
    }
  }
}
