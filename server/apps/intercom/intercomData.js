export default {
  instances: new Map(),
  tools: {},

  addTool(nameStr, tool) {
    this.tools[nameStr] = tool
  },

  add(keyStr, value) {
    this[keyStr] = value
  },

  onDispatch(msg, callback) {
    const instance = this.instances.get(msg.appId)
    if (instance && instance.onDispatch) {
      instance.onDispatch(msg, callback)
    } else if (callback) {
      callback({
        ok: false,
        msg: "未找到运行中的对讲机 App 实例"
      })
    }
  },

  registerInstances(appIdStr, instanceInterface) {
    if (!this.instances.has(appIdStr)) {
      this.instances.set(appIdStr, instanceInterface)
    }
  },

  unregisterInstances(appIdStr, commonData) {
    this.instances.delete(appIdStr)
    if (commonData?.unregisterApp) {
      commonData.unregisterApp(appIdStr)
    }
  }
}
