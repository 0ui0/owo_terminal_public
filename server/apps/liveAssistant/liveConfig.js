import comData from "../../comData/comData.js"

const APP_TYPE = "liveAssistant"

export const DEFAULT_CONFIG = {
  platform: "douyin",
  connectMode: "browser_cdp",
  roomId: "",
  targetListId: 0,
  autoDeliver: true,
  batchWindowSec: 3,
  maxBatchSize: 15,
  uiFilters: {
    chat: true,
    gift: true,
    sc: true,
    member: true,
    like: false,
    follow: true,
    room: false
  },
  aiDeliverTypes: {
    chat: true,
    gift: true,
    sc: true,
    member: true,
    like: false,
    follow: false,
    room: false
  }
}

export const loadSavedConfig = () => {
  const savedObj = comData.data?.get?.()?.appStates?.[APP_TYPE]?.config || {}
  return {
    ...DEFAULT_CONFIG,
    ...savedObj,
    uiFilters: {
      ...DEFAULT_CONFIG.uiFilters,
      ...(savedObj.uiFilters || {})
    },
    aiDeliverTypes: {
      ...DEFAULT_CONFIG.aiDeliverTypes,
      ...(savedObj.aiDeliverTypes || {})
    }
  }
}

export const saveAppConfig = async (configObj) => {
  await comData.data.edit((d) => {
    if (!d.appStates || typeof d.appStates !== "object") {
      d.appStates = {}
    }
    d.appStates[APP_TYPE] = {
      ...(d.appStates[APP_TYPE] || {}),
      config: {
        ...configObj
      },
      updatedAt: Date.now()
    }
  })
}

export const getBrowserInstances = (appManager) => {
  if (!appManager) {
    return []
  }
  return appManager.getSummary()
    .filter((a) => a.type === "browser")
    .map((a) => ({
      id: a.id,
      url: String(a.data?.url || "about:blank"),
      title: String(a.data?.title || "")
    }))
}

export const getChatListOptions = () => {
  const dataObj = comData.data?.get?.() || {}
  const chatListsArr = Array.isArray(dataObj.chatLists) ? dataObj.chatLists : []
  if (chatListsArr.length === 0) {
    return [{ id: 0, name: "主会话 (#0)" }]
  }
  return chatListsArr.map((itemObj) => {
    const idNum = Number(itemObj?.id ?? 0) || 0
    const titleStr = itemObj?.name || (idNum === 0 ? "主会话" : `会话 #${idNum}`)
    return {
      id: idNum,
      name: `${titleStr} (#${idNum})`
    }
  })
}

export const buildLiveUrl = (platformStr, roomIdStr) => {
  const cleanIdStr = String(roomIdStr || "").trim()
  const siteStr = platformStr === "bilibili" ? "bilibili" : "douyin"
  const originStr = `https://live.${siteStr}.com/`
  return cleanIdStr ? `${originStr}${encodeURIComponent(cleanIdStr)}` : originStr
}

export const inferRoomIdFromUrl = (urlStr) => {
  const str = String(urlStr || "")
  const matchObj = str.match(/live\.(?:douyin|bilibili)\.com\/(?:(?:blanc|h5)\/)?(\d+)/i)
  return matchObj && matchObj[1] ? matchObj[1] : ""
}

export const inferPlatformFromUrl = (urlStr) => {
  const str = String(urlStr || "")
  if (/live\.bilibili\.com/i.test(str)) {
    return "bilibili"
  }
  if (/live\.douyin\.com/i.test(str)) {
    return "douyin"
  }
  return ""
}

export const mergeConfigPatch = (curConfigObj, patchObj = {}) => {
  const nextConfigObj = {
    ...curConfigObj,
    platform: ["douyin", "bilibili"].includes(patchObj.platform) ? patchObj.platform : curConfigObj.platform,
    connectMode: ["browser_cdp", "bilibili_direct"].includes(patchObj.connectMode)
      ? patchObj.connectMode
      : curConfigObj.connectMode,
    roomId: patchObj.roomId !== undefined ? String(patchObj.roomId).trim() : curConfigObj.roomId,
    targetListId: patchObj.targetListId !== undefined
      ? (Number(patchObj.targetListId) || 0)
      : curConfigObj.targetListId,
    autoDeliver: patchObj.autoDeliver !== undefined
      ? Boolean(patchObj.autoDeliver)
      : curConfigObj.autoDeliver,
    batchWindowSec: patchObj.batchWindowSec !== undefined
      ? Math.max(1, Math.min(60, Number(patchObj.batchWindowSec) || 3))
      : curConfigObj.batchWindowSec,
    maxBatchSize: patchObj.maxBatchSize !== undefined
      ? Math.max(1, Math.min(50, Number(patchObj.maxBatchSize) || 15))
      : curConfigObj.maxBatchSize,
    uiFilters: patchObj.uiFilters
      ? { ...curConfigObj.uiFilters, ...patchObj.uiFilters }
      : curConfigObj.uiFilters,
    aiDeliverTypes: patchObj.aiDeliverTypes
      ? { ...curConfigObj.aiDeliverTypes, ...patchObj.aiDeliverTypes }
      : curConfigObj.aiDeliverTypes
  }
  if (nextConfigObj.platform === "douyin" && nextConfigObj.connectMode === "bilibili_direct") {
    nextConfigObj.connectMode = "browser_cdp"
  }
  return nextConfigObj
}

export const createMockEvent = ({ kindStr = "chat", platformStr = "douyin", roomIdStr = "", nicknameStr = "", contentStr = "" }) => {
  const nowNum = Date.now()
  const roomStr = roomIdStr || "DEMO-1001"
  const isGiftBool = kindStr === "gift"
  const isScBool = kindStr === "sc"
  const typeStr = isGiftBool ? "gift" : (isScBool ? "sc" : "chat")
  const textStr = isGiftBool
    ? "送出 小心心 ×5"
    : (isScBool
      ? (contentStr || "[醒目留言 ¥30] 欢迎来到直播间，测试语音回复功能")
      : (contentStr || "晚上好，测试一条模拟弹幕消息"))
  return {
    id: `sim_${typeStr}_${nowNum}_${Math.random().toString(36).slice(2, 6)}`,
    platform: platformStr,
    roomId: roomStr,
    type: typeStr,
    ts: nowNum,
    user: {
      id: `demo_${typeStr}`,
      nickname: nicknameStr || "测试观众",
      avatar: "",
      payLevel: 10,
      fansClub: { name: "测试粉丝团", level: 5 },
      badges: isScBool ? ["SC ¥30"] : ["V"]
    },
    content: textStr,
    ...(isGiftBool
      ? {
          gift: {
            giftId: "demo_heart",
            giftName: "小心心",
            diamondCount: 5,
            repeatCount: 5,
            comboCount: 5,
            groupCount: 1,
            groupId: `demo_grp_${nowNum}`,
            repeatEnd: true,
            combo: true
          }
        }
      : {})
  }
}
