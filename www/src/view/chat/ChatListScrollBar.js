// ChatList 专属滚动条扩展插件（挂接至 ScrollBox 内置滚动条钩子：长按 260ms 放大镜电视阶梯菜单 + 边缘变速连滚 + 拖拽预取）

import getColor from "../common/getColor.js"
import getSize from "../common/getSize.js"
import { trs } from "../common/i18n.js"

const SNAP_GAP = 8
const WINDOW_SIZE = 8
const PREFETCH_DEBOUNCE_MS = 90
const MAG_SLOT_PX = 34

const getBrief = (group) => {
  const chat = group.chats[0]
  if (chat.isPlaceholder) {
    return {
      tag: trs(
        "聊天/角色/未载",
        {
          cn: "未载",
          en: "Unload"
        }
      ),
      text: trs(
        "聊天/角色/消息",
        {
          cn: "第",
          en: "#"
        }
      ) + " " + (group.startIndex + 1) + " " + trs(
        "聊天/摘要/未载提示",
        {
          cn: "条消息 (减速即载)",
          en: "msg (slow to load)"
        }
      )
    }
  }
  if (group.isTaskProcess) {
    return {
      tag: trs(
        "聊天/角色/任务",
        {
          cn: "任务",
          en: "Task"
        }
      ),
      text: group.processGroups.length + " " + trs(
        "聊天/摘要/任务过程",
        {
          cn: "项执行过程",
          en: "processes"
        }
      )
    }
  }
  if (group.toolCallGroupId) {
    return {
      tag: trs(
        "聊天/角色/工具",
        {
          cn: "工具",
          en: "Tool"
        }
      ),
      text: group.chats.length + " " + trs(
        "聊天/摘要/工具流",
        {
          cn: "条工具流水",
          en: "tool calls"
        }
      )
    }
  }
  const roleStr = (chat.ask && chat.ask.role)
    || (chat.group === "user" ? "user" : chat.group === "agent" ? "assistant" : "system")
  return {
    tag: roleStr === "user"
      ? trs(
          "聊天/角色/提问",
          {
            cn: "提问",
            en: "Ask"
          }
        )
      : roleStr === "assistant"
        ? trs(
            "聊天/角色/回复",
            {
              cn: "回复",
              en: "Reply"
            }
          )
        : trs(
            "聊天/角色/系统",
            {
              cn: "系统",
              en: "System"
            }
          ),
    text: (chat.content || (chat.ask && chat.ask.title) || "").replace(/\s+/g, " ").trim()
      || trs(
        "聊天/摘要/空内容",
        {
          cn: "(空内容)",
          en: "(empty)"
        }
      )
  }
}

