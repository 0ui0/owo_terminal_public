import sendChatMessage from "../../crossFuncs/sendChatMessage.js"

const MAX_SEEN_IDS_NUM = 5000
const MAX_RECENT_EVENTS_NUM = 200
const MAX_GIFT_GROUPS_NUM = 1000

const pad2 = (nNum) => String(nNum).padStart(2, "0")

const formatClockStr = (tsNum) => {
  const dObj = new Date(tsNum || Date.now())
  return `${pad2(dObj.getHours())}:${pad2(dObj.getMinutes())}:${pad2(dObj.getSeconds())}`
}

const getPlatformLabel = (platformStr) => (platformStr === "bilibili" ? "B站" : "抖音")

export const createDanmakuPipeline = ({
  appIdStr,
  getConfigFn,
  getActiveContextFn,
  onUiUpdateFn
}) => {
  const seenSet = new Set()
  const seenQueueArr = []
  const giftGroupMap = new Map()
  const recentEventsArr = []
  const pendingAiBatchArr = []

  const statsObj = {
    totalEvents: 0,
    chatCount: 0,
    giftCount: 0,
    scCount: 0,
    onlineCount: 0,
    deliveredBatches: 0,
    lastDeliveryAt: 0,
    lastDeliveryMsg: ""
  }

  let flushTimer = null
  let isFlushingBool = false
  let destroyedBool = false

  const isDuplicateId = (idStr) => {
    if (!idStr) {
      return false
    }
    if (seenSet.has(idStr)) {
      return true
    }
    seenSet.add(idStr)
    seenQueueArr.push(idStr)
    if (seenQueueArr.length > MAX_SEEN_IDS_NUM) {
      const oldestStr = seenQueueArr.shift()
      if (oldestStr) {
        seenSet.delete(oldestStr)
      }
    }
    return false
  }

  // 抖音礼物连击增量合并：避免同一次送礼重复感谢
  const normalizeGiftCombo = (evObj) => {
    if (evObj.type !== "gift" || !evObj.gift || !evObj.gift.groupId) {
      return evObj
    }
    const keyStr = `${evObj.platform}:${evObj.gift.giftId}:${evObj.gift.groupId}`
    const prevObj = giftGroupMap.get(keyStr) || {
      lastCountNum: 0,
      endedBool: false
    }
    const curCountNum = Number(evObj.gift.repeatCount || evObj.gift.comboCount || 1)
    if (evObj.gift.repeatEnd && prevObj.lastCountNum >= curCountNum) {
      prevObj.endedBool = true
      giftGroupMap.set(keyStr, prevObj)
      return null
    }
    const deltaNum = Math.max(0, curCountNum - prevObj.lastCountNum)
    if (deltaNum === 0) {
      return null
    }
    prevObj.lastCountNum = curCountNum
    prevObj.endedBool = Boolean(evObj.gift.repeatEnd)
    giftGroupMap.set(keyStr, prevObj)
    if (giftGroupMap.size > MAX_GIFT_GROUPS_NUM) {
      const firstKeyStr = giftGroupMap.keys().next().value
      if (firstKeyStr) {
        giftGroupMap.delete(firstKeyStr)
      }
    }
    return {
      ...evObj,
      content: `送出 ${evObj.gift.giftName} ×${deltaNum}${curCountNum > deltaNum ? `（累计 ${curCountNum}）` : ""}`,
      gift: {
        ...evObj.gift,
        deltaCount: deltaNum
      }
    }
  }

  const formatAiBatchText = (batchArr, configObj) => {
    const activeCtxObj = typeof getActiveContextFn === "function" ? getActiveContextFn() : {}
    const platLabelStr = getPlatformLabel(activeCtxObj.platform || configObj.platform)
    const activeRoomStr = String(activeCtxObj.roomId || "").trim()
    const roomStr = activeRoomStr ? `房间 ${activeRoomStr}` : "当前直播间"
    const linesArr = [
      `【当前处于直播模式（直播助手 appId: ${appIdStr}），请使用对讲机回复】`,
      `来源：${platLabelStr} · ${roomStr}（共 ${batchArr.length} 条互动）`,
      ""
    ]
    for (const evObj of batchArr) {
      const timeStr = formatClockStr(evObj.ts)
      const nickStr = evObj.user?.nickname || "系统"
      const badgeStr = evObj.user?.fansClub?.name
        ? `[${evObj.user.fansClub.name}Lv${evObj.user.fansClub.level}] `
        : ""
      const typeTagStr = evObj.type === "gift"
        ? "【礼物】"
        : evObj.type === "sc"
          ? "【醒目留言】"
          : evObj.type === "follow"
            ? "【关注】"
            : evObj.type === "member"
              ? "【进场】"
              : "【弹幕】"
      linesArr.push(`[${timeStr}] ${typeTagStr} ${badgeStr}${nickStr}: ${evObj.content}`)
    }
    return linesArr.join("\n")
  }

  const flushToAi = async (forceBool = false) => {
    if (destroyedBool || isFlushingBool) {
      return {
        ok: false,
        msg: "投递忙碌或已销毁"
      }
    }
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = null
    }
    if (pendingAiBatchArr.length === 0) {
      return {
        ok: true,
        msg: "当前没有待投递的弹幕"
      }
    }
    const configObj = getConfigFn()
    if (!forceBool && !configObj.autoDeliver) {
      return {
        ok: true,
        msg: "自动投递已暂停"
      }
    }

    isFlushingBool = true
    const maxBatchNum = Math.max(1, Number(configObj.maxBatchSize) || 15)
    const batchArr = pendingAiBatchArr.splice(0, maxBatchNum)
    const targetListIdNum = Number(configObj.targetListId) || 0

    try {
      const textStr = formatAiBatchText(batchArr, configObj)
      const sendRes = await sendChatMessage.func({
        inputText: textStr,
        targetChatListId: targetListIdNum
      })
      statsObj.lastDeliveryAt = Date.now()
      if (sendRes?.ok) {
        statsObj.deliveredBatches++
        statsObj.lastDeliveryMsg = `已投递 ${batchArr.length} 条至会话 #${targetListIdNum}`
      } else {
        statsObj.lastDeliveryMsg = `投递失败: ${sendRes?.msg || "未知错误"}`
      }
      onUiUpdateFn()
      return {
        ok: Boolean(sendRes?.ok),
        msg: statsObj.lastDeliveryMsg
      }
    } catch (err) {
      console.error("[LivePipeline] 投递弹幕至 AI 失败:", err)
      statsObj.lastDeliveryAt = Date.now()
      statsObj.lastDeliveryMsg = `投递异常: ${err?.message || String(err)}`
      onUiUpdateFn()
      return {
        ok: false,
        msg: statsObj.lastDeliveryMsg
      }
    } finally {
      isFlushingBool = false
      if (!destroyedBool && pendingAiBatchArr.length > 0 && getConfigFn().autoDeliver) {
        scheduleFlush()
      }
    }
  }

  const scheduleFlush = () => {
    if (destroyedBool || flushTimer) {
      return
    }
    const configObj = getConfigFn()
    if (!configObj.autoDeliver) {
      return
    }
    const windowMsNum = Math.max(1, Number(configObj.batchWindowSec) || 3) * 1000
    const elapsedMsNum = statsObj.lastDeliveryAt > 0 ? Math.max(0, Date.now() - statsObj.lastDeliveryAt) : windowMsNum
    const delayMsNum = Math.max(0, windowMsNum - elapsedMsNum)
    flushTimer = setTimeout(() => {
      flushTimer = null
      flushToAi(false).catch((err) => {
        console.error("[LivePipeline] 定时投递异常:", err)
      })
    }, delayMsNum)
  }

  const ingestEvents = (rawEventsArr) => {
    if (destroyedBool || !Array.isArray(rawEventsArr) || rawEventsArr.length === 0) {
      return []
    }
    const configObj = getConfigFn()
    const aiTypesObj = configObj.aiDeliverTypes || {
      chat: true,
      gift: true,
      sc: true
    }
    const maxBatchNum = Math.max(1, Number(configObj.maxBatchSize) || 15)
    const acceptedArr = []

    for (const rawEvObj of rawEventsArr) {
      if (!rawEvObj || !rawEvObj.type) {
        continue
      }
      if (isDuplicateId(rawEvObj.id)) {
        continue
      }
      const evObj = normalizeGiftCombo(rawEvObj)
      if (!evObj) {
        continue
      }

      statsObj.totalEvents++
      if (evObj.type === "chat") {
        statsObj.chatCount++
      } else if (evObj.type === "gift") {
        statsObj.giftCount++
      } else if (evObj.type === "sc") {
        statsObj.scCount++
      }
      if (evObj.stats && Number(evObj.stats.online) > 0) {
        statsObj.onlineCount = Number(evObj.stats.online)
      }

      recentEventsArr.unshift(evObj)
      if (recentEventsArr.length > MAX_RECENT_EVENTS_NUM) {
        recentEventsArr.length = MAX_RECENT_EVENTS_NUM
      }
      acceptedArr.push(evObj)

      if (aiTypesObj[evObj.type]) {
        pendingAiBatchArr.push(evObj)
      }
    }

    if (acceptedArr.length > 0) {
      if (configObj.autoDeliver && pendingAiBatchArr.length > 0) {
        const windowMsNum = Math.max(1, Number(configObj.batchWindowSec) || 3) * 1000
        const isIdleEnoughBool = statsObj.lastDeliveryAt === 0 || (Date.now() - statsObj.lastDeliveryAt) >= windowMsNum
        if (!isFlushingBool && (pendingAiBatchArr.length >= maxBatchNum || isIdleEnoughBool)) {
          flushToAi(false).catch((err) => {
            console.error("[LivePipeline] 立即投递异常:", err)
          })
        } else {
          scheduleFlush()
        }
      }
      onUiUpdateFn()
    }

    return acceptedArr
  }

  const clear = () => {
    recentEventsArr.length = 0
    pendingAiBatchArr.length = 0
    seenSet.clear()
    seenQueueArr.length = 0
    giftGroupMap.clear()
    statsObj.totalEvents = 0
    statsObj.chatCount = 0
    statsObj.giftCount = 0
    statsObj.scCount = 0
    onUiUpdateFn()
  }

  const getSnapshot = () => ({
    stats: {
      ...statsObj,
      pendingBatchCount: pendingAiBatchArr.length
    },
    events: recentEventsArr.slice(0, 120)
  })

  const queryMessages = ({ limitNum = 30, typesArr = [] } = {}) => {
    const safeLimitNum = Math.max(1, Math.min(200, Number(limitNum) || 30))
    const filterSet = Array.isArray(typesArr) && typesArr.length > 0 ? new Set(typesArr) : null
    const matchedArr = filterSet
      ? recentEventsArr.filter((e) => filterSet.has(e.type))
      : recentEventsArr
    return matchedArr.slice(0, safeLimitNum)
  }

  const destroy = () => {
    destroyedBool = true
    if (flushTimer) {
      clearTimeout(flushTimer)
      flushTimer = null
    }
    pendingAiBatchArr.length = 0
  }

  return {
    ingestEvents,
    flushToAi,
    clear,
    getSnapshot,
    queryMessages,
    destroy
  }
}
