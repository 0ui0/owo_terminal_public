import Joi from "joi"
import appManager from "../../../apps/appManager.js"

const findOwnedIntercomApps = (currentListIdNum) => {
  const resultArr = []
  for (const app of appManager.apps.values()) {
    if (app.type !== "intercom") {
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
  name: "对讲机语音播报",
  id: "intercomSpeak",
  hasConfirm: false,
  mode: {
    read: true,
    write: false
  },

  async fn(argObj, metaData) {
    try {
      const { value, error } = this.joi().validate(argObj)
      if (error) {
        return `错误：${error.details[0].message}`
      }

      const currentListId = metaData?.listId
      if (typeof currentListId !== "number") {
        throw new Error(`[intercomSpeak] 系统错误：metaData 中缺少必需的 listId 参数 (当前值为: ${currentListId})`)
      }

      const {
        text,
        speaker = "宅喵",
        speed = 0,
        interrupt = false,
        appId = ""
      } = value

      let targetAppIdStr = String(appId || "").trim()
      if (targetAppIdStr) {
        const foundApp = appManager.get(targetAppIdStr)
        if (!foundApp || foundApp.type !== "intercom") {
          return `未找到 appId 为 ${targetAppIdStr} 的对讲机实例。`
        }
        if (Number(foundApp.data?.listId ?? 0) !== currentListId) {
          return "权限不足：该对讲机实例不属于当前会话列表。"
        }
      } else {
        const ownedArr = findOwnedIntercomApps(currentListId)
        if (ownedArr.length > 0) {
          targetAppIdStr = ownedArr[0].id
        } else {
          const launchRes = await appManager.launch("intercom", {
            data: {
              listId: currentListId,
              targetListId: currentListId
            }
          })
          if (!launchRes || !launchRes.ok || !launchRes.app) {
            return `播报失败：自动启动当前会话列表的对讲机窗口失败（${launchRes?.msg || "未知错误"}）`
          }
          targetAppIdStr = launchRes.app.id
        }
      }

      const resObj = await appManager.dispatch(targetAppIdStr, "speak", {
        text,
        speaker,
        speed,
        interrupt
      })

      if (resObj && resObj.ok) {
        return `已发送至对讲机播报队列（实例：${targetAppIdStr}，当前排队数：${resObj.data?.queueLength ?? 0}）：${text}`
      }
      return `播报失败：${resObj?.msg || "未知错误"}`
    } catch (err) {
      console.error("[intercomSpeak] 执行异常:", err)
      return `播报异常：${err.message}`
    }
  },

  joi() {
    return Joi.object({
      text: Joi.string().trim().min(1).max(1000).required().description("要通过语音播报并显示在对讲机聊天气泡里的台词文本"),
      speaker: Joi.string().allow("").default("宅喵").description("可选，说话人名称标签，默认为宅喵"),
      speed: Joi.number().min(0).max(2.0).default(0).description("可选，临时语速倍率（0 表示使用对讲机当前默认语速，0.5-2.0 可调）"),
      interrupt: Joi.boolean().default(false).description("可选，是否清空当前队列并立刻打断播报本句，默认 false 排队播报"),
      appId: Joi.string().allow("").optional().description("可选，指定当前会话列表归属的对讲机实例 ID")
    })
  },

  getDoc() {
    return "调用当前会话列表归属的对讲机 App 将一句话通过语音合成播放出来，并在对讲机主界面的聊天气泡中以打字机效果逐字打出。严格按会话列表隔离；若当前会话列表未打开对讲机将自动启动绑定窗口，无需管理员确认。"
  }
}
