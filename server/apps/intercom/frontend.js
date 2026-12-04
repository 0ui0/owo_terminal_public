import intercomData from "./intercomData.js"
import ConfigModal from "./frontendModules/ConfigModal.js"
import DownloadManagerModal, { renderDownloadRingButton } from "./frontendModules/DownloadManagerModal.js"

// 对讲机 App 前端组件（聊天气泡 + 打字机同步音频播报 + 麦克风 VAD 监听识别）
export default ({ appId, m, Notice, comData, commonData, chatData, settingData, Box, Tag, iconPark, getColor, getSize, trs, sysMenu }) => {
  const t = (keyStr, dictObj) => (typeof trs === "function" ? trs(keyStr, dictObj) : (dictObj?.cn || keyStr))

  let stateObj = {
    config: {
      engine: "sherpaOnnx",
      muted: false,
      volume: 1,
      speed: 1.0,
      bubbleTail: "bottom-left",
      showHistory: false,
      listenMode: "realtime",
      sttEngine: "sherpaOnnx",
      vadThreshold: 0.022,
      vadSilenceMs: 1600,
      vadMinSpeechMs: 320
    },
    installStatus: {
      binaryInstalled: false,
      sttBinaryInstalled: false,
      models: [],
      sttModels: []
    },
    downloadManager: {
      revision: 0,
      activeCount: 0,
      runningCount: 0,
      completedCount: 0,
      failedCount: 0,
      canceledCount: 0,
      finishedCount: 0,
      totalCount: 0,
      runningTaskId: "",
      overallPercent: 0,
      hasRunning: false,
      hasError: false,
      tasks: []
    },
    cloudPresets: {},
    modelCatalog: [],
    sttCloudPresets: {},
    sttModelCatalog: [],
    listenState: {
      listening: false,
      recognizing: false,
      targetListId: 0,
      lastRecognizedText: "",
      lastInterruption: null
    },
    currentItem: null,
    queueLength: 0,
    history: []
  }

  let activeSpeakerStr = "宅喵"
  let fullTextStr = ""
  let displayedTextStr = ""
  let userBubbleTextStr = ""
  let statusModeStr = "idle" // idle | synthesizing | speaking
  let lastErrorStr = ""
  let isTypingBool = false
  let bubblePopTickNum = 0
  let showHistoryBool = false
  let activeAudioObj = null
  let typewriterTimerNum = 0
  let finishAckTimerNum = 0
  let clearTextTimerNum = 0
  let playbackTokenNum = 0
  let noticeConfigRef = null
  let lastAutoRectObj = {
    width: 0,
    height: 0
  }

  // WebRTC 本地环回 AEC3 播放管道（让 Chromium 硬件回声消除获取 TTS 参考信号）
  let aecAudioCtx = null
  let aecGainNode = null
  let aecDestNode = null
  let aecPcLocal = null
  let aecPcRemote = null
  let aecRemoteAudioEl = null
  let aecPipePromise = null

  // 语音监听与采集状态
  let isListeningBool = false
  let isVoiceActiveBool = false
  let isRecognizingBool = false
  let targetListIdNum = 0
  let micStreamObj = null
  let audioCtxObj = null
  let micSourceNode = null
  let micProcessorNode = null
  let micSampleRateNum = 16000
  let preRollChunksArr = []
  let speechChunksArr = []
  let speechStartAtNum = 0
  let lastVoiceAtNum = 0

  const ensureAecPlaybackPipe = () => {
    if (aecPipePromise) {
      return aecPipePromise
    }
    aecPipePromise = (async () => {
      const AudioCtxCtor = window.AudioContext || window.webkitAudioContext
      aecAudioCtx = new AudioCtxCtor()
      aecGainNode = aecAudioCtx.createGain()
      aecDestNode = aecAudioCtx.createMediaStreamDestination()
      aecGainNode.connect(aecDestNode)

      aecPcLocal = new RTCPeerConnection()
      aecPcRemote = new RTCPeerConnection()
      aecPcLocal.onicecandidate = (ev) => {
        if (ev.candidate) {
          aecPcRemote.addIceCandidate(ev.candidate).catch(() => {})
        }
      }
      aecPcRemote.onicecandidate = (ev) => {
        if (ev.candidate) {
          aecPcLocal.addIceCandidate(ev.candidate).catch(() => {})
        }
      }

      aecRemoteAudioEl = new Audio()
      aecRemoteAudioEl.autoplay = true
      aecPcRemote.ontrack = (ev) => {
        aecRemoteAudioEl.srcObject = ev.streams[0]
        aecRemoteAudioEl.play().catch((err) => console.error("[Intercom] AEC 远端音轨播放失败:", err))
      }

      for (const trackObj of aecDestNode.stream.getAudioTracks()) {
        aecPcLocal.addTrack(trackObj, aecDestNode.stream)
      }
      const offerObj = await aecPcLocal.createOffer()
      await aecPcLocal.setLocalDescription(offerObj)
      await aecPcRemote.setRemoteDescription(offerObj)
      const answerObj = await aecPcRemote.createAnswer()
      await aecPcRemote.setLocalDescription(answerObj)
      await aecPcLocal.setRemoteDescription(answerObj)
    })().catch((err) => {
      console.error("[Intercom] 初始化 WebRTC Loopback AEC3 管道失败:", err)
      aecPipePromise = null
      throw err
    })
    return aecPipePromise
  }

  const disposeAecPlaybackPipe = () => {
    if (aecRemoteAudioEl) {
      try {
        aecRemoteAudioEl.pause()
        aecRemoteAudioEl.srcObject = null
      } catch (err) {
        console.error("[Intercom] 清理 AEC 音频节点失败:", err)
      }
      aecRemoteAudioEl = null
    }
    if (aecPcLocal) {
      try {
        aecPcLocal.close()
      } catch (err) {
        console.error("[Intercom] 关闭 pcLocal 失败:", err)
      }
      aecPcLocal = null
    }
    if (aecPcRemote) {
      try {
        aecPcRemote.close()
      } catch (err) {
        console.error("[Intercom] 关闭 pcRemote 失败:", err)
      }
      aecPcRemote = null
    }
    if (aecAudioCtx) {
      try {
        aecAudioCtx.close()
      } catch (err) {
        console.error("[Intercom] 关闭 aecAudioCtx 失败:", err)
      }
      aecAudioCtx = null
    }
    aecGainNode = null
    aecDestNode = null
    aecPipePromise = null
  }

  const scheduleClearText = (tokenNum, delayMsNum = 1200) => {
    clearTimeout(clearTextTimerNum)
    clearTextTimerNum = setTimeout(() => {
      if (tokenNum !== playbackTokenNum || statusModeStr !== "idle" || isTypingBool) {
        return
      }
      fullTextStr = ""
      displayedTextStr = ""
      userBubbleTextStr = ""
      m.redraw()
    }, delayMsNum)
  }

  const stopLocalPlayback = () => {
    playbackTokenNum++
    clearTimeout(typewriterTimerNum)
    clearTimeout(finishAckTimerNum)
    clearTimeout(clearTextTimerNum)
    typewriterTimerNum = 0
    finishAckTimerNum = 0
    clearTextTimerNum = 0
    isTypingBool = false
    if (activeAudioObj) {
      const oldSource = activeAudioObj
      activeAudioObj = null
      oldSource.onended = null
      try {
        oldSource.stop()
        oldSource.disconnect()
      } catch (err) {
        console.error("[Intercom] 停止音频播放失败:", err)
      }
    }
  }

  // Float32 PCM 下采样至 16kHz 并编码为标准单声道 WAV Base64
  const encodeWav16kBase64 = (chunkArr, srcRateNum) => {
    let totalLenNum = 0
    for (const arr of chunkArr) {
      totalLenNum += arr.length
    }
    const mergedArr = new Float32Array(totalLenNum)
    let offsetNum = 0
    for (const arr of chunkArr) {
      mergedArr.set(arr, offsetNum)
      offsetNum += arr.length
    }

    const targetRateNum = 16000
    let pcmArr = mergedArr
    if (srcRateNum !== targetRateNum) {
      const ratioNum = srcRateNum / targetRateNum
      const outLenNum = Math.max(1, Math.floor(mergedArr.length / ratioNum))
      pcmArr = new Float32Array(outLenNum)
      for (let iNum = 0; iNum < outLenNum; iNum++) {
        const startIdxNum = Math.floor(iNum * ratioNum)
        const endIdxNum = Math.min(mergedArr.length, Math.floor((iNum + 1) * ratioNum))
        let sumNum = 0
        let countNum = 0
        for (let jNum = startIdxNum; jNum < endIdxNum; jNum++) {
          sumNum += mergedArr[jNum]
          countNum++
        }
        pcmArr[iNum] = countNum > 0 ? sumNum / countNum : 0
      }
    }

    const dataBytesNum = pcmArr.length * 2
    const wavBuf = new ArrayBuffer(44 + dataBytesNum)
    const view = new DataView(wavBuf)
    const writeAscii = (posNum, str) => {
      for (let iNum = 0; iNum < str.length; iNum++) {
        view.setUint8(posNum + iNum, str.charCodeAt(iNum))
      }
    }
    writeAscii(0, "RIFF")
    view.setUint32(4, 36 + dataBytesNum, true)
    writeAscii(8, "WAVE")
    writeAscii(12, "fmt ")
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, targetRateNum, true)
    view.setUint32(28, targetRateNum * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    writeAscii(36, "data")
    view.setUint32(40, dataBytesNum, true)

    let writePosNum = 44
    for (let iNum = 0; iNum < pcmArr.length; iNum++) {
      const sampleNum = Math.max(-1, Math.min(1, pcmArr[iNum]))
      view.setInt16(writePosNum, sampleNum < 0 ? sampleNum * 0x8000 : sampleNum * 0x7fff, true)
      writePosNum += 2
    }

    const byteArr = new Uint8Array(wavBuf)
    let binStr = ""
    const stepNum = 0x8000
    for (let iNum = 0; iNum < byteArr.length; iNum += stepNum) {
      binStr += String.fromCharCode(...byteArr.subarray(iNum, iNum + stepNum))
    }
    return btoa(binStr)
  }

  const syncListenStateToBackend = async () => {
    try {
      await settingData.fnCall("appDispatch", [
        appId,
        "setListenState",
        {
          listening: isListeningBool,
          targetListId: targetListIdNum
        }
      ])
    } catch (err) {
      console.error("[Intercom] 同步监听状态失败:", err)
    }
  }

  const submitVoiceSegment = async (segmentChunksArr) => {
    if (!segmentChunksArr || segmentChunksArr.length === 0) {
      return
    }
    isRecognizingBool = true
    m.redraw()
    try {
      const audioBase64Str = encodeWav16kBase64(segmentChunksArr, micSampleRateNum)
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "transcribeAudio",
        {
          audioBase64: audioBase64Str,
          targetListId: targetListIdNum,
          mode: stateObj.config?.listenMode || "realtime"
        }
      ])
      if (!resObj?.ok) {
        lastErrorStr = resObj?.msg || "语音识别失败"
      } else {
        lastErrorStr = ""
      }
    } catch (err) {
      console.error("[Intercom] 语音识别提交失败:", err)
      lastErrorStr = `语音识别异常: ${err.message}`
    } finally {
      isRecognizingBool = false
      m.redraw()
    }
  }

  const stopListening = (syncBackendBool = true) => {
    isListeningBool = false
    isVoiceActiveBool = false
    preRollChunksArr = []
    speechChunksArr = []
    speechStartAtNum = 0
    lastVoiceAtNum = 0

    if (micProcessorNode) {
      try {
        micProcessorNode.onaudioprocess = null
        micProcessorNode.disconnect()
      } catch (err) {
        console.error("[Intercom] 断开录音处理器失败:", err)
      }
      micProcessorNode = null
    }
    if (micSourceNode) {
      try {
        micSourceNode.disconnect()
      } catch (err) {
        console.error("[Intercom] 断开麦克风源失败:", err)
      }
      micSourceNode = null
    }
    if (audioCtxObj) {
      try {
        audioCtxObj.close()
      } catch (err) {
        console.error("[Intercom] 关闭 AudioContext 失败:", err)
      }
      audioCtxObj = null
    }
    if (micStreamObj) {
      try {
        micStreamObj.getTracks().forEach((trackObj) => trackObj.stop())
      } catch (err) {
        console.error("[Intercom] 停止麦克风轨道失败:", err)
      }
      micStreamObj = null
    }
    if (syncBackendBool) {
      syncListenStateToBackend()
    }
    m.redraw()
  }

  const startListening = async () => {
    if (isListeningBool) {
      return
    }
    try {
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
        Notice.launch({
          msg: t("对讲机/监听/不支持麦克风", { cn: "当前环境不支持麦克风采集", en: "Microphone API unavailable" })
        })
        return
      }
      const streamObj = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: stateObj.config?.micEchoCancellation !== false,
          noiseSuppression: stateObj.config?.micNoiseSuppression !== false,
          autoGainControl: stateObj.config?.micAutoGainControl !== false,
          channelCount: 1
        }
      })
      const AudioCtxCtor = window.AudioContext || window.webkitAudioContext
      const ctxObj = new AudioCtxCtor()
      const srcNode = ctxObj.createMediaStreamSource(streamObj)
      const procNode = ctxObj.createScriptProcessor(4096, 1, 1)

      micStreamObj = streamObj
      audioCtxObj = ctxObj
      micSourceNode = srcNode
      micProcessorNode = procNode
      micSampleRateNum = ctxObj.sampleRate || 16000
      preRollChunksArr = []
      speechChunksArr = []
      isVoiceActiveBool = false
      isListeningBool = true
      lastErrorStr = ""

      procNode.onaudioprocess = (event) => {
        if (!isListeningBool) {
          return
        }
        const inputArr = event.inputBuffer.getChannelData(0)
        let sumSqNum = 0
        for (let iNum = 0; iNum < inputArr.length; iNum++) {
          sumSqNum += inputArr[iNum] * inputArr[iNum]
        }
        const rmsNum = Math.sqrt(sumSqNum / inputArr.length)
        const thresholdNum = Number(stateObj.config?.vadThreshold ?? 0.022)
        const silenceMsNum = Number(stateObj.config?.vadSilenceMs ?? 1600)
        const minSpeechMsNum = Number(stateObj.config?.vadMinSpeechMs ?? 320)
        const maxSegmentMsNum = Math.max(5000, Math.min(30000, Number(stateObj.config?.vadMaxSegmentMs ?? 15000) || 15000))
        const nowNum = Date.now()
        const copyArr = new Float32Array(inputArr)

        if (rmsNum >= thresholdNum) {
          if (!isVoiceActiveBool) {
            isVoiceActiveBool = true
            speechStartAtNum = nowNum
            speechChunksArr = [...preRollChunksArr, copyArr]
            m.redraw()
          } else {
            speechChunksArr.push(copyArr)
          }
          lastVoiceAtNum = nowNum
          if (nowNum - speechStartAtNum >= maxSegmentMsNum) {
            const toSendArr = speechChunksArr
            speechChunksArr = []
            isVoiceActiveBool = false
            speechStartAtNum = 0
            m.redraw()
            submitVoiceSegment(toSendArr)
          }
        } else if (isVoiceActiveBool) {
          speechChunksArr.push(copyArr)
          if (nowNum - lastVoiceAtNum >= silenceMsNum) {
            const speechDurNum = lastVoiceAtNum - speechStartAtNum
            const toSendArr = speechChunksArr
            speechChunksArr = []
            isVoiceActiveBool = false
            speechStartAtNum = 0
            m.redraw()
            if (speechDurNum >= minSpeechMsNum) {
              submitVoiceSegment(toSendArr)
            }
          }
        } else {
          preRollChunksArr.push(copyArr)
          if (preRollChunksArr.length > 3) {
            preRollChunksArr.shift()
          }
        }
      }

      srcNode.connect(procNode)
      procNode.connect(ctxObj.destination)
      await syncListenStateToBackend()
      m.redraw()
    } catch (err) {
      console.error("[Intercom] 开启麦克风监听失败:", err)
      stopListening(false)
      Notice.launch({
        msg: `开启语音监听失败：${err.message}`
      })
    }
  }

  const applyVoiceInputToChat = (textStr, listIdNum) => {
    const cleanStr = String(textStr || "").trim()
    if (!cleanStr || !chatData) {
      return
    }
    if (chatData.focusEditor && typeof chatData.focusEditor.insertAtCursor === "function") {
      chatData.focusEditor.insertAtCursor(cleanStr)
      m.redraw()
      return
    }
    const targetSessionObj = chatData.getSessionState ? chatData.getSessionState(listIdNum) : null
    if (targetSessionObj) {
      targetSessionObj.inputText = targetSessionObj.inputText
        ? `${targetSessionObj.inputText}${cleanStr}`
        : cleanStr
      m.redraw()
    }
  }

  const getTargetSessionLabel = () => {
    const listsArr = comData?.data?.get?.()?.chatLists || []
    const matchedObj = listsArr.find((itemObj) => Number(itemObj.id) === Number(targetListIdNum))
    if (matchedObj) {
      return matchedObj.name || (Number(matchedObj.id) === 0
        ? t("对讲机/会话/主会话", { cn: "主会话", en: "Main" })
        : `#${matchedObj.id}`)
    }
    return Number(targetListIdNum) === 0
      ? t("对讲机/会话/主会话", { cn: "主会话", en: "Main" })
      : `#${targetListIdNum}`
  }

  const openSessionPickerMenu = (e) => {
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
      sign: `intercom_session_picker_${appId}`,
      win: {
        x: Math.max(10, rectObj.left),
        y: rectObj.bottom + 6
      },
      tip: t("对讲机/会话/选择标题", { cn: "选择绑定会话", en: "Target Session" }),
      content: {
        view: (v) => m(
          sysMenu,
          {
            menuItems: listsArr.map((listObj) => {
              const idNum = Number(listObj.id) || 0
              const isSelectedBool = idNum === Number(targetListIdNum)
              const displayNameStr = listObj.name || (idNum === 0 ? "主会话" : `会话 #${idNum}`)
              return {
                name: `${isSelectedBool ? "✓ " : "  "}${displayNameStr} (#${idNum})`,
                onclick: async () => {
                  v.attrs.delete()
                  targetListIdNum = idNum
                  await syncListenStateToBackend()
                  m.redraw()
                }
              }
            })
          }
        )
      }
    })
  }

  const notifyFinishedIfLeader = async (itemIdStr, isAudioLeaderBool) => {
    if (!isAudioLeaderBool || !itemIdStr) {
      return
    }
    try {
      await settingData.fnCall("appDispatch", [
        appId,
        "playbackFinished",
        {
          id: itemIdStr
        }
      ])
    } catch (err) {
      console.error("[Intercom] 回报播报完成失败:", err)
    }
  }

  const startTypewriter = (textStr, durationMsNum, minMsNum, maxMsNum, onDoneFn) => {
    clearTimeout(typewriterTimerNum)
    const charArr = Array.from(textStr)
    fullTextStr = textStr
    displayedTextStr = ""
    isTypingBool = true
    bubblePopTickNum++
    m.redraw()

    if (charArr.length === 0) {
      isTypingBool = false
      if (onDoneFn) {
        onDoneFn()
      }
      m.redraw()
      return
    }

    const rawStepMsNum = durationMsNum > 0
      ? Math.round((durationMsNum * 0.92) / charArr.length)
      : 55
    const stepMsNum = Math.max(minMsNum || 25, Math.min(maxMsNum || 95, rawStepMsNum))
    let idxNum = 0

    const tick = () => {
      idxNum++
      displayedTextStr = charArr.slice(0, idxNum).join("")
      m.redraw()
      if (idxNum < charArr.length) {
        typewriterTimerNum = setTimeout(tick, stepMsNum)
      } else {
        isTypingBool = false
        m.redraw()
        if (onDoneFn) {
          onDoneFn()
        }
      }
    }
    typewriterTimerNum = setTimeout(tick, stepMsNum)
  }

  const handleSpeakItem = (payloadObj) => {
    stopLocalPlayback()
    const currentTokenNum = playbackTokenNum
    const {
      id,
      text = "",
      speaker = "宅喵",
      mimeType = "audio/wav",
      audioBase64 = "",
      silent = false,
      errorMsg = "",
      volume = 1,
      typewriterMinMs = 25,
      typewriterMaxMs = 95,
      queueLength = 0,
      history = [],
      isAudioLeader = true
    } = payloadObj || {}

    activeSpeakerStr = speaker || "宅喵"
    lastErrorStr = errorMsg || ""
    statusModeStr = "speaking"
    stateObj.queueLength = queueLength
    if (Array.isArray(history)) {
      stateObj.history = history
    }

    if (silent || !audioBase64) {
      startTypewriter(text, 0, typewriterMinMs, typewriterMaxMs, () => {
        if (currentTokenNum !== playbackTokenNum) {
          return
        }
        statusModeStr = "idle"
        m.redraw()
        finishAckTimerNum = setTimeout(() => {
          if (currentTokenNum !== playbackTokenNum) {
            return
          }
          notifyFinishedIfLeader(id, isAudioLeader)
          scheduleClearText(currentTokenNum)
        }, 650)
      })
      return
    }

    ;(async () => {
      try {
        await ensureAecPlaybackPipe()
        if (currentTokenNum !== playbackTokenNum) {
          return
        }
        if (aecAudioCtx.state === "suspended") {
          await aecAudioCtx.resume()
        }
        const binStr = atob(audioBase64)
        const byteArr = new Uint8Array(binStr.length)
        for (let iNum = 0; iNum < binStr.length; iNum++) {
          byteArr[iNum] = binStr.charCodeAt(iNum)
        }
        const audioBuffer = await aecAudioCtx.decodeAudioData(byteArr.buffer.slice(0))
        if (currentTokenNum !== playbackTokenNum) {
          return
        }

        const sourceNode = aecAudioCtx.createBufferSource()
        sourceNode.buffer = audioBuffer
        aecGainNode.gain.value = isAudioLeader ? Math.max(0, Math.min(1, Number(volume ?? 1))) : 0
        sourceNode.connect(aecGainNode)
        activeAudioObj = sourceNode

        const durMsNum = Number.isFinite(audioBuffer.duration) && audioBuffer.duration > 0
          ? audioBuffer.duration * 1000
          : 0
        startTypewriter(text, durMsNum, typewriterMinMs, typewriterMaxMs, null)

        sourceNode.onended = () => {
          if (currentTokenNum !== playbackTokenNum) {
            return
          }
          activeAudioObj = null
          clearTimeout(typewriterTimerNum)
          displayedTextStr = text
          isTypingBool = false
          statusModeStr = "idle"
          m.redraw()
          notifyFinishedIfLeader(id, isAudioLeader)
          scheduleClearText(currentTokenNum)
        }
        sourceNode.start(0)
      } catch (err) {
        if (currentTokenNum !== playbackTokenNum) {
          return
        }
        console.error("[Intercom] WebRTC AEC 音频播放失败:", err)
        lastErrorStr = `音频播放失败: ${err.message}`
        startTypewriter(text, 0, typewriterMinMs, typewriterMaxMs, () => {
          if (currentTokenNum !== playbackTokenNum) {
            return
          }
          statusModeStr = "idle"
          m.redraw()
          notifyFinishedIfLeader(id, isAudioLeader)
          scheduleClearText(currentTokenNum)
        })
      }
    })()
  }

  // 单一数据源版本化合并（仅接受 revision 不低于当前值的下载状态，彻底杜绝乱序回退）
  const applyStateSnapshot = (incomingObj) => {
    if (!incomingObj || typeof incomingObj !== "object") {
      return
    }
    const prevDmObj = stateObj.downloadManager
    const nextDmObj = incomingObj.downloadManager
    const mergedDmObj = nextDmObj && (!prevDmObj || (nextDmObj.revision || 0) >= (prevDmObj.revision || 0))
      ? nextDmObj
      : prevDmObj
    stateObj = {
      ...stateObj,
      ...incomingObj,
      downloadManager: mergedDmObj
    }
  }

  const refreshState = async () => {
    try {
      const resObj = await settingData.fnCall("appDispatch", [appId, "getState", {}])
      if (resObj?.ok && resObj.data) {
        applyStateSnapshot(resObj.data)
        m.redraw()
      }
    } catch (err) {
      console.error("[Intercom] 刷新状态失败:", err)
    }
  }

  const openDownloadManager = async () => {
    await refreshState()
    Notice.launch({
      newWindow: true,
      sign: `intercom_download_manager_${appId}`,
      width: 460,
      tip: t("对讲机/下载/窗口标题", { cn: "对讲机 · 下载管理器", en: "Intercom · Download Manager" }),
      hideBtn: 2,
      content: DownloadManagerModal,
      contentAttrs: {
        m,
        Notice,
        getColor,
        getSize,
        trs,
        settingData,
        intercomAppId: appId,
        getState: () => stateObj
      }
    })
  }

  const openConfigModal = async (initialTabStr = "voice") => {
    await refreshState()
    Notice.launch({
      newWindow: true,
      sign: `intercom_config_${appId}`,
      width: 500,
      tip: t("对讲机/菜单/设置", { cn: "对讲机 · 语音设置", en: "Intercom · Settings" }),
      content: ConfigModal,
      contentAttrs: {
        m,
        Notice,
        iconPark,
        getColor,
        getSize,
        trs,
        settingData,
        intercomAppId: appId,
        initialTab: initialTabStr,
        getState: () => stateObj,
        openDownloadManager,
        onSaved: (nextConfigObj) => {
          stateObj.config = nextConfigObj
          m.redraw()
        }
      }
    })
  }

  let testInputStr = "哼，本喵才不是专门测试给你听的呢！"

  const openTestSpeakModal = () => {
    const runTestSpeak = async () => {
      const cleanTextStr = String(testInputStr || "").trim()
      if (!cleanTextStr) {
        Notice.launch({
          msg: t("对讲机/测试/不能为空", { cn: "请输入要播报的文本", en: "Please enter text to speak" })
        })
        return false
      }
      try {
        const resObj = await settingData.fnCall("appDispatch", [
          appId,
          "speak",
          {
            text: cleanTextStr,
            speaker: activeSpeakerStr || "宅喵",
            interrupt: true
          }
        ])
        if (!resObj?.ok) {
          Notice.launch({
            msg: resObj?.msg || "测试播报失败"
          })
          return false
        }
        return true
      } catch (err) {
        console.error("[Intercom] 测试语音播报失败:", err)
        Notice.launch({
          msg: `测试播报异常: ${err.message}`
        })
        return false
      }
    }

    Notice.launch({
      newWindow: true,
      sign: `intercom_test_speak_${appId}`,
      width: 420,
      tip: t("对讲机/测试/标题", { cn: "对讲机 · 测试语音播放", en: "Intercom · Test Speech" }),
      headerButtons: [
        {
          title: t("对讲机/测试/播放不关闭", { cn: "播放（不关闭窗口）", en: "Play (Keep Open)" }),
          color: getColor("green_1").back,
          icon: iconPark
            ? iconPark.getIcon("PlayOne", {
                fill: getColor("green_1").front,
                size: `${getSize(3)}rem`
              })
            : "▶",
          onclick: async () => {
            await runTestSpeak()
          }
        }
      ],
      confirm: async (dom, closeTabFn) => {
        if (!(await runTestSpeak())) {
          return true
        }
        closeTabFn()
      },
      content: {
        view: () => m(
          "",
          {
            style: {
              display: "flex",
              flexDirection: "column",
              gap: `${getSize(3)}rem`,
              padding: `${getSize(3)}rem`,
              background: getColor("gray_12").back,
              color: getColor("gray_12").front
            }
          },
          [
            m(
              "textarea",
              {
                rows: 4,
                value: testInputStr,
                placeholder: t("对讲机/测试/占位", { cn: "输入要测试语音播报的文本...", en: "Enter text to test speech..." }),
                oninput: (e) => {
                  testInputStr = e.target.value
                },
                style: {
                  width: "100%",
                  boxSizing: "border-box",
                  padding: `${getSize(2)}rem ${getSize(3)}rem`,
                  borderRadius: `${getSize(8)}rem`,
                  border: `${getSize(0.25)}rem solid rgba(0, 0, 0, 0.15)`,
                  background: getColor("gray_3").back,
                  color: getColor("gray_3").front,
                  fontSize: `${getSize(4)}rem`,
                  lineHeight: `${getSize(5)}rem`,
                  resize: "vertical",
                  outline: "none"
                }
              }
            )
          ]
        )
      }
    })
  }

  const openControlMenu = (e) => {
    if (e && typeof e.stopPropagation === "function") {
      e.stopPropagation()
    }
    const targetEl = e?.currentTarget || e?.target
    const rectObj = targetEl && typeof targetEl.getBoundingClientRect === "function"
      ? targetEl.getBoundingClientRect()
      : { left: 10, bottom: 40 }

    Notice.launch({
      newWindow: true,
      closeOnClickOutside: true,
      sign: `intercom_control_menu_${appId}`,
      win: {
        x: Math.max(10, rectObj.left),
        y: rectObj.bottom + 6
      },
      tip: t("对讲机/菜单/控制", { cn: "播放控制", en: "Playback Control" }),
      content: {
        view: (v) => m(
          sysMenu,
          {
            menuItems: [
              {
                name: stateObj.config?.listenMode === "voiceInput"
                  ? t("对讲机/控制/切到实时对讲", { cn: "切换为「实时对讲」模式", en: "Switch to Realtime Intercom" })
                  : t("对讲机/控制/切到语音输入", { cn: "切换为「语音输入」模式", en: "Switch to Voice Input" }),
                onclick: async () => {
                  v.attrs.delete()
                  try {
                    const nextModeStr = stateObj.config?.listenMode === "voiceInput" ? "realtime" : "voiceInput"
                    await settingData.fnCall("appDispatch", [
                      appId,
                      "saveConfig",
                      {
                        listenMode: nextModeStr
                      }
                    ])
                  } catch (err) {
                    console.error("[Intercom] 切换监听模式失败:", err)
                  }
                }
              },
              "sep",
              {
                name: stateObj.config?.muted
                  ? t("对讲机/控制/取消静音", { cn: "取消静音", en: "Unmute" })
                  : t("对讲机/控制/静音", { cn: "静音（仅打字机）", en: "Mute (Text Only)" }),
                onclick: async () => {
                  v.attrs.delete()
                  try {
                    await settingData.fnCall("appDispatch", [
                      appId,
                      "saveConfig",
                      {
                        muted: !stateObj.config?.muted
                      }
                    ])
                  } catch (err) {
                    console.error("[Intercom] 切换静音失败:", err)
                  }
                }
              },
              {
                name: t("对讲机/控制/跳过当前", { cn: "跳过当前句", en: "Skip Current" }),
                onclick: async () => {
                  v.attrs.delete()
                  try {
                    await settingData.fnCall("appDispatch", [appId, "skipCurrent", {}])
                  } catch (err) {
                    console.error("[Intercom] 跳过播报失败:", err)
                  }
                }
              },
              {
                name: showHistoryBool
                  ? t("对讲机/控制/隐藏历史", { cn: "收起播报历史", en: "Hide History" })
                  : t("对讲机/控制/查看历史", { cn: "展开播报历史", en: "Show History" }),
                onclick: () => {
                  v.attrs.delete()
                  showHistoryBool = !showHistoryBool
                  m.redraw()
                }
              },
              "sep",
              {
                name: t("对讲机/控制/清空屏幕", { cn: "清空队列与字幕", en: "Clear Queue & Screen" }),
                onclick: async () => {
                  v.attrs.delete()
                  try {
                    await settingData.fnCall("appDispatch", [appId, "clearAll", {}])
                  } catch (err) {
                    console.error("[Intercom] 清空失败:", err)
                  }
                }
              },
              {
                name: t("对讲机/控制/清理缓存", { cn: "清理音频缓存", en: "Clear Audio Cache" }),
                onclick: async () => {
                  v.attrs.delete()
                  try {
                    const resObj = await settingData.fnCall("appDispatch", [appId, "clearCache", {}])
                    Notice.launch({
                      msg: resObj?.msg || "缓存已清理"
                    })
                  } catch (err) {
                    console.error("[Intercom] 清理缓存失败:", err)
                  }
                }
              }
            ]
          }
        )
      }
    })
  }

  const instanceInterface = {
    onDispatch: (msg, callback) => {
      const done = (resObj) => {
        if (callback) {
          callback(resObj)
        }
      }
      if (msg.action === "stateUpdated") {
        applyStateSnapshot(msg.args || {})
        if (stateObj.downloadManager && !stateObj.downloadManager.hasRunning && !stateObj.downloadManager.hasError && stateObj.downloadManager.completedCount > 0) {
          lastErrorStr = ""
        }
        if (stateObj.currentItem?.status === "synthesizing") {
          statusModeStr = "synthesizing"
          activeSpeakerStr = stateObj.currentItem.speaker || "宅喵"
        } else if (!stateObj.currentItem && !isTypingBool && !activeAudioObj) {
          statusModeStr = "idle"
        }
        m.redraw()
        return done({ ok: true })
      }
      if (msg.action === "applyLaunchParams") {
        if (msg.args?.targetListId !== undefined) {
          targetListIdNum = Number(msg.args.targetListId) || 0
        }
        if (msg.args?.autoListen && !isListeningBool) {
          startListening()
        } else {
          syncListenStateToBackend()
          m.redraw()
        }
        return done({ ok: true })
      }
      if (msg.action === "voiceInputText") {
        applyVoiceInputToChat(msg.args?.text || "", Number(msg.args?.targetListId ?? targetListIdNum) || 0)
        return done({ ok: true })
      }
      if (msg.action === "userSpoke") {
        clearTimeout(clearTextTimerNum)
        userBubbleTextStr = String(msg.args?.text || "").trim()
        m.redraw()
        return done({ ok: true })
      }
      if (msg.action === "speakItem") {
        handleSpeakItem(msg.args)
        return done({ ok: true })
      }
      if (msg.action === "stopPlayback") {
        stopLocalPlayback()
        fullTextStr = ""
        displayedTextStr = ""
        statusModeStr = "idle"
        m.redraw()
        return done({ ok: true })
      }
      if (msg.action === "clearScreen") {
        stopLocalPlayback()
        fullTextStr = ""
        displayedTextStr = ""
        userBubbleTextStr = ""
        lastErrorStr = ""
        statusModeStr = "idle"
        stateObj.history = []
        stateObj.queueLength = 0
        m.redraw()
        return done({ ok: true })
      }
      return done({
        ok: false,
        msg: `不支持的动作: ${msg.action}`
      })
    }
  }

  intercomData.addTool("commonData", commonData)
  intercomData.registerInstances(appId, instanceInterface)
  if (commonData && commonData.registerApp) {
    commonData.registerApp(appId, intercomData)
  }

  return {
    async oninit(vnode) {
      const initDataObj = vnode.attrs.data || {}
      if (initDataObj.targetListId !== undefined) {
        targetListIdNum = Number(initDataObj.targetListId) || 0
      }

      const noticeConfig = vnode.attrs.noticeConfig
      noticeConfigRef = noticeConfig || null
      if (noticeConfig) {
        noticeConfig.transparentContent = true
        noticeConfig.isMini = true
        const origOnWindowUpdateFn = noticeConfig.onWindowUpdate
        noticeConfig.onWindowUpdate = (winObj) => {
          if (
            winObj &&
            !winObj.isMaximized &&
            winObj.width > 0 &&
            winObj.height > 0 &&
            lastAutoRectObj.width > 0 &&
            lastAutoRectObj.height > 0 &&
            Math.abs(winObj.width - lastAutoRectObj.width) < 3 &&
            Math.abs(winObj.height - lastAutoRectObj.height) < 3
          ) {
            winObj.width = 0
            winObj.height = 0
            m.redraw()
          }
          if (typeof origOnWindowUpdateFn === "function") {
            origOnWindowUpdateFn(winObj)
          }
        }
        noticeConfig.titleBar = {
          view: () => {
            const listenColorStr = isListeningBool
              ? (isRecognizingBool || isVoiceActiveBool ? "yellow_1" : "green_1")
              : "main"
            return m(
              "",
              {
                style: {
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center"
                }
              },
              [
                m(
                  "",
                  {
                    style: {
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      alignItems: "center",
                      gap: `${getSize(1)}rem`,
                      margin: `${getSize(1)}rem`,
                      flexWrap: "wrap"
                    }
                  },
                  [
                    // 监听开关按钮
                    m(
                      Box,
                      {
                        tagName: "div",
                        isBtn: true,
                        color: listenColorStr,
                        noValue: true,
                        style: {
                          padding: `${getSize(0.5)}rem ${getSize(2)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          fontSize: `${getSize(3)}rem`,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: `${getSize(1)}rem`,
                          cursor: "pointer",
                          margin: 0,
                          boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.08)`,
                          "-webkit-app-region": "no-drag",
                          transition: "opacity 0.2s ease"
                        },
                        ext: {
                          onpointerdown: (e) => e.stopPropagation(),
                          onpointerenter: function () {
                            this.style.opacity = "0.5"
                          },
                          onpointerleave: function () {
                            this.style.opacity = "1"
                          }
                        },
                        onclick: () => {
                          if (isListeningBool) {
                            stopListening(true)
                          } else {
                            startListening()
                          }
                        }
                      },
                      [
                        iconPark
                          ? m.trust(iconPark.getIcon(isListeningBool ? "Voice" : "VoiceOff", {
                              fill: getColor(listenColorStr).front,
                              size: `${getSize(3.5)}rem`
                            }))
                          : null,
                        m(
                          "span",
                          isListeningBool
                            ? (isRecognizingBool
                                ? t("对讲机/监听/识别中短", { cn: "识别中", en: "STT..." })
                                : isVoiceActiveBool
                                  ? t("对讲机/监听/收音中短", { cn: "收音中", en: "Hearing" })
                                  : t("对讲机/监听/监听中短", { cn: "监听中", en: "Listening" }))
                            : t("对讲机/监听/监听短", { cn: "监听", en: "Listen" })
                        )
                      ]
                    ),

                    // 对讲模式一键切换按钮（实时对讲 / 语音输入）
                    m(
                      Box,
                      {
                        tagName: "div",
                        isBtn: true,
                        color: (stateObj.config?.listenMode || "realtime") === "voiceInput" ? "blue_1" : "main",
                        noValue: true,
                        style: {
                          padding: `${getSize(0.5)}rem ${getSize(2)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          fontSize: `${getSize(3)}rem`,
                          display: "inline-flex",
                          alignItems: "center",
                          cursor: "pointer",
                          margin: 0,
                          boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.08)`,
                          "-webkit-app-region": "no-drag",
                          transition: "opacity 0.2s ease"
                        },
                        ext: {
                          title: t("对讲机/模式/切换提示", { cn: "点击切换实时对讲 / 语音输入模式", en: "Click to toggle Realtime / Voice Input mode" }),
                          onpointerdown: (e) => e.stopPropagation(),
                          onpointerenter: function () {
                            this.style.opacity = "0.5"
                          },
                          onpointerleave: function () {
                            this.style.opacity = "1"
                          }
                        },
                        onclick: async () => {
                          try {
                            const nextModeStr = (stateObj.config?.listenMode || "realtime") === "voiceInput" ? "realtime" : "voiceInput"
                            await settingData.fnCall("appDispatch", [
                              appId,
                              "saveConfig",
                              {
                                listenMode: nextModeStr
                              }
                            ])
                          } catch (err) {
                            console.error("[Intercom] 切换监听模式失败:", err)
                          }
                        }
                      },
                      (stateObj.config?.listenMode || "realtime") === "voiceInput"
                        ? t("对讲机/模式/语音输入短", { cn: "语音输入", en: "Input" })
                        : t("对讲机/模式/实时对讲短", { cn: "实时对讲", en: "Realtime" })
                    ),

                    // 目标会话伪下拉菜单按钮（Notice + sysMenu 实现）
                    m(
                      Box,
                      {
                        tagName: "div",
                        isBtn: true,
                        color: "main",
                        noValue: true,
                        style: {
                          padding: `${getSize(0.5)}rem ${getSize(2)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          fontSize: `${getSize(3)}rem`,
                          display: "inline-flex",
                          alignItems: "center",
                          gap: `${getSize(0.5)}rem`,
                          maxWidth: `${getSize(30)}rem`,
                          cursor: "pointer",
                          margin: 0,
                          boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.08)`,
                          "-webkit-app-region": "no-drag",
                          transition: "opacity 0.2s ease"
                        },
                        ext: {
                          title: t("对讲机/会话/切换提示", { cn: "切换语音发送/输入的目标会话", en: "Switch target chat session" }),
                          onpointerdown: (e) => e.stopPropagation(),
                          onpointerenter: function () {
                            this.style.opacity = "0.5"
                          },
                          onpointerleave: function () {
                            this.style.opacity = "1"
                          }
                        },
                        onclick: (dom, e) => openSessionPickerMenu(e)
                      },
                      [
                        m(
                          "span",
                          {
                            style: {
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap"
                            }
                          },
                          getTargetSessionLabel()
                        ),
                        iconPark
                          ? m.trust(iconPark.getIcon("Down", {
                              fill: getColor("main").front,
                              size: `${getSize(3)}rem`
                            }))
                          : "▾"
                      ]
                    ),

                    ...[
                      [
                        t("对讲机/菜单/设置短", { cn: "设置", en: "Settings" }),
                        () => openConfigModal("voice")
                      ],
                      [
                        t("对讲机/菜单/测试短", { cn: "测试", en: "Test" }),
                        () => openTestSpeakModal()
                      ],
                      [
                        t("对讲机/菜单/控制短", { cn: "控制", en: "Control" }),
                        (dom, e) => openControlMenu(e)
                      ]
                    ].map(([labelStr, clickFn]) => m(
                      Box,
                      {
                        tagName: "div",
                        isBtn: true,
                        color: "main",
                        noValue: true,
                        style: {
                          padding: `${getSize(0.5)}rem ${getSize(2)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          fontSize: `${getSize(3)}rem`,
                          display: "inline-flex",
                          alignItems: "center",
                          cursor: "pointer",
                          margin: 0,
                          boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.08)`,
                          "-webkit-app-region": "no-drag",
                          transition: "opacity 0.2s ease"
                        },
                        ext: {
                          onpointerdown: (e) => e.stopPropagation(),
                          onpointerenter: function () {
                            this.style.opacity = "0.5"
                          },
                          onpointerleave: function () {
                            this.style.opacity = "1"
                          }
                        },
                        onclick: clickFn
                      },
                      labelStr
                    )),
                    stateObj.downloadManager?.hasRunning || stateObj.downloadManager?.hasError
                      ? renderDownloadRingButton({
                          m,
                          getColor,
                          getSize,
                          trs,
                          downloadManager: stateObj.downloadManager,
                          compact: true,
                          onclick: openDownloadManager
                        })
                      : null
                  ]
                )
              ]
            )
          }
        }
      }

      try {
        const resObj = await settingData.fnCall("appDispatch", [appId, "getState", {}])
        if (resObj?.ok && resObj.data) {
          applyStateSnapshot(resObj.data)
          if (initDataObj.targetListId === undefined && stateObj.listenState?.targetListId !== undefined) {
            targetListIdNum = Number(stateObj.listenState.targetListId) || 0
          }
          m.redraw()
        }
      } catch (err) {
        console.error("[Intercom] 初始化拉取状态失败:", err)
      }

      // 从 ChatInputBar 快捷按钮启动时默认开启监听；从 App 启动器启动时默认关闭
      if (initDataObj.autoListen) {
        await startListening()
      } else {
        await syncListenStateToBackend()
      }
    },

    oncreate(vnode) {
      const winConfigObj = noticeConfigRef?._winConfig
      const winBoxEl = vnode.dom?.closest?.(".window-box")
      if (winBoxEl && winConfigObj && winConfigObj.width === 0 && winConfigObj.height === 0) {
        const rectObj = winBoxEl.getBoundingClientRect()
        if (rectObj.width > 0 && rectObj.height > 0) {
          lastAutoRectObj = {
            width: rectObj.width,
            height: rectObj.height
          }
        }
      }
    },

    onupdate(vnode) {
      const winConfigObj = noticeConfigRef?._winConfig
      const winBoxEl = vnode.dom?.closest?.(".window-box")
      if (winBoxEl && winConfigObj && winConfigObj.width === 0 && winConfigObj.height === 0) {
        const rectObj = winBoxEl.getBoundingClientRect()
        if (rectObj.width > 0 && rectObj.height > 0) {
          lastAutoRectObj = {
            width: rectObj.width,
            height: rectObj.height
          }
        }
      }
    },

    onremove() {
      stopLocalPlayback()
      stopListening(true)
      disposeAecPlaybackPipe()
      intercomData.unregisterInstances(appId, commonData)
    },

    view() {
      const winConfigObj = noticeConfigRef?._winConfig
      const isAutoSizeBool = !winConfigObj || winConfigObj.width === 0 || winConfigObj.height === 0
      const bubbleTailStr = stateObj.config?.bubbleTail || "bottom-left"
      const isMutedBool = Boolean(stateObj.config?.muted || stateObj.config?.engine === "silent")
      const listenModeStr = stateObj.config?.listenMode || "realtime"
      const statusTextStr = statusModeStr === "synthesizing"
        ? t("对讲机/状态/合成中", { cn: "正在合成语音...", en: "Synthesizing..." })
        : statusModeStr === "speaking"
          ? t("对讲机/状态/播报中", { cn: "正在说话", en: "Speaking" })
          : t("对讲机/状态/待机", { cn: "待机中", en: "Standby" })
      const statusColorStr = statusModeStr === "speaking"
        ? "green_1"
        : statusModeStr === "synthesizing"
          ? "yellow_1"
          : "gray_3"

      return m(
        "",
        {
          style: {
            width: "100%",
            height: isAutoSizeBool ? "auto" : "100%",
            display: "flex",
            flexDirection: "column",
            background: "transparent",
            color: getColor("gray_4").front,
            overflow: isAutoSizeBool ? "visible" : "hidden"
          }
        },
        [
          // 主舞台：顶部对齐聊天气泡（右侧用户气泡 + 左侧 AI 气泡，播完联动清除）
          m(
            "",
            {
              style: {
                flex: isAutoSizeBool ? "0 0 auto" : 1,
                display: "flex",
                flexDirection: "column",
                justifyContent: "flex-start",
                alignItems: "stretch",
                gap: `${getSize(3.5)}rem`,
                padding: `${getSize(1)}rem ${getSize(3)}rem ${getSize(5)}rem`,
                overflowY: isAutoSizeBool ? "visible" : "auto",
                position: "relative"
              }
            },
            [
              userBubbleTextStr
                ? m(
                    "",
                    {
                      style: {
                        position: "relative",
                        alignSelf: "flex-end",
                        width: "fit-content",
                        maxWidth: isAutoSizeBool ? `min(${getSize(85)}rem, 76vw)` : `${getSize(96)}rem`,
                        background: getColor("main").back,
                        color: getColor("main").front,
                        borderRadius: `${getSize(6)}rem`,
                        padding: `${getSize(1.5)}rem ${getSize(3)}rem`,
                        boxSizing: "border-box",
                        boxShadow: `0 ${getSize(0.8)}rem ${getSize(3)}rem rgba(0, 0, 0, 0.14)`,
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
                            fontSize: `${getSize(2.4)}rem`,
                            opacity: 0.72
                          }
                        },
                        t("对讲机/气泡/用户标签", { cn: "你", en: "You" })
                      ),
                      m(
                        "",
                        {
                          style: {
                            fontSize: `${getSize(3.4)}rem`,
                            lineHeight: `${getSize(4.5)}rem`,
                            wordBreak: "break-word",
                            whiteSpace: "pre-wrap"
                          }
                        },
                        userBubbleTextStr
                      ),
                      m(
                        "svg",
                        {
                          viewBox: "0 0 28 20",
                          style: {
                            position: "absolute",
                            bottom: `-${getSize(2.8)}rem`,
                            right: `${getSize(5)}rem`,
                            width: `${getSize(5)}rem`,
                            height: `${getSize(3.5)}rem`,
                            pointerEvents: "none"
                          }
                        },
                        m("path", {
                          d: "M 24 0 Q 22 12 28 20 Q 12 14 2 0 Z",
                          fill: getColor("main").back
                        })
                      )
                    ]
                  )
                : null,
              m(
                "",
                {
                  style: {
                    position: "relative",
                    alignSelf: "flex-start",
                    width: isAutoSizeBool ? "fit-content" : "100%",
                    minWidth: isAutoSizeBool ? `${getSize(65)}rem` : undefined,
                    maxWidth: isAutoSizeBool ? `min(${getSize(115)}rem, 85vw)` : `${getSize(140)}rem`,
                    background: getColor("gray_4").back,
                    color: getColor("gray_4").front,
                    borderRadius: `${getSize(8)}rem`,
                    padding: `${getSize(4)}rem`,
                    boxSizing: "border-box",
                    boxShadow: `0 ${getSize(1)}rem ${getSize(4)}rem rgba(0, 0, 0, 0.15)`,
                    display: "flex",
                    flexDirection: "column",
                    gap: `${getSize(3)}rem`,
                    transition: "transform 0.2s ease"
                  }
                },
                [
                  // 气泡顶部角色标签与状态条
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
                            gap: `${getSize(2)}rem`,
                            flexWrap: "wrap"
                          }
                        },
                        [
                          m(
                            Tag,
                            {
                              color: "main",
                              styleExt: {
                                margin: 0,
                                display: "inline-flex",
                                alignItems: "center",
                                gap: `${getSize(1)}rem`
                              }
                            },
                            [
                              iconPark
                                ? m.trust(iconPark.getIcon(isMutedBool ? "VolumeMute" : "VolumeNotice", {
                                    fill: getColor("main").front,
                                    size: `${getSize(4)}rem`
                                  }))
                                : null,
                              m("span", activeSpeakerStr)
                            ]
                          ),
                          m(
                            Tag,
                            {
                              color: statusColorStr,
                              styleExt: {
                                margin: 0
                              }
                            },
                            statusTextStr
                          ),
                          isListeningBool
                            ? m(
                                Tag,
                                {
                                  color: listenModeStr === "voiceInput" ? "blue_1" : "green_1",
                                  styleExt: {
                                    margin: 0
                                  }
                                },
                                listenModeStr === "voiceInput"
                                  ? t("对讲机/模式/语音输入标签", { cn: "语音输入", en: "Voice Input" })
                                  : t("对讲机/模式/实时对讲标签", { cn: "实时对讲", en: "Realtime" })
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
                            gap: `${getSize(1)}rem`
                          }
                        },
                        [
                          stateObj.queueLength > 0
                            ? m(
                                Tag,
                                {
                                  color: "blue_1",
                                  styleExt: {
                                    margin: 0
                                  }
                                },
                                `${t("对讲机/状态/排队", { cn: "排队", en: "Queue" })} ${stateObj.queueLength}`
                              )
                            : null,

                          lastErrorStr
                            ? m(
                                Tag,
                                {
                                  isBtn: true,
                                  color: "yellow_1",
                                  styleExt: {
                                    margin: 0,
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    cursor: "pointer"
                                  },
                                  ext: {
                                    title: t("对讲机/报错/点击查看", { cn: "语音处理异常，点击查看完整报错", en: "Voice error, click to view details" })
                                  },
                                  onclick: (dom, e) => {
                                    if (e && typeof e.stopPropagation === "function") {
                                      e.stopPropagation()
                                    }
                                    Notice.launch({
                                      newWindow: true,
                                      sign: `intercom_error_detail_${appId}`,
                                      width: 480,
                                      tip: t("对讲机/报错/标题", { cn: "对讲机 · 语音异常详情", en: "Intercom · Error Details" }),
                                      confirmWords: t("对讲机/报错/清除", { cn: "清除感叹号", en: "Dismiss" }),
                                      confirm: async (dom, closeTabFn) => {
                                        lastErrorStr = ""
                                        m.redraw()
                                        closeTabFn()
                                      },
                                      content: {
                                        view: () => m(
                                          "",
                                          {
                                            style: {
                                              display: "flex",
                                              flexDirection: "column",
                                              gap: `${getSize(3)}rem`,
                                              padding: `${getSize(3)}rem`,
                                              background: getColor("gray_12").back,
                                              color: getColor("gray_12").front
                                            }
                                          },
                                          [
                                            m(
                                              "",
                                              {
                                                style: {
                                                  padding: `${getSize(3)}rem`,
                                                  borderRadius: `${getSize(8)}rem`,
                                                  background: getColor("gray_2").back,
                                                  color: getColor("gray_2").front,
                                                  fontSize: `${getSize(3)}rem`,
                                                  lineHeight: `${getSize(5)}rem`,
                                                  maxHeight: "50vh",
                                                  overflowY: "auto",
                                                  whiteSpace: "pre-wrap",
                                                  wordBreak: "break-all",
                                                  userSelect: "text"
                                                }
                                              },
                                              lastErrorStr
                                            )
                                          ]
                                        )
                                      }
                                    })
                                  }
                                },
                                iconPark
                                  ? m.trust(iconPark.getIcon("Caution", {
                                      fill: getColor("yellow_1").front,
                                      size: `${getSize(4)}rem`
                                    }))
                                  : "!"
                              )
                            : null
                        ]
                      )
                    ]
                  ),

                  // 气泡核心打字机正文
                  m(
                    "",
                    {
                      style: {
                        minHeight: `${getSize(9)}rem`,
                        fontSize: `${getSize(7.5)}rem`,
                        lineHeight: `${getSize(9)}rem`,
                        wordBreak: "break-word",
                        whiteSpace: "pre-wrap",
                        color: getColor("gray_4").front
                      }
                    },
                    displayedTextStr
                      ? [
                          m("span", displayedTextStr),
                          isTypingBool
                            ? m(
                                "span",
                                {
                                  style: {
                                    display: "inline-block",
                                    width: `${getSize(1)}rem`,
                                    height: `${getSize(6.5)}rem`,
                                    marginLeft: `${getSize(1)}rem`,
                                    verticalAlign: "middle",
                                    borderRadius: `${getSize(8)}rem`,
                                    background: getColor("main").back
                                  }
                                }
                              )
                            : null
                        ]
                      : m(
                          "span",
                          {
                            style: {
                              fontSize: `${getSize(4)}rem`,
                              opacity: 0.45
                            }
                          },
                          isListeningBool
                            ? t("对讲机/占位/正在聆听", { cn: "正在聆听你的声音...", en: "Listening..." })
                            : t("对讲机/占位/等待发言", { cn: "等待宅喵开口说话...", en: "Waiting for speech..." })
                        )
                  ),

                  // 聊天气泡尾巴（可配置左下 / 右下 / 无）
                  bubbleTailStr !== "none"
                    ? m(
                        "svg",
                        {
                          viewBox: "0 0 28 20",
                          style: {
                            position: "absolute",
                            bottom: `-${getSize(4)}rem`,
                            left: bubbleTailStr === "bottom-left" ? `${getSize(8)}rem` : "auto",
                            right: bubbleTailStr === "bottom-right" ? `${getSize(8)}rem` : "auto",
                            width: `${getSize(7)}rem`,
                            height: `${getSize(5)}rem`,
                            pointerEvents: "none"
                          }
                        },
                        m("path", {
                          d: bubbleTailStr === "bottom-left"
                            ? "M 4 0 Q 6 12 0 20 Q 16 14 26 0 Z"
                            : "M 24 0 Q 22 12 28 20 Q 12 14 2 0 Z",
                          fill: getColor("gray_4").back
                        })
                      )
                    : null
                ]
              )
            ]
          ),

          // 可折叠播报历史抽屉
          showHistoryBool
            ? m(
                "",
                {
                  style: {
                    maxHeight: `${getSize(42)}rem`,
                    overflowY: "auto",
                    padding: `${getSize(3)}rem`,
                    background: getColor("gray_2").back,
                    color: getColor("gray_2").front,
                    borderTop: `${getSize(0.25)}rem solid rgba(0, 0, 0, 0.15)`,
                    display: "flex",
                    flexDirection: "column",
                    gap: `${getSize(2)}rem`,
                    flexShrink: 0
                  }
                },
                (stateObj.history || []).length === 0
                  ? m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(3)}rem`,
                          opacity: 0.6
                        }
                      },
                      t("对讲机/历史/空", { cn: "暂无历史播报记录", en: "No history yet" })
                    )
                  : (stateObj.history || []).map((itemObj) => m(
                      "",
                      {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: `${getSize(2)}rem`,
                          padding: `${getSize(2)}rem ${getSize(3)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          background: getColor("gray_3").back,
                          color: getColor("gray_3").front
                        }
                      },
                      [
                        m(
                          "",
                          {
                            style: {
                              flex: 1,
                              fontSize: `${getSize(3)}rem`,
                              wordBreak: "break-word"
                            }
                          },
                          `${itemObj.speaker || "宅喵"}：${itemObj.text}`
                        ),
                        m(
                          Tag,
                          {
                            isBtn: true,
                            color: "main",
                            styleExt: {
                              margin: 0,
                              flexShrink: 0
                            },
                            onclick: async () => {
                              try {
                                await settingData.fnCall("appDispatch", [
                                  appId,
                                  "speak",
                                  {
                                    text: itemObj.text,
                                    speaker: itemObj.speaker || "宅喵",
                                    interrupt: true
                                  }
                                ])
                              } catch (err) {
                                console.error("[Intercom] 重播失败:", err)
                              }
                            }
                          },
                          t("对讲机/历史/重播", { cn: "重播", en: "Replay" })
                        )
                      ]
                    ))
              )
            : null
        ]
      )
    }
  }
}
