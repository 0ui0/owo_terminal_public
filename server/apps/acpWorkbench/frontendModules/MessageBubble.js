// ACP 消息气泡组件（采用 pureOwOUI 浮层卡片美学 + 严格遵守 owodesign_guide 规范）
const ReasoningBlock = () => {
  let showBool = true
  let scrollThrottleTimer = null
  let isAtBottomBool = true

  return {
    view(vnode) {
      const { m, format, getColor, getSize, iconPark, trs, reasoning, isPreparing } = vnode.attrs
      if (!reasoning) {
        return null
      }

      return m(
        "",
        {
          style: {
            background: getColor("brown_1").back,
            color: getColor("brown_1").front,
            border: `${getSize(0.25)}rem solid rgba(255, 255, 255, 0.06)`,
            borderRadius: `${getSize(8)}rem`,
            padding: `${getSize(2)}rem ${getSize(3)}rem`,
            display: "flex",
            flexDirection: "column",
            gap: `${getSize(1.5)}rem`,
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
                justifyContent: "space-between",
                gap: `${getSize(2)}rem`,
                cursor: "pointer",
                userSelect: "none"
              },
              onclick: () => {
                showBool = !showBool
                m.redraw()
              }
            },
            [
              m(
                "span",
                {
                  style: {
                    fontSize: `${getSize(3)}rem`,
                    lineHeight: `${getSize(4)}rem`,
                    opacity: 0.85
                  }
                },
                trs("ACP工作台/思考/深度思考", {
                  cn: "深度思考",
                  en: "Deep Thinking"
                })
              ),
              m(
                "span",
                {
                  style: {
                    display: "inline-flex",
                    alignItems: "center",
                    opacity: 0.72
                  }
                },
                iconPark
                  ? m.trust(
                      iconPark.getIcon(showBool ? "Up" : "Down", {
                        fill: getColor("brown_1").front,
                        size: `${getSize(3)}rem`
                      })
                    )
                  : (showBool ? "▲" : "▼")
              )
            ]
          ),
          m(
            "",
            {
              style: {
                fontSize: `${getSize(3)}rem`,
                lineHeight: `${getSize(4.5)}rem`,
                maxHeight: showBool ? `${getSize(32)}rem` : `${getSize(4.5)}rem`,
                overflowY: showBool ? "auto" : "hidden",
                overflowX: "hidden",
                whiteSpace: showBool ? "normal" : "nowrap",
                textOverflow: showBool ? "clip" : "ellipsis",
                wordBreak: "break-word",
                opacity: 0.88
              },
              onscroll: (e) => {
                const dom = e.target
                isAtBottomBool = dom.scrollHeight <= dom.clientHeight
                  ? true
                  : dom.scrollHeight - dom.scrollTop - dom.clientHeight <= 30
              },
              onupdate: ({ dom }) => {
                if (isPreparing && showBool && !scrollThrottleTimer) {
                  scrollThrottleTimer = setTimeout(() => {
                    scrollThrottleTimer = null
                    if (isAtBottomBool) {
                      dom.scrollTop = dom.scrollHeight
                    }
                  }, 200)
                }
              }
            },
            showBool
              ? m(
                  "",
                  {},
                  typeof format === "function"
                    ? m.trust(format(String(reasoning), "markdown", { noCache: Boolean(isPreparing), isThinking: Boolean(isPreparing) }))
                    : String(reasoning)
                )
              : String(reasoning).replace(/\s+/g, " ").slice(0, 200)
          )
        ]
      )
    }
  }
}

