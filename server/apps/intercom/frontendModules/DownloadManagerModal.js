// 对讲机下载管理器弹窗 + 可复用 SVG 环形进度图标（参考 pureOwOUI 样式，纯内联样式实现）

const formatBytes = (bytesNum) => {
  const valNum = Number(bytesNum) || 0
  if (valNum <= 0) {
    return ""
  }
  if (valNum < 1024 * 1024) {
    return `${(valNum / 1024).toFixed(0)} KB`
  }
  return `${(valNum / (1024 * 1024)).toFixed(1)} MB`
}

// 环形进度 SVG（可在按钮与弹窗摘要中复用）
export const renderProgressRingSvg = ({
  m,
  getColor,
  percent = 0,
  sizeRem = 5,
  strokeWidth = 3,
  mode = "idle", // idle | running | completed | error
  showLabel = false,
  labelSizeRem = 2.2
}) => {
  const radiusNum = 14
  const circumferenceNum = 2 * Math.PI * radiusNum
  const clampedPctNum = Math.max(0, Math.min(100, Number(percent) || 0))
  const effectivePctNum = mode === "running"
    ? Math.max(6, clampedPctNum)
    : mode === "completed"
      ? 100
      : mode === "error"
        ? 100
        : 0
  const dashOffsetNum = circumferenceNum * (1 - effectivePctNum / 100)

  const ringColorStr = mode === "running"
    ? getColor("main").back
    : mode === "completed"
      ? getColor("green_1").back
      : mode === "error"
        ? getColor("yellow_1").back
        : "rgba(0, 0, 0, 0.22)"

  const trackColorStr = mode === "running"
    ? "rgba(0, 0, 0, 0.12)"
    : "rgba(0, 0, 0, 0.1)"

  return m(
    "svg",
    {
      viewBox: "0 0 36 36",
      style: {
        width: `${sizeRem}rem`,
        height: `${sizeRem}rem`,
        display: "block",
        flexShrink: 0
      }
    },
    [
      m("circle", {
        cx: 18,
        cy: 18,
        r: radiusNum,
        fill: "none",
        stroke: trackColorStr,
        "stroke-width": strokeWidth
      }),
      effectivePctNum > 0
        ? m("circle", {
            cx: 18,
            cy: 18,
            r: radiusNum,
            fill: "none",
            stroke: ringColorStr,
            "stroke-width": strokeWidth,
            "stroke-linecap": "round",
            "stroke-dasharray": `${circumferenceNum}`,
            "stroke-dashoffset": `${dashOffsetNum}`,
            transform: "rotate(-90 18 18)",
            style: {
              transition: "stroke-dashoffset 0.22s ease, stroke 0.2s ease"
            }
          })
        : null,
      mode === "running" && showLabel
        ? m(
            "text",
            {
              x: 18,
              y: 18.5,
              "text-anchor": "middle",
              "dominant-baseline": "central",
              fill: getColor("gray_4").front,
              style: {
                fontSize: `${labelSizeRem * 3.4}px`
              }
            },
            `${clampedPctNum}`
          )
        : mode === "completed"
          ? m("path", {
              d: "M 12.5 18.5 L 16.2 22 L 23.8 14.2",
              fill: "none",
              stroke: ringColorStr,
              "stroke-width": 2.6,
              "stroke-linecap": "round",
              "stroke-linejoin": "round"
            })
          : mode === "error"
            ? m(
                "g",
                [
                  m("line", {
                    x1: 18,
                    y1: 12,
                    x2: 18,
                    y2: 19.5,
                    stroke: ringColorStr,
                    "stroke-width": 2.6,
                    "stroke-linecap": "round"
                  }),
                  m("circle", {
                    cx: 18,
                    cy: 23.2,
                    r: 1.4,
                    fill: ringColorStr
                  })
                ]
              )
            : m(
                "g",
                [
                  m("line", {
                    x1: 18,
                    y1: 11.5,
                    x2: 18,
                    y2: 22.5,
                    stroke: mode === "running" ? ringColorStr : "currentColor",
                    "stroke-width": 2.2,
                    "stroke-linecap": "round"
                  }),
                  m("path", {
                    d: "M 13.8 18.5 L 18 22.8 L 22.2 18.5",
                    fill: "none",
                    stroke: mode === "running" ? ringColorStr : "currentColor",
                    "stroke-width": 2.2,
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round"
                  })
                ]
              )
    ]
  )
}

