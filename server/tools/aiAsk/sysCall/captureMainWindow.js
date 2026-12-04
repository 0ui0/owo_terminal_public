import Joi from "joi"
import electron from "electron"
import axios from "axios"
import pathLib from "path"
import ioServer from "../../../ioServer/ioServer.js"
import options from "../../../config/options.js"
import tempPath from "../../../tools/tempPath.js"
import { imageToAscii } from "../../../tools/imageToAscii.js"

const pickMainWindow = () => {
  if (!electron?.BrowserWindow?.getAllWindows) {
    return null
  }
  const winsArr = electron.BrowserWindow.getAllWindows().filter((win) => (
    win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()
  ))
  if (winsArr.length === 0) {
    return null
  }
  const focusedWin = electron.BrowserWindow.getFocusedWindow?.()
  if (focusedWin && winsArr.includes(focusedWin)) {
    return focusedWin
  }
  const localWin = winsArr.find((win) => {
    const urlStr = String(win.webContents.getURL?.() || "")
    return /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(urlStr)
  })
  return localWin || winsArr[0]
}

const uploadPngBuffer = async (pngBuf, widthNum = 0, heightNum = 0) => {
  const portNum = ioServer.server?.info?.port
  if (!portNum) {
    throw new Error("无法获取后端服务端口，无法上传主界面截图")
  }

  const formData = new FormData()
  formData.append("file", new Blob([pngBuf], { type: "image/png" }), `mainwindow_${Date.now()}.png`)

  const uploadRes = await axios.post(`http://localhost:${portNum}/api/attachments/set`, formData, {
    timeout: 30000
  })
  if (!uploadRes?.data?.id) {
    throw new Error("附件上传接口未返回有效的附件 ID")
  }

  return {
    id: uploadRes.data.id,
    filename: uploadRes.data.filename || uploadRes.data.id,
    url: uploadRes.data.url || `/attachment/${uploadRes.data.id}`,
    type: uploadRes.data.type || "image",
    width: widthNum,
    height: heightNum,
    timestamp: Date.now()
  }
}

