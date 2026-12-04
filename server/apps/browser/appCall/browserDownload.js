import Joi from "joi"
import pathLib from "path"
import electron from "electron"
import appManager from "../../../apps/appManager.js"
import waitConfirm from "../../../tools/waitConfirm.js"

const inferFilenameFromUrl = (urlStr) => {
  try {
    const parsedUrl = new URL(urlStr)
    const rawNameStr = decodeURIComponent(pathLib.basename(parsedUrl.pathname || ""))
    if (rawNameStr && rawNameStr !== "/" && rawNameStr !== ".") {
      return rawNameStr
    }
  } catch (err) {
    console.error("[browserDownload] 解析 URL 文件名失败:", err)
  }
  return "（由服务器响应头自动决定文件名）"
}

const formatRawResponse = (rawVal) => {
  try {
    return JSON.stringify(rawVal, null, 2)
  } catch (err) {
    console.error("[browserDownload] 序列化原始响应失败:", err)
    return String(rawVal)
  }
}

export default {
  name: "浏览器下载文件",
  id: "browserDownload",
  hasConfirm: true,
  mode: {
    read: false,
    write: true
  },

  async fn(argObj, metaData) {
    let commentSuffixStr = ""
    try {
      const { value, error } = this.joi().validate(argObj)
      if (error) {
        return `错误：${error.details[0].message}\n原始响应数据：\n${formatRawResponse(error.details)}`
      }

      const {
        url,
        savePath = "",
        appId = ""
      } = value
      const electronApp = electron.app || (electron.remote && electron.remote.app)
      const defaultDownloadsDirStr = electronApp ? electronApp.getPath("downloads") : ""
      const inferredNameStr = inferFilenameFromUrl(url)
      const displaySavePathStr = savePath
        ? savePath
        : (defaultDownloadsDirStr ? pathLib.join(defaultDownloadsDirStr, inferredNameStr) : inferredNameStr)

      const existingBrowserArr = appManager.getSummary().filter(a => a.type === "browser")
      let targetAppIdStr = appId || (existingBrowserArr.length > 0 ? existingBrowserArr[0].id : "")

      const userConfirm = await waitConfirm({
        type: "tip",
        title: "是否允许浏览器下载文件",
        content: [
          `下载地址：${url}`,
          `保存路径：${displaySavePathStr}`,
          `浏览器实例：${targetAppIdStr || "无运行中实例（确认后将自动启动内置浏览器）"}`,
          "执行方式：异步下载（提交后立即返回，可在下载管理器查看进度）"
        ].join("\n"),
        argsDesc: `| 参数 | 值 |\n| :--- | :--- |\n| url | ${url} |\n| savePath | ${displaySavePathStr} |\n| appId | ${targetAppIdStr || "自动"} |`,
        listId: metaData?.listId || 0,
        ext: {
          identifier: `tool:${this.id}`,
          toolId: this.id
        }
      })

      commentSuffixStr = userConfirm.comment
        ? `\n管理员备注：${userConfirm.comment}`
        : "\n管理员备注：无"

      if (!userConfirm.ok) {
        return `管理员拒绝了浏览器下载请求。${commentSuffixStr}`
      }

      if (appId) {
        if (!appManager.get(appId)) {
          return `下载失败：找不到 ID 为 ${appId} 的浏览器实例${commentSuffixStr}`
        }
        targetAppIdStr = appId
      } else {
        // 自动模式：确认后重新检查实例存活，失效则复用其他存活实例或新建最小化实例
        if (!targetAppIdStr || !appManager.get(targetAppIdStr)) {
          const aliveBrowserArr = appManager.getSummary().filter(a => a.type === "browser")
          if (aliveBrowserArr.length > 0) {
            targetAppIdStr = aliveBrowserArr[0].id
          } else {
            const launchRes = await appManager.launch("browser", {
              data: {
                url: "about:blank",
                window: {
                  minimized: true
                }
              }
            })
            if (!launchRes || !launchRes.ok || !launchRes.app) {
              return `下载失败：自动启动浏览器实例失败（${launchRes?.msg || "未知错误"}）\n原始响应数据：\n${formatRawResponse(launchRes)}${commentSuffixStr}`
            }
            targetAppIdStr = launchRes.app.id
          }
        }
      }

      const resObj = await appManager.dispatch(targetAppIdStr, "downloadUrl", {
        url,
        savePath
      })

      if (resObj && resObj.ok) {
        const infoObj = resObj.data || {}
        return `已异步提交下载任务！\n任务 ID：${infoObj.id || "未知"}\n下载地址：${url}\n目标路径：${infoObj.savePath || displaySavePathStr}\n提示：下载在后台进行，请调用 browserDownloadManage(action="list") 查看实时进度、HTTP 状态码与完成状态；如遇中断可调用 browserDownloadManage(action="resume", downloadId="${infoObj.id || ""}") 继续或重试。${commentSuffixStr}`
      }

      return `下载失败：${String(resObj?.msg || "未知错误")}\n原始响应数据：\n${formatRawResponse(resObj)}${commentSuffixStr}`
    } catch (err) {
      console.error("[browserDownload] 执行异常:", err)
      const rawErrObj = {
        name: err?.name || "Error",
        message: err?.message || String(err),
        code: err?.code || "",
        stack: err?.stack || ""
      }
      return `下载异常：${rawErrObj.message}\n原始响应数据：\n${formatRawResponse(rawErrObj)}${commentSuffixStr}`
    }
  },

  joi() {
    return Joi.object({
      url: Joi.string().uri({ scheme: ["http", "https"] }).required().description("要下载的文件 HTTP/HTTPS 链接"),
      savePath: Joi.string().allow("").default("").description("可选，指定保存的本地绝对路径（可为文件路径或目录路径）；留空则自动保存到系统下载目录"),
      appId: Joi.string().allow("").default("").description("可选，指定关联的浏览器实例 ID；留空则自动使用现有实例或启动新实例")
    })
  },

  getDoc() {
    return "使用内置浏览器分区（自动携带浏览器登录态 Cookie 与标准 Chrome 请求头）异步发起文件下载到本地，提交后立即返回。请配合 browserDownloadManage(action='list') 查看下载进度与状态，中断时可调用 resume 继续。执行前需管理员确认。"
  }
}
