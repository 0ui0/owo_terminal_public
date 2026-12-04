import Joi from "joi"
import appManager from "../../../apps/appManager.js"

const findLiveAssistantApps = () => {
  const resultArr = []
  for (const app of appManager.apps.values()) {
    if (app.type === "liveAssistant") {
      resultArr.push(app)
    }
  }
  return resultArr
}

export default {
  name: "查询直播间近期弹幕与状态",
  id: "liveGetMessages",
  hasConfirm: false,
  mode: {
    read: true,
    write: false
  },

  async fn(argObj) {
    try {
      const { value, error } = this.joi().validate(argObj || {})
      if (error) {
        return `错误：${error.details[0].message}`
      }

      const targetAppIdStr = String(value.appId || "").trim()
      let targetApp = null
      if (targetAppIdStr) {
        const foundApp = appManager.get(targetAppIdStr)
        if (!foundApp || foundApp.type !== "liveAssistant") {
          return `未找到 appId 为 ${targetAppIdStr} 的直播助手实例。`
        }
        targetApp = foundApp
      } else {
        const runningArr = findLiveAssistantApps()
        if (runningArr.length === 0) {
          return "当前尚未打开「直播助手」应用，请提示管理员从桌面启动直播助手并连接直播间。"
        }
        targetApp = runningArr[0]
      }

      const resObj = await appManager.dispatch(targetApp.id, "getRecentMessages", {
        limit: value.limit,
        types: value.types
      })
      if (!resObj?.ok || !resObj.data) {
        return `获取直播间消息失败：${resObj?.msg || "未知错误"}`
      }

      return JSON.stringify(resObj.data, null, 2)
    } catch (err) {
      console.error("[liveGetMessages] 执行异常:", err)
      return `查询直播间消息失败：${err?.message || String(err || "未知错误")}`
    }
  },

  joi() {
    return Joi.object({
      appId: Joi.string().allow("").optional().description("可选，指定直播助手实例 ID；不传则默认读取当前已打开的第一个直播助手"),
      limit: Joi.number().integer().min(1).max(200).default(30).optional().description("返回最近消息条数，默认 30 条"),
      types: Joi.array().items(Joi.string().valid("chat", "gift", "sc", "member", "like", "follow", "room")).optional().description("可选，按事件类型筛选")
    })
  },

  getDoc() {
    return "查询运行中的「直播助手」应用近期收到的直播间弹幕、礼物、醒目留言、在线人数及连接状态。只读操作，无需管理员确认。"
  }
}
