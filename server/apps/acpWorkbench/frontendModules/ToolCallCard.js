// ACP 工具调用紧凑折叠条组件（采用 pureOwOUI 胶囊与嵌套 Surface 样式）
export default () => {
  const expandedMap = new Map()

  const getStatusMetaObj = (statusStr, trsFn) => {
    if (statusStr === "completed") {
      return {
        color: "green_1",
        label: trsFn("ACP工作台/工具状态/完成", {
          cn: "已完成",
          en: "Done"
        })
      }
    }
    if (statusStr === "failed") {
      return {
        color: "pink_1",
        label: trsFn("ACP工作台/工具状态/失败", {
          cn: "失败",
          en: "Failed"
        })
      }
    }
    if (statusStr === "in_progress") {
      return {
        color: "main",
        label: trsFn("ACP工作台/工具状态/执行中", {
          cn: "执行中",
          en: "Running"
        })
      }
    }
    return {
      color: "yellow_1",
      label: trsFn("ACP工作台/工具状态/等待", {
        cn: "等待中",
        en: "Pending"
      })
    }
  }

  const getKindIconNameStr = (kindStr, nameStr = "") => {
    const lowerNameStr = String(nameStr || "").toLowerCase()
    if (lowerNameStr.includes("patcher") || kindStr === "edit") return "Edit"
    if (lowerNameStr.includes("opener") || kindStr === "read") return "FileText"
    if (lowerNameStr.includes("search") || kindStr === "search") return "Search"
    if (kindStr === "delete") return "Delete"
    if (kindStr === "execute") return "Terminal"
    if (kindStr === "fetch") return "Browser"
    if (kindStr === "think") return "MagicWand"
    return "Code"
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
      const { m, getColor, getSize, iconPark, trs, toolCall, onOpenLocation } = vnode.attrs
      const statusMetaObj = getStatusMetaObj(toolCall.status, trs)
      const statusColorObj = getColor(statusMetaObj.color)
      const pillToneObj = getColor("brown_3")
      const isExpandedBool = Boolean(expandedMap.get(toolCall.toolCallId))
      const contentArr = Array.isArray(toolCall.content) ? toolCall.content : []
      const locationsArr = Array.isArray(toolCall.locations) ? toolCall.locations : []

      return m(
        "",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            gap: `${getSize(1)}rem`,
            alignSelf: "flex-start",
            maxWidth: "94%"
          }
        },
        [
          // 紧凑单行胶囊头（pureOwOUI small 档位）
          m(
            "",
            {
              style: {
                display: "inline-flex",
                alignItems: "center",
                gap: `${getSize(1.5)}rem`,
                flexWrap: "wrap",
                padding: `${getSize(1)}rem ${getSize(2.5)}rem`,
                borderRadius: `${getSize(8)}rem`,
                border: `${getSize(0.25)}rem solid rgba(255, 255, 255, 0.08)`,
                background: pillToneObj.back,
                color: pillToneObj.front,
                cursor: "pointer",
                userSelect: "none"
              },
              onclick: () => {
                expandedMap.set(toolCall.toolCallId, !isExpandedBool)
                m.redraw()
              }
            },
            [
              m(
                "span",
                {
                  style: {
                    fontSize: `${getSize(2.5)}rem`,
                    opacity: 0.6
                  }
                },
                isExpandedBool ? "▼" : "▶"
              ),
              iconPark
                ? m(
                    "span",
                    {
                      style: {
                        display: "inline-flex",
                        alignItems: "center",
                        opacity: 0.85
                      }
                    },
                    m.trust(
                      iconPark.getIcon(getKindIconNameStr(toolCall.kind, toolCall.name), {
                        size: `${getSize(3.5)}rem`,
                        fill: pillToneObj.front
                      })
                    )
                  )
                : null,
              m(
                "span",
                {
                  style: {
                    display: "inline-flex",
                    alignItems: "center",
                    padding: `${getSize(0.5)}rem ${getSize(2)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    background: statusColorObj.back,
                    color: statusColorObj.front,
                    fontSize: `${getSize(3)}rem`,
                    lineHeight: `${getSize(3.5)}rem`,
                    whiteSpace: "nowrap"
                  }
                },
                statusMetaObj.label
              ),
              m(
                "span",
                {
                  style: {
                    fontSize: `${getSize(3)}rem`,
                    lineHeight: `${getSize(4)}rem`,
                    opacity: 0.92,
                    wordBreak: "break-word"
                  }
                },
                toolCall.name
                  ? `${toolCall.name}${toolCall.title && toolCall.title !== toolCall.name ? ` · ${toolCall.title}` : ""}`
                  : (toolCall.title || toolCall.toolCallId)
              ),
              ...locationsArr.map((locObj) => m(
                "button",
                {
                  type: "button",
                  style: {
                    margin: 0,
                    padding: `${getSize(0.5)}rem ${getSize(2)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    border: "none",
                    background: getColor("blue_1").back,
                    color: getColor("blue_1").front,
                    fontSize: `${getSize(3)}rem`,
                    lineHeight: `${getSize(3.5)}rem`,
                    cursor: "pointer"
                  },
                  onclick: (e) => {
                    if (e && typeof e.stopPropagation === "function") {
                      e.stopPropagation()
                    }
                    if (typeof onOpenLocation === "function") {
                      onOpenLocation(locObj.path, locObj.line)
                    }
                  }
                },
                `${String(locObj.path || "").split(/[/\\]/).pop()}${locObj.line ? `:${locObj.line}` : ""}`
              ))
            ]
          ),

          // 展开后的详情浮层（严格遵循圆角套圆角 getSize(1)rem 间距）
          isExpandedBool
            ? m(
                "",
                {
                  style: {
                    padding: `${getSize(1)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    border: `${getSize(0.25)}rem solid rgba(255, 255, 255, 0.06)`,
                    background: getColor("gray_5").back,
                    color: getColor("gray_5").front,
                    display: "flex",
                    flexDirection: "column",
                    gap: `${getSize(1)}rem`
                  }
                },
                [
                  ...contentArr.map((blockObj) => {
                    if (blockObj?.type === "diff") {
                      return m(
                        "",
                        {
                          style: {
                            padding: `${getSize(2.5)}rem ${getSize(3)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            background: getColor("brown_1").back,
                            color: getColor("brown_1").front,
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
                                      margin: `${getSize(0.5)}rem 0`,
                                      padding: `${getSize(0.5)}rem ${getSize(1.5)}rem`,
                                      borderRadius: `${getSize(8)}rem`,
                                      background: rowObj.kind === "add" ? getColor("green_1").back : getColor("pink_1").back,
                                      color: rowObj.kind === "add" ? getColor("green_1").front : getColor("pink_1").front,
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
                            padding: `${getSize(2.5)}rem ${getSize(3)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            background: getColor("brown_1").back,
                            color: getColor("brown_1").front,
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
                            padding: `${getSize(2.5)}rem ${getSize(3)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            background: getColor("brown_1").back,
                            color: getColor("brown_1").front,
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
                            padding: `${getSize(2.5)}rem ${getSize(3)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            background: getColor("brown_1").back,
                            color: getColor("brown_1").front,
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
                        })}:\n${typeof toolCall.rawOutput === "string" ? toolCall.rawOutput : JSON.stringify(toolCall.rawOutput, null, 2)}`
                      )
                    : null
                ]
              )
            : null
        ]
      )
    }
  }
}
