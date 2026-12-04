import comData from "../../comData/comData.js"
import sendChatMessage from "../../crossFuncs/sendChatMessage.js"

const APP_TYPE = "schedule"
const MIN_INTERVAL_SEC = 10
const TICK_INTERVAL_MS = 1000
const MAX_RECEIPTS_PER_TASK = 20

// 按 listId 维护活跃调度器（仅当该 listId 存在运行中的 schedule App 实例时运转，关闭即暂停）
const activeSchedulersMap = new Map() // listId -> { appIds: Set<string>, timer: NodeJS.Timeout, appManager }
const deliveryQueueArr = []
let isDeliveringBool = false

const pad2 = (n) => String(n).padStart(2, "0")

const formatTimeStr = (tsNum) => {
  if (!tsNum || !Number.isFinite(tsNum)) {
    return ""
  }
  const d = new Date(tsNum)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}

// 轻量 5 位标准 Cron 字段匹配（分 时 日 月 周）
const matchCronField = (exprStr, valueNum, minNum, maxNum) => {
  const cleanStr = String(exprStr || "*").trim()
  if (cleanStr === "*") {
    return true
  }
  const partsArr = cleanStr.split(",")
  for (const rawPart of partsArr) {
    const partStr = rawPart.trim()
    if (!partStr) {
      continue
    }
    const [rangePartStr, stepPartStr] = partStr.split("/")
    const stepNum = stepPartStr ? Math.max(1, parseInt(stepPartStr, 10) || 1) : 1
    if (rangePartStr === "*") {
      if ((valueNum - minNum) % stepNum === 0) {
        return true
      }
      continue
    }
    if (rangePartStr.includes("-")) {
      const [startStr, endStr] = rangePartStr.split("-")
      const sNum = Math.max(minNum, parseInt(startStr, 10))
      const eNum = Math.min(maxNum, parseInt(endStr, 10))
      if (!Number.isNaN(sNum) && !Number.isNaN(eNum) && valueNum >= sNum && valueNum <= eNum && (valueNum - sNum) % stepNum === 0) {
        return true
      }
      continue
    }
    const singleNum = parseInt(rangePartStr, 10)
    if (!Number.isNaN(singleNum)) {
      const normalizedVal = maxNum === 6 && singleNum === 7 ? 0 : singleNum
      if (valueNum === normalizedVal) {
        return true
      }
    }
  }
  return false
}

const computeNextCronRunAt = (cronExprStr, fromMsNum) => {
  const fieldsArr = String(cronExprStr || "").trim().split(/\s+/)
  if (fieldsArr.length !== 5) {
    return null
  }
  const [minExpr, hourExpr, domExpr, monExpr, dowExpr] = fieldsArr
  const startDate = new Date(fromMsNum)
  startDate.setSeconds(0, 0)
  startDate.setMinutes(startDate.getMinutes() + 1)

  const maxStepsNum = 366 * 24 * 60
  for (let i = 0; i < maxStepsNum; i++) {
    const cand = new Date(startDate.getTime() + i * 60000)
    if (
      matchCronField(minExpr, cand.getMinutes(), 0, 59) &&
      matchCronField(hourExpr, cand.getHours(), 0, 23) &&
      matchCronField(domExpr, cand.getDate(), 1, 31) &&
      matchCronField(monExpr, cand.getMonth() + 1, 1, 12) &&
      matchCronField(dowExpr, cand.getDay(), 0, 6)
    ) {
      return cand.getTime()
    }
  }
  return null
}

