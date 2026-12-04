import fs from "fs-extra"
import pathLib from "path"
import idTool from "../../tools/idTool.js"
import tempPath from "../../tools/tempPath.js"

const pendingMap = new Map()

const createPending = (timeoutMsNum) => {
  const idStr = `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
  const promise = new Promise((resolve) => {
    const timerNum = setTimeout(() => {
      if (pendingMap.has(idStr)) {
        pendingMap.delete(idStr)
        resolve({ ok: false, msg: `客户端响应超时 (${timeoutMsNum}ms)` })
      }
    }, timeoutMsNum)
    pendingMap.set(idStr, { resolveFn: resolve, timerNum })
  })
  return { idStr, promise }
}

const resolvePending = (trackerIdStr, resultObj) => {
  const entryObj = pendingMap.get(trackerIdStr)
  if (!entryObj) {
    return false
  }
  clearTimeout(entryObj.timerNum)
  pendingMap.delete(trackerIdStr)
  entryObj.resolveFn(resultObj)
  return true
}

const dispatchToFrontend = async (io, appIdStr, actionStr, argsObj, timeoutMsNum) => {
  let socketArr = []
  if (io.fetchSockets) {
    socketArr = await io.fetchSockets()
  } else if (io.sockets && io.sockets.sockets) {
    socketArr = Array.from(io.sockets.sockets.values())
  }

  if (socketArr.length === 0) {
    return { ok: false, msg: "未检测到已连接的客户端" }
  }

  const { idStr, promise } = createPending(timeoutMsNum)
  io.emit("app:dispatch", {
    appId: appIdStr,
    action: actionStr,
    args: argsObj,
    trackerId: idStr
  })

  return await promise
}

export default {
  async dispatch({ app, action, args, appManager, io }) {
    switch (action) {
      case "resolveDispatch": {
        const { trackerId = "", res = { ok: false, msg: "空响应" } } = args || {}
        const resolvedBool = resolvePending(trackerId, res)
        return {
          ok: true,
          msg: resolvedBool ? "指令结果已回传" : "追踪请求已过期或不存在"
        }
      }

      case "screenshot": {
        try {
          const resultObj = await dispatchToFrontend(io, app.id, "screenshot", args, 30000)
          if (!resultObj || !resultObj.ok || !resultObj.svg) {
            return resultObj || { ok: false, msg: "前端未返回 SVG 数据" }
          }

          const sharpMod = await import("sharp")
          const sharp = sharpMod.default || sharpMod

          const pngBuffer = await sharp(Buffer.from(resultObj.svg))
            .resize({
              width: 1024,
              height: 1024,
              fit: "inside",
              withoutEnlargement: true
            })
            .png()
            .toBuffer()

          const uploadDirStr = tempPath.get("attachment")
          const filenameStr = idTool.get("file") + ".png"
          const savePathStr = pathLib.join(uploadDirStr, filenameStr)
          await fs.writeFile(savePathStr, pngBuffer)

          return {
            ok: true,
            msg: "截图生成成功",
            data: {
              id: filenameStr,
              url: `/attachment/${filenameStr}`
            }
          }
        } catch (err) {
          console.error("【svgEditor】SVG → PNG 转换失败:", err)
          return { ok: false, msg: "SVG 转 PNG 失败: " + err.message }
        }
      }

      case "draw":
      case "drawText":
      case "fill":
      case "getElements":
      case "edit":
      case "split":
      case "drawSvg":
      case "group":
      case "ungroup":
      case "layer": {
        try {
          return await dispatchToFrontend(io, app.id, action, args, 30000)
        } catch (err) {
          console.error(`【svgEditor】分发动作 ${action} 失败:`, err)
          return { ok: false, msg: `指令执行失败: ${err.message}` }
        }
      }

      default:
        return { ok: false, msg: `未知的 svgEditor 动作 "${action}"` }
    }
  }
}
