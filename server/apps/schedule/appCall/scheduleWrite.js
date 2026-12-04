import Joi from "joi"
import appManager from "../../../apps/appManager.js"
import waitConfirm from "../../../tools/waitConfirm.js"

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
  name: "管理计划任务",
  id: "scheduleWrite",
  hasConfirm: true,
  mode: {
    read: false,
    write: true
  },

  async fn(argObj, metaData) {
    let commentSuffixStr = ""
    try {
      const { value, error } = this.joi().validate(argObj || {})
      if (error) {
        return `错误：${error.details[0].message}`
      }

      const currentListId = metaData?.listId
      if (typeof currentListId !== "number") {
        throw new Error(`[scheduleWrite] 系统错误：metaData 中缺少必需的 listId 参数 (当前值为: ${currentListId})`)
      }

      const targetAppIdStr = String(value.appId || "").trim()
      if (targetAppIdStr) {
        const foundApp = appManager.get(targetAppIdStr)
        if (!foundApp || foundApp.type !== "schedule") {
          return `未找到 appId 为 ${targetAppIdStr} 的计划任务实例。`
        }
        if (Number(foundApp.data?.listId ?? 0) !== currentListId) {
          return "权限不足：该计划任务实例不属于当前会话列表。"
        }
      }

      const actionLabelMap = {
        create: "新建计划任务",
        update: "修改计划任务",
        toggle: "启停计划任务",
        delete: "删除计划任务",
        runNow: "立即触发计划任务"
      }

      const userConfirm = await waitConfirm({
        type: "tip",
        title: `是否允许 AI ${actionLabelMap[value.action] || value.action}`,
        content: [
          `操作类型：${actionLabelMap[value.action] || value.action}`,
          `归属会话列表：#${currentListId}`,
          value.taskId ? `任务 ID：${value.taskId}` : "",
          value.name ? `任务名称：${value.name}` : "",
          value.scheduleType ? `周期类型：${value.scheduleType}` : "",
          value.prompt ? `触发指令：${value.prompt.slice(0, 200)}` : ""
        ].filter(Boolean).join("\n"),
        argsDesc: `| 参数 | 值 |\n| :--- | :--- |\n| action | ${value.action} |\n| listId | ${currentListId} |\n| taskId | ${value.taskId || "-"} |\n| name | ${value.name || "-"} |\n| scheduleType | ${value.scheduleType || "-"} |`,
        listId: currentListId,
        ext: {
          identifier: `tool:${this.id}`,
          toolId: this.id
        }
      })

      commentSuffixStr = userConfirm.comment
        ? `\n管理员备注：${userConfirm.comment}`
        : "\n管理员备注：无"

      if (!userConfirm.ok) {
        return `管理员拒绝了此计划任务写操作。${commentSuffixStr}`
      }

      let activeAppIdStr = targetAppIdStr
      if (!activeAppIdStr) {
        const ownedArr = findOwnedScheduleApps(currentListId)
        if (ownedArr.length > 0) {
          activeAppIdStr = ownedArr[0].id
        } else {
          const launchRes = await appManager.launch("schedule", {
            data: {
              listId: currentListId
            }
          })
          if (!launchRes?.ok || !launchRes.app?.id) {
            return `操作失败：自动启动当前会话列表的计划任务应用失败（${launchRes?.msg || "未知错误"}）${commentSuffixStr}`
          }
          activeAppIdStr = launchRes.app.id
        }
      }

      const dispatchActionMap = {
        create: "createTask",
        update: "updateTask",
        toggle: "toggleTask",
        delete: "deleteTask",
        runNow: "runNow"
      }

      const resObj = await appManager.dispatch(activeAppIdStr, dispatchActionMap[value.action], {
        taskId: value.taskId,
        name: value.name,
        prompt: value.prompt,
        scheduleType: value.scheduleType,
        intervalSec: value.intervalSec,
        delaySec: value.delaySec,
        runAt: value.runAt,
        timeOfDay: value.timeOfDay,
        weekdays: value.weekdays,
        cronExpr: value.cronExpr,
        maxRuns: value.maxRuns,
        memo: value.memo,
        status: value.status
      })

      if (resObj?.ok) {
        return `${resObj.msg}\n结果详情：\n${JSON.stringify(resObj.data || {}, null, 2)}${commentSuffixStr}`
      }
      return `计划任务写操作失败：${resObj?.msg || "未知错误"}${commentSuffixStr}`
    } catch (err) {
      console.error("[scheduleWrite] 执行异常:", err)
      return `计划任务写操作异常：${err?.message || String(err || "未知错误")}${commentSuffixStr}`
    }
  },

  joi() {
    return Joi.object({
      action: Joi.string().valid("create", "update", "toggle", "delete", "runNow").required().description("写操作类型：create 新建、update 修改、toggle 启停、delete 删除、runNow 立即执行一次"),
      appId: Joi.string().allow("").optional().description("可选，当前会话列表归属的计划任务实例 ID"),
      taskId: Joi.string().allow("").optional().description("update / toggle / delete / runNow 时必填的目标任务 ID"),
      name: Joi.string().max(120).optional().description("任务名称"),
      prompt: Joi.string().max(4000).optional().description("任务触发时发送给 AI 的指令正文"),
      scheduleType: Joi.string().valid("once", "every", "daily", "weekly", "cron").optional().description("周期类型：once 一次性、every 固定间隔(≥10秒)、daily 每天、weekly 每周、cron 标准5位表达式"),
      intervalSec: Joi.number().integer().min(10).optional().description("every 模式间隔秒数（最小 10）"),
      delaySec: Joi.number().integer().min(10).optional().description("once 模式延迟秒数（最小 10）"),
      runAt: Joi.number().optional().description("once 模式目标触发时间戳（毫秒）"),
      timeOfDay: Joi.string().pattern(/^\d{1,2}:\d{2}$/).optional().description("daily / weekly 模式每日触发时刻，格式 HH:mm"),
      weekdays: Joi.array().items(Joi.number().integer().min(0).max(6)).optional().description("weekly 模式星期数组（0=周日 .. 6=周六）"),
      cronExpr: Joi.string().optional().description("cron 模式标准 5 位表达式（分 时 日 月 周）"),
      maxRuns: Joi.number().integer().min(0).optional().description("最大执行次数，0 表示不限制（once 自动为 1）"),
      memo: Joi.string().max(4000).optional().description("任务初始留言板内容"),
      status: Joi.string().valid("active", "paused", "ended").optional().description("任务状态")
    })
  },

  getDoc() {
    return "对当前会话列表归属的「计划任务」进行创建、修改、启停、删除或立即执行操作。严格绑定当前会话列表，属于写操作，执行前必须经管理员批准，且无论批准或拒绝均会附带管理员备注。"
  }
}