// 统一周期模型计算下次触发时间：
// - once：等价于间隔周期为无穷大（仅执行 1 次，执行后转 ended）
// - every：固定间隔秒数（最低 10s）
// - daily：每日固定 HH:mm
// - weekly：每周指定星期列表 [0..6] + HH:mm
// - cron：标准 5 位 cron 表达式
export const computeNextRunAt = (taskObj, nowMsNum = Date.now()) => {
  if (!taskObj || taskObj.status !== "active") {
    return null
  }
  const modeStr = String(taskObj.scheduleType || "every")

  if (modeStr === "once") {
    if ((Number(taskObj.runCount) || 0) >= 1) {
      return null
    }
    const targetMsNum = Number(taskObj.runAt) || 0
    if (targetMsNum > 0) {
      return targetMsNum
    }
    const delaySecNum = Math.max(MIN_INTERVAL_SEC, Number(taskObj.delaySec) || 60)
    return nowMsNum + delaySecNum * 1000
  }

  if (modeStr === "every") {
    const intervalSecNum = Math.max(MIN_INTERVAL_SEC, Number(taskObj.intervalSec) || 300)
    return nowMsNum + intervalSecNum * 1000
  }

  if (modeStr === "daily") {
    const [hStr = "09", mStr = "00"] = String(taskObj.timeOfDay || "09:00").split(":")
    const hNum = Math.max(0, Math.min(23, parseInt(hStr, 10) || 0))
    const mNum = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0))
    const nextDate = new Date(nowMsNum)
    nextDate.setHours(hNum, mNum, 0, 0)
    if (nextDate.getTime() <= nowMsNum) {
      nextDate.setDate(nextDate.getDate() + 1)
    }
    return nextDate.getTime()
  }

  if (modeStr === "weekly") {
    const [hStr = "09", mStr = "00"] = String(taskObj.timeOfDay || "09:00").split(":")
    const hNum = Math.max(0, Math.min(23, parseInt(hStr, 10) || 0))
    const mNum = Math.max(0, Math.min(59, parseInt(mStr, 10) || 0))
    const daysArr = Array.isArray(taskObj.weekdays) && taskObj.weekdays.length > 0
      ? taskObj.weekdays.map((d) => Number(d)).filter((d) => d >= 0 && d <= 6)
      : [1]
    for (let offset = 0; offset <= 7; offset++) {
      const cand = new Date(nowMsNum)
      cand.setDate(cand.getDate() + offset)
      cand.setHours(hNum, mNum, 0, 0)
      if (daysArr.includes(cand.getDay()) && cand.getTime() > nowMsNum) {
        return cand.getTime()
      }
    }
    return null
  }

  if (modeStr === "cron") {
    return computeNextCronRunAt(taskObj.cronExpr || "0 9 * * *", nowMsNum)
  }

  return null
}

// 跟随 .owo 存档读取指定会话列表的任务列表（不写额外磁盘文件）
export const getListTasks = (listIdNum) => {
  const keyStr = String(Number(listIdNum) || 0)
  const appStatesObj = comData.data?.get?.()?.appStates || {}
  const byListObj = appStatesObj[APP_TYPE]?.byList || {}
  const tasksArr = byListObj[keyStr]?.tasks
  return Array.isArray(tasksArr) ? tasksArr.map((t) => ({ ...t })) : []
}

// 跟随 .owo 存档保存指定会话列表的任务列表（自动触发 comData 脏位与存档保存）
export const saveListTasks = async (listIdNum, nextTasksArr) => {
  const keyStr = String(Number(listIdNum) || 0)
  await comData.data.edit((d) => {
    if (!d.appStates || typeof d.appStates !== "object") {
      d.appStates = {}
    }
    if (!d.appStates[APP_TYPE] || typeof d.appStates[APP_TYPE] !== "object") {
      d.appStates[APP_TYPE] = { byList: {} }
    }
    if (!d.appStates[APP_TYPE].byList || typeof d.appStates[APP_TYPE].byList !== "object") {
      d.appStates[APP_TYPE].byList = {}
    }
    d.appStates[APP_TYPE].byList[keyStr] = {
      tasks: nextTasksArr,
      updatedAt: Date.now()
    }
  })
}

