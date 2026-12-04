import Joi from "joi"
import pathLib from "path"
import appManager from "../../../apps/appManager.js"
import options from "../../../config/options.js"
import tempPath from "../../../tools/tempPath.js"
import { imageToAscii } from "../../../tools/imageToAscii.js"

export default {
  name: "查看共享屏幕",
  id: "screenCapture",
  mode: {
    read: true,
    write: false
  },

  async fn(argObj, metaData) {
    const { value, error } = this.joi().validate(argObj || {})
    if (error) {
      return `错误：${error.details[0].message}`
    }

    const currentListId = metaData?.listId
    if (typeof currentListId !== "number") {
      throw new Error(`[screenCapture] 系统错误：metaData 中缺少必需的 listId 参数 (当前值为: ${currentListId})`)
    }

    let targetAppIdStr = String(value.appId || "").trim()
    if (targetAppIdStr) {
      const app = appManager.get(targetAppIdStr)
      if (!app || app.type !== "screenShare") {
        return `未找到 appId 为 ${targetAppIdStr} 的共享屏幕实例。`
      }
      if (Number(app.data?.listId ?? 0) !== currentListId) {
        return "权限不足：该共享屏幕实例不属于当前会话列表。"
      }
      const stateRes = await appManager.dispatch(targetAppIdStr, "getState", {})
      if (!stateRes?.ok || !stateRes.data?.sharingEnabled) {
        return `共享屏幕实例 (${targetAppIdStr}) 当前未开启「允许 AI 查看」授权，出于隐私保护已拒绝截屏。`
      }
    } else {
      const ownedAppsArr = []
      for (const app of appManager.apps.values()) {
        if (app.type !== "screenShare") {
          continue
        }
        if (Number(app.data?.listId ?? 0) !== currentListId) {
          continue
        }
        ownedAppsArr.push(app)
      }

      if (ownedAppsArr.length === 0) {
        return "当前会话列表下未打开「共享屏幕」应用。请先提示管理员在当前会话列表打开共享屏幕（或将共享屏幕目标会话切换到当前列表）并开启「允许 AI 查看」。"
      }

      let enabledAppIdStr = ""
      for (const app of ownedAppsArr) {
        const sRes = await appManager.dispatch(app.id, "getState", {})
        if (sRes?.ok && sRes.data?.sharingEnabled) {
          enabledAppIdStr = app.id
          break
        }
      }

      if (!enabledAppIdStr) {
        return "当前会话列表下的「共享屏幕」尚未开启「允许 AI 查看」授权，出于隐私保护已拒绝截屏。请提示管理员开启共享开关后再试。"
      }
      targetAppIdStr = enabledAppIdStr
    }

    // 探测当前模型是否支持多模态图片输入（沿用 browserScreenshot 标准探针逻辑）
    let isVisionSupported = true
    if (metaData?.aiAskInstance?.openAi) {
      const ai = metaData.aiAskInstance
      if (ai.isVisionSupported === undefined) {
        try {
          const testRes = await ai.openAi.chat.completions.create({
            model: ai.aiConfig.model,
            max_tokens: 16,
            messages: [
              {
                role: "user",
                content: [
                  { type: "text", text: "t" },
                  {
                    type: "image_url",
                    image_url: {
                      url: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAEElEQVR4nGNgGAWjYBTAAAADEAABPywr7AAAAABJRU5ErkJggg=="
                    }
                  }
                ]
              }
            ]
          })
          ai.isVisionSupported = true
          const totalTokens = testRes.usage?.total_tokens || 0
          if (totalTokens > 0) {
            try {
              const aiList = await options.get("ai_aiList")
              const modelIndex = aiList.findIndex((m) => m.id === ai.modelId)
              if (modelIndex !== -1) {
                aiList[modelIndex].preTokens = Number(aiList[modelIndex].preTokens) - totalTokens
                await options.set("ai_aiList", aiList)
              }
            } catch (tokenErr) {
              console.error("[screenCapture] 扣除探针 token 失败:", tokenErr)
            }
          }
        } catch (err) {
          ai.isVisionSupported = false
          console.warn(`[screenCapture] 检测到模型 [${ai.aiConfig.model}] 不支持多模态图片:`, err?.message || err)
        }
      }
      isVisionSupported = ai.isVisionSupported
    }

    // 严格锁定：只允许截取该共享屏幕实例中管理员当前选定的共享画面（单个窗口或整个屏幕）
    const capRes = await appManager.dispatch(targetAppIdStr, "captureNow", {
      fromAi: true
    })
    if (!capRes?.ok || !capRes.data) {
      return `截取共享屏幕失败：${capRes?.msg || "未知错误"}`
    }

    const attachObj = capRes.data
    if (!isVisionSupported) {
      const imagePathStr = pathLib.join(tempPath.get("attachment"), attachObj.id)
      const asciiArtStr = await imageToAscii(imagePathStr, 80)
      return `【共享屏幕截图成功（实例:${targetAppIdStr}，来源:${attachObj.sourceName || "屏幕"}）】。当前模型不支持图片输入，已转换为 ASCII 字符画供参考：\n\n\`\`\`text\n${asciiArtStr}\n\`\`\``
    }

    if (metaData?.callSource === "acpMcp") {
      return `已获取共享屏幕画面（实例：${targetAppIdStr}，来源：${attachObj.sourceName || "屏幕"}，${attachObj.width}x${attachObj.height}），请直接结合图像内容回答管理员。\n[attachid:${attachObj.id}]`
    }

    if (metaData?.aiAskInstance) {
      const tipAsk = metaData.aiAskInstance.addAsk(
        "系统",
        "user",
        `[共享屏幕快照(ID:${targetAppIdStr} / ${attachObj.sourceName || "屏幕"})] [attachid:${attachObj.id}]`,
        {
          isSystem: 1,
          group: "tip",
          toolCallGroupId: metaData.toolCallGroupId,
          toolCallStage: "process",
          attachments: [
            {
              id: attachObj.id,
              url: attachObj.url,
              type: "image"
            }
          ]
        }
      )
      if (metaData.onResponse) {
        await metaData.onResponse(tipAsk)
      }
    }

    return `已获取共享屏幕画面（实例：${targetAppIdStr}，来源：${attachObj.sourceName || "屏幕"}，${attachObj.width}x${attachObj.height}），请直接结合图像内容回答管理员。`
  },

  joi() {
    return Joi.object({
      appId: Joi.string().allow("").optional().description("可选，指定当前会话列表归属的共享屏幕实例 ID；留空则自动使用当前会话列表下首个已开启共享授权的实例。")
    })
  },

  getDoc() {
    return "截取当前会话列表归属的「共享屏幕」应用中管理员主动选定并授权共享的画面（单个窗口或整个屏幕）。严格按会话列表隔离，无法访问其他会话列表的共享屏幕实例，也无法查看管理员未共享的其他窗口。"
  }
}
