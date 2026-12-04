
import Joi from "joi"
import projectManager from "../managers/projectManager.js"
import { dialog } from "electron"
import ioServer from "../ioServer/ioServer.js"
import pathLib from "path"
import { trs } from "../tools/i18n.js"

let lastManualSaveTimeNum = 0

export default {
  name: "projectSave",
  func: async ({ path, saveAs }) => {
    // 后台保存节流：非另存为且已有存档路径时，若当前正在保存中或距上次手动保存不足 1.5 秒，直接节流跳过
    if (!saveAs && !path && projectManager.currentProjectPath) {
      const nowNum = Date.now()
      if (projectManager.savePromise || (nowNum - lastManualSaveTimeNum) < 1500) {
        return { ok: true, path: projectManager.currentProjectPath, throttled: true }
      }
      lastManualSaveTimeNum = nowNum
    }

    let filePath = path
    // 只有在完全没有路径、或者明确要求另存为时，才弹出对话框
    if ((!filePath && !projectManager.currentProjectPath) || saveAs) {
      try {
        const lastDir = projectManager.getLastProjectDir()
        const fallbackSavePath = lastDir ? pathLib.join(lastDir, "my_project.owo") : "my_project.owo"
        const { filePath: savePath, canceled } = await dialog.showSaveDialog({
          title: saveAs ? "另存为项目" : "保存项目",
          defaultPath: projectManager.currentProjectPath || fallbackSavePath,
          filters: [{ name: "Owo Project", extensions: ["owo", "json"] }]
        })

        if (canceled || !savePath) {
          return { ok: false, msg: "User canceled" }
        }
        filePath = savePath
      } catch (e) {
        console.error("Dialog error:", e)
        return { ok: false, msg: "Dialog failed: " + e.message }
      }
    } else {
      // 快速保存模式：如果 path 为空，则使用当前项目路径
      filePath = filePath || projectManager.currentProjectPath
    }

    try {
      await projectManager.save(filePath)

      if (ioServer.io) {
        ioServer.io.emit("project:state", { path: filePath })
        ioServer.io.emit("notice", trs("系统/消息/操作成功") + ",已保存owo存档")
      }

      return { ok: true, path: filePath }
    } catch (e) {
      console.error(e)
      return { ok: false, msg: e.message }
    }
  }
}
