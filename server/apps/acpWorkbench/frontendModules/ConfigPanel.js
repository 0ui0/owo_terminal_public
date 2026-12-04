// ACP 工作台设置与 MCP 桥弹窗
// 视觉基准：server/apps/qqBot/frontendModules/FormWidgets.js 的 iOS Inset Grouped 分组卡片体系
//   + pureOwOUI 单一圆角 / 无描边 / 无字重 / 明度阶梯 + owo_skills/owodesign_guide
// 配色阶梯（三套主题下均成立，均 back/front 成对取用）：
//   画布     = gray_1（比卡片更暗，使卡片浮起）
//   分组卡片 = gray_4
//   输入控件 = gray_1（沉回画布色）
//   次操作按钮 = gray_1；主操作 = main
//
// 组件约定（对齐 owo_skills/coding_guide 与 qqBot/FormWidgets.js 项目风格）：
// 一、所有可复用渲染单元写成带 view 的闭包组件，禁止写成返回 vnode 的普通函数，
//     否则 vnode 无组件边界，diff 会向上冒泡到主 view。
// 二、m / Box / Tag / getColor / getSize 一律通过 vnode.attrs 显式传入，不做模块级注入、不中途添加属性。

// 纯值行：标签左对齐，值右对齐且严格单行超长省略，一行只允许一个右对齐元素
const ValueRow = () => ({
  view: (vnode) => {
    const { m, Box, getColor, getSize, label, value, bullet = null } = vnode.attrs

    return m(Box,
      {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: getSize(3) + "rem",
          background: "none",
          margin: getSize(0) + "rem",
          padding: getSize(2) + "rem 0",
          borderRadius: "0"
        }
      },
      [
        m("",
          {
            style: {
              flex: "none",
              lineHeight: getSize(5) + "rem"
            }
          },
          label
        ),
        m("",
          {
            style: {
              flex: "1",
              minWidth: "0",
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: getSize(1) + "rem"
            }
          },
          [
            bullet === null
              ? null
              : m("",
                {
                  style: {
                    width: getSize(2) + "rem",
                    height: getSize(2) + "rem",
                    borderRadius: "50%",
                    background: getColor(bullet).back,
                    flexShrink: 0
                  }
                },
                []
              ),
            m("",
              {
                style: {
                  minWidth: "0",
                  lineHeight: getSize(5) + "rem",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                  opacity: 0.85
                }
              },
              value
            )
          ]
        )
      ]
    )
  }
})

// 块内容行：首行标签（可带短说明）+ 右侧操作，内容独占下方整宽左对齐
const BlockRow = () => ({
  view: (vnode) => {
    const { m, Box, getSize, label, desc = "", action = null } = vnode.attrs

    return m(Box,
      {
        style: {
          display: "flex",
          flexDirection: "column",
          gap: getSize(1) + "rem",
          background: "none",
          margin: getSize(0) + "rem",
          padding: getSize(2) + "rem 0",
          borderRadius: "0"
        }
      },
      [
        m("",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: getSize(3) + "rem"
            }
          },
          [
            m("",
              {
                style: {
                  flex: "1",
                  minWidth: "0",
                  display: "flex",
                  alignItems: "baseline",
                  gap: getSize(2) + "rem"
                }
              },
              [
                m("",
                  {
                    style: {
                      flex: "none",
                      lineHeight: getSize(5) + "rem"
                    }
                  },
                  label
                ),
                desc === ""
                  ? null
                  : m("",
                    {
                      style: {
                        fontSize: getSize(3) + "rem",
                        lineHeight: getSize(4) + "rem",
                        opacity: 0.5,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap"
                      }
                    },
                    desc
                  )
              ]
            ),
            action
          ]
        ),
        vnode.children
      ]
    )
  }
})

// 表单行：标签（可带短说明）左对齐，输入控件右对齐
const FieldRow = () => ({
  view: (vnode) => {
    const { m, Box, getSize, label, desc = "", tagName, ext, extraStyle = {}, options = [] } = vnode.attrs

    return m(Box,
      {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: getSize(3) + "rem",
          background: "none",
          margin: getSize(0) + "rem",
          padding: getSize(2) + "rem 0",
          borderRadius: "0"
        }
      },
      [
        m("",
          {
            style: {
              flex: "none",
              minWidth: getSize(28) + "rem",
              display: "flex",
              flexDirection: "column",
              gap: getSize(0.5) + "rem"
            }
          },
          [
            m("",
              {
                style: {
                  lineHeight: getSize(5) + "rem"
                }
              },
              label
            ),
            desc === ""
              ? null
              : m("",
                {
                  style: {
                    fontSize: getSize(3) + "rem",
                    lineHeight: getSize(4) + "rem",
                    opacity: 0.55
                  }
                },
                desc
              )
          ]
        ),
        m("",
          {
            style: {
              flex: "1",
              minWidth: getSize(15) + "rem",
              maxWidth: getSize(65) + "rem",
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: getSize(2) + "rem"
            }
          },
          m(Box,
            {
              tagName,
              color: "gray_1",
              noValue: true,
              style: {
                flex: "1",
                minWidth: getSize(0) + "rem",
                margin: getSize(0) + "rem",
                padding: getSize(1) + "rem " + getSize(3) + "rem",
                borderRadius: getSize(8) + "rem",
                lineHeight: getSize(5) + "rem",
                textAlign: "left",
                outline: "none",
                ...extraStyle
              },
              ext
            },
            options
          )
        )
      ]
    )
  }
})

