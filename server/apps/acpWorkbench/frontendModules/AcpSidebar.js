// ACP 左侧会话管理栏（普通宽屏透明无背景与主窗口一致 / 小窗口与移动端半透明遮罩悬浮抽屉）
// 严格遵循 owo_skills/owodesign_guide 基准尺寸表与圆角安全内边距规范
export default () => {
  let hoveredListIdNum = 0

  const formatShortTimeStr = (tsNum) => {
    if (!tsNum) {
      return ""
    }
    const dObj = new Date(tsNum)
    const nowObj = new Date()
    const pad = (nNum) => String(nNum).padStart(2, "0")
    const isTodayBool = dObj.getFullYear() === nowObj.getFullYear()
      && dObj.getMonth() === nowObj.getMonth()
      && dObj.getDate() === nowObj.getDate()
    if (isTodayBool) {
      return `${pad(dObj.getHours())}:${pad(dObj.getMinutes())}`
    }
    return `${pad(dObj.getMonth() + 1)}/${pad(dObj.getDate())} ${pad(dObj.getHours())}:${pad(dObj.getMinutes())}`
  }

  return {
    view(vnode) {
      const {
        m,
        Box,
        Tag,
        iconPark,
        getColor,
        getSize,
        trs,
        isDrawer,
        isConnected,
        sessions,
        boundListId,
        searchQueryStr,
        onSearchInput,
        onNewSession,
        onSelectSession,
        onRenameSession,
        onDeleteSession,
        onCollapseSidebar,
        onCloseDrawer
      } = vnode.attrs

      const normalizedQueryStr = String(searchQueryStr || "").trim().toLowerCase()
      const filteredSessionsArr = normalizedQueryStr === ""
        ? sessions
        : sessions.filter((sessObj) => {
          const hayStr = `${sessObj.name} #${sessObj.listId} ${sessObj.cwdShort}`.toLowerCase()
          return hayStr.includes(normalizedQueryStr)
        })

      const baseFrontColorStr = isDrawer ? getColor("gray_4").front : getColor("消息列表前景")

      const sidebarCardVnode = m(
        "aside",
        {
          style: {
            width: isDrawer ? "min(82%, " + getSize(68) + "rem)" : getSize(64) + "rem",
            maxWidth: isDrawer ? "82%" : "36%",
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            gap: getSize(3) + "rem",
            margin: isDrawer
              ? getSize(3) + "rem"
              : getSize(0) + "rem " + getSize(3) + "rem " + getSize(0) + "rem " + getSize(0) + "rem",
            padding: getSize(3) + "rem",
            borderRadius: getSize(8) + "rem",
            background: isDrawer ? getColor("gray_4").back : "transparent",
            color: baseFrontColorStr,
            boxShadow: isDrawer
              ? "0 " + getSize(1) + "rem " + getSize(4) + "rem rgba(0, 0, 0, 0.15)"
              : "none",
            overflow: "hidden"
          },
          onclick: (e) => {
            if (isDrawer) {
              e.stopPropagation()
            }
          }
        },
        [
          // 顶部主色正圆「+」新建按钮 + 搜索条（均自然撑出 getSize(9) 等高）
          m(
            "",
            {
              style: {
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                gap: getSize(2) + "rem"
              }
            },
            [
              m(
                Box,
                {
                  tagName: "div",
                  isBtn: true,
                  noValue: true,
                  color: "main",
                  style: {
                    margin: getSize(0) + "rem",
                    padding: getSize(2) + "rem",
                    borderRadius: "50%",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    aspectRatio: "1 / 1",
                    flex: "none"
                  },
                  onclick: () => {
                    onNewSession()
                  }
                },
                iconPark
                  ? m.trust(
                    iconPark.getIcon("Plus", {
                      size: getSize(5) + "rem",
                      fill: getColor("main").front
                    })
                  )
                  : "+"
              ),
              m(
                Box,
                {
                  tagName: "input[type=text]",
                  color: isDrawer ? "gray_1" : "brown_4",
                  noValue: true,
                  style: {
                    flex: "1",
                    minWidth: getSize(0) + "rem",
                    margin: getSize(0) + "rem",
                    padding: getSize(2) + "rem " + getSize(3) + "rem",
                    borderRadius: getSize(8) + "rem",
                    lineHeight: getSize(5) + "rem",
                    textAlign: "left",
                    outline: "none",
                    ...(isDrawer ? {} : { background: getColor("brown_4").back + "99" })
                  },
                  ext: {
                    value: searchQueryStr,
                    placeholder: trs("ACP工作台/历史/搜索占位", {
                      cn: "搜索会话...",
                      en: "Search sessions..."
                    }),
                    oninput: (e) => {
                      onSearchInput(e.target.value)
                    }
                  }
                },
                []
              )
            ]
          ),

          // 会话列表滚动区
          m(
            "",
            {
              style: {
                flex: "1",
                minHeight: getSize(0) + "rem",
                overflowY: "auto",
                display: "flex",
                flexDirection: "column",
                gap: getSize(2) + "rem"
              }
            },
            filteredSessionsArr.length === 0
              ? m(
                "",
                {
                  style: {
                    margin: "auto",
                    padding: getSize(4) + "rem " + getSize(3) + "rem",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: getSize(3) + "rem",
                    textAlign: "center",
                    opacity: 0.6
                  }
                },
                [
                  iconPark
                    ? m.trust(
                      iconPark.getIcon("Message", {
                        size: getSize(8) + "rem",
                        fill: baseFrontColorStr
                      })
                    )
                    : null,
                  m(
                    "",
                    {
                      style: {
                        fontSize: getSize(3) + "rem",
                        lineHeight: getSize(4) + "rem"
                      }
                    },
                    normalizedQueryStr !== ""
                      ? trs("ACP工作台/历史/无搜索结果", {
                        cn: "未找到匹配的 ACP 会话",
                        en: "No matching sessions"
                      })
                      : trs("ACP工作台/历史/空状态", {
                        cn: "暂无 ACP 会话，点击上方「新建」创建",
                        en: "No ACP sessions yet. Click New to create one."
                      })
                  )
                ]
              )
              : filteredSessionsArr.map((sessObj) => {
                const isActiveBool = sessObj.listId === boundListId
                const isHoveredBool = hoveredListIdNum === sessObj.listId
                const itemBgStr = isActiveBool
                  ? getColor("main").back
                  : (isHoveredBool
                    ? (isDrawer ? getColor("gray_1").back : getColor("gray_3").back + "99")
                    : "transparent")
                const itemFrontStr = isActiveBool
                  ? getColor("main").front
                  : (isHoveredBool
                    ? (isDrawer ? getColor("gray_1").front : getColor("gray_3").front)
                    : baseFrontColorStr)
                const subMetaPartsArr = [
                  "#" + sessObj.listId,
                  sessObj.cwdShort,
                  sessObj.messageCount > 0 ? sessObj.messageCount + " 条" : "",
                  formatShortTimeStr(sessObj.updatedAt)
                ].filter(Boolean)

                return m(
                  "",
                  {
                    key: "acp_sess_" + sessObj.listId,
                    style: {
                      flexShrink: 0,
                      padding: getSize(3) + "rem " + getSize(4) + "rem",
                      borderRadius: getSize(8) + "rem",
                      background: itemBgStr,
                      color: itemFrontStr,
                      cursor: "pointer",
                      display: "flex",
                      flexDirection: "column",
                      gap: getSize(1) + "rem",
                      userSelect: "none",
                      transition: "background 0.2s ease"
                    },
                    onpointerenter: () => {
                      hoveredListIdNum = sessObj.listId
                    },
                    onpointerleave: () => {
                      if (hoveredListIdNum === sessObj.listId) {
                        hoveredListIdNum = 0
                      }
                    },
                    onclick: () => {
                      onSelectSession(sessObj.listId)
                    }
                  },
                  [
                    m(
                      "",
                      {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: getSize(2) + "rem"
                        }
                      },
                      [
                        isActiveBool
                          ? m(
                            "",
                            {
                              style: {
                                width: getSize(2) + "rem",
                                height: getSize(2) + "rem",
                                borderRadius: "50%",
                                flexShrink: 0,
                                background: isConnected
                                  ? getColor("green_1").back
                                  : itemFrontStr,
                                opacity: isConnected ? 1 : 0.45
                              }
                            },
                            []
                          )
                          : null,
                        m(
                          "span",
                          {
                            style: {
                              flex: "1",
                              minWidth: getSize(0) + "rem",
                              lineHeight: getSize(5) + "rem",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap"
                            }
                          },
                          sessObj.name
                        ),
                        m(
                          "",
                          {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: getSize(1) + "rem",
                              flexShrink: 0,
                              opacity: isHoveredBool || isActiveBool ? 0.85 : 0.4
                            }
                          },
                          [
                            m(
                              "span",
                              {
                                style: {
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  padding: getSize(1) + "rem",
                                  cursor: "pointer"
                                },
                                onclick: (e) => {
                                  e.stopPropagation()
                                  onRenameSession(sessObj)
                                }
                              },
                              iconPark
                                ? m.trust(
                                  iconPark.getIcon("Edit", {
                                    size: getSize(4) + "rem",
                                    fill: itemFrontStr
                                  })
                                )
                                : null
                            ),
                            m(
                              "span",
                              {
                                style: {
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  padding: getSize(1) + "rem",
                                  cursor: "pointer"
                                },
                                onclick: (e) => {
                                  e.stopPropagation()
                                  onDeleteSession(sessObj)
                                }
                              },
                              iconPark
                                ? m.trust(
                                  iconPark.getIcon("Delete", {
                                    size: getSize(4) + "rem",
                                    fill: itemFrontStr
                                  })
                                )
                                : null
                            )
                          ]
                        )
                      ]
                    ),
                    m(
                      "",
                      {
                        style: {
                          fontSize: getSize(3) + "rem",
                          lineHeight: getSize(4) + "rem",
                          opacity: 0.62,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap"
                        }
                      },
                      subMetaPartsArr.join(" · ")
                    )
                  ]
                )
              })
          ),

          // 底部轻量条目计数脚注（方案 2）
          m(
            "",
            {
              style: {
                flexShrink: 0,
                padding: getSize(0) + "rem " + getSize(2) + "rem",
                fontSize: getSize(3) + "rem",
                lineHeight: getSize(4) + "rem",
                opacity: 0.45,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis"
              }
            },
            normalizedQueryStr !== ""
              ? trs("ACP工作台/侧栏/筛选计数", {
                cn: "匹配 " + filteredSessionsArr.length + " / " + sessions.length + " 个会话",
                en: filteredSessionsArr.length + " / " + sessions.length + " sessions"
              })
              : trs("ACP工作台/侧栏/会话计数", {
                cn: "共 " + sessions.length + " 个会话",
                en: sessions.length + " sessions"
              })
          )
        ]
      )

      if (!isDrawer) {
        return sidebarCardVnode
      }

      return m(
        "",
        {
          style: {
            position: "absolute",
            top: getSize(0) + "rem",
            left: getSize(0) + "rem",
            right: getSize(0) + "rem",
            bottom: getSize(0) + "rem",
            background: "rgba(0, 0, 0, 0.42)",
            zIndex: 60,
            display: "flex"
          },
          onclick: () => {
            onCloseDrawer()
          }
        },
        [sidebarCardVnode]
      )
    }
  }
}
