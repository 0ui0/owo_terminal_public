import { decodeDouyinWsBase64Frame } from "./adapters/douyinProto.js"
import { createBilibiliDirectClient, decodeBilibiliWsBase64Frame } from "./adapters/bilibiliParser.js"
import { createDanmakuPipeline } from "./danmakuPipeline.js"
import {
  buildLiveUrl,
  createMockEvent,
  getBrowserInstances,
  getChatListOptions,
  inferPlatformFromUrl,
  inferRoomIdFromUrl,
  loadSavedConfig,
  mergeConfigPatch,
  saveAppConfig
} from "./liveConfig.js"

const runtimeMap = new Map()

export const buildStatePayload = (rtObj, appManager) => {
  const snapObj = rtObj.pipeline.getSnapshot()
  return {
    appId: rtObj.appIdStr,
    config: rtObj.configObj,
    status: rtObj.statusStr,
    statusMsg: rtObj.statusMsgStr,
    activePlatform: rtObj.activePlatformStr,
    activeRoomId: rtObj.activeRoomIdStr,
    attachedBrowserAppId: rtObj.attachedBrowserAppIdStr,
    browsers: getBrowserInstances(appManager),
    chatLists: getChatListOptions(),
    stats: snapObj.stats,
    events: snapObj.events
  }
}

const pushStateToFrontend = (rtObj, appManager) => {
  if (!appManager?.io) {
    return
  }
  const nowNum = Date.now()
  if (nowNum - rtObj.lastPushAtNum < 120) {
    if (!rtObj.pendingPushTimer) {
      rtObj.pendingPushTimer = setTimeout(() => {
        rtObj.pendingPushTimer = null
        rtObj.lastPushAtNum = Date.now()
        if (runtimeMap.has(rtObj.appIdStr) && appManager?.io) {
          appManager.io.emit("app:dispatch", {
            appId: rtObj.appIdStr,
            action: "stateUpdated",
            args: buildStatePayload(rtObj, appManager)
          })
        }
      }, 140)
    }
    return
  }
  rtObj.lastPushAtNum = nowNum
  appManager.io.emit("app:dispatch", {
    appId: rtObj.appIdStr,
    action: "stateUpdated",
    args: buildStatePayload(rtObj, appManager)
  })
}

export const stopCurrentWatch = async (rtObj, appManager, nextStatusStr = "idle", nextMsgStr = "已停止监听") => {
  if (rtObj.biliDirectClient) {
    rtObj.biliDirectClient.stop()
    rtObj.biliDirectClient = null
  }
  if (rtObj.attachedBrowserAppIdStr) {
    const prevBrowserIdStr = rtObj.attachedBrowserAppIdStr
    rtObj.attachedBrowserAppIdStr = ""
    if (appManager && appManager.get(prevBrowserIdStr)) {
      await appManager.dispatch(prevBrowserIdStr, "unsubscribeWsFrames", {
        subscriberAppId: rtObj.appIdStr
      }).catch((err) => {
        console.error("[LiveRuntime] 取消浏览器 WS 旁观失败:", err)
      })
    }
  }
  rtObj.pushSocketsSet.clear()
  rtObj.activePlatformStr = ""
  rtObj.activeRoomIdStr = ""
  rtObj.statusStr = nextStatusStr
  rtObj.statusMsgStr = nextMsgStr
  pushStateToFrontend(rtObj, appManager)
}

export const initRuntime = (appIdStr, appManager) => {
  const configObj = loadSavedConfig()
  const rtObj = {
    appIdStr,
    configObj,
    statusStr: "idle",
    statusMsgStr: "未监听，请打开直播间并挂载浏览器或启动直连",
    activePlatformStr: "",
    activeRoomIdStr: "",
    attachedBrowserAppIdStr: "",
    pushSocketsSet: new Set(),
    biliDirectClient: null,
    lastPushAtNum: 0,
    pendingPushTimer: null,
    pipeline: null
  }
  rtObj.pipeline = createDanmakuPipeline({
    appIdStr,
    getConfigFn: () => rtObj.configObj,
    getActiveContextFn: () => ({
      platform: rtObj.activePlatformStr || rtObj.configObj.platform,
      roomId: rtObj.activeRoomIdStr
    }),
    onUiUpdateFn: () => pushStateToFrontend(rtObj, appManager)
  })
  runtimeMap.set(appIdStr, rtObj)
  return rtObj
}

