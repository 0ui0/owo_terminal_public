import Joi from "joi"
global.Joi = Joi


import Hapi from '@hapi/hapi';
import ioServer from "./ioServer/ioServer.js"
import db from "./db/db.js"
import archiveDb from "./db/archiveDb.js"
import Dir from "./tools/dir.js"
import inert from "@hapi/inert"
import comData from "./comData/comData.js"
import subAgents from "./tools/aiAsk/subAgents.js"
import pathLib from "path"
import fs from "fs-extra"
import options from "./config/options.js"
import crypto from "crypto"
import tempPath from "./tools/tempPath.js"
import portTool from "./tools/portTool.js"




const init = async (config) => {

  let { port = 9501, host = '0.0.0.0' } = config || {}
  port = await portTool.getAvailablePort(port, host)

  process.on('unhandledRejection', (err) => {
    console.log(err);
  });

  const userData = tempPath.getUserDataDir()
  await fs.ensureDir(pathLib.join(userData, "aiCall"))
  await fs.ensureDir(pathLib.join(userData, "usrCall"))
  await fs.ensureDir(pathLib.resolve("../aiWork"))
  tempPath.get("aiTmp") // 启动时自动初始化并确保实例专属的 temp/aiTmp 临时脚本目录存在
  tempPath.getUserAppsDir() // 启动时自动初始化并确保 owo_data/apps 外部应用目录存在
  tempPath.getUserPlansDir() // 启动时自动初始化并确保 owo_data/plans 计划书目录存在
  tempPath.getUserSkillsDir() // 启动时自动初始化并确保 owo_data/skills 技能目录存在
  tempPath.getUserVmDir() // 启动时自动初始化并确保 owo_data/vm 微虚拟机目录存在
  tempPath.getAppDataDir() // 启动时自动初始化并确保 owo_data/appData 目录存在


  const serverOpts = (usePort) => ({
    port: usePort,
    host,
    routes: {
      cors: {
        origin: ['*'],
        headers: ['Accept', 'Content-Type']
      },
      payload: {
        maxBytes: 50 * 1024 * 1024,
      }
    }
  })

  const registerRoutes = async (server) => {
    // 原生 ESM 模式：静态根直接指向 www，入口为 www/index.html（引 /src/main.js）
    server.route({
      method: "get",
      path: "/{param*}",
      handler: {
        directory: {
          path: `${pathLib.join("../www")}`,
          redirectToSlash: true
        }
      }
    })

    server.route({
      method: "get",
      path: "/statics/{param*}",
      handler: {
        directory: {
          path: `${pathLib.join("../www/public/statics")}`,
        }
      }
    })

    // 注：/attachment/{param*} 静态目录服务由 server/apis/upload/api_upload.js 统一注册


    let apiDir = new Dir("./apis")
    let apiFiles = await apiDir.ls()
    for (let i = 0; i < apiFiles.length; i++) {
      let fileName = apiFiles[i]
      if ((await apiDir.stat(fileName)).isDirectory()) {
        apiDir.cd(fileName)
        let subApiFiles = await apiDir.ls()
        for (let j = 0; j < subApiFiles.length; j++) {
          let subFileName = subApiFiles[j]
          if (subFileName.endsWith(".js")) {
            let { default: api } = await import(`./apis/${fileName}/${subFileName}`)
            let apiConfig = await api()
            server.route(apiConfig)
          }
        }
        apiDir.cd("..")
      }
    }
  }

  tempPath.cleanDeadOrphanDirs()
  tempPath.get("attachment")
  tempPath.get("save")

  const buildServer = async (usePort) => {
    const server = Hapi.server(serverOpts(usePort))
    await server.register(inert)
    await registerRoutes(server)
    await ioServer.init(server)
    await ioServer.run()
    await db.init()
    server.db = db

    // 修补旧数据：ai_aiList 模型缺 id 的补 uuid，缺 contextWindow 的补默认 1000000
    try {
      const row = await db.tb_options.findOne({ where: { key: "ai_aiList" } })
      if (row && Array.isArray(row.value)) {
        row.value = row.value.map(m => ({
          ...m,
          id: m.id ? m.id : crypto.randomUUID(),
          contextWindow: m.contextWindow ? m.contextWindow : 1000000
        }))
        await row.save()
        console.log("[Patch] ai_aiList 已为模型补齐 uuid 与 contextWindow")
      }
    } catch (e) { console.error("[Patch] ai_aiList:", e) }

    await archiveDb.init()
    server.archiveDb = archiveDb
    server.comData = comData
    // 启动时默认用后台配置 0 号初始化主队列（存档恢复会走 projectManager.load 重新 initAgent）
    const aiList = await options.get("ai_aiList");
    await subAgents.initAgent(0, aiList[0].id);
    return server
  }

  try {
    const server = await buildServer(port)
    await server.start()
    console.log('Server running on %s', server.info.uri);
    return { server, port: server.info.port }
  }
  catch (err) {
    console.log(err)
    throw err
  }

};


export default init