export default () => {
  let showRawBool = false

  const formatTokenMetaVnode = ({ m, getSize, trs, usageObj }) => {
    if (!usageObj || typeof usageObj !== "object") {
      return null
    }
    const promptNum = Number(usageObj.promptTokens || 0)
    const cachedNum = Number(usageObj.cachedTokens || 0)
    const compNum = Number(usageObj.completionTokens || 0)
    const totalNum = Number(usageObj.totalTokens || 0)
    const ctxUsedNum = Number(usageObj.contextUsed || 0)
    const ctxSizeNum = Number(usageObj.contextSize || 0)

    if (totalNum > 0) {
      const hitRateNum = promptNum > 0 ? Math.min(100, Math.max(0, (cachedNum / promptNum) * 100)) : 0
      const circumNum = 2 * Math.PI * 10
      const dashOffsetNum = circumNum * (1 - hitRateNum / 100)
      return m(
        "",
        {
          style: {
            display: "inline-flex",
            alignItems: "center",
            flexWrap: "wrap",
            gap: `${getSize(1.5)}rem`
          }
        },
        [
          m(
            "span",
            {},
            `${trs("chatItem/输入", { cn: "输入", en: "in" })}:${promptNum} · `
              + `${trs("chatItem/缓存", { cn: "缓存", en: "cache" })}:${cachedNum} · `
              + `${trs("chatItem/输出", { cn: "输出", en: "out" })}:${compNum} · `
              + `${trs("chatItem/实际消耗", { cn: "实耗", en: "actual" })}:${Math.max(0, totalNum - cachedNum)}`
          ),
          m(
            "span",
            {
              style: {
                display: "inline-flex",
                alignItems: "center",
                gap: `${getSize(0.75)}rem`
              }
            },
            [
              m.trust(
                `<svg width="${getSize(3)}rem" height="${getSize(3)}rem" viewBox="0 0 24 24" style="display:block;overflow:visible">`
                  + `<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-opacity="0.18" stroke-width="4"/>`
                  + `<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-opacity="0.78" stroke-width="4" stroke-linecap="round" stroke-dasharray="${circumNum}" stroke-dashoffset="${dashOffsetNum}" transform="rotate(-90 12 12)"/>`
                  + `</svg>`
              ),
              m("span", {}, `${Math.floor(hitRateNum * 10) / 10}%`)
            ]
          )
        ]
      )
    }

    if (ctxUsedNum > 0) {
      const pctNum = ctxSizeNum > 0 ? Math.min(100, Math.round((ctxUsedNum / ctxSizeNum) * 1000) / 10) : 0
      return m(
        "span",
        {},
        ctxSizeNum > 0
          ? `${trs("ACP工作台/用量/上下文", { cn: "上下文", en: "Context" })} ${ctxUsedNum.toLocaleString()}/${ctxSizeNum.toLocaleString()} (${pctNum}%)`
          : `${trs("ACP工作台/用量/上下文", { cn: "上下文", en: "Context" })} ${ctxUsedNum.toLocaleString()} tok`
      )
    }

    return null
  }

  return {
    view(vnode) {
      const {
        m,
        Notice,
        format,
        getColor,
        getSize,
        iconPark,
        trs,
        message,
        agentName,
        isPreparing,
        onQuoteText
      } = vnode.attrs

      const isUserBool = message.role === "user"
      const cardPaletteObj = isUserBool ? getColor("brown_4") : getColor("gray_5")
      const borderColStr = isPreparing
        ? getColor("yellow_1").back
        : (isUserBool ? "rgba(255, 255, 255, 0.08)" : "rgba(255, 255, 255, 0.06)")

      return m(
        "",
        {
          onpointerup: (e) => {
            const dom = e.currentTarget
            setTimeout(() => {
              const sel = window.getSelection()
              if (!sel || sel.isCollapsed || !sel.rangeCount) {
                return
              }
              const range = sel.getRangeAt(0)
              if (!dom.contains(range.commonAncestorContainer)) {
                return
              }
              const selectedStr = sel.toString()
              if (!selectedStr.trim()) {
                return
              }
              Notice.closeTab("acpSelMenu")
              const rectObj = range.getBoundingClientRect()
              Notice.launch({
                sign: "acpSelMenu",
                tip: trs("ACP工作台/选中/操作", {
                  cn: "引用",
                  en: "Quote"
                }),
                width: 0,
                hideBtn: 1,
                useMinus: false,
                isMini: true,
                closeOnClickOutside: true,
                win: {
                  x: rectObj.left,
                  y: rectObj.bottom + 8
                },
                content: {
                  view: () => m(
                    "",
                    {
                      style: {
                        display: "flex",
                        flexDirection: "row",
                        alignItems: "center",
                        padding: `${getSize(1)}rem`,
                        gap: `${getSize(1)}rem`
                      }
                    },
                    [
                      m(
                        "button",
                        {
                          type: "button",
                          style: {
                            margin: 0,
                            padding: `${getSize(1)}rem ${getSize(2.5)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            border: "none",
                            background: getColor("gray_2").back,
                            color: getColor("gray_2").front,
                            fontSize: `${getSize(3)}rem`,
                            lineHeight: `${getSize(4)}rem`,
                            cursor: "pointer"
                          },
                          onclick: async () => {
                            try {
                              await navigator.clipboard.writeText(selectedStr)
                            } catch (err) {
                              console.error("[acpWorkbench/MessageBubble] 复制失败:", err)
                            }
                            Notice.closeTab("acpSelMenu")
                          }
                        },
                        trs("ACP工作台/选中/复制", {
                          cn: "复制",
                          en: "Copy"
                        })
                      ),
                      m(
                        "button",
                        {
                          type: "button",
                          style: {
                            margin: 0,
                            padding: `${getSize(1)}rem ${getSize(2.5)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            border: "none",
                            background: getColor("main").back,
                            color: getColor("main").front,
                            fontSize: `${getSize(3)}rem`,
                            lineHeight: `${getSize(4)}rem`,
                            cursor: "pointer"
                          },
                          onclick: () => {
                            if (typeof onQuoteText === "function") {
                              onQuoteText(selectedStr)
                            }
                            Notice.closeTab("acpSelMenu")
                          }
                        },
                        trs("ACP工作台/选中/引用", {
                          cn: "引用",
                          en: "Quote"
                        })
                      )
                    ]
                  )
                }
              })
            }, 200)
          },
          style: {
            display: "flex",
            justifyContent: isUserBool ? "flex-end" : "flex-start",
            width: "100%"
          }
        },
        [
          m(
            "",
            {
              style: {
                maxWidth: isUserBool ? "80%" : "94%",
                minWidth: isUserBool ? "auto" : `${getSize(48)}rem`,
                padding: `${getSize(3)}rem`,
                borderRadius: `${getSize(8)}rem`,
                border: `${getSize(0.25)}rem solid ${borderColStr}`,
                background: cardPaletteObj.back,
                color: cardPaletteObj.front,
                boxShadow: `0 ${getSize(0.5)}rem ${getSize(2)}rem rgba(0, 0, 0, 0.12)`,
                display: "flex",
                flexDirection: "column",
                gap: `${getSize(2)}rem`,
                boxSizing: "border-box"
              }
            },
            [
              // 顶部角色名与状态
              m(
                "",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: `${getSize(2)}rem`,
                    fontSize: `${getSize(3)}rem`,
                    lineHeight: `${getSize(4)}rem`,
                    opacity: 0.72
                  }
                },
                [
                  m(
                    "span",
                    {},
                    isUserBool
                      ? trs("ACP工作台/角色/用户", {
                          cn: "你",
                          en: "You"
                        })
                      : (isPreparing
                          ? `${agentName || "Agent"} · ${trs("ACP工作台/状态/生成中", {
                              cn: "正在响应...",
                              en: "Responding..."
                            })}`
                          : (agentName || "Agent"))
                  ),
                  !isPreparing && message.createdAt
                    ? m(
                        "span",
                        {
                          style: {
                            opacity: 0.75
                          }
                        },
                        new Date(message.createdAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit"
                        })
                      )
                    : null
                ]
              ),

              // 深度思考块
              message.thought
                ? m(ReasoningBlock, {
                    m,
                    format,
                    getColor,
                    getSize,
                    iconPark,
                    trs,
                    reasoning: message.thought,
                    isPreparing: Boolean(isPreparing)
                  })
                : null,

              // 正文内容
              message.content
                ? m(
                    "",
                    {
                      style: {
                        fontSize: `${getSize(3.5)}rem`,
                        lineHeight: `${getSize(5.5)}rem`,
                        wordBreak: "break-word",
                        overflowWrap: "anywhere",
                        maxHeight: isUserBool ? `${getSize(52)}rem` : "none",
                        overflowY: isUserBool ? "auto" : "visible"
                      }
                    },
                    isUserBool
                      ? m(
                          "",
                          {
                            style: {
                              whiteSpace: "pre-wrap"
                            }
                          },
                          message.content
                        )
                      : m(
                          "",
                          {},
                          typeof format === "function"
                            ? m.trust(format(String(message.content), "markdown", { noCache: Boolean(isPreparing), isThinking: Boolean(isPreparing) }))
                            : String(message.content)
                        )
                  )
                : null,

              // [raw] 原始数据检视
              showRawBool
                ? m(
                    "",
                    {
                      style: {
                        padding: `${getSize(2.5)}rem ${getSize(3)}rem`,
                        borderRadius: `${getSize(8)}rem`,
                        background: getColor("brown_1").back,
                        color: getColor("brown_1").front,
                        maxHeight: `${getSize(46)}rem`,
                        overflow: "auto",
                        whiteSpace: "pre-wrap",
                        wordBreak: "break-all",
                        fontSize: `${getSize(3)}rem`,
                        lineHeight: `${getSize(4)}rem`
                      }
                    },
                    JSON.stringify(message, null, 2).slice(0, 10000)
                  )
                : null,

              // 底部元信息与操作栏（合并为一行轻量底栏）
              !isPreparing
                ? m(
                    "",
                    {
                      style: {
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: `${getSize(2)}rem`,
                        paddingTop: `${getSize(1)}rem`,
                        borderTop: `${getSize(0.25)}rem solid rgba(255, 255, 255, 0.06)`,
                        fontSize: `${getSize(3)}rem`,
                        lineHeight: `${getSize(4)}rem`
                      }
                    },
                    [
                      m(
                        "",
                        {
                          style: {
                            display: "flex",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: `${getSize(2)}rem`,
                            opacity: 0.68
                          }
                        },
                        [
                          m(
                            "span",
                            {
                              style: {
                                cursor: "pointer",
                                userSelect: "none"
                              },
                              onclick: () => {
                                showRawBool = !showRawBool
                                m.redraw()
                              }
                            },
                            "[raw]"
                          ),
                          formatTokenMetaVnode({
                            m,
                            getSize,
                            trs,
                            usageObj: message.usage
                          })
                        ]
                      ),
                      m(
                        "",
                        {
                          style: {
                            display: "inline-flex",
                            alignItems: "center",
                            gap: `${getSize(1)}rem`,
                            marginLeft: "auto"
                          }
                        },
                        [
                          m(
                            "button",
                            {
                              type: "button",
                              title: trs("ACP工作台/消息/复制全文", {
                                cn: "复制全文",
                                en: "Copy"
                              }),
                              style: {
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                width: `${getSize(6.5)}rem`,
                                height: `${getSize(6.5)}rem`,
                                margin: 0,
                                padding: 0,
                                border: `${getSize(0.25)}rem solid rgba(255, 255, 255, 0.1)`,
                                borderRadius: "50%",
                                background: "transparent",
                                color: cardPaletteObj.front,
                                cursor: "pointer",
                                opacity: 0.78
                              },
                              onclick: async () => {
                                try {
                                  await navigator.clipboard.writeText(String(message.content || ""))
                                  Notice.launch({
                                    msg: trs("ACP工作台/消息/已复制", {
                                      cn: "已复制消息内容",
                                      en: "Copied message"
                                    })
                                  })
                                } catch (err) {
                                  console.error("[acpWorkbench/MessageBubble] 复制全文失败:", err)
                                }
                              }
                            },
                            iconPark
                              ? m.trust(
                                  iconPark.getIcon("Copy", {
                                    size: `${getSize(3.5)}rem`,
                                    fill: cardPaletteObj.front
                                  })
                                )
                              : trs("ACP工作台/选中/复制", {
                                  cn: "复",
                                  en: "C"
                                })
                          ),
                          m(
                            "button",
                            {
                              type: "button",
                              title: trs("ACP工作台/消息/引用到输入框", {
                                cn: "引用到输入框",
                                en: "Quote to input"
                              }),
                              style: {
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                width: `${getSize(6.5)}rem`,
                                height: `${getSize(6.5)}rem`,
                                margin: 0,
                                padding: 0,
                                border: `${getSize(0.25)}rem solid rgba(255, 255, 255, 0.1)`,
                                borderRadius: "50%",
                                background: "transparent",
                                color: cardPaletteObj.front,
                                cursor: "pointer",
                                opacity: 0.78
                              },
                              onclick: () => {
                                if (typeof onQuoteText === "function") {
                                  onQuoteText(String(message.content || "").slice(0, 300))
                                }
                              }
                            },
                            iconPark
                              ? m.trust(
                                  iconPark.getIcon("Quote", {
                                    size: `${getSize(3.5)}rem`,
                                    fill: cardPaletteObj.front
                                  })
                                )
                              : trs("ACP工作台/选中/引用", {
                                  cn: "引",
                                  en: "Q"
                                })
                          )
                        ]
                      )
                    ]
                  )
                : null
            ]
          )
        ]
      )
    }
  }
}
