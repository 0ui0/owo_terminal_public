import scheduleData from "./scheduleData.js"

// 计划任务 App 前端组件
// 采用对讲机设置面板（ConfigModal.js）一致的表单风格，并使用系统注入的 Box / Tag / iconTag 组件
export default ({ appId, m, Notice, Box, Tag, iconTag, comData, commonData, settingData, iconPark, getColor, getSize, trs, sysMenu }) => {
  const t = (keyStr, dictObj) => (typeof trs === "function" ? trs(keyStr, dictObj) : (dictObj?.cn || keyStr))

  let boundListIdNum = 0
  let schedulerRunningBool = true
  let tasksArr = []
  let selectedTaskIdStr = ""
  let isEditingNewBool = false
  let memoDraftStr = ""
  let memoDirtyBool = false
  let isSavingMemoBool = false
  let memoSavedPopBool = false
  let memoPopTimerNum = 0
  let clockTickTimerNum = 0
  let focusedFieldStr = ""

  let formObj = {
    name: "",
    prompt: "",
    scheduleType: "every",
    durationVal: 10,
    durationUnit: "sec",
    timeOfDay: "09:00",
    weekdays: [1, 2, 3, 4, 5],
    cronExpr: "0 9 * * *",
    memo: ""
  }

  const getUnitMultiplier = (unitStr) => (unitStr === "hour" ? 3600 : (unitStr === "min" ? 60 : 1))
  const getMinDurationForUnit = (unitStr) => (unitStr === "sec" ? 10 : 1)

  const getDurationInSeconds = () => {
    const minValNum = getMinDurationForUnit(formObj.durationUnit)
    const valNum = Math.max(minValNum, Number(formObj.durationVal) || minValNum)
    return Math.max(10, valNum * getUnitMultiplier(formObj.durationUnit))
  }

  const resetFormForNew = () => {
    formObj = {
      name: "",
      prompt: "",
      scheduleType: "every",
      durationVal: 10,
      durationUnit: "sec",
      timeOfDay: "09:00",
      weekdays: [1, 2, 3, 4, 5],
      cronExpr: "0 9 * * *",
      memo: ""
    }
  }

  const getSelectedTask = () => tasksArr.find((item) => item.id === selectedTaskIdStr) || null

  const syncMemoFromSelection = (forceBool = false) => {
    const taskObj = getSelectedTask()
    if (!taskObj) {
      memoDraftStr = ""
      memoDirtyBool = false
      return
    }
    if (forceBool || !memoDirtyBool) {
      memoDraftStr = String(taskObj.memo || "")
      memoDirtyBool = false
    }
  }

  const applyState = (dataObj) => {
    if (!dataObj) {
      return
    }
    if (dataObj.listId !== undefined) {
      boundListIdNum = Number(dataObj.listId) || 0
    }
    if (dataObj.running !== undefined) {
      schedulerRunningBool = Boolean(dataObj.running)
    }
    if (Array.isArray(dataObj.tasks)) {
      tasksArr = dataObj.tasks
      if (selectedTaskIdStr && !tasksArr.some((item) => item.id === selectedTaskIdStr)) {
        selectedTaskIdStr = tasksArr[0]?.id || ""
        syncMemoFromSelection(true)
      } else if (!selectedTaskIdStr && !isEditingNewBool && tasksArr.length > 0) {
        selectedTaskIdStr = tasksArr[0].id
        syncMemoFromSelection(true)
      } else {
        syncMemoFromSelection(false)
      }
    }
    m.redraw()
  }

  const refreshState = async () => {
    try {
      const resObj = await settingData.fnCall("appDispatch", [appId, "getState", {}])
      if (resObj?.ok && resObj.data) {
        applyState(resObj.data)
      }
    } catch (err) {
      console.error("[ScheduleFrontend] 获取计划任务状态失败:", err)
    }
  }

  // 对齐 ConfigModal.js 的 Card（使用系统 Box 作为 Surface 容器）
  const renderCard = (childrenArr, colorStr = "gray_4", paddingNum = 3) => m(
    Box,
    {
      color: colorStr,
      isBlock: true,
      style: {
        margin: 0,
        padding: `${getSize(paddingNum)}rem`,
        borderRadius: `${getSize(8)}rem`,
        display: "flex",
        flexDirection: "column",
        gap: `${getSize(2.5)}rem`
      }
    },
    childrenArr
  )

  // 对齐 ConfigModal.js 的 FormItem（小字标签在上 + 控件居中撑满 + 可选提示在下）
  const renderFormItem = (labelStr, controlVnode, hintStr = "") => m(
    "",
    {
      style: {
        display: "flex",
        flexDirection: "column",
        gap: `${getSize(1.5)}rem`
      }
    },
    [
      labelStr
        ? m(
            "",
            {
              style: {
                fontSize: `${getSize(3)}rem`,
                lineHeight: 1.3,
                opacity: 0.72
              }
            },
            labelStr
          )
        : null,
      controlVnode,
      hintStr
        ? m(
            "",
            {
              style: {
                fontSize: `${getSize(3)}rem`,
                lineHeight: 1.4,
                opacity: 0.56
              }
            },
            hintStr
          )
        : null
    ]
  )

  // 使用系统 iconTag / Tag 实现胶囊按钮
  const renderActionBtn = ({ iconName = "", label = "", color = "gray_1", disabled = false, onclick }) => {
    if (iconName && iconTag) {
      return m(
        iconTag,
        {
          iconName,
          bgColor: getColor(color).back,
          fgColor: getColor(color).front,
          isBtn: !disabled,
          styleExt: {
            margin: 0,
            marginLeft: 0,
            marginRight: 0,
            padding: `${getSize(1)}rem ${getSize(2.5)}rem`,
            opacity: disabled ? 0.48 : 1,
            cursor: disabled ? "not-allowed" : "pointer",
            whiteSpace: "nowrap"
          },
          ext: {
            onclick: disabled ? null : onclick
          }
        },
        label ? [label] : []
      )
    }
    return m(
      Tag,
      {
        color,
        isBtn: !disabled,
        styleExt: {
          margin: 0,
          padding: `${getSize(1)}rem ${getSize(2.5)}rem`,
          opacity: disabled ? 0.48 : 1,
          cursor: disabled ? "not-allowed" : "pointer",
          whiteSpace: "nowrap"
        },
        ext: {
          onclick: disabled ? null : onclick
        }
      },
      label
    )
  }

  // 对齐 ConfigModal.js 的胶囊分段切换器（外槽 trackColor + 内选中态 main）
  const renderSegmented = (itemsArr, activeKeyStr, onSelectFn, trackColorStr = "gray_1", multiArr = null) => m(
    Box,
    {
      color: trackColorStr,
      isBlock: true,
      style: {
        display: "flex",
        alignItems: "center",
        width: "100%",
        boxSizing: "border-box",
        gap: `${getSize(1)}rem`,
        margin: 0,
        padding: `${getSize(1)}rem`,
        borderRadius: `${getSize(8)}rem`
      }
    },
    itemsArr.map(([keyStr, labelStr]) => {
      const isActiveBool = Array.isArray(multiArr) ? multiArr.includes(keyStr) : activeKeyStr === keyStr
      return m(
        Box,
        {
          color: isActiveBool ? "main" : trackColorStr,
          isBtn: true,
          style: {
            flex: 1,
            margin: 0,
            padding: `${getSize(1)}rem ${getSize(2)}rem`,
            fontSize: `${getSize(3.2)}rem`,
            lineHeight: 1.3,
            borderRadius: `${getSize(8)}rem`,
            textAlign: "center",
            whiteSpace: "nowrap"
          },
          ext: {
            onclick: () => {
              onSelectFn(keyStr)
              m.redraw()
            }
          }
        },
        labelStr
      )
    })
  )

  // 对齐 ConfigModal.js 的无边框柔和底色输入框
  const renderInput = ({
    fieldKey,
    value = "",
    placeholder = "",
    type = "text",
    align = "left",
    color = "gray_1",
    radius = "full",
    oninput
  }) => {
    const isFocusedBool = focusedFieldStr === fieldKey
    const radiusStr = radius === "none"
      ? "0"
      : radius === "left"
        ? `${getSize(8)}rem 0 0 ${getSize(8)}rem`
        : radius === "right"
          ? `0 ${getSize(8)}rem ${getSize(8)}rem 0`
          : `${getSize(8)}rem`
    return m(
      "",
      {
        style: {
          fontSize: `${getSize(3.5)}rem`,
          lineHeight: 1.3,
          display: "flex",
          alignItems: "center",
          padding: `${getSize(1.5)}rem ${getSize(3)}rem`,
          borderRadius: radiusStr,
          border: `${getSize(0.25)}rem solid ${isFocusedBool ? getColor("main").back : "transparent"}`,
          background: getColor(color).back,
          color: getColor(color).front,
          transition: "border-color 0.15s ease"
        }
      },
      m(
        "input",
        {
          type,
          value,
          placeholder,
          onfocus: () => {
            focusedFieldStr = fieldKey
            m.redraw()
          },
          onblur: () => {
            if (focusedFieldStr === fieldKey) {
              focusedFieldStr = ""
              m.redraw()
            }
          },
          oninput: (e) => {
            oninput(e.target.value)
            m.redraw()
          },
          style: {
            font: "inherit",
            width: "100%",
            minWidth: 0,
            margin: 0,
            padding: 0,
            border: "none",
            outline: "none",
            background: "transparent",
            color: "inherit",
            textAlign: align
          }
        }
      )
    )
  }

  // 对齐 ConfigModal.js 的柔和底色多行文本框
  const renderTextarea = ({ fieldKey, rows = 3, value = "", placeholder = "", color = "gray_1", oninput }) => {
    const isFocusedBool = focusedFieldStr === fieldKey
    return m(
      "",
      {
        style: {
          fontSize: `${getSize(3.5)}rem`,
          lineHeight: 1.6,
          padding: `${getSize(2)}rem ${getSize(3)}rem`,
          borderRadius: `${getSize(8)}rem`,
          border: `${getSize(0.25)}rem solid ${isFocusedBool ? getColor("main").back : "transparent"}`,
          background: getColor(color).back,
          color: getColor(color).front,
          transition: "border-color 0.15s ease"
        }
      },
      m(
        "textarea",
        {
          rows,
          value,
          placeholder,
          onfocus: () => {
            focusedFieldStr = fieldKey
            m.redraw()
          },
          onblur: () => {
            if (focusedFieldStr === fieldKey) {
              focusedFieldStr = ""
              m.redraw()
            }
          },
          oninput: (e) => {
            oninput(e.target.value)
            m.redraw()
          },
          style: {
            font: "inherit",
            display: "block",
            width: "100%",
            minWidth: 0,
            margin: 0,
            padding: 0,
            border: "none",
            outline: "none",
            resize: "none",
            background: "transparent",
            color: "inherit"
          }
        }
      )
    )
  }

  // 对齐 ConfigModal.js「说话人编号」的步进器（− | 输入框 | +），纯文本输入绝不用原生上下箭头
  const renderStepper = ({ fieldKey, value, min = 10, max = 86400, step = 10, onChange }) => m(
    "",
    {
      style: {
        display: "flex",
        alignItems: "stretch",
        gap: 0
      }
    },
    [
      m(
        Box,
        {
          color: "gray_1",
          isBtn: true,
          style: {
            margin: 0,
            padding: `${getSize(1)}rem ${getSize(2.5)}rem`,
            borderRadius: `${getSize(8)}rem 0 0 ${getSize(8)}rem`,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center"
          },
          ext: {
            onclick: () => {
              const curNum = Number(value) || min
              onChange(Math.max(min, curNum - step))
              m.redraw()
            }
          }
        },
        "−"
      ),
      m(
        "",
        {
          style: {
            flex: 1,
            minWidth: 0
          }
        },
        renderInput({
          fieldKey,
          value: String(value),
          type: "text",
          radius: "none",
          align: "center",
          oninput: (rawStr) => {
            const cleanedStr = rawStr.replace(/[^\d]/g, "")
            if (cleanedStr === "") {
              onChange("")
              return
            }
            const parsedNum = Number(cleanedStr)
            if (!Number.isNaN(parsedNum)) {
              onChange(Math.min(max, parsedNum))
            }
          }
        })
      ),
      m(
        Box,
        {
          color: "gray_1",
          isBtn: true,
          style: {
            margin: 0,
            padding: `${getSize(1)}rem ${getSize(2.5)}rem`,
            borderRadius: `0 ${getSize(8)}rem ${getSize(8)}rem 0`,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center"
          },
          ext: {
            onclick: () => {
              const curNum = Number(value) || min
              onChange(Math.min(max, curNum + step))
              m.redraw()
            }
          }
        },
        "+"
      )
    ]
  )

  const formatCountdown = (tsNum) => {
    if (!tsNum || !Number.isFinite(tsNum)) {
      return "—"
    }
    const diffSecNum = Math.max(0, Math.round((tsNum - Date.now()) / 1000))
    if (diffSecNum < 60) {
      return `${diffSecNum}s`
    }
    if (diffSecNum < 3600) {
      return `${Math.floor(diffSecNum / 60)}m ${diffSecNum % 60}s`
    }
    return `${Math.floor(diffSecNum / 3600)}h ${Math.floor((diffSecNum % 3600) / 60)}m`
  }

  const formatDateTime = (tsNum) => {
    if (!tsNum || !Number.isFinite(tsNum)) {
      return "—"
    }
    const d = new Date(tsNum)
    const p = (n) => String(n).padStart(2, "0")
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
  }

  const getSessionLabel = (listIdNum) => {
    const listsArr = comData?.data?.get?.()?.chatLists || []
    const matchedObj = listsArr.find((item) => Number(item.id) === Number(listIdNum))
    if (matchedObj) {
      return matchedObj.name || (Number(matchedObj.id) === 0 ? t("计划任务/主会话", { cn: "主会话", en: "Main" }) : `#${matchedObj.id}`)
    }
    return Number(listIdNum) === 0 ? t("计划任务/主会话", { cn: "主会话", en: "Main" }) : `#${listIdNum}`
  }

  const getScheduleSummary = (taskObj) => {
    if (taskObj.scheduleType === "once") {
      return t("计划任务/一次性", { cn: "一次性", en: "Once" })
    }
    if (taskObj.scheduleType === "every") {
      const secNum = Number(taskObj.intervalSec) || 10
      if (secNum >= 3600 && secNum % 3600 === 0) {
        return `${t("计划任务/每", { cn: "每", en: "Every" })} ${secNum / 3600} ${t("计划任务/小时", { cn: "小时", en: "h" })}`
      }
      if (secNum >= 60 && secNum % 60 === 0) {
        return `${t("计划任务/每", { cn: "每", en: "Every" })} ${secNum / 60} ${t("计划任务/分钟", { cn: "分钟", en: "min" })}`
      }
      return `${t("计划任务/每", { cn: "每", en: "Every" })} ${secNum} ${t("计划任务/秒", { cn: "秒", en: "s" })}`
    }
    if (taskObj.scheduleType === "daily") {
      return `${t("计划任务/每天", { cn: "每天", en: "Daily" })} ${taskObj.timeOfDay || "09:00"}`
    }
    if (taskObj.scheduleType === "weekly") {
      return `${t("计划任务/每周", { cn: "每周", en: "Weekly" })} ${taskObj.timeOfDay || "09:00"}`
    }
    return `Cron: ${taskObj.cronExpr || ""}`
  }



  const openTargetSessionMenu = (e, onPick) => {
    if (e && typeof e.stopPropagation === "function") {
      e.stopPropagation()
    }
    const rectObj = e?.currentTarget?.getBoundingClientRect?.() || {
      left: 10,
      bottom: 40
    }
    const listsArr = comData?.data?.get?.()?.chatLists || [{ id: 0, name: t("计划任务/主会话", { cn: "主会话", en: "Main" }) }]
    Notice.launch({
      newWindow: true,
      closeOnClickOutside: true,
      sign: `schedule_session_pick_${appId}`,
      win: {
        x: Math.max(10, rectObj.left),
        y: rectObj.bottom + 6
      },
      tip: t("计划任务/选择会话", { cn: "选择会话列表", en: "Select Session List" }),
      content: {
        view: (v) => m(
          sysMenu,
          {
            menuItems: listsArr.map((listObj) => {
              const idNum = Number(listObj.id) || 0
              return {
                name: `${listObj.name || (idNum === 0 ? t("计划任务/主会话", { cn: "主会话", en: "Main" }) : `#${idNum}`)} (#${idNum})`,
                onclick: async () => {
                  v.attrs.delete()
                  await onPick(idNum)
                }
              }
            })
          }
        )
      }
    })
  }

  const instanceInterface = {
    onDispatch: (msg, callback) => {
      if (msg.action === "stateUpdated") {
        applyState(msg.args)
      }
      if (typeof callback === "function") {
        callback({ ok: true })
      }
    }
  }

  scheduleData.addTool("commonData", commonData)
  scheduleData.registerInstances(appId, instanceInterface)
  if (commonData && commonData.registerApp) {
    commonData.registerApp(appId, scheduleData)
  }

  return {
    async oninit(vnode) {
      if (vnode.attrs?.data?.listId !== undefined) {
        boundListIdNum = Number(vnode.attrs.data.listId) || 0
      }
      resetFormForNew()
      await refreshState()
      clockTickTimerNum = setInterval(() => {
        if (tasksArr.some((item) => item.status === "active")) {
          m.redraw()
        }
      }, 1000)
    },

    onremove() {
      clearInterval(clockTickTimerNum)
      clearTimeout(memoPopTimerNum)
      scheduleData.unregisterInstances(appId, commonData)
    },

    view() {
      const selectedTaskObj = getSelectedTask()

      return m(
        "",
        {
          style: {
            width: "100%",
            height: "100%",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            gap: `${getSize(3)}rem`,
            padding: `${getSize(3)}rem`,
            background: getColor("gray_1").back,
            color: getColor("gray_1").front,
            overflowX: "hidden",
            overflowY: "auto"
          }
        },
        [
          // 顶部导航条（使用 Box / iconTag / Tag）
          m(
            Box,
            {
              color: "gray_4",
              isBlock: true,
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: `${getSize(2)}rem`,
                flexWrap: "wrap",
                margin: 0,
                padding: `${getSize(1.5)}rem ${getSize(2)}rem`,
                borderRadius: `${getSize(8)}rem`,
                flexShrink: 0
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
                    flexWrap: "wrap"
                  }
                },
                [
                  renderActionBtn({
                    iconName: isEditingNewBool ? "Close" : "Plus",
                    label: isEditingNewBool
                      ? t("计划任务/返回列表", { cn: "取消新建", en: "Cancel" })
                      : t("计划任务/新建任务", { cn: "新建计划任务", en: "New Task" }),
                    color: isEditingNewBool ? "gray_1" : "main",
                    onclick: () => {
                      isEditingNewBool = !isEditingNewBool
                      if (isEditingNewBool) {
                        resetFormForNew()
                      }
                      m.redraw()
                    }
                  }),
                  m(
                    iconTag,
                    {
                      iconName: "AlarmClock",
                      bgColor: getColor(schedulerRunningBool ? "green_1" : "gray_1").back,
                      fgColor: getColor(schedulerRunningBool ? "green_1" : "gray_1").front,
                      isBtn: false,
                      styleExt: {
                        margin: 0,
                        marginLeft: 0,
                        marginRight: 0,
                        cursor: "default"
                      }
                    },
                    [
                      schedulerRunningBool
                        ? t("计划任务/运行提示", { cn: "运行中 · 最小化可常驻", en: "Active · Minimize to keep running" })
                        : t("计划任务/已暂停", { cn: "已停止", en: "Stopped" })
                    ]
                  )
                ]
              ),
              renderActionBtn({
                iconName: "Down",
                label: `${getSessionLabel(boundListIdNum)} (#${boundListIdNum})`,
                color: "gray_1",
                onclick: (e) => openTargetSessionMenu(e, async (idNum) => {
                  try {
                    const resObj = await settingData.fnCall("appDispatch", [
                      appId,
                      "switchList",
                      { listId: idNum }
                    ])
                    if (resObj?.ok && resObj.data) {
                      isEditingNewBool = false
                      selectedTaskIdStr = ""
                      applyState(resObj.data)
                    }
                  } catch (err) {
                    console.error("[ScheduleFrontend] 切换绑定会话列表失败:", err)
                  }
                })
              })
            ]
          ),

          // 主体双栏工作区
          m(
            "",
            {
              style: {
                flex: 1,
                minHeight: 0,
                display: "flex",
                flexWrap: "wrap",
                alignItems: "flex-start",
                gap: `${getSize(3)}rem`
              }
            },
            [
              // 左侧任务列表卡片
              m(
                Box,
                {
                  color: "gray_4",
                  isBlock: true,
                  style: {
                    flex: "1 1 22rem",
                    minWidth: 0,
                    boxSizing: "border-box",
                    display: "flex",
                    flexDirection: "column",
                    gap: `${getSize(2)}rem`,
                    margin: 0,
                    padding: `${getSize(3)}rem`,
                    borderRadius: `${getSize(8)}rem`
                  }
                },
                tasksArr.length === 0
                  ? m(
                      "",
                      {
                        style: {
                          padding: `${getSize(6)}rem ${getSize(2)}rem`,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: `${getSize(2)}rem`,
                          textAlign: "center",
                          opacity: 0.6
                        }
                      },
                      [
                        iconPark
                          ? m.trust(iconPark.getIcon("AlarmClock", { fill: getColor("gray_4").front, size: `${getSize(8)}rem` }))
                          : null,
                        m(
                          "",
                          {
                            style: {
                              fontSize: `${getSize(3)}rem`
                            }
                          },
                          t("计划任务/空列表", { cn: "当前会话列表暂无计划任务", en: "No scheduled tasks yet" })
                        )
                      ]
                    )
                  : tasksArr.map((taskObj) => {
                      const isSelBool = !isEditingNewBool && taskObj.id === selectedTaskIdStr
                      const statusColorStr = taskObj.status === "active"
                        ? "green_1"
                        : (taskObj.status === "paused" ? "yellow_1" : "gray_2")
                      return m(
                        Box,
                        {
                          color: "gray_1",
                          isBlock: true,
                          isBtn: true,
                          style: {
                            display: "flex",
                            flexDirection: "column",
                            gap: `${getSize(1)}rem`,
                            margin: 0,
                            padding: `${getSize(2.5)}rem ${getSize(3)}rem`,
                            borderRadius: `${getSize(8)}rem`,
                            textAlign: "left",
                            border: isSelBool
                              ? `${getSize(0.5)}rem solid ${getColor("main").back}`
                              : `${getSize(0.5)}rem solid transparent`
                          },
                          ext: {
                            onclick: () => {
                              isEditingNewBool = false
                              selectedTaskIdStr = taskObj.id
                              syncMemoFromSelection(true)
                              m.redraw()
                            }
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
                                  style: {
                                    fontSize: `${getSize(3.5)}rem`,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap"
                                  }
                                },
                                taskObj.name
                              ),
                              m(
                                Tag,
                                {
                                  color: statusColorStr,
                                  styleExt: {
                                    margin: 0,
                                    flexShrink: 0
                                  }
                                },
                                taskObj.status === "active"
                                  ? t("计划任务/状态/运行中", { cn: "运行中", en: "Active" })
                                  : (taskObj.status === "paused"
                                    ? t("计划任务/状态/已暂停", { cn: "已暂停", en: "Paused" })
                                    : t("计划任务/状态/已结束", { cn: "已结束", en: "Ended" }))
                              )
                            ]
                          ),
                          m(
                            "",
                            {
                              style: {
                                fontSize: `${getSize(3)}rem`,
                                opacity: 0.68,
                                display: "flex",
                                justifyContent: "space-between",
                                gap: `${getSize(2)}rem`,
                                flexWrap: "wrap"
                              }
                            },
                            [
                              m("span", getScheduleSummary(taskObj)),
                              m(
                                "span",
                                taskObj.status === "active"
                                  ? `${t("计划任务/下次", { cn: "下次", en: "Next" })}: ${formatCountdown(taskObj.nextRunAt)}`
                                  : `${t("计划任务/已执行", { cn: "已执行", en: "Runs" })}: ${taskObj.runCount || 0}`
                              )
                            ]
                          )
                        ]
                      )
                    })
              ),

              // 右侧详情 / 新建面板（完全对齐 ConfigModal.js：gray_1 底上排列 gray_4 卡片，卡片内用 gray_1 控件）
              m(
                "",
                {
                  style: {
                    flex: "2 1 36rem",
                    minWidth: 0,
                    display: "flex",
                    flexDirection: "column",
                    gap: `${getSize(2.5)}rem`
                  }
                },
                isEditingNewBool
                  ? [
                      // 1. 触发周期（顶部胶囊分段切换，完全对齐 ConfigModal 引擎切换）
                      renderFormItem(
                        t("计划任务/字段/类型", { cn: "触发周期类型", en: "Schedule Type" }),
                        renderSegmented(
                          [
                            ["once", t("计划任务/类型/一次", { cn: "一次性", en: "Once" })],
                            ["every", t("计划任务/类型/间隔短", { cn: "固定间隔", en: "Every" })],
                            ["daily", t("计划任务/类型/每天短", { cn: "每天", en: "Daily" })],
                            ["weekly", t("计划任务/类型/每周短", { cn: "每周", en: "Weekly" })],
                            ["cron", "Cron"]
                          ],
                          formObj.scheduleType,
                          (nextTypeStr) => {
                            formObj.scheduleType = nextTypeStr
                          },
                          "gray_4"
                        )
                      ),

                      // 2. 任务名称与指令卡片
                      renderCard([
                        renderFormItem(
                          t("计划任务/字段/名称", { cn: "任务名称", en: "Task Name" }),
                          renderInput({
                            fieldKey: "name",
                            value: formObj.name,
                            placeholder: t("计划任务/名称占位", { cn: "如：每 10 秒巡检测试", en: "e.g. Check logs..." }),
                            oninput: (valStr) => {
                              formObj.name = valStr
                            }
                          })
                        ),
                        renderFormItem(
                          t("计划任务/字段/指令", { cn: "触发指令", en: "Prompt" }),
                          renderTextarea({
                            fieldKey: "prompt",
                            rows: 3,
                            value: formObj.prompt,
                            placeholder: t("计划任务/指令占位", { cn: "到点时自动发给 AI 的指令内容...", en: "Prompt sent to AI on trigger..." }),
                            oninput: (valStr) => {
                              formObj.prompt = valStr
                            }
                          })
                        )
                      ]),

                      // 3. 周期参数配置卡片（对齐 ConfigModal 的 2 列 grid + 步进器 + 胶囊单位切换）
                      renderCard([
                        (formObj.scheduleType === "once" || formObj.scheduleType === "every")
                          ? m(
                              "",
                              {
                                style: {
                                  display: "grid",
                                  gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 0.9fr)",
                                  gap: `${getSize(2.5)}rem`
                                }
                              },
                              [
                                renderFormItem(
                                  formObj.scheduleType === "once"
                                    ? t("计划任务/字段/延迟", { cn: "延迟触发时长（最低 10 秒）", en: "Trigger After (Min 10s)" })
                                    : t("计划任务/字段/间隔", { cn: "执行间隔时长（最低 10 秒）", en: "Interval (Min 10s)" }),
                                  renderStepper({
                                    fieldKey: "durationVal",
                                    value: formObj.durationVal,
                                    min: getMinDurationForUnit(formObj.durationUnit),
                                    max: formObj.durationUnit === "sec" ? 86400 : (formObj.durationUnit === "min" ? 1440 : 720),
                                    step: formObj.durationUnit === "sec" ? 10 : 1,
                                    onChange: (nextVal) => {
                                      formObj.durationVal = nextVal
                                    }
                                  })
                                ),
                                renderFormItem(
                                  t("计划任务/字段/单位", { cn: "时间单位", en: "Unit" }),
                                  renderSegmented(
                                    [
                                      ["sec", t("计划任务/单位/秒", { cn: "秒", en: "sec" })],
                                      ["min", t("计划任务/单位/分", { cn: "分", en: "min" })],
                                      ["hour", t("计划任务/单位/时", { cn: "时", en: "hr" })]
                                    ],
                                    formObj.durationUnit,
                                    (unitValStr) => {
                                      formObj.durationUnit = unitValStr
                                      const minForNewUnitNum = getMinDurationForUnit(unitValStr)
                                      if ((Number(formObj.durationVal) || 0) < minForNewUnitNum) {
                                        formObj.durationVal = minForNewUnitNum
                                      }
                                    },
                                    "gray_1"
                                  )
                                )
                              ]
                            )
                          : null,

                        (formObj.scheduleType === "daily" || formObj.scheduleType === "weekly")
                          ? renderFormItem(
                              t("计划任务/字段/时刻", { cn: "触发时刻 (HH:mm)", en: "Time of Day" }),
                              renderInput({
                                fieldKey: "timeOfDay",
                                type: "time",
                                value: formObj.timeOfDay,
                                align: "center",
                                oninput: (valStr) => {
                                  formObj.timeOfDay = valStr
                                }
                              })
                            )
                          : null,

                        formObj.scheduleType === "weekly"
                          ? renderFormItem(
                              t("计划任务/字段/星期", { cn: "重复星期", en: "Weekdays" }),
                              renderSegmented(
                                [
                                  [1, t("计划任务/周/一", { cn: "一", en: "M" })],
                                  [2, t("计划任务/周/二", { cn: "二", en: "T" })],
                                  [3, t("计划任务/周/三", { cn: "三", en: "W" })],
                                  [4, t("计划任务/周/四", { cn: "四", en: "T" })],
                                  [5, t("计划任务/周/五", { cn: "五", en: "F" })],
                                  [6, t("计划任务/周/六", { cn: "六", en: "S" })],
                                  [0, t("计划任务/周/日", { cn: "日", en: "S" })]
                                ],
                                null,
                                (dayNum) => {
                                  const activeBool = formObj.weekdays.includes(dayNum)
                                  if (activeBool && formObj.weekdays.length > 1) {
                                    formObj.weekdays = formObj.weekdays.filter((d) => d !== dayNum)
                                  } else if (!activeBool) {
                                    formObj.weekdays = [...formObj.weekdays, dayNum]
                                  }
                                },
                                "gray_1",
                                formObj.weekdays
                              )
                            )
                          : null,

                        formObj.scheduleType === "cron"
                          ? renderFormItem(
                              t("计划任务/字段/Cron", { cn: "Cron 表达式（分 时 日 月 周）", en: "Cron Expression" }),
                              renderInput({
                                fieldKey: "cronExpr",
                                value: formObj.cronExpr,
                                placeholder: "0 9 * * *",
                                align: "center",
                                oninput: (valStr) => {
                                  formObj.cronExpr = valStr
                                }
                              })
                            )
                          : null
                      ]),

                      // 4. 初始 AI 留言板卡片（严格投递至当前绑定的会话列表）
                      renderCard([
                        renderFormItem(
                          t("计划任务/字段/初始留言", { cn: "初始 AI 留言板（可选，每次触发自动拼接）", en: "Initial AI Memo (Optional)" }),
                          renderTextarea({
                            fieldKey: "initMemo",
                            rows: 2,
                            value: formObj.memo,
                            placeholder: t("计划任务/初始留言板", { cn: "可选，填写初始备忘或上下文...", en: "Initial memo (optional)..." }),
                            oninput: (valStr) => {
                              formObj.memo = valStr
                            }
                          })
                        )
                      ]),

                      // 5. 底部操作条
                      m(
                        "",
                        {
                          style: {
                            display: "flex",
                            justifyContent: "flex-end",
                            gap: `${getSize(2)}rem`
                          }
                        },
                        [
                          renderActionBtn({
                            iconName: "Close",
                            label: t("计划任务/取消", { cn: "取消", en: "Cancel" }),
                            color: "gray_4",
                            onclick: () => {
                              isEditingNewBool = false
                              m.redraw()
                            }
                          }),
                          renderActionBtn({
                            iconName: "Check",
                            label: t("计划任务/确认创建", { cn: "保存并启用", en: "Save & Start" }),
                            color: "main",
                            onclick: async () => {
                              if (!formObj.prompt.trim()) {
                                Notice.launch({ msg: t("计划任务/提示/指令为空", { cn: "请填写到点发给 AI 的指令内容", en: "Prompt is required" }) })
                                return
                              }
                              try {
                                const totalSecNum = getDurationInSeconds()
                                const resObj = await settingData.fnCall("appDispatch", [
                                  appId,
                                  "createTask",
                                  {
                                    name: formObj.name,
                                    prompt: formObj.prompt,
                                    scheduleType: formObj.scheduleType,
                                    intervalSec: totalSecNum,
                                    delaySec: totalSecNum,
                                    timeOfDay: formObj.timeOfDay,
                                    weekdays: formObj.weekdays,
                                    cronExpr: formObj.cronExpr,
                                    memo: formObj.memo
                                  }
                                ])
                                if (resObj?.ok && resObj.data) {
                                  isEditingNewBool = false
                                  selectedTaskIdStr = resObj.data.id
                                  await refreshState()
                                  syncMemoFromSelection(true)
                                } else {
                                  Notice.launch({ msg: resObj?.msg || t("计划任务/创建失败", { cn: "创建任务失败", en: "Create failed" }) })
                                }
                              } catch (err) {
                                console.error("[ScheduleFrontend] 创建任务失败:", err)
                                Notice.launch({ msg: `创建任务异常: ${err.message}` })
                              }
                            }
                          })
                        ]
                      )
                    ]
                  : selectedTaskObj
                    ? [
                        // 选中任务头部与指令卡片
                        renderCard([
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
                                    fontSize: `${getSize(4.5)}rem`
                                  }
                                },
                                selectedTaskObj.name
                              ),
                              m(
                                "",
                                {
                                  style: {
                                    display: "flex",
                                    gap: `${getSize(1.5)}rem`,
                                    flexWrap: "wrap"
                                  }
                                },
                                [
                                  renderActionBtn({
                                    iconName: selectedTaskObj.status === "active" ? "PauseOne" : "PlayOne",
                                    label: selectedTaskObj.status === "active"
                                      ? t("计划任务/暂停", { cn: "暂停", en: "Pause" })
                                      : t("计划任务/启用", { cn: "启用", en: "Resume" }),
                                    color: selectedTaskObj.status === "active" ? "yellow_1" : "green_1",
                                    onclick: async () => {
                                      try {
                                        await settingData.fnCall("appDispatch", [
                                          appId,
                                          "toggleTask",
                                          { taskId: selectedTaskObj.id }
                                        ])
                                      } catch (err) {
                                        console.error("[ScheduleFrontend] 切换任务状态失败:", err)
                                      }
                                    }
                                  }),
                                  renderActionBtn({
                                    iconName: "Send",
                                    label: t("计划任务/立即执行", { cn: "立即执行", en: "Run Now" }),
                                    color: "main",
                                    onclick: async () => {
                                      try {
                                        await settingData.fnCall("appDispatch", [
                                          appId,
                                          "runNow",
                                          { taskId: selectedTaskObj.id }
                                        ])
                                      } catch (err) {
                                        console.error("[ScheduleFrontend] 立即执行失败:", err)
                                      }
                                    }
                                  }),
                                  renderActionBtn({
                                    iconName: "Delete",
                                    label: t("计划任务/删除", { cn: "删除", en: "Delete" }),
                                    color: "red_1",
                                    onclick: async () => {
                                      try {
                                        await settingData.fnCall("appDispatch", [
                                          appId,
                                          "deleteTask",
                                          { taskId: selectedTaskObj.id }
                                        ])
                                      } catch (err) {
                                        console.error("[ScheduleFrontend] 删除任务失败:", err)
                                      }
                                    }
                                  })
                                ]
                              )
                            ]
                          ),
                          m(
                            "",
                            {
                              style: {
                                display: "flex",
                                flexWrap: "wrap",
                                gap: `${getSize(1.5)}rem`
                              }
                            },
                            [
                              m(Tag, { color: "gray_1", styleExt: { margin: 0 } }, getScheduleSummary(selectedTaskObj)),
                              m(Tag, { color: "gray_1", styleExt: { margin: 0 } }, `${getSessionLabel(boundListIdNum)} (#${boundListIdNum})`),
                              m(Tag, { color: "gray_1", styleExt: { margin: 0 } }, `${t("计划任务/次数", { cn: "已执行", en: "Runs" })}: ${selectedTaskObj.runCount || 0}`),
                              m(Tag, { color: "gray_1", styleExt: { margin: 0 } }, `${t("计划任务/下次触发", { cn: "下次", en: "Next" })}: ${formatDateTime(selectedTaskObj.nextRunAt)}`)
                            ]
                          ),
                          renderFormItem(
                            t("计划任务/字段/指令", { cn: "触发指令", en: "Prompt" }),
                            m(
                              Box,
                              {
                                color: "gray_1",
                                isBlock: true,
                                style: {
                                  margin: 0,
                                  padding: `${getSize(2)}rem ${getSize(3)}rem`,
                                  borderRadius: `${getSize(8)}rem`,
                                  whiteSpace: "pre-wrap",
                                  fontSize: `${getSize(3.5)}rem`
                                }
                              },
                              selectedTaskObj.prompt || t("计划任务/无指令", { cn: "（无指令内容）", en: "(Empty prompt)" })
                            )
                          )
                        ]),

                        // AI 留言板卡片
                        renderCard([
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
                                "span",
                                {
                                  style: {
                                    fontSize: `${getSize(3)}rem`,
                                    opacity: 0.72
                                  }
                                },
                                t("计划任务/留言板标题", { cn: "AI 留言板（每次触发自动拼接，管理员与 AI 均可编辑）", en: "AI Scratchpad Memo" })
                              ),
                              renderActionBtn({
                                iconName: memoSavedPopBool ? "Check" : "Edit",
                                label: memoSavedPopBool
                                  ? t("计划任务/留言板已保存", { cn: "已保存", en: "Saved" })
                                  : (isSavingMemoBool
                                    ? t("计划任务/保存中", { cn: "保存中...", en: "Saving..." })
                                    : t("计划任务/保存留言板", { cn: "保存留言板", en: "Save Memo" })),
                                color: memoSavedPopBool ? "green_1" : (memoDirtyBool ? "main" : "gray_1"),
                                disabled: isSavingMemoBool,
                                onclick: async () => {
                                  isSavingMemoBool = true
                                  m.redraw()
                                  try {
                                    const resObj = await settingData.fnCall("appDispatch", [
                                      appId,
                                      "updateMemo",
                                      {
                                        taskId: selectedTaskObj.id,
                                        mode: "write",
                                        content: memoDraftStr
                                      }
                                    ])
                                    if (resObj?.ok) {
                                      memoDirtyBool = false
                                      memoSavedPopBool = true
                                      clearTimeout(memoPopTimerNum)
                                      memoPopTimerNum = setTimeout(() => {
                                        memoSavedPopBool = false
                                        m.redraw()
                                      }, 1400)
                                    }
                                  } catch (err) {
                                    console.error("[ScheduleFrontend] 保存留言板失败:", err)
                                  } finally {
                                    isSavingMemoBool = false
                                    m.redraw()
                                  }
                                }
                              })
                            ]
                          ),
                          renderTextarea({
                            fieldKey: "memo",
                            rows: 4,
                            value: memoDraftStr,
                            placeholder: t("计划任务/留言板占位", { cn: "暂无留言。AI 可调用 scheduleMemo 写入跨轮次进度或待办，管理员也可以直接修改...", en: "Memo is empty..." }),
                            oninput: (valStr) => {
                              memoDraftStr = valStr
                              memoDirtyBool = true
                            }
                          })
                        ]),

                        // 最近执行回执卡片
                        renderCard([
                          renderFormItem(
                            t("计划任务/最近回执", { cn: "最近执行回执", en: "Recent Delivery Receipts" }),
                            (selectedTaskObj.receipts && selectedTaskObj.receipts.length > 0)
                              ? m(
                                  "",
                                  {
                                    style: {
                                      display: "flex",
                                      flexDirection: "column",
                                      gap: `${getSize(1.5)}rem`
                                    }
                                  },
                                  selectedTaskObj.receipts.slice(0, 8).map((rcpObj) => m(
                                    Box,
                                    {
                                      color: "gray_1",
                                      isBlock: true,
                                      style: {
                                        margin: 0,
                                        padding: `${getSize(1.5)}rem ${getSize(2.5)}rem`,
                                        borderRadius: `${getSize(8)}rem`,
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "space-between",
                                        gap: `${getSize(2)}rem`,
                                        fontSize: `${getSize(3)}rem`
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
                                          iconPark
                                            ? m.trust(iconPark.getIcon(rcpObj.ok ? "Success" : "Error", { fill: getColor("gray_1").front, size: `${getSize(4)}rem` }))
                                            : null,
                                          m("span", `${rcpObj.reason || ""} · ${rcpObj.msg || ""}`)
                                        ]
                                      ),
                                      m("span", { style: { opacity: 0.65, flexShrink: 0 } }, formatDateTime(rcpObj.at))
                                    ]
                                  ))
                                )
                              : m(
                                  "",
                                  {
                                    style: {
                                      fontSize: `${getSize(3)}rem`,
                                      opacity: 0.55
                                    }
                                  },
                                  t("计划任务/暂无回执", { cn: "尚未触发过执行", en: "No runs yet" })
                                )
                          )
                        ])
                      ]
                    : renderCard([
                        m(
                          "",
                          {
                            style: {
                              padding: `${getSize(6)}rem ${getSize(2)}rem`,
                              textAlign: "center",
                              opacity: 0.55,
                              fontSize: `${getSize(3)}rem`
                            }
                          },
                          t("计划任务/选择提示", { cn: "在左侧选择一个任务查看详情与留言板，或新建计划任务", en: "Select a task or create a new one" })
                        )
                      ])
              )
            ]
          )
        ]
      )
    }
  }
}