export default ({ getRowsSourceFn, getStickyTopPxFn }) => {
  let windowStartIdxNum = 0
  let focusGroupIdxNum = 0
  let menuCenterYNum = 180
  let edgeDirNum = 0
  let edgeOverflowNum = 0
  let edgeTimerNum = 0
  let prefetchTimerNum = 0
  let latestItemsArr = []
  let activeBool = false

  const stopEdgeScroll = () => {
    clearTimeout(edgeTimerNum)
    edgeTimerNum = 0
    edgeDirNum = 0
    edgeOverflowNum = 0
  }

  const triggerPrefetch = (group) => {
    clearTimeout(prefetchTimerNum)
    prefetchTimerNum = setTimeout(() => {
      const source = getRowsSourceFn ? getRowsSourceFn() : null
      if (source && group) {
        source.prefetchItem(group)
      }
    }, PREFETCH_DEBOUNCE_MS)
  }

  const stepEdgeScroll = () => {
    if (edgeDirNum < 0) {
      if (windowStartIdxNum <= 0) {
        return false
      }
      windowStartIdxNum = Math.max(0, windowStartIdxNum - 1)
      focusGroupIdxNum = windowStartIdxNum
    } else if (edgeDirNum > 0) {
      const maxStartNum = Math.max(0, latestItemsArr.length - WINDOW_SIZE)
      if (windowStartIdxNum >= maxStartNum) {
        return false
      }
      windowStartIdxNum = Math.min(maxStartNum, windowStartIdxNum + 1)
      focusGroupIdxNum = Math.min(latestItemsArr.length - 1, windowStartIdxNum + WINDOW_SIZE - 1)
    } else {
      return false
    }

    if (navigator.vibrate) {
      navigator.vibrate(10)
    }
    triggerPrefetch(latestItemsArr[focusGroupIdxNum])
    m.redraw()
    return true
  }

  const scheduleNextEdgeTick = () => {
    if (!activeBool || edgeDirNum === 0) {
      stopEdgeScroll()
      return
    }
    const delayMsNum = Math.max(85, Math.round(400 - Math.min(315, edgeOverflowNum * 2.6)))
    edgeTimerNum = setTimeout(() => {
      if (!activeBool || edgeDirNum === 0) {
        stopEdgeScroll()
        return
      }
      if (stepEdgeScroll()) {
        scheduleNextEdgeTick()
      } else {
        stopEdgeScroll()
      }
    }, delayMsNum)
  }

  const startEdgeScroll = (dirNum, overflowNum) => {
    edgeOverflowNum = Math.max(0, overflowNum)
    if (edgeDirNum === dirNum && edgeTimerNum) {
      return
    }
    stopEdgeScroll()
    edgeDirNum = dirNum
    edgeTimerNum = setTimeout(() => {
      if (!activeBool || edgeDirNum !== dirNum) {
        return
      }
      if (stepEdgeScroll()) {
        scheduleNextEdgeTick()
      } else {
        stopEdgeScroll()
      }
    }, 300)
  }

  // 滑块内部纹路闭包函数组件
  const ThumbInnerView = () => ({
    view() {
      return m(
        "",
        {
          style: {
            display: "flex",
            gap: `${getSize(1 / 2)}rem`,
            alignItems: "center",
            justifyContent: "center",
            opacity: "0.9"
          }
        },
        [
          m(
            "",
            {
              style: {
                width: `${getSize(0.25)}rem`,
                height: `${getSize(2)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: getColor("pink_1").front
              }
            }
          ),
          m(
            "",
            {
              style: {
                width: `${getSize(0.25)}rem`,
                height: `${getSize(3)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: getColor("pink_1").front
              }
            }
          ),
          m(
            "",
            {
              style: {
                width: `${getSize(0.25)}rem`,
                height: `${getSize(2)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: getColor("pink_1").front
              }
            }
          )
        ]
      )
    }
  })

  // 放大镜电视阶梯菜单闭包函数组件
  const OverlayView = () => ({
    view({ attrs }) {
      latestItemsArr = attrs.ctx.itemsArr
      if (latestItemsArr.length === 0) {
        return null
      }
      const windowItemsArr = []
      for (let stepNum = 0; stepNum < WINDOW_SIZE; stepNum++) {
        const gIdxNum = windowStartIdxNum + stepNum
        if (gIdxNum >= latestItemsArr.length) {
          break
        }
        windowItemsArr.push({
          gIdx: gIdxNum,
          group: latestItemsArr[gIdxNum]
        })
      }

      return m(
        "",
        {
          style: {
            position: "absolute",
            right: `${getSize(7)}rem`,
            top: `${menuCenterYNum}px`,
            transform: "translateY(-50%)",
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-end",
            gap: `${getSize(1)}rem`,
            pointerEvents: "none",
            zIndex: 100,
            transition: "top 0.2s ease, right 0.2s ease"
          }
        },
        windowItemsArr.map(({ gIdx, group }) => {
          const distNum = Math.abs(gIdx - focusGroupIdxNum)
          const isFocusBool = gIdx === focusGroupIdxNum
          const brief = getBrief(group)
          const cardColorStr = isFocusBool ? "pink_1" : "gray_3"
          const widthUnitsNum = isFocusBool ? 65 : Math.max(38, Math.round(65 - distNum * 7))

          return m(
            "",
            {
              key: `mag_${group.startIndex}`,
              style: {
                width: `${getSize(widthUnitsNum)}rem`,
                height: isFocusBool ? `${getSize(10)}rem` : `${getSize(8)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: getColor(cardColorStr).back,
                color: getColor(cardColorStr).front,
                boxShadow: isFocusBool
                  ? `0 ${getSize(1)}rem ${getSize(4)}rem rgba(0,0,0,0.15)`
                  : `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0,0,0,0.08)`,
                opacity: isFocusBool ? "1" : Math.max(0.48, 1 - distNum * 0.16).toFixed(2),
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                justifyContent: "center",
                padding: isFocusBool
                  ? `${getSize(1)}rem ${getSize(3)}rem`
                  : `${getSize(1 / 2)}rem ${getSize(3)}rem`,
                boxSizing: "border-box",
                gap: `${getSize(1 / 2)}rem`,
                transform: isFocusBool ? "scale(1.02)" : "scale(1)",
                transition: "width 0.2s ease, transform 0.2s ease, opacity 0.2s ease, height 0.2s ease",
                overflow: "hidden"
              }
            },
            [
              m(
                "",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    gap: `${getSize(1)}rem`,
                    width: "100%",
                    flexShrink: 0
                  }
                },
                [
                  m(
                    "span",
                    {
                      style: {
                        fontSize: `${getSize(3)}rem`,
                        padding: `${getSize(0)}rem ${getSize(1)}rem`,
                        borderRadius: `${getSize(8)}rem`,
                        background: isFocusBool ? "rgba(255,255,255,0.22)" : getColor("main").back,
                        color: isFocusBool ? getColor("pink_1").front : getColor("main").front,
                        whiteSpace: "nowrap"
                      }
                    },
                    trs(
                      "聊天/角色/序号前缀",
                      {
                        cn: "第",
                        en: "#"
                      }
                    ) + (group.startIndex + 1) + trs(
                      "聊天/角色/序号后缀",
                      {
                        cn: "条",
                        en: ""
                      }
                    )
                  ),
                  m(
                    "span",
                    {
                      style: {
                        fontSize: `${getSize(3)}rem`,
                        padding: `${getSize(0)}rem ${getSize(1)}rem`,
                        borderRadius: `${getSize(8)}rem`,
                        background: isFocusBool ? getColor("main").back : "rgba(0,0,0,0.06)",
                        color: isFocusBool ? getColor("main").front : getColor(cardColorStr).front,
                        whiteSpace: "nowrap"
                      }
                    },
                    brief.tag
                  )
                ]
              ),
              m(
                "span",
                {
                  style: {
                    fontSize: isFocusBool ? `${getSize(3.5)}rem` : `${getSize(3)}rem`,
                    lineHeight: isFocusBool ? `${getSize(4.5)}rem` : `${getSize(4)}rem`,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    width: "100%",
                    wordBreak: "break-all",
                    display: "block"
                  }
                },
                brief.text
              )
            ]
          )
        })
      )
    }
  })

  return {
    longPressMs: 260,

    // 普通拖拽与滚动条显示共用同一套可见卡片坐标系，松手不回弹
    onDragRatio(ratioNum, ctx) {
      const groupsArr = ctx.itemsArr
      if (groupsArr.length === 0) {
        return
      }
      if (ratioNum >= 0.995) {
        ctx.jumpToBottom()
        return
      }
      if (ratioNum <= 0.005) {
        ctx.jumpToTop()
        return
      }
      const maxTopIdxNum = Math.max(0, groupsArr.length - Math.max(1, ctx.visibleCountNum || 1))
      const targetGroupIdxNum = Math.min(groupsArr.length - 1, Math.round(ratioNum * maxTopIdxNum))
      const stickyPxNum = getStickyTopPxFn ? getStickyTopPxFn() : 0
      ctx.jumpToIndex(targetGroupIdxNum, stickyPxNum + SNAP_GAP)
      triggerPrefetch(groupsArr[targetGroupIdxNum])
    },

    onDragEnd(ctx) {
      const source = getRowsSourceFn ? getRowsSourceFn() : null
      if (source) {
        source.clearFailedPages()
        source.evictFarPages(ctx.itemsArr, ctx.startNum, ctx.endNum)
      }
    },

    onLongPress(ctx) {
      activeBool = true
      latestItemsArr = ctx.itemsArr
      focusGroupIdxNum = Math.max(0, Math.min(latestItemsArr.length - 1, ctx.topIdxNum))
      windowStartIdxNum = Math.max(
        0,
        Math.min(Math.max(0, latestItemsArr.length - WINDOW_SIZE), focusGroupIdxNum - 3)
      )
      menuCenterYNum = Math.max(
        180,
        Math.min(ctx.trackHNum - 180, ctx.thumbTopNum + ctx.thumbHNum / 2)
      )
      if (navigator.vibrate) {
        navigator.vibrate(15)
      }
      if (latestItemsArr.length > 0) {
        triggerPrefetch(latestItemsArr[focusGroupIdxNum])
      }
    },

    onCustomMove(ctx) {
      latestItemsArr = ctx.itemsArr
      if (latestItemsArr.length === 0 || !ctx.trackDom) {
        return
      }
      const prevFocusNum = focusGroupIdxNum
      const deltaYNum = ctx.clientYNum - (ctx.trackDom.getBoundingClientRect().top + menuCenterYNum)
      const halfMenuHNum = (WINDOW_SIZE * MAG_SLOT_PX) / 2

      if (deltaYNum < -halfMenuHNum) {
        focusGroupIdxNum = windowStartIdxNum
        startEdgeScroll(-1, -halfMenuHNum - deltaYNum)
      } else if (deltaYNum > halfMenuHNum) {
        focusGroupIdxNum = Math.min(latestItemsArr.length - 1, windowStartIdxNum + WINDOW_SIZE - 1)
        startEdgeScroll(1, deltaYNum - halfMenuHNum)
      } else {
        stopEdgeScroll()
        const slotIdxNum = Math.max(0, Math.min(WINDOW_SIZE - 1, Math.round(3.5 + deltaYNum / MAG_SLOT_PX)))
        focusGroupIdxNum = Math.max(0, Math.min(latestItemsArr.length - 1, windowStartIdxNum + slotIdxNum))
      }

      if (focusGroupIdxNum !== prevFocusNum) {
        triggerPrefetch(latestItemsArr[focusGroupIdxNum])
        m.redraw()
      }
    },

    onCustomEnd(commitBool, ctx) {
      activeBool = false
      stopEdgeScroll()
      clearTimeout(prefetchTimerNum)
      prefetchTimerNum = 0
      if (!commitBool || ctx.itemsArr.length === 0) {
        return
      }
      if (focusGroupIdxNum >= ctx.itemsArr.length - 1) {
        ctx.jumpToBottom()
        return
      }
      const stickyPxNum = getStickyTopPxFn ? getStickyTopPxFn() : 0
      ctx.jumpToIndex(focusGroupIdxNum, stickyPxNum + SNAP_GAP)
    },

    ThumbInnerView,
    OverlayView,

    destroy() {
      activeBool = false
      stopEdgeScroll()
      clearTimeout(prefetchTimerNum)
      prefetchTimerNum = 0
    }
  }
}
