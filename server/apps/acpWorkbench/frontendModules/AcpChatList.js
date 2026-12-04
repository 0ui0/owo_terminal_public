import AcpChatItem from "./AcpChatItem.js"
import AcpToolCallGroup from "./AcpToolCallGroup.js"
import AcpTaskProcessGroup from "./AcpTaskProcessGroup.js"
import AcpConfirm from "./AcpConfirm.js"

const COMPACT_WIDTH_NUM = 560

// ========== 顶部渐变淡出蒙层（1:1 复刻 ChatList.js TopFadeMask） ==========
const TopFadeMask = () => ({
  view({ attrs }) {
    const { m, getColor, getSize } = attrs
    return m("", {
      style: {
        position: "absolute",
        top: `${getSize(0)}rem`,
        left: `${getSize(0)}rem`,
        right: `${getSize(0)}rem`,
        height: `${getSize(24)}rem`,
        background: `linear-gradient(to bottom, ${getColor("消息列表背景")} 0%, ${getColor("消息列表背景")}cc 45%, ${getColor("消息列表背景")}00 100%)`,
        WebkitMaskImage: `linear-gradient(to right, transparent 0%, #000 ${getSize(6)}rem, #000 calc(100% - ${getSize(6)}rem), transparent 100%)`,
        maskImage: `linear-gradient(to right, transparent 0%, #000 ${getSize(6)}rem, #000 calc(100% - ${getSize(6)}rem), transparent 100%)`,
        pointerEvents: "none",
        zIndex: 5
      }
    })
  }
})

// ========== 顶部当前提问预览气泡（1:1 复刻 ChatList.js ChatListUserBubble） ==========
const AcpChatListUserBubble = () => ({
  view({ attrs }) {
    const { m, iconTag, getColor, getSize, trs, activeGroup, isCompactBool, onJumpUserFn } = attrs
    if (!activeGroup) {
      return null
    }
    const rawTextStr = String(activeGroup.data?.content || "")
    const previewStr = rawTextStr.length > 100 ? `${rawTextStr.slice(0, 100)}...` : rawTextStr

    return m(
      iconTag,
      {
        iconName: "Message",
        isBtn: true,
        bgColor: "transparent",
        fgColor: getColor("消息列表前景"),
        iconConfig: {
          size: `${getSize(5)}rem`
        },
        styleExt: {
          pointerEvents: "auto",
          width: "fit-content",
          maxWidth: isCompactBool ? "100%" : `${getSize(50)}rem`,
          minWidth: `${getSize(0)}rem`,
          margin: `${getSize(0)}rem`,
          background: "transparent",
          border: "none",
          boxShadow: "none",
          color: getColor("消息列表前景"),
          fontSize: `${getSize(4)}rem`,
          display: "flex",
          alignItems: "center",
          gap: `${getSize(1)}rem`,
          cursor: "pointer",
          textAlign: "left"
        },
        ext: {
          title: trs("通用/点击跳转", {
            cn: "点击跳转至该消息",
            en: "Click to jump to this message"
          }),
          onclick: onJumpUserFn
        }
      },
      [
        m(
          "span",
          {
            style: {
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              flex: 1,
              minWidth: `${getSize(0)}rem`
            }
          },
          previewStr
        )
      ]
    )
  }
})

// ========== 顶部悬浮栏（1:1 复刻 ChatList.js ChatListHeader，省略无对应功能的返回/任务组件） ==========
const AcpChatListHeader = () => ({
  view({ attrs }) {
    const { m, iconTag, getColor, getSize, trs, activeGroup, isCompactBool, onHeightChangeFn, onJumpUserFn } = attrs
    if (!activeGroup) {
      return null
    }
    return m(
      "",
      {
        style: {
          position: "absolute",
          top: `${getSize(0)}rem`,
          left: `${getSize(0)}rem`,
          right: `${getSize(0)}rem`,
          zIndex: 20,
          pointerEvents: "none",
          padding: `${getSize(2)}rem`,
          display: "flex",
          justifyContent: "center"
        },
        oncreate: (v) => onHeightChangeFn(v.dom.offsetHeight),
        onupdate: (v) => onHeightChangeFn(v.dom.offsetHeight)
      },
      [
        m(AcpChatListUserBubble, {
          m,
          iconTag,
          getColor,
          getSize,
          trs,
          activeGroup,
          isCompactBool,
          onJumpUserFn
        })
      ]
    )
  }
})

