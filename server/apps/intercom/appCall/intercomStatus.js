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
  name: "查看对讲机播放状态",
  id: "intercomStatus",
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
        throw new Error(`[intercomStatus] 系统错误：metaData 中缺少必需的 listId 参数 (当前值为: ${currentListId})`)
      }

      let targetAppIdStr = String(value.appId || "").trim()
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
        if (ownedArr.length === 0) {
          return `当前会话列表 (#${currentListId}) 尚未打开对讲机，播放状态：空闲（待播报队列为空）。`
        }
        targetAppIdStr = ownedArr[0].id
      }

      const resObj = await appManager.dispatch(targetAppIdStr, "getPlaybackStatus", {
        historyLimit: value.historyLimit
      })

      if (!resObj || !resObj.ok || !resObj.data) {
        return `获取对讲机播放状态失败：${resObj?.msg || "未知错误"}`
      }

      const statusObj = resObj.data
      const stateLabelMap = {
        idle: "空闲",
        synthesizing: "正在合成语音",
        speaking: "正在播报"
      }
      const modeLabelStr = statusObj.listenMode === "voiceInput" ? "语音输入" : "实时对讲"
      const lineArr = [
        `【对讲机播放与监听状态（实例：${targetAppIdStr}）】`,
        `- 播报状态：${stateLabelMap[statusObj.playbackState] || statusObj.playbackState}`,
        `- 语音监听：${statusObj.listening ? "监听中" : "已关闭"} | 模式：${modeLabelStr} | 绑定会话列表 ID：${statusObj.targetListId ?? currentListId}`,
        `- 已打开窗口数：${statusObj.openWindowCount}`,
        `- 当前引擎：${statusObj.engine}${statusObj.muted ? "（已静音/仅字幕）" : ""} | 音量：${statusObj.volume} | 语速：${statusObj.speed}`
      ]

      if (statusObj.lastInterruption) {
        const intrObj = statusObj.lastInterruption
        lineArr.push(
          `- 最近一次管理员打断：管理员说「${intrObj.userText}」` +
          (intrObj.interruptedTtsText ? `（打断了正在朗读的「${intrObj.interruptedTtsText}」）` : "") +
          (intrObj.interruptedReply ? "（同时切断了 AI 当前回复）" : "")
        )
      }

      if (statusObj.currentItem) {
        lineArr.push(
          `- 当前条目：[${statusObj.currentItem.speaker}] ${statusObj.currentItem.text}` +
          (statusObj.currentItem.errorMsg ? `（异常：${statusObj.currentItem.errorMsg}）` : "")
        )
      } else {
        lineArr.push("- 当前条目：无")
      }

      lineArr.push(`- 待播报队列（共 ${statusObj.queueLength} 条）：`)
      if (statusObj.queue && statusObj.queue.length > 0) {
        for (const qItemObj of statusObj.queue) {
          lineArr.push(`  ${qItemObj.index}. [${qItemObj.speaker}] ${qItemObj.text}`)
        }
      } else {
        lineArr.push("  （空）")
      }

      if (value.historyLimit > 0) {
        lineArr.push(`- 最近播报记录（最多 ${value.historyLimit} 条）：`)
        if (statusObj.recentHistory && statusObj.recentHistory.length > 0) {
          for (const hItemObj of statusObj.recentHistory) {
            lineArr.push(
              `  · [${hItemObj.speaker}] ${hItemObj.text}` +
              (hItemObj.errorMsg ? `（异常：${hItemObj.errorMsg}）` : "")
            )
          }
        } else {
          lineArr.push("  （暂无）")
        }
      }

      return lineArr.join("\n")
    } catch (err) {
      console.error("[intercomStatus] 执行异常:", err)
      return `获取对讲机播放状态异常：${err.message}`
    }
  },

  joi() {
    return Joi.object({
      appId: Joi.string().allow("").optional().description("可选，指定当前会话列表归属的对讲机实例 ID"),
      historyLimit: Joi.number().integer().min(0).max(30).default(5).description("可选，返回最近播报历史条数，默认 5，传 0 不返回历史")
    })
  },

  getDoc() {
    return "查询当前会话列表归属的对讲机 App 的语音播放状态、语音监听模式与状态、管理员语音打断记录、正在播放的台词、待播报队列明细以及最近播报历史和异常信息。严格按会话列表隔离，只读操作，无需管理员确认。"
  }
}
