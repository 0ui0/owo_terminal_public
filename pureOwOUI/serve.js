import Hapi from "@hapi/hapi"
import inert from "@hapi/inert"
import pathLib from "path"
import { fileURLToPath } from "url"

const currentDirectory = pathLib.dirname(fileURLToPath(import.meta.url))
const mithrilPath = pathLib.resolve(currentDirectory, "../node_modules/mithril/mithril.js")

const start = async () => {
  const server = Hapi.server({
    port: 9502,
    host: "127.0.0.1",
    routes: {
      files: {
        relativeTo: currentDirectory
      }
    }
  })

  await server.register(inert)

  // 断网时把 index.html 里的 CDN 地址换成本地路径即可
  server.route({
    method: "GET",
    path: "/vendor/mithril.js",
    handler: {
      file: mithrilPath
    }
  })

  server.route({
    method: "GET",
    path: "/{param*}",
    handler: {
      directory: {
        path: ".",
        index: true
      }
    }
  })

  await server.start()
  console.log("pureOwOUI 已启动： " + server.info.uri)
}

start().catch(error => {
  console.error("pureOwOUI 启动失败：", error)
  process.exit(1)
})