// ========== 右下角悬浮快捷按钮（1:1 复刻 ChatList.js ChatListFloatBtns） ==========
const AcpChatListFloatBtns = () => {
  let hoverBottomBool = false
  let hoverTopBool = false

  return {
    onremove() {
      hoverBottomBool = false
      hoverTopBool = false
    },
    view({ attrs }) {
      const { m, iconPark, getColor, getSize, atBottomBool, isAwayFromTopBool, onToBottomFn, onToTopFn } = attrs

      return [
        !atBottomBool
          ? m(
              "",
              {
                style: {
                  position: "absolute",
                  right: `${getSize(4)}rem`,
                  bottom: `${getSize(4)}rem`,
                  width: `${getSize(8)}rem`,
                  height: `${getSize(8)}rem`,
                  borderRadius: "50%",
                  zIndex: 100,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: `0 ${getSize(1)}rem ${getSize(4)}rem rgba(0,0,0,0.15)`,
                  transition: "opacity 0.2s ease",
                  background: getColor("main").back,
                  color: getColor("main").front,
                  opacity: hoverBottomBool ? 1 : 0.85
                },
                onpointerenter: () => {
                  hoverBottomBool = true
                },
                onpointerleave: () => {
                  hoverBottomBool = false
                },
                onclick: (e) => {
                  e.stopPropagation()
                  hoverBottomBool = false
                  onToBottomFn()
                }
              },
              iconPark
                ? m.trust(
                    iconPark.getIcon("Down", {
                      size: `${getSize(5)}rem`,
                      fill: getColor("main").front
                    })
                  )
                : null
            )
          : null,

        isAwayFromTopBool
          ? m(
              "",
              {
                style: {
                  position: "absolute",
                  right: `${getSize(4)}rem`,
                  bottom: `${getSize(14)}rem`,
                  width: `${getSize(8)}rem`,
                  height: `${getSize(8)}rem`,
                  borderRadius: "50%",
                  zIndex: 100,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxShadow: `0 ${getSize(1)}rem ${getSize(4)}rem rgba(0,0,0,0.15)`,
                  transition: "opacity 0.2s ease",
                  background: getColor("gray_3").back,
                  color: getColor("gray_3").front,
                  opacity: hoverTopBool ? 1 : 0.85
                },
                onpointerenter: () => {
                  hoverTopBool = true
                },
                onpointerleave: () => {
                  hoverTopBool = false
                },
                onclick: (e) => {
                  e.stopPropagation()
                  hoverTopBool = false
                  onToTopFn()
                }
              },
              iconPark
                ? m.trust(
                    iconPark.getIcon("Up", {
                      size: `${getSize(5)}rem`,
                      fill: getColor("gray_3").front
                    })
                  )
                : null
            )
          : null
      ]
    }
  }
}

// ========== 单条时间线分组渲染（1:1 复刻 ChatList.js ChatListRow） ==========
const AcpChatListRow = () => ({
  view({ attrs }) {
    const {
      group,
      isTailBool,
      isPrompting,
      appId,
      m,
      Box,
      Tag,
      iconTag,
      Notice,
      Avatar,
      FogBg,
      getBlurBg,
      format,
      getColor,
      getSize,
      iconPark,
      settingData,
      trs,
      agentName,
      onQuoteText,
      onOpenLocation
    } = attrs

    if (group.kind === "taskProcess") {
      return m(AcpTaskProcessGroup, {
        m,
        iconTag,
        Avatar,
        FogBg,
        getBlurBg,
        getColor,
        getSize,
        trs,
        toolCalls: group.toolCalls,
        isReplying: Boolean(isPrompting && isTailBool),
        onOpenLocation
      })
    }

    if (group.kind === "tool") {
      return m(AcpToolCallGroup, {
        m,
        Avatar,
        FogBg,
        getBlurBg,
        getColor,
        getSize,
        trs,
        toolCall: group.data,
        onOpenLocation
      })
    }

    return m(AcpChatItem, {
      appId,
      m,
      Box,
      Tag,
      iconTag,
      Notice,
      Avatar,
      FogBg,
      getBlurBg,
      format,
      getColor,
      getSize,
      iconPark,
      settingData,
      trs,
      message: group.data,
      agentName,
      isPreparing: false,
      onQuoteText
    })
  }
})