// 胶囊按钮：主操作 main，危险操作 pink_1，次操作 gray_1（在 gray_4 卡片内形成凹陷）
const Btn = () => ({
  view: (vnode) => {
    const { m, Tag, getSize, label, primary = false, danger = false, onclick = null } = vnode.attrs

    return m(Tag,
      {
        isBtn: true,
        color: primary ? "main" : danger ? "pink_1" : "gray_1",
        styleExt: {
          margin: getSize(0) + "rem",
          cursor: "pointer",
          flex: "none"
        },
        onclick
      },
      label
    )
  }
})

// 分组卡片（iOS Inset Grouped）：卡外无框小标题 + gray_4 卡体 + 行间发丝分割线 + 卡外无框脚注
const Group = () => ({
  view: (vnode) => {
    const { m, Box, getSize, title = "", footer = "" } = vnode.attrs

    const childArr = []
    const walk = (item) => {
      if (Array.isArray(item)) {
        item.forEach(walk)
      } else if (item !== null && item !== undefined && item !== false) {
        childArr.push(item)
      }
    }
    walk(vnode.children)

    return m("",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          gap: getSize(1) + "rem",
          margin: getSize(0) + "rem"
        }
      },
      [
        title === ""
          ? null
          : m("",
            {
              style: {
                padding: "0 " + getSize(4) + "rem",
                fontSize: getSize(3) + "rem",
                lineHeight: getSize(4) + "rem",
                opacity: 0.55
              }
            },
            title
          ),
        m(Box,
          {
            color: "gray_4",
            style: {
              margin: getSize(0) + "rem",
              padding: getSize(2) + "rem " + getSize(4) + "rem",
              borderRadius: getSize(8) + "rem",
              display: "flex",
              flexDirection: "column",
              gap: "0",
              overflow: "hidden"
            }
          },
          childArr.map((child, idxNum) => m("",
            {
              key: "row_" + idxNum,
              style: idxNum < childArr.length - 1
                ? {
                    borderBottom: getSize(0.25) + "rem solid rgba(0, 0, 0, 0.15)"
                  }
                : {}
            },
            child
          ))
        ),
        footer === ""
          ? null
          : m("",
            {
              style: {
                padding: "0 " + getSize(4) + "rem",
                fontSize: getSize(3) + "rem",
                lineHeight: getSize(4) + "rem",
                opacity: 0.45
              }
            },
            footer
          )
      ]
    )
  }
})

// 快捷提示词二级表单（无状态，值由父级闭包维护）
const PromptForm = () => ({
  view: (vnode) => {
    const { m, Box, getSize, labelValue, textValue, onLabelInput, onTextInput, titleStr, footerStr, labelStr, textStr, labelPlaceholder, textPlaceholder } = vnode.attrs

    return m("",
      {
        style: {
          flex: "1",
          minHeight: getSize(0) + "rem",
          display: "flex",
          flexDirection: "column",
          gap: getSize(3) + "rem",
          padding: getSize(3) + "rem",
          overflowY: "auto"
        }
      },
      m(Group,
        {
          m,
          Box,
          getSize,
          title: titleStr,
          footer: footerStr
        },
        [
          m(FieldRow,
            {
              m,
              Box,
              getSize,
              label: labelStr,
              tagName: "input[type=text]",
              ext: {
                value: labelValue,
                placeholder: labelPlaceholder,
                oninput: onLabelInput
              }
            }
          ),
          m(BlockRow,
            {
              m,
              Box,
              getSize,
              label: textStr
            },
            m(Box,
              {
                tagName: "textarea",
                color: "gray_1",
                noValue: true,
                style: {
                  minWidth: getSize(0) + "rem",
                  minHeight: getSize(24) + "rem",
                  margin: getSize(0) + "rem",
                  padding: getSize(3) + "rem " + getSize(4) + "rem",
                  borderRadius: getSize(8) + "rem",
                  lineHeight: getSize(5) + "rem",
                  textAlign: "left",
                  outline: "none",
                  resize: "vertical"
                },
                ext: {
                  value: textValue,
                  placeholder: textPlaceholder,
                  oninput: onTextInput
                }
              },
              []
            )
          )
        ]
      )
    )
  }
})

// 开关行（对齐 qqBot/FormWidgets.js SwitchRow：左侧标题说明，右侧药丸开关）
const SwitchRow = () => ({
  view: (vnode) => {
    const { m, Box, getSize, label, desc = "", value, onToggle } = vnode.attrs

    return m(Box,
      {
        style: {
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: getSize(3) + "rem",
          background: "none",
          margin: getSize(0) + "rem",
          padding: getSize(2) + "rem 0",
          borderRadius: "0"
        }
      },
      [
        m("",
          {
            style: {
              minWidth: "0",
              flex: "1"
            }
          },
          [
            m("",
              {
                style: {
                  lineHeight: getSize(5) + "rem"
                }
              },
              label
            ),
            desc === ""
              ? null
              : m("",
                {
                  style: {
                    fontSize: getSize(3) + "rem",
                    lineHeight: getSize(4) + "rem",
                    opacity: 0.55,
                    marginTop: getSize(0.5) + "rem"
                  }
                },
                desc
              )
          ]
        ),
        m(Box,
          {
            color: value ? "main" : "gray_1",
            style: {
              position: "relative",
              width: getSize(10) + "rem",
              height: getSize(5) + "rem",
              padding: "0",
              margin: getSize(0) + "rem",
              borderRadius: getSize(8) + "rem",
              flex: "none",
              cursor: "pointer",
              transition: "background 0.3s ease"
            },
            onclick: () => onToggle(!value)
          },
          m("",
            {
              style: {
                position: "absolute",
                top: getSize(0.5) + "rem",
                left: value ? getSize(5.5) + "rem" : getSize(0.5) + "rem",
                width: getSize(4) + "rem",
                height: getSize(4) + "rem",
                borderRadius: "50%",
                background: "currentColor",
                transition: "left 0.3s ease"
              }
            }
          )
        )
      ]
    )
  }
})

