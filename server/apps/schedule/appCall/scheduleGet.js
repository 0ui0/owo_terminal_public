import Joi from "joi"
import appManager from "../../../apps/appManager.js"

const findOwnedScheduleApps = (currentListIdNum) => {
  const resultArr = []
  for (const app of appManager.apps.values()) {
    if (app.type !== "schedule") {
      continue
    }
    if (Number(app.data?.listId ?? 0) !== currentListIdNum) {
      continue
    }
    resultArr.push(app)
  }
  return resultArr
}

export default {
  name: "查询计划任务列表",
  id: "scheduleGet",
  hasConfirm: false,
  mode: {
    read: true,
    write: false
  },

  async fn(argObj, metaData) {
    try {
      const { value, error } = this.joi().validate(argObj || {})
      if (error) {
        return `错误：${error.details[0].message}`
      }

      const currentListId = metaData?.listId
      if (typeof currentListId !== "number") {
        throw new Error(`[scheduleGet] 系统错误：metaData 中缺少必需的 listId 参数 (当前值为: ${currentListId})`)
      }

      const targetAppIdStr = String(value.appId || "").trim()
      let targetApp = null
      if (targetAppIdStr) {
        const foundApp = appManager.get(targetAppIdStr)
        if (!foundApp || foundApp.type !== "schedule") {
          return `未找到 appId 为 ${targetAppIdStr} 的计划任务实例。`
        }
        if (Number(foundApp.data?.listId ?? 0) !== currentListId) {
          return "权限不足：该计划任务实例不属于当前会话列表。"
        }
        targetApp = foundApp
      } else {
        const ownedArr = findOwnedScheduleApps(currentListId)
        if (ownedArr.length === 0) {
          return `当前会话列表 (#${currentListId}) 尚未打开「计划任务」应用（计划任务仅在应用运行期间调度执行）。如需使用，请提示管理员打开或最小化当前会话列表的计划任务应用。`
        }
        targetApp = ownedArr[0]
      }

      const stateRes = await appManager.dispatch(targetApp.id, "getState", {})
      if (!stateRes?.ok || !stateRes.data) {
        return `获取计划任务列表失败：${stateRes?.msg || "未知错误"}`
      }

      const tasksArr = stateRes.data.tasks || []
      if (value.taskId) {
        const singleObj = tasksArr.find((t) => t.id === value.taskId)
        if (!singleObj) {
          return `未在当前会话列表 (#${currentListId}) 找到 taskId 为 ${value.taskId} 的计划任务。`
        }
        return JSON.stringify(singleObj, null, 2)
      }

      return JSON.stringify({
        appId: targetApp.id,
        listId: currentListId,
        schedulerRunning: stateRes.data.running,
        taskCount: tasksArr.length,
        tasks: tasksArr
      }, null, 2)
    } catch (err) {
      console.error("[scheduleGet] 执行异常:", err)
      return `查询计划任务失败：${err?.message || String(err || "未知错误")}`
    }
  },

  joi() {
    return Joi.object({
      appId: Joi.string().allow("").optional().description("可选，指定当前会话列表归属的计划任务实例 ID"),
      taskId: Joi.string().allow("").optional().description("可选，指定查询某一条任务的完整配置、留言板与执行回执")
    })
  },

  getDoc() {
    return "查询当前会话列表归属的「计划任务」应用中的任务列表、运行状态、留言板内容及最近执行回执。严格按会话列表隔离，只读操作，无需管理员确认。"
  }
}
