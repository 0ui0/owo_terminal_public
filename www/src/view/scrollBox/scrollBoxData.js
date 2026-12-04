// 通用多实例滚动容器控制器注册表（严禁全局状态单例，所有滚动状态归属各实例闭包）

const instancesSet = new Set()
const activeByGroupMap = new Map()
let nextInstanceSeqNum = 1

export default {
  createInstanceId(prefixStr = "scrollBox") {
    const idStr = `${prefixStr}_${nextInstanceSeqNum}`
    nextInstanceSeqNum++
    return idStr
  },

  register(controller) {
    instancesSet.add(controller)
    if (controller.groupIdStr) {
      activeByGroupMap.set(controller.groupIdStr, controller)
    }
  },

  unregister(controller) {
    instancesSet.delete(controller)
    if (controller.groupIdStr && activeByGroupMap.get(controller.groupIdStr) === controller) {
      activeByGroupMap.delete(controller.groupIdStr)
      for (const item of instancesSet) {
        if (item.groupIdStr === controller.groupIdStr) {
          activeByGroupMap.set(controller.groupIdStr, item)
          break
        }
      }
    }
  },

  markActive(controller) {
    if (controller.groupIdStr && instancesSet.has(controller)) {
      activeByGroupMap.set(controller.groupIdStr, controller)
    }
  },

  getByGroup(groupIdStr) {
    const resultArr = []
    for (const item of instancesSet) {
      if (item.groupIdStr === groupIdStr) {
        resultArr.push(item)
      }
    }
    return resultArr
  },

  getActive(groupIdStr) {
    const cached = activeByGroupMap.get(groupIdStr)
    if (cached && instancesSet.has(cached)) {
      return cached
    }
    for (const item of instancesSet) {
      if (item.groupIdStr === groupIdStr) {
        return item
      }
    }
    return null
  },

  isAnyAtBottom(groupIdStr) {
    let hasInstanceBool = false
    let anyAtBottomBool = false
    for (const item of instancesSet) {
      if (item.groupIdStr === groupIdStr) {
        hasInstanceBool = true
        if (item.isAtBottom()) {
          anyAtBottomBool = true
        }
      }
    }
    return hasInstanceBool ? anyAtBottomBool : true
  },

  scrollToBottom(groupIdStr) {
    for (const item of instancesSet) {
      if (item.groupIdStr === groupIdStr) {
        item.scrollToBottom()
      }
    }
  },

  scrollToTop(groupIdStr) {
    const active = this.getActive(groupIdStr)
    if (active) {
      active.scrollToTop()
    }
  },

  scrollToIndex(groupIdStr, indexNum, offsetPxNum = 0) {
    const active = this.getActive(groupIdStr)
    if (active) {
      active.scrollToIndex(indexNum, offsetPxNum)
    }
  },

  scrollToKey(groupIdStr, keyStr, offsetPxNum = 0) {
    const active = this.getActive(groupIdStr)
    if (active) {
      return active.scrollToKey(keyStr, offsetPxNum)
    }
    return false
  },

  setTransformSuspended(groupIdStr, suspendedBool) {
    for (const item of instancesSet) {
      if (item.groupIdStr === groupIdStr) {
        item.setTransformSuspended(suspendedBool)
      }
    }
  },

  collectProtectedPages(groupIdStr, rows, protectedSet) {
    for (const item of instancesSet) {
      if (item.groupIdStr === groupIdStr && item.collectProtectedPages) {
        item.collectProtectedPages(rows, protectedSet)
      }
    }
  }
}
