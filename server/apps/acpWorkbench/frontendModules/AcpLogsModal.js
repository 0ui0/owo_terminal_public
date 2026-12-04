// ACP 运行日志弹窗组件（三主题通审配色 + Notice 内容自适应 + pureOwOUI 卡片与间距节奏）
export default () => {
  const getLogSourceMetaObj = (textStr) => {
    if (textStr.startsWith("[MCP]")) {
      return {
        color: "blue_1",
        tag: "MCP",
        body: textStr.slice(5).trim()
      }
    }
    if (textStr.startsWith("[stderr]")) {
      return {
        color: "pink_1",
        tag: "stderr",
        body: textStr.slice(8).trim()
      }
    }
    if (textStr.startsWith("[TimeMachine]")) {
      return {
        color: "yellow_1",
        tag: "TM",
        body: textStr.slice(13).trim()
      }
    }
    if (textStr.startsWith("[ACP]")) {
      return {
        color: "green_1",
        tag: "ACP",
        body: textStr.slice(5).trim()
      }
    }
    return {
      color: "gray_2",
      tag: "LOG",
      body: textStr
    }
  }

  return {
    view(vnode) {
      const {
        m,
        Box,
        Tag,
        Notice,
        iconPark,
        getColor,
        getSize,
        trs,
        getLogsFn,
        formatTimeFn
      } = vnode.attrs
      const logsArr = typeof getLogsFn === "function" ? getLogsFn() : []

      return m(
        "",
        {
          style: {
            flex: "1",
            minHeight: `${getSize(0)}rem`,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            background: getColor("gray_1").back,
            color: getColor("gray_1").front
          }
        },
        [
          // 顶部 gray_12 栏
          m(
            "",
            {
              style: {
                flex: "none",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: `${getSize(3)}rem`,
                padding: `${getSize(2)}rem ${getSize(3)}rem`,
                background: getColor("gray_12").back,
                color: getColor("gray_12").front,
                borderBottom: `${getSize(0.25)}rem solid rgba(0, 0, 0, 0.15)`
              }
            },
            [
              m(
                "span",
                {
                  style: {
                    fontSize: `${getSize(3)}rem`,
                    lineHeight: `${getSize(4)}rem`,
                    opacity: 0.72
                  }
                },
                trs(
                  "ACP工作台/日志/统计",
                  {
                    cn: `最近 ${logsArr.length} 条运行日志`,
                    en: `Latest ${logsArr.length} runtime logs`
                  }
                )
              ),
              logsArr.length > 0
                ? m(
                    Box,
                    {
                      color: "main",
                      isBtn: true,
                      style: {
                        margin: `${getSize(0)}rem`,
                        padding: `${getSize(1)}rem ${getSize(3)}rem`,
                        borderRadius: `${getSize(8)}rem`,
                        fontSize: `${getSize(3)}rem`,
                        lineHeight: `${getSize(4)}rem`
                      },
                      onclick: async () => {
                        try {
                          await navigator.clipboard.writeText(
                            logsArr
                              .map((itemObj) => `${formatTimeFn(itemObj.ts)} ${itemObj.text}`)
                              .join("\n")
                          )
                          Notice.launch({
                            msg: trs(
                              "ACP工作台/日志/已复制",
                              {
                                cn: "已复制全部运行日志",
                                en: "Copied all runtime logs"
                              }
                            ),
                            color: "green"
                          })
                        } catch (err) {
                          console.error("[acpWorkbench/AcpLogsModal] 复制日志失败:", err)
                        }
                      }
                    },
                    trs(
                      "ACP工作台/日志/复制全部",
                      {
                        cn: "复制全部",
                        en: "Copy All"
                      }
                    )
                  )
                : null
            ]
          ),

          // 日志滚动区（默认 Box 卡片 + 安全圆角内距 getSize(4)）
          m(
            "",
            {
              style: {
                flex: "1",
                minHeight: `${getSize(0)}rem`,
                overflowY: "auto",
                padding: `${getSize(3)}rem`,
                display: "flex",
                flexDirection: "column"
              }
            },
            m(
              Box,
              {
                style: {
                  margin: `${getSize(0)}rem`,
                  padding: `${getSize(4)}rem`,
                  borderRadius: `${getSize(8)}rem`,
                  display: "flex",
                  flexDirection: "column",
                  gap: `${getSize(2)}rem`,
                  flex: logsArr.length === 0 ? "1" : "none"
                }
              },
              logsArr.length === 0
                ? m(
                    "",
                    {
                      style: {
                        margin: "auto",
                        padding: `${getSize(6)}rem ${getSize(4)}rem`,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        gap: `${getSize(2)}rem`,
                        opacity: 0.72
                      }
                    },
                    [
                      iconPark
                        ? m.trust(
                            iconPark.getIcon(
                              "DocDetail",
                              {
                                size: `${getSize(8)}rem`,
                                fill: "currentColor"
                              }
                            )
                          )
                        : null,
                      m(
                        "",
                        {
                          style: {
                            fontSize: `${getSize(3)}rem`,
                            lineHeight: `${getSize(4)}rem`
                          }
                        },
                        trs(
                          "ACP工作台/日志/空",
                          {
                            cn: "暂无运行日志",
                            en: "No logs yet"
                          }
                        )
                      )
                    ]
                  )
                : logsArr.map((logObj, idxNum) => {
                    const metaObj = getLogSourceMetaObj(String(logObj.text || ""))
                    return m(
                      "",
                      {
                        key: `log_${logObj.ts}_${idxNum}`,
                        style: {
                          display: "flex",
                          alignItems: "flex-start",
                          gap: `${getSize(2)}rem`,
                          fontSize: `${getSize(3)}rem`,
                          lineHeight: `${getSize(4)}rem`,
                          ...(idxNum < logsArr.length - 1
                            ? {
                                paddingBottom: `${getSize(2)}rem`,
                                borderBottom: `${getSize(0.25)}rem solid rgba(0, 0, 0, 0.15)`
                              }
                            : {})
                        }
                      },
                      [
                        m(
                          "span",
                          {
                            style: {
                              opacity: 0.72,
                              whiteSpace: "nowrap",
                              flexShrink: 0
                            }
                          },
                          formatTimeFn(logObj.ts)
                        ),
                        m(
                          Tag,
                          {
                            color: metaObj.color,
                            styleExt: {
                              margin: `${getSize(0)}rem`,
                              flexShrink: 0
                            }
                          },
                          metaObj.tag
                        ),
                        m(
                          "span",
                          {
                            style: {
                              wordBreak: "break-all",
                              flex: "1",
                              minWidth: `${getSize(0)}rem`
                            }
                          },
                          metaObj.body
                        )
                      ]
                    )
                  })
            )
          )
        ]
      )
    }
  }
}