// 首条对话系统提示词只读全文预览弹窗
const SystemPromptPreview = () => ({
  view: (vnode) => {
    const { m, Box, getColor, getSize, contentStr, titleStr, footerStr, labelStr } = vnode.attrs

    return m("",
      {
        style: {
          flex: "1",
          minHeight: getSize(0) + "rem",
          minWidth: "min(88vw, " + getSize(115) + "rem)",
          display: "flex",
          flexDirection: "column",
          gap: getSize(3) + "rem",
          padding: getSize(3) + "rem",
          background: getColor("gray_1").back,
          color: getColor("gray_1").front,
          overflowY: "auto"
        }
      },
      m(Group,
        {
          m,
          Box,
          getSize,
          title: titleStr,
          footer: footerStr
        },
        m(BlockRow,
          {
            m,
            Box,
            getSize,
            label: labelStr
          },
          m(Box,
            {
              color: "gray_1",
              style: {
                minWidth: getSize(0) + "rem",
                maxHeight: getSize(80) + "rem",
                overflowY: "auto",
                margin: getSize(0) + "rem",
                padding: getSize(3) + "rem " + getSize(4) + "rem",
                borderRadius: getSize(8) + "rem",
                fontSize: getSize(3) + "rem",
                lineHeight: getSize(4.5) + "rem",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                userSelect: "text",
                opacity: 0.9
              }
            },
            contentStr
          )
        )
      )
    )
  }
})