// ========== 底部动态区（1:1 复刻 ChatList.js ChatListFooter：流式思考中 + 双通道审批） ==========
const AcpChatListFooter = () => ({
  view({ attrs }) {
    const {
      appId,
      m,
      Box,
      Tag,
      iconTag,
      Notice,
      Avatar,
      FogBg,
      getBlurBg,
      ChatConfirm,
      comData,
      format,
      getColor,
      getSize,
      iconPark,
      settingData,
      trs,
      agentName,
      isPrompting,
      streamingAssistant,
      shadowListId,
      pendingPermissions,
      onQuoteText,
      onRespondPermission
    } = attrs

    const showStreamingBool = Boolean(isPrompting || streamingAssistant?.content || streamingAssistant?.thought)

    return [
      ...(showStreamingBool
        ? [
            m(AcpChatItem, {
              key: "__acp_preparing__",
              appId,
              m,
              Box,
              Tag,
              iconTag,
              Notice,
              Avatar,
              FogBg,
              getBlurBg,
              format,
              getColor,
              getSize,
              iconPark,
              settingData,
              trs,
              message: {
                role: "assistant",
                content: streamingAssistant?.content || "",
                thought: streamingAssistant?.thought || "",
                usage: streamingAssistant?.usage || {}
              },
              agentName,
              isPreparing: true,
              onQuoteText
            })
          ]
        : []),
      m(AcpConfirm, {
        key: "__acp_confirm__",
        m,
        Box,
        Tag,
        ChatConfirm,
        comData,
        getColor,
        getSize,
        trs,
        shadowListId,
        pendingPermissions,
        onRespondPermission
      })
    ]
  }
})

