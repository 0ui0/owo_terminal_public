import acpWorkbenchData from "./acpWorkbenchData.js"
import AcpSidebar from "./frontendModules/AcpSidebar.js"
import AcpChatStage from "./frontendModules/AcpChatStage.js"
import ConfigPanel from "./frontendModules/ConfigPanel.js"
import AcpLogsModal from "./frontendModules/AcpLogsModal.js"

export default ({
  appId,
  m,
  Notice,
  Tip,
  comData,
  commonData,
  chatData,
  settingData,
  Box,
  Tag,
  iconTag,
  iconPark,
  getColor,
  getSize,
  sysMenu,
  ChatList,
  ChatInputEditor,
  ChatSendParams,
  ChatCwdConfig,
  trs
}) => {
  let globalConfigObj = {
    defaultProfileId: "antigravity",
    extraSystemPrompt: "",
    autoApproveOwoMcp: true,
    profiles: [],
    quickPrompts: []
  }
  let builtinSystemPromptStr = ""
  let builtinSystemPromptNoPersonaStr = ""
  let instanceConfigObj = {
    listId: 0,
    activeProfileId: "antigravity",
    acpSessionId: "",
    mcpPort: 0
  }
  let activeProfileObj = null
  let commandProbeObj = {
    found: false,
    resolvedPath: "",
    searchedList: []
  }
  let boundListIdNum = 0
  let sessionsArr = []
  let searchQueryStr = ""
  let containerWidthNum = typeof window !== "undefined" ? window.innerWidth : 900
  let isDrawerOpenBool = false
  let sidebarCollapsedBool = false
  let resizeObserverObj = null
  let mcpEndpointUrlStr = ""
  let mcpExposedToolsArr = []
  let syncedDefaultToolsJsonStr = ""
  let statusStr = "disconnected"
  let statusMsgStr = "未连接 ACP 代理"
  let isPromptingBool = false
  let activeSessionIdStr = ""
  let availableModelsArr = []
  let currentModelIdStr = ""
  let contextUsageObj = {
    promptTokens: 0,
    cachedTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    contextUsed: 0,
    contextSize: 0
  }
  let compactionSuspectedBool = false
  let pendingPermissionsArr = []
  let logsArr = []
  let isBusyBool = false
  let editorInstance = null
  let fallbackInputStr = ""

  const t = (keyStr, fallbackObj) => {
    if (typeof trs === "function") {
      return trs(keyStr, fallbackObj)
    }
    return fallbackObj?.cn || keyStr
  }

  const applyFullState = (dataObj) => {
    if (!dataObj || typeof dataObj !== "object") {
      return
    }
    if (dataObj.globalConfig) {
      globalConfigObj = dataObj.globalConfig
    }
    if (dataObj.builtinSystemPrompt !== undefined) {
      builtinSystemPromptStr = String(dataObj.builtinSystemPrompt || "")
    }
    if (dataObj.builtinSystemPromptNoPersona !== undefined) {
      builtinSystemPromptNoPersonaStr = String(dataObj.builtinSystemPromptNoPersona || "")
    }
    if (dataObj.instanceConfig) {
      instanceConfigObj = dataObj.instanceConfig
    }
    if (dataObj.activeProfile !== undefined) {
      activeProfileObj = dataObj.activeProfile
    }
    if (dataObj.commandProbe) {
      commandProbeObj = dataObj.commandProbe
    }
    if (dataObj.boundListId !== undefined) {
      boundListIdNum = Number(dataObj.boundListId) || 0
    }
    if (Array.isArray(dataObj.sessions)) {
      sessionsArr = dataObj.sessions
    }
    if (dataObj.mcpEndpointUrl !== undefined) {
      mcpEndpointUrlStr = String(dataObj.mcpEndpointUrl || "")
    }
    if (Array.isArray(dataObj.mcpExposedTools)) {
      mcpExposedToolsArr = dataObj.mcpExposedTools
    }
    if (dataObj.syncedDefaultToolsJson !== undefined) {
      syncedDefaultToolsJsonStr = dataObj.syncedDefaultToolsJson
    }
    if (dataObj.status !== undefined) {
      statusStr = String(dataObj.status || "disconnected")
    }
    if (dataObj.statusMsg !== undefined) {
      statusMsgStr = String(dataObj.statusMsg || "")
    }
    if (dataObj.isPrompting !== undefined) {
      isPromptingBool = Boolean(dataObj.isPrompting)
    }
    if (dataObj.activeSessionId !== undefined) {
      activeSessionIdStr = String(dataObj.activeSessionId || "")
    }
    if (Array.isArray(dataObj.availableModels)) {
      availableModelsArr = dataObj.availableModels
    }
    if (dataObj.currentModelId !== undefined) {
      currentModelIdStr = String(dataObj.currentModelId || "")
    }
    if (dataObj.contextUsage) {
      contextUsageObj = dataObj.contextUsage
    }
    if (dataObj.compactionSuspected !== undefined) {
      compactionSuspectedBool = Boolean(dataObj.compactionSuspected)
    }
    if (Array.isArray(dataObj.pendingPermissions)) {
      pendingPermissionsArr = dataObj.pendingPermissions
    }
    if (Array.isArray(dataObj.logs)) {
      logsArr = dataObj.logs
    }
    m.redraw()
  }

  const applyStreamState = (dataObj) => {
    if (!dataObj || typeof dataObj !== "object") {
      return
    }
    if (dataObj.isPrompting !== undefined) {
      isPromptingBool = Boolean(dataObj.isPrompting)
    }
    if (dataObj.contextUsage) {
      contextUsageObj = dataObj.contextUsage
    }
    if (dataObj.compactionSuspected !== undefined) {
      compactionSuspectedBool = Boolean(dataObj.compactionSuspected)
    }
    if (Array.isArray(dataObj.pendingPermissions)) {
      pendingPermissionsArr = dataObj.pendingPermissions
    }
    m.redraw()
  }

  const callBackendAfn = async (actionStr, argsObj = {}) => {
    try {
      const resObj = await settingData.fnCall("appDispatch", [appId, actionStr, argsObj])
      if (resObj?.ok && resObj.data && resObj.data.boundListId !== undefined) {
        applyFullState(resObj.data)
      }
      return resObj
    } catch (err) {
      console.error(`[acpWorkbench/frontend] 调用 ${actionStr} 失败:`, err)
      return {
        ok: false,
        msg: err?.message || String(err)
      }
    }
  }

  const formatTimeStr = (tsNum) => {
    if (!tsNum) {
      return ""
    }
    const dObj = new Date(tsNum)
    const pad = (nNum) => String(nNum).padStart(2, "0")
    return `${pad(dObj.getHours())}:${pad(dObj.getMinutes())}:${pad(dObj.getSeconds())}`
  }

  const formatTokenNumStr = (numVal) => {
    const num = Number(numVal) || 0
    if (num >= 1000000) {
      return `${(num / 1000000).toFixed(1)}M`
    }
    if (num >= 1000) {
      return `${(num / 1000).toFixed(1)}k`
    }
    return String(num)
  }

  const getContextBadgeStr = () => {
    const usedNum = Number(contextUsageObj.contextUsed || contextUsageObj.promptTokens || 0)
    const sizeNum = Number(contextUsageObj.contextSize || 0)
    if (usedNum <= 0 && sizeNum <= 0) {
      return ""
    }
    if (sizeNum > 0) {
      const pctNum = Math.min(100, Math.round((usedNum / sizeNum) * 100))
      return `${formatTokenNumStr(usedNum)} / ${formatTokenNumStr(sizeNum)} (${pctNum}%)`
    }
    return `${formatTokenNumStr(usedNum)} tokens`
  }

  const getStatusMetaObj = () => {
    if (statusStr === "connected") {
      return {
        color: "green_1",
        label: t("ACP工作台/状态/已连接", { cn: "已连接", en: "Connected" })
      }
    }
    if (statusStr === "connecting") {
      return {
        color: "yellow_1",
        label: t("ACP工作台/状态/连接中", { cn: "连接中", en: "Connecting" })
      }
    }
    if (statusStr === "error") {
      return {
        color: "pink_1",
        label: t("ACP工作台/状态/异常", { cn: "异常", en: "Error" })
      }
    }
    return {
      color: "gray_2",
      label: t("ACP工作台/状态/未连接", { cn: "未连接", en: "Offline" })
    }
  }

  const openSendParamsNotice = () => {
    if (!ChatSendParams || !chatData) {
      return
    }
    if (boundListIdNum <= 0) {
      Notice.launch({
        msg: t("ACP工作台/提示/请先选会话", {
          cn: "请先在左侧选择或新建一个 ACP 会话",
          en: "Please select or create an ACP session first"
        }),
        color: "yellow"
      })
      return
    }
    const sessionObj = chatData.getSessionState(boundListIdNum)
    Notice.launch({
      sign: `chat_send_params_modal_${boundListIdNum}`,
      tip: t("输入栏/提示/更多参数配置", {
        cn: "更多参数配置（运行期工具权限与审批）",
        en: "More Parameters"
      }),
      content: ChatSendParams,
      contentAttrs: {
        targetChatListId: boundListIdNum,
        targetSession: sessionObj,
        updateListSession: async (idNum, updatesObj) => {
          chatData.initSessionState(idNum, updatesObj)
          const resObj = await settingData.fnCall("updateListConfig", [idNum, updatesObj])
          m.redraw()
          return resObj
        }
      }
    })
  }

  const openSessionManagerAfn = async () => {
    try {
      await settingData.fnCall("appLaunch", ["sessionManager"])
    } catch (err) {
      console.error("[acpWorkbench/frontend] 打开会话管理器失败:", err)
      Notice.launch({
        msg: err.message,
        color: "red"
      })
    }
  }

  const openSettingsNotice = (initialTabStr) => {
    const targetTabStr = typeof initialTabStr === "string" && initialTabStr ? initialTabStr : "agent"
    const signStr = `acp_settings_${appId}`
    Notice.launch({
      sign: signStr,
      tip: t(
        "ACP工作台/设置/弹窗标题",
        {
          cn: "ACP 工作台设置与 MCP 桥",
          en: "ACP Workbench & MCP Settings"
        }
      ),
      appType: "acpWorkbench",
      icon: "icon.svg",
      hideBtn: 0,
      content: ConfigPanel,
      contentAttrs: {
        m,
        Box,
        Tag,
        Notice,
        comData,
        getColor,
        getSize,
        trs,
        boundListId: boundListIdNum,
        initialTab: targetTabStr,
        globalConfig: globalConfigObj,
        builtinSystemPrompt: builtinSystemPromptStr,
        builtinSystemPromptNoPersona: builtinSystemPromptNoPersonaStr,
        instanceConfig: instanceConfigObj,
        commandProbe: commandProbeObj,
        mcpEndpointUrl: mcpEndpointUrlStr,
        mcpExposedTools: mcpExposedToolsArr,
        onOpenSendParams: openSendParamsNotice,
        onOpenSessionManager: openSessionManagerAfn,
        onSave: async (patchObj) => {
          const resObj = await callBackendAfn("updateConfig", patchObj)
          if (resObj.ok) {
            Notice.launch({
              msg: t(
                "ACP工作台/设置/已保存",
                {
                  cn: "设置已保存",
                  en: "Settings saved"
                }
              ),
              color: "green"
            })
            return true
          }
          Notice.launch({
            msg: resObj.msg || t(
              "ACP工作台/设置/保存失败",
              {
                cn: "保存失败",
                en: "Save failed"
              }
            ),
            color: "red"
          })
          return false
        }
      }
    })
  }

  const openLogsNotice = () => {
    const signStr = `acp_logs_${appId}`
    Notice.launch({
      sign: signStr,
      tip: t(
        "ACP工作台/日志/标题",
        {
          cn: "ACP 运行日志",
          en: "ACP Runtime Logs"
        }
      ),
      appType: "acpWorkbench",
      icon: "icon.svg",
      hideBtn: 2,
      content: AcpLogsModal,
      contentAttrs: {
        m,
        Box,
        Tag,
        Notice,
        iconPark,
        getColor,
        getSize,
        trs,
        getLogsFn: () => logsArr,
        formatTimeFn: formatTimeStr
      }
    })
  }

  const toggleConnectAfn = async () => {
    if (isBusyBool) {
      return
    }
    if (statusStr !== "connected" && boundListIdNum <= 0) {
      Notice.launch({
        msg: t("ACP工作台/提示/请先选会话", {
          cn: "请先在左侧选择或新建一个 ACP 会话",
          en: "Please select or create an ACP session first"
        }),
        color: "yellow"
      })
      return
    }
    isBusyBool = true
    m.redraw()
    try {
      const actionStr = statusStr === "connected" ? "stopAgent" : "startAgent"
      const resObj = await callBackendAfn(actionStr, {})
      if (!resObj.ok) {
        Notice.launch({
          msg: resObj.msg || "操作失败",
          color: "red"
        })
      }
    } finally {
      isBusyBool = false
      m.redraw()
    }
  }

  const createSessionAfn = async () => {
    if (isBusyBool) {
      return
    }
    isBusyBool = true
    m.redraw()
    try {
      const resObj = await callBackendAfn("createSession", {})
      if (resObj.ok) {
        isDrawerOpenBool = false
        Notice.launch({
          msg: resObj.msg || t("ACP工作台/提示/新建成功", {
            cn: "已新建 ACP 会话",
            en: "Created ACP session"
          }),
          color: "green"
        })
      } else {
        Notice.launch({
          msg: resObj.msg || "新建会话失败",
          color: "red"
        })
      }
    } finally {
      isBusyBool = false
      m.redraw()
    }
  }

  const selectSessionAfn = async (listIdNum) => {
    if (isBusyBool) {
      return
    }
    if (listIdNum === boundListIdNum) {
      isDrawerOpenBool = false
      m.redraw()
      return
    }
    isBusyBool = true
    m.redraw()
    try {
      const resObj = await callBackendAfn("selectSession", {
        listId: listIdNum
      })
      if (resObj.ok) {
        isDrawerOpenBool = false
      } else {
        Notice.launch({
          msg: resObj.msg || "切换会话失败",
          color: "red"
        })
      }
    } finally {
      isBusyBool = false
      m.redraw()
    }
  }

  const openRenameSessionNotice = (sessObj) => {
    let draftNameStr = String(sessObj.name || "")
    Notice.launch({
      sign: `acp_rename_session_${appId}_${sessObj.listId}`,
      tip: t("ACP工作台/侧栏/重命名标题", {
        cn: "重命名 ACP 会话",
        en: "Rename ACP Session"
      }),
      hideBtn: 0,
      confirm: async (dom, closeFn) => {
        const trimmedStr = draftNameStr.trim()
        if (!trimmedStr) {
          Notice.launch({
            msg: t("ACP工作台/提示/名称不能为空", {
              cn: "会话名称不能为空",
              en: "Session name cannot be empty"
            }),
            color: "yellow"
          })
          return true
        }
        const resObj = await callBackendAfn("renameSession", {
          listId: sessObj.listId,
          name: trimmedStr
        })
        if (!resObj.ok) {
          Notice.launch({
            msg: resObj.msg || "重命名失败",
            color: "red"
          })
          return true
        }
        Notice.launch({
          msg: resObj.msg || "会话已重命名",
          color: "green"
        })
        closeFn()
      },
      content: () => ({
        view: () => m(
          "",
          {
            style: {
              flex: "1",
              minWidth: "min(84vw, " + getSize(92) + "rem)",
              display: "flex",
              flexDirection: "column",
              gap: getSize(2) + "rem",
              padding: getSize(3) + "rem",
              background: getColor("gray_1").back,
              color: getColor("gray_1").front
            }
          },
          m(
            Box,
            {
              color: "gray_4",
              style: {
                margin: getSize(0) + "rem",
                padding: getSize(3) + "rem " + getSize(4) + "rem",
                borderRadius: getSize(8) + "rem",
                display: "flex",
                flexDirection: "column",
                gap: getSize(2) + "rem"
              }
            },
            [
              m(
                "",
                {
                  style: {
                    fontSize: getSize(3) + "rem",
                    lineHeight: getSize(4) + "rem",
                    opacity: 0.65
                  }
                },
                t("ACP工作台/侧栏/新名称标签", {
                  cn: "会话名称（#" + sessObj.listId + "）",
                  en: "Session Name (#" + sessObj.listId + ")"
                })
              ),
              m(
                Box,
                {
                  tagName: "input[type=text]",
                  color: "gray_1",
                  noValue: true,
                  style: {
                    minWidth: getSize(0) + "rem",
                    margin: getSize(0) + "rem",
                    padding: getSize(1.5) + "rem " + getSize(3) + "rem",
                    borderRadius: getSize(8) + "rem",
                    lineHeight: getSize(5) + "rem",
                    textAlign: "left",
                    outline: "none"
                  },
                  ext: {
                    value: draftNameStr,
                    placeholder: t("ACP工作台/侧栏/名称占位", {
                      cn: "输入会话名称...",
                      en: "Enter session name..."
                    }),
                    oninput: (e) => {
                      draftNameStr = e.target.value
                    }
                  }
                },
                []
              )
            ]
          )
        )
      })
    })
  }

  const openDeleteSessionNotice = (sessObj) => {
    Notice.launch({
      sign: `acp_delete_session_${appId}_${sessObj.listId}`,
      tip: t("ACP工作台/侧栏/删除标题", {
        cn: "删除 ACP 会话",
        en: "Delete ACP Session"
      }),
      msg: t("ACP工作台/侧栏/删除确认", {
        cn: `确定要删除会话「${sessObj.name}」(#${sessObj.listId}) 吗？\n该会话的全部聊天记录将被永久清除且不可恢复。`,
        en: `Delete session "${sessObj.name}" (#${sessObj.listId})?\nAll messages will be permanently removed.`
      }),
      confirm: async () => {
        const resObj = await callBackendAfn("deleteSession", {
          listId: sessObj.listId
        })
        if (resObj.ok) {
          Notice.launch({
            msg: resObj.msg || "会话已删除",
            color: "green"
          })
        } else {
          Notice.launch({
            msg: resObj.msg || "删除会话失败",
            color: "red"
          })
        }
      }
    })
  }

  const resetAcpSessionAfn = async () => {
    if (statusStr !== "connected") {
      await toggleConnectAfn()
      return
    }
    const resObj = await callBackendAfn("newSession", {})
    if (resObj.ok) {
      Notice.launch({
        msg: resObj.msg || "已重置底层 ACP 上下文",
        color: "green"
      })
    } else {
      Notice.launch({
        msg: resObj.msg || "重置底层 ACP 上下文失败",
        color: "red"
      })
    }
  }

  const sendPromptPayloadAfn = async ({ text, attachments = [], quotes = [], clearInputsFn = null }) => {
    const textStr = String(text || "").trim()
    if (!textStr && attachments.length === 0) {
      return
    }
    if (boundListIdNum <= 0) {
      Tip.launch(
        t("ACP工作台/提示/请先选会话", {
          cn: "请先在左侧选择或新建一个 ACP 会话",
          en: "Please select or create an ACP session first"
        }),
        2000
      )
      m.redraw()
      return
    }
    if (statusStr !== "connected") {
      if (isBusyBool || statusStr === "connecting") {
        Tip.launch(
          t("ACP工作台/提示/正在连接中", {
            cn: "正在连接 ACP 代理，请稍候",
            en: "Connecting to ACP agent, please wait"
          }),
          2000
        )
        m.redraw()
        return
      }
      isBusyBool = true
      Tip.launch(
        t("ACP工作台/提示/自动连接中", {
          cn: "正在自动连接 ACP 代理...",
          en: "Auto-connecting ACP agent..."
        }),
        2000
      )
      m.redraw()
      try {
        const connectResObj = await callBackendAfn("startAgent", {})
        if (!connectResObj.ok) {
          Tip.launch(
            connectResObj.msg || t("ACP工作台/提示/自动连接失败", {
              cn: "自动连接 ACP 代理失败",
              en: "Failed to auto-connect ACP agent"
            }),
            3000
          )
          m.redraw()
          return
        }
      } catch (err) {
        console.error("[acpWorkbench/frontend] 发送前自动连接 ACP 代理失败:", err)
        Tip.launch(`自动连接 ACP 代理失败: ${err.message}`, 3000)
        m.redraw()
        return
      } finally {
        isBusyBool = false
        m.redraw()
      }
    }

    const boundChatListObj = boundListIdNum > 0 ? comData.getChatList(boundListIdNum) : null
    if (boundChatListObj && syncedDefaultToolsJsonStr !== "") {
      const latestDefaultToolsJsonStr = JSON.stringify(boundChatListObj.defaultTools)
      if (latestDefaultToolsJsonStr !== syncedDefaultToolsJsonStr) {
        const shouldReconnectBool = await new Promise((resolve) => {
          Notice.launch({
            tip: t("ACP工作台/提示/工具变更标题", {
              cn: "初始工具底座已变更",
              en: "Default Tools Changed"
            }),
            msg: t("ACP工作台/提示/工具变更重连确认", {
              cn: "检测到当前会话的初始工具底座（defaultTools）已变更。是否立即重连 ACP 以加载最新工具并发送消息？（点取消将沿用旧工具直接发送）",
              en: "Default tools for this session have changed. Reconnect ACP now to load updated tools before sending? (Cancel to send with previous tools)"
            }),
            confirm() {
              resolve(true)
              return undefined
            },
            cancel() {
              resolve(false)
              return undefined
            }
          })
        })

        if (shouldReconnectBool) {
          try {
            const stopResObj = await callBackendAfn("stopAgent", {})
            if (!stopResObj.ok) {
              Notice.launch({
                msg: stopResObj.msg || "断开 ACP 代理失败",
                color: "red"
              })
              return
            }
            const startResObj = await callBackendAfn("startAgent", {})
            if (!startResObj.ok) {
              Notice.launch({
                msg: startResObj.msg || "重连 ACP 代理失败",
                color: "red"
              })
              return
            }
          } catch (err) {
            console.error("[acpWorkbench/frontend] 重连 ACP 代理失败:", err)
            Notice.launch({
              msg: `重连 ACP 代理失败: ${err.message}`,
              color: "red"
            })
            return
          }
        }
      }
    }

    if (typeof clearInputsFn === "function") {
      clearInputsFn()
    }
    fallbackInputStr = ""
    m.redraw()

    const resObj = await callBackendAfn("sendPrompt", {
      text: textStr,
      attachments,
      quotes
    })
    if (!resObj.ok) {
      Notice.launch({
        msg: resObj.msg || "发送失败",
        color: "red"
      })
    }
  }

  const triggerQuickPromptAfn = async (promptObj) => {
    if (!promptObj?.text) {
      return
    }
    if (compactionSuspectedBool) {
      await callBackendAfn("clearCompactionFlag", {})
    }
    await sendPromptPayloadAfn({
      text: promptObj.text,
      attachments: [],
      quotes: []
    })
  }

  const getAnchorRectObj = (e) => {
    const targetDom = e?.currentTarget || e?.target
    const rectObj = targetDom?.getBoundingClientRect?.()
    if (rectObj) {
      return {
        x: rectObj.left,
        y: rectObj.bottom + 5
      }
    }
    return {
      x: 120,
      y: 80
    }
  }

  // 标准菜单弹窗封装（仅顶部菜单栏传入 posObj 锚定坐标，其余 App 内弹窗不传 posObj 由 Notice 默认居中打开）
  const launchSysMenu = ({ signStr, groupStr, tipStr, posObj = null, itemsArr }) => {
    Notice.launch({
      sign: signStr,
      group: groupStr,
      ...(posObj
        ? {
            win: {
              x: posObj.x,
              y: posObj.y
            }
          }
        : {}),
      hideBtn: 2,
      tip: tipStr,
      content: {
        view: (v) => m(sysMenu, {
          menuItems: itemsArr.map((itemObj) => {
            if (!itemObj || itemObj === "sep" || itemObj.isSep) {
              return itemObj
            }
            return {
              id: itemObj.id,
              name: itemObj.label || itemObj.name,
              shortcut: itemObj.shortcut,
              onclick: () => {
                if (typeof v?.attrs?.delete === "function") {
                  v.attrs.delete()
                }
                if (typeof itemObj.onclick === "function") {
                  itemObj.onclick()
                }
              }
            }
          })
        })
      }
    })
  }

  const openQuickPromptMenu = (e) => {
    if (e && typeof e.stopPropagation === "function") {
      e.stopPropagation()
    }
    const quickPromptsArr = Array.isArray(globalConfigObj.quickPrompts) ? globalConfigObj.quickPrompts : []
    const itemsArr = quickPromptsArr.map((qpObj) => ({
      label: qpObj.label || qpObj.id,
      onclick: async () => {
        await triggerQuickPromptAfn(qpObj)
      }
    }))
    if (itemsArr.length > 0) {
      itemsArr.push("sep")
    }
    itemsArr.push({
      label: t("ACP工作台/菜单/管理快捷提示", {
        cn: "管理提示词...",
        en: "Manage Prompts..."
      }),
      onclick: () => openSettingsNotice("prompts")
    })
    launchSysMenu({
      signStr: `acp_quick_prompts_${appId}`,
      groupStr: `acpQuickPromptMenu_${appId}`,
      tipStr: t("ACP工作台/底栏/配置快捷提示", { cn: "快捷提示词", en: "Quick Prompts" }),
      itemsArr
    })
  }

  const openModelMenu = (e) => {
    if (e && typeof e.stopPropagation === "function") {
      e.stopPropagation()
    }
    if (availableModelsArr.length === 0) {
      Notice.launch({
        msg: t("ACP工作台/提示/无可选模型", {
          cn: "连接 ACP 代理后将自动获取可选模型列表",
          en: "Connect ACP agent to load available models"
        }),
        color: "yellow"
      })
      return
    }
    launchSysMenu({
      signStr: `acp_models_${appId}`,
      groupStr: `acpModelMenu_${appId}`,
      tipStr: t("ACP工作台/底栏/选择模型", { cn: "选择 ACP 模型", en: "Select ACP Model" }),
      itemsArr: availableModelsArr.map((modelObj) => ({
        id: modelObj.id,
        label: modelObj.id === currentModelIdStr ? `✓ ${modelObj.name}` : modelObj.name,
        onclick: async () => {
          const resObj = await callBackendAfn("setModel", {
            modelId: modelObj.id
          })
          if (!resObj.ok) {
            Notice.launch({
              msg: resObj.msg || "切换模型失败",
              color: "red"
            })
          }
        }
      }))
    })
  }

  const openHeaderMenu = (menuKeyStr, e) => {
    if (e && typeof e.stopPropagation === "function") {
      e.stopPropagation()
    }
    const posObj = getAnchorRectObj(e)

    if (menuKeyStr === "session") {
      launchSysMenu({
        signStr: `acp_header_session_${appId}`,
        groupStr: `acpHeaderMenu_${appId}`,
        tipStr: t("ACP工作台/菜单/会话", { cn: "会话", en: "Session" }),
        posObj,
        itemsArr: [
          {
            label: t("ACP工作台/菜单/新建会话", {
              cn: "新建 ACP 会话",
              en: "New ACP Session"
            }),
            onclick: () => createSessionAfn()
          },
          "sep",
          {
            label: t("ACP工作台/菜单/重置上下文", {
              cn: "重置底层 ACP 上下文（保留历史）",
              en: "Reset ACP Session Context"
            }),
            onclick: () => resetAcpSessionAfn()
          },
          {
            label: t("ACP工作台/菜单/查看日志", {
              cn: "查看运行日志",
              en: "View Runtime Logs"
            }),
            onclick: () => openLogsNotice()
          }
        ]
      })
      return
    }

    if (menuKeyStr === "agent") {
      const profilesArr = Array.isArray(globalConfigObj.profiles) ? globalConfigObj.profiles : []
      launchSysMenu({
        signStr: `acp_header_agent_${appId}`,
        groupStr: `acpHeaderMenu_${appId}`,
        tipStr: t("ACP工作台/菜单/代理", { cn: "代理", en: "Agent" }),
        posObj,
        itemsArr: [
          {
            label: statusStr === "connected"
              ? t("ACP工作台/按钮/断开", { cn: "断开当前代理", en: "Disconnect Agent" })
              : t("ACP工作台/按钮/启动连接", { cn: "启动并连接代理", en: "Launch & Connect" }),
            onclick: () => toggleConnectAfn()
          },
          "sep",
          ...profilesArr.map((pObj) => ({
            id: pObj.id,
            label: `${pObj.id === instanceConfigObj.activeProfileId ? "✓ " : ""}${pObj.name}`,
            onclick: async () => {
              await callBackendAfn("updateConfig", {
                activeProfileId: pObj.id
              })
            }
          })),
          "sep",
          {
            label: t("ACP工作台/菜单/运行期权限", {
              cn: "运行期工具权限与审批...",
              en: "Runtime Tool Permissions..."
            }),
            onclick: () => openSendParamsNotice()
          }
        ]
      })
    }
  }

  const instanceInterface = {
    onDispatch: (msgObj, callback) => {
      if (msgObj?.action === "stateUpdated") {
        applyFullState(msgObj.args)
      } else if (msgObj?.action === "streamUpdated") {
        applyStreamState(msgObj.args)
      }
      if (typeof callback === "function") {
        callback({
          ok: true
        })
      }
    }
  }

  acpWorkbenchData.addTool("commonData", commonData)
  acpWorkbenchData.registerInstances(appId, instanceInterface)
  if (commonData && commonData.registerApp) {
    commonData.registerApp(appId, acpWorkbenchData)
  }

  return {
    async oninit(vnode) {
      const noticeConfigObj = vnode.attrs?.noticeConfig
      if (noticeConfigObj) {
        noticeConfigObj.titleBar = {
          view: () => {
            const statusMetaObj = getStatusMetaObj()
            return m(
              "",
              {
                style: {
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center"
                }
              },
              [
                m(
                  "",
                  {
                    style: {
                      flex: "1",
                      minWidth: `${getSize(0)}rem`,
                      display: "flex",
                      alignItems: "center",
                      gap: `${getSize(1)}rem`,
                      margin: `${getSize(0)}rem ${getSize(1)}rem`
                    }
                  },
                  [
                    // 左侧会话栏 / 抽屉纯图标折叠展开按钮（普通尺寸可手动折叠，小尺寸自动折叠）
                    (() => {
                      const isCompactNowBool = Boolean(window.Mob) || containerWidthNum < 720
                      const isSidebarVisibleBool = isCompactNowBool ? isDrawerOpenBool : !sidebarCollapsedBool
                      return m(
                        Box,
                        {
                          tagName: "div",
                          isBtn: true,
                          noValue: true,
                          color: "gray_2",
                          style: {
                            padding: `${getSize(1 / 2)}rem ${getSize(2)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            fontSize: `${getSize(3)}rem`,
                            lineHeight: `${getSize(4)}rem`,
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer",
                            margin: `${getSize(0)}rem`,
                            whiteSpace: "nowrap",
                            boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.08)`,
                            "-webkit-app-region": "no-drag",
                            transition: "opacity 0.2s ease"
                          },
                          ext: {
                            onpointerdown: (e) => e.stopPropagation(),
                            onpointerenter() {
                              this.style.opacity = "0.6"
                            },
                            onpointerleave() {
                              this.style.opacity = "1"
                            }
                          },
                          onclick: (_, e) => {
                            if (e && typeof e.stopPropagation === "function") {
                              e.stopPropagation()
                            }
                            if (isCompactNowBool) {
                              isDrawerOpenBool = !isDrawerOpenBool
                            } else {
                              sidebarCollapsedBool = !sidebarCollapsedBool
                            }
                            m.redraw()
                          }
                        },
                        iconPark
                          ? m.trust(
                              iconPark.getIcon(isSidebarVisibleBool ? "Left" : "HamburgerButton", {
                                size: `${getSize(3.5)}rem`,
                                fill: getColor("gray_2").front
                              })
                            )
                          : null
                      )
                    })(),
                    // 标题栏按钮 1:1 复刻主界面 FileMenu.js（单行总高严格受控在 32px 槽位内）
                    ...[
                      [
                        "session",
                        t(
                          "ACP工作台/菜单/会话",
                          {
                            cn: "会话",
                            en: "Session"
                          }
                        ),
                        (e) => openHeaderMenu("session", e)
                      ],
                      [
                        "agent",
                        t(
                          "ACP工作台/菜单/代理",
                          {
                            cn: "代理",
                            en: "Agent"
                          }
                        ),
                        (e) => openHeaderMenu("agent", e)
                      ],
                      [
                        "settings",
                        t(
                          "ACP工作台/菜单/设置",
                          {
                            cn: "设置与MCP",
                            en: "Settings"
                          }
                        ),
                        (e) => {
                          if (e && typeof e.stopPropagation === "function") {
                            e.stopPropagation()
                          }
                          openSettingsNotice()
                        }
                      ]
                    ].map(([, labelStr, handlerFn]) => m(
                      Box,
                      {
                        tagName: "div",
                        isBtn: true,
                        color: "main",
                        noValue: true,
                        style: {
                          padding: `${getSize(1 / 2)}rem ${getSize(3)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          fontSize: `${getSize(3)}rem`,
                          lineHeight: `${getSize(4)}rem`,
                          display: "inline-flex",
                          alignItems: "center",
                          cursor: "pointer",
                          margin: `${getSize(0)}rem`,
                          whiteSpace: "nowrap",
                          boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.08)`,
                          "-webkit-app-region": "no-drag",
                          transition: "opacity 0.2s ease, box-shadow 0.2s ease"
                        },
                        ext: {
                          onpointerdown: (e) => e.stopPropagation(),
                          onpointerenter() {
                            this.style.opacity = "0.5"
                          },
                          onpointerleave() {
                            this.style.opacity = "1"
                          }
                        },
                        onclick: (_, e) => handlerFn(e)
                      },
                      labelStr
                    )),
                    m(
                      Box,
                      {
                        tagName: "div",
                        isBtn: true,
                        color: statusMetaObj.color,
                        noValue: true,
                        style: {
                          margin: `${getSize(0)}rem ${getSize(0)}rem ${getSize(0)}rem auto`,
                          padding: `${getSize(1 / 2)}rem ${getSize(3)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          fontSize: `${getSize(3)}rem`,
                          lineHeight: `${getSize(4)}rem`,
                          display: "inline-flex",
                          alignItems: "center",
                          cursor: isBusyBool ? "wait" : "pointer",
                          whiteSpace: "nowrap",
                          boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.08)`,
                          "-webkit-app-region": "no-drag",
                          transition: "opacity 0.2s ease, box-shadow 0.2s ease"
                        },
                        ext: {
                          title: statusMsgStr,
                          onpointerdown: (e) => e.stopPropagation(),
                          onpointerenter() {
                            this.style.opacity = "0.7"
                          },
                          onpointerleave() {
                            this.style.opacity = "1"
                          }
                        },
                        onclick: async (_, e) => {
                          if (e && typeof e.stopPropagation === "function") {
                            e.stopPropagation()
                          }
                          await toggleConnectAfn()
                        }
                      },
                      boundListIdNum > 0 ? `#${boundListIdNum} · ${statusMetaObj.label}` : statusMetaObj.label
                    )
                  ]
                )
              ]
            )
          }
        }
      }

      await callBackendAfn("getState", {})
    },

    oncreate(vnode) {
      if (vnode.dom) {
        containerWidthNum = vnode.dom.clientWidth || containerWidthNum
        if (typeof ResizeObserver === "function") {
          resizeObserverObj = new ResizeObserver((entriesArr) => {
            const entryObj = entriesArr[0]
            if (!entryObj) {
              return
            }
            const nextWidthNum = Math.round(entryObj.contentRect.width)
            if (nextWidthNum > 0 && nextWidthNum !== containerWidthNum) {
              const prevCompactBool = Boolean(window.Mob) || containerWidthNum < 720
              const nextCompactBool = Boolean(window.Mob) || nextWidthNum < 720
              containerWidthNum = nextWidthNum
              if (prevCompactBool && !nextCompactBool) {
                isDrawerOpenBool = false
              }
              m.redraw()
            }
          })
          resizeObserverObj.observe(vnode.dom)
        }
      }
    },

    onremove() {
      if (resizeObserverObj) {
        resizeObserverObj.disconnect()
        resizeObserverObj = null
      }
      editorInstance = null
      acpWorkbenchData.unregisterInstances(appId, commonData)
    },

    view() {
      const currentProfileNameStr = activeProfileObj?.name || "ACP 代理"
      const activeModelObj = availableModelsArr.find((mObj) => mObj.id === currentModelIdStr)
      const isCompactBool = Boolean(window.Mob) || containerWidthNum < 720
      const showFixedSidebarBool = !isCompactBool && !sidebarCollapsedBool
      const showDrawerSidebarBool = isCompactBool && isDrawerOpenBool

      return m(
        "",
        {
          style: {
            flex: "1",
            minHeight: `${getSize(0)}rem`,
            padding: `${getSize(3)}rem`,
            boxSizing: "border-box",
            display: "flex",
            position: "relative",
            overflow: "hidden",
            background: `linear-gradient(to top, ${getColor("gray_1").back} 0%, ${getColor("gray_1").back}00 35%), ${getColor("消息列表背景")}`,
            color: getColor("消息列表前景")
          }
        },
        [
          showFixedSidebarBool
            ? m(AcpSidebar, {
                m,
                Box,
                Tag,
                iconPark,
                getColor,
                getSize,
                trs,
                isDrawer: false,
                isConnected: statusStr === "connected",
                sessions: sessionsArr,
                boundListId: boundListIdNum,
                searchQueryStr,
                onSearchInput: (valStr) => {
                  searchQueryStr = valStr
                  m.redraw()
                },
                onNewSession: createSessionAfn,
                onSelectSession: selectSessionAfn,
                onRenameSession: openRenameSessionNotice,
                onDeleteSession: openDeleteSessionNotice,
                onCollapseSidebar: () => {
                  sidebarCollapsedBool = true
                  m.redraw()
                },
                onCloseDrawer: () => {
                  isDrawerOpenBool = false
                  m.redraw()
                }
              })
            : null,
          m(
            "",
            {
              style: {
                flex: "1",
                minWidth: `${getSize(0)}rem`,
                minHeight: `${getSize(0)}rem`,
                display: "flex",
                position: "relative"
              }
            },
            [
              m(AcpChatStage, {
                m,
                Box,
                Tag,
                iconTag,
                Notice,
                ChatList,
                ChatInputEditor,
                ChatCwdConfig,
                ChatSendParams,
                comData,
                chatData,
                settingData,
                getColor,
                getSize,
                iconPark,
                trs,
                boundListId: boundListIdNum,
                isCompact: isCompactBool,
                agentName: currentProfileNameStr,
                isConnected: statusStr === "connected",
                isBusy: isBusyBool,
                isPrompting: isPromptingBool,
                pendingPermissions: pendingPermissionsArr,
                contextBadgeStr: getContextBadgeStr(),
                compactionSuspected: compactionSuspectedBool,
                currentModelLabel: activeModelObj?.name || currentModelIdStr || "",
                fallbackInputStr,
                onEditorReady: (instObj) => {
                  editorInstance = instObj
                },
                onFallbackInput: (valStr) => {
                  fallbackInputStr = valStr
                  m.redraw()
                },
                onToggleConnect: toggleConnectAfn,
                onNewSession: createSessionAfn,
                onOpenSidebar: () => {
                  if (isCompactBool) {
                    isDrawerOpenBool = true
                  } else {
                    sidebarCollapsedBool = false
                  }
                  m.redraw()
                },
                onRespondPermission: async (requestIdStr, optionIdStr, cancelledBool) => {
                  await callBackendAfn("respondPermission", {
                    requestId: requestIdStr,
                    optionId: optionIdStr,
                    cancelled: cancelledBool
                  })
                },
                onOpenQuickPromptMenu: openQuickPromptMenu,
                onOpenModelMenu: openModelMenu,
                onOpenSettings: openSettingsNotice,
                onOpenLogs: openLogsNotice,
                onCancelPrompt: async () => {
                  await callBackendAfn("cancelPrompt", {})
                },
                onSendPrompt: sendPromptPayloadAfn
              })
            ]
          ),
          showDrawerSidebarBool
            ? m(AcpSidebar, {
                m,
                Box,
                Tag,
                iconPark,
                getColor,
                getSize,
                trs,
                isDrawer: true,
                isConnected: statusStr === "connected",
                sessions: sessionsArr,
                boundListId: boundListIdNum,
                searchQueryStr,
                onSearchInput: (valStr) => {
                  searchQueryStr = valStr
                  m.redraw()
                },
                onNewSession: createSessionAfn,
                onSelectSession: selectSessionAfn,
                onRenameSession: openRenameSessionNotice,
                onDeleteSession: openDeleteSessionNotice,
                onCollapseSidebar: () => {
                  isDrawerOpenBool = false
                  m.redraw()
                },
                onCloseDrawer: () => {
                  isDrawerOpenBool = false
                  m.redraw()
                }
              })
            : null
        ]
      )
    }
  }
}
