import fs from "fs-extra"
import path from "path"
import { Worker } from "node:worker_threads"
import comData from "../comData/comData.js"
import defaultComData from "../tools/defaultComData.js"
import subAgents from "../tools/aiAsk/subAgents.js"
import appManager from "../apps/appManager.js"
import AdmZip from "adm-zip"
import archiveDb from "../db/archiveDb.js"
import migrations from "./owoMigrations.js"
import tempPath from "../tools/tempPath.js"
import options from "../config/options.js"
import lspManager from "../tools/lsp/LspServerManager.js"

class ProjectManager {
  constructor() {
    this.currentProjectPath = null
    this.isDirty = false
    this.lastSaveTimeNum = 0
    
    // 全局唯一自动保存心跳 (3分钟)
    setInterval(() => {
      this.autoSave().catch(err => console.error("AutoSave Error:", err))
    }, 60000 * 3)
  }

  async autoSave() {
    const isAnyReplyingBool = Array.from(subAgents.getAll().values()).some(agent => agent.replying)
    if (isAnyReplyingBool || (Date.now() - this.lastSaveTimeNum) < 15000) return
    const isAutoSaveNum = await options.get("global_projectAutoSave")
    if (isAutoSaveNum === 1 && this.currentProjectPath && this.isDirty) {
      await this.save(this.currentProjectPath)
    }
  }

  markDirty() {
    this.isDirty = true
  }

  getRecentProjectsFile() {
    return path.join(tempPath.getUserDataDir(), "recent_projects.json")
  }