// ========== 主组件：AcpChatList（1:1 复刻 ChatList.js 结构并接入 ScrollBox） ==========
export default () => {
  let stickyTopPxNum = 0
  let viewportWNum = 0
  let atBottomBool = true
  let isAwayFromTopBool = false
  let activeUserIdxNum = -1
  let stateRedrawTimerNum = 0
  let destroyedBool = false

  // 将 messages 与 toolCalls 合并排序，并按已确认规范把连续 >=2 次工具调用聚合为 AcpTaskProcessGroup
  const buildAcpGroupsArr = (messagesArr, toolCallsArr) => {
    const mergedArr = []
    for (let iNum = 0; iNum < messagesArr.length; iNum++) {
      const msgObj = messagesArr[iNum]
      mergedArr.push({
        kind: "message",
        ts: Number(msgObj.createdAt) || 0,
        order: iNum,
        data: msgObj
      })
    }
    for (let jNum = 0; jNum < toolCallsArr.length; jNum++) {
      const callObj = toolCallsArr[jNum]
      mergedArr.push({
        kind: "tool",
        ts: Number(callObj.createdAt) || 0,
        order: messagesArr.length + jNum,
        data: callObj
      })
    }
    mergedArr.sort((aObj, bObj) => (aObj.ts !== bObj.ts ? aObj.ts - bObj.ts : aObj.order - bObj.order))

    const groupsArr = []
    let idxNum = 0
    while (idxNum < mergedArr.length) {
      const curObj = mergedArr[idxNum]
      if (curObj.kind === "tool") {
        const runCallsArr = []
        while (idxNum < mergedArr.length && mergedArr[idxNum].kind === "tool") {
          runCallsArr.push(mergedArr[idxNum].data)
          idxNum++
        }
        if (runCallsArr.length >= 2) {
          groupsArr.push({
            itemKey: `proc_${runCallsArr[0].toolCallId}`,
            kind: "taskProcess",
            toolCalls: runCallsArr
          })
        } else {
          groupsArr.push({
            itemKey: `tool_${runCallsArr[0].toolCallId}`,
            kind: "tool",
            data: runCallsArr[0]
          })
        }
        continue
      }
      groupsArr.push({
        itemKey: `msg_${curObj.data.id}`,
        kind: "message",
        data: curObj.data
      })
      idxNum++
    }
    return groupsArr
  }

  const findActiveUserIdxNum = (groupsArr, topIdxNum) => {
    for (let iNum = Math.min(topIdxNum, groupsArr.length - 1); iNum >= 0; iNum--) {
      if (groupsArr[iNum].kind === "message" && groupsArr[iNum].data.role === "user") {
        return iNum
      }
    }
    return -1
  }

  return {
    oninit() {
      destroyedBool = false
    },
    onremove() {
      destroyedBool = true
      if (stateRedrawTimerNum) {
        clearTimeout(stateRedrawTimerNum)
        stateRedrawTimerNum = 0
      }
    },
    view(vnode) {
      const {
        appId,
        m,
        Box,
        Tag,
        iconTag,
        Notice,
        Avatar,
        FogBg,
        getBlurBg,
        ChatConfirm,
        ScrollBox,
        scrollBoxData,
        comData,
        format,
        getColor,
        getSize,
        iconPark,
        settingData,
        trs,
        shadowListId,
        activeSessionId,
        agentName,
        isConnected,
        isBusy,
        isPrompting,
        messages,
        toolCalls,
        streamingAssistant,
        pendingPermissions,
        onToggleConnect,
        onQuoteText,
        onOpenLocation,
        onRespondPermission
      } = vnode.attrs

      const groupIdStr = shadowListId !== 0 ? `chatList_${shadowListId}` : `acpList_${appId}`
      const groupsArr = buildAcpGroupsArr(messages, toolCalls)
      const isCompactBool = Boolean(window.Mob) || (viewportWNum > 0 && viewportWNum < COMPACT_WIDTH_NUM)
      const shadowListObj = (comData?.data?.get?.()?.chatLists || []).find((lObj) => lObj.id === shadowListId)
      const hasPendingShadowBool = Array.isArray(shadowListObj?.confirmCmds)
        && shadowListObj.confirmCmds.some((cObj) => cObj.confirm === "pending")
      const hasFooterBool = Boolean(
        isPrompting
        || streamingAssistant?.content
        || streamingAssistant?.thought
        || hasPendingShadowBool
        || pendingPermissions.length > 0
      )
      const isEmptyBool = groupsArr.length === 0 && !hasFooterBool

      return m(
        "",
        {
          style: {
            flex: 1,
            minHeight: `${getSize(0)}rem`,
            borderRadius: `${getSize(8)}rem`,
            position: "relative",
            height: "100%",
            overflow: "hidden",
            zIndex: 1
          }
        },
        [
          m(ScrollBox, {
            key: activeSessionId || "acp_empty_session",
            groupId: groupIdStr,
            items: groupsArr,
            thumbTotalCount: Math.max(groupsArr.length, 1),
            initialPosition: "bottom",
            stickyTopPx: stickyTopPxNum,
            getKey: (groupObj) => groupObj.itemKey,
            onAtBottomChange: (nextAtBottomBool) => {
              atBottomBool = nextAtBottomBool
              m.redraw()
            },
            onScrollStateChange: (stateObj) => {
              const nextActiveUserNum = findActiveUserIdxNum(groupsArr, stateObj.topIdxNum)
              const urgentRedrawBool = stateObj.atBottomBool !== atBottomBool
                || (stateObj.viewportWNum < COMPACT_WIDTH_NUM) !== (viewportWNum < COMPACT_WIDTH_NUM)
              const mildRedrawBool = nextActiveUserNum !== activeUserIdxNum
                || stateObj.isAwayFromTopBool !== isAwayFromTopBool
              activeUserIdxNum = nextActiveUserNum
              isAwayFromTopBool = stateObj.isAwayFromTopBool
              atBottomBool = stateObj.atBottomBool
              viewportWNum = stateObj.viewportWNum
              if (urgentRedrawBool) {
                clearTimeout(stateRedrawTimerNum)
                stateRedrawTimerNum = 0
                m.redraw()
              } else if (mildRedrawBool && !stateRedrawTimerNum) {
                stateRedrawTimerNum = setTimeout(() => {
                  stateRedrawTimerNum = 0
                  if (!destroyedBool) {
                    m.redraw()
                  }
                }, 100)
              }
            },
            header: m("", {
              style: {
                height: `${getSize(10)}rem`
              }
            }),
            footer: hasFooterBool
              ? m(AcpChatListFooter, {
                  appId,
                  m,
                  Box,
                  Tag,
                  iconTag,
                  Notice,
                  Avatar,
                  FogBg,
                  getBlurBg,
                  ChatConfirm,
                  comData,
                  format,
                  getColor,
                  getSize,
                  iconPark,
                  settingData,
                  trs,
                  agentName,
                  isPrompting,
                  streamingAssistant,
                  shadowListId,
                  pendingPermissions,
                  onQuoteText,
                  onRespondPermission
                })
              : null,
            renderItem: (groupObj, idxNum) => m(AcpChatListRow, {
              group: groupObj,
              isTailBool: idxNum === groupsArr.length - 1,
              isPrompting,
              appId,
              m,
              Box,
              Tag,
              iconTag,
              Notice,
              Avatar,
              FogBg,
              getBlurBg,
              format,
              getColor,
              getSize,
              iconPark,
              settingData,
              trs,
              agentName,
              onQuoteText,
              onOpenLocation
            }),
            overlay: [
              m(TopFadeMask, {
                m,
                getColor,
                getSize
              }),
              m(AcpChatListHeader, {
                m,
                iconTag,
                getColor,
                getSize,
                trs,
                activeGroup: activeUserIdxNum >= 0 ? groupsArr[activeUserIdxNum] : null,
                isCompactBool,
                onHeightChangeFn: (hNum) => {
                  stickyTopPxNum = hNum
                },
                onJumpUserFn: () => {
                  if (activeUserIdxNum >= 0) {
                    scrollBoxData.scrollToIndex(groupIdStr, activeUserIdxNum, stickyTopPxNum + 8)
                  }
                }
              }),
              isEmptyBool
                ? m(
                    "",
                    {
                      style: {
                        position: "absolute",
                        inset: `${getSize(0)}rem`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        pointerEvents: "none",
                        zIndex: 10
                      }
                    },
                    [
                      m(
                        "",
                        {
                          style: {
                            maxWidth: `${getSize(110)}rem`,
                            padding: `${getSize(6)}rem ${getSize(4)}rem`,
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: `${getSize(3)}rem`,
                            textAlign: "center",
                            color: getColor("消息列表前景"),
                            pointerEvents: "auto"
                          }
                        },
                        [
                          iconPark
                            ? m.trust(
                                iconPark.getIcon("Terminal", {
                                  size: `${getSize(8)}rem`,
                                  fill: getColor("main").back
                                })
                              )
                            : null,
                          m(
                            "",
                            {
                              style: {
                                fontSize: `${getSize(5)}rem`,
                                lineHeight: `${getSize(6)}rem`
                              }
                            },
                            agentName || trs("ACP工作台/空态/标题", {
                              cn: "ACP 工作台",
                              en: "ACP Workbench"
                            })
                          ),
                          m(
                            "",
                            {
                              style: {
                                fontSize: `${getSize(3)}rem`,
                                lineHeight: `${getSize(5)}rem`,
                                opacity: 0.72
                              }
                            },
                            trs("ACP工作台/空态/说明", {
                              cn: "通过顶栏「设置与MCP」配置工作目录与工具白名单，连接后即可使用宅喵原生 Markdown 编辑器对话并走编辑器 Diff 审阅。",
                              en: "Configure workspace & MCP tools in Settings, then connect to chat with native Markdown editor & Diff review."
                            })
                          ),
                          !isConnected
                            ? m(
                                Box,
                                {
                                  color: "main",
                                  isBtn: !isBusy,
                                  style: {
                                    margin: `${getSize(0)}rem`,
                                    padding: `${getSize(2)}rem ${getSize(4)}rem`,
                                    borderRadius: `${getSize(8)}rem`,
                                    cursor: isBusy ? "not-allowed" : "pointer",
                                    opacity: isBusy ? 0.5 : 1
                                  },
                                  ext: {
                                    onclick: () => {
                                      if (!isBusy && typeof onToggleConnect === "function") {
                                        onToggleConnect()
                                      }
                                    }
                                  }
                                },
                                trs("ACP工作台/顶部/启动连接", {
                                  cn: "启动并连接",
                                  en: "Connect"
                                })
                              )
                            : null
                        ]
                      )
                    ]
                  )
                : null,
              m(AcpChatListFloatBtns, {
                m,
                iconPark,
                getColor,
                getSize,
                atBottomBool,
                isAwayFromTopBool,
                onToBottomFn: () => scrollBoxData.scrollToBottom(groupIdStr),
                onToTopFn: () => scrollBoxData.scrollToTop(groupIdStr)
              })
            ]
          })
        ]
      )
    }
  }
}
