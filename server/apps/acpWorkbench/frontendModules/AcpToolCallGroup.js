// ACP 工具调用组组件（完整 1:1 复刻主系统 www/src/view/chat/ToolCallGroup.js 层级、头像、彩雾背景与参数胶囊）
export default () => {
  let expandedBool = false

  const extractDeepValuesArr = (rawVal) => {
    if (rawVal === null || rawVal === undefined) {
      return []
    }
    if (typeof rawVal !== "object") {
      return [rawVal]
    }
    let valsArr = []
    for (const keyStr of Object.keys(rawVal)) {
      const childVal = rawVal[keyStr]
      if (typeof childVal === "object" && childVal !== null) {
        valsArr = valsArr.concat(extractDeepValuesArr(childVal))
      } else {
        valsArr.push(childVal)
      }
    }
    return valsArr
  }

  const formatCompactArgStr = (rawVal) => {
    let valStr = String(rawVal).replace(/\n/g, " ").replace(/\r/g, "")
    if (valStr.length > 25) {
      if ((valStr.includes("/") || valStr.includes("\\")) && !valStr.includes("{") && !valStr.includes("<")) {
        const partsArr = valStr.split(/[/\\]/).filter(Boolean)
        if (partsArr.length > 1) {
          let basenameStr = partsArr[partsArr.length - 1]
          if (basenameStr.length > 25) {
            basenameStr = `${basenameStr.substring(0, 15)}...${basenameStr.slice(-7)}`
          }
          let firstStr = partsArr[0]
          if (firstStr.length > 10) {
            firstStr = firstStr.substring(0, 10)
          }
          valStr = `${firstStr}/.../${basenameStr}`
        } else {
          valStr = `${valStr.substring(0, 25)}...`
        }
      } else {
        valStr = `${valStr.substring(0, 25)}...`
      }
    }
    return valStr
  }

  const buildDiffRowsArr = (oldTextStr, newTextStr) => {
    const oldLinesArr = String(oldTextStr || "").split(/\r?\n/)
    const newLinesArr = String(newTextStr || "").split(/\r?\n/)
    const rowsArr = []
    const maxLenNum = Math.min(Math.max(oldLinesArr.length, newLinesArr.length), 120)
    for (let idxNum = 0; idxNum < maxLenNum; idxNum++) {
      const oStr = oldLinesArr[idxNum]
      const nStr = newLinesArr[idxNum]
      if (oStr === nStr) {
        rowsArr.push({
          kind: "same",
          text: oStr || ""
        })
      } else {
        if (oStr !== undefined) {
          rowsArr.push({
            kind: "del",
            text: oStr
          })
        }
        if (nStr !== undefined) {
          rowsArr.push({
            kind: "add",
            text: nStr
          })
        }
      }
    }
    return rowsArr
  }

  return {
    view(vnode) {
      const { m, Avatar, FogBg, getBlurBg, getColor, getSize, trs, toolCall, onOpenLocation } = vnode.attrs
      const hasErrorBool = toolCall.status === "failed"
      const isLoadingBool = toolCall.status === "pending" || toolCall.status === "in_progress"
      const durationMsNum = Number(toolCall.updatedAt || 0) - Number(toolCall.createdAt || 0)
      const durationTextStr = !isLoadingBool && durationMsNum > 0
        ? ` · ${(durationMsNum / 1000).toFixed(1)}s`
        : ""
      const labelNameStr = toolCall.name
        ? `${toolCall.name}${toolCall.title && toolCall.title !== toolCall.name ? ` · ${toolCall.title}` : ""}`
        : (toolCall.title || toolCall.toolCallId)
      const contentArr = Array.isArray(toolCall.content) ? toolCall.content : []
      const locationsArr = Array.isArray(toolCall.locations) ? toolCall.locations : []
      const argValuesArr = extractDeepValuesArr(toolCall.rawInput)
        .filter((val) => val !== undefined && val !== null && String(val).trim() !== "")
        .slice(0, 6)

      return m(
        "",
        {
          style: {
            display: "flex",
            alignItems: "center"
          }
        },
        [
          m(
            "",
            {},
            [
              m(Avatar, {
                chat: {
                  group: "agent",
                  ask: {
                    content: {
                      placeFace: "smile"
                    }
                  }
                }
              })
            ]
          ),
          m(
            "",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                position: "relative",
                zIndex: 1,
                margin: `${getSize(3)}rem`,
                padding: `${getSize(1)}rem ${getSize(3)}rem`,
                borderRadius: `${getSize(1)}rem ${getSize(8)}rem ${getSize(8)}rem ${getSize(1)}rem`,
                maxWidth: window.Mob
                  ? `calc(100% - ${getSize(13)}rem)`
                  : `calc(100% - ${getSize(23)}rem)`,
                boxSizing: "border-box"
              }
            },
            [
              // 工具组底层彩雾背景层（1:1 复刻 ToolCallGroup.js）
              m(FogBg, {
                side: "left",
                borderColor: hasErrorBool
                  ? getColor("工具组失败边框")
                  : getColor("工具组成功边框"),
                background: getBlurBg(
                  hasErrorBool ? "工具组失败边框" : "工具组成功边框",
                  hasErrorBool ? "工具组失败背景" : "工具组成功背景"
                )
              }),

              // 标题栏
              m(
                "",
                {
                  style: {
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    flexWrap: "wrap",
                    color: getColor("工具组文字颜色")
                  },
                  onclick: () => {
                    expandedBool = !expandedBool
                    m.redraw()
                  }
                },
                [
                  m("span", {}, expandedBool ? "▼ " : "▶ "),
                  isLoadingBool
                    ? m("span", {
                        style: {
                          display: "inline-block",
                          width: `${getSize(3)}rem`,
                          height: `${getSize(3)}rem`,
                          border: `${getSize(0.5)}rem solid ${getColor("工具组文字颜色")}`,
                          borderTopColor: "transparent",
                          borderRadius: "50%",
                          animation: "spin 1s linear infinite",
                          marginRight: `${getSize(1)}rem`
                        }
                      })
                    : null,
                  `${hasErrorBool
                    ? `⚠ ${trs("聊天/工具/调用失败", {
                        cn: "工具调用失败",
                        en: "Tool Call Failed"
                      })}`
                    : (isLoadingBool
                        ? trs("聊天/工具/调用中", {
                            cn: "工具调用中...",
                            en: "Calling Tool..."
                          })
                        : trs("聊天/工具/调用完成", {
                            cn: "工具调用",
                            en: "Tool Call"
                          }))} (${labelNameStr})`,
                  durationTextStr
                    ? m(
                        "span",
                        {
                          style: {
                            marginLeft: `${getSize(1)}rem`,
                            opacity: 0.7
                          }
                        },
                        durationTextStr
                      )
                    : null
                ]
              ),

              // 未展开时的简略参数与文件定位胶囊（1:1 复刻 ToolCallGroup.js）
              !expandedBool && (argValuesArr.length > 0 || locationsArr.length > 0)
                ? m(
                    "",
                    {
                      style: {
                        marginTop: `${getSize(1)}rem`,
                        paddingLeft: `${getSize(3)}rem`,
                        display: "flex",
                        flexDirection: "column",
                        gap: `${getSize(1)}rem`,
                        cursor: "pointer"
                      },
                      onclick: () => {
                        expandedBool = true
                        m.redraw()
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
                            flexWrap: "wrap"
                          }
                        },
                        [
                          toolCall.name
                            ? m(
                                "span",
                                {
                                  style: {
                                    fontSize: `${getSize(3)}rem`,
                                    color: getColor("工具组文字颜色"),
                                    opacity: 0.7
                                  }
                                },
                                toolCall.name
                              )
                            : null,
                          ...argValuesArr.map((val) => m(
                            "span",
                            {
                              style: {
                                fontSize: `${getSize(3)}rem`,
                                padding: `${getSize(1)}rem ${getSize(2)}rem`,
                                background: "rgba(128, 128, 128, 0.15)",
                                borderRadius: `${getSize(3)}rem`,
                                border: `${getSize(0.25)}rem solid rgba(128, 128, 128, 0.2)`,
                                color: getColor("工具组文字颜色"),
                                whiteSpace: "nowrap",
                                maxWidth: `${getSize(60)}rem`,
                                overflow: "hidden",
                                textOverflow: "ellipsis"
                              }
                            },
                            formatCompactArgStr(val)
                          )),
                          ...locationsArr.map((locObj) => m(
                            "span",
                            {
                              style: {
                                fontSize: `${getSize(3)}rem`,
                                padding: `${getSize(1)}rem ${getSize(2)}rem`,
                                background: getColor("blue_1").back,
                                color: getColor("blue_1").front,
                                borderRadius: `${getSize(8)}rem`,
                                whiteSpace: "nowrap",
                                cursor: "pointer"
                              },
                              onclick: (e) => {
                                e.stopPropagation()
                                if (typeof onOpenLocation === "function") {
                                  onOpenLocation(locObj.path, locObj.line)
                                }
                              }
                            },
                            `${String(locObj.path || "").split(/[/\\]/).pop()}${locObj.line ? `:${locObj.line}` : ""}`
                          ))
                        ]
                      )
                    ]
                  )
                : null,

              // 展开详情区（Diff / 文本 / 输入参数 / 输出结果）
              expandedBool
                ? m(
                    "",
                    {
                      style: {
                        marginTop: `${getSize(2)}rem`,
                        display: "flex",
                        flexDirection: "column",
                        gap: `${getSize(2)}rem`
                      }
                    },
                    [
                      locationsArr.length > 0
                        ? m(
                            "",
                            {
                              style: {
                                display: "flex",
                                flexWrap: "wrap",
                                gap: `${getSize(1)}rem`
                              }
                            },
                            locationsArr.map((locObj) => m(
                              "span",
                              {
                                style: {
                                  fontSize: `${getSize(3)}rem`,
                                  padding: `${getSize(1)}rem ${getSize(2)}rem`,
                                  background: getColor("blue_1").back,
                                  color: getColor("blue_1").front,
                                  borderRadius: `${getSize(8)}rem`,
                                  cursor: "pointer"
                                },
                                onclick: (e) => {
                                  e.stopPropagation()
                                  if (typeof onOpenLocation === "function") {
                                    onOpenLocation(locObj.path, locObj.line)
                                  }
                                }
                              },
                              `${String(locObj.path || "").split(/[/\\]/).pop()}${locObj.line ? `:${locObj.line}` : ""}`
                            ))
                          )
                        : null,
                      ...contentArr.map((blockObj) => {
                        if (blockObj?.type === "diff") {
                          return m(
                            "",
                            {
                              style: {
                                padding: `${getSize(2)}rem ${getSize(3)}rem`,
                                borderRadius: `${getSize(8)}rem`,
                                background: getColor("gray_3").back,
                                color: getColor("gray_3").front,
                                maxHeight: `${getSize(40)}rem`,
                                overflowY: "auto",
                                fontSize: `${getSize(3)}rem`,
                                lineHeight: `${getSize(4)}rem`
                              }
                            },
                            [
                              m(
                                "",
                                {
                                  style: {
                                    marginBottom: `${getSize(1)}rem`,
                                    opacity: 0.72,
                                    wordBreak: "break-all"
                                  }
                                },
                                blockObj.path || ""
                              ),
                              ...buildDiffRowsArr(blockObj.oldText, blockObj.newText).map((rowObj) => (
                                rowObj.kind === "same"
                                  ? m(
                                      "",
                                      {
                                        style: {
                                          whiteSpace: "pre-wrap",
                                          wordBreak: "break-all"
                                        }
                                      },
                                      `  ${rowObj.text}`
                                    )
                                  : m(
                                      "",
                                      {
                                        style: {
                                          margin: `${getSize(0.5)}rem ${getSize(0)}rem`,
                                          padding: `${getSize(0.5)}rem ${getSize(1.5)}rem`,
                                          borderRadius: `${getSize(8)}rem`,
                                          background: rowObj.kind === "add"
                                            ? getColor("green_1").back
                                            : getColor("pink_1").back,
                                          color: rowObj.kind === "add"
                                            ? getColor("green_1").front
                                            : getColor("pink_1").front,
                                          whiteSpace: "pre-wrap",
                                          wordBreak: "break-all"
                                        }
                                      },
                                      `${rowObj.kind === "add" ? "+" : "-"} ${rowObj.text}`
                                    )
                              ))
                            ]
                          )
                        }
                        if (blockObj?.type === "content" && blockObj.content?.type === "text") {
                          return m(
                            "",
                            {
                              style: {
                                padding: `${getSize(2)}rem ${getSize(3)}rem`,
                                borderRadius: `${getSize(8)}rem`,
                                background: getColor("gray_3").back,
                                color: getColor("gray_3").front,
                                maxHeight: `${getSize(30)}rem`,
                                overflowY: "auto",
                                whiteSpace: "pre-wrap",
                                wordBreak: "break-word",
                                fontSize: `${getSize(3)}rem`,
                                lineHeight: `${getSize(4)}rem`
                              }
                            },
                            String(blockObj.content.text || "")
                          )
                        }
                        return null
                      }),
                      toolCall.rawInput !== undefined
                        ? m(
                            "",
                            {
                              style: {
                                padding: `${getSize(2)}rem ${getSize(3)}rem`,
                                borderRadius: `${getSize(8)}rem`,
                                background: getColor("gray_3").back,
                                color: getColor("gray_3").front,
                                maxHeight: `${getSize(24)}rem`,
                                overflowY: "auto",
                                whiteSpace: "pre-wrap",
                                wordBreak: "break-all",
                                fontSize: `${getSize(3)}rem`,
                                lineHeight: `${getSize(4)}rem`
                              }
                            },
                            `${trs("ACP工作台/工具/输入参数", {
                              cn: "输入参数",
                              en: "Input"
                            })}:\n${JSON.stringify(toolCall.rawInput, null, 2)}`
                          )
                        : null,
                      toolCall.rawOutput !== undefined
                        ? m(
                            "",
                            {
                              style: {
                                padding: `${getSize(2)}rem ${getSize(3)}rem`,
                                borderRadius: `${getSize(8)}rem`,
                                background: getColor("gray_3").back,
                                color: getColor("gray_3").front,
                                maxHeight: `${getSize(24)}rem`,
                                overflowY: "auto",
                                whiteSpace: "pre-wrap",
                                wordBreak: "break-all",
                                fontSize: `${getSize(3)}rem`,
                                lineHeight: `${getSize(4)}rem`
                              }
                            },
                            `${trs("ACP工作台/工具/输出结果", {
                              cn: "输出结果",
                              en: "Output"
                            })}:\n${typeof toolCall.rawOutput === "string"
                              ? toolCall.rawOutput
                              : JSON.stringify(toolCall.rawOutput, null, 2)}`
                          )
                        : null
                    ]
                  )
                : null,

              m(
                "style",
                {},
                `@keyframes spin { to { transform: rotate(360deg); } }`
              )
            ]
          )
        ]
      )
    }
  }
}