export default {
  name: "截取软件主界面",
  id: "captureMainWindow",
  mode: {
    read: true,
    write: false
  },

  async fn(argObj, metaData) {
    const { value, error } = this.joi().validate(argObj || {})
    if (error) {
      return `错误：${error.details[0].message}`
    }

    const targetWin = pickMainWindow()
    if (!targetWin) {
      return "未找到正在运行的桌面主窗口（当前可能运行在无桌面窗口的纯服务端模式下）。"
    }

    const contentBoundsObj = targetWin.getContentBounds?.() || { width: 0, height: 0, x: 0, y: 0 }
    const logicalWNum = Number(contentBoundsObj.width) || 0
    const logicalHNum = Number(contentBoundsObj.height) || 0

    let attachObj = null
    try {
      let nativeImg = await targetWin.webContents.capturePage()
      const origSizeObj = nativeImg?.getSize?.()
      if (!origSizeObj || origSizeObj.width <= 0 || origSizeObj.height <= 0) {
        return "截取软件主界面失败：捕获到的画面为空。"
      }

      if (value.crop) {
        const rxNum = Math.max(0, Math.min(1, Number(value.crop.x) || 0))
        const ryNum = Math.max(0, Math.min(1, Number(value.crop.y) || 0))
        const rwNum = Math.max(0, Math.min(1 - rxNum, Number(value.crop.width) || 0))
        const rhNum = Math.max(0, Math.min(1 - ryNum, Number(value.crop.height) || 0))
        if (rwNum > 0.01 && rhNum > 0.01) {
          const cropWNum = Math.max(16, Math.round(origSizeObj.width * rwNum))
          const cropHNum = Math.max(16, Math.round(origSizeObj.height * rhNum))
          const cropXNum = Math.min(origSizeObj.width - cropWNum, Math.max(0, Math.round(origSizeObj.width * rxNum)))
          const cropYNum = Math.min(origSizeObj.height - cropHNum, Math.max(0, Math.round(origSizeObj.height * ryNum)))
          nativeImg = nativeImg.crop({
            x: cropXNum,
            y: cropYNum,
            width: cropWNum,
            height: cropHNum
          })
        }
      }

      const finalSizeObj = nativeImg.getSize()
      const pngBuf = nativeImg.toPNG()
      attachObj = await uploadPngBuffer(pngBuf, finalSizeObj.width, finalSizeObj.height)
    } catch (err) {
      console.error("[captureMainWindow] 截取软件主界面失败:", err)
      return `截取软件主界面失败：${err?.message || String(err)}`
    }

    // 探测当前模型是否支持多模态图片输入
    let isVisionSupportedBool = true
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
          const totalTokensNum = testRes.usage?.total_tokens || 0
          if (totalTokensNum > 0) {
            try {
              const aiListArr = await options.get("ai_aiList")
              const modelIndexNum = aiListArr.findIndex((m) => m.id === ai.modelId)
              if (modelIndexNum !== -1) {
                aiListArr[modelIndexNum].preTokens = Number(aiListArr[modelIndexNum].preTokens) - totalTokensNum
                await options.set("ai_aiList", aiListArr)
              }
            } catch (tokenErr) {
              console.error("[captureMainWindow] 扣除探针 token 失败:", tokenErr)
            }
          }
        } catch (err) {
          ai.isVisionSupported = false
          console.warn(`[captureMainWindow] 检测到模型 [${ai.aiConfig.model}] 不支持多模态图片:`, err?.message || err)
        }
      }
      isVisionSupportedBool = ai.isVisionSupported
    }

    const sizeInfoStr = logicalWNum > 0 && logicalHNum > 0
      ? `主界面逻辑尺寸：${logicalWNum}x${logicalHNum}px，截图分辨率：${attachObj.width}x${attachObj.height}px`
      : `截图分辨率：${attachObj.width}x${attachObj.height}px`

    if (!isVisionSupportedBool) {
      const imagePathStr = pathLib.join(tempPath.get("attachment"), attachObj.id)
      const asciiArtStr = await imageToAscii(imagePathStr, 80)
      return `【软件主界面截图成功（${sizeInfoStr}）】。当前模型不支持图片输入，已转换为 ASCII 字符画供参考：\n\n\`\`\`text\n${asciiArtStr}\n\`\`\``
    }

    if (metaData?.callSource === "acpMcp") {
      return `已获取软件主界面截图（${sizeInfoStr}），请直接结合图像内容分析或回答。\n[attachid:${attachObj.id}]`
    }

    if (metaData?.aiAskInstance) {
      const tipAsk = metaData.aiAskInstance.addAsk(
        "系统",
        "user",
        `[软件主界面截图(${sizeInfoStr})] [attachid:${attachObj.id}]`,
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

    return `已获取软件主界面截图（${sizeInfoStr}），请直接结合图像内容分析或回答。`
  },

  joi() {
    return Joi.object({
      crop: Joi.object({
        x: Joi.number().min(0).max(1).required().description("左上角 X 比例（0~1）"),
        y: Joi.number().min(0).max(1).required().description("左上角 Y 比例（0~1）"),
        width: Joi.number().min(0.01).max(1).required().description("宽度比例（0~1）"),
        height: Joi.number().min(0.01).max(1).required().description("高度比例（0~1）")
      }).optional().description("可选，归一化局部裁剪区域（0~1），留空则截取完整软件主界面。")
    })
  },

  getDoc() {
    return "无授权直接截取当前喵终端软件自身的主界面画面（不依赖打开共享屏幕 App，也不需要系统录屏权限）。适用于任何时候自查软件 UI 排版、弹窗状态、前端显示效果等；如需查看外部桌面或其他软件窗口，请改用共享屏幕工具。"
  }
}
