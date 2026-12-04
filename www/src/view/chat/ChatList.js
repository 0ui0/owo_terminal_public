// 消息列表（扁平子组件拼装，私有分组与导航辅助函数留在组件内部，chatData 仅保留跨组件共用方法）

import chatData from "./chatData.js"
import settingData from "../setting/settingData.js"
import ChatItem from "./ChatItem.js"
import ChatTasks from "./ChatTasks.js"
import ChatConfirm from "./ChatConfirm.js"
import ToolCallGroup from "./ToolCallGroup.js"
import TaskProcessGroup from "./TaskProcessGroup.js"
import Box from "../common/box.js"
import IconTag from "../common/iconTag.js"
import getColor from "../common/getColor.js"
import getSize from "../common/getSize.js"
import { trs } from "../common/i18n.js"
import ScrollBox from "../scrollBox/scrollBox.js"
import scrollBoxData from "../scrollBox/scrollBoxData.js"
import createRowsSource from "../scrollBox/rowsSource.js"
import createChatScrollBarConfig from "./ChatListScrollBar.js"

const PLACEHOLDER_MIN_HEIGHT_PX = 360
const COMPACT_WIDTH = 560

// ========== 顶部渐变淡出蒙层 ==========
const TopFadeMask = () => ({
  view() {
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

// ========== 顶部导航按钮（消息列表 / 返回上级） ==========
const ChatListNavBtn = () => ({
  view({ attrs }) {
    const { chatList, listId, onUnlockFn } = attrs
    if (chatList.id === 0) {
      return m(Box, {
        isBtn: true,
        style: {
          pointerEvents: "auto",
          flexShrink: 0,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: `${getSize(11)}rem`,
          height: `${getSize(11)}rem`,
          background: getColor("main").back,
          color: getColor("main").front,
          padding: 0,
          margin: 0,
          borderRadius: "50%",
          boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0,0,0,0.08)`
        },
        ext: {
          title: trs("通用/消息列表", { cn: "消息列表", en: "Message List" })
        },
        onclick: () => onUnlockFn(listId)
      }, m("span", { style: { display: "flex", alignItems: "center" } },
        m.trust(window.iconPark.getIcon("ListTwo", {
          fill: getColor("main").front,
          size: `${getSize(5)}rem`
        }))
      ))
    }

    return m("", {
      style: {
        pointerEvents: "auto",
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        gap: `${getSize(1)}rem`,
        padding: `${getSize(1)}rem`,
        borderRadius: `${getSize(8)}rem`,
        background: getColor("gray_3").back,
        color: getColor("gray_3").front,
        boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0,0,0,0.08)`
      }
    }, [
      m(Box, {
        isBtn: true,
        style: {
          flexShrink: 0,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: `${getSize(9)}rem`,
          height: `${getSize(9)}rem`,
          background: getColor("main").back,
          color: getColor("main").front,
          padding: 0,
          margin: 0,
          borderRadius: "50%"
        },
        ext: {
          title: trs("通用/返回上一级", { cn: "返回上一级", en: "Back to Parent" })
            + "(" + trs("通用/子会话", { cn: "子会话", en: "Sub Session" }) + " " + chatList.id + ")"
        },
        onclick: () => onUnlockFn(listId)
      }, m("span", { style: { display: "flex", alignItems: "center" } },
        m.trust(window.iconPark.getIcon("Return", {
          fill: getColor("main").front,
          size: `${getSize(5)}rem`
        }))
      )),
      m("span", {
        style: {
          paddingRight: `${getSize(2)}rem`,
          fontSize: `${getSize(3)}rem`,
          whiteSpace: "nowrap"
        }
      }, `#${chatList.id}`)
    ])
  }
})

// ========== 顶部当前提问预览气泡 ==========
const ChatListUserBubble = () => ({
  view({ attrs }) {
    const { activeGroup, isCompactBool, onJumpUserFn } = attrs
    if (!activeGroup) {
      return null
    }
    const rawTextStr = activeGroup.chats[0].content || ""
    const previewStr = rawTextStr.length > 100 ? rawTextStr.slice(0, 100) + "..." : rawTextStr

    return m(IconTag, {
      iconName: "Message",
      isBtn: true,
      bgColor: "transparent",
      fgColor: getColor("消息列表前景"),
      iconConfig: { size: `${getSize(5)}rem` },
      styleExt: {
        pointerEvents: "auto",
        width: "fit-content",
        maxWidth: isCompactBool ? "100%" : `${getSize(50)}rem`,
        minWidth: 0,
        margin: 0,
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
        title: trs("通用/点击跳转", { cn: "点击跳转至该消息", en: "Click to jump to this message" }),
        onclick: onJumpUserFn
      }
    }, [
      m("span", {
        style: {
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          flex: 1,
          minWidth: 0
        }
      }, previewStr)
    ])
  }
})

// ========== 顶部悬浮栏（返回/列表按钮 + 当前提问气泡 + 任务进度） ==========
const ChatListHeader = () => {
  const unlockChildList = async (listIdNum) => {
    chatData.getSessionState(listIdNum).lockedListId = null
    try {
      await settingData.fnCall("updateListConfig", [listIdNum, { lockedListId: null }])
    } catch (err) {
      console.error("[ChatList] 取消锁定子会话失败", err)
    }
    m.redraw()
  }

  return {
    view({ attrs }) {
      const { chatList, listId, activeGroup, isCompactBool, onHeightChangeFn, onJumpUserFn } = attrs
      const tasksNode = m("", {
        style: { minWidth: 0, display: "flex", justifyContent: "flex-end" }
      }, m(ChatTasks, { chatList, isCompact: isCompactBool }))

      return m("", {
        style: {
          position: "absolute",
          top: `${getSize(0)}rem`,
          left: `${getSize(0)}rem`,
          right: `${getSize(0)}rem`,
          zIndex: 20,
          pointerEvents: "none",
          padding: `${getSize(2)}rem`,
          display: "flex",
          flexDirection: "column",
          gap: `${getSize(1)}rem`
        },
        oncreate: (v) => onHeightChangeFn(v.dom.offsetHeight),
        onupdate: (v) => onHeightChangeFn(v.dom.offsetHeight)
      }, [
        m("", {
          style: isCompactBool
            ? { display: "flex", alignItems: "center", gap: `${getSize(2)}rem`, minWidth: 0 }
            : { display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr)", alignItems: "center", minWidth: 0 }
        }, [
          m("", { style: { display: "flex", alignItems: "center", flexShrink: 0 } },
            m(ChatListNavBtn, { chatList, listId, onUnlockFn: unlockChildList })
          ),
          m("", { style: { minWidth: 0, maxWidth: "100%", display: "flex", justifyContent: "center" } },
            m(ChatListUserBubble, { activeGroup, isCompactBool, onJumpUserFn })
          ),
          !isCompactBool ? tasksNode : null
        ]),
        isCompactBool ? tasksNode : null
      ])
    }
  }
}

// ========== 右下角悬浮快捷按钮（回到底部 + 回到顶部） ==========
const ChatListFloatBtns = () => {
  let hoverBottomBool = false
  let hoverTopBool = false

  return {
    onremove() {
      hoverBottomBool = false
      hoverTopBool = false
    },
    view({ attrs }) {
      const { atBottomBool, isAwayFromTopBool, unreadCountNum, onToBottomFn, onToTopFn } = attrs
      const hasUnreadBool = unreadCountNum > 0
      const btnBaseStyle = {
        position: "absolute",
        right: `${getSize(4)}rem`,
        width: `${getSize(8)}rem`,
        height: `${getSize(8)}rem`,
        borderRadius: "50%",
        zIndex: 100,
        cursor: "pointer",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: `0 ${getSize(1)}rem ${getSize(4)}rem rgba(0,0,0,0.15)`,
        transition: "opacity 0.2s ease"
      }

      return [
        // 回到底部按钮
        !atBottomBool ? m("", {
          style: {
            ...btnBaseStyle,
            bottom: `${getSize(4)}rem`,
            background: hasUnreadBool ? getColor("yellow_1").back : getColor("main").back,
            color: hasUnreadBool ? getColor("yellow_1").front : getColor("main").front,
            opacity: hoverBottomBool ? 1 : 0.85
          },
          onpointerenter: () => { hoverBottomBool = true },
          onpointerleave: () => { hoverBottomBool = false },
          onclick: (e) => {
            e.stopPropagation()
            hoverBottomBool = false
            onToBottomFn()
          }
        }, [
          m.trust(window.iconPark.getIcon("Down", {
            size: `${getSize(5)}rem`,
            fill: hasUnreadBool ? getColor("yellow_1").front : getColor("main").front
          })),
          hasUnreadBool ? m("", {
            style: {
              position: "absolute",
              top: `-${getSize(1)}rem`,
              right: `-${getSize(1)}rem`,
              background: getColor("red_1").back,
              color: getColor("red_1").front,
              fontSize: `${getSize(3)}rem`,
              lineHeight: `${getSize(4)}rem`,
              padding: `${getSize(0)}rem ${getSize(1)}rem`,
              borderRadius: `${getSize(8)}rem`,
              boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0,0,0,0.08)`,
              minWidth: `${getSize(4)}rem`,
              textAlign: "center"
            }
          }, unreadCountNum > 99 ? "99+" : unreadCountNum) : null
        ]) : null,

        // 回到顶部按钮
        isAwayFromTopBool ? m("", {
          style: {
            ...btnBaseStyle,
            bottom: `${getSize(14)}rem`,
            background: getColor("gray_3").back,
            color: getColor("gray_3").front,
            opacity: hoverTopBool ? 1 : 0.85
          },
          onpointerenter: () => { hoverTopBool = true },
          onpointerleave: () => { hoverTopBool = false },
          onclick: (e) => {
            e.stopPropagation()
            hoverTopBool = false
            onToTopFn()
          }
        }, m.trust(window.iconPark.getIcon("Up", {
          size: `${getSize(5)}rem`,
          fill: getColor("gray_3").front
        }))) : null
      ]
    }
  }
}

// ========== 单条消息分组渲染 ==========
const ChatListRow = () => ({
  view({ attrs }) {
    const { group, listId, chatList, isReplyingBool } = attrs

    if (group.isTaskProcess) {
      return m(TaskProcessGroup, {
        groups: group.processGroups,
        listId,
        isReplying: isReplyingBool && Boolean(chatList.procId) && group.id === "proc_" + chatList.procId
      })
    }

    if (group.toolCallGroupId) {
      return m(ToolCallGroup, {
        key: group.toolCallGroupId,
        chats: group.chats
      })
    }

    if (group.chats[0].isPlaceholder) {
      return m("", {
        style: {
          width: "100%",
          height: "55vh",
          minHeight: `${PLACEHOLDER_MIN_HEIGHT_PX}px`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
          userSelect: "none"
        }
      }, m("span", {
        style: {
          whiteSpace: "nowrap",
          color: getColor("消息列表前景"),
          opacity: 0.45,
          fontSize: `${getSize(4)}rem`,
          letterSpacing: `${getSize(0.5)}rem`
        }
      }, trs("通用/加载中", { cn: "加载中...", en: "Loading..." })))
    }

    return group.chats.map((chat) => m(ChatItem, { key: chat.uuid, chat, listId }))
  }
})

// ========== 底部动态区（流式思考中 + 待确认指令） ==========
const ChatListFooter = () => ({
  view({ attrs }) {
    const { chatList, listId, isReplyingBool, pendingConfirmsArr } = attrs
    return [
      ...(isReplyingBool ? [
        m(ChatItem, {
          key: "__preparing__",
          chat: {
            group: "preparing",
            content: chatList.streamDisplayContent || chatList.streamChunks,
            reasoning: chatList.streamReasoningChunks,
            timestamp: Date.now()
          },
          listId
        })
      ] : []),
      ...pendingConfirmsArr.map((confirmCmd) => m(ChatConfirm, {
        key: confirmCmd.id || confirmCmd.uuid,
        confirmCmd,
        chatList
      }))
    ]
  }
})

// ========== 主组件：ChatList ==========
export default () => {
  let currentListIdNum = -1
  let rowsSource = null
  let stickyTopPxNum = 0
  let viewportWNum = 0
  let atBottomBool = true
  let isAwayFromTopBool = false
  let activeUserIdxNum = -1
  let stateRedrawTimerNum = 0
  let destroyedBool = false

  const scrollBarConfig = createChatScrollBarConfig({
    getRowsSourceFn: () => rowsSource,
    getStickyTopPxFn: () => stickyTopPxNum
  })

  // 组件私有分组与检索辅助方法
  const getGroupKey = (group) => group.isTaskProcess
    ? `${group.id}_${group.chats[0].uuid}`
    : group.toolCallGroupId
      ? `${group.toolCallGroupId}_${group.chats[0].uuid}`
      : group.chats[0].uuid

  const getGroupFlatRange = (group) => {
    const firstFlatNum = group.startIndex
    const lastSubGroup = group.isTaskProcess
      ? group.processGroups[group.processGroups.length - 1]
      : group
    return {
      firstFlatNum,
      lastFlatNum: lastSubGroup.startIndex + lastSubGroup.chats.length - 1
    }
  }

  const buildChatGroups = (listDataArr) => {
    const getMsgRole = (chat) => {
      if (chat.ask && chat.ask.role) {
        return chat.ask.role
      }
      if (chat.group === "user") {
        return "user"
      }
      if (chat.group === "agent") {
        return "assistant"
      }
      if (chat.group === "tip") {
        return "tool"
      }
      return "system"
    }
    const hasToolCalls = (chat) => Boolean(
      chat.ask && (
        (Array.isArray(chat.ask.toolCalls) && chat.ask.toolCalls.length > 0)
        || Boolean(chat.ask.tool_call_id)
        || (
          chat.ask.content
          && typeof chat.ask.content === "object"
          && Array.isArray(chat.ask.content.sysCalls)
          && chat.ask.content.sysCalls.length > 0
        )
      )
    )
    const isFinalReplyGroup = (group) => !group.toolCallGroupId
      && getMsgRole(group.chats[0]) === "assistant"
      && !hasToolCalls(group.chats[0])

    const rawGroupsArr = []
    let lastToolGroupIdxNum = -1
    let lastPlaceholderGroupIdxNum = -1
    for (let idxNum = 0; idxNum < listDataArr.length; idxNum++) {
      const chat = listDataArr[idxNum]
      if (chat.isPlaceholder) {
        lastToolGroupIdxNum = -1
        const prevGroup = lastPlaceholderGroupIdxNum >= 0 ? rawGroupsArr[lastPlaceholderGroupIdxNum] : null
        if (prevGroup && prevGroup.chats[0].pageIndex === chat.pageIndex) {
          prevGroup.chats.push(chat)
        } else {
          rawGroupsArr.push({ startIndex: idxNum, toolCallGroupId: "", chats: [chat] })
          lastPlaceholderGroupIdxNum = rawGroupsArr.length - 1
        }
        continue
      }
      lastPlaceholderGroupIdxNum = -1
      const toolCallGroupIdStr = chat.ask ? (chat.ask.toolCallGroupId || "") : ""
      if (toolCallGroupIdStr) {
        if (lastToolGroupIdxNum >= 0 && rawGroupsArr[lastToolGroupIdxNum].toolCallGroupId === toolCallGroupIdStr) {
          rawGroupsArr[lastToolGroupIdxNum].chats.push(chat)
        } else {
          rawGroupsArr.push({ startIndex: idxNum, toolCallGroupId: toolCallGroupIdStr, chats: [chat] })
          lastToolGroupIdxNum = rawGroupsArr.length - 1
        }
      } else {
        lastToolGroupIdxNum = -1
        rawGroupsArr.push({ startIndex: idxNum, toolCallGroupId: "", chats: [chat] })
      }
    }

    const groupsArr = []
    let iNum = 0
    while (iNum < rawGroupsArr.length) {
      const group = rawGroupsArr[iNum]
      const procIdStr = group.chats[0].procId || ""
      if (procIdStr && !isFinalReplyGroup(group)) {
        const processGroupsArr = []
        while (iNum < rawGroupsArr.length && (rawGroupsArr[iNum].chats[0].procId || "") === procIdStr) {
          processGroupsArr.push(rawGroupsArr[iNum])
          iNum++
        }
        let tailStartNum = -1
        for (let kNum = processGroupsArr.length - 1; kNum >= 0; kNum--) {
          if (getMsgRole(processGroupsArr[kNum].chats[0]) === "assistant") {
            tailStartNum = kNum
            break
          }
        }
        const tailGroupsArr = tailStartNum < 0 ? [] : processGroupsArr.splice(tailStartNum)
        const hasToolsBool = processGroupsArr.some((tg) =>
          Boolean(tg.toolCallGroupId) || tg.chats.some((c) => getMsgRole(c) === "tool" || hasToolCalls(c))
        )
        if (hasToolsBool && processGroupsArr.length > 0) {
          groupsArr.push({
            isTaskProcess: true,
            startIndex: processGroupsArr[0].startIndex,
            processGroups: processGroupsArr,
            id: "proc_" + procIdStr,
            chats: [processGroupsArr[0].chats[0]]
          })
        } else {
          processGroupsArr.forEach((tg) => groupsArr.push(tg))
        }
        tailGroupsArr.forEach((tg) => groupsArr.push(tg))
        continue
      }
      groupsArr.push(group)
      iNum++
    }
    return groupsArr
  }

  const findActiveUserIndex = (groupsArr, topIdxNum) => {
    for (let iNum = Math.min(topIdxNum, groupsArr.length - 1); iNum >= 0; iNum--) {
      if (groupsArr[iNum].chats[0].group === "user") {
        return iNum
      }
    }
    return -1
  }

  const findGroupIndexByKey = (keyStr, groupsArr) => {
    for (let iNum = 0; iNum < groupsArr.length; iNum++) {
      const group = groupsArr[iNum]
      if (getGroupKey(group) === keyStr) {
        return iNum
      }
      if (group.isTaskProcess) {
        for (const sub of group.processGroups) {
          if (sub.chats.some((c) => c.uuid === keyStr)) {
            return iNum
          }
        }
      } else if (group.chats.some((c) => c.uuid === keyStr)) {
        return iNum
      }
    }
    return -1
  }

  const ensureRowsSource = (listIdNum) => {
    chatData.initChatLists(listIdNum)
    if (currentListIdNum === listIdNum && rowsSource) {
      return
    }
    if (rowsSource) {
      rowsSource.destroy()
    }
    currentListIdNum = listIdNum
    activeUserIdxNum = -1
    atBottomBool = true
    isAwayFromTopBool = false

    rowsSource = createRowsSource({
      groupIdStr: `chatList_${listIdNum}`,
      getRowsFn: () => chatData.chatLists[listIdNum],
      getRawListFn: () => chatData.computedLists[listIdNum] || chatData.list,
      transformFn: buildChatGroups,
      isPlaceholderFn: (group) => Boolean(group.chats[0].isPlaceholder),
      getPageIndexFn: (group) => (group.chats[0].pageIndex !== undefined ? group.chats[0].pageIndex : -1),
      getItemFlatRangeFn: getGroupFlatRange,
      onAfterPullFn: () => {
        if (!destroyedBool) {
          chatData.getHistoryList(listIdNum)
        }
      }
    })
  }

  const pullLatestAndScrollBottom = async (listIdNum, groupIdStr) => {
    const session = chatData.getSessionState(listIdNum)
    session.unreadCount = 0
    await rowsSource.pullLatest()
    if (!destroyedBool && currentListIdNum === listIdNum) {
      chatData.getHistoryList(listIdNum)
      scrollBoxData.scrollToBottom(groupIdStr)
    }
  }

  return {
    async oninit({ attrs }) {
      destroyedBool = false
      const listIdNum = attrs.chatList.id
      ensureRowsSource(listIdNum)
      await rowsSource.pullLatest()
      if (!destroyedBool) {
        chatData.getHistoryList(listIdNum)
        m.redraw()
      }
    },

    onremove() {
      destroyedBool = true
      clearTimeout(stateRedrawTimerNum)
      stateRedrawTimerNum = 0
      if (rowsSource) {
        rowsSource.destroy()
        rowsSource = null
      }
      scrollBarConfig.destroy()
    },

    view({ attrs }) {
      const listIdNum = attrs.chatList.id
      const groupIdStr = `chatList_${listIdNum}`
      const switchedListBool = currentListIdNum >= 0 && currentListIdNum !== listIdNum
      ensureRowsSource(listIdNum)

      if (switchedListBool && !chatData.computedLists[listIdNum]) {
        rowsSource.pullLatest().then(() => {
          if (!destroyedBool && currentListIdNum === listIdNum) {
            chatData.getHistoryList(listIdNum)
            m.redraw()
          }
        }).catch((err) => console.error("[ChatList] 切换会话拉取失败", err))
      }

      const groupsArr = rowsSource.getItems()
      const session = chatData.getSessionState(listIdNum)
      const isCompactBool = Boolean(window.Mob) || (viewportWNum > 0 && viewportWNum < COMPACT_WIDTH)
      const isReplyingBool = Boolean(attrs.chatList.replying)
      const confirmCmdsArr = Array.isArray(attrs.chatList.confirmCmds) ? attrs.chatList.confirmCmds : []
      const pendingConfirmsArr = confirmCmdsArr.filter((cmd) => cmd.confirm === "pending")

      return m("", {
        style: {
          flex: 1,
          borderRadius: `${getSize(8)}rem`,
          position: "relative",
          height: "100%",
          overflow: "hidden"
        }
      }, [
        m(ScrollBox, {
          groupId: groupIdStr,
          items: groupsArr,
          thumbTotalCount: chatData.chatLists[listIdNum] && chatData.chatLists[listIdNum].allCount
            ? chatData.chatLists[listIdNum].allCount
            : groupsArr.length,
          initialPosition: "bottom",
          stickyTopPx: stickyTopPxNum,
          getKey: getGroupKey,
          findIndexByKey: findGroupIndexByKey,
          onResolveKey: async (keyStr) => {
            try {
              const chatRows = chatData.chatLists[listIdNum]
              if (!chatRows || !rowsSource) {
                return null
              }
              const locateObj = await chatRows.getOffsetByUuid(keyStr)
              if (destroyedBool || currentListIdNum !== listIdNum || !locateObj.foundBool) {
                return null
              }
              await rowsSource.pullPage(locateObj.pageIndexNum)
              if (destroyedBool || currentListIdNum !== listIdNum) {
                return null
              }
              let nextGroupsArr = rowsSource.getItems()
              if (findGroupIndexByKey(keyStr, nextGroupsArr) >= 0) {
                return nextGroupsArr
              }
              // 并发新增或删除导致目标刚好跨页边界时，补查相邻页一次
              const totalPagesNum = chatRows.getNumberOfPages()
              const neighborPagesArr = [
                locateObj.pageIndexNum + 1,
                locateObj.pageIndexNum - 1
              ]
              for (const neighborPageNum of neighborPagesArr) {
                if (neighborPageNum < 0 || neighborPageNum >= totalPagesNum) {
                  continue
                }
                await rowsSource.pullPage(neighborPageNum)
                if (destroyedBool || currentListIdNum !== listIdNum) {
                  return null
                }
                nextGroupsArr = rowsSource.getItems()
                if (findGroupIndexByKey(keyStr, nextGroupsArr) >= 0) {
                  return nextGroupsArr
                }
              }
              return null
            } catch (err) {
              console.error("[ChatList] 按 uuid 跨页定位失败:", err)
              return null
            }
          },
          scrollbar: scrollBarConfig,
          collectProtectedPages: (rows, curGroupsArr, startNum, endNum, protectedSet) => {
            if (rowsSource) {
              rowsSource.collectRangePages(rows, curGroupsArr, startNum, endNum, protectedSet)
            }
          },
          onUserScroll: () => {
            if (rowsSource) {
              rowsSource.clearFailedPages()
            }
          },
          onRangeChange: (startNum, endNum, canEvictBool) => {
            if (rowsSource) {
              rowsSource.scheduleRangeLoad(groupsArr, startNum, endNum, canEvictBool)
            }
          },
          async onAtBottomChange(nextAtBottomBool) {
            atBottomBool = nextAtBottomBool
            chatData.getSessionState(listIdNum).isAtBottom = scrollBoxData.isAnyAtBottom(groupIdStr)
            if (nextAtBottomBool && session.unreadCount > 0) {
              await pullLatestAndScrollBottom(listIdNum, groupIdStr)
            }
            m.redraw()
          },
          onScrollStateChange(stateObj) {
            const nextActiveUserNum = findActiveUserIndex(groupsArr, stateObj.topIdxNum)
            const urgentRedrawBool = stateObj.atBottomBool !== atBottomBool
              || (stateObj.viewportWNum < COMPACT_WIDTH) !== (viewportWNum < COMPACT_WIDTH)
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
          header: m("", { style: { height: `${getSize(10)}rem` } }),
          footer: (isReplyingBool || pendingConfirmsArr.length > 0)
            ? m(ChatListFooter, {
                chatList: attrs.chatList,
                listId: attrs.listId,
                isReplyingBool,
                pendingConfirmsArr
              })
            : null,
          renderItem: (group) => m(ChatListRow, {
            group,
            listId: attrs.listId,
            chatList: attrs.chatList,
            isReplyingBool
          }),
          overlay: [
            m(TopFadeMask),
            m(ChatListHeader, {
              chatList: attrs.chatList,
              listId: attrs.listId,
              activeGroup: activeUserIdxNum >= 0 ? groupsArr[activeUserIdxNum] : null,
              isCompactBool,
              onHeightChangeFn: (hNum) => { stickyTopPxNum = hNum },
              onJumpUserFn: () => scrollBoxData.scrollToIndex(groupIdStr, activeUserIdxNum, stickyTopPxNum + 8)
            }),
            m(ChatListFloatBtns, {
              atBottomBool,
              isAwayFromTopBool,
              unreadCountNum: session.unreadCount,
              onToBottomFn: () => session.unreadCount > 0
                ? pullLatestAndScrollBottom(listIdNum, groupIdStr)
                : scrollBoxData.scrollToBottom(groupIdStr),
              onToTopFn: () => scrollBoxData.scrollToTop(groupIdStr)
            })
          ]
        })
      ])
    }
  }
}