export const broadcastListState = (appManager, listIdNum) => {
  if (!appManager?.io) {
    return
  }
  const targetListIdNum = Number(listIdNum) || 0
  const tasksArr = getListTasks(targetListIdNum)
  const schedulerObj = activeSchedulersMap.get(targetListIdNum)
  const payloadObj = {
    listId: targetListIdNum,
    running: Boolean(schedulerObj && schedulerObj.appIds.size > 0),
    tasks: tasksArr
  }
  for (const app of appManager.apps.values()) {
    if (app.type === APP_TYPE && Number(app.data?.listId ?? 0) === targetListIdNum) {
      appManager.io.emit("app:dispatch", {
        appId: app.id,
        action: "stateUpdated",
        args: payloadObj
      })
    }
  }
}

export const normalizeNewTask = (rawObj, ownerListIdNum) => {
  const nowMsNum = Date.now()
  const scheduleTypeStr = ["once", "every", "daily", "weekly", "cron"].includes(rawObj.scheduleType)
    ? rawObj.scheduleType
    : "every"

  const taskObj = {
    id: `sch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    ownerListId: Number(ownerListIdNum) || 0,
    name: String(rawObj.name || "未命名计划任务").trim() || "未命名计划任务",
    prompt: String(rawObj.prompt || "").trim(),
    scheduleType: scheduleTypeStr,
    // 统一周期语义：once 在逻辑上视为间隔无穷大（maxRuns = 1, intervalSec = null）
    intervalSec: scheduleTypeStr === "every"
      ? Math.max(MIN_INTERVAL_SEC, Number(rawObj.intervalSec) || 300)
      : null,
    delaySec: scheduleTypeStr === "once"
      ? Math.max(MIN_INTERVAL_SEC, Number(rawObj.delaySec) || 60)
      : null,
    runAt: scheduleTypeStr === "once" && rawObj.runAt
      ? Number(rawObj.runAt)
      : (scheduleTypeStr === "once" ? nowMsNum + Math.max(MIN_INTERVAL_SEC, Number(rawObj.delaySec) || 60) * 1000 : null),
    timeOfDay: String(rawObj.timeOfDay || "09:00").trim() || "09:00",
    weekdays: Array.isArray(rawObj.weekdays) && rawObj.weekdays.length > 0
      ? rawObj.weekdays.map((d) => Number(d)).filter((d) => d >= 0 && d <= 6)
      : [1, 2, 3, 4, 5],
    cronExpr: String(rawObj.cronExpr || "0 9 * * *").trim() || "0 9 * * *",
    maxRuns: scheduleTypeStr === "once" ? 1 : (Number(rawObj.maxRuns) > 0 ? Number(rawObj.maxRuns) : 0),
    memo: String(rawObj.memo || ""),
    status: rawObj.status === "paused" ? "paused" : "active",
    runCount: 0,
    lastRunAt: null,
    nextRunAt: null,
    receipts: [],
    createdAt: nowMsNum,
    updatedAt: nowMsNum
  }

  if (taskObj.status === "active") {
    taskObj.nextRunAt = computeNextRunAt(taskObj, nowMsNum)
  }
  return taskObj
}

// 立即取消投递队列中尚未发出的待触发任务（暂停、结束或删除任务时必须调用）
export const cancelQueuedTaskDelivery = (ownerListIdNum, taskIdStr) => {
  const listKeyNum = Number(ownerListIdNum) || 0
  let removedCountNum = 0
  for (let i = deliveryQueueArr.length - 1; i >= 0; i--) {
    const jobObj = deliveryQueueArr[i]
    if (jobObj.ownerListIdNum === listKeyNum && jobObj.taskIdStr === taskIdStr) {
      deliveryQueueArr.splice(i, 1)
      removedCountNum++
    }
  }
  return removedCountNum
}

const buildDeliveryMessage = (taskObj, triggerReasonStr) => {
  const nextCountNum = (Number(taskObj.runCount) || 0) + 1
  const memoTextStr = String(taskObj.memo || "").trim()
  const linesArr = [
    `[计划任务触发] 任务「${taskObj.name}」(taskId: ${taskObj.id} | 第 ${nextCountNum} 次执行 | ${triggerReasonStr} | ${formatTimeStr(Date.now())})`,
    "",
    taskObj.prompt || "（无额外指令）",
    "",
    "---",
    "【任务留言板（跨轮次备忘）】",
    memoTextStr || "（当前留言板为空）",
    "---",
    `提示：如需在下次执行前保留状态或备忘，请调用 scheduleMemo 工具更新 taskId="${taskObj.id}" 的留言板。`
  ]
  return linesArr.join("\n")
}

const executeSingleDelivery = async ({ appManager, ownerListIdNum, taskIdStr, triggerReasonStr }) => {
  const tasksArr = getListTasks(ownerListIdNum)
  const taskIdxNum = tasksArr.findIndex((t) => t.id === taskIdStr)
  if (taskIdxNum === -1) {
    return
  }
  const taskObj = { ...tasksArr[taskIdxNum] }

  // 严格二次门禁：若定时任务在排队期间已被暂停、结束或所属列表调度器已关闭，立即取消投递
  if (triggerReasonStr === "定时触发") {
    if (taskObj.status !== "active" || !isListSchedulerRunning(ownerListIdNum)) {
      return
    }
  }

  const nowMsNum = Date.now()
  // 严格强绑定：计划任务只向当前绑定的会话列表投递
  const deliveredListIdNum = Number(ownerListIdNum) || 0
  const receiptObj = {
    id: `rcp_${nowMsNum}_${Math.random().toString(36).slice(2, 6)}`,
    at: nowMsNum,
    reason: triggerReasonStr,
    targetListId: deliveredListIdNum,
    ok: false,
    msg: ""
  }

  try {
    const messageTextStr = buildDeliveryMessage(taskObj, triggerReasonStr)
    const sendRes = await sendChatMessage.func({
      inputText: messageTextStr,
      targetChatListId: deliveredListIdNum
    })

    if (!sendRes?.ok) {
      throw new Error(sendRes?.msg || "发送消息失败")
    }

    receiptObj.ok = true
    receiptObj.msg = `已投递到当前会话 #${deliveredListIdNum}`
  } catch (err) {
    console.error(`[ScheduleEngine] 任务 ${taskIdStr} 投递失败:`, err)
    receiptObj.ok = false
    receiptObj.msg = err?.message || String(err || "未知错误")
  }

  // 重新读取最新任务列表，避免并发编辑覆盖
  const freshTasksArr = getListTasks(ownerListIdNum)
  const freshIdxNum = freshTasksArr.findIndex((t) => t.id === taskIdStr)
  if (freshIdxNum === -1) {
    return
  }
  const latestTaskObj = { ...freshTasksArr[freshIdxNum] }
  latestTaskObj.runCount = (Number(latestTaskObj.runCount) || 0) + 1
  latestTaskObj.lastRunAt = nowMsNum
  latestTaskObj.updatedAt = nowMsNum

  const prevReceiptsArr = Array.isArray(latestTaskObj.receipts) ? latestTaskObj.receipts : []
  latestTaskObj.receipts = [receiptObj, ...prevReceiptsArr].slice(0, MAX_RECEIPTS_PER_TASK)

  // 判断是否已达最大执行次数（一次性任务 maxRuns === 1 执行后自然进入 ended）
  if (latestTaskObj.scheduleType === "once" || (Number(latestTaskObj.maxRuns) > 0 && latestTaskObj.runCount >= Number(latestTaskObj.maxRuns))) {
    latestTaskObj.status = "ended"
    latestTaskObj.nextRunAt = null
  } else if (latestTaskObj.status === "active") {
    latestTaskObj.nextRunAt = computeNextRunAt(latestTaskObj, nowMsNum)
  } else {
    latestTaskObj.nextRunAt = null
  }

  freshTasksArr[freshIdxNum] = latestTaskObj
  await saveListTasks(ownerListIdNum, freshTasksArr)
  broadcastListState(appManager, ownerListIdNum)
}

