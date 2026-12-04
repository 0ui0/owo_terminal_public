// ACP 原生权限请求审批区（仅渲染外部 ACP 代理发起的 session/request_permission；宅喵 MCP 的 confirmCmds 由原版 ChatList 底部自动接管）
export default () => {
  return {
    view(vnode) {
      const {
        m,
        Box,
        Tag,
        getColor,
        getSize,
        trs,
        pendingPermissions,
        onRespondPermission
      } = vnode.attrs

      const permsArr = Array.isArray(pendingPermissions) ? pendingPermissions : []
      if (permsArr.length === 0) {
        return null
      }

      return m(
        "",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            flexShrink: 0,
            maxHeight: "36%",
            overflowY: "auto",
            position: "relative",
            zIndex: 3
          }
        },
        permsArr.map((permObj) => {
          const toolCallObj = permObj.toolCall || {}
          const isInteractionBool = String(toolCallObj.toolCallId || "").startsWith("interaction_")
          const optionsArr = Array.isArray(permObj.options) ? permObj.options : []

          return m(
            "",
            {
              key: `perm_${permObj.requestId}`,
              style: {
                display: "flex",
                flexDirection: "column",
                borderRadius: `${getSize(1)}rem ${getSize(8)}rem ${getSize(8)}rem ${getSize(1)}rem`,
                margin: `${getSize(2)}rem ${getSize(0)}rem`,
                padding: `${getSize(3)}rem`,
                boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0,0,0,0.15)`,
                background: getColor("确认框背景"),
                color: getColor("确认框文字"),
                position: "relative",
                borderLeft: `${getSize(1)}rem solid ${getColor("确认框标题边框")}`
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
                    flexWrap: "wrap",
                    marginBottom: `${getSize(3)}rem`,
                    color: getColor("确认框标题")
                  }
                },
                [
                  m(
                    Tag,
                    {
                      color: isInteractionBool ? "blue_1" : "yellow_1",
                      styleExt: {
                        margin: `${getSize(0)}rem`
                      }
                    },
                    isInteractionBool
                      ? trs("ACP工作台/权限/提问标签", {
                          cn: "代理提问",
                          en: "Agent Question"
                        })
                      : trs("ACP工作台/权限/权限标签", {
                          cn: "ACP 权限请求",
                          en: "ACP Permission"
                        })
                  ),
                  m(
                    "span",
                    {
                      style: {
                        overflowWrap: "break-word",
                        wordBreak: "break-all",
                        whiteSpace: "pre-wrap"
                      }
                    },
                    toolCallObj.title || toolCallObj.name || trs("ACP工作台/权限/默认标题", {
                      cn: "代理请求执行操作",
                      en: "Agent requests permission"
                    })
                  )
                ]
              ),
              toolCallObj.rawInput !== undefined
                ? m(
                    Box,
                    {
                      isBlock: true,
                      style: {
                        margin: `${getSize(0)}rem ${getSize(0)}rem ${getSize(3)}rem`,
                        padding: `${getSize(3)}rem`,
                        borderRadius: `${getSize(3)}rem`,
                        background: getColor("确认框内容背景"),
                        color: getColor("确认框文字"),
                        maxHeight: `${getSize(40)}rem`,
                        overflowY: "auto",
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-all",
                        fontSize: `${getSize(3)}rem`,
                        lineHeight: `${getSize(4)}rem`
                      }
                    },
                    typeof toolCallObj.rawInput === "string"
                      ? toolCallObj.rawInput
                      : JSON.stringify(toolCallObj.rawInput, null, 2)
                  )
                : null,
              m(
                "",
                {
                  style: {
                    display: "flex",
                    flexDirection: isInteractionBool ? "column" : "row",
                    justifyContent: isInteractionBool ? "flex-start" : "flex-end",
                    alignItems: isInteractionBool ? "stretch" : "center",
                    gap: `${getSize(1)}rem`,
                    flexWrap: "wrap"
                  }
                },
                [
                  ...optionsArr.map((optObj) => {
                    const isAllowBool = optObj.kind === "allow_once" || optObj.kind === "allow_always"
                    const isRejectBool = optObj.kind === "reject_once" || optObj.kind === "reject_always"
                    return m(
                      Box,
                      {
                        isBtn: true,
                        style: {
                          margin: `${getSize(0)}rem`,
                          padding: `${getSize(2)}rem ${getSize(3)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          background: isAllowBool
                            ? getColor("确认框按钮执行背景")
                            : (isRejectBool
                                ? getColor("确认框按钮拒绝背景")
                                : getColor("gray_3").back),
                          color: isAllowBool
                            ? getColor("确认框按钮执行文字")
                            : (isRejectBool
                                ? getColor("确认框按钮拒绝文字")
                                : getColor("gray_3").front),
                          textAlign: isInteractionBool ? "left" : "center",
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-word"
                        },
                        ext: {
                          onclick: () => {
                            if (typeof onRespondPermission === "function") {
                              onRespondPermission(permObj.requestId, optObj.optionId, false)
                            }
                          }
                        }
                      },
                      optObj.name || optObj.optionId
                    )
                  }),
                  m(
                    Box,
                    {
                      isBtn: true,
                      style: {
                        margin: `${getSize(0)}rem`,
                        padding: `${getSize(2)}rem ${getSize(3)}rem`,
                        borderRadius: `${getSize(8)}rem`,
                        background: getColor("确认框按钮拒绝背景"),
                        color: getColor("确认框按钮拒绝文字")
                      },
                      ext: {
                        onclick: () => {
                          if (typeof onRespondPermission === "function") {
                            onRespondPermission(permObj.requestId, "", true)
                          }
                        }
                      }
                    },
                    trs("ACP工作台/权限/取消", {
                      cn: "取消",
                      en: "Cancel"
                    })
                  )
                ]
              )
            ]
          )
        })
      )
    }
  }
}
