// 双通道统一审批面板组件：同时承接影子 chatList 的 MCP 批量 Diff 审批与 ACP 原生权限请求
export default () => {
  const commentByCmdMap = new Map()
  const expandedFileDiffMap = new Map()

  const buildSimpleDiffRowsArr = (origStr, propStr) => {
    const origLinesArr = String(origStr || "").split(/\r?\n/)
    const propLinesArr = String(propStr || "").split(/\r?\n/)
    const rowsArr = []
    const maxNum = Math.min(Math.max(origLinesArr.length, propLinesArr.length), 150)
    for (let iNum = 0; iNum < maxNum; iNum++) {
      const oLine = origLinesArr[iNum]
      const pLine = propLinesArr[iNum]
      if (oLine === pLine) {
        rowsArr.push({
          type: "same",
          text: oLine || ""
        })
      } else {
        if (oLine !== undefined) {
          rowsArr.push({
            type: "del",
            text: oLine
          })
        }
        if (pLine !== undefined) {
          rowsArr.push({
            type: "add",
            text: pLine
          })
        }
      }
    }
    return rowsArr
  }

  return {
    view(vnode) {
      const {
        m,
        Box,
        Tag,
        Notice,
        comData,
        settingData,
        getColor,
        getSize,
        trs,
        shadowListId,
        pendingPermissions,
        onRespondPermission
      } = vnode.attrs

      const chatListsArr = comData?.data?.get?.()?.chatLists || []
      const shadowListObj = chatListsArr.find((listObj) => listObj.id === shadowListId)
      const confirmCmdsArr = Array.isArray(shadowListObj?.confirmCmds) ? shadowListObj.confirmCmds : []
      const permsArr = Array.isArray(pendingPermissions) ? pendingPermissions : []

      if (confirmCmdsArr.length === 0 && permsArr.length === 0) {
        return null
      }

      const updateShadowCmdAfn = async (cmdIdStr, mutatorFn) => {
        try {
          await comData.data.edit((dataObj) => {
            const targetListObj = dataObj.chatLists?.find((itemObj) => itemObj.id === shadowListId)
            const targetCmdObj = targetListObj?.confirmCmds?.find((itemObj) => itemObj.id === cmdIdStr)
            if (targetCmdObj) {
              mutatorFn(targetCmdObj)
            }
          })
        } catch (err) {
          console.error("[acpWorkbench/ApprovalPanel] 更新影子审批状态失败:", err)
        }
      }

      return m(
        "",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            gap: `${getSize(3)}rem`
          }
        },
        [
          // 1. MCP 工具审批卡片（来自影子 chatList.confirmCmds，支持编辑器 Diff 与行批注原生回写）
          ...confirmCmdsArr.map((cmdObj) => {
            const filesArr = Array.isArray(cmdObj.ext?.files) ? cmdObj.ext.files : []
            const isBatchFileBool = filesArr.length > 0
            const approvedNum = filesArr.filter((fObj) => fObj.status === "approved").length
            const rejectedNum = filesArr.filter((fObj) => fObj.status === "rejected").length
            const pendingNum = filesArr.filter((fObj) => !fObj.status || fObj.status === "pending").length
            const allDecidedBool = !isBatchFileBool || pendingNum === 0
            const currentCommentStr = commentByCmdMap.has(cmdObj.id)
              ? commentByCmdMap.get(cmdObj.id)
              : String(cmdObj.comment || "")

            return m(
              Box,
              {
                key: `cmd_${cmdObj.id}`,
                color: "gray_4",
                isBlock: true,
                style: {
                  margin: 0,
                  padding: `${getSize(3)}rem`,
                  borderRadius: `${getSize(8)}rem`,
                  display: "flex",
                  flexDirection: "column",
                  gap: `${getSize(2)}rem`,
                  border: `${getSize(0.5)}rem solid ${getColor("main").back}`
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
                      flexWrap: "wrap"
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
                        m(
                          Tag,
                          {
                            color: "main",
                            styleExt: {
                              margin: 0
                            }
                          },
                          trs("ACP工作台/审批/MCP标签", {
                            cn: "宅喵审批",
                            en: "MCP Review"
                          })
                        ),
                        m(
                          "span",
                          {
                            style: {
                              fontSize: `${getSize(4)}rem`,
                              lineHeight: `${getSize(5)}rem`
                            }
                          },
                          cmdObj.title || trs("ACP工作台/审批/默认标题", {
                            cn: "请确认操作",
                            en: "Confirm Action"
                          })
                        )
                      ]
                    ),
                    isBatchFileBool
                      ? m(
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
                            m(
                              Tag,
                              {
                                color: "green_1",
                                styleExt: {
                                  margin: 0
                                }
                              },
                              `${approvedNum} ${trs("ACP工作台/审批/批准", {
                                cn: "批准",
                                en: "Approved"
                              })}`
                            ),
                            m(
                              Tag,
                              {
                                color: "pink_1",
                                styleExt: {
                                  margin: 0
                                }
                              },
                              `${rejectedNum} ${trs("ACP工作台/审批/拒绝", {
                                cn: "拒绝",
                                en: "Rejected"
                              })}`
                            ),
                            pendingNum > 0
                              ? m(
                                  Tag,
                                  {
                                    color: "yellow_1",
                                    styleExt: {
                                      margin: 0
                                    }
                                  },
                                  `${pendingNum} ${trs("ACP工作台/审批/待定", {
                                    cn: "待定",
                                    en: "Pending"
                                  })}`
                                )
                              : null
                          ]
                        )
                      : null
                  ]
                ),
                cmdObj.content
                  ? m(
                      Box,
                      {
                        color: "gray_1",
                        isBlock: true,
                        style: {
                          margin: 0,
                          padding: `${getSize(2)}rem ${getSize(3)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-word",
                          fontSize: `${getSize(3)}rem`,
                          lineHeight: `${getSize(4)}rem`
                        }
                      },
                      cmdObj.content
                    )
                  : null,
                isBatchFileBool
                  ? m(
                      "",
                      {
                        style: {
                          display: "flex",
                          flexDirection: "column",
                          gap: `${getSize(2)}rem`,
                          maxHeight: `${getSize(60)}rem`,
                          overflowY: "auto"
                        }
                      },
                      filesArr.map((fileObj, idxNum) => {
                        const fileKeyStr = fileObj.fileId || `${cmdObj.id}_${idxNum}`
                        const isApprovedBool = fileObj.status === "approved"
                        const isRejectedBool = fileObj.status === "rejected"
                        const isFailedBool = fileObj.status === "failed"
                        const diffOpenBool = Boolean(expandedFileDiffMap.get(fileKeyStr))

                        return m(
                          Box,
                          {
                            key: fileKeyStr,
                            color: "gray_1",
                            isBlock: true,
                            style: {
                              margin: 0,
                              padding: `${getSize(2)}rem ${getSize(3)}rem`,
                              borderRadius: `${getSize(8)}rem`,
                              display: "flex",
                              flexDirection: "column",
                              gap: `${getSize(1)}rem`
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
                                  flexWrap: "wrap"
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
                                    m(
                                      Tag,
                                      {
                                        color: fileObj.type === "add" ? "green_1" : (fileObj.type === "delete" ? "pink_1" : "blue_1"),
                                        styleExt: {
                                          margin: 0
                                        }
                                      },
                                      fileObj.type === "add"
                                        ? trs("ACP工作台/审批/新增", {
                                            cn: "新增",
                                            en: "Add"
                                          })
                                        : (fileObj.type === "delete"
                                            ? trs("ACP工作台/审批/删除", {
                                                cn: "删除",
                                                en: "Delete"
                                              })
                                            : trs("ACP工作台/审批/修改", {
                                                cn: "修改",
                                                en: "Update"
                                              }))
                                    ),
                                    m(
                                      "span",
                                      {
                                        style: {
                                          wordBreak: "break-all"
                                        }
                                      },
                                      String(fileObj.path || fileObj.relativePath || "").split(/[/\\]/).pop()
                                    ),
                                    fileObj.addLines > 0
                                      ? m(
                                          Tag,
                                          {
                                            color: "green_1",
                                            styleExt: {
                                              margin: 0
                                            }
                                          },
                                          `+${fileObj.addLines}`
                                        )
                                      : null,
                                    fileObj.delLines > 0
                                      ? m(
                                          Tag,
                                          {
                                            color: "pink_1",
                                            styleExt: {
                                              margin: 0
                                            }
                                          },
                                          `-${fileObj.delLines}`
                                        )
                                      : null,
                                    (fileObj.notes || fileObj.comment)
                                      ? m(
                                          Tag,
                                          {
                                            color: "yellow_1",
                                            styleExt: {
                                              margin: 0
                                            }
                                          },
                                          trs("ACP工作台/审批/含批注", {
                                            cn: "已附批注",
                                            en: "Annotated"
                                          })
                                        )
                                      : null
                                  ]
                                ),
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
                                    !isFailedBool
                                      ? m(
                                          Tag,
                                          {
                                            color: "main",
                                            isBtn: true,
                                            styleExt: {
                                              margin: 0,
                                              cursor: "pointer"
                                            },
                                            ext: {
                                              onclick: async () => {
                                                try {
                                                  await settingData.fnCall("appLaunch", [
                                                    "editor",
                                                    {
                                                      data: {
                                                        group: `editor_diff_${cmdObj.id}`,
                                                        confirmId: cmdObj.id,
                                                        fileId: fileObj.fileId,
                                                        filePath: fileObj.path,
                                                        originalContent: fileObj.originalContent,
                                                        proposedContent: fileObj.proposedContent,
                                                        isDiff: true,
                                                        reason: fileObj.reason || cmdObj.ext?.reason,
                                                        edits: fileObj.edits
                                                      }
                                                    }
                                                  ])
                                                } catch (err) {
                                                  console.error("[acpWorkbench/ApprovalPanel] 唤起编辑器审阅失败:", err)
                                                  Notice.launch({
                                                    msg: err.message
                                                  })
                                                }
                                              }
                                            }
                                          },
                                          trs("ACP工作台/审批/编辑器审阅", {
                                            cn: "编辑器审阅",
                                            en: "Review in Editor"
                                          })
                                        )
                                      : null,
                                    !isFailedBool
                                      ? m(
                                          Tag,
                                          {
                                            color: "gray_2",
                                            isBtn: true,
                                            styleExt: {
                                              margin: 0,
                                              cursor: "pointer"
                                            },
                                            ext: {
                                              onclick: () => {
                                                expandedFileDiffMap.set(fileKeyStr, !diffOpenBool)
                                                m.redraw()
                                              }
                                            }
                                          },
                                          diffOpenBool
                                            ? trs("ACP工作台/审批/收起Diff", {
                                                cn: "收起 Diff",
                                                en: "Hide Diff"
                                              })
                                            : trs("ACP工作台/审批/查看Diff", {
                                                cn: "查看 Diff",
                                                en: "View Diff"
                                              })
                                        )
                                      : null,
                                    isFailedBool
                                      ? m(
                                          Tag,
                                          {
                                            color: "pink_1",
                                            styleExt: {
                                              margin: 0
                                            }
                                          },
                                          trs("ACP工作台/审批/已作废", {
                                            cn: "已作废",
                                            en: "Invalid"
                                          })
                                        )
                                      : m(
                                          "",
                                          {
                                            style: {
                                              display: "inline-flex",
                                              gap: `${getSize(1)}rem`
                                            }
                                          },
                                          [
                                            m(
                                              Tag,
                                              {
                                                color: isApprovedBool ? "green_1" : "gray_2",
                                                isBtn: true,
                                                styleExt: {
                                                  margin: 0,
                                                  cursor: "pointer",
                                                  opacity: isApprovedBool ? 1 : 0.65
                                                },
                                                ext: {
                                                  onclick: async () => {
                                                    await updateShadowCmdAfn(cmdObj.id, (cObj) => {
                                                      const targetFileObj = cObj.ext?.files?.find((itemObj) => itemObj.fileId === fileObj.fileId)
                                                      if (targetFileObj) {
                                                        targetFileObj.status = "approved"
                                                      }
                                                    })
                                                  }
                                                }
                                              },
                                              trs("ACP工作台/审批/单文件批准", {
                                                cn: "批准",
                                                en: "Approve"
                                              })
                                            ),
                                            m(
                                              Tag,
                                              {
                                                color: isRejectedBool ? "pink_1" : "gray_2",
                                                isBtn: true,
                                                styleExt: {
                                                  margin: 0,
                                                  cursor: "pointer",
                                                  opacity: isRejectedBool ? 1 : 0.65
                                                },
                                                ext: {
                                                  onclick: async () => {
                                                    await updateShadowCmdAfn(cmdObj.id, (cObj) => {
                                                      const targetFileObj = cObj.ext?.files?.find((itemObj) => itemObj.fileId === fileObj.fileId)
                                                      if (targetFileObj) {
                                                        targetFileObj.status = "rejected"
                                                      }
                                                    })
                                                  }
                                                }
                                              },
                                              trs("ACP工作台/审批/单文件拒绝", {
                                                cn: "拒绝",
                                                en: "Reject"
                                              })
                                            )
                                          ]
                                        )
                                  ]
                                )
                              ]
                            ),
                            m(
                              "",
                              {
                                style: {
                                  fontSize: `${getSize(3)}rem`,
                                  lineHeight: `${getSize(4)}rem`,
                                  opacity: 0.65,
                                  wordBreak: "break-all"
                                }
                              },
                              fileObj.relativePath || fileObj.path || ""
                            ),
                            isFailedBool && fileObj.error
                              ? m(
                                  Box,
                                  {
                                    color: "pink_1",
                                    isBlock: true,
                                    style: {
                                      margin: 0,
                                      padding: `${getSize(1)}rem ${getSize(2)}rem`,
                                      borderRadius: `${getSize(8)}rem`,
                                      fontSize: `${getSize(3)}rem`,
                                      lineHeight: `${getSize(4)}rem`
                                    }
                                  },
                                  fileObj.error
                                )
                              : null,
                            diffOpenBool
                              ? m(
                                  Box,
                                  {
                                    color: "gray_4",
                                    isBlock: true,
                                    style: {
                                      margin: 0,
                                      padding: `${getSize(2)}rem`,
                                      borderRadius: `${getSize(8)}rem`,
                                      maxHeight: `${getSize(36)}rem`,
                                      overflowY: "auto",
                                      fontSize: `${getSize(3)}rem`,
                                      lineHeight: `${getSize(4)}rem`
                                    }
                                  },
                                  buildSimpleDiffRowsArr(fileObj.originalContent, fileObj.proposedContent).map((rowObj) => (
                                    rowObj.type === "same"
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
                                          Tag,
                                          {
                                            color: rowObj.type === "add" ? "green_1" : "pink_1",
                                            styleExt: {
                                              display: "block",
                                              margin: `${getSize(0.5)}rem 0`,
                                              padding: `${getSize(0.5)}rem ${getSize(1)}rem`,
                                              whiteSpace: "pre-wrap",
                                              wordBreak: "break-all",
                                              fontSize: `${getSize(3)}rem`
                                            }
                                          },
                                          `${rowObj.type === "add" ? "+" : "-"} ${rowObj.text}`
                                        )
                                  ))
                                )
                              : null
                          ]
                        )
                      })
                    )
                  : null,
                m(
                  "textarea",
                  {
                    value: currentCommentStr,
                    placeholder: trs("ACP工作台/审批/备注占位", {
                      cn: "输入审阅备注或拒绝理由（会回传给代理）...",
                      en: "Optional review comment or rejection reason..."
                    }),
                    oninput: (e) => {
                      commentByCmdMap.set(cmdObj.id, e.target.value)
                      m.redraw()
                    },
                    style: {
                      width: "100%",
                      minHeight: `${getSize(14)}rem`,
                      padding: `${getSize(2)}rem ${getSize(3)}rem`,
                      borderRadius: `${getSize(8)}rem`,
                      border: `${getSize(0.25)}rem solid ${getColor("gray_2").back}`,
                      background: getColor("gray_1").back,
                      color: getColor("gray_1").front,
                      outline: "none",
                      resize: "vertical",
                      boxSizing: "border-box"
                    }
                  }
                ),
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
                    isBatchFileBool
                      ? m(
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
                            m(
                              Tag,
                              {
                                color: "green_1",
                                isBtn: true,
                                styleExt: {
                                  margin: 0,
                                  cursor: "pointer"
                                },
                                ext: {
                                  onclick: async () => {
                                    await updateShadowCmdAfn(cmdObj.id, (cObj) => {
                                      cObj.ext?.files?.forEach((fObj) => {
                                        if (fObj.status !== "failed") {
                                          fObj.status = "approved"
                                        }
                                      })
                                    })
                                  }
                                }
                              },
                              trs("ACP工作台/审批/全部批准", {
                                cn: "全部批准",
                                en: "Approve All"
                              })
                            ),
                            m(
                              Tag,
                              {
                                color: "pink_1",
                                isBtn: true,
                                styleExt: {
                                  margin: 0,
                                  cursor: "pointer"
                                },
                                ext: {
                                  onclick: async () => {
                                    await updateShadowCmdAfn(cmdObj.id, (cObj) => {
                                      cObj.ext?.files?.forEach((fObj) => {
                                        if (fObj.status !== "failed") {
                                          fObj.status = "rejected"
                                        }
                                      })
                                    })
                                  }
                                }
                              },
                              trs("ACP工作台/审批/全部拒绝", {
                                cn: "全部拒绝",
                                en: "Reject All"
                              })
                            )
                          ]
                        )
                      : m("", ""),
                    m(
                      "",
                      {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: `${getSize(2)}rem`,
                          flexWrap: "wrap"
                        }
                      },
                      [
                        m(
                          Box,
                          {
                            color: "green_1",
                            isBtn: allDecidedBool,
                            style: {
                              margin: 0,
                              padding: `${getSize(1)}rem ${getSize(3)}rem`,
                              borderRadius: `${getSize(8)}rem`,
                              opacity: allDecidedBool ? 1 : 0.45,
                              cursor: allDecidedBool ? "pointer" : "not-allowed"
                            },
                            ext: {
                              onclick: async () => {
                                if (!allDecidedBool) {
                                  return
                                }
                                await updateShadowCmdAfn(cmdObj.id, (cObj) => {
                                  cObj.comment = currentCommentStr
                                  cObj.confirm = "yes"
                                })
                                commentByCmdMap.delete(cmdObj.id)
                              }
                            }
                          },
                          trs("ACP工作台/审批/执行", {
                            cn: "执行",
                            en: "Execute"
                          })
                        ),
                        m(
                          Box,
                          {
                            color: "pink_1",
                            isBtn: true,
                            style: {
                              margin: 0,
                              padding: `${getSize(1)}rem ${getSize(3)}rem`,
                              borderRadius: `${getSize(8)}rem`,
                              cursor: "pointer"
                            },
                            ext: {
                              onclick: async () => {
                                await updateShadowCmdAfn(cmdObj.id, (cObj) => {
                                  if (Array.isArray(cObj.ext?.files)) {
                                    cObj.ext.files.forEach((fObj) => {
                                      if (fObj.status !== "failed") {
                                        fObj.status = "rejected"
                                      }
                                    })
                                  }
                                  cObj.comment = currentCommentStr
                                  cObj.confirm = "no"
                                })
                                commentByCmdMap.delete(cmdObj.id)
                              }
                            }
                          },
                          trs("ACP工作台/审批/拒绝", {
                            cn: "拒绝",
                            en: "Reject"
                          })
                        )
                      ]
                    )
                  ]
                )
              ]
            )
          }),

          // 2. ACP 原生权限 / 提问审批卡片（session/request_permission）
          ...permsArr.map((permObj) => {
            const toolCallObj = permObj.toolCall || {}
            const isInteractionBool = String(toolCallObj.toolCallId || "").startsWith("interaction_")
            const optionsArr = Array.isArray(permObj.options) ? permObj.options : []

            return m(
              Box,
              {
                key: `perm_${permObj.requestId}`,
                color: "gray_4",
                isBlock: true,
                style: {
                  margin: 0,
                  padding: `${getSize(3)}rem`,
                  borderRadius: `${getSize(8)}rem`,
                  display: "flex",
                  flexDirection: "column",
                  gap: `${getSize(2)}rem`,
                  border: `${getSize(0.5)}rem solid ${getColor("yellow_1").back}`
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
                    m(
                      Tag,
                      {
                        color: isInteractionBool ? "blue_1" : "yellow_1",
                        styleExt: {
                          margin: 0
                        }
                      },
                      isInteractionBool
                        ? trs("ACP工作台/权限/提问标签", {
                            cn: "代理提问",
                            en: "Agent Question"
                          })
                        : trs("ACP工作台/权限/权限标签", {
                            cn: "ACP 权限请求",
                            en: "ACP Permission"
                          })
                    ),
                    m(
                      "span",
                      {
                        style: {
                          wordBreak: "break-word"
                        }
                      },
                      toolCallObj.title || toolCallObj.name || trs("ACP工作台/权限/默认标题", {
                        cn: "代理请求执行操作",
                        en: "Agent requests permission"
                      })
                    )
                  ]
                ),
                toolCallObj.rawInput !== undefined
                  ? m(
                      Box,
                      {
                        color: "gray_1",
                        isBlock: true,
                        style: {
                          margin: 0,
                          padding: `${getSize(2)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          maxHeight: `${getSize(24)}rem`,
                          overflowY: "auto",
                          whiteSpace: "pre-wrap",
                          wordBreak: "break-all",
                          fontSize: `${getSize(3)}rem`,
                          lineHeight: `${getSize(4)}rem`
                        }
                      },
                      typeof toolCallObj.rawInput === "string"
                        ? toolCallObj.rawInput
                        : JSON.stringify(toolCallObj.rawInput, null, 2)
                    )
                  : null,
                m(
                  "",
                  {
                    style: {
                      display: "flex",
                      flexDirection: isInteractionBool ? "column" : "row",
                      gap: `${getSize(2)}rem`,
                      flexWrap: "wrap"
                    }
                  },
                  [
                    ...optionsArr.map((optObj) => {
                      const optColorStr = optObj.kind === "allow_once" || optObj.kind === "allow_always"
                        ? "green_1"
                        : (optObj.kind === "reject_once" || optObj.kind === "reject_always" ? "pink_1" : "gray_1")
                      return m(
                        Box,
                        {
                          color: optColorStr,
                          isBtn: true,
                          style: {
                            margin: 0,
                            padding: `${getSize(2)}rem ${getSize(3)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            cursor: "pointer",
                            whiteSpace: "pre-wrap",
                            wordBreak: "break-word",
                            textAlign: "left"
                          },
                          ext: {
                            onclick: () => {
                              if (typeof onRespondPermission === "function") {
                                onRespondPermission(permObj.requestId, optObj.optionId, false)
                              }
                            }
                          }
                        },
                        optObj.name || optObj.optionId
                      )
                    }),
                    m(
                      Box,
                      {
                        color: "gray_2",
                        isBtn: true,
                        style: {
                          margin: 0,
                          padding: `${getSize(2)}rem ${getSize(3)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          cursor: "pointer"
                        },
                        ext: {
                          onclick: () => {
                            if (typeof onRespondPermission === "function") {
                              onRespondPermission(permObj.requestId, "", true)
                            }
                          }
                        }
                      },
                      trs("ACP工作台/权限/取消", {
                        cn: "取消",
                        en: "Cancel"
                      })
                    )
                  ]
                )
              ]
            )
          })
        ]
      )
    }
  }
}
