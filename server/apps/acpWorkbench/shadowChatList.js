import comData from "../../comData/comData.js"

let shadowSeqNum = 1000

const allocateShadowListIdNum = () => {
  const existingArr = comData.data?.get?.()?.chatLists || []
  const usedSet = new Set(existingArr.map((itemObj) => Number(itemObj.id)))
  let candidateNum = -(shadowSeqNum++)
  while (usedSet.has(candidateNum)) {
    candidateNum = -(shadowSeqNum++)
  }
  return candidateNum
}

const buildWorkDirsArr = (cwdStr) => {
  const trimmedStr = String(cwdStr || "").trim()
  if (!trimmedStr) {
    return []
  }
  return [
    {
      path: trimmedStr,
      type: "main",
      order: 0
    }
  ]
}

const createShadowChatList = ({ appIdStr, labelStr, cwdStr, autoLaunchEditorBool, confirmDeleteScopeNum }) => {
  const listIdNum = allocateShadowListIdNum()
  let activeBool = false

  const initAfn = async () => {
    try {
      await comData.data.edit((dataObj) => {
        if (!Array.isArray(dataObj.chatLists)) {
          dataObj.chatLists = []
        }
        const existsBool = dataObj.chatLists.some((itemObj) => itemObj.id === listIdNum)
        if (!existsBool) {
          dataObj.chatLists.push({
            id: listIdNum,
            name: labelStr || `ACP 工作台 (${appIdStr})`,
            linkid: 0,
            replying: false,
            workDirs: buildWorkDirsArr(cwdStr),
            confirmCmds: [],
            skipConfirmTools: [],
            autoLaunchEditor: Boolean(autoLaunchEditorBool),
            autoConfirmWorkspacePatch: false,
            confirmDeleteScope: Number(confirmDeleteScopeNum) || 0,
            tasks: [],
            graph: {
              nodes: [],
              edges: []
            }
          })
        }
      })
      activeBool = true
      return listIdNum
    } catch (err) {
      console.error("[acpWorkbench/shadowChatList] 注册影子会话失败:", err)
      throw err
    }
  }

  const syncConfigAfn = async ({ cwdStr: nextCwdStr, autoLaunchEditorBool: nextAutoLaunchBool, confirmDeleteScopeNum: nextDeleteScopeNum }) => {
    if (!activeBool) {
      return
    }
    try {
      await comData.editChatList(listIdNum, (listObj) => {
        if (nextCwdStr !== undefined) {
          listObj.workDirs = buildWorkDirsArr(nextCwdStr)
        }
        if (nextAutoLaunchBool !== undefined) {
          listObj.autoLaunchEditor = Boolean(nextAutoLaunchBool)
        }
        if (nextDeleteScopeNum !== undefined) {
          listObj.confirmDeleteScope = Number(nextDeleteScopeNum) || 0
        }
      })
    } catch (err) {
      console.error("[acpWorkbench/shadowChatList] 同步影子会话配置失败:", err)
      throw err
    }
  }

  const destroyAfn = async () => {
    if (!activeBool) {
      return
    }
    activeBool = false
    try {
      await comData.data.edit((dataObj) => {
        if (Array.isArray(dataObj.chatLists)) {
          dataObj.chatLists = dataObj.chatLists.filter((itemObj) => itemObj.id !== listIdNum)
        }
      })
    } catch (err) {
      console.error("[acpWorkbench/shadowChatList] 清理影子会话失败:", err)
    }
  }

  return {
    getListIdFn: () => listIdNum,
    initAfn,
    syncConfigAfn,
    destroyAfn
  }
}

export default {
  createShadowChatList
}
