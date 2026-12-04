// 深度思考折叠块（1:1 复刻主系统 ChatItem.js 的 ReasoningBlock）
const ReasoningBlock = () => {
  let showBool = true
  let scrollThrottleTimerNum = 0
  let isAtBottomBool = true

  return {
    onremove() {
      if (scrollThrottleTimerNum) {
        clearTimeout(scrollThrottleTimerNum)
        scrollThrottleTimerNum = 0
      }
    },
    view(vnode) {
      const { m, format, getColor, getSize, iconPark, trs, reasoning, isPreparing } = vnode.attrs
      if (!reasoning) {
        return null
      }

      return m(
        "",
        {
          style: {
            marginTop: `${getSize(3)}rem`,
            marginBottom: `${getSize(3)}rem`,
            background: `${getColor("gray_9").back}26`,
            borderRadius: `${getSize(8)}rem`,
            borderLeft: `${getSize(0.5)}rem solid ${getColor("gray_8").front}1a`,
            color: getColor("gray_4").front,
            maxWidth: `${getSize(175)}rem`,
            overflowX: "hidden",
            position: "relative"
          }
        },
        [
          m(
            "",
            {
              style: {
                cursor: "pointer",
                margin: `${getSize(3)}rem ${getSize(3)}rem ${getSize(0)}rem`
              },
              onclick: () => {
                showBool = !showBool
                m.redraw()
              }
            },
            [
              m(
                "span",
                {},
                trs("聊天/回复/深度思考", {
                  cn: "深度思考",
                  en: "Deep Thinking"
                })
              ),
              m(
                "span",
                {
                  style: {
                    position: "absolute",
                    right: `${getSize(2)}rem`,
                    top: `${getSize(2)}rem`,
                    cursor: "pointer",
                    zIndex: 5
                  },
                  onclick: (e) => {
                    e.stopPropagation()
                    showBool = !showBool
                    m.redraw()
                  }
                },
                [
                  iconPark
                    ? m.trust(
                        iconPark.getIcon(showBool ? "Up" : "Down", {
                          fill: getColor("gray_4").front,
                          size: `${getSize(3)}rem`
                        })
                      )
                    : null
                ]
              ),
              m(
                "",
                {
                  style: {
                    overflow: "hidden",
                    margin: `${getSize(2)}rem ${getSize(3)}rem ${getSize(3)}rem`
                  }
                },
                [
                  m(
                    "",
                    {
                      style: {
                        float: showBool ? "none" : "right",
                        whiteSpace: showBool ? "normal" : "nowrap",
                        fontSize: `${getSize(4)}rem`,
                        maxHeight: `${getSize(25)}rem`,
                        overflowY: "auto"
                      },
                      onscroll: (e) => {
                        const dom = e.target
                        isAtBottomBool = dom.scrollHeight <= dom.clientHeight
                          ? true
                          : dom.scrollHeight - dom.scrollTop - dom.clientHeight <= 30
                      },
                      onupdate: ({ dom }) => {
                        if (isPreparing && !scrollThrottleTimerNum) {
                          scrollThrottleTimerNum = setTimeout(() => {
                            scrollThrottleTimerNum = 0
                            if (isAtBottomBool) {
                              dom.scrollTop = dom.scrollHeight
                            }
                          }, 200)
                        }
                      }
                    },
                    [
                      showBool
                        ? m(
                            ".article",
                            {},
                            m.trust(
                              format(String(reasoning), "markdown", {
                                noCache: Boolean(isPreparing),
                                isThinking: Boolean(isPreparing)
                              })
                            )
                          )
                        : m(
                            ".article",
                            {},
                            String(reasoning).length > 20000
                              ? `...${String(reasoning).slice(-20000)}`
                              : String(reasoning)
                          )
                    ]
                  )
                ]
              ),
              m("", {
                style: {
                  clear: "both"
                }
              }),
              showBool
                ? m(
                    "span",
                    {
                      style: {
                        position: "absolute",
                        right: `${getSize(2)}rem`,
                        bottom: `${getSize(2)}rem`,
                        cursor: "pointer",
                        zIndex: 5
                      },
                      onclick: (e) => {
                        e.stopPropagation()
                        showBool = !showBool
                        m.redraw()
                      }
                    },
                    [
                      iconPark
                        ? m.trust(
                            iconPark.getIcon(showBool ? "Down" : "Up", {
                              fill: getColor("gray_4").front,
                              size: `${getSize(3)}rem`
                            })
                          )
                        : null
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

// ACP 消息气泡组件（完整 1:1 复刻主系统 www/src/view/chat/ChatItem.js 层级、头像、彩雾背景、元信息与交互）
export default () => {
  let showMindBool = true
  let showRawBool = false
  let contentScrollTimerNum = 0
  let isContentAtBottomBool = true

  return {
    onremove() {
      if (contentScrollTimerNum) {
        clearTimeout(contentScrollTimerNum)
        contentScrollTimerNum = 0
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
        format,
        getColor,
        getSize,
        iconPark,
        settingData,
        trs,
        message,
        agentName,
        isPreparing,
        onQuoteText
      } = vnode.attrs

      const isUserBool = message.role === "user"
      const groupStr = isPreparing ? "preparing" : (isUserBool ? "user" : "agent")
      const selMenuSignStr = `acpSelMenu_${appId}`
      const usageObj = message.usage && typeof message.usage === "object" ? message.usage : {}
      const promptTokensNum = Number(usageObj.promptTokens || 0)
      const cachedTokensNum = Number(usageObj.cachedTokens || 0)
      const completionTokensNum = Number(usageObj.completionTokens || 0)
      const totalTokensNum = Number(usageObj.totalTokens || 0)
      const contextUsedNum = Number(usageObj.contextUsed || 0)
      const contextSizeNum = Number(usageObj.contextSize || 0)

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
              Notice.closeTab(selMenuSignStr)
              const rectObj = range.getBoundingClientRect()
              Notice.launch({
                sign: selMenuSignStr,
                tip: trs("聊天界面/词汇/引用", {
                  cn: "引用",
                  en: "Quote"
                }),
                width: 0,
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
                        justifyContent: "center",
                        padding: `${getSize(1)}rem`,
                        gap: `${getSize(1)}rem`
                      }
                    },
                    [
                      m(
                        Tag,
                        {
                          isBtn: true,
                          color: "gray_2",
                          styleExt: {
                            margin: `${getSize(0)}rem`
                          },
                          onclick: async () => {
                            try {
                              await navigator.clipboard.writeText(selectedStr)
                            } catch (err) {
                              console.error("[acpWorkbench/AcpChatItem] 复制选中文本失败:", err)
                              Notice.launch({
                                msg: `${trs("聊天界面/提示/复制失败", {
                                  cn: "复制失败: ",
                                  en: "Copy failed: "
                                })}${err.message}`,
                                type: "error"
                              })
                            }
                            Notice.closeTab(selMenuSignStr)
                          }
                        },
                        trs("聊天界面/词汇/复制", {
                          cn: "复制",
                          en: "Copy"
                        })
                      ),
                      m(
                        Tag,
                        {
                          isBtn: true,
                          color: "blue_1",
                          styleExt: {
                            margin: `${getSize(0)}rem`
                          },
                          onclick: () => {
                            if (typeof onQuoteText === "function") {
                              onQuoteText(selectedStr, "")
                            }
                            Notice.closeTab(selMenuSignStr)
                          }
                        },
                        trs("聊天界面/词汇/引用按钮", {
                          cn: "引用",
                          en: "Quote"
                        })
                      ),
                      m(
                        Tag,
                        {
                          isBtn: true,
                          color: "pink_1",
                          styleExt: {
                            margin: `${getSize(0)}rem`
                          },
                          onclick: () => {
                            Notice.closeTab(selMenuSignStr)
                            let inputCommentStr = ""
                            Notice.launch({
                              sign: `acp_quote_comment_${appId}_${Date.now()}`,
                              tip: trs("聊天界面/词汇/批注引用", {
                                cn: "添加批注",
                                en: "Add Note"
                              }),
                              useMinus: false,
                              content: {
                                view: () => [
                                  m(
                                    Box,
                                    {
                                      isBlock: true,
                                      color: "brown_3",
                                      style: {
                                        margin: `${getSize(1)}rem ${getSize(1)}rem ${getSize(0.5)}rem ${getSize(1)}rem`,
                                        padding: `${getSize(3)}rem`,
                                        maxHeight: `${getSize(38)}rem`,
                                        overflowY: "auto"
                                      }
                                    },
                                    [
                                      m(".article", {}, m.trust(format(selectedStr, "markdown", {})))
                                    ]
                                  ),
                                  m(
                                    Box,
                                    {
                                      tagName: "textarea",
                                      isBlock: true,
                                      noValue: true,
                                      color: "gray_3",
                                      style: {
                                        margin: `${getSize(0.5)}rem ${getSize(1)}rem ${getSize(1)}rem ${getSize(1)}rem`,
                                        padding: `${getSize(3)}rem`,
                                        minHeight: `${getSize(20)}rem`,
                                        resize: "none",
                                        outline: "none"
                                      },
                                      ext: {
                                        placeholder: trs("聊天界面/词汇/批注占位符", {
                                          cn: "输入批注内容...",
                                          en: "Enter note..."
                                        }),
                                        rows: 4
                                      },
                                      oninput: (_dom, ev) => {
                                        inputCommentStr = ev.target.value
                                      }
                                    }
                                  )
                                ]
                              },
                              confirm: () => {
                                if (typeof onQuoteText === "function") {
                                  onQuoteText(selectedStr, inputCommentStr)
                                }
                              }
                            })
                          }
                        },
                        trs("聊天界面/词汇/批注引用按钮", {
                          cn: "批注引用",
                          en: "Note Quote"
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
            flexDirection: "column",
            alignItems: "flex-start",
            width: "100%"
          }
        },
        [
          m(
            "",
            {
              style: {
                display: "flex",
                justifyContent: isUserBool ? "flex-end" : "flex-start",
                flexDirection: isUserBool ? "row-reverse" : "row",
                marginLeft: isUserBool ? "auto" : "none",
                maxWidth: "100%"
              }
            },
            [
              // 1:1 复用主系统头像组件
              m(Avatar, {
                chat: {
                  group: groupStr,
                  ask: {
                    content: {
                      placeFace: "smile"
                    }
                  }
                }
              }),

              // 1:1 复刻主系统消息气泡容器
              m(
                "",
                {
                  style: {
                    borderRadius: isUserBool
                      ? `${getSize(8)}rem ${getSize(1)}rem ${getSize(1)}rem ${getSize(8)}rem`
                      : `${getSize(1)}rem ${getSize(8)}rem ${getSize(8)}rem ${getSize(1)}rem`,
                    margin: `${getSize(3)}rem`,
                    padding: `${getSize(3)}rem`,
                    boxSizing: "border-box",
                    alignSelf: isUserBool ? "flex-end" : "unset",
                    color: `${getColor("gray_8").front}55`,
                    zIndex: 1,
                    position: "relative",
                    maxWidth: window.Mob
                      ? `calc(100% - ${getSize(13)}rem)`
                      : `calc(100% - ${getSize(23)}rem)`,
                    overflow: "auto"
                  }
                },
                [
                  // 气泡底层 Smoothstep 彩雾背景
                  m(FogBg, {
                    side: isUserBool ? "right" : "left",
                    borderColor: isUserBool
                      ? getColor("我方气泡高亮边框色")
                      : (isPreparing
                          ? getColor("思考中气泡高亮边框色")
                          : getColor("对方气泡高亮边框色")),
                    background: isUserBool
                      ? getBlurBg("我方气泡高亮边框色", "我方气泡背景色")
                      : (isPreparing
                          ? getBlurBg("思考中气泡高亮边框色", "思考中气泡背景色")
                          : getBlurBg("对方气泡高亮边框色", "对方气泡背景色"))
                  }),

                  // 顶部用户名 + 非流式深度思考块
                  m(
                    "",
                    {},
                    [
                      m(
                        "span",
                        {
                          style: {
                            marginBottom: `${getSize(3)}rem`,
                            color: getColor("main").back
                          }
                        },
                        isUserBool
                          ? trs("ACP工作台/角色/用户", {
                              cn: "你",
                              en: "You"
                            })
                          : (agentName || "Agent")
                      ),
                      !isPreparing && message.thought
                        ? m(ReasoningBlock, {
                            m,
                            format,
                            getColor,
                            getSize,
                            iconPark,
                            trs,
                            reasoning: message.thought,
                            isPreparing: false
                          })
                        : null
                    ]
                  ),

                  // 正文区域（1:1 复刻 .article 容器及 preparing 流式态）
                  m(
                    "",
                    {
                      class: "article",
                      style: {
                        flex: 1,
                        marginBottom: `${getSize(1)}rem`,
                        overflowWrap: "anywhere",
                        wordBreak: "break-all",
                        whiteSpace: "normal",
                        boxSizing: "border-box",
                        maxHeight: isUserBool ? `${getSize(50)}rem` : "unset",
                        overflow: "auto"
                      }
                    },
                    [
                      isPreparing
                        ? m(
                            "",
                            {
                              style: {
                                overflow: "hidden",
                                maxWidth: `${getSize(200)}rem`
                              }
                            },
                            [
                              m(ReasoningBlock, {
                                m,
                                format,
                                getColor,
                                getSize,
                                iconPark,
                                trs,
                                reasoning: message.thought,
                                isPreparing: true
                              }),
                              m(
                                "",
                                {},
                                [
                                  trs("聊天/状态/思考中", {
                                    cn: "思考中...",
                                    en: "Thinking..."
                                  }),
                                  message.content && message.content.length > 0
                                    ? m(
                                        "a",
                                        {
                                          style: {
                                            cursor: "pointer",
                                            color: getColor("main").front,
                                            marginLeft: `${getSize(1)}rem`
                                          },
                                          onclick: () => {
                                            showMindBool = !showMindBool
                                            m.redraw()
                                          }
                                        },
                                        `[${showMindBool
                                          ? trs("通用/折叠", {
                                              cn: "折叠",
                                              en: "Collapse"
                                            })
                                          : trs("通用/展开", {
                                              cn: "展开",
                                              en: "Expand"
                                            })}]`
                                      )
                                    : null
                                ]
                              ),
                              m(
                                "",
                                {
                                  style: {
                                    float: showMindBool ? "unset" : "right",
                                    whiteSpace: showMindBool ? "normal" : "nowrap",
                                    fontSize: `${getSize(2)}rem`,
                                    maxHeight: `${getSize(50)}rem`,
                                    overflow: "auto"
                                  },
                                  onscroll: (e) => {
                                    const dom = e.target
                                    isContentAtBottomBool = dom.scrollHeight <= dom.clientHeight
                                      ? true
                                      : dom.scrollHeight - dom.scrollTop - dom.clientHeight <= 30
                                  },
                                  onupdate: ({ dom }) => {
                                    if (!contentScrollTimerNum) {
                                      contentScrollTimerNum = setTimeout(() => {
                                        contentScrollTimerNum = 0
                                        if (isContentAtBottomBool) {
                                          dom.scrollTop = dom.scrollHeight
                                        }
                                      }, 200)
                                    }
                                  }
                                },
                                [
                                  showMindBool
                                    ? m.trust(
                                        format(String(message.content || ""), "markdown", {
                                          noCache: true,
                                          isThinking: true
                                        })
                                      )
                                    : (String(message.content || "").length > 20000
                                        ? `...${String(message.content || "").slice(-20000)}`
                                        : String(message.content || ""))
                                ]
                              ),
                              m("", {
                                style: {
                                  clear: "both"
                                }
                              })
                            ]
                          )
                        : m(
                            "",
                            {
                              oncreate: ({ dom }) => {
                                dom.addEventListener("owo-open-editor", async (ev) => {
                                  ev.stopPropagation()
                                  try {
                                    let textToOpenStr = String(message.content || "")
                                    if (ev.detail && window.__owoFormatCache && window.__owoFormatCache.has(ev.detail)) {
                                      textToOpenStr = window.__owoFormatCache.get(ev.detail)
                                    }
                                    await settingData.fnCall("appLaunch", [
                                      "editor",
                                      {
                                        data: {
                                          content: textToOpenStr,
                                          readOnly: true
                                        }
                                      }
                                    ])
                                  } catch (err) {
                                    console.error("[acpWorkbench/AcpChatItem] 打开只读编辑器失败:", err)
                                  }
                                })
                              }
                            },
                            m.trust(format(String(message.content || ""), "markdown", {}))
                          )
                    ]
                  ),

                  // [raw] 展开区 + 时间戳 + Token/缓存命中率环形图（1:1 复刻主系统元信息区）
                  !isPreparing
                    ? m(
                        "",
                        {},
                        [
                          showRawBool
                            ? m(
                                Box,
                                {
                                  tagName: "pre",
                                  isBlock: true,
                                  style: {
                                    borderRadius: `${getSize(2)}rem`,
                                    margin: `${getSize(3)}rem ${getSize(0)}rem`,
                                    overflow: "auto",
                                    maxHeight: `${getSize(75)}rem`
                                  }
                                },
                                JSON.stringify(message, null, "\t").length > 10000
                                  ? `${JSON.stringify(message, null, "\t").slice(0, 10000)}\n\n... (Raw JSON too large, truncated for performance)`
                                  : JSON.stringify(message, null, "\t")
                              )
                            : null,
                          m(
                            "",
                            {
                              style: {
                                fontSize: `${getSize(2)}rem`,
                                color: getColor("brown_1").front
                              }
                            },
                            [
                              m(
                                "a",
                                {
                                  style: {
                                    cursor: "pointer",
                                    fontSize: `${getSize(2)}rem`,
                                    color: getColor("pink_2").back,
                                    marginRight: `${getSize(1)}rem`
                                  },
                                  onclick: (e) => {
                                    e.preventDefault()
                                    showRawBool = !showRawBool
                                    m.redraw()
                                  }
                                },
                                "[raw]"
                              ),
                              message.id !== undefined ? `#${message.id}` : "",
                              m("br"),
                              message.createdAt ? new Date(message.createdAt).toISOString() : "",
                              totalTokensNum > 0
                                ? [
                                    m("br"),
                                    `${trs("chatItem/token消耗", {
                                      cn: "token消耗",
                                      en: "token consumption"
                                    })} ${trs("chatItem/输入", {
                                      cn: "输入",
                                      en: "input"
                                    })}:${promptTokensNum} ${trs("chatItem/缓存", {
                                      cn: "缓存",
                                      en: "cached"
                                    })}:${cachedTokensNum} ${trs("chatItem/输出", {
                                      cn: "输出",
                                      en: "output"
                                    })}:${completionTokensNum} ${trs("chatItem/合计", {
                                      cn: "合计",
                                      en: "total"
                                    })}:${totalTokensNum} `,
                                    m(
                                      "span",
                                      {
                                        style: {
                                          color: getColor("pink_1").back,
                                          fontSize: `${getSize(2)}rem`
                                        }
                                      },
                                      `${trs("chatItem/实际消耗", {
                                        cn: "实际消耗",
                                        en: "actual cost"
                                      })}:${Math.max(0, totalTokensNum - cachedTokensNum)}`
                                    ),
                                    (() => {
                                      const hitRateNum = promptTokensNum > 0
                                        ? Math.min(100, Math.max(0, (cachedTokensNum / promptTokensNum) * 100))
                                        : 0
                                      return m(
                                        "span",
                                        {
                                          style: {
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: `${getSize(0.5)}rem`,
                                            marginLeft: `${getSize(2)}rem`,
                                            verticalAlign: "middle"
                                          }
                                        },
                                        [
                                          m(
                                            "span",
                                            {
                                              style: {
                                                opacity: 0.62
                                              }
                                            },
                                            trs("chatItem/缓存命中率标签", {
                                              cn: "缓存命中率：",
                                              en: "cache hit rate: "
                                            })
                                          ),
                                          m.trust(
                                            `<svg width="${getSize(3)}rem" height="${getSize(3)}rem" viewBox="0 0 24 24" style="display:block;overflow:visible">`
                                              + `<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-opacity="0.14" stroke-width="4"/>`
                                              + `<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-opacity="0.62" stroke-width="4" stroke-linecap="round" stroke-dasharray="${2 * Math.PI * 10}" stroke-dashoffset="${2 * Math.PI * 10 * (1 - hitRateNum / 100)}" transform="rotate(-90 12 12)"/>`
                                              + `</svg>`
                                          ),
                                          m(
                                            "span",
                                            {
                                              style: {
                                                fontSize: `${getSize(2.5)}rem`,
                                                lineHeight: `${getSize(3)}rem`,
                                                opacity: 0.62
                                              }
                                            },
                                            `${Math.floor(hitRateNum * 10) / 10}%`
                                          )
                                        ]
                                      )
                                    })()
                                  ]
                                : (contextUsedNum > 0
                                    ? [
                                        m("br"),
                                        contextSizeNum > 0
                                          ? `${trs("ACP工作台/用量/上下文", {
                                              cn: "上下文",
                                              en: "Context"
                                            })}: ${contextUsedNum.toLocaleString()}/${contextSizeNum.toLocaleString()} (${Math.min(100, Math.round((contextUsedNum / contextSizeNum) * 1000) / 10)}%)`
                                          : `${trs("ACP工作台/用量/上下文", {
                                              cn: "上下文",
                                              en: "Context"
                                            })}: ${contextUsedNum.toLocaleString()} tok`
                                      ]
                                    : null)
                            ]
                          )
                        ]
                      )
                    : null,

                  // 底部操作栏（1:1 复刻圆形 IconTag 排布，仅保留 ACP 支持的复制与引用）
                  !isPreparing
                    ? m(
                        "",
                        {
                          style: {
                            marginTop: "auto",
                            paddingTop: `${getSize(3)}rem`,
                            width: "max-content",
                            maxWidth: "100%",
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: `${getSize(1)}rem`
                          }
                        },
                        [
                          m(iconTag, {
                            iconName: "Copy",
                            bgColor: getColor("gray_2").back,
                            fgColor: getColor("gray_2").front,
                            styleExt: {
                              margin: `${getSize(0)}rem`,
                              marginLeft: `${getSize(0)}rem`,
                              marginRight: `${getSize(0)}rem`,
                              padding: `${getSize(1)}rem`,
                              borderRadius: "50%",
                              justifyContent: "center",
                              aspectRatio: "1 / 1"
                            },
                            ext: {
                              title: trs("ACP工作台/消息/复制全文", {
                                cn: "复制全文",
                                en: "Copy"
                              }),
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
                                  console.error("[acpWorkbench/AcpChatItem] 复制全文失败:", err)
                                }
                              }
                            }
                          }),
                          m(iconTag, {
                            iconName: "Quote",
                            bgColor: getColor("yellow_1").back,
                            fgColor: getColor("yellow_1").front,
                            styleExt: {
                              margin: `${getSize(0)}rem`,
                              marginLeft: `${getSize(0)}rem`,
                              marginRight: `${getSize(0)}rem`,
                              padding: `${getSize(1)}rem`,
                              borderRadius: "50%",
                              justifyContent: "center",
                              aspectRatio: "1 / 1"
                            },
                            ext: {
                              title: trs("聊天界面/词汇/引用", {
                                cn: "引用",
                                en: "Quote"
                              }),
                              onclick: () => {
                                if (typeof onQuoteText === "function") {
                                  onQuoteText(String(message.content || "").slice(0, 300), "")
                                }
                              }
                            }
                          })
                        ]
                      )
                    : null
                ]
              )
            ]
          )
        ]
      )
    }
  }
}
