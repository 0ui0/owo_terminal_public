import liveAssistantData from "./liveAssistantData.js"

// 直播助手 App 前端组件
// 参考 DyHub 实时监控布局，完全采用 owo_terminal 的 Box / Tag / iconTag 与对讲机设置风样式
export default ({ appId, m, Notice, Box, Tag, iconTag, commonData, settingData, iconPark, getColor, getSize, trs, sysMenu }) => {
  const t = (keyStr, dictObj) => (typeof trs === "function" ? trs(keyStr, dictObj) : (dictObj?.cn || keyStr))

  let statusStr = "idle"
  let statusMsgStr = ""
  let activeRoomIdStr = ""
  let attachedBrowserAppIdStr = ""
  let selectedBrowserAppIdStr = ""
  let browsersArr = []
  let chatListsArr = [{ id: 0, name: "主会话 (#0)" }]
  let eventsArr = []
  let focusedFieldStr = ""
  let isBusyBool = false

  let statsObj = {
    totalEvents: 0,
    chatCount: 0,
    giftCount: 0,
    scCount: 0,
    onlineCount: 0,
    deliveredBatches: 0,
    pendingBatchCount: 0,
    lastDeliveryAt: 0,
    lastDeliveryMsg: ""
  }

  let configObj = {
    platform: "douyin",
    connectMode: "browser_cdp",
    roomId: "",
    targetListId: 0,
    autoDeliver: true,
    batchWindowSec: 3,
    maxBatchSize: 15,
    uiFilters: {
      chat: true,
      gift: true,
      sc: true,
      member: true,
      like: false,
      follow: true,
      room: false
    },
    aiDeliverTypes: {
      chat: true,
      gift: true,
      sc: true,
      member: true,
      like: false,
      follow: false,
      room: false
    }
  }

  const formatClock = (tsNum) => {
    if (!tsNum || !Number.isFinite(tsNum)) {
      return "--:--:--"
    }
    const dObj = new Date(tsNum)
    const p = (nNum) => String(nNum).padStart(2, "0")
    return `${p(dObj.getHours())}:${p(dObj.getMinutes())}:${p(dObj.getSeconds())}`
  }

  const applyState = (dataObj) => {
    if (!dataObj) {
      return
    }
    if (dataObj.config) {
      configObj = dataObj.config
    }
    if (dataObj.status !== undefined) {
      statusStr = String(dataObj.status || "idle")
    }
    if (dataObj.statusMsg !== undefined) {
      statusMsgStr = String(dataObj.statusMsg || "")
    }
    if (dataObj.activeRoomId !== undefined) {
      activeRoomIdStr = String(dataObj.activeRoomId || "")
    }
    if (dataObj.attachedBrowserAppId !== undefined) {
      attachedBrowserAppIdStr = String(dataObj.attachedBrowserAppId || "")
      if (attachedBrowserAppIdStr) {
        selectedBrowserAppIdStr = attachedBrowserAppIdStr
      }
    }
    if (Array.isArray(dataObj.browsers)) {
      browsersArr = dataObj.browsers
      if (selectedBrowserAppIdStr && !browsersArr.some((b) => b.id === selectedBrowserAppIdStr)) {
        selectedBrowserAppIdStr = browsersArr[0]?.id || ""
      } else if (!selectedBrowserAppIdStr && browsersArr.length > 0) {
        const matchedObj = browsersArr.find((b) =>
          configObj.platform === "bilibili" ? /bilibili\.com/i.test(b.url) : /douyin\.com/i.test(b.url)
        )
        selectedBrowserAppIdStr = matchedObj ? matchedObj.id : browsersArr[0].id
      }
    }
    if (Array.isArray(dataObj.chatLists) && dataObj.chatLists.length > 0) {
      chatListsArr = dataObj.chatLists
    }
    if (dataObj.stats) {
      statsObj = dataObj.stats
    }
    if (Array.isArray(dataObj.events)) {
      eventsArr = dataObj.events
    }
    m.redraw()
  }

  const callBackend = async (actionStr, argsObj = {}) => {
    try {
      const resObj = await settingData.fnCall("appDispatch", [appId, actionStr, argsObj])
      if (resObj?.ok && resObj.data && resObj.data.config) {
        applyState(resObj.data)
      }
      return resObj
    } catch (err) {
      console.error(`[LiveFrontend] 调用 ${actionStr} 失败:`, err)
      return {
        ok: false,
        msg: err?.message || String(err)
      }
    }
  }

  const saveConfigPatch = async (patchObj) => {
    await callBackend("updateConfig", patchObj)
  }

  const renderCard = (childrenArr, colorStr = "gray_4", paddingNum = 3) => m(
    Box,
    {
      color: colorStr,
      isBlock: true,
      style: {
        margin: 0,
        padding: `${getSize(paddingNum)}rem`,
        borderRadius: `${getSize(8)}rem`,
        display: "flex",
        flexDirection: "column",
        gap: `${getSize(2.5)}rem`
      }
    },
    childrenArr
  )

  const renderFormItem = (labelStr, controlVnode, hintStr = "") => m(
    "",
    {
      style: {
        display: "flex",
        flexDirection: "column",
        gap: `${getSize(1.2)}rem`
      }
    },
    [
      labelStr
        ? m(
            "",
            {
              style: {
                fontSize: `${getSize(3)}rem`,
                lineHeight: 1.3,
                opacity: 0.72
              }
            },
            labelStr
          )
        : null,
      controlVnode,
      hintStr
        ? m(
            "",
            {
              style: {
                fontSize: `${getSize(2.8)}rem`,
                lineHeight: 1.4,
                opacity: 0.56
              }
            },
            hintStr
          )
        : null
    ]
  )

  const renderActionBtn = ({ iconName = "", label = "", color = "gray_1", disabled = false, onclick }) => {
    if (iconName && iconTag) {
      return m(
        iconTag,
        {
          iconName,
          bgColor: getColor(color).back,
          fgColor: getColor(color).front,
          isBtn: !disabled,
          styleExt: {
            margin: 0,
            marginLeft: 0,
            marginRight: 0,
            padding: `${getSize(1)}rem ${getSize(2.2)}rem`,
            opacity: disabled ? 0.48 : 1,
            cursor: disabled ? "not-allowed" : "pointer",
            whiteSpace: "nowrap"
          },
          ext: {
            onclick: disabled ? null : onclick
          }
        },
        label ? [label] : []
      )
    }
    return m(
      Tag,
      {
        color,
        isBtn: !disabled,
        styleExt: {
          margin: 0,
          padding: `${getSize(1)}rem ${getSize(2.2)}rem`,
          opacity: disabled ? 0.48 : 1,
          cursor: disabled ? "not-allowed" : "pointer",
          whiteSpace: "nowrap"
        },
        ext: {
          onclick: disabled ? null : onclick
        }
      },
      label
    )
  }

  const renderSegmented = (itemsArr, activeKeyStr, onSelectFn, trackColorStr = "gray_1") => m(
    Box,
    {
      color: trackColorStr,
      isBlock: true,
      style: {
        display: "flex",
        alignItems: "center",
        width: "100%",
        boxSizing: "border-box",
        gap: `${getSize(1)}rem`,
        margin: 0,
        padding: `${getSize(1)}rem`,
        borderRadius: `${getSize(8)}rem`
      }
    },
    itemsArr.map(([keyStr, labelStr]) => {
      const isActiveBool = activeKeyStr === keyStr
      return m(
        Box,
        {
          color: isActiveBool ? "main" : trackColorStr,
          isBtn: true,
          style: {
            flex: 1,
            margin: 0,
            padding: `${getSize(1)}rem ${getSize(2)}rem`,
            fontSize: `${getSize(3.2)}rem`,
            lineHeight: 1.3,
            borderRadius: `${getSize(8)}rem`,
            textAlign: "center",
            whiteSpace: "nowrap"
          },
          ext: {
            onclick: () => {
              onSelectFn(keyStr)
            }
          }
        },
        labelStr
      )
    })
  )

  const renderInput = ({ fieldKey, value = "", placeholder = "", align = "left", radius = "full", oninput }) => {
    const isFocusedBool = focusedFieldStr === fieldKey
    const radiusStr = radius === "none" ? "0" : `${getSize(8)}rem`
    return m(
      "",
      {
        style: {
          fontSize: `${getSize(3.4)}rem`,
          lineHeight: 1.3,
          display: "flex",
          alignItems: "center",
          padding: `${getSize(1.4)}rem ${getSize(2.8)}rem`,
          borderRadius: radiusStr,
          border: `${getSize(0.25)}rem solid ${isFocusedBool ? getColor("main").back : "transparent"}`,
          background: getColor("gray_1").back,
          color: getColor("gray_1").front,
          transition: "border-color 0.15s ease"
        }
      },
      m(
        "input",
        {
          type: "text",
          value,
          placeholder,
          onfocus: () => {
            focusedFieldStr = fieldKey
            m.redraw()
          },
          onblur: () => {
            if (focusedFieldStr === fieldKey) {
              focusedFieldStr = ""
              m.redraw()
            }
          },
          oninput: (e) => {
            oninput(e.target.value)
            m.redraw()
          },
          style: {
            font: "inherit",
            width: "100%",
            minWidth: 0,
            margin: 0,
            padding: 0,
            border: "none",
            outline: "none",
            background: "transparent",
            color: "inherit",
            textAlign: align
          }
        }
      )
    )
  }

  const renderStepper = ({ fieldKey, value, min = 1, max = 60, step = 1, onChange }) => m(
    "",
    {
      style: {
        display: "flex",
        alignItems: "stretch",
        gap: 0
      }
    },
    [
      m(
        Box,
        {
          color: "gray_1",
          isBtn: true,
          style: {
            margin: 0,
            padding: `${getSize(1)}rem ${getSize(2.2)}rem`,
            borderRadius: `${getSize(8)}rem 0 0 ${getSize(8)}rem`,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center"
          },
          ext: {
            onclick: () => {
              onChange(Math.max(min, (Number(value) || min) - step))
            }
          }
        },
        "−"
      ),
      m(
        "",
        {
          style: {
            flex: 1,
            minWidth: 0
          }
        },
        renderInput({
          fieldKey,
          value: String(value),
          radius: "none",
          align: "center",
          oninput: (rawStr) => {
            const cleanedStr = rawStr.replace(/[^\d]/g, "")
            if (cleanedStr !== "") {
              onChange(Math.max(min, Math.min(max, Number(cleanedStr) || min)))
            }
          }
        })
      ),
      m(
        Box,
        {
          color: "gray_1",
          isBtn: true,
          style: {
            margin: 0,
            padding: `${getSize(1)}rem ${getSize(2.2)}rem`,
            borderRadius: `0 ${getSize(8)}rem ${getSize(8)}rem 0`,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center"
          },
          ext: {
            onclick: () => {
              onChange(Math.min(max, (Number(value) || min) + step))
            }
          }
        },
        "+"
      )
    ]
  )

  const getStatusMeta = () => {
    if (statusStr === "live") {
      return {
        color: "green_1",
        label: t("直播助手/状态/直播中", { cn: "监听中 · 已收到弹幕", en: "Live" })
      }
    }
    if (statusStr === "watching" || statusStr === "connecting") {
      return {
        color: "main",
        label: t("直播助手/状态/等待帧", { cn: "已挂载 · 等待弹幕", en: "Watching" })
      }
    }
    if (statusStr === "detached") {
      return {
        color: "yellow_1",
        label: t("直播助手/状态/调试器断开", { cn: "调试器已断开", en: "Detached" })
      }
    }
    if (statusStr === "error") {
      return {
        color: "red_1",
        label: t("直播助手/状态/异常", { cn: "连接异常", en: "Error" })
      }
    }
    return {
      color: "gray_1",
      label: t("直播助手/状态/未监听", { cn: "未监听", en: "Idle" })
    }
  }

  const getEventBadgeMeta = (typeStr) => {
    if (typeStr === "gift") {
      return { color: "yellow_1", label: t("直播助手/类型/礼物", { cn: "礼物", en: "Gift" }) }
    }
    if (typeStr === "sc") {
      return { color: "red_1", label: "SC" }
    }
    if (typeStr === "member") {
      return { color: "green_1", label: t("直播助手/类型/进场", { cn: "进场", en: "Join" }) }
    }
    if (typeStr === "like") {
      return { color: "red_1", label: t("直播助手/类型/点赞", { cn: "点赞", en: "Like" }) }
    }
    if (typeStr === "follow") {
      return { color: "green_1", label: t("直播助手/类型/关注", { cn: "关注", en: "Follow" }) }
    }
    if (typeStr === "room") {
      return { color: "gray_2", label: t("直播助手/类型/统计", { cn: "统计", en: "Room" }) }
    }
    return { color: "main", label: t("直播助手/类型/弹幕", { cn: "弹幕", en: "Chat" }) }
  }

  const getSelectedChatLabel = () => {
    const matchedObj = chatListsArr.find((c) => Number(c.id) === Number(configObj.targetListId))
    return matchedObj ? matchedObj.name : `主会话 (#${configObj.targetListId || 0})`
  }

  const getBrowserDisplayLabel = (bObj) => {
    if (!bObj) {
      return t("直播助手/未选择浏览器", { cn: "暂无已打开的浏览器窗口", en: "No browser window" })
    }
    const shortTitleStr = bObj.title ? bObj.title.slice(0, 16) : bObj.url.replace(/^https?:\/\//i, "").slice(0, 22)
    return `${shortTitleStr} (${bObj.id})`
  }

  const openMenu = (e, signSuffixStr, tipStr, itemsArr) => {
    if (e && typeof e.stopPropagation === "function") {
      e.stopPropagation()
    }
    const rectObj = e?.currentTarget?.getBoundingClientRect?.() || {
      left: 10,
      bottom: 40
    }
    Notice.launch({
      newWindow: true,
      closeOnClickOutside: true,
      sign: `live_${signSuffixStr}_${appId}`,
      win: {
        x: Math.max(10, rectObj.left),
        y: rectObj.bottom + 6
      },
      tip: tipStr,
      content: {
        view: (v) => m(
          sysMenu,
          {
            menuItems: itemsArr.map((itemObj) => ({
              name: itemObj.name,
              onclick: async () => {
                v.attrs.delete()
                await itemObj.onPick()
              }
            }))
          }
        )
      }
    })
  }

  const instanceInterface = {
    onDispatch: (msgObj, callback) => {
      if (msgObj.action === "stateUpdated") {
        applyState(msgObj.args)
      }
      if (typeof callback === "function") {
        callback({ ok: true })
      }
    }
  }

  liveAssistantData.addTool("commonData", commonData)
  liveAssistantData.registerInstances(appId, instanceInterface)
  if (commonData && commonData.registerApp) {
    commonData.registerApp(appId, liveAssistantData)
  }

  const EVENT_FILTER_DEFS = [
    ["chat", t("直播助手/类型/弹幕", { cn: "弹幕", en: "Chat" })],
    ["gift", t("直播助手/类型/礼物", { cn: "礼物", en: "Gift" })],
    ["sc", t("直播助手/类型/醒目", { cn: "醒目SC", en: "SC" })],
    ["follow", t("直播助手/类型/关注", { cn: "关注", en: "Follow" })],
    ["member", t("直播助手/类型/进场", { cn: "进场", en: "Join" })],
    ["like", t("直播助手/类型/点赞", { cn: "点赞", en: "Like" })],
    ["room", t("直播助手/类型/统计", { cn: "统计", en: "Stats" })]
  ]

  const AI_DELIVER_TYPE_DEFS = [
    ["chat", t("直播助手/类型/弹幕", { cn: "弹幕", en: "Chat" })],
    ["gift", t("直播助手/类型/礼物", { cn: "礼物", en: "Gift" })],
    ["sc", t("直播助手/类型/醒目", { cn: "醒目SC", en: "SC" })],
    ["follow", t("直播助手/类型/关注", { cn: "关注", en: "Follow" })],
    ["member", t("直播助手/类型/进场", { cn: "进场", en: "Join" })]
  ]

  return {
    async oninit() {
      await callBackend("getState", {})
    },

    onremove() {
      liveAssistantData.unregisterInstances(appId, commonData)
    },

    view() {
      const statusMetaObj = getStatusMeta()
      const isWatchingBool = statusStr === "live" || statusStr === "watching" || statusStr === "connecting"
      const selectedBrowserObj = browsersArr.find((b) => b.id === selectedBrowserAppIdStr) || null
      const filteredEventsArr = eventsArr.filter((evObj) => Boolean(configObj.uiFilters?.[evObj.type]))

      return m(
        "",
        {
          style: {
            width: "100%",
            height: "100%",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            gap: `${getSize(2.5)}rem`,
            padding: `${getSize(3)}rem`,
            background: getColor("gray_1").back,
            color: getColor("gray_1").front,
            overflowX: "hidden",
            overflowY: "auto"
          }
        },
        [
          // 顶部实时状态与统计栏（参考 DyHub 顶栏）
          m(
            Box,
            {
              color: "gray_4",
              isBlock: true,
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: `${getSize(2)}rem`,
                flexWrap: "wrap",
                margin: 0,
                padding: `${getSize(1.5)}rem ${getSize(2.2)}rem`,
                borderRadius: `${getSize(8)}rem`,
                flexShrink: 0
              }
            },
            [
              m(
                "",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: `${getSize(1.5)}rem`,
                    flexWrap: "wrap"
                  }
                },
                [
                  m(
                    iconTag,
                    {
                      iconName: "SignalStrength",
                      bgColor: getColor(statusMetaObj.color).back,
                      fgColor: getColor(statusMetaObj.color).front,
                      isBtn: false,
                      styleExt: {
                        margin: 0,
                        marginLeft: 0,
                        marginRight: 0,
                        cursor: "default"
                      }
                    },
                    [statusMetaObj.label]
                  ),
                  activeRoomIdStr
                    ? m(Tag, { color: "gray_1", styleExt: { margin: 0 } }, `${t("直播助手/当前房间", { cn: "当前房间", en: "Room" })} ${activeRoomIdStr}`)
                    : null,
                  m(Tag, { color: "gray_1", styleExt: { margin: 0 } }, `${t("直播助手/累计", { cn: "累计", en: "Total" })} ${statsObj.totalEvents || 0}`),
                  m(Tag, { color: "gray_1", styleExt: { margin: 0 } }, `${t("直播助手/弹幕数", { cn: "弹幕", en: "Chat" })} ${statsObj.chatCount || 0}`),
                  m(Tag, { color: "gray_1", styleExt: { margin: 0 } }, `${t("直播助手/礼物数", { cn: "礼物", en: "Gift" })} ${statsObj.giftCount || 0}`),
                  statsObj.onlineCount > 0
                    ? m(Tag, { color: "gray_1", styleExt: { margin: 0 } }, `${t("直播助手/在线", { cn: "在线", en: "Online" })} ${statsObj.onlineCount.toLocaleString()}`)
                    : null
                ]
              ),
              m(
                "",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: `${getSize(1.5)}rem`,
                    flexWrap: "wrap"
                  }
                },
                [
                  renderActionBtn({
                    iconName: configObj.autoDeliver ? "CheckOne" : "CloseOne",
                    label: configObj.autoDeliver
                      ? t("直播助手/自动喂AI开", { cn: "自动投递：已开启", en: "Auto Push: On" })
                      : t("直播助手/自动喂AI关", { cn: "自动投递：已暂停", en: "Auto Push: Paused" }),
                    color: configObj.autoDeliver ? "green_1" : "yellow_1",
                    onclick: async () => {
                      await saveConfigPatch({ autoDeliver: !configObj.autoDeliver })
                    }
                  }),
                  renderActionBtn({
                    iconName: "Down",
                    label: getSelectedChatLabel(),
                    color: "gray_1",
                    onclick: (e) => openMenu(
                      e,
                      "chat_pick",
                      t("直播助手/选择目标会话", { cn: "选择投递会话", en: "Target Session" }),
                      chatListsArr.map((cObj) => ({
                        name: cObj.name,
                        onPick: async () => {
                          await saveConfigPatch({ targetListId: Number(cObj.id) || 0 })
                        }
                      }))
                    )
                  }),
                  renderActionBtn({
                    iconName: "Send",
                    label: statsObj.pendingBatchCount > 0
                      ? `${t("直播助手/立即投递", { cn: "立即投递", en: "Flush" })} (${statsObj.pendingBatchCount})`
                      : t("直播助手/立即投递", { cn: "立即投递", en: "Flush" }),
                    color: statsObj.pendingBatchCount > 0 ? "main" : "gray_1",
                    onclick: async () => {
                      await callBackend("flushNow", {})
                    }
                  }),
                  renderActionBtn({
                    iconName: "Clear",
                    label: t("直播助手/清空", { cn: "清空", en: "Clear" }),
                    color: "gray_1",
                    onclick: async () => {
                      await callBackend("clearEvents", {})
                    }
                  })
                ]
              )
            ]
          ),

          // 主体双栏布局（左：连接与筛选控制面板；右：DyHub 风格实时弹幕流）
          m(
            "",
            {
              style: {
                flex: 1,
                minHeight: 0,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "flex-start",
                gap: `${getSize(3)}rem`
              }
            },
            [
              // 左侧控制栏
              m(
                "",
                {
                  style: {
                    flex: "1 1 25rem",
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: `${getSize(2.5)}rem`
                  }
                },
                [
                  // 卡片 1：直播间连接与浏览器联动
                  renderCard([
                    renderFormItem(
                      t("直播助手/平台", { cn: "直播平台", en: "Platform" }),
                      renderSegmented(
                        [
                          ["douyin", t("直播助手/平台/抖音", { cn: "抖音直播", en: "Douyin" })],
                          ["bilibili", t("直播助手/平台/B站", { cn: "B站直播", en: "Bilibili" })]
                        ],
                        configObj.platform,
                        async (platStr) => {
                          await saveConfigPatch({
                            platform: platStr,
                            connectMode: platStr === "douyin" ? "browser_cdp" : configObj.connectMode
                          })
                        }
                      )
                    ),

                    configObj.platform === "bilibili"
                      ? renderFormItem(
                          t("直播助手/接入方式", { cn: "B站接入方式", en: "Bilibili Mode" }),
                          renderSegmented(
                            [
                              ["browser_cdp", t("直播助手/模式/旁观", { cn: "浏览器旁观", en: "Browser CDP" })],
                              ["bilibili_direct", t("直播助手/模式/直连", { cn: "免浏览器直连", en: "Direct WS" })]
                            ],
                            configObj.connectMode,
                            async (modeStr) => {
                              await saveConfigPatch({ connectMode: modeStr })
                            }
                          )
                        )
                      : null,

                    renderFormItem(
                      t("直播助手/房间号", { cn: "快速打开房间号（可选）", en: "Quick Open Room ID (Optional)" }),
                      m(
                        "",
                        {
                          style: {
                            display: "flex",
                            alignItems: "center",
                            gap: `${getSize(1.5)}rem`
                          }
                        },
                        [
                          m(
                            "",
                            {
                              style: {
                                flex: 1,
                                minWidth: 0
                              }
                            },
                            renderInput({
                              fieldKey: "roomId",
                              value: configObj.roomId,
                              placeholder: configObj.platform === "bilibili"
                                ? t("直播助手/B站房间占位", { cn: "留空打开主页，或填房间号", en: "Blank for home, or Room ID" })
                                : t("直播助手/抖音房间占位", { cn: "留空打开主页，或填房间号", en: "Blank for home, or Room ID" }),
                              oninput: (valStr) => {
                                configObj.roomId = valStr
                              }
                            })
                          ),
                          renderActionBtn({
                            iconName: "Browser",
                            label: configObj.roomId.trim()
                              ? t("直播助手/打开直播间", { cn: "打开直播间", en: "Open Room" })
                              : t("直播助手/打开主页", { cn: "打开主页", en: "Open Home" }),
                            color: "gray_1",
                            disabled: isBusyBool,
                            onclick: async () => {
                              isBusyBool = true
                              m.redraw()
                              try {
                                await saveConfigPatch({ roomId: configObj.roomId })
                                const openRes = await callBackend("openLivePage", {
                                  platform: configObj.platform,
                                  roomId: configObj.roomId
                                })
                                if (openRes?.ok && openRes?.data?.browserAppId) {
                                  selectedBrowserAppIdStr = openRes.data.browserAppId
                                  if (Array.isArray(openRes.data.browsers)) {
                                    browsersArr = openRes.data.browsers
                                  }
                                } else if (openRes?.msg) {
                                  Notice.launch({ msg: openRes.msg })
                                }
                              } finally {
                                isBusyBool = false
                                m.redraw()
                              }
                            }
                          })
                        ]
                      ),
                      t("直播助手/登录提示", {
                        cn: "仅用于快捷打开浏览器（留空直接进主页）；实际监听的房间号均自动从选中浏览器窗口的 URL 读取。",
                        en: "Only used to launch the browser (blank opens home); actual monitored room ID is always read from the browser URL."
                      })
                    ),

                    configObj.connectMode === "browser_cdp"
                      ? renderFormItem(
                          t("直播助手/挂载浏览器", { cn: "关联的浏览器窗口", en: "Target Browser Window" }),
                          m(
                            "",
                            {
                              style: {
                                display: "flex",
                                alignItems: "center",
                                gap: `${getSize(1.5)}rem`
                              }
                            },
                            [
                              m(
                                "",
                                {
                                  style: {
                                    flex: 1,
                                    minWidth: 0
                                  }
                                },
                                renderActionBtn({
                                  iconName: "Down",
                                  label: getBrowserDisplayLabel(selectedBrowserObj),
                                  color: "gray_1",
                                  onclick: (e) => openMenu(
                                    e,
                                    "browser_pick",
                                    t("直播助手/选择浏览器", { cn: "选择要旁观的浏览器窗口", en: "Pick Browser Window" }),
                                    browsersArr.length > 0
                                      ? browsersArr.map((bObj) => ({
                                          name: getBrowserDisplayLabel(bObj),
                                          onPick: async () => {
                                            selectedBrowserAppIdStr = bObj.id
                                            m.redraw()
                                          }
                                        }))
                                      : [{
                                          name: t("直播助手/无浏览器选项", { cn: "暂无浏览器窗口，请先点上方「打开直播间」", en: "No browser open" }),
                                          onPick: async () => {}
                                        }]
                                  )
                                })
                              ),
                              renderActionBtn({
                                iconName: "Refresh",
                                label: "",
                                color: "gray_1",
                                onclick: async () => {
                                  await callBackend("getState", {})
                                }
                              })
                            ]
                          )
                        )
                      : null,

                    m(
                      "",
                      {
                        style: {
                          display: "flex",
                          gap: `${getSize(1.5)}rem`,
                          flexWrap: "wrap"
                        }
                      },
                      [
                        isWatchingBool
                          ? renderActionBtn({
                              iconName: "Square",
                              label: t("直播助手/停止监听", { cn: "停止监听", en: "Stop" }),
                              color: "red_1",
                              disabled: isBusyBool,
                              onclick: async () => {
                                isBusyBool = true
                                m.redraw()
                                try {
                                  await callBackend("stopWatch", {})
                                } finally {
                                  isBusyBool = false
                                  m.redraw()
                                }
                              }
                            })
                          : renderActionBtn({
                              iconName: "PlayOne",
                              label: t("直播助手/开始监听", { cn: "开始监听", en: "Start Watch" }),
                              color: "main",
                              disabled: isBusyBool,
                              onclick: async () => {
                                isBusyBool = true
                                m.redraw()
                                try {
                                  const resObj = await callBackend("startWatch", {
                                    platform: configObj.platform,
                                    connectMode: configObj.connectMode,
                                    roomId: configObj.roomId,
                                    browserAppId: selectedBrowserAppIdStr
                                  })
                                  if (!resObj?.ok && resObj?.msg) {
                                    Notice.launch({ msg: resObj.msg })
                                  }
                                } finally {
                                  isBusyBool = false
                                  m.redraw()
                                }
                              }
                            })
                      ]
                    ),

                    statusMsgStr
                      ? m(
                          "",
                          {
                            style: {
                              fontSize: `${getSize(2.9)}rem`,
                              lineHeight: 1.45,
                              opacity: 0.7
                            }
                          },
                          statusMsgStr
                        )
                      : null
                  ]),

                  // 卡片 2：事件筛选（对齐 DyHub 左侧「事件筛选」）
                  renderCard([
                    renderFormItem(
                      t("直播助手/界面筛选", { cn: "监控流事件筛选", en: "Monitor Event Filter" }),
                      m(
                        "",
                        {
                          style: {
                            display: "flex",
                            flexWrap: "wrap",
                            gap: `${getSize(1.2)}rem`
                          }
                        },
                        EVENT_FILTER_DEFS.map(([typeKeyStr, labelStr]) => {
                          const onBool = Boolean(configObj.uiFilters?.[typeKeyStr])
                          return m(
                            Tag,
                            {
                              color: onBool ? "main" : "gray_1",
                              isBtn: true,
                              styleExt: {
                                margin: 0,
                                cursor: "pointer"
                              },
                              ext: {
                                onclick: async () => {
                                  await saveConfigPatch({
                                    uiFilters: {
                                      [typeKeyStr]: !onBool
                                    }
                                  })
                                }
                              }
                            },
                            labelStr
                          )
                        })
                      )
                    )
                  ]),

                  // 卡片 3：AI 聚合投递设置 + 离线模拟测试
                  renderCard([
                    m(
                      "",
                      {
                        style: {
                          display: "grid",
                          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
                          gap: `${getSize(2)}rem`
                        }
                      },
                      [
                        renderFormItem(
                          t("直播助手/聚合窗口", { cn: "聚合窗口 (秒)", en: "Batch Window (s)" }),
                          renderStepper({
                            fieldKey: "batchWindowSec",
                            value: configObj.batchWindowSec,
                            min: 1,
                            max: 60,
                            step: 1,
                            onChange: async (nextNum) => {
                              await saveConfigPatch({ batchWindowSec: nextNum })
                            }
                          })
                        ),
                        renderFormItem(
                          t("直播助手/单批上限", { cn: "单批上限 (条)", en: "Max / Batch" }),
                          renderStepper({
                            fieldKey: "maxBatchSize",
                            value: configObj.maxBatchSize,
                            min: 1,
                            max: 50,
                            step: 1,
                            onChange: async (nextNum) => {
                              await saveConfigPatch({ maxBatchSize: nextNum })
                            }
                          })
                        )
                      ]
                    ),

                    renderFormItem(
                      t("直播助手/喂AI事件", { cn: "自动喂给 AI 的互动类型", en: "Types Sent to AI" }),
                      m(
                        "",
                        {
                          style: {
                            display: "flex",
                            flexWrap: "wrap",
                            gap: `${getSize(1.2)}rem`
                          }
                        },
                        AI_DELIVER_TYPE_DEFS.map(([typeKeyStr, labelStr]) => {
                          const onBool = Boolean(configObj.aiDeliverTypes?.[typeKeyStr])
                          return m(
                            Tag,
                            {
                              color: onBool ? "green_1" : "gray_1",
                              isBtn: true,
                              styleExt: {
                                margin: 0,
                                cursor: "pointer"
                              },
                              ext: {
                                onclick: async () => {
                                  await saveConfigPatch({
                                    aiDeliverTypes: {
                                      [typeKeyStr]: !onBool
                                    }
                                  })
                                }
                              }
                            },
                            labelStr
                          )
                        })
                      )
                    ),

                    renderFormItem(
                      t("直播助手/离线测试", { cn: "离线模拟测试（不开播也能测 AI 互动）", en: "Offline Simulator" }),
                      m(
                        "",
                        {
                          style: {
                            display: "flex",
                            flexWrap: "wrap",
                            gap: `${getSize(1.2)}rem`
                          }
                        },
                        [
                          renderActionBtn({
                            iconName: "Message",
                            label: t("直播助手/模拟弹幕", { cn: "模拟弹幕", en: "Mock Chat" }),
                            color: "gray_1",
                            onclick: async () => {
                              await callBackend("simulateEvent", { kind: "chat" })
                            }
                          }),
                          renderActionBtn({
                            iconName: "MagicWand",
                            label: t("直播助手/模拟礼物", { cn: "模拟礼物", en: "Mock Gift" }),
                            color: "gray_1",
                            onclick: async () => {
                              await callBackend("simulateEvent", { kind: "gift" })
                            }
                          }),
                          renderActionBtn({
                            iconName: "Attention",
                            label: t("直播助手/模拟SC", { cn: "模拟 SC", en: "Mock SC" }),
                            color: "gray_1",
                            onclick: async () => {
                              await callBackend("simulateEvent", { kind: "sc" })
                            }
                          })
                        ]
                      )
                    )
                  ])
                ]
              ),

              // 右侧实时弹幕流（参考 DyHub 右侧消息流风格）
              m(
                Box,
                {
                  color: "gray_4",
                  isBlock: true,
                  style: {
                    flex: "2 1 38rem",
                    minWidth: 0,
                    boxSizing: "border-box",
                    margin: 0,
                    padding: `${getSize(3)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    display: "flex",
                    flexDirection: "column",
                    gap: `${getSize(2)}rem`
                  }
                },
                [
                  m(
                    "",
                    {
                      style: {
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: `${getSize(2)}rem`,
                        flexWrap: "wrap"
                      }
                    },
                    [
                      m(
                        "",
                        {
                          style: {
                            fontSize: `${getSize(3.6)}rem`
                          }
                        },
                        `${t("直播助手/实时监控", { cn: "实时弹幕流", en: "Live Stream" })} (${filteredEventsArr.length})`
                      ),
                      statsObj.lastDeliveryMsg
                        ? m(
                            "",
                            {
                              style: {
                                fontSize: `${getSize(2.9)}rem`,
                                opacity: 0.65
                              }
                            },
                            `${formatClock(statsObj.lastDeliveryAt)} · ${statsObj.lastDeliveryMsg}`
                          )
                        : null
                    ]
                  ),

                  filteredEventsArr.length === 0
                    ? m(
                        "",
                        {
                          style: {
                            padding: `${getSize(8)}rem ${getSize(3)}rem`,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: `${getSize(2)}rem`,
                            textAlign: "center",
                            opacity: 0.62
                          }
                        },
                        [
                          iconPark
                            ? m.trust(iconPark.getIcon("Message", { fill: getColor("gray_4").front, size: `${getSize(8)}rem` }))
                            : null,
                          m(
                            "",
                            {
                              style: {
                                fontSize: `${getSize(3.3)}rem`
                              }
                            },
                            t("直播助手/空流提示", { cn: "暂无弹幕记录", en: "No live messages yet" })
                          ),
                          m(
                            "",
                            {
                              style: {
                                fontSize: `${getSize(2.9)}rem`,
                                lineHeight: 1.6,
                                maxWidth: "42rem"
                              }
                            },
                            t("直播助手/引导说明", {
                              cn: "1. 填写房间号并点「打开直播间」 → 2. 在浏览器窗口中扫码登录 → 3. 点「开始监听」，或直接点左侧「模拟弹幕」测试 AI 互动。",
                              en: "1. Enter Room ID & Open Page → 2. Login in Browser → 3. Click Start Watch, or use Offline Simulator."
                            })
                          )
                        ]
                      )
                    : m(
                        "",
                        {
                          style: {
                            display: "flex",
                            flexDirection: "column",
                            gap: `${getSize(1.4)}rem`,
                            maxHeight: "62vh",
                            overflowY: "auto",
                            paddingRight: `${getSize(0.5)}rem`
                          }
                        },
                        filteredEventsArr.map((evObj) => {
                          const badgeMetaObj = getEventBadgeMeta(evObj.type)
                          const platLabelStr = evObj.platform === "bilibili" ? "B站" : "抖音"
                          return m(
                            Box,
                            {
                              color: "gray_1",
                              isBlock: true,
                              style: {
                                margin: 0,
                                padding: `${getSize(1.6)}rem ${getSize(2.4)}rem`,
                                borderRadius: `${getSize(8)}rem`,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: `${getSize(2)}rem`
                              }
                            },
                            [
                              m(
                                "",
                                {
                                  style: {
                                    display: "flex",
                                    alignItems: "center",
                                    gap: `${getSize(1.5)}rem`,
                                    flexWrap: "wrap",
                                    minWidth: 0,
                                    flex: 1
                                  }
                                },
                                [
                                  m(
                                    Tag,
                                    {
                                      color: badgeMetaObj.color,
                                      styleExt: {
                                        margin: 0,
                                        flexShrink: 0
                                      }
                                    },
                                    badgeMetaObj.label
                                  ),
                                  m(
                                    Tag,
                                    {
                                      color: "gray_4",
                                      styleExt: {
                                        margin: 0,
                                        flexShrink: 0
                                      }
                                    },
                                    evObj.roomId ? `${platLabelStr} · ${evObj.roomId}` : platLabelStr
                                  ),
                                  evObj.user?.fansClub?.name
                                    ? m(
                                        Tag,
                                        {
                                          color: "gray_4",
                                          styleExt: {
                                            margin: 0,
                                            flexShrink: 0
                                          }
                                        },
                                        `${evObj.user.fansClub.name}Lv${evObj.user.fansClub.level}`
                                      )
                                    : null,
                                  evObj.user?.nickname
                                    ? m(
                                        "span",
                                        {
                                          style: {
                                            fontSize: `${getSize(3.3)}rem`,
                                            opacity: 0.85,
                                            flexShrink: 0
                                          }
                                        },
                                        evObj.user.nickname
                                      )
                                    : null,
                                  m(
                                    "span",
                                    {
                                      style: {
                                        fontSize: `${getSize(3.4)}rem`,
                                        wordBreak: "break-word"
                                      }
                                    },
                                    evObj.content || ""
                                  )
                                ]
                              ),
                              m(
                                "span",
                                {
                                  style: {
                                    fontSize: `${getSize(2.8)}rem`,
                                    opacity: 0.55,
                                    flexShrink: 0,
                                    whiteSpace: "nowrap"
                                  }
                                },
                                formatClock(evObj.ts)
                              )
                            ]
                          )
                        })
                      )
                ]
              )
            ]
          )
        ]
      )
    }
  }
}