// 收缩成环形图标按钮（点击弹出下载管理器窗口）
export const renderDownloadRingButton = ({
  m,
  getColor,
  getSize,
  trs,
  downloadManager,
  onclick,
  compact = false
}) => {
  const t = (keyStr, dictObj) => (typeof trs === "function" ? trs(keyStr, dictObj) : (dictObj?.cn || keyStr))
  const dmObj = downloadManager || {}
  const modeStr = dmObj.hasRunning
    ? "running"
    : dmObj.hasError
      ? "error"
      : (dmObj.completedCount > 0 ? "completed" : "idle")
  const activeCountNum = Number(dmObj.activeCount) || 0
  const percentNum = Number(dmObj.overallPercent) || 0
  const titleStr = modeStr === "running"
    ? `${t("对讲机/下载/进行中提示", { cn: "下载管理器 · 进行中", en: "Downloads · Active" })} ${percentNum}% (${activeCountNum})`
    : modeStr === "error"
      ? t("对讲机/下载/失败提示", { cn: "下载管理器 · 有失败任务，点击查看", en: "Downloads · Failed tasks" })
      : modeStr === "completed"
        ? t("对讲机/下载/完成提示", { cn: "下载管理器 · 全部已完成", en: "Downloads · All completed" })
        : t("对讲机/下载/空闲提示", { cn: "打开下载管理器", en: "Open Download Manager" })

  return m(
    "button",
    {
      type: "button",
      title: titleStr,
      onclick: (e) => {
        if (e && typeof e.stopPropagation === "function") {
          e.stopPropagation()
        }
        if (typeof onclick === "function") {
          onclick(e)
        }
      },
      onpointerdown: (e) => {
        e.stopPropagation()
        e.currentTarget.style.opacity = "0.75"
      },
      onpointerup: (e) => {
        e.currentTarget.style.opacity = "1"
      },
      onpointerleave: (e) => {
        e.currentTarget.style.opacity = "1"
      },
      style: {
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: compact ? `${getSize(6.5)}rem` : `${getSize(7.5)}rem`,
        height: compact ? `${getSize(6.5)}rem` : `${getSize(7.5)}rem`,
        padding: 0,
        margin: 0,
        border: "none",
        borderRadius: "50%",
        background: getColor("gray_4").back,
        color: getColor("gray_4").front,
        boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.1)`,
        cursor: "pointer",
        flexShrink: 0,
        "-webkit-app-region": "no-drag",
        transition: "opacity 0.15s ease"
      }
    },
    [
      renderProgressRingSvg({
        m,
        getColor,
        percent: percentNum,
        sizeRem: compact ? getSize(5.5) : getSize(6.2),
        strokeWidth: 3.2,
        mode: modeStr,
        showLabel: !compact && modeStr === "running"
      }),
      activeCountNum > 1
        ? m(
            "span",
            {
              style: {
                position: "absolute",
                top: `-${getSize(0.6)}rem`,
                right: `-${getSize(0.6)}rem`,
                minWidth: `${getSize(3.2)}rem`,
                height: `${getSize(3.2)}rem`,
                padding: `0 ${getSize(0.6)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: getColor("main").back,
                color: getColor("main").front,
                fontSize: `${getSize(2.2)}rem`,
                lineHeight: `${getSize(3.2)}rem`,
                textAlign: "center",
                boxSizing: "border-box"
              }
            },
            String(activeCountNum)
          )
        : null
    ]
  )
}

