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
  name: "读写计划任务留言板",
  id: "scheduleMemo",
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
        throw new Error(`[scheduleMemo] 系统错误：metaData 中缺少必需的 listId 参数 (当前值为: ${currentListId})`)
      }

      const ownedArr = findOwnedScheduleApps(currentListId)
      if (ownedArr.length === 0) {
        return `当前会话列表 (#${currentListId}) 未运行「计划任务」应用，无法访问留言板。`
      }
      const targetApp = ownedArr[0]

      if (value.action === "read") {
        const stateRes = await appManager.dispatch(targetApp.id, "getState", {})
        const taskObj = (stateRes?.data?.tasks || []).find((t) => t.id === value.taskId)
        if (!taskObj) {
          return `未在当前会话列表 (#${currentListId}) 找到任务 ${value.taskId}。`
        }
        return `【任务「${taskObj.name}」留言板】\n${taskObj.memo || "（空）"}`
      }

      const updateRes = await appManager.dispatch(targetApp.id, "updateMemo", {
        taskId: value.taskId,
        mode: value.action,
        content: value.content || ""
      })
      if (updateRes?.ok) {
        return `${updateRes.msg}\n当前留言板内容：\n${updateRes.data?.memo || "（空）"}`
      }
      return `更新留言板失败：${updateRes?.msg || "未知错误"}`
    } catch (err) {
      console.error("[scheduleMemo] 执行异常:", err)
      return `操作留言板异常：${err?.message || String(err || "未知错误")}`
    }
  },

  joi() {
    return Joi.object({
      action: Joi.string().valid("read", "write", "append", "clear").required().description("操作类型：read 读取、write 覆盖写入、append 追加一行、clear 清空"),
      taskId: Joi.string().required().description("目标计划任务的 taskId"),
      content: Joi.string().max(4000).allow("").optional().description("write 或 append 时要写入的留言板文本内容")
    })
  },

  getDoc() {
    return "读取或更新当前会话列表下指定计划任务的「AI 留言板」。每次计划任务触发时系统会自动将留言板内容拼接发送给 AI，适合跨轮次记录进度、上下文摘要或待办事项；无需管理员审批，严格按会话列表隔离。"
  }
}
