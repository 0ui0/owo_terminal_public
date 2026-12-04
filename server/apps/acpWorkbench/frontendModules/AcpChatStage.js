import AcpConfirm from "./AcpConfirm.js"
import AcpChatInputBar from "./AcpChatInputBar.js"

// ACP 主舞台（直接复用主系统原版 ChatList 展示 tb_chat_messages，叠加轻量连接引导、ACP 原生权限审批条与多模态输入栏）
export default () => {
  return {
    view(vnode) {
      const {
        m,
        Box,
        Tag,
        iconTag,
        Notice,
        ChatList,
        ChatInputEditor,
        ChatCwdConfig,
        ChatSendParams,
        comData,
        chatData,
        settingData,
        getColor,
        getSize,
        iconPark,
        trs,
        boundListId,
        isCompact,
        agentName,
        isConnected,
        isBusy,
        isPrompting,
        pendingPermissions,
        contextBadgeStr,
        compactionSuspected,
        currentModelLabel,
        fallbackInputStr,
        onEditorReady,
        onFallbackInput,
        onToggleConnect,
        onNewSession,
        onOpenSidebar,
        onRespondPermission,
        onOpenQuickPromptMenu,
        onOpenModelMenu,
        onOpenSettings,
        onOpenLogs,
        onCancelPrompt,
        onSendPrompt
      } = vnode.attrs

      const boundChatListObj = boundListId > 0 ? comData?.getChatList?.(boundListId) : null
      const hasHistoryBool = Boolean(
        boundListId > 0
        && chatData?.chatLists?.[boundListId]
        && Number(chatData.chatLists[boundListId].allCount || 0) > 0
      )
      const showConnectGuideBool = Boolean(boundChatListObj) && !isConnected && !hasHistoryBool

      return m(
        "",
        {
          style: {
            flex: 1,
            minWidth: `${getSize(0)}rem`,
            minHeight: `${getSize(0)}rem`,
            height: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "stretch",
            position: "relative",
            overflow: "hidden"
          }
        },
        [
          // 列表区：100% 复用主系统原版 ChatList
          m(
            "",
            {
              key: "acp_stage_list",
              style: {
                flex: 1,
                minHeight: `${getSize(0)}rem`,
                position: "relative",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                zIndex: 1
              }
            },
            [
              boundChatListObj && ChatList
                ? m(ChatList, {
                    key: "acp_chat_list_" + boundListId,
                    chatList: boundChatListObj,
                    listId: boundListId
                  })
                : m(
                    "",
                    {
                      key: "acp_empty_session",
                      style: {
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: `${getSize(6)}rem`
                      }
                    },
                    m(
                      "",
                      {
                        style: {
                          maxWidth: `${getSize(108)}rem`,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: `${getSize(3)}rem`,
                          textAlign: "center",
                          padding: `${getSize(3)}rem`,
                          color: getColor("消息列表前景")
                        }
                      },
                      [
                        iconPark
                          ? m.trust(
                              iconPark.getIcon("Terminal", {
                                size: `${getSize(9)}rem`,
                                fill: getColor("main").back
                              })
                            )
                          : null,
                        m(
                          "",
                          {
                            style: {
                              fontSize: `${getSize(5)}rem`,
                              lineHeight: `${getSize(6)}rem`
                            }
                          },
                          trs("ACP工作台/空态/未选会话标题", {
                            cn: "尚未选择 ACP 会话",
                            en: "No ACP Session Selected"
                          })
                        ),
                        m(
                          "",
                          {
                            style: {
                              fontSize: `${getSize(3)}rem`,
                              lineHeight: `${getSize(4.5)}rem`,
                              opacity: 0.78
                            }
                          },
                          trs("ACP工作台/空态/未选会话说明", {
                            cn: "点击左侧「新建」按钮创建新会话，或从会话列表加载历史 ACP 会话。",
                            en: "Click New on the sidebar to create a session, or load an existing ACP session."
                          })
                        ),
                        m(
                          "",
                          {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: `${getSize(2)}rem`,
                              flexWrap: "wrap",
                              justifyContent: "center"
                            }
                          },
                          [
                            m(
                              Box,
                              {
                                color: "main",
                                isBtn: true,
                                style: {
                                  margin: `${getSize(0)}rem`,
                                  padding: `${getSize(2)}rem ${getSize(5)}rem`,
                                  borderRadius: `${getSize(8)}rem`,
                                  cursor: "pointer"
                                },
                                onclick: () => {
                                  if (typeof onNewSession === "function") {
                                    onNewSession()
                                  }
                                }
                              },
                              trs("ACP工作台/侧栏/新建会话", {
                                cn: "新建会话",
                                en: "New Session"
                              })
                            ),
                            isCompact
                              ? m(
                                  Box,
                                  {
                                    color: "gray_2",
                                    isBtn: true,
                                    style: {
                                      margin: `${getSize(0)}rem`,
                                      padding: `${getSize(2)}rem ${getSize(4)}rem`,
                                      borderRadius: `${getSize(8)}rem`,
                                      cursor: "pointer"
                                    },
                                    onclick: () => {
                                      if (typeof onOpenSidebar === "function") {
                                        onOpenSidebar()
                                      }
                                    }
                                  },
                                  trs("ACP工作台/侧栏/打开列表", {
                                    cn: "会话列表",
                                    en: "Sessions"
                                  })
                                )
                              : null
                          ]
                        )
                      ]
                    )
                  ),

              // 未连接且空会话时的轻量居中引导浮层（连接后或已有消息时自动隐藏）
              showConnectGuideBool
                ? m(
                    "",
                    {
                      key: "acp_connect_guide",
                      style: {
                        position: "absolute",
                        inset: `${getSize(0)}rem`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: `${getSize(6)}rem`,
                        pointerEvents: "none",
                        zIndex: 15
                      }
                    },
                    m(
                      "",
                      {
                        style: {
                          pointerEvents: "auto",
                          maxWidth: `${getSize(108)}rem`,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: `${getSize(3)}rem`,
                          textAlign: "center",
                          padding: `${getSize(3)}rem`,
                          color: getColor("消息列表前景")
                        }
                      },
                      [
                        iconPark
                          ? m.trust(
                              iconPark.getIcon("Terminal", {
                                size: `${getSize(9)}rem`,
                                fill: getColor("main").back
                              })
                            )
                          : null,
                        m(
                          "",
                          {
                            style: {
                              fontSize: `${getSize(5)}rem`,
                              lineHeight: `${getSize(6)}rem`
                            }
                          },
                          agentName || "ACP 工作台"
                        ),
                        m(
                          "",
                          {
                            style: {
                              fontSize: `${getSize(3)}rem`,
                              lineHeight: `${getSize(4.5)}rem`,
                              opacity: 0.78
                            }
                          },
                          trs("ACP工作台/空态/说明", {
                            cn: `当前已绑定标准会话 #${boundListId}（与主系统共用数据库与时光机）。点击下方按钮启动并连接外部 ACP 代理即可开始对话。`,
                            en: `Bound to standard session #${boundListId} (shared DB & Time Machine). Click below to launch and connect your ACP agent.`
                          })
                        ),
                        m(
                          Box,
                          {
                            color: "main",
                            isBtn: true,
                            style: {
                              margin: `${getSize(0)}rem`,
                              padding: `${getSize(2)}rem ${getSize(5)}rem`,
                              borderRadius: `${getSize(8)}rem`,
                              cursor: isBusy ? "wait" : "pointer"
                            },
                            ext: {
                              onclick: () => {
                                if (!isBusy && typeof onToggleConnect === "function") {
                                  onToggleConnect()
                                }
                              }
                            }
                          },
                          isBusy
                            ? trs("ACP工作台/空态/连接中", {
                                cn: "连接中...",
                                en: "Connecting..."
                              })
                            : trs("ACP工作台/空态/启动并连接", {
                                cn: "启动并连接",
                                en: "Launch & Connect"
                              })
                        )
                      ]
                    )
                  )
                : m.fragment({ key: "acp_connect_guide_empty" }, [])
            ]
          ),

          // ACP 原生权限审批条（紧贴输入栏上方；宅喵 MCP 审批条已由原版 ChatList 自动渲染）
          m(AcpConfirm, {
            key: "acp_stage_confirm",
            m,
            Box,
            Tag,
            getColor,
            getSize,
            trs,
            pendingPermissions,
            onRespondPermission
          }),

          // 底部多模态输入栏（仅在已选中 ACP 会话时渲染，带 key 随会话切换隔离状态）
          boundChatListObj
            ? m(AcpChatInputBar, {
                key: "acp_input_bar_" + boundListId,
                m,
                Box,
                Tag,
                iconTag,
                Notice,
                ChatInputEditor,
                ChatCwdConfig,
                ChatSendParams,
                comData,
                chatData,
                settingData,
                iconPark,
                getColor,
                getSize,
                trs,
                boundListId,
                isConnected,
                isPrompting,
                contextBadgeStr,
                compactionSuspected,
                currentModelLabel,
                fallbackInputStr,
                onEditorReady,
                onFallbackInput,
                onOpenQuickPromptMenu,
                onOpenModelMenu,
                onOpenSettings,
                onOpenLogs,
                onCancelPrompt,
                onSendPrompt
              })
            : m.fragment({ key: "acp_input_bar_empty" }, []),

          // 右下角装饰水印（1:1 复刻 Chat.js L115-128）
          m("", {
            key: "acp_stage_watermark",
            style: {
              position: "absolute",
              top: `${getSize(0)}rem`,
              left: `${getSize(0)}rem`,
              width: "100%",
              height: "100%",
              opacity: "70%",
              backgroundImage: "url(statics/face2.svg)",
              backgroundPosition: "right bottom",
              backgroundRepeat: "no-repeat",
              backgroundSize: "50%",
              pointerEvents: "none"
            }
          })
        ]
      )
    }
  }
}