const drainDeliveryQueue = async () => {
  if (isDeliveringBool) {
    return
  }
  isDeliveringBool = true
  try {
    while (deliveryQueueArr.length > 0) {
      const jobObj = deliveryQueueArr.shift()
      await executeSingleDelivery(jobObj)
    }
  } catch (err) {
    console.error("[ScheduleEngine] 投递队列异常:", err)
  } finally {
    isDeliveringBool = false
  }
}

export const enqueueTaskDelivery = (appManager, ownerListIdNum, taskIdStr, triggerReasonStr = "定时触发") => {
  const alreadyQueuedBool = deliveryQueueArr.some(
    (j) => j.ownerListIdNum === ownerListIdNum && j.taskIdStr === taskIdStr
  )
  if (alreadyQueuedBool) {
    return false
  }
  deliveryQueueArr.push({
    appManager,
    ownerListIdNum: Number(ownerListIdNum) || 0,
    taskIdStr,
    triggerReasonStr
  })
  drainDeliveryQueue()
  return true
}

const tickListScheduler = async (listIdNum) => {
  const entryObj = activeSchedulersMap.get(listIdNum)
  if (!entryObj || entryObj.appIds.size === 0) {
    return
  }
  const nowMsNum = Date.now()
  const tasksArr = getListTasks(listIdNum)
  let changedBool = false

  for (let i = 0; i < tasksArr.length; i++) {
    const taskObj = tasksArr[i]
    if (taskObj.status !== "active") {
      continue
    }
    if (!taskObj.nextRunAt) {
      taskObj.nextRunAt = computeNextRunAt(taskObj, nowMsNum)
      changedBool = true
      continue
    }
    if (taskObj.nextRunAt <= nowMsNum) {
      if (taskObj.scheduleType === "once") {
        taskObj.nextRunAt = null
      } else {
        taskObj.nextRunAt = computeNextRunAt(taskObj, nowMsNum)
      }
      changedBool = true
      enqueueTaskDelivery(entryObj.appManager, listIdNum, taskObj.id, "定时触发")
    }
  }

  if (changedBool) {
    try {
      await saveListTasks(listIdNum, tasksArr)
      broadcastListState(entryObj.appManager, listIdNum)
    } catch (err) {
      console.error("[ScheduleEngine] 刷新任务下次执行时间失败:", err)
    }
  }
}

