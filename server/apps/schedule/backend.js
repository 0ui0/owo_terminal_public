import {
  attachAppToList,
  broadcastListState,
  cancelQueuedTaskDelivery,
  computeNextRunAt,
  detachAppFromList,
  enqueueTaskDelivery,
  getListTasks,
  isListSchedulerRunning,
  normalizeNewTask,
  saveListTasks
} from "./schedulerEngine.js"

const MIN_INTERVAL_SEC = 10

export default {
  // 严禁单例：每个实例按 app.data.listId 独立绑定会话列表并挂接该列表的调度器
  async init(app, appManager) {
    const ownerListIdNum = Number(app.data?.listId ?? app.data?.targetListId ?? 0) || 0
    app.data.listId = ownerListIdNum
    app.data.ready = true
    attachAppToList(appManager, app.id, ownerListIdNum)
  },

  async destroy(app, appManager) {
    const ownerListIdNum = Number(app.data?.listId ?? 0) || 0
    detachAppFromList(appManager, app.id, ownerListIdNum)
  },

  async dispatch({ app, action, args, appManager }) {
    const ownerListIdNum = Number(app?.data?.listId ?? 0) || 0
    try {
      switch (action) {
        case "getState": {
          return {
            ok: true,
            msg: "获取计划任务状态成功",
            data: {
              appId: app.id,
              listId: ownerListIdNum,
              running: isListSchedulerRunning(ownerListIdNum),
              tasks: getListTasks(ownerListIdNum)
            }
          }
        }

        case "switchList": {
          const nextListIdNum = Number(args?.listId ?? 0) || 0
          if (nextListIdNum !== ownerListIdNum) {
            detachAppFromList(appManager, app.id, ownerListIdNum)
            app.data.listId = nextListIdNum
            attachAppToList(appManager, app.id, nextListIdNum)
          }
          return {
            ok: true,
            msg: `已切换绑定会话列表至 #${nextListIdNum}`,
            data: {
              appId: app.id,
              listId: nextListIdNum,
              running: isListSchedulerRunning(nextListIdNum),
              tasks: getListTasks(nextListIdNum)
            }
          }
        }

        case "createTask": {
          const promptStr = String(args?.prompt || "").trim()
          if (!promptStr) {
            return { ok: false, msg: "任务指令内容不能为空" }
          }
          const taskObj = normalizeNewTask(args || {}, ownerListIdNum)
          const tasksArr = getListTasks(ownerListIdNum)
          tasksArr.unshift(taskObj)
          await saveListTasks(ownerListIdNum, tasksArr)
          broadcastListState(appManager, ownerListIdNum)
          return {
            ok: true,
            msg: `已创建计划任务「${taskObj.name}」`,
            data: taskObj
          }
        }

        case "updateTask": {
          const taskIdStr = String(args?.taskId || "").trim()
          if (!taskIdStr) {
            return { ok: false, msg: "缺少 taskId" }
          }
          const tasksArr = getListTasks(ownerListIdNum)
          const idxNum = tasksArr.findIndex((t) => t.id === taskIdStr)
          if (idxNum === -1) {
            return { ok: false, msg: `未找到任务 ${taskIdStr}` }
          }
          const curObj = { ...tasksArr[idxNum] }
          if (args.name !== undefined) {
            curObj.name = String(args.name || "").trim() || curObj.name
          }
          if (args.prompt !== undefined) {
            curObj.prompt = String(args.prompt || "").trim()
          }
          if (args.scheduleType !== undefined && ["once", "every", "daily", "weekly", "cron"].includes(args.scheduleType)) {
            curObj.scheduleType = args.scheduleType
          }
          if (args.intervalSec !== undefined) {
            curObj.intervalSec = curObj.scheduleType === "every"
              ? Math.max(MIN_INTERVAL_SEC, Number(args.intervalSec) || 300)
              : null
          }
          if (args.delaySec !== undefined && curObj.scheduleType === "once") {
            const delaySecNum = Math.max(MIN_INTERVAL_SEC, Number(args.delaySec) || 60)
            curObj.delaySec = delaySecNum
            curObj.runAt = Date.now() + delaySecNum * 1000
          }
          if (args.runAt !== undefined && curObj.scheduleType === "once") {
            curObj.runAt = Number(args.runAt) || curObj.runAt
          }
          if (args.timeOfDay !== undefined) {
            curObj.timeOfDay = String(args.timeOfDay || "09:00").trim() || "09:00"
          }
          if (Array.isArray(args.weekdays) && args.weekdays.length > 0) {
            curObj.weekdays = args.weekdays.map((d) => Number(d)).filter((d) => d >= 0 && d <= 6)
          }
          if (args.cronExpr !== undefined) {
            curObj.cronExpr = String(args.cronExpr || "0 9 * * *").trim() || "0 9 * * *"
          }
          if (args.maxRuns !== undefined) {
            curObj.maxRuns = curObj.scheduleType === "once" ? 1 : Math.max(0, Number(args.maxRuns) || 0)
          }
          if (args.memo !== undefined) {
            curObj.memo = String(args.memo || "")
          }
          if (args.status !== undefined && ["active", "paused", "ended"].includes(args.status)) {
            curObj.status = args.status
            if (args.status === "active" && curObj.scheduleType === "once") {
              curObj.runCount = 0
              if (!curObj.runAt || curObj.runAt <= Date.now()) {
                curObj.runAt = Date.now() + Math.max(MIN_INTERVAL_SEC, Number(curObj.delaySec) || 60) * 1000
              }
            }
          }

          if (curObj.status !== "active") {
            cancelQueuedTaskDelivery(ownerListIdNum, curObj.id)
          }

          curObj.updatedAt = Date.now()
          curObj.nextRunAt = curObj.status === "active" ? computeNextRunAt(curObj, Date.now()) : null
          tasksArr[idxNum] = curObj
          await saveListTasks(ownerListIdNum, tasksArr)
          broadcastListState(appManager, ownerListIdNum)
          return {
            ok: true,
            msg: `已更新计划任务「${curObj.name}」`,
            data: curObj
          }
        }

        case "toggleTask": {
          const taskIdStr = String(args?.taskId || "").trim()
          const tasksArr = getListTasks(ownerListIdNum)
          const idxNum = tasksArr.findIndex((t) => t.id === taskIdStr)
          if (idxNum === -1) {
            return { ok: false, msg: `未找到任务 ${taskIdStr}` }
          }
          const curObj = { ...tasksArr[idxNum] }
          const nextStatusStr = args?.status
            ? String(args.status)
            : (curObj.status === "active" ? "paused" : "active")
          curObj.status = ["active", "paused", "ended"].includes(nextStatusStr) ? nextStatusStr : "paused"
          if (curObj.status === "active") {
            if (curObj.scheduleType === "once") {
              curObj.runCount = 0
              if (!curObj.runAt || curObj.runAt <= Date.now()) {
                curObj.runAt = Date.now() + Math.max(MIN_INTERVAL_SEC, Number(curObj.delaySec) || 60) * 1000
              }
            }
            curObj.nextRunAt = computeNextRunAt(curObj, Date.now())
          } else {
            cancelQueuedTaskDelivery(ownerListIdNum, curObj.id)
            curObj.nextRunAt = null
          }
          curObj.updatedAt = Date.now()
          tasksArr[idxNum] = curObj
          await saveListTasks(ownerListIdNum, tasksArr)
          broadcastListState(appManager, ownerListIdNum)
          return {
            ok: true,
            msg: `任务「${curObj.name}」状态已切换为 ${curObj.status}`,
            data: curObj
          }
        }

        case "deleteTask": {
          const taskIdStr = String(args?.taskId || "").trim()
          const tasksArr = getListTasks(ownerListIdNum)
          const targetObj = tasksArr.find((t) => t.id === taskIdStr)
          if (!targetObj) {
            return { ok: false, msg: `未找到任务 ${taskIdStr}` }
          }
          cancelQueuedTaskDelivery(ownerListIdNum, taskIdStr)
          const nextArr = tasksArr.filter((t) => t.id !== taskIdStr)
          await saveListTasks(ownerListIdNum, nextArr)
          broadcastListState(appManager, ownerListIdNum)
          return {
            ok: true,
            msg: `已删除计划任务「${targetObj.name}」`,
            data: { taskId: taskIdStr }
          }
        }

        case "runNow": {
          const taskIdStr = String(args?.taskId || "").trim()
          const tasksArr = getListTasks(ownerListIdNum)
          const targetObj = tasksArr.find((t) => t.id === taskIdStr)
          if (!targetObj) {
            return { ok: false, msg: `未找到任务 ${taskIdStr}` }
          }
          enqueueTaskDelivery(appManager, ownerListIdNum, taskIdStr, "手动立即触发")
          return {
            ok: true,
            msg: `已将任务「${targetObj.name}」加入立即执行队列`,
            data: { taskId: taskIdStr }
          }
        }

        case "updateMemo": {
          const taskIdStr = String(args?.taskId || "").trim()
          const modeStr = String(args?.mode || "write")
          const contentStr = String(args?.content ?? "")
          const tasksArr = getListTasks(ownerListIdNum)
          const idxNum = tasksArr.findIndex((t) => t.id === taskIdStr)
          if (idxNum === -1) {
            return { ok: false, msg: `未找到任务 ${taskIdStr}` }
          }
          const curObj = { ...tasksArr[idxNum] }
          if (modeStr === "append") {
            curObj.memo = curObj.memo
              ? `${curObj.memo}\n${contentStr}`
              : contentStr
          } else if (modeStr === "clear") {
            curObj.memo = ""
          } else {
            curObj.memo = contentStr
          }
          curObj.updatedAt = Date.now()
          tasksArr[idxNum] = curObj
          await saveListTasks(ownerListIdNum, tasksArr)
          broadcastListState(appManager, ownerListIdNum)
          return {
            ok: true,
            msg: `已更新任务「${curObj.name}」的留言板`,
            data: {
              taskId: curObj.id,
              memo: curObj.memo
            }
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
      console.error("[ScheduleBackend] dispatch 异常:", err)
      return {
        ok: false,
        msg: `计划任务执行失败: ${err?.message || String(err || "未知错误")}`
      }
    }
  }
}