export const destroyRuntime = async (appIdStr, appManager) => {
  const rtObj = runtimeMap.get(appIdStr)
  if (!rtObj) {
    return
  }
  if (rtObj.pendingPushTimer) {
    clearTimeout(rtObj.pendingPushTimer)
    rtObj.pendingPushTimer = null
  }
  await stopCurrentWatch(rtObj, appManager, "idle", "已关闭")
  rtObj.pipeline.destroy()
  runtimeMap.delete(appIdStr)
}

export const handleRuntimeDispatch = async ({ appIdStr, actionStr, argsObj, appManager }) => {
  const rtObj = runtimeMap.get(appIdStr)
  if (!rtObj) {
    return {
      ok: false,
      msg: "直播助手实例尚未初始化"
    }
  }

  switch (actionStr) {
    case "getState": {
      return {
        ok: true,
        msg: "获取直播助手状态成功",
        data: buildStatePayload(rtObj, appManager)
      }
    }

    case "listBrowsers": {
      return {
        ok: true,
        msg: "获取浏览器窗口列表成功",
        data: getBrowserInstances(appManager)
      }
    }

    case "updateConfig": {
      rtObj.configObj = mergeConfigPatch(rtObj.configObj, argsObj)
      await saveAppConfig(rtObj.configObj)
      pushStateToFrontend(rtObj, appManager)
      return {
        ok: true,
        msg: "已保存直播助手配置",
        data: buildStatePayload(rtObj, appManager)
      }
    }

    case "openLivePage": {
      const platformStr = ["douyin", "bilibili"].includes(argsObj?.platform)
        ? argsObj.platform
        : rtObj.configObj.platform
      const roomIdStr = argsObj?.roomId !== undefined ? String(argsObj.roomId).trim() : rtObj.configObj.roomId
      const targetUrlStr = buildLiveUrl(platformStr, roomIdStr)
      const launchRes = await appManager.launch("browser", {
        data: {
          url: targetUrlStr
        }
      })
      if (!launchRes?.ok || !launchRes?.app?.id) {
        return {
          ok: false,
          msg: `打开内置浏览器失败: ${launchRes?.msg || "未知错误"}`
        }
      }
      pushStateToFrontend(rtObj, appManager)
      return {
        ok: true,
        msg: `已在内置浏览器打开 ${targetUrlStr}`,
        data: {
          browserAppId: launchRes.app.id,
          url: targetUrlStr,
          browsers: getBrowserInstances(appManager)
        }
      }
    }

    case "startWatch": {
      const platformStr = ["douyin", "bilibili"].includes(argsObj?.platform)
        ? argsObj.platform
        : rtObj.configObj.platform
      const modeStr = platformStr === "bilibili" && argsObj?.connectMode === "bilibili_direct"
        ? "bilibili_direct"
        : (platformStr === "bilibili" && !argsObj?.connectMode && rtObj.configObj.connectMode === "bilibili_direct"
          ? "bilibili_direct"
          : "browser_cdp")
      const roomIdStr = argsObj?.roomId !== undefined ? String(argsObj.roomId).trim() : rtObj.configObj.roomId

      rtObj.configObj = mergeConfigPatch(rtObj.configObj, {
        platform: platformStr,
        connectMode: modeStr,
        roomId: roomIdStr
      })
      await saveAppConfig(rtObj.configObj)
      await stopCurrentWatch(rtObj, appManager, "watching", "正在建立监听...")

      if (modeStr === "bilibili_direct") {
        if (!roomIdStr) {
          rtObj.statusStr = "error"
          rtObj.statusMsgStr = "请先填写 B 站数字房间号"
          pushStateToFrontend(rtObj, appManager)
          return {
            ok: false,
            msg: rtObj.statusMsgStr
          }
        }
        rtObj.activePlatformStr = "bilibili"
        rtObj.activeRoomIdStr = roomIdStr
        rtObj.biliDirectClient = createBilibiliDirectClient({
          roomIdStr,
          onEventsFn: (eventsArr) => {
            rtObj.pipeline.ingestEvents(eventsArr)
          },
          onStatusFn: (stStr, msgStr) => {
            rtObj.statusStr = stStr
            rtObj.statusMsgStr = msgStr
            pushStateToFrontend(rtObj, appManager)
          }
        })
        rtObj.biliDirectClient.start().catch((err) => {
          console.error("[LiveRuntime] 启动 B 站直连失败:", err)
          rtObj.statusStr = "error"
          rtObj.statusMsgStr = `B 站直连启动失败: ${err?.message || String(err)}`
          pushStateToFrontend(rtObj, appManager)
        })
        return {
          ok: true,
          msg: "正在启动 B 站免浏览器直连",
          data: buildStatePayload(rtObj, appManager)
        }
      }

      let targetBrowserIdStr = String(argsObj?.browserAppId || "").trim()
      const browsersArr = getBrowserInstances(appManager)
      if (!targetBrowserIdStr && browsersArr.length > 0) {
        const matchedObj = browsersArr.find((b) =>
          platformStr === "bilibili" ? /bilibili\.com/i.test(b.url) : /douyin\.com/i.test(b.url)
        )
        targetBrowserIdStr = matchedObj ? matchedObj.id : browsersArr[0].id
      }
      if (!targetBrowserIdStr) {
        rtObj.statusStr = "idle"
        rtObj.statusMsgStr = "未检测到运行中的浏览器窗口，请先点击「打开直播间」"
        pushStateToFrontend(rtObj, appManager)
        return {
          ok: false,
          msg: rtObj.statusMsgStr
        }
      }

      const subRes = await appManager.dispatch(targetBrowserIdStr, "subscribeWsFrames", {
        subscriberAppId: appIdStr
      })
      if (!subRes?.ok) {
        rtObj.statusStr = "error"
        rtObj.statusMsgStr = subRes?.msg || "挂载浏览器旁观失败"
        pushStateToFrontend(rtObj, appManager)
        return {
          ok: false,
          msg: rtObj.statusMsgStr
        }
      }

      rtObj.attachedBrowserAppIdStr = targetBrowserIdStr
      const pageUrlStr = String(subRes?.data?.url || "")
      const detectedPlatformStr = inferPlatformFromUrl(pageUrlStr)
      const detectedRoomStr = inferRoomIdFromUrl(pageUrlStr)
      rtObj.activePlatformStr = detectedPlatformStr || platformStr
      rtObj.activeRoomIdStr = detectedRoomStr
      rtObj.statusStr = "watching"
      rtObj.statusMsgStr = detectedRoomStr
        ? `已挂载浏览器 (${targetBrowserIdStr})，当前网址房间 ${detectedRoomStr}，等待弹幕帧...`
        : `已挂载浏览器 (${targetBrowserIdStr})，请在该浏览器窗口进入任意直播间...`
      pushStateToFrontend(rtObj, appManager)
      return {
        ok: true,
        msg: rtObj.statusMsgStr,
        data: buildStatePayload(rtObj, appManager)
      }
    }

    case "stopWatch": {
      await stopCurrentWatch(rtObj, appManager, "idle", "已停止监听")
      return {
        ok: true,
        msg: "已停止监听",
        data: buildStatePayload(rtObj, appManager)
      }
    }

    case "onBrowserWsFrame": {
      if (!rtObj.attachedBrowserAppIdStr || argsObj?.browserAppId !== rtObj.attachedBrowserAppIdStr) {
        return {
          ok: true,
          msg: "忽略非当前挂载浏览器的帧"
        }
      }
      const payloadBase64Str = String(argsObj?.payloadBase64 || "")
      const reqIdStr = String(argsObj?.requestId || "")
      const pageUrlStr = String(argsObj?.url || "")
      const detectedPlatformStr = inferPlatformFromUrl(pageUrlStr)
      const detectedRoomStr = inferRoomIdFromUrl(pageUrlStr)
      const activeRoomStr = detectedRoomStr
      let metaChangedBool = false
      if (detectedPlatformStr && detectedPlatformStr !== rtObj.activePlatformStr) {
        rtObj.activePlatformStr = detectedPlatformStr
        metaChangedBool = true
      }
      if (detectedRoomStr !== rtObj.activeRoomIdStr) {
        rtObj.activeRoomIdStr = detectedRoomStr
        metaChangedBool = true
      }

      const useBiliBool = detectedPlatformStr === "bilibili"
        || (!detectedPlatformStr && rtObj.configObj.platform === "bilibili")

      if (useBiliBool) {
        const parsedObj = decodeBilibiliWsBase64Frame(payloadBase64Str, activeRoomStr)
        if (parsedObj.isBiliPacketBool) {
          if (reqIdStr) {
            rtObj.pushSocketsSet.add(reqIdStr)
          }
          if (rtObj.statusStr !== "live" || metaChangedBool) {
            rtObj.statusStr = "live"
            rtObj.statusMsgStr = `正在监听 B 站直播间 ${activeRoomStr || ""}（浏览器旁观）`.trim()
            pushStateToFrontend(rtObj, appManager)
          }
          if (parsedObj.eventsArr.length > 0) {
            rtObj.pipeline.ingestEvents(parsedObj.eventsArr)
          }
        }
      } else {
        const parsedObj = decodeDouyinWsBase64Frame(payloadBase64Str, activeRoomStr)
        if (parsedObj.isPushFrameBool) {
          if (reqIdStr) {
            rtObj.pushSocketsSet.add(reqIdStr)
          }
          if (rtObj.statusStr !== "live" || metaChangedBool) {
            rtObj.statusStr = "live"
            rtObj.statusMsgStr = `正在监听抖音直播间 ${activeRoomStr || ""}（浏览器旁观）`.trim()
            pushStateToFrontend(rtObj, appManager)
          }
          if (parsedObj.eventsArr.length > 0) {
            rtObj.pipeline.ingestEvents(parsedObj.eventsArr)
          }
        }
      }

      return {
        ok: true,
        msg: "帧已处理"
      }
    }

    case "onBrowserWsSocketClosed": {
      const reqIdStr = String(argsObj?.requestId || "")
      if (reqIdStr && rtObj.pushSocketsSet.delete(reqIdStr) && rtObj.pushSocketsSet.size === 0 && rtObj.statusStr === "live") {
        rtObj.statusStr = "watching"
        rtObj.statusMsgStr = "直播间弹幕连接已断开，等待网页重连或切换直播间..."
        pushStateToFrontend(rtObj, appManager)
      }
      return {
        ok: true,
        msg: "已记录 WS 断开"
      }
    }

    case "onBrowserWsDetached": {
      if (argsObj?.browserAppId === rtObj.attachedBrowserAppIdStr) {
        rtObj.attachedBrowserAppIdStr = ""
        rtObj.pushSocketsSet.clear()
        rtObj.statusStr = "detached"
        rtObj.statusMsgStr = "浏览器调试器已断开（可能打开了检查元素 DevTools），关闭后点「开始监听」即可恢复"
        pushStateToFrontend(rtObj, appManager)
      }
      return {
        ok: true,
        msg: "已处理调试器断开"
      }
    }

    case "onBrowserWsClosed": {
      if (argsObj?.browserAppId === rtObj.attachedBrowserAppIdStr) {
        rtObj.attachedBrowserAppIdStr = ""
        rtObj.pushSocketsSet.clear()
        rtObj.statusStr = "disconnected"
        rtObj.statusMsgStr = "关联的浏览器窗口已关闭"
        pushStateToFrontend(rtObj, appManager)
      }
      return {
        ok: true,
        msg: "已处理浏览器关闭"
      }
    }

    case "clearEvents": {
      rtObj.pipeline.clear()
      return {
        ok: true,
        msg: "已清空弹幕记录",
        data: buildStatePayload(rtObj, appManager)
      }
    }

    case "flushNow": {
      const resObj = await rtObj.pipeline.flushToAi(true)
      return {
        ok: resObj.ok,
        msg: resObj.msg,
        data: buildStatePayload(rtObj, appManager)
      }
    }

    case "simulateEvent": {
      const mockEvObj = createMockEvent({
        kindStr: String(argsObj?.kind || "chat"),
        platformStr: rtObj.configObj.platform || "douyin",
        roomIdStr: rtObj.activeRoomIdStr || rtObj.configObj.roomId || "",
        nicknameStr: String(argsObj?.nickname || ""),
        contentStr: String(argsObj?.content || "")
      })
      rtObj.pipeline.ingestEvents([mockEvObj])
      return {
        ok: true,
        msg: "已发送模拟事件",
        data: mockEvObj
      }
    }

    case "getRecentMessages": {
      const messagesArr = rtObj.pipeline.queryMessages({
        limitNum: argsObj?.limit,
        typesArr: argsObj?.types
      })
      return {
        ok: true,
        msg: "获取近期直播消息成功",
        data: {
          appId: appIdStr,
          platform: rtObj.activePlatformStr || rtObj.configObj.platform,
          roomId: rtObj.activeRoomIdStr,
          status: rtObj.statusStr,
          stats: rtObj.pipeline.getSnapshot().stats,
          messages: messagesArr
        }
      }
    }

    default: {
      return {
        ok: false,
        msg: `未知的操作: ${actionStr}`
      }
    }
  }
}
