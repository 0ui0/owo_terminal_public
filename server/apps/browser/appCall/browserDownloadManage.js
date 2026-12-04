import Joi from "joi"
import appManager from "../../../apps/appManager.js"

const formatRawResponse = (rawVal) => {
  try {
    return JSON.stringify(rawVal, null, 2)
  } catch (err) {
    console.error("[browserDownloadManage] 序列化原始响应失败:", err)
    return String(rawVal)
  }
}

export default {
  name: "浏览器下载管理",
  id: "browserDownloadManage",
  mode: {
    read: true,
    write: false
  },

  async fn(argObj) {
    try {
      const { value, error } = this.joi().validate(argObj)
      if (error) {
        return `错误：${error.details[0].message}\n原始响应数据：\n${formatRawResponse(error.details)}`
      }

      const {
        action = "list",
        downloadId = "",
        appId = ""
      } = value

      const existingBrowserArr = appManager.getSummary().filter(a => a.type === "browser")
      const targetAppIdStr = appId || (existingBrowserArr.length > 0 ? existingBrowserArr[0].id : "")

      if (!targetAppIdStr) {
        return action === "list"
          ? "当前没有运行中的浏览器实例，暂无下载记录。"
          : "错误：当前没有运行中的浏览器实例，无法操作下载任务。"
      }

      if (!appManager.get(targetAppIdStr)) {
        return `错误：找不到 ID 为 ${targetAppIdStr} 的浏览器实例。`
      }

      if (action === "list") {
        const resObj = await appManager.dispatch(targetAppIdStr, "getDownloads", {})
        if (resObj && resObj.ok && Array.isArray(resObj.data)) {
          if (resObj.data.length === 0) {
            return "浏览器下载管理器当前为空，暂无下载任务。"
          }
          return `共 ${resObj.data.length} 条下载记录：\n${formatRawResponse(resObj.data)}`
        }
        return `获取下载列表失败：${String(resObj?.msg || "未知错误")}\n原始响应数据：\n${formatRawResponse(resObj)}`
      }

      if (!downloadId) {
        return `错误：执行 ${action} 操作必须提供 downloadId（请先调用 action="list" 查看任务 ID）。`
      }

      const dispatchActionMap = {
        resume: "resumeDownload",
        pause: "pauseDownload",
        cancel: "cancelDownload"
      }
      const resObj = await appManager.dispatch(targetAppIdStr, dispatchActionMap[action], {
        id: downloadId
      })

      if (resObj && resObj.ok) {
        return `${resObj.msg}\n当前下载列表：\n${formatRawResponse(resObj.data || [])}`
      }
      return `操作失败：${String(resObj?.msg || "未知错误")}\n原始响应数据：\n${formatRawResponse(resObj)}`
    } catch (err) {
      console.error("[browserDownloadManage] 执行异常:", err)
      const rawErrObj = {
        name: err?.name || "Error",
        message: err?.message || String(err),
        code: err?.code || "",
        stack: err?.stack || ""
      }
      return `下载管理异常：${rawErrObj.message}\n原始响应数据：\n${formatRawResponse(rawErrObj)}`
    }
  },

  joi() {
    return Joi.object({
      action: Joi.string()
        .valid("list", "resume", "pause", "cancel")
        .default("list")
        .description("操作类型：list（查看下载管理器状态列表与实时进度）、resume（继续或重试暂停/中断的下载）、pause（暂停下载）、cancel（取消下载）"),
      downloadId: Joi.string()
        .allow("")
        .default("")
        .description("下载任务 ID；执行 resume / pause / cancel 时必填，可先通过 action='list' 获取"),
      appId: Joi.string()
        .allow("")
        .default("")
        .description("可选，指定浏览器实例 ID；留空则自动使用现有浏览器实例")
    })
  },

  getDoc() {
    return "查看内置浏览器下载管理器的全部任务列表（含 id、文件名、进度百分比 progressPercent、receivedBytes/totalBytes、state、canResume、保存路径），并支持对指定任务执行继续/重试（resume）、暂停（pause）或取消（cancel）。"
  }
}