export default () => {
  let activeTabStr = "agent"
  let draftGlobalObj = {}
  let draftInstObj = {}
  let argsTextByIdObj = {}
  let mcpPortTextStr = "0"
  let isSavingBool = false

  const cloneObj = (obj) => JSON.parse(JSON.stringify(obj))

  const getProfileArgsTextStr = (profileObj) => {
    if (argsTextByIdObj[profileObj.id] === undefined) {
      argsTextByIdObj[profileObj.id] = profileObj.args.join(" ")
    }
    return argsTextByIdObj[profileObj.id]
  }

  return {
    oninit(vnode) {
      activeTabStr = vnode.attrs.initialTab || "agent"
      draftGlobalObj = cloneObj(vnode.attrs.globalConfig)
      draftInstObj = cloneObj(vnode.attrs.instanceConfig)
      argsTextByIdObj = {}
      mcpPortTextStr = String(draftInstObj.mcpPort)
      isSavingBool = false

      const noticeConfigObj = vnode.attrs.noticeConfig
      noticeConfigObj.hideBtn = 0
      noticeConfigObj.confirm = async (dom, closeFn) => {
        if (isSavingBool) {
          return true
        }
        isSavingBool = true
        m.redraw()
        try {
          const parsedPortNum = Number(mcpPortTextStr)
          const safePortNum = Number.isInteger(parsedPortNum) && parsedPortNum >= 0 && parsedPortNum <= 65535
            ? parsedPortNum
            : 0
          const okBool = await vnode.attrs.onSave({
            defaultProfileId: draftGlobalObj.defaultProfileId,
            activeProfileId: draftInstObj.activeProfileId,
            mcpPort: safePortNum,
            extraSystemPrompt: draftGlobalObj.extraSystemPrompt,
            autoApproveOwoMcp: draftGlobalObj.autoApproveOwoMcp,
            profiles: draftGlobalObj.profiles,
            quickPrompts: draftGlobalObj.quickPrompts
          })
          if (!okBool) {
            return true
          }
          closeFn()
        } catch (err) {
          console.error("[acpWorkbench/ConfigPanel] 保存设置失败:", err)
          return true
        } finally {
          isSavingBool = false
          m.redraw()
        }
      }
    },

    view(vnode) {
      const {
        m,
        Box,
        Tag,
        Notice,
        comData,
        getColor,
        getSize,
        trs,
        boundListId,
        builtinSystemPrompt,
        builtinSystemPromptNoPersona,
        commandProbe,
        mcpEndpointUrl,
        mcpExposedTools,
        onOpenSendParams,
        onOpenSessionManager
      } = vnode.attrs

      const profilesArr = draftGlobalObj.profiles
      const activeProfileObj = profilesArr.find((pObj) => pObj.id === draftInstObj.activeProfileId) || profilesArr[0]
      const quickPromptsArr = draftGlobalObj.quickPrompts
      const trimmedExtraRuleStr = draftGlobalObj.extraSystemPrompt.trim()
      const hasExtraRuleBool = trimmedExtraRuleStr !== ""
      const effectiveBuiltinPromptStr = hasExtraRuleBool ? builtinSystemPromptNoPersona : builtinSystemPrompt
      const fullPreviewPromptStr = hasExtraRuleBool
        ? effectiveBuiltinPromptStr + "\n\n【管理员规则】\n" + trimmedExtraRuleStr
        : effectiveBuiltinPromptStr
      const hasBoundSessionBool = boundListId > 0
      const chatListObj = hasBoundSessionBool ? comData.getChatList(boundListId) : null
      const defaultToolsArr = chatListObj ? chatListObj.defaultTools : []
      const allowUseToolsArr = chatListObj ? chatListObj.allowUseTools : []
      const skipConfirmToolsArr = chatListObj ? chatListObj.skipConfirmTools : []
      const exposedToolsArr = mcpExposedTools
      const toolAccessModeStr = chatListObj ? chatListObj.toolAccessMode : "readWrite"
      const toolAccessModeTextStr = toolAccessModeStr === "readOnly"
        ? trs("ACP工作台/设置/模式只读", { cn: "只读", en: "Read only" })
        : toolAccessModeStr === "chatOnly"
          ? trs("ACP工作台/设置/模式仅聊天", { cn: "仅聊天", en: "Chat only" })
          : trs("ACP工作台/设置/模式读写", { cn: "工具读写", en: "Read & write" })

      // 快捷提示词二级表单弹窗（按 id 定位写回，防止编辑期间主列表删除导致写串或越界）
      const openPromptEditorNotice = (editIdxNum) => {
        const isNewBool = editIdxNum < 0
        const originObj = isNewBool
          ? {
              id: "qp_" + Date.now(),
              label: "",
              text: ""
            }
          : quickPromptsArr[editIdxNum]
        const targetIdStr = originObj.id
        let tempLabelStr = originObj.label
        let tempTextStr = originObj.text

        Notice.launch({
          sign: "acp_prompt_editor_" + boundListId + "_" + (isNewBool ? "new" : targetIdStr),
          tip: isNewBool
            ? trs(
                "ACP工作台/设置/新建快捷提示标题",
                {
                  cn: "新建快捷提示词",
                  en: "New Quick Prompt"
                }
              )
            : trs(
                "ACP工作台/设置/编辑快捷提示标题",
                {
                  cn: "编辑快捷提示词",
                  en: "Edit Quick Prompt"
                }
              ),
          hideBtn: 0,
          confirm: async (dom, closeFn) => {
            if (!tempLabelStr.trim() && !tempTextStr.trim()) {
              Notice.launch({
                msg: trs(
                  "ACP工作台/设置/提示内容不能为空",
                  {
                    cn: "请至少填写按钮标题或提示词正文",
                    en: "Please enter a label or prompt text"
                  }
                ),
                color: "yellow"
              })
              return true
            }
            const matchedIdxNum = quickPromptsArr.findIndex((itemObj) => itemObj.id === targetIdStr)
            if (isNewBool || matchedIdxNum < 0) {
              quickPromptsArr.push({
                id: isNewBool ? "qp_" + Date.now() : targetIdStr,
                label: tempLabelStr.trim(),
                text: tempTextStr
              })
            } else {
              quickPromptsArr[matchedIdxNum].label = tempLabelStr.trim()
              quickPromptsArr[matchedIdxNum].text = tempTextStr
            }
            m.redraw()
            closeFn()
          },
          content: () => ({
            view: () => m(PromptForm,
              {
                m,
                Box,
                getSize,
                labelValue: tempLabelStr,
                textValue: tempTextStr,
                onLabelInput: (e) => {
                  tempLabelStr = e.target.value
                },
                onTextInput: (e) => {
                  tempTextStr = e.target.value
                },
                titleStr: trs(
                  "ACP工作台/设置/提示词表单标题",
                  {
                    cn: "提示词内容",
                    en: "Prompt Content"
                  }
                ),
                footerStr: trs(
                  "ACP工作台/设置/弹窗编辑说明",
                  {
                    cn: "在这里暂存，回到主设置面板确认后才会生效。",
                    en: "Stage here, then confirm on the settings panel to apply."
                  }
                ),
                labelStr: trs(
                  "ACP工作台/设置/提示标题",
                  {
                    cn: "按钮标题",
                    en: "Button Label"
                  }
                ),
                textStr: trs(
                  "ACP工作台/设置/提示正文",
                  {
                    cn: "提示词正文",
                    en: "Prompt Content"
                  }
                ),
                labelPlaceholder: trs(
                  "ACP工作台/设置/提示标题占位",
                  {
                    cn: "例如：提醒用宅喵审批",
                    en: "e.g. Remind approval rule"
                  }
                ),
                textPlaceholder: trs(
                  "ACP工作台/设置/提示正文占位",
                  {
                    cn: "输入发送给 ACP 代理的完整提示内容...",
                    en: "Enter the full prompt text sent to ACP agent..."
                  }
                )
              }
            )
          })
        })
      }

      // 首条对话系统提示词只读全文预览弹窗（实时预览内置协议 + 当前管理员规则拼装效果）
      const openSystemPromptPreviewNotice = () => {
        Notice.launch({
          sign: "acp_system_prompt_preview_" + boundListId,
          tip: trs(
            "ACP工作台/设置/查看系统提示词标题",
            {
              cn: "首条对话系统提示词（只读预览）",
              en: "First-Turn System Prompt (Read-Only)"
            }
          ),
          hideBtn: 2,
          content: () => ({
            view: () => m(SystemPromptPreview,
              {
                m,
                Box,
                getColor,
                getSize,
                contentStr: fullPreviewPromptStr,
                titleStr: trs(
                  "ACP工作台/设置/系统提示词预览标题",
                  {
                    cn: "实际注入全文预览",
                    en: "Effective Injected Prompt Preview"
                  }
                ),
                footerStr: trs(
                  "ACP工作台/设置/系统提示词预览脚注",
                  {
                    cn: "内置系统协议由程序按当前运行平台实时生成（含临时脚本目录），不可手动修改；如需补充请编辑「管理员规则」。",
                    en: "Built-in protocol is generated dynamically per platform (including temp dir) and is read-only. Add custom rules in Admin Rules."
                  }
                ),
                labelStr: hasExtraRuleBool
                  ? trs(
                    "ACP工作台/设置/预览状态含规则",
                    {
                      cn: "内置协议（已省略默认设定/性格）+ 【管理员规则】",
                      en: "Built-in Protocol + Admin Rules"
                    }
                  )
                  : trs(
                    "ACP工作台/设置/预览状态默认",
                    {
                      cn: "内置 ACP 系统协议（含默认设定/性格）",
                      en: "Built-in ACP System Protocol"
                    }
                  )
              }
            )
          })
        })
      }

      const tabItemsArr = [
        {
          id: "agent",
          label: trs(
            "ACP工作台/设置/页签/代理",
            {
              cn: "代理配置",
              en: "Agent"
            }
          )
        },
        {
          id: "mcp",
          label: trs(
            "ACP工作台/设置/页签/MCP",
            {
              cn: "MCP 与权限",
              en: "MCP & Perms"
            }
          )
        },
        {
          id: "prompts",
          label: trs(
            "ACP工作台/设置/页签/快捷提示",
            {
              cn: "提示词",
              en: "Prompts"
            }
          )
        }
      ]

      return m("",
        {
          style: {
            flex: "1",
            minHeight: getSize(0) + "rem",
            minWidth: "min(88vw, " + getSize(115) + "rem)",
            display: "flex",
            flexDirection: "column",
            gap: getSize(3) + "rem",
            padding: getSize(3) + "rem",
            background: getColor("gray_1").back,
            color: getColor("gray_1").front,
            overflow: "hidden"
          }
        },
        [
          // 分段页签：槽用分组卡片同色 gray_4，选中项 main，圆角套圆角间距 getSize(1)
          m(Box,
            {
              color: "gray_4",
              style: {
                margin: getSize(0) + "rem",
                padding: getSize(1) + "rem",
                borderRadius: getSize(8) + "rem",
                display: "flex",
                gap: getSize(1) + "rem",
                flexShrink: 0
              }
            },
            tabItemsArr.map((navObj) => m(Box,
              {
                key: navObj.id,
                tagName: "div",
                isBtn: true,
                noValue: true,
                color: activeTabStr === navObj.id ? "main" : "gray_4",
                style: {
                  flex: "1",
                  minWidth: getSize(0) + "rem",
                  margin: getSize(0) + "rem",
                  padding: getSize(1) + "rem " + getSize(2) + "rem",
                  borderRadius: getSize(8) + "rem",
                  fontSize: getSize(3) + "rem",
                  lineHeight: getSize(4) + "rem",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  transition: "opacity 0.2s ease",
                  opacity: activeTabStr === navObj.id ? 1 : 0.72
                },
                onclick: () => {
                  activeTabStr = navObj.id
                  m.redraw()
                }
              },
              navObj.label
            ))
          ),

          // 内容滚动区
          m("",
            {
              style: {
                flex: "1",
                minHeight: getSize(0) + "rem",
                display: "flex",
                flexDirection: "column",
                gap: getSize(3) + "rem",
                overflowY: "auto"
              }
            },
            [
              // ===== 页签 1：代理配置 =====
              activeTabStr === "agent"
                ? m(Group,
                  {
                    m,
                    Box,
                    getSize,
                    footer: hasBoundSessionBool
                      ? trs(
                        "ACP工作台/设置/分组/代理脚注",
                        {
                          cn: "独立绑定标准会话 #" + boundListId + " · 修改后点击标题栏确认保存",
                          en: "Bound to Session #" + boundListId + ". Click confirm on the title bar to save."
                        }
                      )
                      : trs(
                        "ACP工作台/设置/分组/代理无会话脚注",
                        {
                          cn: "当前尚未选中会话（仅保存全局默认配置）· 修改后点击标题栏确认保存",
                          en: "No session selected (global settings only). Click confirm on the title bar to save."
                        }
                      )
                  },
                  [
                    m(FieldRow,
                      {
                        m,
                        Box,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/代理选择",
                          {
                            cn: "活跃代理预设",
                            en: "Active Profile"
                          }
                        ),
                        tagName: "select",
                        ext: {
                          value: draftInstObj.activeProfileId,
                          onchange: (e) => {
                            draftInstObj.activeProfileId = e.target.value
                            draftGlobalObj.defaultProfileId = e.target.value
                            m.redraw()
                          }
                        },
                        extraStyle: {
                          cursor: "pointer"
                        },
                        options: profilesArr.map((pObj) => m("option",
                          {
                            key: pObj.id,
                            value: pObj.id
                          },
                          pObj.name
                        ))
                      }
                    ),
                    m(ValueRow,
                      {
                        m,
                        Box,
                        getColor,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/探测状态",
                          {
                            cn: "命令路径探测",
                            en: "Command Probe"
                          }
                        ),
                        value: commandProbe.found
                          ? commandProbe.resolvedPath
                          : trs(
                            "ACP工作台/设置/未探测",
                            {
                              cn: "未在 PATH 中找到",
                              en: "Not found in PATH"
                            }
                          ),
                        bullet: commandProbe.found ? "green_1" : "yellow_1"
                      }
                    ),
                    m(FieldRow,
                      {
                        m,
                        Box,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/命令名",
                          {
                            cn: "可执行命令",
                            en: "Executable"
                          }
                        ),
                        desc: trs(
                          "ACP工作台/设置/命令简说明",
                          {
                            cn: "名称或绝对路径",
                            en: "Name or absolute path"
                          }
                        ),
                        tagName: "input[type=text]",
                        ext: {
                          value: activeProfileObj.command,
                          placeholder: "agy",
                          oninput: (e) => {
                            activeProfileObj.command = e.target.value
                            m.redraw()
                          }
                        }
                      }
                    ),
                    m(FieldRow,
                      {
                        m,
                        Box,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/启动参数",
                          {
                            cn: "启动参数",
                            en: "Arguments"
                          }
                        ),
                        desc: trs(
                          "ACP工作台/设置/参数简说明",
                          {
                            cn: "空格分隔",
                            en: "Space separated"
                          }
                        ),
                        tagName: "input[type=text]",
                        ext: {
                          value: getProfileArgsTextStr(activeProfileObj),
                          placeholder: "acp",
                          oninput: (e) => {
                            argsTextByIdObj[activeProfileObj.id] = e.target.value
                            activeProfileObj.args = String(e.target.value).split(/\s+/).filter(Boolean)
                            m.redraw()
                          }
                        }
                      }
                    ),
                    m(FieldRow,
                      {
                        m,
                        Box,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/MCP端口",
                          {
                            cn: "本地 MCP 端口",
                            en: "Local MCP Port"
                          }
                        ),
                        desc: trs(
                          "ACP工作台/设置/端口简说明",
                          {
                            cn: "0 = 自动分配",
                            en: "0 = auto"
                          }
                        ),
                        tagName: "input[type=number]",
                        ext: {
                          min: 0,
                          max: 65535,
                          value: mcpPortTextStr,
                          oninput: (e) => {
                            mcpPortTextStr = e.target.value
                            const parsedNum = Number(e.target.value)
                            draftInstObj.mcpPort = e.target.value === "" || !Number.isFinite(parsedNum)
                              ? 0
                              : parsedNum
                            m.redraw()
                          }
                        }
                      }
                    )
                  ]
                )
                : null,

              // ===== 页签 2：MCP 桥 =====
              activeTabStr === "mcp"
                ? m(Group,
                  {
                    m,
                    Box,
                    getSize,
                    title: trs(
                      "ACP工作台/设置/分组/MCP桥",
                      {
                        cn: "MCP 桥",
                        en: "MCP Bridge"
                      }
                    )
                  },
                  [
                    m(ValueRow,
                      {
                        m,
                        Box,
                        getColor,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/绑定会话",
                          {
                            cn: "绑定会话",
                            en: "Bound Session"
                          }
                        ),
                        value: chatListObj
                          ? chatListObj.name
                          : trs(
                            "ACP工作台/设置/未选择会话",
                            {
                              cn: "尚未选择 ACP 会话",
                              en: "No session selected"
                            }
                          ),
                        bullet: chatListObj ? "green_1" : "yellow_1"
                      }
                    ),
                    m(BlockRow,
                      {
                        m,
                        Box,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/MCP地址",
                          {
                            cn: "MCP HTTP 端点",
                            en: "MCP Endpoint"
                          }
                        ),
                        action: mcpEndpointUrl === ""
                          ? null
                          : m(Btn,
                            {
                              m,
                              Tag,
                              getSize,
                              label: trs(
                                "ACP工作台/通用/复制地址",
                                {
                                  cn: "复制",
                                  en: "Copy"
                                }
                              ),
                              onclick: async () => {
                                try {
                                  await navigator.clipboard.writeText(mcpEndpointUrl)
                                  Notice.launch({
                                    msg: trs(
                                      "ACP工作台/设置/已复制端点",
                                      {
                                        cn: "已复制 MCP 地址",
                                        en: "Copied MCP URL"
                                      }
                                    ),
                                    color: "green"
                                  })
                                } catch (err) {
                                  console.error("[acpWorkbench/ConfigPanel] 复制 MCP 端点失败:", err)
                                }
                              }
                            }
                          )
                      },
                      m("",
                        {
                          style: {
                            fontSize: getSize(3) + "rem",
                            lineHeight: getSize(4) + "rem",
                            wordBreak: "break-all",
                            opacity: mcpEndpointUrl === "" ? 0.45 : 0.8
                          }
                        },
                        mcpEndpointUrl === ""
                          ? trs(
                            "ACP工作台/设置/未启动",
                            {
                              cn: "未启动",
                              en: "Stopped"
                            }
                          )
                          : mcpEndpointUrl
                      )
                    )
                  ]
                )
                : null,

              // ===== 页签 2：工具权限 =====
              activeTabStr === "mcp"
                ? m(Group,
                  {
                    m,
                    Box,
                    getSize,
                    title: trs(
                      "ACP工作台/设置/工具权限标题",
                      {
                        cn: "工具权限",
                        en: "Tool Permissions"
                      }
                    ),
                    footer: trs(
                      "ACP工作台/设置/分组/权限脚注",
                      {
                        cn: "第一层底座在会话管理器修改以保留 KV Cache，第二层运行期策略随时可调",
                        en: "Edit Tier 1 in Session Manager to keep KV cache; Tier 2 is adjustable anytime"
                      }
                    )
                  },
                  [
                    m(ValueRow,
                      {
                        m,
                        Box,
                        getColor,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/第一层底座",
                          {
                            cn: "第一层 · 初始底座",
                            en: "Tier 1 · Default Tools"
                          }
                        ),
                        value: trs(
                          "ACP工作台/设置/第一层说明",
                          {
                            cn: "已暴露 " + exposedToolsArr.length + " / " + defaultToolsArr.length + " 项",
                            en: exposedToolsArr.length + " / " + defaultToolsArr.length + " exposed"
                          }
                        )
                      }
                    ),
                    m("",
                      {
                        style: {
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "center",
                          gap: getSize(1) + "rem",
                          padding: getSize(2) + "rem 0"
                        }
                      },
                      [
                        ...exposedToolsArr.map((toolIdStr) => m(Tag,
                          {
                            key: "tool_" + toolIdStr,
                            color: "gray_1",
                            styleExt: {
                              margin: getSize(0) + "rem",
                              opacity: allowUseToolsArr.length === 0 || allowUseToolsArr.includes(toolIdStr)
                                ? 0.82
                                : 0.42
                            }
                          },
                          toolIdStr
                        )),
                        m(Btn,
                          {
                            key: "btn_open_session_manager",
                            m,
                            Tag,
                            getSize,
                            label: trs(
                              "ACP工作台/设置/打开会话管理器",
                              {
                                cn: "会话管理器",
                                en: "Session Manager"
                              }
                            ),
                            primary: true,
                            onclick: () => {
                              onOpenSessionManager()
                            }
                          }
                        )
                      ]
                    ),
                    m(BlockRow,
                      {
                        m,
                        Box,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/第二层运行期",
                          {
                            cn: "第二层 · 运行期权限",
                            en: "Tier 2 · Runtime"
                          }
                        ),
                        action: hasBoundSessionBool
                          ? m(Btn,
                            {
                              m,
                              Tag,
                              getSize,
                              label: trs(
                                "ACP工作台/设置/打开运行期参数",
                                {
                                  cn: "配置权限",
                                  en: "Configure"
                                }
                              ),
                              primary: true,
                              onclick: () => {
                                onOpenSendParams()
                              }
                            }
                          )
                          : null
                      },
                      m("",
                        {
                          style: {
                            fontSize: getSize(3) + "rem",
                            lineHeight: getSize(4) + "rem",
                            opacity: 0.72
                          }
                        },
                        hasBoundSessionBool
                          ? trs(
                            "ACP工作台/设置/第二层摘要",
                            {
                              cn: toolAccessModeTextStr
                                + " · 允许 " + allowUseToolsArr.length + " 项"
                                + " · 免确认 " + skipConfirmToolsArr.length + " 项",
                              en: toolAccessModeTextStr
                                + " · " + allowUseToolsArr.length + " allowed"
                                + " · " + skipConfirmToolsArr.length + " auto-approved"
                            }
                          )
                          : trs(
                            "ACP工作台/设置/第二层未选会话",
                            {
                              cn: "请先在左侧选择或新建 ACP 会话后配置运行期权限",
                              en: "Select or create an ACP session first to configure runtime permissions"
                            }
                          )
                      )
                    ),
                    m(SwitchRow,
                      {
                        m,
                        Box,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/自动放行宅喵MCP",
                          {
                            cn: "自动放行宅喵 MCP 外壳权限",
                            en: "Auto-approve owo_workbench MCP"
                          }
                        ),
                        desc: trs(
                          "ACP工作台/设置/自动放行宅喵MCP说明",
                          {
                            cn: "自动通过外部 ACP 代理对 owo_workbench 工具的前置授权，由宅喵 MCP 桥与确认框统一审批（避免代理侧点拒绝直接中止对话）",
                            en: "Auto-allow ACP wrapper permission for owo_workbench MCP tools so 宅喵 handles real approval without aborting the turn"
                          }
                        ),
                        value: draftGlobalObj.autoApproveOwoMcp,
                        onToggle: (nextBool) => {
                          draftGlobalObj.autoApproveOwoMcp = nextBool
                          m.redraw()
                        }
                      }
                    )
                  ]
                )
                : null,

              // ===== 页签 3：首条对话系统提示词（内置只读 + 管理员规则独立文本框） =====
              activeTabStr === "prompts"
                ? m(Group,
                  {
                    m,
                    Box,
                    getSize,
                    title: trs(
                      "ACP工作台/设置/分组/首条系统提示词",
                      {
                        cn: "首条对话系统提示词",
                        en: "First-Turn System Prompt"
                      }
                    ),
                    footer: trs(
                      "ACP工作台/设置/分组/首条系统提示词脚注",
                      {
                        cn: "新建或重置 ACP 会话后的首条对话始终自动注入内置系统协议（实时拼接当前平台临时目录）并存入数据库；填写管理员规则后将省略默认设定/性格并追加至末尾。",
                        en: "Built-in system protocol (with live platform temp dir) is always injected on the first turn of each ACP session and saved to DB. Admin Rules append at the end and replace the default persona."
                      }
                    )
                  },
                  [
                    m(BlockRow,
                      {
                        m,
                        Box,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/系统提示词标签",
                          {
                            cn: "内置 ACP 系统协议",
                            en: "Built-in ACP Protocol"
                          }
                        ),
                        desc: trs(
                          "ACP工作台/设置/系统提示词只读字数",
                          {
                            cn: "只读 · " + effectiveBuiltinPromptStr.length + " 字",
                            en: "Read-only · " + effectiveBuiltinPromptStr.length + " chars"
                          }
                        ),
                        action: m(Btn,
                          {
                            m,
                            Tag,
                            getSize,
                            label: trs(
                              "ACP工作台/设置/查看系统提示词全文",
                              {
                                cn: "查看全文",
                                en: "Preview"
                              }
                            ),
                            onclick: () => openSystemPromptPreviewNotice()
                          }
                        )
                      },
                      m("",
                        {
                          style: {
                            fontSize: getSize(3) + "rem",
                            lineHeight: getSize(4) + "rem",
                            opacity: 0.55,
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                            wordBreak: "break-word"
                          }
                        },
                        effectiveBuiltinPromptStr
                      )
                    ),
                    m(BlockRow,
                      {
                        m,
                        Box,
                        getSize,
                        label: trs(
                          "ACP工作台/设置/管理员规则标签",
                          {
                            cn: "管理员规则",
                            en: "Admin Rules"
                          }
                        ),
                        desc: hasExtraRuleBool
                          ? trs(
                            "ACP工作台/设置/管理员规则已填写",
                            {
                              cn: trimmedExtraRuleStr.length + " 字 · 将省略默认设定/性格",
                              en: trimmedExtraRuleStr.length + " chars · replaces default persona"
                            }
                          )
                          : trs(
                            "ACP工作台/设置/管理员规则未填写",
                            {
                              cn: "留空则保留默认设定",
                              en: "Optional · keeps default persona"
                            }
                          )
                      },
                      m(Box,
                        {
                          tagName: "textarea",
                          color: "gray_1",
                          noValue: true,
                          style: {
                            minWidth: getSize(0) + "rem",
                            minHeight: getSize(28) + "rem",
                            margin: getSize(0) + "rem",
                            padding: getSize(3) + "rem " + getSize(4) + "rem",
                            borderRadius: getSize(8) + "rem",
                            lineHeight: getSize(5) + "rem",
                            textAlign: "left",
                            outline: "none",
                            resize: "vertical"
                          },
                          ext: {
                            value: draftGlobalObj.extraSystemPrompt,
                            placeholder: trs(
                              "ACP工作台/设置/管理员规则占位",
                              {
                                cn: "输入要追加在系统协议末尾的【管理员规则】或自定义角色设定（留空不追加）...",
                                en: "Enter extra Admin Rules or custom persona appended to the system prompt..."
                              }
                            ),
                            oninput: (e) => {
                              draftGlobalObj.extraSystemPrompt = e.target.value
                              m.redraw()
                            }
                          }
                        },
                        []
                      )
                    )
                  ]
                )
                : null,

              // ===== 页签 3：快捷提示词 =====
              activeTabStr === "prompts"
                ? m(Group,
                  {
                    m,
                    Box,
                    getSize,
                    title: trs(
                      "ACP工作台/设置/分组/快捷提示",
                      {
                        cn: "快捷提示词",
                        en: "Quick Prompts"
                      }
                    ),
                    footer: trs(
                      "ACP工作台/设置/分组/快捷提示脚注",
                      {
                        cn: "底栏菜单点选后发送的规则提醒 · 编辑后点击标题栏确认保存",
                        en: "Quick prompts selected from the input bar menu. Confirm on the title bar to save."
                      }
                    )
                  },
                  [
                    ...quickPromptsArr.map((qpObj, idxNum) => m(BlockRow,
                      {
                        key: qpObj.id,
                        m,
                        Box,
                        getSize,
                        label: qpObj.label,
                        action: m("",
                          {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: getSize(1) + "rem",
                              flexShrink: 0
                            }
                          },
                          [
                            m(Btn,
                              {
                                m,
                                Tag,
                                getSize,
                                label: trs(
                                  "ACP工作台/通用/编辑",
                                  {
                                    cn: "编辑",
                                    en: "Edit"
                                  }
                                ),
                                onclick: () => openPromptEditorNotice(idxNum)
                              }
                            ),
                            m(Btn,
                              {
                                m,
                                Tag,
                                getSize,
                                danger: true,
                                label: trs(
                                  "ACP工作台/通用/删除",
                                  {
                                    cn: "删除",
                                    en: "Delete"
                                  }
                                ),
                                onclick: () => {
                                  quickPromptsArr.splice(idxNum, 1)
                                  m.redraw()
                                }
                              }
                            )
                          ]
                        )
                      },
                      m("",
                        {
                          style: {
                            fontSize: getSize(3) + "rem",
                            lineHeight: getSize(4) + "rem",
                            opacity: 0.55,
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                            overflow: "hidden",
                            wordBreak: "break-word"
                          }
                        },
                        qpObj.text === ""
                          ? trs(
                            "ACP工作台/设置/未填写正文",
                            {
                              cn: "尚未填写正文",
                              en: "Empty prompt text"
                            }
                          )
                          : qpObj.text
                      )
                    )),
                    m("",
                      {
                        key: "qp_footer_count",
                        style: {
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: getSize(3) + "rem",
                          padding: getSize(2) + "rem 0"
                        }
                      },
                      [
                        m("",
                          {
                            style: {
                              flex: "1",
                              minWidth: "0",
                              fontSize: getSize(3) + "rem",
                              lineHeight: getSize(4) + "rem",
                              opacity: 0.45
                            }
                          },
                          trs(
                            "ACP工作台/设置/快捷提示计数",
                            {
                              cn: "共 " + quickPromptsArr.length + " 条",
                              en: quickPromptsArr.length + " items"
                            }
                          )
                        ),
                        m(Btn,
                          {
                            m,
                            Tag,
                            getSize,
                            label: trs(
                              "ACP工作台/设置/新增快捷提示",
                              {
                                cn: "新增",
                                en: "Add"
                              }
                            ),
                            primary: true,
                            onclick: () => openPromptEditorNotice(-1)
                          }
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
