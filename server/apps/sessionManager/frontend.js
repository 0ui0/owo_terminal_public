import sessionManagerData from "./sessionManagerData.js"

export default ({
  appId,
  m,
  Notice,
  ioSocket,
  commonData,
  chatData,
  settingData,
  Box,
  Tag,
  iconTag,
  iconPark,
  getColor,
  getSize,
  AutoForm,
  FormItem,
  ChatToolSelect,
  trs
}) => {
  // === State ===
  let sessionList = []
  let isLoadingBool = false
  let pollTimerNum = 0
  let containerWidthNum = window.innerWidth
  let resizeObserverObj = null

  // === Actions ===
  const fetchList = async (silentBool = false) => {
    if (!silentBool) {
      isLoadingBool = true
    }
    m.redraw()
    try {
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "list",
        {}
      ])
      if (resObj.ok) {
        sessionList = resObj.data
      }
    } catch (err) {
      console.error("[sessionManager] 获取会话列表失败:", err)
    } finally {
      isLoadingBool = false
      m.redraw()
    }
  }

  const showSession = async (listIdNum) => {
    try {
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "show",
        {
          listId: listIdNum
        }
      ])
      if (!resObj.ok) {
        Notice.launch({
          msg: resObj.msg,
          color: "red"
        })
      }
    } catch (err) {
      console.error("[sessionManager] 唤起会话窗口失败:", err)
    }
  }

  // 关闭指定 listId 的会话窗口（若已打开）
  const closeAgentWindow = (listIdNum) => {
    Notice.closeTab("agent_" + listIdNum)
  }

  const delSession = async (listIdNum, nameStr) => {
    Notice.launch({
      tip: trs("会话管理器/弹窗/删除标题", {
        cn: "删除会话",
        en: "Delete Session"
      }),
      appType: "sessionManager",
      icon: "icon.svg",
      msg: trs("会话管理器/弹窗/删除确认", {
        cn: `确定要删除会话「${nameStr}」(ID: ${listIdNum}) 吗？\n该会话的全部消息将被永久清除，且不可恢复！`,
        en: `Delete session "${nameStr}" (ID: ${listIdNum})?\nAll messages in this session will be permanently removed and cannot be recovered.`
      }),
      confirm: async () => {
        try {
          const resObj = await settingData.fnCall("appDispatch", [
            appId,
            "del",
            {
              listId: listIdNum
            }
          ])
          if (resObj.ok) {
            Notice.launch({
              msg: resObj.msg,
              color: "green"
            })
            closeAgentWindow(listIdNum)
            await fetchList(true)
          } else {
            Notice.launch({
              msg: resObj.msg,
              color: "red"
            })
          }
        } catch (err) {
          console.error("[sessionManager] 删除会话失败:", err)
        }
      }
    })
  }
  // === 新建会话表单组件（Notice 弹窗内容）===
  // 完全参考 admin_page_main.js 标准范式：FormItem（标签）+ AutoForm（字段编辑器）
  const CreateSessionForm = (vnode) => {
    // formData 作为 AutoForm 数据源，字段值由 AutoForm 直接编辑
    const formData = {
      name: "",
      modelId: "",
      prompt: "",
      parentId: 0
    }
    // 默认工具：默认填入全部可见工具，可手动调整
    let allToolIdList = []
    let defaultToolIdList = []
    let toolsLoaded = false

    // 拉取全部可见工具作为白名单配置候选，并默认继承父会话的可继承工具
    const loadTools = async () => {
      const pId = Number(formData.parentId) || 0
      const [allRes, inheritRes] = await Promise.all([
        settingData.fnCall("getToolsList", [0, "all"]),
        settingData.fnCall("getToolsList", [pId, "inheritable"])
      ])
      if (allRes?.ok && Array.isArray(allRes.data)) {
        allToolIdList = allRes.data
        if (inheritRes?.ok && Array.isArray(inheritRes.data) && inheritRes.data.length > 0) {
          defaultToolIdList = inheritRes.data.map(tool => tool.id)
        } else {
          defaultToolIdList = allRes.data.map(tool => tool.id)
        }
      }
      m.redraw()
    }
    const enabledAgents = settingData.options.get("ai_aiList")?.filter(m => m.switch) || []
    let submitting = false

    const close = () => Notice.closeTab(vnode.attrs.noticeConfig.sign)
    const submit = async () => {
      // AutoForm 会把纯数字输入转成 number，统一 String() 包裹为字符串
      const nameStr = String(formData.name ?? "").trim()
      const promptStr = String(formData.prompt ?? "").trim()
      if (!nameStr) {
        Notice.launch({ msg: "请填写会话名称", color: "yellow" })
        return
      }
      submitting = true
      m.redraw()
      try {
        const res = await settingData.fnCall("appDispatch", [appId, "create", {
          name: nameStr,
          prompt: promptStr,
          parentId: Number(formData.parentId) || 0,
          modelId: formData.modelId,
          defaultTools: defaultToolIdList
        }])
        if (res.ok) {
          close()
          Notice.launch({ msg: res.msg, color: "green" })
          await fetchList(true)
        } else {
          Notice.launch({ msg: res.msg, color: "red" })
        }
      } catch (e) {
        console.error(e)
      } finally {
        submitting = false
        m.redraw()
      }
    }
    return {
      oninit() {
        if (toolsLoaded) return
        toolsLoaded = true
        loadTools()
      },
      view() {
        return m("", {
          style: {
            display: "flex",
            flexDirection: "column",
            width: "100%"
          }
        }, [
          m(FormItem, {
            label: "名称 *"
          }, [
            m(AutoForm, { dataObj: formData, dataName: "name", extEditMode: false })
          ]),
          // 模型字段：AutoForm 显示当前值，下拉框辅助改 formData.modelId
          m(FormItem, {
            label: "AI 模型配置"
          }, [
            m(AutoForm, { dataObj: formData, dataName: "modelId", extEditMode: false }),
            m("select", {
              onchange: (e) => { formData.modelId = e.target.value; m.redraw() },
              style: {
                width: "100%",
                borderRadius: "0.8rem",
                border: "0.15rem solid " + getColor("gray_1").front + "22",
                background: getColor("gray_3").back,
                color: getColor("gray_1").front,
                outline: "none",
                padding: "0.6rem 1rem",
                cursor: "pointer",
                marginTop: "0.6rem"
              }
            }, [
              m("option", { value: "" }, "继承父级模型"),
              enabledAgents.length === 0
                ? m("option", { value: "", disabled: true }, "无可用 AI 模型（请先在设置中开启）")
                : enabledAgents.map(item => m("option", { value: item.id, key: item.id }, item.name))
            ])
          ]),
          m(FormItem, {
            label: "提示词（可选）"
          }, [
            m(AutoForm, { dataObj: formData, dataName: "prompt", extEditMode: false })
          ]),
          m(FormItem, {
            label: "父级会话 ID（可选，默认主控AI）"
          }, [
            m(AutoForm, { dataObj: formData, dataName: "parentId", extEditMode: false })
          ]),
          m(FormItem, {
            label: "初始工具（可手动调整）"
          }, [
            m("", {
              style: {
                display: "flex",
                alignItems: "center",
                gap: "0.5rem",
                flexWrap: "wrap"
              }
            }, [
              m(Tag, {
                isBtn: true,
                color: "yellow_1",
                styleExt: {
                  margin: "0",
                  cursor: "pointer",
                  fontSize: "1.2rem",
                  padding: "0.4rem 1rem",
                  borderRadius: "3rem"
                },
                onclick: () => {
                  Notice.launch({
                    sign: "session_create_tool_modal",
                    tip: "选择允许使用的工具",
                    hideBtn: 2,
                    content: ChatToolSelect,
                    contentAttrs: {
                      toolsList: allToolIdList,
                      getSelectedList: () => defaultToolIdList,
                      onToggleTool: (toolId) => {
                        defaultToolIdList = defaultToolIdList.includes(toolId)
                          ? defaultToolIdList.filter(id => id !== toolId)
                          : [...defaultToolIdList, toolId]
                        m.redraw()
                      },
                      onSetAll: (idList) => {
                        defaultToolIdList = [...idList]
                        m.redraw()
                      }
                    }
                  })
                }
              }, `选择工具 (${defaultToolIdList.length})`)
            ]),
            m("div", {
              style: {
                fontSize: "1.2rem",
                opacity: 0.6,
                marginTop: "0.4rem"
              }
            }, `新会话将默认允许使用 ${defaultToolIdList.length} 个工具；创建后仍可在输入栏的「更多参数配置」中调整工具许可`)
          ]),
          m("", { style: { display: "flex", justifyContent: "flex-end", gap: "1rem" } }, [
            m(Box, {
              isBtn: true,
              color: "gray_4",
              onclick: close
            }, "取消"),
            m(Box, {
              isBtn: true,
              color: "green_1",
              onclick: submit
            }, submitting ? "创建中..." : "创建")
          ])
        ])
      }
    }
  }

  const openCreateForm = () => {
    Notice.launch({
      sign: "session_create_form",
      tip: "新建会话",
      appType: "sessionManager",
      content: CreateSessionForm,
      hideBtn: 2,
      useMinus: false,
      width: 480
    })
  }

  // === 编辑会话初始工具弹窗 ===
  const EditSessionForm = (vnode) => {
    const { listId, sessionData } = vnode.attrs
    let allToolIdList = []
    let defaultToolIdList = [...sessionData.defaultTools]
    let toolsLoaded = false
    let submitting = false

    const close = () => Notice.closeTab(vnode.attrs.noticeConfig.sign)

    const loadTools = async () => {
      try {
        const res = await settingData.fnCall("getToolsList", [0, "all"])
        if (res.ok) allToolIdList = res.data
      } catch (err) {
        console.error(err)
      }
      m.redraw()
    }

    const submit = async () => {
      submitting = true
      m.redraw()
      try {
        const res = await settingData.fnCall("appDispatch", [appId, "update", {
          listId,
          defaultTools: defaultToolIdList
        }])
        if (!res.ok) {
          Notice.launch({
            msg: res.msg,
            color: "red"
          })
          return
        }
        close()
        Notice.launch({
          msg: res.msg,
          color: "green"
        })
        await fetchList(true)
      } catch (err) {
        console.error(err)
      } finally {
        submitting = false
        m.redraw()
      }
    }

    return {
      oninit() {
        if (toolsLoaded) return
        toolsLoaded = true
        loadTools()
      },
      view() {
        return m(
          "",
          {
            style: {
              display: "flex",
              flexDirection: "column",
              gap: "1rem",
              width: "100%"
            }
          },
          [
            // 缓存穿透风险提示卡片（遵循 Box 颜色对齐）
            m(
              Box,
              {
                color: "yellow_1",
                style: {
                  fontSize: "1.2rem",
                  lineHeight: "1.6",
                  margin: "0"
                }
              },
              trs("会话管理器/编辑/穿透警示", {
                cn: "⚠️ 缓存穿透风险提示：修改会话初始工具底座（defaultTools）会改变底层 System Prompt 与工具签名哈希，将导致云端已有的 Prompt Cache（前缀缓存）彻底失效并重新计算。",
                en: "⚠️ Prompt Cache Invalidation Warning: Changing defaultTools will alter the System Prompt and tool signature hash, causing existing cloud KV cache to be recomputed."
              })
            ),

            // 只读项：会话名称
            m(
              FormItem,
              {
                label: trs("会话管理器/表单/名称", { cn: "会话名称", en: "Session Name" })
              },
              [
                m(
                  Box,
                  {
                    color: "gray_3",
                    style: {
                      margin: "0",
                      opacity: 0.7,
                      wordBreak: "break-all"
                    }
                  },
                  sessionData.name + (listId === 0
                    ? trs("会话管理器/标签/主会话", { cn: "（主会话）", en: " (Main)" })
                    : `（ID: ${listId}）`)
                )
              ]
            ),

            // 只读项：AI 模型
            m(
              FormItem,
              {
                label: trs("会话管理器/表单/模型只读", { cn: "AI 模型配置（只读）", en: "AI Model (Readonly)" })
              },
              [
                m(
                  Box,
                  {
                    color: "gray_3",
                    style: {
                      margin: "0",
                      opacity: 0.7,
                      wordBreak: "break-all"
                    }
                  },
                  sessionData.modelId || trs("会话管理器/选项/继承父级模型", { cn: "继承父级模型", en: "Inherit parent model" })
                )
              ]
            ),

            // 只读项：提示词
            m(
              FormItem,
              {
                label: trs("会话管理器/表单/提示词只读", { cn: "提示词（只读）", en: "Prompt (Readonly)" })
              },
              [
                m(
                  Box,
                  {
                    color: "gray_3",
                    style: {
                      margin: "0",
                      opacity: 0.7,
                      maxHeight: "12rem",
                      overflowY: "auto",
                      wordBreak: "break-all"
                    }
                  },
                  sessionData.prompt || trs("会话管理器/提示/无提示词", { cn: "（未配置特定提示词）", en: "(No specific prompt)" })
                )
              ]
            ),

            // 初始工具底座（唯一可编辑项）
            m(
              FormItem,
              {
                label: trs("会话管理器/表单/初始工具", { cn: "初始工具底座（defaultTools）", en: "Default Tools" })
              },
              [
                m(
                  "",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: "0.5rem",
                      flexWrap: "wrap"
                    }
                  },
                  [
                    m(
                      Tag,
                      {
                        isBtn: true,
                        color: "yellow_1",
                        onclick: () => {
                          Notice.launch({
                            sign: "session_edit_tool_modal",
                            tip: trs("会话管理器/弹窗/选择工具", { cn: "选择允许使用的工具", en: "Select Allowed Tools" }),
                            hideBtn: 2,
                            content: ChatToolSelect,
                            contentAttrs: {
                              toolsList: allToolIdList,
                              getSelectedList: () => defaultToolIdList,
                              onToggleTool: (toolId) => {
                                defaultToolIdList = defaultToolIdList.includes(toolId)
                                  ? defaultToolIdList.filter(id => id !== toolId)
                                  : [...defaultToolIdList, toolId]
                                m.redraw()
                              },
                              onSetAll: (idList) => {
                                defaultToolIdList = [...idList]
                                m.redraw()
                              }
                            }
                          })
                        }
                      },
                      trs("会话管理器/按钮/选择工具数", {
                        cn: `选择工具 (${defaultToolIdList.length})`,
                        en: `Select Tools (${defaultToolIdList.length})`
                      })
                    )
                  ]
                ),
                m(
                  "div",
                  {
                    style: {
                      fontSize: "1.2rem",
                      opacity: 0.6,
                      marginTop: "0.4rem"
                    }
                  },
                  trs("会话管理器/提示/工具生效说明", {
                    cn: `当前已选 ${defaultToolIdList.length} 个初始工具；保存后立即生效于该会话的大模型工具底座。`,
                    en: `${defaultToolIdList.length} tools selected; will take effect as the model's base tools upon saving.`
                  })
                )
              ]
            ),

            // 操作按钮
            m(
              "",
              {
                style: {
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "1rem",
                  marginTop: "0.5rem"
                }
              },
              [
                m(
                  Box,
                  {
                    isBtn: true,
                    color: "gray_4",
                    onclick: close
                  },
                  trs("通用/按钮/取消", { cn: "取消", en: "Cancel" })
                ),
                m(
                  Box,
                  {
                    isBtn: true,
                    color: "green_1",
                    onclick: submit
                  },
                  submitting
                    ? trs("通用/提示/保存中", { cn: "保存中...", en: "Saving..." })
                    : trs("会话管理器/按钮/保存初始工具", { cn: "保存初始工具", en: "Save Tools" })
                )
              ]
            )
          ]
        )
      }
    }
  }

  // 先向服务端预取会话数据，成功后才唤起编辑弹窗
  const openEditForm = async (listId) => {
    try {
      const res = await settingData.fnCall("appDispatch", [appId, "get", { listId }])
      if (!res.ok) {
        Notice.launch({
          msg: res.msg,
          color: "red"
        })
        return
      }
      Notice.launch({
        sign: "session_edit_form_" + listId,
        tip: "编辑会话",
        appType: "sessionManager",
        content: EditSessionForm,
        contentAttrs: {
          listId,
          sessionData: res.data
        },
        hideBtn: 2,
        useMinus: false,
        width: 480
      })
    } catch (err) {
      console.error(err)
    }
  }

  // === Instance Interface ===
  const instanceInterface = {
    onDispatch: (msg, callback) => {
      const done = (res) => { if (callback) callback(res) }
      if (msg.action === "getHTML") return done({ ok: true, data: document.body.innerHTML })
      done({ ok: true })
    }
  }

  // === Init ===
  const init = () => {
    sessionManagerData.addTool("commonData", commonData)
    sessionManagerData.registerInstances(appId, instanceInterface)
    if (commonData && commonData.registerApp) commonData.registerApp(appId, sessionManagerData)

    fetchList()
  }

  init()

  // === Render Helpers ===
  const SessionCard = (sessionObj, isNarrowBool) => {
    const isMainBool = sessionObj.listId === 0
    const avatarColorStr = isMainBool ? "main" : "gray_2"
    const statusDotColorStr = sessionObj.running ? "green_1" : "pink_1"

    return m(
      Box,
      {
        key: sessionObj.listId,
        color: "gray_3",
        isBlock: true,
        hasShadow: true,
        style: {
          margin: `${getSize(0)}rem`,
          padding: `${getSize(3)}rem`,
          borderRadius: `${getSize(8)}rem`,
          display: "flex",
          flexDirection: isNarrowBool ? "column" : "row",
          alignItems: isNarrowBool ? "stretch" : "center",
          gap: `${getSize(3)}rem`
        }
      },
      [
        // 左侧：40px 同心圆头像 + 两行精炼信息
        m(
          "",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: `${getSize(3)}rem`,
              flex: 1,
              minWidth: 0
            }
          },
          [
            m(
              "",
              {
                style: {
                  width: `${getSize(10)}rem`,
                  height: `${getSize(10)}rem`,
                  borderRadius: "50%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                  background: getColor(avatarColorStr).back,
                  color: getColor(avatarColorStr).front
                }
              },
              m.trust(
                iconPark.getIcon("RobotOne", {
                  size: `${getSize(5)}rem`,
                  fill: getColor(avatarColorStr).front
                })
              )
            ),
            m(
              "",
              {
                style: {
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  flexDirection: "column",
                  gap: `${getSize(0.5)}rem`
                }
              },
              [
                m(
                  "",
                  {
                    style: {
                      lineHeight: `${getSize(5)}rem`,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis"
                    }
                  },
                  sessionObj.name
                ),
                m(
                  "",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: `${getSize(1.5)}rem`,
                      fontSize: `${getSize(3)}rem`,
                      lineHeight: `${getSize(4)}rem`,
                      flexWrap: "wrap"
                    }
                  },
                  [
                    m(
                      "",
                      {
                        style: {
                          display: "inline-flex",
                          alignItems: "center",
                          gap: `${getSize(1)}rem`
                        }
                      },
                      [
                        m(
                          "",
                          {
                            style: {
                              width: `${getSize(1.5)}rem`,
                              height: `${getSize(1.5)}rem`,
                              borderRadius: "50%",
                              background: getColor(statusDotColorStr).back,
                              flexShrink: 0
                            }
                          }
                        ),
                        m(
                          "span",
                          {
                            style: {
                              opacity: 0.78
                            }
                          },
                          sessionObj.running
                            ? trs("会话管理器/状态/运行中", {
                                cn: "运行中",
                                en: "Running"
                              })
                            : trs("会话管理器/状态/已停止", {
                                cn: "已停止",
                                en: "Stopped"
                              })
                        )
                      ]
                    ),
                    sessionObj.replying
                      ? m(
                          "",
                          {
                            style: {
                              display: "inline-flex",
                              alignItems: "center",
                              gap: `${getSize(1)}rem`
                            }
                          },
                          [
                            m(
                              "",
                              {
                                style: {
                                  width: `${getSize(1.5)}rem`,
                                  height: `${getSize(1.5)}rem`,
                                  borderRadius: "50%",
                                  background: getColor("blue_1").back,
                                  flexShrink: 0
                                }
                              }
                            ),
                            m(
                              "span",
                              {
                                style: {
                                  opacity: 0.78
                                }
                              },
                              trs("会话管理器/状态/回复中", {
                                cn: "回复中",
                                en: "Replying"
                              })
                            )
                          ]
                        )
                      : null,
                    m(
                      "span",
                      {
                        style: {
                          opacity: 0.55
                        }
                      },
                      `· #${sessionObj.listId}`
                    ),
                    sessionObj.parentName && !isMainBool
                      ? m(
                          "span",
                          {
                            style: {
                              opacity: 0.55,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis"
                            }
                          },
                          `· ${sessionObj.parentName}`
                        )
                      : null
                  ]
                )
              ]
            )
          ]
        ),

        // 右侧：等高 32px 操作组（main 主操作胶囊 + gray_2 中性圆形次操作）
        m(
          "",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: isNarrowBool ? "flex-end" : "flex-start",
              gap: `${getSize(1)}rem`,
              flexShrink: 0
            }
          },
          [
            m(
              iconTag,
              {
                iconName: "PreviewOpen",
                isBtn: true,
                bgColor: getColor("main").back,
                fgColor: getColor("main").front,
                iconConfig: {
                  size: `${getSize(4)}rem`
                },
                styleExt: {
                  margin: `${getSize(0)}rem`,
                  marginLeft: `${getSize(0)}rem`,
                  marginRight: `${getSize(0)}rem`,
                  padding: `${getSize(1.5)}rem ${getSize(3)}rem`,
                  lineHeight: `${getSize(5)}rem`
                },
                ext: {
                  title: trs("会话管理器/按钮/打开窗口", {
                    cn: "打开会话窗口",
                    en: "Open Session Window"
                  }),
                  onclick: () => showSession(sessionObj.listId)
                }
              },
              [
                trs("会话管理器/按钮/打开", {
                  cn: "打开",
                  en: "Open"
                })
              ]
            ),
            m(
              Box,
              {
                isBtn: true,
                color: "gray_2",
                style: {
                  margin: `${getSize(0)}rem`,
                  padding: `${getSize(0)}rem`,
                  width: `${getSize(8)}rem`,
                  height: `${getSize(8)}rem`,
                  borderRadius: "50%",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center"
                },
                ext: {
                  title: trs("会话管理器/按钮/配置工具", {
                    cn: "配置初始工具",
                    en: "Configure Default Tools"
                  }),
                  onclick: () => openEditForm(sessionObj.listId)
                }
              },
              m.trust(
                iconPark.getIcon("SettingTwo", {
                  fill: getColor("gray_2").front,
                  size: `${getSize(4)}rem`
                })
              )
            ),
            !isMainBool
              ? m(
                  Box,
                  {
                    isBtn: true,
                    color: "gray_2",
                    style: {
                      margin: `${getSize(0)}rem`,
                      padding: `${getSize(0)}rem`,
                      width: `${getSize(8)}rem`,
                      height: `${getSize(8)}rem`,
                      borderRadius: "50%",
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center"
                    },
                    ext: {
                      title: trs("会话管理器/按钮/删除会话", {
                        cn: "删除会话",
                        en: "Delete Session"
                      }),
                      onclick: () => delSession(sessionObj.listId, sessionObj.name)
                    }
                  },
                  m.trust(
                    iconPark.getIcon("Delete", {
                      fill: getColor("gray_2").front,
                      size: `${getSize(4)}rem`
                    })
                  )
                )
              : null
          ]
        )
      ]
    )
  }

  return {
    oninit(vnode) {
      // 动态向窗口标题栏追加刷新按钮（严格成对使用 green_1 配色）
      const configObj = vnode.attrs.noticeConfig
      if (configObj) {
        if (!configObj.headerButtons) {
          configObj.headerButtons = []
        }
        const hasRefreshBool = configObj.headerButtons.some((btnObj) => btnObj.id === "session_manager_refresh")
        if (!hasRefreshBool) {
          configObj.headerButtons.push({
            id: "session_manager_refresh",
            icon: iconPark.getIcon("Refresh", {
              fill: getColor("green_1").front,
              size: `${getSize(4)}rem`
            }),
            color: getColor("green_1").back,
            onclick: (e) => {
              if (e && e.stopPropagation) {
                e.stopPropagation()
              }
              fetchList()
            }
          })
        }
      }

      // 定时轮询在组件挂载后启动，与 onremove 成对回收，避免孤儿定时器
      if (!pollTimerNum) {
        pollTimerNum = setInterval(() => fetchList(true), 3000)
      }
    },
    oncreate(vnode) {
      const rootDom = vnode.dom
      containerWidthNum = rootDom.offsetWidth
      resizeObserverObj = new ResizeObserver((entriesArr) => {
        for (const entryObj of entriesArr) {
          const nextWidthNum = entryObj.contentRect.width
          if (Math.abs(nextWidthNum - containerWidthNum) > 5) {
            containerWidthNum = nextWidthNum
            m.redraw()
          }
        }
      })
      resizeObserverObj.observe(rootDom)
      m.redraw()
    },
    onremove() {
      sessionManagerData.unregisterInstances(appId, commonData)
      if (pollTimerNum) {
        clearInterval(pollTimerNum)
        pollTimerNum = 0
      }
      if (resizeObserverObj) {
        resizeObserverObj.disconnect()
        resizeObserverObj = null
      }
    },
    view() {
      const isNarrowBool = Boolean(window.Mob) || containerWidthNum < 340
      const runningCountNum = sessionList.filter((itemObj) => itemObj.running).length

      return m(
        "",
        {
          style: {
            flex: 1,
            width: "100%",
            height: "100%",
            overflowY: "auto",
            color: getColor("brown_2").front,
            display: "flex",
            flexDirection: "column"
          }
        },
        [
          m(
            "",
            {
              style: {
                flex: 1,
                display: "flex",
                flexDirection: "column",
                gap: `${getSize(3)}rem`,
                margin: `${getSize(4)}rem`
              }
            },
            [
              // 顶部栏：左侧静默纯文本统计 + 右侧唯一主操作胶囊
              m(
                "",
                {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: `${getSize(2)}rem`,
                    flexWrap: "wrap"
                  }
                },
                [
                  m(
                    "",
                    {
                      style: {
                        fontSize: `${getSize(3)}rem`,
                        lineHeight: `${getSize(4)}rem`,
                        opacity: 0.68
                      }
                    },
                    trs("会话管理器/统计/概览", {
                      cn: `共 ${sessionList.length} 个会话 · ${runningCountNum} 运行中`,
                      en: `${sessionList.length} sessions · ${runningCountNum} running`
                    })
                  ),
                  m(
                    iconTag,
                    {
                      iconName: "Plus",
                      isBtn: true,
                      bgColor: getColor("main").back,
                      fgColor: getColor("main").front,
                      iconConfig: {
                        size: `${getSize(4)}rem`
                      },
                      styleExt: {
                        margin: `${getSize(0)}rem`,
                        marginLeft: `${getSize(0)}rem`,
                        marginRight: `${getSize(0)}rem`,
                        padding: `${getSize(1.5)}rem ${getSize(3)}rem`,
                        lineHeight: `${getSize(5)}rem`
                      },
                      ext: {
                        onclick: openCreateForm
                      }
                    },
                    [
                      trs("会话管理器/按钮/新建会话", {
                        cn: "新建会话",
                        en: "New Session"
                      })
                    ]
                  )
                ]
              ),

              // 主体内容：加载态 / 空态 / 会话卡片列表
              sessionList.length === 0
                ? m(
                    Box,
                    {
                      color: "gray_3",
                      isBlock: true,
                      hasShadow: true,
                      style: {
                        flex: 1,
                        margin: `${getSize(0)}rem`,
                        padding: `${getSize(8)}rem`,
                        borderRadius: `${getSize(8)}rem`,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: `${getSize(3)}rem`
                      }
                    },
                    [
                      m.trust(
                        iconPark.getIcon(isLoadingBool ? "LoadingThree" : "Message", {
                          size: `${getSize(8)}rem`,
                          fill: getColor("gray_3").front
                        })
                      ),
                      m(
                        "",
                        {
                          style: {
                            opacity: 0.72
                          }
                        },
                        isLoadingBool
                          ? trs("会话管理器/状态/加载中", {
                              cn: "正在加载会话列表...",
                              en: "Loading sessions..."
                            })
                          : trs("会话管理器/空态/暂无会话", {
                              cn: "暂无子智能体会话",
                              en: "No agent sessions yet"
                            })
                      )
                    ]
                  )
                : m(
                    "",
                    {
                      style: {
                        display: "flex",
                        flexDirection: "column",
                        gap: `${getSize(3)}rem`
                      }
                    },
                    sessionList.map((sessionObj) => SessionCard(sessionObj, isNarrowBool))
                  )
            ]
          )
        ]
      )
    }
  }
}