  recordRecentProject(filePath) {
    if (typeof filePath !== "string" || !filePath.trim()) return
    try {
      const normalizedPath = path.normalize(filePath.trim())
      const compareKey = process.platform === "win32" ? normalizedPath.toLowerCase() : normalizedPath
      const recentFile = this.getRecentProjectsFile()
      let listArr = []
      if (fs.existsSync(recentFile)) {
        const raw = fs.readFileSync(recentFile, "utf-8")
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) listArr = parsed
      }
      const filteredArr = listArr.filter((item) => {
        if (!item || typeof item.path !== "string") return false
        const itemKey = process.platform === "win32" ? path.normalize(item.path).toLowerCase() : path.normalize(item.path)
        return itemKey !== compareKey
      })
      filteredArr.unshift({
        path: normalizedPath,
        name: path.basename(normalizedPath),
        updatedAt: Date.now()
      })
      fs.writeFileSync(recentFile, JSON.stringify(filteredArr.slice(0, 8), null, 2), "utf-8")
    } catch (err) {
      console.error("[ProjectManager] 记录最近项目失败:", err)
    }
  }

  getRecentProjects() {
    try {
      const recentFile = this.getRecentProjectsFile()
      if (!fs.existsSync(recentFile)) return []
      const raw = fs.readFileSync(recentFile, "utf-8")
      const parsed = JSON.parse(raw)
      if (!Array.isArray(parsed)) return []
      return parsed
        .filter((item) => item && typeof item.path === "string" && fs.existsSync(item.path))
        .slice(0, 8)
    } catch (err) {
      console.error("[ProjectManager] 读取最近项目失败:", err)
      return []
    }
  }

  getLastProjectDir() {
    const listArr = this.getRecentProjects()
    if (listArr.length === 0) return ""
    const dirPath = path.dirname(listArr[0].path)
    return fs.existsSync(dirPath) ? dirPath : ""
  }

  // === Save ===
  async save(filePath) {
    if (this.savePromise) {
      console.log("[ProjectManager] 检测到保存操作正在进行中，复用当前活跃保存任务...")
      return this.savePromise
    }

    this.savePromise = (async () => {
      try {
        const data = {
          meta: {
            version: "1.3.2",
            timestamp: Date.now(),
            platform: process.platform
          },
          // 1. 全局数据 (聊天记录, 设置)
          comData: comData.data.get(),

          // 2. AI 状态 (记忆, 上下文)
          aiState: Array.from(subAgents.getAll()).map(([listId, agent]) => ({
            listId: listId,
            name: agent.name,
            state: agent.exportState()
          })),

          // 3. App 状态
          appState: appManager.getSummary().map(app => {
            return {
              id: app.id,
              type: app.type,
              data: app.data,
              guiLaunched: app.guiLaunched,
            }
          })
        }

        // 使用 SQLite 原生 VACUUM INTO 导出只读快照（数据库连接全程在线，无需断开）
        const snapshotPath = tempPath.get("save/archive_snapshot.sqlite")
        const uploadDir = tempPath.get("attachment")
        const projectJsonStr = JSON.stringify(data)
        try {
          let sqliteSourcePath = ""
          if (archiveDb.db) {
            await archiveDb.exportSnapshot(snapshotPath)
            sqliteSourcePath = snapshotPath
          } else {
            const sqlitePath = tempPath.get("save/archive.sqlite")
            if (await fs.pathExists(sqlitePath)) {
              sqliteSourcePath = sqlitePath
            }
          }

          // 将文件读取、AdmZip Deflate 压缩与 writeZip 磁盘写入交由 Worker 子线程执行，主进程零阻塞
          await new Promise((resolve, reject) => {
            const worker = new Worker(`
              import { workerData, parentPort } from "node:worker_threads"
              import AdmZip from "adm-zip"
              import fs from "fs-extra"
              import path from "node:path"

              const { filePath, projectJsonStr, sqliteSourcePath, uploadDir } = workerData
              const zip = new AdmZip()
              zip.addFile("project.json", Buffer.from(projectJsonStr, "utf-8"))
              if (sqliteSourcePath && await fs.pathExists(sqliteSourcePath)) {
                zip.addFile("archive.sqlite", await fs.readFile(sqliteSourcePath))
              }
              if (await fs.pathExists(uploadDir)) {
                const files = await fs.readdir(uploadDir)
                for (const file of files) {
                  const filePathFull = path.join(uploadDir, file)
                  const stat = await fs.stat(filePathFull)
                  if (stat.isFile() && file !== "archive.sqlite" && file !== "chats_export.json") {
                    zip.addFile("media/" + file, await fs.readFile(filePathFull))
                  }
                }
              }
              zip.writeZip(filePath)
              parentPort.postMessage({ ok: true })
            `, {
              eval: true,
              workerData: { filePath, projectJsonStr, sqliteSourcePath, uploadDir }
            })
            worker.once("message", resolve)
            worker.once("error", reject)
            worker.once("exit", (code) => {
              if (code !== 0) reject(new Error("Zip worker exited with code " + code))
            })
          })
        } finally {
          // 清理临时生成的快照文件，不占用额外磁盘
          await fs.remove(snapshotPath)
        }

        this.currentProjectPath = filePath
        this.isDirty = false
        this.lastSaveTimeNum = Date.now()
        this.recordRecentProject(filePath)
        console.log(`[ProjectManager] 已成功打包并保存项目至 ${filePath}`)
        return { ok: true }
      } catch (e) {
        console.error("[ProjectManager] 项目保存失败:", e)
        throw e
      } finally {
        this.savePromise = null
      }
    })()

    return this.savePromise
  }

  // === Load ===
  async load(filePath, opts = {}) {
    try {
      const fileBuffer = await fs.readFile(filePath)
      let data = null

      const CURRENT_VERSION = "1.3.2"; // 最新系统存档版本号

      // 嗅探格式：根据文件头判定 (ZIP 的签名是 PK\x03\x04, hex: 50 4b 03 04)
      let zip = null
      if (fileBuffer[0] === 0x50 && fileBuffer[1] === 0x4b && fileBuffer[2] === 0x03 && fileBuffer[3] === 0x04) {
        console.log("[ProjectManager] Detected ZIP bundle format")
        zip = new AdmZip(fileBuffer)
        const projectEntry = zip.getEntry("project.json")
        if (!projectEntry) throw new Error("Invalid .owo bundle: project.json missing")

        const projectText = zip.readAsText(projectEntry)
        data = JSON.parse(projectText)
      } else {
        return {
          ok: false,
          msg: "非法存档格式请检查是否是owo存档"
        }
      }

      // 结构迁移：无版本号或低于当前版本的存档，跑迁移链对齐到当前结构
      const savedVersion = data.meta?.version || "0";
      if (!migrations.canMigrate(savedVersion) && !opts.forceConvert) {
        return {
          ok: false,
          msg: "VERSION_MISMATCH",
          currentVersion: CURRENT_VERSION,
          savedVersion: savedVersion
        };
      }
      data = await migrations.run(data, CURRENT_VERSION)

      // 版本匹配（或兼容模式），才开始破坏性操作：关闭当前的存档库连接
      await archiveDb.close()

      // 物理删除当前的 SQLite 文件及所有可能存在的 WAL 残留
      const sqlitePath = tempPath.get("save/archive.sqlite")
      await fs.remove(sqlitePath)
      await fs.remove(sqlitePath + "-wal")
      await fs.remove(sqlitePath + "-shm")

      // 解压 archive.sqlite（仅 ZIP 格式）
      if (zip) {
        const sqliteEntry = zip.getEntry("archive.sqlite")
        if (sqliteEntry) {
          await fs.ensureDir(path.dirname(sqlitePath))
          await fs.writeFile(sqlitePath, sqliteEntry.getData())
        }

        // 提取附件到当前的 upload 目录
        const uploadDir = tempPath.get("attachment")
        await fs.ensureDir(uploadDir)

        // 提取 media 文件夹内容到 upload
        const zipEntries = zip.getEntries()
        for (const entry of zipEntries) {
          if (entry.entryName.startsWith("media/") && !entry.isDirectory) {
            const targetFileName = entry.entryName.replace("media/", "")
            await fs.writeFile(path.join(uploadDir, targetFileName), entry.getData())
          }
        }
      }

      // 重启数据库服务（库文件已被重建或替换，必须显式声明同步表结构）
      await archiveDb.init(null, { isFirstInit: true })

      // 向下兼容：如果旧项目里 chatLists 的 data 数组有内容，则自动迁移并写入 sqlite 数据库，随后清空内存中的 data 数组
      if (data.comData && data.comData.chatLists) {
        for (const list of data.comData.chatLists) {
          if (list.data && list.data.length > 0) {
            for (const msg of list.data) {
              const exists = await archiveDb.tb_chat_messages.findOne({ where: { uuid: msg.uuid } })
              if (!exists) {
                await archiveDb.tb_chat_messages.create({
                  uuid: msg.uuid,
                  content: msg.content,
                  reasoning: msg.reasoning || null,
                  name: msg.name,
                  group: msg.group,
                  timestamp: msg.timestamp || Date.now(),
                  chatListId: list.id,
                  attachments: msg.attachments || [],
                  ask: msg.ask || null,
                  tid: msg.tid || null
                })
              }
            }
            // 清空旧内存，避免内存泄漏
            list.data = []
          }
        }
      }

      // 1. 恢复全局数据
      // 注意: 直接替换 comData 可能导致响应式引用断裂，最好是用 set/edit
      // 但 comData.data 是 DynamicData 实例，我们需要保留实例，更新内部 data
      // 假设 DynamicData 有 set 方法，或者我们逐个字段恢复
      await comData.data.edit(d => {
        for (const key in d) if (key !== "version") delete d[key];
        Object.assign(d, data.comData);

        // 🌟 导入存档时自动将主会话 (listId: 0) 的 defaultTools 更新为系统最新工具底座
        const mainList = d.chatLists?.find(l => l.id === 0);
        if (mainList) {
          const latestToolIds = appManager.getTools().map(tool => tool.id);
          mainList.defaultTools = [...latestToolIds];
        }
      })

      // 2. 按存档中的模型重建各沙盒实例（currentModel 转换已由迁移链完成）
      const savedLists = data.comData?.chatLists || [];
      for (const list of savedLists) {
        if (list.currentModelId) {
          try {
            await subAgents.initAgent(list.id, list.currentModelId);
          } catch (e) {
            console.warn(`[ProjectManager] initAgent(${list.id}, ${list.currentModelId}) failed:`, e.message);
          }
        }
      }

      // 3. 恢复 AI 状态
      if (data.aiState) {
        data.aiState.forEach(savedModel => {
          const listId = savedModel.listId !== undefined ? savedModel.listId : 0;
          const target = subAgents.get(listId);
          if (target) {
            target.importState(savedModel.state)
            if (savedModel.name) {
              target.name = savedModel.name
              if (target.aiConfig) target.aiConfig.name = savedModel.name
            }
          }
        })
      }

      // 3. 恢复 App
      const currentApps = appManager.getSummary()
      for (const app of currentApps) {
        await appManager.close(app.id)
      }

      if (data.appState) {
        for (const savedApp of data.appState) {
          await appManager.launch(savedApp.type, {
            appId: savedApp.id,
            data: savedApp.data,
            background: !savedApp.guiLaunched
          })
        }
      }

      // --- 4. 触发 LSP 环境清理 ---
      setTimeout(async () => {
        try {
          const allLists = comData.data?.get?.()?.chatLists || [];
          const activeDirs = [];

          for (const list of allLists) {
            if (Array.isArray(list.workDirs)) {
              for (const d of list.workDirs) {
                if (d?.path) activeDirs.push(d.path);
              }
            }
          }

          await lspManager.retainOnlyWorkspaces(activeDirs).catch(() => {});
        } catch (e) {
          console.warn("[ProjectManager] Load LSP 环境清理失败:", e);
        }
      }, 0);

      this.currentProjectPath = filePath
      this.isDirty = false
      this.recordRecentProject(filePath)
      console.log(`[ProjectManager] Successfully Loaded from ${filePath}`)
      return { ok: true }

    } catch (e) {
      console.error("[ProjectManager] Load failed:", e)
      try {
        await archiveDb.init(null, { isFirstInit: true })
      } catch (err) {
        console.error("Restore DB in load fail:", err)
      }
      throw e
    }
  }



  // === Reset ===
  async reset() {
    // 1. 【UI 响应先行】立即重置全局 comData 数据 (触发 dataSync 观察者，通知前端 0ms 瞬间清空聊天列表)
    if (comData.data) {
      await comData.data.edit(d => {
        for (const key in d) if (key !== "version") delete d[key];
        Object.assign(d, defaultComData(appManager));
      })
    }

    // 2. 清空路径和计时器，归位脏位
    this.currentProjectPath = null
    // 注：自动保存已重构为 constructor 内 setInterval 心跳，无需 stopAutoSave
    this.isDirty = false

    // 3. 重置 AI 运行环境
    for (const [id, agent] of subAgents.getAll()) {
      agent.clearAsks()
      agent.initPrompt()
      agent.clearMemorys()
      agent.clearFnCallCache()
      agent.clearUsage()
    }

    // 4. 关闭所有活动 App
    const apps = appManager.getSummary()
    for (const app of apps) {
      try {
        await appManager.close(app.id)
      } catch (e) {
        console.error(e)
      }
    }

    // 5. 后台清理与重建存档 SQLite 数据库文件及临时附件
    try {
      await archiveDb.close()
      const sqlitePath = tempPath.get("save/archive.sqlite")
      await fs.remove(sqlitePath)
      await fs.remove(sqlitePath + "-wal")
      await fs.remove(sqlitePath + "-shm")
      const uploadDir = tempPath.get("attachment")
      await fs.emptyDir(uploadDir)
    } catch (dbErr) {
      console.error("[ProjectManager] Reset DB file failed:", dbErr)
    } finally {
      try {
        await archiveDb.init(null, { isFirstInit: true })
      } catch (err) {
        console.error("Restore DB in reset fail:", err)
      }
    }

    console.log("[ProjectManager] Project Reset Complete")
    return { ok: true }
  }
}

export default new ProjectManager()
