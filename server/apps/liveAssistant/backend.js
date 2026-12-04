import { destroyRuntime, handleRuntimeDispatch, initRuntime } from "./liveRuntime.js"

export default {
  async init(app, appManager) {
    initRuntime(app.id, appManager)
    app.data.ready = true
  },

  async destroy(app, appManager) {
    await destroyRuntime(app.id, appManager)
  },

  async dispatch({ app, action, args, appManager }) {
    try {
      return await handleRuntimeDispatch({
        appIdStr: app.id,
        actionStr: action,
        argsObj: args,
        appManager
      })
    } catch (err) {
      console.error("[LiveBackend] dispatch 异常:", err)
      return {
        ok: false,
        msg: `直播助手执行失败: ${err?.message || String(err || "未知错误")}`
      }
    }
  }
}
