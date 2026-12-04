// ACP 三段式输入栏组件（1:1 复刻主系统 www/src/view/chat/ChatInputBar.js：工作目录+时光机连体胶囊、附件预览与引用区、原生 ChatInputEditor + ChatSlashMenu + ChatSendParams）
export default () => {
  let editorInstObj = null
  let lastBoundListIdNum = 0

  const updateListSessionAfn = async ({ chatData, settingData, m }, listIdNum, updatesObj) => {
    try {
      chatData.initSessionState(listIdNum, updatesObj)
      const resObj = await settingData.fnCall("updateListConfig", [listIdNum, updatesObj])
      if (updatesObj?.workDirs !== undefined) {
        await chatData.updateTmStatus(listIdNum)
      }
      m.redraw()
      return resObj
    } catch (err) {
      console.error("[acpWorkbench/AcpChatInputBar] 更新会话配置失败:", err)
      return {
        ok: false,
        msg: err.message
      }
    }
  }

  return {
    view(vnode) {
      const {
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
      } = vnode.attrs

      const listIdNum = Number(boundListId) || 0
      const listConfigObj = listIdNum > 0 ? comData?.getChatList?.(listIdNum) : null
      const sessionObj = listIdNum > 0 && chatData ? chatData.getSessionState(listIdNum) : null

      if (listIdNum > 0 && listIdNum !== lastBoundListIdNum) {
        lastBoundListIdNum = listIdNum
        if (chatData && typeof chatData.updateTmStatus === "function") {
          chatData.updateTmStatus(listIdNum)
        }
      }

      const workDirsArr = Array.isArray(listConfigObj?.workDirs)
        ? listConfigObj.workDirs
        : (Array.isArray(sessionObj?.workDirs) ? sessionObj.workDirs : [])
      const mainWorkDirObj = workDirsArr.find((itemObj) => itemObj.type === "main") || null
      const mainWorkDirPathStr = String(mainWorkDirObj?.path || "")

      const handleOpenCwdConfig = () => {
        if (!ChatCwdConfig || !listIdNum) {
          return
        }
        Notice.launch({
          group: "chatCwdConfig",
          hideBtn: 2,
          tip: trs("工作目录/配置", {
            cn: "工作目录配置",
            en: "Working Directory"
          }),
          content: ChatCwdConfig,
          contentAttrs: {
            listId: listIdNum,
            workDirs: workDirsArr,
            onSave: async (nextDirsArr) => {
              await updateListSessionAfn({ chatData, settingData, m }, listIdNum, {
                workDirs: nextDirsArr
              })
            }
          }
        })
      }

      const handleOpenTimeMachineAction = async () => {
        if (!mainWorkDirPathStr) {
          handleOpenCwdConfig()
          return
        }
        if (!sessionObj) {
          return
        }
        if (sessionObj.tmStatus.isReady) {
          try {
            await settingData.fnCall("appLaunch", [
              "owoTimeMachine",
              {
                data: {
                  repoPath: `${mainWorkDirPathStr}/.owoTimeMachine`
                }
              }
            ])
          } catch (err) {
            console.error("[acpWorkbench/AcpChatInputBar] 打开时光机失败:", err)
          }
          return
        }
        if (!sessionObj.tmStatus.gitOk) {
          Notice.launch({
            msg: trs("时光机/提示/Git不可用", {
              cn: "未检测到可用 Git 环境，无法开启时光机备份。",
              en: "Git is unavailable, cannot enable Time Machine."
            }),
            color: "yellow"
          })
          return
        }
        Notice.launch({
          tip: trs("时光机/开启标题", {
            cn: "开启时光机备份",
            en: "Enable Time Machine"
          }),
          msg: trs("时光机/开启确认", {
            cn: `确定要为工作目录「${mainWorkDirPathStr}」初始化时光机（.owoTimeMachine）吗？`,
            en: `Initialize Time Machine (.owoTimeMachine) for "${mainWorkDirPathStr}"?`
          }),
          confirm: async () => {
            try {
              const initResObj = await settingData.fnCall("tmInit", [mainWorkDirPathStr])
              if (initResObj?.ok) {
                Notice.launch({
                  msg: trs("时光机/开启成功", {
                    cn: "时光机已成功开启",
                    en: "Time Machine enabled"
                  }),
                  color: "green"
                })
                await chatData.updateTmStatus(listIdNum)
              } else {
                Notice.launch({
                  msg: initResObj?.msg || "初始化时光机失败",
                  color: "red"
                })
              }
            } catch (err) {
              console.error("[acpWorkbench/AcpChatInputBar] 初始化时光机失败:", err)
              Notice.launch({
                msg: `初始化时光机失败: ${err.message}`,
                color: "red"
              })
            }
          }
        })
      }

      const handleOpenSendParams = () => {
        if (!ChatSendParams || !listIdNum || !sessionObj) {
          return
        }
        Notice.launch({
          sign: `chat_send_params_modal_${listIdNum}`,
          tip: trs("输入栏/提示/更多参数配置", {
            cn: "更多参数配置（运行期工具权限与审批）",
            en: "More Parameters"
          }),
          content: ChatSendParams,
          contentAttrs: {
            targetChatListId: listIdNum,
            targetSession: sessionObj,
            updateListSession: (idNum, updatesObj) => updateListSessionAfn({ chatData, settingData, m }, idNum, updatesObj)
          }
        })
      }

      const handleSubmitAfn = async () => {
        if (isPrompting) {
          return
        }

        // 1. 时光机安全预警（1:1 复刻 ChatInputBar.js L55-72）
        if (mainWorkDirPathStr && sessionObj && !sessionObj.tmStatus.isReady) {
          const goOnBool = await new Promise((resolve) => {
            Notice.launch({
              tip: trs("输入栏/提示/安全警告", {
                cn: "安全警告",
                en: "Safety Warning"
              }),
              msg: trs("输入栏/提示/未开启时光机", {
                cn: "当前项目未开启时光机备份。如果 AI 修改文件出错，将无法通过时光机一键撤回。确定要继续发送吗？",
                en: "Time Machine is not enabled for this workspace. Proceed anyway?"
              }),
              confirm() {
                resolve(true)
                return undefined
              },
              cancel() {
                resolve(false)
                return undefined
              }
            })
          })
          if (!goOnBool) {
            return
          }
        }

        const rawInputStr = sessionObj
          ? String(sessionObj.inputText || "")
          : String(fallbackInputStr || "")
        const workStageStr = String(sessionObj?.workStage || listConfigObj?.workStage || "无附加")
        const hasStageExtBool = Boolean(workStageStr && workStageStr !== "无附加")

        if (!rawInputStr.trim() && !hasStageExtBool && (!sessionObj || (sessionObj.attachments.length === 0 && sessionObj.quotes.length === 0))) {
          return
        }

        if (rawInputStr.trim() && chatData && typeof chatData.saveHistory === "function") {
          chatData.saveHistory(rawInputStr.trim())
        }

        // 2. 消息引用标签解包 + 自动工具阅读提示 + 阶段指令（1:1 复刻 ChatInputBar.js L98-131）
        let processedTextStr = rawInputStr.replace(/\[msg:([^\]]+)\]/gi, (matchStr, valStr) => {
          const partsArr = valStr.split(":")
          const msgIdStr = partsArr[0] || ""
          if (partsArr.length <= 1) {
            return matchStr
          }
          const contentStr = partsArr[1] ? decodeURIComponent(partsArr[1]).replace(/\]/g, "\\]").replace(/\n/g, "\\n") : ""
          const commentStr = partsArr[2] ? decodeURIComponent(partsArr[2]).replace(/\]/g, "\\]").replace(/\n/g, "\\n") : ""
          const restoredStr = [msgIdStr, contentStr, commentStr].filter(Boolean).join(":")
          return `[msg:${restoredStr}]`
        })

        const quoteRegex = /\[[a-zA-Z0-9_]+:[^\]]+\]/ig
        if (quoteRegex.test(processedTextStr)) {
          const quoteTipStr = trs("输入栏/提示/引用检测", {
            cn: "若用户在正文中引用了类似[appid:msg]格式的相关标记，请优先使用工具阅读引用内容。",
            en: "If the user quotes tags like [appid:msg] in the text, please use tools to read the cited content first."
          })
          processedTextStr = processedTextStr.trim()
            ? `${processedTextStr}\n\n[系统附加指令]：${quoteTipStr}`
            : `[系统附加指令]：${quoteTipStr}`
        }

        if (hasStageExtBool && chatData && typeof chatData.getStageOptions === "function") {
          const stageOptObj = chatData.getStageOptions().find((optObj) => optObj.value === workStageStr)
          if (stageOptObj?.text) {
            processedTextStr = processedTextStr.trim()
              ? `${processedTextStr}\n\n[系统附加指令]：当前处于${workStageStr}模式，${stageOptObj.text}`
              : `[系统附加指令]：当前处于${workStageStr}模式，${stageOptObj.text}`
          }
        }

        const payloadAttachmentsArr = sessionObj
          ? sessionObj.attachments.map((itemObj) => ({
              id: itemObj.id,
              url: itemObj.url,
              type: itemObj.type,
              name: itemObj.name || itemObj.id,
              size: itemObj.size || 0
            }))
          : []
        const payloadQuotesArr = sessionObj ? [...sessionObj.quotes] : []

        if (typeof onSendPrompt === "function") {
          await onSendPrompt({
            text: processedTextStr,
            attachments: payloadAttachmentsArr,
            quotes: payloadQuotesArr,
            clearInputsFn: () => {
              if (editorInstObj && typeof editorInstObj.clear === "function") {
                editorInstObj.clear()
              }
              if (sessionObj) {
                sessionObj.inputText = ""
                sessionObj.attachments = []
                sessionObj.quotes = []
                sessionObj.unreadCount = 0
              }
              if (chatData && typeof chatData.scrollChatListTobottom === "function") {
                chatData.scrollChatListTobottom(listIdNum)
              }
              m.redraw()
            }
          })
        }
      }

      const workDirNameStr = mainWorkDirPathStr
        ? (mainWorkDirPathStr.split(/[/\\]/).pop() || mainWorkDirPathStr)
        : trs("聊天界面/词汇/工作目录", {
            cn: "工作目录",
            en: "Work Dir"
          })

      const tmBtnColorStr = sessionObj && sessionObj.tmStatus.isReady
        ? "green_1"
        : "red_1"

      const currentToolModeStr = sessionObj && sessionObj.toolAccessMode
        ? sessionObj.toolAccessMode
        : "readWrite"

      const currentWorkStageStr = sessionObj && sessionObj.workStage
        ? sessionObj.workStage
        : "无附加"

      const stageOptionsArr = chatData && typeof chatData.getStageOptions === "function"
        ? chatData.getStageOptions()
        : []

      return m(
        "",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            flexShrink: 0,
            position: "relative",
            zIndex: 2
          }
        },
        [
          // 第一行：1:1 对齐标准 ChatInputBar（左侧目录/时光机/对讲/共享屏幕/计划任务/上下文水位，右侧双分段槽）
          m(
            "",
            {
              style: {
                display: "flex",
                alignItems: "center",
                flexWrap: "wrap",
                gap: `${getSize(2)}rem`,
                margin: `${getSize(3)}rem ${getSize(0)}rem ${getSize(0)}rem ${getSize(0)}rem`,
                paddingTop: `${getSize(3)}rem`,
                borderTop: `${getSize(0.25)}rem solid ${getColor("main").back}`
              }
            },
            [
              m(
                "",
                {
                  style: {
                    display: "inline-flex",
                    alignItems: "center"
                  }
                },
                [
                  m(
                    iconTag,
                    {
                      iconName: "FolderOpen",
                      bgColor: mainWorkDirPathStr ? getColor("yellow_1").back : getColor("gray_2").back,
                      fgColor: mainWorkDirPathStr ? getColor("yellow_1").front : getColor("gray_2").front,
                      styleExt: {
                        margin: `${getSize(0)}rem`,
                        marginLeft: `${getSize(0)}rem`,
                        marginRight: `${getSize(0)}rem`,
                        cursor: "pointer",
                        ...(mainWorkDirPathStr
                          ? {
                              borderTopRightRadius: `${getSize(0)}rem`,
                              borderBottomRightRadius: `${getSize(0)}rem`
                            }
                          : {})
                      },
                      ext: {
                        title: mainWorkDirPathStr || trs("工作目录/点击配置", {
                          cn: "点击配置工作目录",
                          en: "Configure workspace directory"
                        }),
                        onclick: handleOpenCwdConfig
                      }
                    },
                    workDirNameStr
                  ),
                  mainWorkDirPathStr && sessionObj
                    ? m(
                        iconTag,
                        {
                          iconName: sessionObj.tmStatus.isReady ? "History" : "FileLock",
                          bgColor: getColor(tmBtnColorStr).back,
                          fgColor: getColor(tmBtnColorStr).front,
                          styleExt: {
                            margin: `${getSize(0)}rem`,
                            marginLeft: `${getSize(0)}rem`,
                            marginRight: `${getSize(0)}rem`,
                            borderTopLeftRadius: `${getSize(0)}rem`,
                            borderBottomLeftRadius: `${getSize(0)}rem`,
                            justifyContent: "center",
                            cursor: "pointer"
                          },
                          ext: {
                            title: sessionObj.tmStatus.isReady
                              ? trs("输入栏/按钮/打开时光机", {
                                  cn: "打开时光机备份",
                                  en: "Open Time Machine"
                                })
                              : trs("输入栏/按钮/初始化时光机", {
                                  cn: "初始化时光机备份",
                                  en: "Initialize Time Machine"
                                }),
                            onclick: handleOpenTimeMachineAction
                          }
                        }
                      )
                    : null
                ]
              ),

              // 语音对讲监听快捷入口（纯图标正圆形）
              m(iconTag, {
                iconName: "Voice",
                bgColor: getColor("main").back,
                fgColor: getColor("main").front,
                styleExt: {
                  margin: `${getSize(0)}rem`,
                  marginLeft: `${getSize(0)}rem`,
                  marginRight: `${getSize(0)}rem`,
                  padding: `${getSize(1)}rem`,
                  borderRadius: "50%",
                  justifyContent: "center",
                  aspectRatio: "1 / 1",
                  cursor: "pointer"
                },
                ext: {
                  title: trs("输入栏/按钮/语音对讲", {
                    cn: "打开对讲机并开始语音监听",
                    en: "Open Intercom & Start Listening"
                  }),
                  onclick: async () => {
                    try {
                      await settingData.fnCall("appLaunch", [
                        "intercom",
                        {
                          data: {
                            autoListen: true,
                            listId: boundListId,
                            targetListId: boundListId
                          }
                        }
                      ])
                    } catch (err) {
                      console.error("[acpWorkbench/AcpChatInputBar] 启动语音对讲失败:", err)
                    }
                  }
                }
              }),

              // 共享屏幕快捷入口（纯图标正圆形）
              m(iconTag, {
                iconName: "Computer",
                bgColor: getColor("gray_2").back,
                fgColor: getColor("gray_2").front,
                styleExt: {
                  margin: `${getSize(0)}rem`,
                  marginLeft: `${getSize(0)}rem`,
                  marginRight: `${getSize(0)}rem`,
                  padding: `${getSize(1)}rem`,
                  borderRadius: "50%",
                  justifyContent: "center",
                  aspectRatio: "1 / 1",
                  cursor: "pointer"
                },
                ext: {
                  title: trs("输入栏/按钮/共享屏幕", {
                    cn: "打开共享屏幕（绑定当前会话列表）",
                    en: "Open Screen Share (Bound to Current List)"
                  }),
                  onclick: async () => {
                    try {
                      await settingData.fnCall("appLaunch", [
                        "screenShare",
                        {
                          data: {
                            listId: boundListId,
                            targetListId: boundListId
                          }
                        }
                      ])
                    } catch (err) {
                      console.error("[acpWorkbench/AcpChatInputBar] 启动共享屏幕失败:", err)
                    }
                  }
                }
              }),

              // 计划任务快捷入口（纯图标正圆形）
              m(iconTag, {
                iconName: "AlarmClock",
                bgColor: getColor("gray_2").back,
                fgColor: getColor("gray_2").front,
                styleExt: {
                  margin: `${getSize(0)}rem`,
                  marginLeft: `${getSize(0)}rem`,
                  marginRight: `${getSize(0)}rem`,
                  padding: `${getSize(1)}rem`,
                  borderRadius: "50%",
                  justifyContent: "center",
                  aspectRatio: "1 / 1",
                  cursor: "pointer"
                },
                ext: {
                  title: trs("输入栏/按钮/计划任务", {
                    cn: "打开计划任务（绑定当前会话列表）",
                    en: "Open Scheduled Tasks (Bound to Current List)"
                  }),
                  onclick: async () => {
                    try {
                      await settingData.fnCall("appLaunch", [
                        "schedule",
                        {
                          data: {
                            listId: boundListId
                          }
                        }
                      ])
                    } catch (err) {
                      console.error("[acpWorkbench/AcpChatInputBar] 启动计划任务失败:", err)
                    }
                  }
                }
              }),

              contextBadgeStr
                ? m(
                    Tag,
                    {
                      color: compactionSuspected ? "yellow_1" : "gray_2",
                      styleExt: {
                        margin: `${getSize(0)}rem`
                      }
                    },
                    compactionSuspected
                      ? `${contextBadgeStr} · ${trs("ACP工作台/用量/疑似压缩", {
                          cn: "疑似已压缩",
                          en: "Compacted?"
                        })}`
                      : contextBadgeStr
                  )
                : null,

              // 右侧：1:1 复刻标准 ChatSendQuickMenu 双分段槽（权限模式 + 附加阶段）
              !window.Mob && sessionObj && boundListId > 0
                ? m(
                    "",
                    {
                      style: {
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: `${getSize(2)}rem`,
                        marginLeft: "auto"
                      }
                    },
                    [
                      // 模式选择分段槽（工具读写 / 只读 / 仅聊天）
                      m(
                        Tag,
                        {
                          color: "gray_4",
                          styleExt: {
                            margin: `${getSize(0)}rem`,
                            padding: `${getSize(1)}rem`,
                            height: "unset",
                            display: "inline-flex",
                            alignItems: "center"
                          }
                        },
                        [
                          [
                            "readWrite",
                            trs("下拉栏/读写模式", { cn: "工具读写", en: "Read/Write" })
                          ],
                          [
                            "readOnly",
                            trs("下拉栏/只读模式", { cn: "只读", en: "Read Only" })
                          ],
                          [
                            "chatOnly",
                            trs("下拉栏/仅聊天", { cn: "仅聊天", en: "Chat Only" })
                          ]
                        ].map(([modeKeyStr, modeLabelStr]) => m(
                          Tag,
                          {
                            key: `mode_${modeKeyStr}`,
                            isBtn: true,
                            color: currentToolModeStr === modeKeyStr ? "main" : "gray_4",
                            styleExt: {
                              margin: `${getSize(0)}rem`
                            },
                            ext: {
                              onclick: async () => {
                                try {
                                  await updateListSessionAfn(
                                    { chatData, settingData, m },
                                    boundListId,
                                    { toolAccessMode: modeKeyStr }
                                  )
                                } catch (err) {
                                  console.error("[acpWorkbench/AcpChatInputBar] 切换工具权限模式失败:", err)
                                }
                              }
                            }
                          },
                          modeLabelStr
                        ))
                      ),

                      // 附加阶段指令分段槽（无附加 / 调查并讨论 / 规划任务 / 执行任务）
                      stageOptionsArr.length > 0
                        ? m(
                            Tag,
                            {
                              color: "gray_4",
                              styleExt: {
                                margin: `${getSize(0)}rem`,
                                padding: `${getSize(1)}rem`,
                                height: "unset",
                                display: "inline-flex",
                                alignItems: "center"
                              }
                            },
                            stageOptionsArr.map((optObj) => m(
                              Tag,
                              {
                                key: `stage_${optObj.value}`,
                                isBtn: true,
                                color: currentWorkStageStr === optObj.value ? "pink_1" : "gray_4",
                                styleExt: {
                                  margin: `${getSize(0)}rem`
                                },
                                ext: {
                                  onclick: async () => {
                                    try {
                                      const updateObj = {
                                        workStage: optObj.value,
                                        toolAccessMode: optObj.value === "调查并讨论" ? "readOnly" : "readWrite"
                                      }
                                      await updateListSessionAfn(
                                        { chatData, settingData, m },
                                        boundListId,
                                        updateObj
                                      )
                                    } catch (err) {
                                      console.error("[acpWorkbench/AcpChatInputBar] 切换附加阶段失败:", err)
                                    }
                                  }
                                }
                              },
                              optObj.label
                            ))
                          )
                        : null
                    ]
                  )
                : null
            ]
          ),

          // 附件预览区（1:1 复刻 ChatInputBar.js L477-625）
          sessionObj && sessionObj.attachments.length > 0
            ? m(
                "",
                {
                  style: {
                    display: "flex",
                    gap: `${getSize(2)}rem`,
                    margin: `${getSize(3)}rem ${getSize(0)}rem ${getSize(0)}rem ${getSize(0)}rem`,
                    flexWrap: "wrap"
                  }
                },
                sessionObj.attachments.map((attachObj, idxNum) => {
                  const isImgBool = /\.(jpg|jpeg|png|gif|webp)$/i.test(String(attachObj.url || attachObj.id || ""))
                  return m(
                    "",
                    {
                      key: `att_${attachObj.id || idxNum}`,
                      style: {
                        position: "relative",
                        width: isImgBool ? `${getSize(16)}rem` : "auto",
                        minWidth: `${getSize(16)}rem`,
                        height: `${getSize(16)}rem`,
                        display: "flex",
                        alignItems: "center",
                        padding: `${getSize(0)}rem`,
                        background: `${getColor("gray_3").back}e0`,
                        borderRadius: `${getSize(8)}rem`,
                        border: `${getSize(0.25)}rem solid ${getColor("main").back}`,
                        cursor: "pointer"
                      },
                      onclick: () => {
                        if (chatData && typeof chatData.quoteAttachId === "function") {
                          chatData.quoteAttachId(attachObj.id)
                        }
                      }
                    },
                    [
                      isImgBool
                        ? m("img", {
                            src: attachObj.url,
                            title: trs("输入栏/提示/点击引用附件", {
                              cn: "点击插入附件到光标位置",
                              en: "Click to insert attachment at cursor"
                            }),
                            style: {
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                              borderRadius: `${getSize(8)}rem`,
                              display: "block"
                            }
                          })
                        : m(
                            "",
                            {
                              style: {
                                display: "flex",
                                alignItems: "center",
                                gap: `${getSize(1)}rem`,
                                margin: `${getSize(0)}rem ${getSize(2)}rem`,
                                color: getColor("gray_3").front,
                                maxWidth: `${getSize(38)}rem`
                              }
                            },
                            [
                              iconPark
                                ? m.trust(
                                    iconPark.getIcon("Paperclip", {
                                      fill: getColor("gray_3").front,
                                      size: `${getSize(4)}rem`
                                    })
                                  )
                                : null,
                              m(
                                "span",
                                {
                                  style: {
                                    fontSize: `${getSize(3)}rem`,
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis"
                                  }
                                },
                                attachObj.id
                              )
                            ]
                          ),

                      attachObj.status === "uploading"
                        ? m(
                            "",
                            {
                              style: {
                                position: "absolute",
                                inset: `${getSize(0)}rem`,
                                background: "rgba(0,0,0,0.6)",
                                borderRadius: `${getSize(8)}rem`,
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                justifyContent: "center",
                                zIndex: 1
                              }
                            },
                            [
                              m(
                                "span",
                                {
                                  style: {
                                    fontSize: `${getSize(3)}rem`,
                                    color: getColor("pink_1").front
                                  }
                                },
                                `${attachObj.progress || 0}%`
                              )
                            ]
                          )
                        : null,

                      m(
                        "",
                        {
                          style: {
                            position: "absolute",
                            top: `-${getSize(2)}rem`,
                            right: `-${getSize(2)}rem`,
                            background: getColor("pink_1").back,
                            color: getColor("pink_1").front,
                            borderRadius: "50%",
                            width: `${getSize(4)}rem`,
                            height: `${getSize(4)}rem`,
                            fontSize: `${getSize(3)}rem`,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: "pointer",
                            boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0,0,0,0.35)`,
                            zIndex: 2
                          },
                          onclick: async (e) => {
                            e.stopPropagation()
                            if (attachObj.xhr && attachObj.status === "uploading") {
                              attachObj.xhr.abort()
                            }
                            if (attachObj.status === "done" || !attachObj.status) {
                              try {
                                await m.request({
                                  url: "/api/attachments/del",
                                  method: "POST",
                                  body: { id: attachObj.id }
                                })
                              } catch (err) {
                                console.error("[acpWorkbench/AcpChatInputBar] 删除附件失败:", err)
                              }
                            }
                            if (sessionObj) {
                              const quoteTxtStr = ` [attachid:${attachObj.id}] `
                              const curStr = String(sessionObj.inputText || "")
                              const nextStr = curStr.includes(quoteTxtStr)
                                ? curStr.replace(quoteTxtStr, "")
                                : curStr.replace(`[attachid:${attachObj.id}]`, "")
                              if (editorInstObj && typeof editorInstObj.setText === "function") {
                                editorInstObj.setText(nextStr)
                              } else {
                                sessionObj.inputText = nextStr
                              }
                            }
                            sessionObj.attachments.splice(idxNum, 1)
                            m.redraw()
                          }
                        },
                        "×"
                      )
                    ]
                  )
                })
              )
            : null,

          // 引用区（1:1 复刻 ChatInputBar.js L627-652）
          sessionObj && sessionObj.quotes.length > 0
            ? m(
                Box,
                {
                  style: {
                    margin: `${getSize(3)}rem ${getSize(0)}rem ${getSize(0)}rem ${getSize(0)}rem`,
                    padding: `${getSize(0)}rem`,
                    display: "flex",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: `${getSize(1)}rem`
                  }
                },
                sessionObj.quotes.map((quoteObj) => m(
                  iconTag,
                  {
                    key: `q_${quoteObj.uuid}`,
                    iconName: "Quote",
                    bgColor: getColor("yellow_1").back,
                    fgColor: getColor("yellow_1").front,
                    ext: {
                      onclick: () => {
                        if (sessionObj) {
                          sessionObj.quotes = sessionObj.quotes.filter((itemObj) => itemObj.uuid !== quoteObj.uuid)
                          m.redraw()
                        }
                      }
                    }
                  },
                  String(quoteObj.uuid || "").slice(0, 7)
                ))
              )
            : null,

          // 第二行：原生 ChatInputEditor
          m(
            "form",
            {
              onsubmit: (e) => {
                e.preventDefault()
                handleSubmitAfn()
              },
              style: {
                display: "flex",
                marginTop: `${getSize(3)}rem`
              }
            },
            [
              ChatInputEditor && listIdNum > 0
                ? m(ChatInputEditor, {
                    listId: listIdNum,
                    onReady: (instObj) => {
                      editorInstObj = instObj
                      if (typeof onEditorReady === "function") {
                        onEditorReady(instObj)
                      }
                    },
                    placeholder: isConnected
                      ? trs("ACP工作台/输入框/占位", {
                          cn: "输入消息、输入 / 唤起快捷菜单、粘贴图片或 Enter 发送...",
                          en: "Type a message, / for commands, paste images, or press Enter..."
                        })
                      : trs("ACP工作台/输入框/未连接占位", {
                          cn: "输入消息或 Enter 发送（未连接时将自动连接 ACP 代理）...",
                          en: "Type a message or press Enter (will auto-connect ACP agent)..."
                        }),
                    onsubmit: (e) => {
                      if (e && typeof e.preventDefault === "function") {
                        e.preventDefault()
                      }
                      handleSubmitAfn()
                    },
                    style: {
                      width: "100%",
                      flex: 1,
                      minHeight: `${getSize(20)}rem`,
                      maxHeight: `${getSize(50)}rem`,
                      boxSizing: "border-box",
                      background: `${getColor("brown_4").back}99`,
                      color: getColor("brown_4").front,
                      borderRadius: `${getSize(8)}rem`,
                      padding: `${getSize(2)}rem ${getSize(5)}rem`
                    }
                  })
                : m("textarea", {
                    value: fallbackInputStr,
                    rows: 3,
                    placeholder: trs("ACP工作台/输入框/占位", {
                      cn: "输入消息，Enter 发送...",
                      en: "Type a message..."
                    }),
                    oninput: (e) => {
                      if (typeof onFallbackInput === "function") {
                        onFallbackInput(e.target.value)
                      }
                    },
                    onkeydown: (e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault()
                        handleSubmitAfn()
                      }
                    },
                    style: {
                      width: "100%",
                      flex: 1,
                      minHeight: `${getSize(20)}rem`,
                      maxHeight: `${getSize(50)}rem`,
                      boxSizing: "border-box",
                      background: `${getColor("brown_4").back}99`,
                      color: getColor("brown_4").front,
                      border: "none",
                      borderRadius: `${getSize(8)}rem`,
                      padding: `${getSize(2)}rem ${getSize(5)}rem`,
                      outline: "none",
                      resize: "vertical"
                    }
                  })
            ]
          ),

          // 第三行：工具栏（+ 快捷命令菜单 + ACP 模型胶囊 + 更多参数 ChatSendParams + 设置 + 日志 + 发送/停止）
          m(
            "",
            {
              style: {
                display: "flex",
                margin: `${getSize(3)}rem ${getSize(0)}rem ${getSize(0)}rem ${getSize(0)}rem`,
                flexWrap: "wrap",
                gap: `${getSize(1)}rem`,
                alignItems: "center"
              }
            },
            [
              // 1. + 号按钮：直接调用原生 ChatInputEditor.openSlashMenu()（全量借用主系统 ChatSlashMenu）
              m(iconTag, {
                iconName: "Plus",
                bgColor: getColor("main").back,
                fgColor: getColor("main").front,
                iconConfig: {
                  size: `${getSize(5)}rem`
                },
                styleExt: {
                  margin: `${getSize(0)}rem`,
                  marginLeft: `${getSize(0)}rem`,
                  marginRight: `${getSize(0)}rem`,
                  padding: `${getSize(2)}rem`,
                  borderRadius: "50%",
                  justifyContent: "center",
                  aspectRatio: "1 / 1",
                  cursor: "pointer"
                },
                ext: {
                  title: trs("输入栏/按钮/快捷命令", {
                    cn: "快捷命令与附件（附件 / 计划书 / 技能 / 模式 / 权限）",
                    en: "Commands & Attachments"
                  }),
                  onpointerdown: (e) => {
                    if (e.pointerType !== "touch") {
                      e.preventDefault()
                    }
                  },
                  onclick: () => {
                    if (editorInstObj && typeof editorInstObj.openSlashMenu === "function") {
                      editorInstObj.openSlashMenu()
                    }
                  }
                }
              }),

              // 2. 模型选择 + 终端连体胶囊（1:1 对齐标准 ChatInputBar）
              m(
                "",
                {
                  style: {
                    display: "inline-flex",
                    alignItems: "center"
                  }
                },
                [
                  m(
                    iconTag,
                    {
                      bgColor: getColor("gray_2").back,
                      fgColor: getColor("gray_2").front,
                      iconName: "RobotOne",
                      styleExt: {
                        position: "relative",
                        margin: `${getSize(0)}rem`,
                        marginLeft: `${getSize(0)}rem`,
                        marginRight: `${getSize(0)}rem`,
                        borderTopRightRadius: `${getSize(0)}rem`,
                        borderBottomRightRadius: `${getSize(0)}rem`,
                        cursor: "pointer"
                      },
                      ext: {
                        title: trs("ACP工作台/底栏/选择模型", {
                          cn: "选择 ACP 代理模型",
                          en: "Select ACP model"
                        }),
                        onclick: (e) => {
                          if (typeof onOpenModelMenu === "function") {
                            onOpenModelMenu(e)
                          }
                        }
                      }
                    },
                    [
                      m(
                        "span",
                        {
                          style: {
                            marginRight: `${getSize(0.5)}rem`,
                            maxWidth: `${getSize(20)}rem`,
                            display: "inline-block",
                            verticalAlign: "bottom",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            fontSize: `${getSize(3)}rem`
                          }
                        },
                        currentModelLabel || trs("ACP工作台/底栏/默认模型", {
                          cn: "默认模型",
                          en: "Default Model"
                        })
                      ),
                      iconPark
                        ? m.trust(
                            iconPark.getIcon("Down", {
                              fill: getColor("yellow_1").front,
                              size: `${getSize(4)}rem`
                            })
                          )
                        : null
                    ]
                  ),

                  m(iconTag, {
                    iconName: "Terminal",
                    bgColor: getColor("gray_2").back,
                    fgColor: getColor("gray_2").front,
                    styleExt: {
                      margin: `${getSize(0)}rem`,
                      marginLeft: `${getSize(0)}rem`,
                      marginRight: `${getSize(0)}rem`,
                      borderTopLeftRadius: `${getSize(0)}rem`,
                      borderBottomLeftRadius: `${getSize(0)}rem`,
                      justifyContent: "center",
                      cursor: "pointer"
                    },
                    ext: {
                      title: trs("输入栏/按钮/终端", {
                        cn: "终端",
                        en: "Terminal"
                      }),
                      onclick: async () => {
                        try {
                          await settingData.fnCall("appLaunch", ["terminal"])
                        } catch (err) {
                          console.error("[acpWorkbench/AcpChatInputBar] 打开终端失败:", err)
                        }
                      }
                    }
                  })
                ]
              ),

              // 3. 设置按钮（纯图标、正圆形，顺序与标准栏一致排在「更多」前）
              m(iconTag, {
                iconName: "Setting",
                bgColor: getColor("gray_2").back,
                fgColor: getColor("gray_2").front,
                styleExt: {
                  margin: `${getSize(0)}rem`,
                  marginLeft: `${getSize(0)}rem`,
                  marginRight: `${getSize(0)}rem`,
                  padding: `${getSize(1)}rem`,
                  borderRadius: "50%",
                  justifyContent: "center",
                  aspectRatio: "1 / 1",
                  cursor: "pointer"
                },
                ext: {
                  title: trs("ACP工作台/菜单/设置", {
                    cn: "设置与MCP",
                    en: "Settings & MCP"
                  }),
                  onclick: () => {
                    if (typeof onOpenSettings === "function") {
                      onOpenSettings()
                    }
                  }
                }
              }),

              // 4. 更多按钮（运行期工具权限 ChatSendParams，正圆按钮）
              m(iconTag, {
                iconName: "More",
                bgColor: sessionObj && sessionObj.thinkControl ? getColor("yellow_1").back : getColor("gray_2").back,
                fgColor: sessionObj && sessionObj.thinkControl ? getColor("yellow_1").front : getColor("gray_2").front,
                styleExt: {
                  margin: `${getSize(0)}rem`,
                  marginLeft: `${getSize(0)}rem`,
                  marginRight: `${getSize(0)}rem`,
                  padding: `${getSize(1)}rem`,
                  borderRadius: "50%",
                  justifyContent: "center",
                  aspectRatio: "1 / 1",
                  cursor: "pointer"
                },
                ext: {
                  title: trs("输入栏/按钮/更多", {
                    cn: "更多",
                    en: "More"
                  }),
                  onclick: handleOpenSendParams
                }
              }),

              // 5. 运行日志按钮（纯图标、正圆形）
              m(iconTag, {
                iconName: "DocDetail",
                bgColor: getColor("gray_2").back,
                fgColor: getColor("gray_2").front,
                styleExt: {
                  margin: `${getSize(0)}rem`,
                  marginLeft: `${getSize(0)}rem`,
                  marginRight: `${getSize(0)}rem`,
                  padding: `${getSize(1)}rem`,
                  borderRadius: "50%",
                  justifyContent: "center",
                  aspectRatio: "1 / 1",
                  cursor: "pointer"
                },
                ext: {
                  title: trs("ACP工作台/菜单/日志", {
                    cn: "运行日志",
                    en: "Runtime Logs"
                  }),
                  onclick: () => {
                    if (typeof onOpenLogs === "function") {
                      onOpenLogs()
                    }
                  }
                }
              }),

              // 6. 最右侧：1:1 复刻标准灰色大胶囊三段式（快捷提示下拉箭头 | 回复中黄色正圆暂停 | 粉色正圆发送）
              m(
                "",
                {
                  style: {
                    display: "inline-flex",
                    alignItems: "center",
                    gap: `${getSize(1 / 2)}rem`,
                    marginLeft: "auto",
                    padding: `${getSize(1)}rem`,
                    background: getColor("gray_2").back,
                    borderRadius: `${getSize(8)}rem`
                  }
                },
                [
                  m(iconTag, {
                    iconName: "Down",
                    bgColor: compactionSuspected ? getColor("yellow_1").back : "transparent",
                    fgColor: compactionSuspected ? getColor("yellow_1").front : getColor("gray_2").front,
                    iconConfig: {
                      size: `${getSize(4)}rem`
                    },
                    styleExt: {
                      margin: `${getSize(0)}rem`,
                      marginLeft: `${getSize(0)}rem`,
                      marginRight: `${getSize(0)}rem`,
                      padding: `${getSize(1)}rem`,
                      borderRadius: "50%",
                      justifyContent: "center",
                      aspectRatio: "1 / 1",
                      cursor: "pointer"
                    },
                    ext: {
                      title: trs("ACP工作台/底栏/更多快捷提示", {
                        cn: "快捷提示词",
                        en: "Quick Prompts"
                      }),
                      onclick: (e) => {
                        if (typeof onOpenQuickPromptMenu === "function") {
                          onOpenQuickPromptMenu(e)
                        }
                      }
                    }
                  }),

                  isPrompting
                    ? m(iconTag, {
                        iconName: "PauseOne",
                        bgColor: getColor("yellow_1").back,
                        fgColor: getColor("yellow_1").front,
                        iconConfig: {
                          size: `${getSize(5)}rem`
                        },
                        styleExt: {
                          margin: `${getSize(0)}rem`,
                          marginLeft: `${getSize(0)}rem`,
                          marginRight: `${getSize(0)}rem`,
                          padding: `${getSize(2)}rem`,
                          borderRadius: "50%",
                          justifyContent: "center",
                          aspectRatio: "1 / 1",
                          cursor: "pointer"
                        },
                        ext: {
                          title: trs("聊天界面/词汇/暂停", {
                            cn: "暂停",
                            en: "Pause"
                          }),
                          onclick: () => {
                            if (typeof onCancelPrompt === "function") {
                              onCancelPrompt()
                            }
                          }
                        }
                      })
                    : null,

                  m(iconTag, {
                    iconName: "Send",
                    bgColor: boundListId > 0 ? getColor("pink_1").back : getColor("gray_2").back,
                    fgColor: boundListId > 0 ? getColor("pink_1").front : getColor("gray_2").front,
                    iconConfig: {
                      size: `${getSize(5)}rem`
                    },
                    styleExt: {
                      margin: `${getSize(0)}rem`,
                      marginLeft: `${getSize(0)}rem`,
                      marginRight: `${getSize(0)}rem`,
                      padding: `${getSize(2)}rem`,
                      borderRadius: "50%",
                      justifyContent: "center",
                      aspectRatio: "1 / 1",
                      cursor: boundListId > 0 ? "pointer" : "not-allowed",
                      opacity: boundListId > 0 ? 1 : 0.65
                    },
                    ext: {
                      title: isConnected
                        ? trs("输入栏/按钮/发送", {
                            cn: "发送",
                            en: "Send"
                          })
                        : trs("ACP工作台/底栏/连接并发送", {
                            cn: "自动连接 ACP 并发送消息",
                            en: "Auto-connect ACP & Send"
                          }),
                      onclick: () => {
                        if (boundListId > 0) {
                          handleSubmitAfn()
                        }
                      }
                    }
                  })
                ]
              )
            ]
          )
        ]
      )
    }
  }
}
