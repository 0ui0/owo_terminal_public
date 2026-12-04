import AcpToolCallGroup from "./AcpToolCallGroup.js"

// ACP 连续工具调用任务过程折叠组（完整 1:1 复刻主系统 www/src/view/chat/TaskProcessGroup.js）
export default () => {
  let userToggledBool = false
  let userExpandedBool = false

  return {
    view(vnode) {
      const { m, iconTag, Avatar, FogBg, getBlurBg, getColor, getSize, trs, toolCalls, isReplying, onOpenLocation } = vnode.attrs
      const callsArr = Array.isArray(toolCalls) ? toolCalls : []
      const hasRunningBool = callsArr.some((cObj) => cObj.status === "pending" || cObj.status === "in_progress")
      const isExecutingBool = Boolean(isReplying) || hasRunningBool
      const expandedBool = userToggledBool ? userExpandedBool : isExecutingBool

      let startTimeNum = Infinity
      let endTimeNum = -Infinity
      let hasErrorBool = false
      for (const callObj of callsArr) {
        const createdNum = Number(callObj.createdAt || 0)
        const updatedNum = Number(callObj.updatedAt || createdNum)
        if (createdNum > 0) {
          startTimeNum = Math.min(startTimeNum, createdNum)
          endTimeNum = Math.max(endTimeNum, updatedNum)
        }
        if (callObj.status === "failed") {
          hasErrorBool = true
        }
      }

      const durationSecStr = startTimeNum < Infinity && endTimeNum > -Infinity && endTimeNum >= startTimeNum
        ? Math.max(0.1, (endTimeNum - startTimeNum) / 1000).toFixed(1)
        : "0.0"

      const statusTextStr = isExecutingBool
        ? trs("聊天/任务/执行中", {
            cn: `任务执行中 · ${callsArr.length}项工具 · 正在处理...`,
            en: `Task Executing · ${callsArr.length} tools · Processing...`
          })
        : (hasErrorBool
            ? trs("聊天/任务/执行异常", {
                cn: `任务异常中断 · ${callsArr.length}项操作 · ${durationSecStr}s · ${expandedBool ? "点击收起" : "点击展开"}`,
                en: `Task Interrupted · ${callsArr.length} ops · ${durationSecStr}s · ${expandedBool ? "Collapse" : "Expand"}`
              })
            : trs("聊天/任务/执行完成", {
                cn: `任务执行完成 · ${callsArr.length}项工具 · ${durationSecStr}s · ${expandedBool ? "点击收起" : "点击展开"}`,
                en: `Task Completed · ${callsArr.length} tools · ${durationSecStr}s · ${expandedBool ? "Collapse" : "Expand"}`
              }))

      return m(
        "",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            width: "100%",
            boxSizing: "border-box",
            margin: `${getSize(2)}rem ${getSize(0)}rem`
          }
        },
        [
          // 居中折叠细线与状态胶囊（1:1 复刻 TaskProcessGroup.js）
          m(
            "",
            {
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: `${getSize(3)}rem`,
                width: "100%",
                margin: `${getSize(2)}rem ${getSize(0)}rem`
              }
            },
            [
              m("", {
                style: {
                  flex: 1,
                  height: `${getSize(0.25)}rem`,
                  background: `linear-gradient(90deg, transparent, ${getColor("main").back})`
                }
              }),
              m(
                iconTag,
                {
                  iconName: isExecutingBool ? "Loading" : (hasErrorBool ? "Attention" : "Success"),
                  bgColor: getColor("gray_4").back,
                  fgColor: getColor("gray_4").front,
                  styleExt: {
                    margin: `${getSize(0)}rem`,
                    border: `${getSize(0.25)}rem solid ${getColor("main").back}`
                  },
                  ext: {
                    onpointerenter: (e) => {
                      e.currentTarget.style.opacity = "0.75"
                    },
                    onpointerleave: (e) => {
                      e.currentTarget.style.opacity = "1"
                    },
                    onclick: () => {
                      userToggledBool = true
                      userExpandedBool = !expandedBool
                      m.redraw()
                    }
                  }
                },
                statusTextStr
              ),
              m("", {
                style: {
                  flex: 1,
                  height: `${getSize(0.25)}rem`,
                  background: `linear-gradient(90deg, ${getColor("main").back}, transparent)`
                }
              })
            ]
          ),

          // 展开后平铺渲染内部全部 AcpToolCallGroup
          expandedBool
            ? m(
                "",
                {
                  style: {
                    display: "flex",
                    flexDirection: "column",
                    width: "100%",
                    padding: `${getSize(0)}rem ${getSize(1)}rem`,
                    boxSizing: "border-box"
                  }
                },
                callsArr.map((callObj) => m(AcpToolCallGroup, {
                  key: `tool_${callObj.toolCallId}`,
                  m,
                  Avatar,
                  FogBg,
                  getBlurBg,
                  getColor,
                  getSize,
                  trs,
                  toolCall: callObj,
                  onOpenLocation
                }))
              )
            : null
        ]
      )
    }
  }
}
