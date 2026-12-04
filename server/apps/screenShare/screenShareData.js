// 共享屏幕 App 前端实例注册表
const screenShareData = {
  instances: {},
  tools: {},

  addTool(nameStr, toolObj) {
    this.tools[nameStr] = toolObj
  },

  registerInstances(appIdStr, instObj) {
    this.instances[appIdStr] = instObj
  },

  unregisterInstances(appIdStr, commonData) {
    delete this.instances[appIdStr]
    if (commonData && commonData.appsData && commonData.appsData[appIdStr]) {
      delete commonData.appsData[appIdStr]
    }
  },

  onDispatch(msg, callback) {
    const instObj = this.instances[msg.appId]
    if (instObj && typeof instObj.onDispatch === "function") {
      instObj.onDispatch(msg, callback)
      return
    }
    if (typeof callback === "function") {
      callback({ ok: false, msg: "共享屏幕实例未注册" })
    }
  }
}

export default screenShareData
