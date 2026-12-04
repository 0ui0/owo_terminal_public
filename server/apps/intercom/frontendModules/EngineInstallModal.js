// 本地语音引擎与模型下载安装弹窗组件（Mithril 函数组件）
export default () => {
  let mirrorPrefixStr = ""

  return {
    oninit(vnode) {
      mirrorPrefixStr = vnode.attrs.getState()?.config?.githubMirrorPrefix || ""
    },

    view(vnode) {
      const {
        m,
        Box,
        Tag,
        Notice,
        getColor,
        getSize,
        trs,
        settingData,
        appId,
        getState
      } = vnode.attrs
      const t = (keyStr, dictObj) => (typeof trs === "function" ? trs(keyStr, dictObj) : (dictObj?.cn || keyStr))
      const stateObj = getState() || {}
      const statusObj = stateObj.installStatus || {}
      const taskObj = stateObj.installTask || {}
      const modelsArr = Array.isArray(statusObj.models) ? statusObj.models : []

      return m(
        "",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            gap: `${getSize(3)}rem`,
            padding: `${getSize(3)}rem`,
            background: getColor("gray_12").back,
            color: getColor("gray_12").front,
            maxHeight: "75vh",
            overflowY: "auto"
          }
        },
        [
          // 1. 专属数据目录信息
          m(
            "",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: `${getSize(2)}rem`,
                padding: `${getSize(3)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: getColor("gray_2").back,
                color: getColor("gray_2").front,
                flexWrap: "wrap"
              }
            },
            [
              m(
                "",
                {
                  style: {
                    flex: 1,
                    minWidth: `${getSize(40)}rem`
                  }
                },
                [
                  m(
                    "",
                    {
                      style: {
                        fontSize: `${getSize(4)}rem`
                      }
                    },
                    t("对讲机/安装/专属目录", { cn: "对讲机专属磁盘数据目录（不占用 .owo 存档）", en: "Intercom Data Directory" })
                  ),
                  m(
                    "",
                    {
                      style: {
                        fontSize: `${getSize(3)}rem`,
                        opacity: 0.75,
                        wordBreak: "break-all",
                        marginTop: `${getSize(1)}rem`
                      }
                    },
                    statusObj.rootDirStr || "owo_data/appData/intercom"
                  )
                ]
              ),
              m(
                Box,
                {
                  isBtn: true,
                  color: "gray_3",
                  style: {
                    margin: 0,
                    padding: `${getSize(1)}rem ${getSize(3)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    fontSize: `${getSize(3)}rem`,
                    cursor: "pointer"
                  },
                  onclick: async () => {
                    try {
                      await settingData.fnCall("appDispatch", [appId, "openDataDir", {}])
                    } catch (err) {
                      console.error("[IntercomInstall] 打开目录失败:", err)
                      Notice.launch({
                        msg: `打开目录失败: ${err.message}`
                      })
                    }
                  }
                },
                t("对讲机/安装/打开目录", { cn: "打开目录", en: "Open Folder" })
              )
            ]
          ),

          // 2. 可选 GitHub 下载镜像前缀
          m(
            "",
            {
              style: {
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
                    fontSize: `${getSize(3)}rem`,
                    color: getColor("gray_4").front
                  }
                },
                t("对讲机/安装/镜像前缀", { cn: "GitHub 下载加速前缀（可选，国内直连慢时填写）", en: "Optional GitHub Mirror Prefix" })
              ),
              m(
                "input",
                {
                  type: "text",
                  value: mirrorPrefixStr,
                  placeholder: "例如 https://gh-proxy.com/（留空直连 GitHub）",
                  oninput: (e) => {
                    mirrorPrefixStr = e.target.value
                    m.redraw()
                  },
                  style: {
                    width: "100%",
                    boxSizing: "border-box",
                    padding: `${getSize(2)}rem ${getSize(3)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    border: `${getSize(0.25)}rem solid rgba(0,0,0,0.15)`,
                    background: getColor("gray_3").back,
                    color: getColor("gray_3").front,
                    fontSize: `${getSize(4)}rem`,
                    outline: "none"
                  }
                }
              )
            ]
          ),

          // 3. 实时下载/解压进度条
          taskObj.running || taskObj.message
            ? m(
                "",
                {
                  style: {
                    padding: `${getSize(3)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    background: taskObj.running ? getColor("blue_1").back : getColor("gray_2").back,
                    color: taskObj.running ? getColor("blue_1").front : getColor("gray_2").front
                  }
                },
                [
                  m(
                    "",
                    {
                      style: {
                        fontSize: `${getSize(3)}rem`,
                        marginBottom: taskObj.running ? `${getSize(2)}rem` : 0
                      }
                    },
                    taskObj.message || ""
                  ),
                  taskObj.running
                    ? m(
                        "",
                        {
                          style: {
                            width: "100%",
                            height: `${getSize(2)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            background: "rgba(0,0,0,0.15)",
                            overflow: "hidden"
                          }
                        },
                        m(
                          "",
                          {
                            style: {
                              width: `${Math.max(3, Math.min(100, taskObj.percent || 0))}%`,
                              height: "100%",
                              background: getColor("main").back,
                              transition: "width 0.2s ease"
                            }
                          }
                        )
                      )
                    : null
                ]
              )
            : null,

          // 4. 第一步：本地 sherpa-onnx 引擎程序
          m(
            "",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: `${getSize(2)}rem`,
                padding: `${getSize(3)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: getColor("gray_2").back,
                color: getColor("gray_2").front,
                flexWrap: "wrap"
              }
            },
            [
              m(
                "",
                {
                  style: {
                    flex: 1,
                    minWidth: `${getSize(40)}rem`
                  }
                },
                [
                  m(
                    "",
                    {
                      style: {
                        display: "flex",
                        alignItems: "center",
                        gap: `${getSize(2)}rem`
                      }
                    },
                    [
                      m("span", t("对讲机/安装/引擎步骤", { cn: "步骤 1：sherpa-onnx 本地语音引擎", en: "Step 1: sherpa-onnx Engine" })),
                      m(
                        Tag,
                        {
                          color: statusObj.binaryInstalled ? "green_1" : "yellow_1"
                        },
                        statusObj.binaryInstalled
                          ? t("对讲机/状态/已安装", { cn: "已安装", en: "Installed" })
                          : t("对讲机/状态/未安装", { cn: "未安装", en: "Not Installed" })
                      )
                    ]
                  ),
                  m(
                    "",
                    {
                      style: {
                        fontSize: `${getSize(3)}rem`,
                        opacity: 0.75,
                        marginTop: `${getSize(1)}rem`
                      }
                    },
                    t("对讲机/安装/引擎说明", { cn: "纯 CPU 离线神经语音推理，无需 Python，当前平台：", en: "CPU offline neural TTS, platform: " }) + `${statusObj.platform || ""}/${statusObj.arch || ""}`
                  )
                ]
              ),
              m(
                Box,
                {
                  isBtn: true,
                  color: statusObj.binaryInstalled ? "gray_3" : "main",
                  style: {
                    margin: 0,
                    padding: `${getSize(2)}rem ${getSize(3)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    fontSize: `${getSize(3)}rem`,
                    cursor: taskObj.running ? "not-allowed" : "pointer",
                    opacity: taskObj.running ? 0.6 : 1
                  },
                  onclick: async () => {
                    if (taskObj.running) {
                      return
                    }
                    try {
                      await settingData.fnCall("appDispatch", [
                        appId,
                        "saveConfig",
                        {
                          githubMirrorPrefix: mirrorPrefixStr
                        }
                      ])
                      const resObj = await settingData.fnCall("appDispatch", [
                        appId,
                        "installSherpaBinary",
                        {
                          githubMirrorPrefix: mirrorPrefixStr
                        }
                      ])
                      if (!resObj?.ok) {
                        Notice.launch({
                          msg: resObj?.msg || "引擎下载失败"
                        })
                      }
                    } catch (err) {
                      console.error("[IntercomInstall] 下载引擎失败:", err)
                      Notice.launch({
                        msg: `下载引擎异常: ${err.message}`
                      })
                    }
                  }
                },
                statusObj.binaryInstalled
                  ? t("对讲机/安装/重新下载", { cn: "重新下载", en: "Reinstall" })
                  : t("对讲机/安装/一键安装引擎", { cn: "一键下载安装", en: "Install Engine" })
              )
            ]
          ),

          // 5. 第二步：中文/多语种神经语音模型
          m(
            "",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: `${getSize(2)}rem`
              }
            },
            [
              m(
                "",
                {
                  style: {
                    fontSize: `${getSize(4)}rem`
                  }
                },
                t("对讲机/安装/模型步骤", { cn: "步骤 2：选择并下载本地神经语音模型", en: "Step 2: Download Neural Voice Models" })
              ),
              ...modelsArr.map((modelObj) => m(
                "",
                {
                  style: {
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: `${getSize(2)}rem`,
                    padding: `${getSize(3)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    background: getColor("gray_2").back,
                    color: getColor("gray_2").front,
                    flexWrap: "wrap"
                  }
                },
                [
                  m(
                    "",
                    {
                      style: {
                        flex: 1,
                        minWidth: `${getSize(40)}rem`
                      }
                    },
                    [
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
                          m("span", modelObj.name),
                          m(
                            Tag,
                            {
                              color: modelObj.installed ? "green_1" : "gray_3"
                            },
                            modelObj.installed
                              ? t("对讲机/状态/已安装", { cn: "已下载", en: "Ready" })
                              : modelObj.sizeDesc
                          )
                        ]
                      ),
                      m(
                        "",
                        {
                          style: {
                            fontSize: `${getSize(3)}rem`,
                            opacity: 0.75,
                            marginTop: `${getSize(1)}rem`
                          }
                        },
                        modelObj.note
                      )
                    ]
                  ),
                  m(
                    Box,
                    {
                      isBtn: true,
                      color: modelObj.installed ? "gray_3" : "main",
                      style: {
                        margin: 0,
                        padding: `${getSize(2)}rem ${getSize(3)}rem`,
                        borderRadius: `${getSize(8)}rem`,
                        fontSize: `${getSize(3)}rem`,
                        cursor: taskObj.running ? "not-allowed" : "pointer",
                        opacity: taskObj.running ? 0.6 : 1
                      },
                      onclick: async () => {
                        if (taskObj.running) {
                          return
                        }
                        try {
                          await settingData.fnCall("appDispatch", [
                            appId,
                            "saveConfig",
                            {
                              githubMirrorPrefix: mirrorPrefixStr
                            }
                          ])
                          const resObj = await settingData.fnCall("appDispatch", [
                            appId,
                            "installSherpaModel",
                            {
                              modelId: modelObj.id,
                              githubMirrorPrefix: mirrorPrefixStr
                            }
                          ])
                          if (!resObj?.ok) {
                            Notice.launch({
                              msg: resObj?.msg || "模型下载失败"
                            })
                          }
                        } catch (err) {
                          console.error("[IntercomInstall] 下载模型失败:", err)
                          Notice.launch({
                            msg: `下载模型异常: ${err.message}`
                          })
                        }
                      }
                    },
                    modelObj.installed
                      ? t("对讲机/安装/重新下载", { cn: "重新下载", en: "Redownload" })
                      : t("对讲机/安装/下载模型", { cn: "下载模型", en: "Download" })
                  )
                ]
              ))
            ]
          )
        ]
      )
    }
  }
}
