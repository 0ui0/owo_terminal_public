const formatBytes = (bytesNum) => {
  if (!bytesNum || bytesNum <= 0) {
    return "0 B"
  }
  const unitArr = [
    "B",
    "KB",
    "MB",
    "GB"
  ]
  let valNum = bytesNum
  let idxNum = 0
  while (valNum >= 1024 && idxNum < unitArr.length - 1) {
    valNum /= 1024
    idxNum++
  }
  return `${valNum.toFixed(idxNum === 0 ? 0 : 1)} ${unitArr[idxNum]}`
}

export default () => ({
  view(vnode) {
    const {
      appId,
      m,
      Tag,
      settingData,
      getColor,
      getSize,
      trs,
      getDownloads,
      onDownloadsChange
    } = vnode.attrs
    const downloadArr = getDownloads()

    return m(
      "",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          width: "100%",
          maxHeight: `${getSize(110)}rem`,
          background: getColor("gray_3").back,
          color: getColor("gray_3").front
        }
      },
      [
        // 顶部操作栏
        m(
          "",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: `${getSize(2)}rem ${getSize(3)}rem`,
              gap: `${getSize(2)}rem`,
              borderBottom: `${getSize(0.25)}rem solid ${getColor("gray_3").front}22`
            }
          },
          [
            m(
              "span",
              {
                style: {
                  fontSize: `${getSize(3)}rem`,
                  opacity: 0.8
                }
              },
              trs(
                "浏览器/下载/任务数",
                {
                  cn: `共 ${downloadArr.length} 条记录`,
                  en: `${downloadArr.length} item(s)`
                }
              )
            ),
            m(
              "",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: `${getSize(1)}rem`
                }
              },
              [
                m(
                  Tag,
                  {
                    isBtn: true,
                    color: "gray_2",
                    onclick: async () => {
                      try {
                        await settingData.fnCall("appDispatch", [
                          appId,
                          "openDownloadFolder",
                          {}
                        ])
                      } catch (err) {
                        console.error("[DownloadManager] 打开下载目录失败:", err)
                      }
                    }
                  },
                  trs(
                    "浏览器/下载/打开目录",
                    {
                      cn: "下载目录",
                      en: "Folder"
                    }
                  )
                ),
                m(
                  Tag,
                  {
                    isBtn: true,
                    color: "gray_2",
                    onclick: async () => {
                      try {
                        const resObj = await settingData.fnCall("appDispatch", [
                          appId,
                          "clearDownloads",
                          {}
                        ])
                        if (resObj && resObj.ok && Array.isArray(resObj.data)) {
                          onDownloadsChange(resObj.data)
                        }
                      } catch (err) {
                        console.error("[DownloadManager] 清空下载记录失败:", err)
                      }
                    }
                  },
                  trs(
                    "浏览器/下载/清空已完成",
                    {
                      cn: "清空已完成",
                      en: "Clear Finished"
                    }
                  )
                )
              ]
            )
          ]
        ),

        // 下载任务列表
        m(
          "",
          {
            style: {
              display: "flex",
              flexDirection: "column",
              padding: `${getSize(2)}rem`,
              gap: `${getSize(2)}rem`,
              overflowY: "auto"
            }
          },
          downloadArr.length === 0
            ? m(
              "",
              {
                style: {
                  padding: `${getSize(6)}rem ${getSize(3)}rem`,
                  textAlign: "center",
                  opacity: 0.6,
                  fontSize: `${getSize(3)}rem`
                }
              },
              trs(
                "浏览器/下载/空列表",
                {
                  cn: "暂无下载任务",
                  en: "No downloads yet"
                }
              )
            )
            : downloadArr.map((itemObj) => {
              const pctNum = itemObj.totalBytes > 0
                ? Math.min(100, Math.round((itemObj.receivedBytes / itemObj.totalBytes) * 100))
                : (itemObj.state === "completed" ? 100 : 0)
              const stateLabelStr = itemObj.state === "progressing"
                ? (itemObj.paused
                  ? trs(
                    "浏览器/下载/已暂停",
                    {
                      cn: "已暂停",
                      en: "Paused"
                    }
                  )
                  : `${pctNum}%`)
                : itemObj.state === "completed"
                  ? trs(
                    "浏览器/下载/已完成",
                    {
                      cn: "已完成",
                      en: "Completed"
                    }
                  )
                  : itemObj.state === "cancelled"
                    ? trs(
                      "浏览器/下载/已取消",
                      {
                        cn: "已取消",
                        en: "Cancelled"
                      }
                    )
                    : `${trs(
                      "浏览器/下载/失败",
                      {
                        cn: "下载中断",
                        en: "Interrupted"
                      }
                    )}${itemObj.statusCode ? ` (${itemObj.statusCode})` : ""}`

              return m(
                "",
                {
                  key: itemObj.id,
                  style: {
                    display: "flex",
                    flexDirection: "column",
                    padding: `${getSize(2)}rem ${getSize(3)}rem`,
                    gap: `${getSize(1)}rem`,
                    background: getColor("gray_1").back,
                    color: getColor("gray_1").front,
                    borderRadius: `${getSize(8)}rem`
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
                        "span",
                        {
                          title: itemObj.savePath || itemObj.url,
                          style: {
                            flex: 1,
                            minWidth: 0,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            fontSize: `${getSize(3)}rem`
                          }
                        },
                        itemObj.filename
                      ),
                      m(
                        "span",
                        {
                          style: {
                            flexShrink: 0,
                            fontSize: `${getSize(3)}rem`,
                            opacity: 0.75
                          }
                        },
                        `${formatBytes(itemObj.receivedBytes)}${itemObj.totalBytes > 0 ? ` / ${formatBytes(itemObj.totalBytes)}` : ""} · ${stateLabelStr}`
                      )
                    ]
                  ),

                  itemObj.state === "progressing"
                    ? m(
                      "",
                      {
                        style: {
                          width: "100%",
                          height: `${getSize(1)}rem`,
                          background: getColor("gray_3").back,
                          borderRadius: `${getSize(8)}rem`,
                          overflow: "hidden"
                        }
                      },
                      m(
                        "",
                        {
                          style: {
                            width: `${pctNum}%`,
                            height: "100%",
                            background: getColor("main").back,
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
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "flex-end",
                        gap: `${getSize(1)}rem`
                      }
                    },
                    itemObj.state === "progressing"
                      ? [
                        m(
                          Tag,
                          {
                            isBtn: true,
                            color: "gray_2",
                            onclick: async () => {
                              try {
                                const resObj = await settingData.fnCall("appDispatch", [
                                  appId,
                                  itemObj.paused ? "resumeDownload" : "pauseDownload",
                                  {
                                    id: itemObj.id
                                  }
                                ])
                                if (resObj && resObj.ok && Array.isArray(resObj.data)) {
                                  onDownloadsChange(resObj.data)
                                }
                              } catch (err) {
                                console.error("[DownloadManager] 暂停/恢复下载失败:", err)
                              }
                            }
                          },
                          itemObj.paused
                            ? trs(
                              "浏览器/下载/恢复",
                              {
                                cn: "继续",
                                en: "Resume"
                              }
                            )
                            : trs(
                              "浏览器/下载/暂停",
                              {
                                cn: "暂停",
                                en: "Pause"
                              }
                            )
                        ),
                        m(
                          Tag,
                          {
                            isBtn: true,
                            color: "pink_1",
                            onclick: async () => {
                              try {
                                const resObj = await settingData.fnCall("appDispatch", [
                                  appId,
                                  "cancelDownload",
                                  {
                                    id: itemObj.id
                                  }
                                ])
                                if (resObj && resObj.ok && Array.isArray(resObj.data)) {
                                  onDownloadsChange(resObj.data)
                                }
                              } catch (err) {
                                console.error("[DownloadManager] 取消下载失败:", err)
                              }
                            }
                          },
                          trs(
                            "浏览器/下载/取消",
                            {
                              cn: "取消",
                              en: "Cancel"
                            }
                          )
                        )
                      ]
                      : itemObj.state === "interrupted"
                        ? [
                          m(
                            Tag,
                            {
                              isBtn: true,
                              color: "main",
                              onclick: async () => {
                                try {
                                  const resObj = await settingData.fnCall("appDispatch", [
                                    appId,
                                    "resumeDownload",
                                    {
                                      id: itemObj.id
                                    }
                                  ])
                                  if (resObj && resObj.ok && Array.isArray(resObj.data)) {
                                    onDownloadsChange(resObj.data)
                                  }
                                } catch (err) {
                                  console.error("[DownloadManager] 继续/重试下载失败:", err)
                                }
                              }
                            },
                            itemObj.canResume
                              ? trs(
                                "浏览器/下载/恢复",
                                {
                                  cn: "继续",
                                  en: "Resume"
                                }
                              )
                              : trs(
                                "浏览器/下载/重试",
                                {
                                  cn: "重试",
                                  en: "Retry"
                                }
                              )
                          ),
                          itemObj.canResume
                            ? m(
                              Tag,
                              {
                                isBtn: true,
                                color: "pink_1",
                                onclick: async () => {
                                  try {
                                    const resObj = await settingData.fnCall("appDispatch", [
                                      appId,
                                      "cancelDownload",
                                      {
                                        id: itemObj.id
                                      }
                                    ])
                                    if (resObj && resObj.ok && Array.isArray(resObj.data)) {
                                      onDownloadsChange(resObj.data)
                                    }
                                  } catch (err) {
                                    console.error("[DownloadManager] 取消下载失败:", err)
                                  }
                                }
                              },
                              trs(
                                "浏览器/下载/取消",
                                {
                                  cn: "取消",
                                  en: "Cancel"
                                }
                              )
                            )
                            : null
                        ]
                        : itemObj.state === "completed"
                          ? [
                            m(
                              Tag,
                              {
                                isBtn: true,
                                color: "main",
                                onclick: async () => {
                                  try {
                                    await settingData.fnCall("appDispatch", [
                                      appId,
                                      "openDownloadFile",
                                      {
                                        id: itemObj.id
                                      }
                                    ])
                                  } catch (err) {
                                    console.error("[DownloadManager] 打开文件失败:", err)
                                  }
                                }
                              },
                              trs(
                                "浏览器/下载/打开文件",
                                {
                                  cn: "打开文件",
                                  en: "Open"
                                }
                              )
                            ),
                            m(
                              Tag,
                              {
                                isBtn: true,
                                color: "gray_2",
                                onclick: async () => {
                                  try {
                                    await settingData.fnCall("appDispatch", [
                                      appId,
                                      "openDownloadFolder",
                                      {
                                        id: itemObj.id
                                      }
                                    ])
                                  } catch (err) {
                                    console.error("[DownloadManager] 定位文件失败:", err)
                                  }
                                }
                              },
                              trs(
                                "浏览器/下载/定位文件",
                                {
                                  cn: "打开位置",
                                  en: "Reveal"
                                }
                              )
                            )
                          ]
                          : null
                  )
                ]
              )
            })
        )
      ]
    )
  }
})
