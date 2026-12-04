export default {
  instances: new Map(),
  tools: {},

  addTool(nameStr, tool) {
    this.tools[nameStr] = tool
  },

  add(keyStr, value) {
    this[keyStr] = value
  },

  onDispatch(msgObj, callback) {
    const instanceObj = this.instances.get(msgObj.appId)
    if (instanceObj && instanceObj.onDispatch) {
      instanceObj.onDispatch(msgObj, callback)
    } else if (callback) {
      callback({
        ok: false,
        msg: "未找到运行中的 ACP 工作台实例"
      })
    }
  },

  registerInstances(appIdStr, instanceInterface) {
    this.instances.set(appIdStr, instanceInterface)
  },

  unregisterInstances(appIdStr, commonData) {
    this.instances.delete(appIdStr)
    if (commonData && commonData.unregisterApp) {
      commonData.unregisterApp(appIdStr)
    }
  }
}
