import screenShareData from "./screenShareData.js"

// 共享屏幕与区域截图 App 前端组件（参考 pureOwOUI 样式，纯内联样式实现）
export default ({ appId, m, Notice, comData, commonData, chatData, settingData, getColor, getSize, trs, sysMenu }) => {
  const t = (keyStr, dictObj) => (typeof trs === "function" ? trs(keyStr, dictObj) : (dictObj?.cn || keyStr))

  let stateObj = {
    sharingEnabled: false,
    selectedSourceId: "",
    selectedSourceName: "",
    selectedSourceType: "screen",
    targetListId: 0,
    lastCapture: null,
    history: []
  }

  let sourcesArr = []
  let showSourcePickerBool = false
  let isCapturingBool = false
  let isSendingBool = false
  let cropModeBool = false
  let cropRectObj = null // { x, y, width, height } 归一化 0~1
  let isDraggingCropBool = false
  let dragStartObj = null
  let noteTextStr = ""
  let previewUrlStr = ""
  let lastErrorStr = ""
  let liveStream = null
  let liveStreamSourceIdStr = ""
  let isLivePreviewBool = false
  let liveVideoDom = null
  const btnFeedbackObj = {
    send: false,
    attach: false,
    copy: false
  }
  const btnTimerObj = {}

  const triggerBtnFeedback = (keyStr, durationMsNum = 1400) => {
    if (btnTimerObj[keyStr]) {
      clearTimeout(btnTimerObj[keyStr])
    }
    btnFeedbackObj[keyStr] = true
    m.redraw()
    btnTimerObj[keyStr] = setTimeout(() => {
      btnFeedbackObj[keyStr] = false
      delete btnTimerObj[keyStr]
      m.redraw()
    }, durationMsNum)
  }

  const clearBtnFeedbackTimers = () => {
    for (const keyStr of Object.keys(btnTimerObj)) {
      clearTimeout(btnTimerObj[keyStr])
      delete btnTimerObj[keyStr]
    }
  }

  const stopLiveStream = () => {
    if (liveStream) {
      try {
        for (const track of liveStream.getTracks()) {
          track.stop()
        }
      } catch {
        // 忽略停止异常
      }
      liveStream = null
    }
    liveStreamSourceIdStr = ""
    isLivePreviewBool = false
    liveVideoDom = null
  }

  const grabCurrentVideoFrame = (cropRatioObj = null) => {
    if (!isLivePreviewBool || !liveStream || !liveVideoDom) {
      return null
    }
    const vwNum = liveVideoDom.videoWidth || 0
    const vhNum = liveVideoDom.videoHeight || 0
    if (vwNum <= 0 || vhNum <= 0) {
      return null
    }
    try {
      let sxNum = 0
      let syNum = 0
      let swNum = vwNum
      let shNum = vhNum
      if (cropRatioObj && typeof cropRatioObj === "object") {
        const rxNum = Math.max(0, Math.min(1, Number(cropRatioObj.x) || 0))
        const ryNum = Math.max(0, Math.min(1, Number(cropRatioObj.y) || 0))
        const rwNum = Math.max(0, Math.min(1 - rxNum, Number(cropRatioObj.width) || 0))
        const rhNum = Math.max(0, Math.min(1 - ryNum, Number(cropRatioObj.height) || 0))
        if (rwNum > 0.01 && rhNum > 0.01) {
          swNum = Math.max(16, Math.round(vwNum * rwNum))
          shNum = Math.max(16, Math.round(vhNum * rhNum))
          sxNum = Math.min(vwNum - swNum, Math.max(0, Math.round(vwNum * rxNum)))
          syNum = Math.min(vhNum - shNum, Math.max(0, Math.round(vhNum * ryNum)))
        }
      }
      const canvasEl = document.createElement("canvas")
      canvasEl.width = swNum
      canvasEl.height = shNum
      const ctx = canvasEl.getContext("2d")
      ctx.drawImage(liveVideoDom, sxNum, syNum, swNum, shNum, 0, 0, swNum, shNum)
      return canvasEl.toDataURL("image/png")
    } catch (err) {
      console.warn("[ScreenShare] 从实时视频抓帧失败:", err)
      return null
    }
  }

  const startLiveStream = async (sourceIdStr) => {
    const targetIdStr = String(sourceIdStr || stateObj.selectedSourceId || "").trim()
    if (!targetIdStr) {
      return false
    }
    if (liveStream && liveStreamSourceIdStr === targetIdStr && liveStream.active) {
      isLivePreviewBool = true
      return true
    }
    stopLiveStream()
    if (!navigator?.mediaDevices?.getUserMedia) {
      return false
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          mandatory: {
            chromeMediaSource: "desktop",
            chromeMediaSourceId: targetIdStr,
            maxWidth: 1280,
            maxHeight: 720,
            maxFrameRate: 15
          }
        }
      })
      liveStream = stream
      liveStreamSourceIdStr = targetIdStr
      isLivePreviewBool = true
      lastErrorStr = ""
      m.redraw()
      return true
    } catch (err) {
      console.warn("[ScreenShare] 启动实时预览流失败，将回退静态快照:", err)
      stopLiveStream()
      m.redraw()
      return false
    }
  }

  const refreshState = async () => {
    try {
      const resObj = await settingData.fnCall("appDispatch", [appId, "getState", {}])
      if (resObj?.ok && resObj.data) {
        stateObj = resObj.data
        if (!previewUrlStr && stateObj.lastCapture?.url) {
          previewUrlStr = stateObj.lastCapture.url
        }
        m.redraw()
      }
    } catch (err) {
      console.error("[ScreenShare] 获取状态失败:", err)
    }
  }

  const loadSources = async (silentBool = false) => {
    try {
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "listSources",
        {
          width: 480,
          height: 270
        }
      ])
      if (resObj?.ok && Array.isArray(resObj.data)) {
        sourcesArr = resObj.data
        lastErrorStr = ""
        const matchedObj = sourcesArr.find((s) => s.id === stateObj.selectedSourceId) || sourcesArr[0]
        if (matchedObj) {
          if (!stateObj.selectedSourceId) {
            stateObj.selectedSourceId = matchedObj.id
            stateObj.selectedSourceName = matchedObj.name
            stateObj.selectedSourceType = matchedObj.kind
          }
          if (!previewUrlStr && matchedObj.thumbnailDataUrl) {
            previewUrlStr = matchedObj.thumbnailDataUrl
          }
        }
        m.redraw()
        return true
      }
      lastErrorStr = resObj?.msg || "获取桌面画面失败"
      if (!silentBool) {
        Notice.launch({ msg: lastErrorStr })
      }
      m.redraw()
      return false
    } catch (err) {
      const errMsgStr = err?.message || String(err || "未知错误")
      console.error("[ScreenShare] 加载可用画面失败:", err)
      lastErrorStr = `获取桌面画面失败: ${errMsgStr}`
      if (!silentBool) {
        Notice.launch({ msg: lastErrorStr })
      }
      m.redraw()
      return false
    }
  }

  const doCapture = async (cropOverrideObj = null, silentBool = false) => {
    if (isCapturingBool) {
      return null
    }
    isCapturingBool = true
    m.redraw()
    try {
      const frameDataUrlStr = grabCurrentVideoFrame(cropOverrideObj)
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "captureNow",
        {
          sourceId: stateObj.selectedSourceId || "",
          crop: frameDataUrlStr ? null : cropOverrideObj,
          frameDataUrl: frameDataUrlStr || "",
          skipFrontendFrame: !frameDataUrlStr
        }
      ])
      if (resObj?.ok && resObj.data) {
        stateObj.lastCapture = resObj.data
        previewUrlStr = resObj.data.url
        lastErrorStr = ""
        if (cropOverrideObj) {
          cropModeBool = false
          cropRectObj = null
        }
        return resObj.data
      }
      lastErrorStr = resObj?.msg || "截图失败"
      if (!silentBool) {
        Notice.launch({ msg: lastErrorStr })
      }
      return null
    } catch (err) {
      const errMsgStr = err?.message || String(err || "未知错误")
      console.error("[ScreenShare] 截图异常:", err)
      lastErrorStr = `截图异常: ${errMsgStr}`
      if (!silentBool) {
        Notice.launch({ msg: lastErrorStr })
      }
      return null
    } finally {
      isCapturingBool = false
      m.redraw()
    }
  }

  const toggleSharing = async () => {
    try {
      const nextBool = !stateObj.sharingEnabled
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "setShareState",
        {
          sharingEnabled: nextBool
        }
      ])
      if (resObj?.ok && resObj.data) {
        stateObj = resObj.data
        m.redraw()
      }
    } catch (err) {
      console.error("[ScreenShare] 切换共享授权失败:", err)
    }
  }

  const selectSource = async (srcObj) => {
    try {
      showSourcePickerBool = false
      cropRectObj = null
      cropModeBool = false
      if (srcObj.thumbnailDataUrl) {
        previewUrlStr = srcObj.thumbnailDataUrl
      }
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "setShareState",
        {
          selectedSourceId: srcObj.id,
          selectedSourceName: srcObj.name,
          selectedSourceType: srcObj.kind
        }
      ])
      if (resObj?.ok && resObj.data) {
        stateObj = resObj.data
      }
      m.redraw()
      const liveOkBool = await startLiveStream(srcObj.id)
      if (!liveOkBool) {
        await doCapture(null)
      }
    } catch (err) {
      console.error("[ScreenShare] 切换画面源失败:", err)
    }
  }

  const insertAttachmentToInput = async () => {
    const captureObj = cropModeBool && cropRectObj
      ? await doCapture(cropRectObj)
      : await doCapture(null)
    if (!captureObj || !chatData) {
      return
    }
    const listIdNum = Number(stateObj.targetListId) || 0
    const sessionObj = chatData.getSessionState ? chatData.getSessionState(listIdNum) : null
    if (!sessionObj) {
      Notice.launch({ msg: "未找到目标会话输入框" })
      return
    }
    if (!Array.isArray(sessionObj.attachments)) {
      sessionObj.attachments = []
    }
    sessionObj.attachments.push({
      id: captureObj.id,
      filename: captureObj.filename || captureObj.id,
      url: captureObj.url,
      type: "image"
    })
    const attachTagStr = `[attachid:${captureObj.id}] `
    const curTextStr = sessionObj.inputText || ""
    const notePartStr = noteTextStr.trim()
    const appendStr = notePartStr ? `${notePartStr}\n${attachTagStr}` : attachTagStr
    sessionObj.inputText = curTextStr
      ? `${curTextStr}${curTextStr.endsWith("\n") || curTextStr.endsWith(" ") ? "" : "\n"}${appendStr}`
      : appendStr
    noteTextStr = ""
    triggerBtnFeedback("attach")
  }

  const sendCaptureNow = async () => {
    if (isSendingBool) {
      return
    }
    isSendingBool = true
    m.redraw()
    try {
      const captureObj = cropModeBool && cropRectObj
        ? await doCapture(cropRectObj)
        : await doCapture(null)
      if (!captureObj) {
        return
      }
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "sendCaptureToChat",
        {
          capture: captureObj,
          targetListId: Number(stateObj.targetListId) || 0,
          note: noteTextStr.trim()
        }
      ])
      if (resObj?.ok) {
        noteTextStr = ""
        triggerBtnFeedback("send")
      } else {
        Notice.launch({ msg: resObj?.msg || "发送截图失败" })
      }
    } catch (err) {
      console.error("[ScreenShare] 发送截图异常:", err)
      Notice.launch({ msg: `发送截图异常: ${err.message}` })
    } finally {
      isSendingBool = false
      m.redraw()
    }
  }

  const copyCapture = async () => {
    const captureObj = cropModeBool && cropRectObj
      ? await doCapture(cropRectObj)
      : await doCapture(null)
    if (!captureObj) {
      return
    }
    try {
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "copyToClipboard",
        { attachId: captureObj.id }
      ])
      if (resObj?.ok) {
        triggerBtnFeedback("copy")
      } else {
        Notice.launch({ msg: resObj?.msg || "复制失败" })
      }
    } catch (err) {
      console.error("[ScreenShare] 复制截图失败:", err)
      Notice.launch({ msg: `复制失败: ${err.message}` })
    }
  }

  const getTargetSessionLabel = () => {
    const listsArr = comData?.data?.get?.()?.chatLists || []
    const matchedObj = listsArr.find((item) => Number(item.id) === Number(stateObj.targetListId))
    if (matchedObj) {
      return matchedObj.name || (Number(matchedObj.id) === 0 ? "主会话" : `#${matchedObj.id}`)
    }
    return Number(stateObj.targetListId) === 0 ? "主会话" : `#${stateObj.targetListId}`
  }

  const openSessionPicker = (e) => {
    if (e && typeof e.stopPropagation === "function") {
      e.stopPropagation()
    }
    const targetEl = e?.currentTarget || e?.target
    const rectObj = targetEl && typeof targetEl.getBoundingClientRect === "function"
      ? targetEl.getBoundingClientRect()
      : { left: 10, bottom: 40 }
    const listsArr = comData?.data?.get?.()?.chatLists || [{ id: 0, name: "主会话" }]

    Notice.launch({
      newWindow: true,
      closeOnClickOutside: true,
      sign: `screenshare_session_${appId}`,
      win: {
        x: Math.max(10, rectObj.left),
        y: rectObj.bottom + 6
      },
      tip: t("共享屏幕/选择会话", { cn: "选择发送目标会话", en: "Target Session" }),
      content: {
        view: (v) => m(
          sysMenu,
          {
            menuItems: listsArr.map((listObj) => {
              const idNum = Number(listObj.id) || 0
              const selectedBool = idNum === Number(stateObj.targetListId)
              const nameStr = listObj.name || (idNum === 0 ? "主会话" : `会话 #${idNum}`)
              return {
                name: `${selectedBool ? "✓ " : "  "}${nameStr} (#${idNum})`,
                onclick: async () => {
                  v.attrs.delete()
                  await settingData.fnCall("appDispatch", [
                    appId,
                    "setShareState",
                    { targetListId: idNum }
                  ])
                }
              }
            })
          }
        )
      }
    })
  }

  const instanceInterface = {
    onDispatch: async (msg, callback) => {
      if (msg.action === "stateUpdated") {
        stateObj = {
          ...stateObj,
          ...(msg.args || {})
        }
        if (stateObj.lastCapture?.url) {
          previewUrlStr = stateObj.lastCapture.url
        }
        m.redraw()
      } else if (msg.action === "grabVideoFrame") {
        const dataUrlStr = grabCurrentVideoFrame(msg.args?.crop || null)
        const resObj = dataUrlStr ? { ok: true, dataUrl: dataUrlStr } : { ok: false }
        if (msg.trackerId) {
          try {
            await settingData.fnCall("appDispatch", [
              appId,
              "resolveVideoFrame",
              {
                trackerId: msg.trackerId,
                res: resObj
              }
            ])
          } catch (err) {
            console.error("[ScreenShare] 回传实时视频帧失败:", err)
          }
        }
        if (typeof callback === "function") {
          callback(resObj)
        }
        return
      }
      if (typeof callback === "function") {
        callback({ ok: true })
      }
    }
  }

  screenShareData.addTool("commonData", commonData)
  screenShareData.registerInstances(appId, instanceInterface)
  if (commonData && commonData.registerApp) {
    commonData.registerApp(appId, screenShareData)
  }

  const renderBtn = ({ label, color = "gray_1", disabled = false, pop = false, onclick }) => m(
    "button",
    {
      type: "button",
      disabled,
      onclick: disabled ? null : onclick,
      onpointerdown: (e) => {
        if (!disabled) {
          e.currentTarget.style.opacity = "0.8"
          e.currentTarget.style.transform = "scale(0.95)"
        }
      },
      onpointerup: (e) => {
        if (!disabled) {
          e.currentTarget.style.opacity = "1"
          e.currentTarget.style.transform = pop ? "scale(1.05)" : "scale(1)"
        }
      },
      onpointerleave: (e) => {
        if (!disabled) {
          e.currentTarget.style.opacity = "1"
          e.currentTarget.style.transform = pop ? "scale(1.05)" : "scale(1)"
        }
      },
      style: {
        fontSize: `${getSize(3.2)}rem`,
        lineHeight: 1.3,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        padding: `${getSize(1.1)}rem ${getSize(2.6)}rem`,
        margin: 0,
        border: "none",
        borderRadius: `${getSize(8)}rem`,
        background: getColor(color).back,
        color: getColor(color).front,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.48 : 1,
        transform: pop ? "scale(1.05)" : "scale(1)",
        whiteSpace: "nowrap",
        userSelect: "none",
        transition: "transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease, color 0.2s ease, opacity 0.15s ease"
      }
    },
    label
  )

  return {
    async oninit() {
      await refreshState()
      const okBool = await loadSources(true)
      if (okBool) {
        const liveOkBool = await startLiveStream(stateObj.selectedSourceId)
        if (!liveOkBool && !stateObj.lastCapture) {
          await doCapture(null, true)
        }
      }
    },

    onremove() {
      clearBtnFeedbackTimers()
      stopLiveStream()
      screenShareData.unregisterInstances(appId, commonData)
    },

    view() {
      return m(
        "",
        {
          style: {
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "column",
            gap: `${getSize(2.5)}rem`,
            padding: `${getSize(2.5)}rem`,
            boxSizing: "border-box",
            background: getColor("gray_1").back,
            color: getColor("gray_1").front,
            overflow: "hidden"
          }
        },
        [
          // 顶部控制条（pureOwOUI 纯白卡片）
          m(
            "",
            {
              style: {
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: `${getSize(1.5)}rem`,
                flexWrap: "wrap",
                padding: `${getSize(2)}rem ${getSize(2.5)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: getColor("gray_4").back,
                color: getColor("gray_4").front,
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
                  renderBtn({
                    label: stateObj.sharingEnabled
                      ? t("共享屏幕/共享中", { cn: "● AI 共享中", en: "● Sharing" })
                      : t("共享屏幕/允许AI查看", { cn: "允许 AI 查看", en: "Allow AI View" }),
                    color: stateObj.sharingEnabled ? "green_1" : "main",
                    onclick: toggleSharing
                  }),
                  renderBtn({
                    label: showSourcePickerBool
                      ? t("共享屏幕/收起画面", { cn: "返回预览", en: "Back" })
                      : `${t("共享屏幕/选择画面", { cn: "选择画面", en: "Source" })}${stateObj.selectedSourceName ? ` · ${stateObj.selectedSourceName.slice(0, 12)}` : ""}`,
                    color: showSourcePickerBool ? "blue_1" : "gray_1",
                    onclick: async () => {
                      showSourcePickerBool = !showSourcePickerBool
                      if (showSourcePickerBool) {
                        await loadSources()
                      }
                      m.redraw()
                    }
                  }),
                  renderBtn({
                    label: isCapturingBool
                      ? t("共享屏幕/截图中", { cn: "截图中...", en: "Capturing..." })
                      : (isLivePreviewBool
                        ? t("共享屏幕/重连预览", { cn: "重连实时画面", en: "Reconnect" })
                        : t("共享屏幕/刷新截图", { cn: "刷新画面", en: "Capture" })),
                    color: "gray_1",
                    disabled: isCapturingBool,
                    onclick: async () => {
                      stopLiveStream()
                      const okBool = await loadSources(false)
                      if (okBool) {
                        const liveOkBool = await startLiveStream(stateObj.selectedSourceId)
                        if (!liveOkBool) {
                          await doCapture(null)
                        }
                      }
                    }
                  }),
                  renderBtn({
                    label: cropModeBool
                      ? t("共享屏幕/退出框选", { cn: "取消框选", en: "Cancel Crop" })
                      : t("共享屏幕/框选区域", { cn: "框选截图", en: "Region Crop" }),
                    color: cropModeBool ? "yellow_1" : "gray_1",
                    onclick: () => {
                      cropModeBool = !cropModeBool
                      cropRectObj = null
                      showSourcePickerBool = false
                      m.redraw()
                    }
                  })
                ]
              ),
              renderBtn({
                label: `${getTargetSessionLabel()} ▾`,
                color: "gray_1",
                onclick: openSessionPicker
              })
            ]
          ),

          // 中央主视图：画面源选择器 或 预览/框选画布
          m(
            "",
            {
              style: {
                flex: 1,
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                borderRadius: `${getSize(8)}rem`,
                background: getColor("gray_4").back,
                color: getColor("gray_4").front,
                padding: `${getSize(2.5)}rem`,
                overflow: "hidden",
                position: "relative"
              }
            },
            showSourcePickerBool
              ? m(
                  "",
                  {
                    style: {
                      flex: 1,
                      overflowY: "auto",
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                      gap: `${getSize(2)}rem`,
                      alignContent: "start"
                    }
                  },
                  sourcesArr.map((srcObj) => {
                    const isSelectedBool = srcObj.id === stateObj.selectedSourceId
                    return m(
                      "",
                      {
                        onclick: () => selectSource(srcObj),
                        style: {
                          display: "flex",
                          flexDirection: "column",
                          gap: `${getSize(1)}rem`,
                          padding: `${getSize(1.5)}rem`,
                          borderRadius: `${getSize(6)}rem`,
                          background: getColor("gray_1").back,
                          color: getColor("gray_1").front,
                          border: `${getSize(0.4)}rem solid ${isSelectedBool ? getColor("main").back : "transparent"}`,
                          cursor: "pointer"
                        }
                      },
                      [
                        m(
                          "img",
                          {
                            src: srcObj.thumbnailDataUrl,
                            style: {
                              width: "100%",
                              aspectRatio: "16 / 9",
                              objectFit: "cover",
                              borderRadius: `${getSize(4)}rem`,
                              background: "rgba(0, 0, 0, 0.1)"
                            }
                          }
                        ),
                        m(
                          "",
                          {
                            style: {
                              fontSize: `${getSize(2.8)}rem`,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap"
                            }
                          },
                          `${srcObj.kind === "screen" ? "🖥 " : "🪟 "}${srcObj.name}`
                        )
                      ]
                    )
                  })
                )
              : m(
                  "",
                  {
                    style: {
                      flex: 1,
                      minHeight: 0,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      position: "relative",
                      overflow: "hidden",
                      borderRadius: `${getSize(6)}rem`,
                      background: getColor("gray_1").back
                    }
                  },
                  (isLivePreviewBool && liveStream) || previewUrlStr
                    ? m(
                        "",
                        {
                          style: {
                            position: "relative",
                            maxWidth: "100%",
                            maxHeight: "100%",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            cursor: cropModeBool ? "crosshair" : "default",
                            userSelect: "none",
                            touchAction: "none"
                          },
                          onpointerdown: (e) => {
                            if (!cropModeBool) {
                              return
                            }
                            const rectObj = e.currentTarget.getBoundingClientRect()
                            if (rectObj.width <= 0 || rectObj.height <= 0) {
                              return
                            }
                            e.currentTarget.setPointerCapture(e.pointerId)
                            const startXNum = Math.max(0, Math.min(1, (e.clientX - rectObj.left) / rectObj.width))
                            const startYNum = Math.max(0, Math.min(1, (e.clientY - rectObj.top) / rectObj.height))
                            isDraggingCropBool = true
                            dragStartObj = { x: startXNum, y: startYNum }
                            cropRectObj = { x: startXNum, y: startYNum, width: 0, height: 0 }
                            m.redraw()
                          },
                          onpointermove: (e) => {
                            if (!isDraggingCropBool || !dragStartObj) {
                              return
                            }
                            const rectObj = e.currentTarget.getBoundingClientRect()
                            const curXNum = Math.max(0, Math.min(1, (e.clientX - rectObj.left) / rectObj.width))
                            const curYNum = Math.max(0, Math.min(1, (e.clientY - rectObj.top) / rectObj.height))
                            cropRectObj = {
                              x: Math.min(dragStartObj.x, curXNum),
                              y: Math.min(dragStartObj.y, curYNum),
                              width: Math.abs(curXNum - dragStartObj.x),
                              height: Math.abs(curYNum - dragStartObj.y)
                            }
                            m.redraw()
                          },
                          onpointerup: (e) => {
                            if (!isDraggingCropBool) {
                              return
                            }
                            isDraggingCropBool = false
                            try {
                              e.currentTarget.releasePointerCapture(e.pointerId)
                            } catch {
                              // 忽略释放异常
                            }
                            if (cropRectObj && (cropRectObj.width < 0.02 || cropRectObj.height < 0.02)) {
                              cropRectObj = null
                            }
                            m.redraw()
                          }
                        },
                        [
                          isLivePreviewBool && liveStream
                            ? m(
                                "video",
                                {
                                  autoplay: true,
                                  muted: true,
                                  playsinline: true,
                                  oncreate: (vnode) => {
                                    liveVideoDom = vnode.dom
                                    vnode.dom.srcObject = liveStream
                                    if (cropModeBool) {
                                      vnode.dom.pause()
                                    } else {
                                      vnode.dom.play?.().catch(() => {})
                                    }
                                  },
                                  onupdate: (vnode) => {
                                    liveVideoDom = vnode.dom
                                    if (vnode.dom.srcObject !== liveStream) {
                                      vnode.dom.srcObject = liveStream
                                    }
                                    if (cropModeBool) {
                                      if (!vnode.dom.paused) {
                                        vnode.dom.pause()
                                      }
                                    } else if (vnode.dom.paused) {
                                      vnode.dom.play?.().catch(() => {})
                                    }
                                  },
                                  onremove: () => {
                                    liveVideoDom = null
                                  },
                                  style: {
                                    maxWidth: "100%",
                                    maxHeight: "100%",
                                    objectFit: "contain",
                                    display: "block",
                                    pointerEvents: "none"
                                  }
                                }
                              )
                            : m(
                                "img",
                                {
                                  src: previewUrlStr,
                                  draggable: false,
                                  style: {
                                    maxWidth: "100%",
                                    maxHeight: "100%",
                                    objectFit: "contain",
                                    display: "block",
                                    pointerEvents: "none"
                                  }
                                }
                              ),
                          cropModeBool && cropRectObj
                            ? m(
                                "",
                                {
                                  style: {
                                    position: "absolute",
                                    left: `${cropRectObj.x * 100}%`,
                                    top: `${cropRectObj.y * 100}%`,
                                    width: `${cropRectObj.width * 100}%`,
                                    height: `${cropRectObj.height * 100}%`,
                                    border: `${getSize(0.45)}rem solid ${getColor("main").back}`,
                                    background: "rgba(59, 130, 246, 0.16)",
                                    boxSizing: "border-box",
                                    pointerEvents: "none"
                                  }
                                }
                              )
                            : null,
                          cropModeBool && !cropRectObj
                            ? m(
                                "",
                                {
                                  style: {
                                    position: "absolute",
                                    top: `${getSize(2)}rem`,
                                    left: "50%",
                                    transform: "translateX(-50%)",
                                    padding: `${getSize(1)}rem ${getSize(2.5)}rem`,
                                    borderRadius: `${getSize(8)}rem`,
                                    background: getColor("gray_4").back,
                                    color: getColor("gray_4").front,
                                    fontSize: `${getSize(2.8)}rem`,
                                    boxShadow: `0 ${getSize(0.5)}rem ${getSize(2)}rem rgba(0, 0, 0, 0.15)`,
                                    pointerEvents: "none"
                                  }
                                },
                                t("共享屏幕/框选提示", { cn: "在画面上拖动鼠标框选区域，再点击下方按钮截取", en: "Drag on preview to select region" })
                              )
                            : null
                        ]
                      )
                    : m(
                        "",
                        {
                          style: {
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: `${getSize(2.5)}rem`,
                            padding: `${getSize(4)}rem`,
                            maxWidth: `${getSize(90)}rem`,
                            textAlign: "center"
                          }
                        },
                        [
                          m(
                            "",
                            {
                              style: {
                                fontSize: `${getSize(3.2)}rem`,
                                lineHeight: 1.5,
                                opacity: lastErrorStr ? 0.82 : 0.55
                              }
                            },
                            lastErrorStr || t("共享屏幕/空预览", { cn: "点击上方「刷新画面」或「选择画面」捕获桌面", en: "Click Capture or Source to preview" })
                          ),
                          lastErrorStr
                            ? m(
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
                                  stateObj.platform === "darwin"
                                    ? renderBtn({
                                        label: t("共享屏幕/打开权限设置", { cn: "打开系统录屏权限设置", en: "Open Screen Recording Settings" }),
                                        color: "main",
                                        onclick: async () => {
                                          await settingData.fnCall("appDispatch", [appId, "openScreenPermissionSettings", {}])
                                        }
                                      })
                                    : null,
                                  renderBtn({
                                    label: t("共享屏幕/重新检测", { cn: "重新检测", en: "Retry" }),
                                    color: "gray_4",
                                    onclick: async () => {
                                      await refreshState()
                                      const okBool = await loadSources(false)
                                      if (okBool) {
                                        const liveOkBool = await startLiveStream(stateObj.selectedSourceId)
                                        if (!liveOkBool) {
                                          await doCapture(null, false)
                                        }
                                      }
                                    }
                                  })
                                ]
                              )
                            : null
                        ]
                      )
                )
          ),

          // 底部快捷发送条
          m(
            "",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: `${getSize(1.5)}rem`,
                padding: `${getSize(2)}rem ${getSize(2.5)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: getColor("gray_4").back,
                color: getColor("gray_4").front,
                flexShrink: 0
              }
            },
            [
              m(
                "input",
                {
                  type: "text",
                  value: noteTextStr,
                  placeholder: cropModeBool && cropRectObj
                    ? t("共享屏幕/附言框选", { cn: "附言（可选），将截取选区并发送...", en: "Optional note for cropped region..." })
                    : t("共享屏幕/附言", { cn: "附言（可选），如：帮我看看这个报错...", en: "Optional note for AI..." }),
                  oninput: (e) => {
                    noteTextStr = e.target.value
                  },
                  onkeydown: (e) => {
                    if (e.key === "Enter") {
                      sendCaptureNow()
                    }
                  },
                  style: {
                    flex: 1,
                    minWidth: 0,
                    fontSize: `${getSize(3.2)}rem`,
                    padding: `${getSize(1.2)}rem ${getSize(2.5)}rem`,
                    borderRadius: `${getSize(8)}rem`,
                    border: "none",
                    outline: "none",
                    background: getColor("gray_1").back,
                    color: getColor("gray_1").front
                  }
                }
              ),
              renderBtn({
                label: btnFeedbackObj.copy
                  ? t("共享屏幕/已复制", { cn: "✓ 已复制", en: "✓ Copied" })
                  : t("共享屏幕/复制", { cn: "复制", en: "Copy" }),
                color: btnFeedbackObj.copy ? "green_1" : "gray_1",
                pop: btnFeedbackObj.copy,
                disabled: isCapturingBool,
                onclick: copyCapture
              }),
              renderBtn({
                label: btnFeedbackObj.attach
                  ? t("共享屏幕/已填入", { cn: "✓ 已填入", en: "✓ Attached" })
                  : t("共享屏幕/填入输入框", { cn: "填入输入框", en: "Attach" }),
                color: btnFeedbackObj.attach ? "green_1" : "gray_1",
                pop: btnFeedbackObj.attach,
                disabled: isCapturingBool,
                onclick: insertAttachmentToInput
              }),
              renderBtn({
                label: isSendingBool
                  ? t("共享屏幕/发送中", { cn: "发送中...", en: "Sending..." })
                  : (btnFeedbackObj.send
                    ? t("共享屏幕/已发送", { cn: "✓ 已发送", en: "✓ Sent" })
                    : t("共享屏幕/发给AI", { cn: "发给 AI", en: "Send" })),
                color: btnFeedbackObj.send ? "green_1" : "main",
                pop: btnFeedbackObj.send,
                disabled: isCapturingBool || isSendingBool,
                onclick: sendCaptureNow
              })
            ]
          )
        ]
      )
    }
  }
}