// 下载管理器详情弹窗组件（单一数据源：直接读取主态 getState().downloadManager）
export default () => ({
  view(vnode) {
    const {
      m,
      Notice,
      getColor,
      getSize,
      trs,
      settingData,
      intercomAppId: appId,
      getState
    } = vnode.attrs

    const t = (keyStr, dictObj) => (typeof trs === "function" ? trs(keyStr, dictObj) : (dictObj?.cn || keyStr))
    const stateObj = getState ? (getState() || {}) : {}
    const dmObj = stateObj.downloadManager || {
      activeCount: 0,
      runningCount: 0,
      completedCount: 0,
      failedCount: 0,
      finishedCount: 0,
      totalCount: 0,
      overallPercent: 0,
      hasRunning: false,
      hasError: false,
      tasks: []
    }
    const tasksArr = Array.isArray(dmObj.tasks) ? dmObj.tasks : []
    const modeStr = dmObj.hasRunning
      ? "running"
      : dmObj.hasError
        ? "error"
        : (dmObj.completedCount > 0 ? "completed" : "idle")

    const renderBtn = ({ label, color = "gray_1", disabled = false, onclick }) => m(
      "button",
      {
        type: "button",
        disabled,
        onclick: disabled ? null : onclick,
        onpointerdown: (e) => {
          if (!disabled) {
            e.currentTarget.style.opacity = "0.8"
          }
        },
        onpointerup: (e) => {
          if (!disabled) {
            e.currentTarget.style.opacity = "1"
          }
        },
        onpointerleave: (e) => {
          if (!disabled) {
            e.currentTarget.style.opacity = "1"
          }
        },
        style: {
          fontSize: `${getSize(3)}rem`,
          lineHeight: 1.3,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          padding: `${getSize(1)}rem ${getSize(2.5)}rem`,
          margin: 0,
          border: "none",
          borderRadius: `${getSize(8)}rem`,
          background: getColor(color).back,
          color: getColor(color).front,
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.45 : 1,
          whiteSpace: "nowrap",
          userSelect: "none",
          transition: "opacity 0.15s ease"
        }
      },
      label
    )

    const renderBadge = (textStr, colorStr) => m(
      "span",
      {
        style: {
          fontSize: `${getSize(2.8)}rem`,
          lineHeight: 1.3,
          display: "inline-flex",
          alignItems: "center",
          padding: `${getSize(0.4)}rem ${getSize(1.8)}rem`,
          borderRadius: `${getSize(8)}rem`,
          background: getColor(colorStr).back,
          color: getColor(colorStr).front,
          whiteSpace: "nowrap"
        }
      },
      textStr
    )

    const getStatusMeta = (statusStr) => {
      if (statusStr === "running") {
        return { label: t("对讲机/下载/状态下载中", { cn: "下载中", en: "Downloading" }), color: "main" }
      }
      if (statusStr === "queued") {
        return { label: t("对讲机/下载/状态排队中", { cn: "排队中", en: "Queued" }), color: "blue_1" }
      }
      if (statusStr === "completed") {
        return { label: t("对讲机/下载/状态已完成", { cn: "已完成", en: "Done" }), color: "green_1" }
      }
      if (statusStr === "failed") {
        return { label: t("对讲机/下载/状态失败", { cn: "失败", en: "Failed" }), color: "yellow_1" }
      }
      return { label: t("对讲机/下载/状态已取消", { cn: "已取消", en: "Canceled" }), color: "gray_1" }
    }

    return m(
      "",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          gap: `${getSize(3)}rem`,
          padding: `${getSize(3)}rem`,
          background: getColor("gray_1").back,
          color: getColor("gray_1").front,
          maxHeight: "72vh",
          overflowY: "auto"
        }
      },
      [
        // 顶部总览卡片
        m(
          "",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: `${getSize(3)}rem`,
              padding: `${getSize(3)}rem`,
              borderRadius: `${getSize(8)}rem`,
              background: getColor("gray_4").back,
              color: getColor("gray_4").front
            }
          },
          [
            m(
              "",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: `${getSize(2.5)}rem`,
                  minWidth: 0,
                  flex: 1
                }
              },
              [
                renderProgressRingSvg({
                  m,
                  getColor,
                  percent: dmObj.overallPercent,
                  sizeRem: getSize(10),
                  strokeWidth: 3.4,
                  mode: modeStr,
                  showLabel: modeStr === "running",
                  labelSizeRem: 2.6
                }),
                m(
                  "",
                  {
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      gap: `${getSize(0.6)}rem`,
                      minWidth: 0
                    }
                  },
                  [
                    m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(3.8)}rem`,
                          lineHeight: 1.3
                        }
                      },
                      dmObj.hasRunning
                        ? `${t("对讲机/下载/总览进行中", { cn: "正在后台下载模型", en: "Downloading models" })} (${dmObj.overallPercent}%)`
                        : dmObj.hasError
                          ? t("对讲机/下载/总览有失败", { cn: "部分下载任务失败，可点击重试", en: "Some downloads failed" })
                          : dmObj.completedCount > 0
                            ? t("对讲机/下载/总览已完成", { cn: "下载队列已全部完成", en: "All downloads completed" })
                            : t("对讲机/下载/总览空闲", { cn: "当前没有下载任务", en: "No active downloads" })
                    ),
                    m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(3)}rem`,
                          opacity: 0.62
                        }
                      },
                      `${t("对讲机/下载/统计进行", { cn: "队列中", en: "Active" })} ${dmObj.activeCount} · ${t("对讲机/下载/统计完成", { cn: "已完成", en: "Done" })} ${dmObj.completedCount}${dmObj.failedCount > 0 ? ` · ${t("对讲机/下载/统计失败", { cn: "失败", en: "Failed" })} ${dmObj.failedCount}` : ""}`
                    )
                  ]
                )
              ]
            ),
            m(
              "",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: `${getSize(1.5)}rem`,
                  flexShrink: 0
                }
              },
              [
                dmObj.hasRunning
                  ? renderBtn({
                      label: t("对讲机/下载/全部取消", { cn: "全部取消", en: "Cancel All" }),
                      color: "pink_1",
                      onclick: async () => {
                        try {
                          await settingData.fnCall("appDispatch", [appId, "cancelAllDownloads", {}])
                        } catch (err) {
                          console.error("[IntercomDownload] 全部取消失败:", err)
                          Notice.launch({ msg: `取消失败: ${err.message}` })
                        }
                      }
                    })
                  : null,
                dmObj.finishedCount > 0
                  ? renderBtn({
                      label: t("对讲机/下载/清理记录", { cn: "清理记录", en: "Clear" }),
                      color: "gray_1",
                      onclick: async () => {
                        try {
                          await settingData.fnCall("appDispatch", [appId, "clearFinishedDownloads", {}])
                        } catch (err) {
                          console.error("[IntercomDownload] 清理记录失败:", err)
                        }
                      }
                    })
                  : null
              ]
            )
          ]
        ),

        // 任务列表卡片
        tasksArr.length === 0
          ? m(
              "",
              {
                style: {
                  padding: `${getSize(6)}rem ${getSize(3)}rem`,
                  borderRadius: `${getSize(8)}rem`,
                  background: getColor("gray_4").back,
                  color: getColor("gray_4").front,
                  textAlign: "center",
                  fontSize: `${getSize(3.2)}rem`,
                  opacity: 0.6
                }
              },
              t("对讲机/下载/列表为空", { cn: "暂无下载任务，可在「设置 → 引擎与模型」中一键配置或按需下载", en: "No download tasks yet" })
            )
          : m(
              "",
              {
                style: {
                  display: "flex",
                  flexDirection: "column",
                  gap: `${getSize(2.5)}rem`,
                  padding: `${getSize(3)}rem`,
                  borderRadius: `${getSize(8)}rem`,
                  background: getColor("gray_4").back,
                  color: getColor("gray_4").front
                }
              },
              tasksArr.map((taskObj, idxNum) => {
                const statusMetaObj = getStatusMeta(taskObj.status)
                const bytesLabelStr = taskObj.totalBytes > 0
                  ? `${formatBytes(taskObj.receivedBytes)} / ${formatBytes(taskObj.totalBytes)}`
                  : (taskObj.sizeDesc || "")
                const canCancelBool = taskObj.status === "queued" || taskObj.status === "running"
                const canRetryBool = taskObj.status === "failed" || taskObj.status === "canceled"

                return m(
                  "",
                  {
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      gap: `${getSize(1.5)}rem`,
                      paddingTop: idxNum > 0 ? `${getSize(2.5)}rem` : 0,
                      borderTop: idxNum > 0 ? `${getSize(0.25)}rem solid rgba(0, 0, 0, 0.08)` : "none"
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
                          gap: `${getSize(2)}rem`
                        }
                      },
                      [
                        m(
                          "",
                          {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              gap: `${getSize(1.5)}rem`,
                              flexWrap: "wrap",
                              minWidth: 0,
                              flex: 1
                            }
                          },
                          [
                            m(
                              "span",
                              {
                                style: {
                                  fontSize: `${getSize(3.5)}rem`,
                                  lineHeight: 1.3
                                }
                              },
                              taskObj.name
                            ),
                            renderBadge(statusMetaObj.label, statusMetaObj.color),
                            bytesLabelStr
                              ? m(
                                  "span",
                                  {
                                    style: {
                                      fontSize: `${getSize(2.8)}rem`,
                                      opacity: 0.56
                                    }
                                  },
                                  bytesLabelStr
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
                              flexShrink: 0
                            }
                          },
                          [
                            canCancelBool
                              ? renderBtn({
                                  label: t("对讲机/安装/取消下载", { cn: "取消", en: "Cancel" }),
                                  color: "pink_1",
                                  onclick: async () => {
                                    try {
                                      await settingData.fnCall("appDispatch", [
                                        appId,
                                        "cancelDownloadTask",
                                        { taskId: taskObj.id }
                                      ])
                                    } catch (err) {
                                      console.error("[IntercomDownload] 取消任务失败:", err)
                                    }
                                  }
                                })
                              : null,
                            canRetryBool
                              ? renderBtn({
                                  label: t("对讲机/安装/重试下载", { cn: "重试", en: "Retry" }),
                                  color: "main",
                                  onclick: async () => {
                                    try {
                                      await settingData.fnCall("appDispatch", [
                                        appId,
                                        "retryDownloadTask",
                                        { taskId: taskObj.id }
                                      ])
                                    } catch (err) {
                                      console.error("[IntercomDownload] 重试任务失败:", err)
                                    }
                                  }
                                })
                              : null
                          ]
                        )
                      ]
                    ),

                    // 单任务进度条
                    taskObj.status === "running" || taskObj.status === "completed"
                      ? m(
                          "",
                          {
                            style: {
                              width: "100%",
                              height: `${getSize(1.4)}rem`,
                              borderRadius: `${getSize(8)}rem`,
                              background: getColor("gray_1").back,
                              overflow: "hidden"
                            }
                          },
                          m(
                            "",
                            {
                              style: {
                                width: `${taskObj.status === "completed" ? 100 : Math.max(3, Math.min(100, taskObj.percent || 0))}%`,
                                height: "100%",
                                borderRadius: `${getSize(8)}rem`,
                                background: taskObj.status === "completed"
                                  ? getColor("green_1").back
                                  : getColor("main").back,
                                transition: "width 0.2s ease"
                              }
                            }
                          )
                        )
                      : null,

                    m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(2.8)}rem`,
                          lineHeight: 1.4,
                          opacity: taskObj.status === "failed" ? 0.9 : 0.62,
                          wordBreak: "break-word"
                        }
                      },
                      taskObj.message || taskObj.error || ""
                    )
                  ]
                )
              })
            )
      ]
    )
  }
})