// 绑定 App 实例到指定 listId 的调度循环（App 启动即运行）
export const attachAppToList = (appManager, appIdStr, listIdNum) => {
  const keyNum = Number(listIdNum) || 0
  let entryObj = activeSchedulersMap.get(keyNum)
  if (!entryObj) {
    entryObj = {
      appIds: new Set(),
      appManager,
      timer: setInterval(() => {
        tickListScheduler(keyNum).catch((err) => {
          console.error(`[ScheduleEngine] listId=${keyNum} 调度心跳异常:`, err)
        })
      }, TICK_INTERVAL_MS)
    }
    activeSchedulersMap.set(keyNum, entryObj)
  } else {
    entryObj.appManager = appManager
  }
  entryObj.appIds.add(String(appIdStr))
  broadcastListState(appManager, keyNum)
}

// 解绑 App 实例（该 listId 所有 schedule App 窗口关闭后立刻停止/暂停定时任务并清空该列表未发出队列）
export const detachAppFromList = (appManager, appIdStr, listIdNum) => {
  const keyNum = Number(listIdNum) || 0
  const entryObj = activeSchedulersMap.get(keyNum)
  if (!entryObj) {
    return
  }
  entryObj.appIds.delete(String(appIdStr))
  if (entryObj.appIds.size === 0) {
    clearInterval(entryObj.timer)
    activeSchedulersMap.delete(keyNum)
    for (let i = deliveryQueueArr.length - 1; i >= 0; i--) {
      if (deliveryQueueArr[i].ownerListIdNum === keyNum && deliveryQueueArr[i].triggerReasonStr === "定时触发") {
        deliveryQueueArr.splice(i, 1)
      }
    }
  }
  broadcastListState(appManager, keyNum)
}

export const isListSchedulerRunning = (listIdNum) => {
  const entryObj = activeSchedulersMap.get(Number(listIdNum) || 0)
  return Boolean(entryObj && entryObj.appIds.size > 0)
}
