import electron from "electron"
import fsP from "fs/promises"
import comData from "../../comData/comData.js"
import sendChatMessage from "../../crossFuncs/sendChatMessage.js"
import stopAiAsk from "../../crossFuncs/stopAiAsk.js"
import {
  APP_TYPE,
  CLOUD_PRESETS,
  SHERPA_MODEL_CATALOG,
  getDefaultConfig,
  getIntercomDirs,
  getInstallStatus,
  installSherpaBinary,
  installSherpaModel,
  synthesizeSpeech
} from "./ttsEngines.js"
import {
  SILERO_VAD_MODEL,
  STT_CLOUD_PRESETS,
  STT_MODEL_CATALOG,
  getDefaultSttConfig,
  getSttDirs,
  getSttInstallStatus,
  installSttModel,
  installVadModel,
  transcribeSpeech
} from "./sttEngines.js"
import { createDownloadManager } from "./downloadManager.js"

const MAX_HISTORY_COUNT = 30

// 一键配置推荐默认方案（VITS 凡尘 32 号音色 + SenseVoice 离线识别 + Silero VAD 防误触）
const DEFAULT_PRESET = {
  ttsModelId: "vits-zh-hf-fanchen-C",
  ttsSid: 32,
  sttModelId: "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17",
  vadModelId: SILERO_VAD_MODEL.id
}

// 全局播报队列与状态（跨多实例共享，保证单通道发声防回声）
const queueArr = []
const historyArr = []
let currentItemObj = null
let isProcessingBool = false
let latestAppManagerRef = null
let playbackFinishResolverFn = null
let listenStateObj = {
  listening: false,
  recognizing: false,
  targetListId: 0,
  lastRecognizedText: "",
  lastInterruption: null
}

const mergeConfig = (savedObj = {}) => {
  const defObj = {
    ...getDefaultConfig(),
    ...getDefaultSttConfig()
  }
  return {
    ...defObj,
    ...savedObj,
    sherpa: {
      ...defObj.sherpa,
      ...(savedObj.sherpa || {})
    },
    gptSovits: {
      ...defObj.gptSovits,
      ...(savedObj.gptSovits || {})
    },
    cloudApi: {
      ...defObj.cloudApi,
      ...(savedObj.cloudApi || {})
    },
    sttSherpa: {
      ...defObj.sttSherpa,
      ...(savedObj.sttSherpa || {})
    },
    sttCloudApi: {
      ...defObj.sttCloudApi,
      ...(savedObj.sttCloudApi || {})
    }
  }
}

const getConfig = () => {
  const appStatesObj = comData.data.get()?.appStates || {}
  return mergeConfig(appStatesObj[APP_TYPE] || {})
}

const saveConfig = async (patchObj) => {
  const curObj = getConfig()
  const nextObj = mergeConfig({
    ...curObj,
    ...patchObj,
    sherpa: {
      ...curObj.sherpa,
      ...(patchObj.sherpa || {})
    },
    gptSovits: {
      ...curObj.gptSovits,
      ...(patchObj.gptSovits || {})
    },
    cloudApi: {
      ...curObj.cloudApi,
      ...(patchObj.cloudApi || {})
    },
    sttSherpa: {
      ...curObj.sttSherpa,
      ...(patchObj.sttSherpa || {})
    },
    sttCloudApi: {
      ...curObj.sttCloudApi,
      ...(patchObj.sttCloudApi || {})
    }
  })
  await comData.data.edit((d) => {
    if (!d.appStates || typeof d.appStates !== "object") {
      d.appStates = {}
    }
    d.appStates[APP_TYPE] = nextObj
  })
  return nextObj
}

const getIntercomApps = (manager) => {
  if (!manager || typeof manager.getSummary !== "function") {
    return []
  }
  return manager.getSummary().filter((a) => a.type === APP_TYPE)
}

const broadcastToAllIntercoms = (manager, actionStr, argsObj) => {
  if (!manager || !manager.io) {
    return
  }
  const appArr = getIntercomApps(manager)
  const audioLeaderIdStr = appArr.length > 0 ? appArr[0].id : ""
  for (const appItem of appArr) {
    manager.io.emit("app:dispatch", {
      appId: appItem.id,
      action: actionStr,
      args: {
        ...argsObj,
        isAudioLeader: appItem.id === audioLeaderIdStr
      }
    })
  }
}

const downloadManager = createDownloadManager({
  onStateChange: () => {
    if (latestAppManagerRef) {
      pushStateUpdate(latestAppManagerRef)
    }
  }
})

const enqueueBinaryDownload = (mirrorPrefixStr) => downloadManager.enqueue({
  kind: "binary",
  targetId: "sherpa-onnx",
  name: "sherpa-onnx 本地引擎",
  sizeDesc: "系统原生二进制",
  doneMessage: "sherpa-onnx 本地引擎安装完成",
  meta: { githubMirrorPrefix: mirrorPrefixStr },
  executor: ({ signal, meta, onProgress }) => installSherpaBinary(
    meta.githubMirrorPrefix !== undefined ? meta.githubMirrorPrefix : getConfig().githubMirrorPrefix,
    onProgress,
    signal
  )
})

const enqueueTtsModelDownload = (modelIdStr, mirrorPrefixStr, optsObj = {}) => {
  const modelMetaObj = SHERPA_MODEL_CATALOG.find((m) => m.id === modelIdStr)
  return downloadManager.enqueue({
    kind: "ttsModel",
    targetId: modelIdStr,
    name: modelMetaObj ? modelMetaObj.name : modelIdStr,
    sizeDesc: modelMetaObj?.sizeDesc || "",
    doneMessage: `${modelMetaObj ? modelMetaObj.name : modelIdStr} 安装完成`,
    meta: { githubMirrorPrefix: mirrorPrefixStr },
    executor: ({ signal, meta, onProgress }) => installSherpaModel(
      modelIdStr,
      meta.githubMirrorPrefix !== undefined ? meta.githubMirrorPrefix : getConfig().githubMirrorPrefix,
      onProgress,
      signal
    ),
    onComplete: optsObj.autoActivate === false
      ? null
      : async () => {
          await saveConfig({
            engine: "sherpaOnnx",
            sherpa: {
              modelId: modelIdStr,
              sid: optsObj.overrideSid !== undefined
                ? optsObj.overrideSid
                : (modelMetaObj ? modelMetaObj.defaultSid : 0)
            }
          })
        }
  })
}

const enqueueSttModelDownload = (modelIdStr, mirrorPrefixStr, optsObj = {}) => {
  const modelMetaObj = STT_MODEL_CATALOG.find((m) => m.id === modelIdStr)
  return downloadManager.enqueue({
    kind: "sttModel",
    targetId: modelIdStr,
    name: modelMetaObj ? modelMetaObj.name : modelIdStr,
    sizeDesc: modelMetaObj?.sizeDesc || "",
    doneMessage: `${modelMetaObj ? modelMetaObj.name : modelIdStr} 安装完成`,
    meta: { githubMirrorPrefix: mirrorPrefixStr },
    executor: ({ signal, meta, onProgress }) => installSttModel(
      modelIdStr,
      meta.githubMirrorPrefix !== undefined ? meta.githubMirrorPrefix : getConfig().githubMirrorPrefix,
      onProgress,
      signal
    ),
    onComplete: optsObj.autoActivate === false
      ? null
      : async () => {
          await saveConfig({
            sttEngine: "sherpaOnnx",
            sttSherpa: {
              modelId: modelIdStr
            }
          })
        }
  })
}

const enqueueVadModelDownload = (mirrorPrefixStr) => downloadManager.enqueue({
  kind: "vadModel",
  targetId: SILERO_VAD_MODEL.id,
  name: SILERO_VAD_MODEL.name,
  sizeDesc: SILERO_VAD_MODEL.sizeDesc,
  doneMessage: "Silero VAD 安装完成（已自动启用）",
  meta: { githubMirrorPrefix: mirrorPrefixStr },
  executor: ({ signal, meta, onProgress }) => installVadModel(
    meta.githubMirrorPrefix !== undefined ? meta.githubMirrorPrefix : getConfig().githubMirrorPrefix,
    onProgress,
    signal
  )
})

const buildStateSnapshot = () => ({
  config: getConfig(),
  installStatus: {
    ...getInstallStatus(),
    ...getSttInstallStatus()
  },
  downloadManager: downloadManager.getSnapshot(),
  defaultPreset: DEFAULT_PRESET,
  cloudPresets: CLOUD_PRESETS,
  modelCatalog: SHERPA_MODEL_CATALOG,
  sttCloudPresets: STT_CLOUD_PRESETS,
  sttModelCatalog: STT_MODEL_CATALOG,
  listenState: { ...listenStateObj },
  currentItem: currentItemObj
    ? {
        id: currentItemObj.id,
        text: currentItemObj.text,
        speaker: currentItemObj.speaker,
        status: currentItemObj.status,
        errorMsg: currentItemObj.errorMsg || "",
        createdAt: currentItemObj.createdAt
      }
    : null,
  queueLength: queueArr.length,
  queue: queueArr.map((itemObj, idxNum) => ({
    index: idxNum + 1,
    id: itemObj.id,
    speaker: itemObj.speaker,
    text: itemObj.text,
    speed: itemObj.speed,
    createdAt: itemObj.createdAt
  })),
  history: historyArr.slice(0, MAX_HISTORY_COUNT)
})

const pushStateUpdate = (manager) => {
  broadcastToAllIntercoms(manager, "stateUpdated", buildStateSnapshot())
}

const waitForPlaybackAck = (itemIdStr, timeoutMsNum = 90000) => new Promise((resolve) => {
  let doneBool = false
  const finish = () => {
    if (doneBool) {
      return
    }
    doneBool = true
    clearTimeout(timerNum)
    if (playbackFinishResolverFn && playbackFinishResolverFn.itemId === itemIdStr) {
      playbackFinishResolverFn = null
    }
    resolve()
  }
  const timerNum = setTimeout(finish, timeoutMsNum)
  playbackFinishResolverFn = {
    itemId: itemIdStr,
    resolve: finish
  }
})

const processQueue = async (manager) => {
  if (isProcessingBool) {
    return
  }
  isProcessingBool = true
  try {
    while (queueArr.length > 0) {
      const nextItemObj = queueArr.shift()
      currentItemObj = {
        ...nextItemObj,
        status: "synthesizing",
        errorMsg: ""
      }
      pushStateUpdate(manager)

      const configObj = getConfig()
      const effectiveConfigObj = nextItemObj.speed
        ? {
            ...configObj,
            speed: nextItemObj.speed
          }
        : configObj

      let synthObj = {
        mimeType: "",
        audioBase64: "",
        silent: true
      }

      try {
        synthObj = await synthesizeSpeech(nextItemObj.text, effectiveConfigObj)
      } catch (err) {
        console.error("[Intercom] 语音合成失败，将仅以打字机字幕展示:", err)
        currentItemObj.errorMsg = err.message || String(err)
      }

      if (!currentItemObj || currentItemObj.id !== nextItemObj.id) {
        continue
      }

      currentItemObj.status = "speaking"
      currentItemObj.spokenAt = Date.now()
      historyArr.unshift({
        id: nextItemObj.id,
        text: nextItemObj.text,
        speaker: nextItemObj.speaker,
        errorMsg: currentItemObj.errorMsg || "",
        createdAt: nextItemObj.createdAt,
        spokenAt: currentItemObj.spokenAt
      })
      if (historyArr.length > MAX_HISTORY_COUNT) {
        historyArr.length = MAX_HISTORY_COUNT
      }

      const appArr = getIntercomApps(manager)
      broadcastToAllIntercoms(manager, "speakItem", {
        id: nextItemObj.id,
        text: nextItemObj.text,
        speaker: nextItemObj.speaker,
        mimeType: synthObj.mimeType || "",
        audioBase64: synthObj.audioBase64 || "",
        silent: Boolean(synthObj.silent || !synthObj.audioBase64),
        errorMsg: currentItemObj.errorMsg || "",
        volume: configObj.volume,
        typewriterMinMs: configObj.typewriterMinMs,
        typewriterMaxMs: configObj.typewriterMaxMs,
        queueLength: queueArr.length,
        history: historyArr.slice(0, MAX_HISTORY_COUNT)
      })

      if (appArr.length > 0) {
        await waitForPlaybackAck(nextItemObj.id)
      }

      if (currentItemObj && currentItemObj.id === nextItemObj.id) {
        currentItemObj = null
      }
      pushStateUpdate(manager)
    }
  } catch (err) {
    console.error("[Intercom] 队列处理异常:", err)
  } finally {
    isProcessingBool = false
  }
}

export default {
  async setup() {
    getIntercomDirs()
    getSttDirs()
  },

  // 严禁单例：每个对讲机实例按 app.data.listId 绑定归属会话列表
  async init(app, appManager) {
    if (appManager) {
      latestAppManagerRef = appManager
    }
    const ownerListIdNum = Number(app.data?.listId ?? app.data?.targetListId ?? 0) || 0
    app.data.listId = ownerListIdNum
    listenStateObj.targetListId = ownerListIdNum
    app.data.ready = true
  },

  async destroy(app, appManager) {
    const remainingArr = getIntercomApps(appManager).filter((a) => a.id !== app.id)
    if (remainingArr.length === 0) {
      listenStateObj.listening = false
      listenStateObj.recognizing = false
    }
  },

  async dispatch({ app, action, args, appManager }) {
    if (appManager) {
      latestAppManagerRef = appManager
    }
    try {
      switch (action) {
        case "getState": {
          return {
            ok: true,
            msg: "获取对讲机状态成功",
            data: buildStateSnapshot()
          }
        }

        case "getPlaybackStatus": {
          const configObj = getConfig()
          const limitNum = Math.max(0, Math.min(MAX_HISTORY_COUNT, Number(args?.historyLimit ?? 5)))
          return {
            ok: true,
            msg: "获取对讲机播放状态成功",
            data: {
              playbackState: currentItemObj ? currentItemObj.status : "idle",
              isProcessing: isProcessingBool,
              openWindowCount: getIntercomApps(appManager).length,
              engine: configObj.engine,
              muted: Boolean(configObj.muted || configObj.engine === "silent"),
              volume: configObj.volume,
              speed: configObj.speed,
              listenMode: configObj.listenMode || "realtime",
              listening: Boolean(listenStateObj.listening),
              targetListId: listenStateObj.targetListId,
              lastInterruption: listenStateObj.lastInterruption,
              currentItem: currentItemObj
                ? {
                    id: currentItemObj.id,
                    speaker: currentItemObj.speaker,
                    text: currentItemObj.text,
                    status: currentItemObj.status,
                    errorMsg: currentItemObj.errorMsg || "",
                    createdAt: currentItemObj.createdAt
                  }
                : null,
              queueLength: queueArr.length,
              queue: queueArr.map((itemObj, idxNum) => ({
                index: idxNum + 1,
                id: itemObj.id,
                speaker: itemObj.speaker,
                text: itemObj.text,
                speed: itemObj.speed,
                createdAt: itemObj.createdAt
              })),
              recentHistory: historyArr.slice(0, limitNum)
            }
          }
        }

        case "setListenState": {
          if (args?.listening !== undefined) {
            listenStateObj.listening = Boolean(args.listening)
          }
          if (args?.targetListId !== undefined) {
            const nextListIdNum = Number(args.targetListId) || 0
            listenStateObj.targetListId = nextListIdNum
            if (app?.data) {
              app.data.listId = nextListIdNum
            }
          }
          pushStateUpdate(appManager)
          return {
            ok: true,
            msg: "已更新监听状态",
            data: { ...listenStateObj }
          }
        }

        case "transcribeAudio": {
          const configObj = getConfig()
          const resolvedListIdNum = args?.targetListId !== undefined
            ? Number(args.targetListId) || 0
            : listenStateObj.targetListId
          const modeStr = args?.mode || configObj.listenMode || "realtime"

          listenStateObj.recognizing = true
          pushStateUpdate(appManager)

          let recognizedTextStr = ""
          try {
            recognizedTextStr = await transcribeSpeech(args?.audioBase64 || "", configObj)
          } finally {
            listenStateObj.recognizing = false
            pushStateUpdate(appManager)
          }

          if (!recognizedTextStr) {
            return {
              ok: true,
              msg: "未识别到有效人声",
              data: {
                text: "",
                ignored: true
              }
            }
          }

          listenStateObj.lastRecognizedText = recognizedTextStr

          // 语音输入模式：仅作为语音输入法填入目标输入框，不打断朗读与 AI 回复
          if (modeStr === "voiceInput") {
            broadcastToAllIntercoms(appManager, "voiceInputText", {
              text: recognizedTextStr,
              targetListId: resolvedListIdNum
            })
            pushStateUpdate(appManager)
            return {
              ok: true,
              msg: "已识别并填入输入框",
              data: {
                text: recognizedTextStr,
                mode: "voiceInput",
                interrupted: false
              }
            }
          }

          // 实时对讲模式：推送右侧用户气泡显示，并按需打断朗读与 AI 回复后再发送消息
          broadcastToAllIntercoms(appManager, "userSpoke", {
            text: recognizedTextStr,
            targetListId: resolvedListIdNum
          })
          const hadActiveSpeechBool = Boolean(currentItemObj || queueArr.length > 0)
          const interruptedTtsTextStr = currentItemObj?.text || ""
          const targetChatObj = comData.getChatList(resolvedListIdNum)
          const hadActiveReplyBool = Boolean(targetChatObj?.replying)
          const wasInterruptedBool = hadActiveSpeechBool || hadActiveReplyBool

          if (hadActiveSpeechBool) {
            queueArr.length = 0
            currentItemObj = null
            if (playbackFinishResolverFn) {
              playbackFinishResolverFn.resolve()
            }
            broadcastToAllIntercoms(appManager, "stopPlayback", {})
          }

          if (hadActiveReplyBool) {
            await stopAiAsk.func(resolvedListIdNum)
          }

          if (wasInterruptedBool) {
            listenStateObj.lastInterruption = {
              timestamp: Date.now(),
              targetListId: resolvedListIdNum,
              interruptedTtsText: interruptedTtsTextStr,
              interruptedReply: hadActiveReplyBool,
              userText: recognizedTextStr
            }
          }

          const sourceAppIdStr = app?.id || getIntercomApps(appManager)[0]?.id || ""
          const sourceSuffixStr = sourceAppIdStr
            ? `\n[通过语音对讲机发送] [refAppid:${sourceAppIdStr}]`
            : ""
          const finalMessageStr = (wasInterruptedBool
            ? `[用户语音打断了你当前的回复/朗读] ${recognizedTextStr}`
            : recognizedTextStr) + sourceSuffixStr

          const sendResObj = await sendChatMessage.func({
            inputText: finalMessageStr,
            targetChatListId: resolvedListIdNum
          })

          pushStateUpdate(appManager)

          if (!sendResObj?.ok) {
            return {
              ok: false,
              msg: `语音消息发送失败: ${sendResObj?.msg || "未知错误"}`
            }
          }

          return {
            ok: true,
            msg: wasInterruptedBool ? "已打断当前对话并发送语音消息" : "已发送语音消息",
            data: {
              text: recognizedTextStr,
              mode: "realtime",
              interrupted: wasInterruptedBool,
              targetListId: resolvedListIdNum
            }
          }
        }

        case "saveConfig": {
          const updatedConfigObj = await saveConfig(args || {})
          pushStateUpdate(appManager)
          return {
            ok: true,
            msg: "语音配置已保存到当前存档",
            data: updatedConfigObj
          }
        }

        case "speak": {
          const textStr = String(args?.text || "").trim()
          if (!textStr) {
            return {
              ok: false,
              msg: "播报内容不能为空"
            }
          }
          if (args?.interrupt) {
            queueArr.length = 0
            currentItemObj = null
            if (playbackFinishResolverFn) {
              playbackFinishResolverFn.resolve()
            }
            broadcastToAllIntercoms(appManager, "stopPlayback", {})
          }
          const itemObj = {
            id: `spk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            text: textStr,
            speaker: String(args?.speaker || "宅喵").trim() || "宅喵",
            speed: Number(args?.speed) || 0,
            createdAt: Date.now()
          }
          queueArr.push(itemObj)
          pushStateUpdate(appManager)
          processQueue(appManager)
          return {
            ok: true,
            msg: "已加入播报队列",
            data: {
              id: itemObj.id,
              queueLength: queueArr.length
            }
          }
        }

        case "playbackFinished": {
          const finishedIdStr = String(args?.id || "")
          if (playbackFinishResolverFn && (!finishedIdStr || playbackFinishResolverFn.itemId === finishedIdStr)) {
            playbackFinishResolverFn.resolve()
          }
          return {
            ok: true,
            msg: "已确认播报完成"
          }
        }

        case "skipCurrent": {
          if (playbackFinishResolverFn) {
            playbackFinishResolverFn.resolve()
          }
          currentItemObj = null
          broadcastToAllIntercoms(appManager, "stopPlayback", {})
          pushStateUpdate(appManager)
          return {
            ok: true,
            msg: "已跳过当前播报"
          }
        }

        case "clearAll": {
          queueArr.length = 0
          historyArr.length = 0
          currentItemObj = null
          if (playbackFinishResolverFn) {
            playbackFinishResolverFn.resolve()
          }
          broadcastToAllIntercoms(appManager, "clearScreen", {})
          pushStateUpdate(appManager)
          return {
            ok: true,
            msg: "已清空播报队列与历史记录"
          }
        }

        case "applyDefaultPreset": {
          const mirrorPrefixStr = args?.githubMirrorPrefix !== undefined
            ? String(args.githubMirrorPrefix || "")
            : getConfig().githubMirrorPrefix
          await saveConfig({
            githubMirrorPrefix: mirrorPrefixStr,
            engine: "sherpaOnnx",
            sherpa: {
              modelId: DEFAULT_PRESET.ttsModelId,
              sid: DEFAULT_PRESET.ttsSid
            },
            sttEngine: "sherpaOnnx",
            sttSherpa: {
              modelId: DEFAULT_PRESET.sttModelId
            }
          })

          const ttsStatusObj = getInstallStatus()
          const sttStatusObj = getSttInstallStatus()
          let queuedCountNum = 0
          let skippedCountNum = 0

          if (!ttsStatusObj.binaryInstalled) {
            enqueueBinaryDownload(mirrorPrefixStr)
            queuedCountNum++
          } else {
            skippedCountNum++
          }

          const ttsInstalledBool = ttsStatusObj.models.some((m) => m.id === DEFAULT_PRESET.ttsModelId && m.installed)
          if (!ttsInstalledBool) {
            enqueueTtsModelDownload(DEFAULT_PRESET.ttsModelId, mirrorPrefixStr, {
              autoActivate: true,
              overrideSid: DEFAULT_PRESET.ttsSid
            })
            queuedCountNum++
          } else {
            skippedCountNum++
          }

          const sttInstalledBool = sttStatusObj.sttModels.some((m) => m.id === DEFAULT_PRESET.sttModelId && m.installed)
          if (!sttInstalledBool) {
            enqueueSttModelDownload(DEFAULT_PRESET.sttModelId, mirrorPrefixStr, {
              autoActivate: true
            })
            queuedCountNum++
          } else {
            skippedCountNum++
          }

          if (!sttStatusObj.vadModel?.installed) {
            enqueueVadModelDownload(mirrorPrefixStr)
            queuedCountNum++
          } else {
            skippedCountNum++
          }

          pushStateUpdate(appManager)
          return {
            ok: true,
            queuedCount: queuedCountNum,
            skippedCount: skippedCountNum,
            msg: queuedCountNum > 0
              ? `已设为默认方案（VITS 32号），${queuedCountNum} 项已加入下载队列`
              : "默认方案（VITS 32号）所需组件已全部就绪，配置已生效",
            data: buildStateSnapshot()
          }
        }

        case "installSherpaBinary": {
          const mirrorPrefixStr = args?.githubMirrorPrefix !== undefined
            ? String(args.githubMirrorPrefix || "")
            : getConfig().githubMirrorPrefix
          enqueueBinaryDownload(mirrorPrefixStr)
          return {
            ok: true,
            msg: "已加入下载队列",
            data: buildStateSnapshot()
          }
        }

        case "installSherpaModel": {
          const modelIdStr = String(args?.modelId || "")
          const mirrorPrefixStr = args?.githubMirrorPrefix !== undefined
            ? String(args.githubMirrorPrefix || "")
            : getConfig().githubMirrorPrefix
          enqueueTtsModelDownload(modelIdStr, mirrorPrefixStr, { autoActivate: true })
          return {
            ok: true,
            msg: "已加入下载队列",
            data: buildStateSnapshot()
          }
        }

        case "installSttModel": {
          const modelIdStr = String(args?.modelId || "")
          const mirrorPrefixStr = args?.githubMirrorPrefix !== undefined
            ? String(args.githubMirrorPrefix || "")
            : getConfig().githubMirrorPrefix
          enqueueSttModelDownload(modelIdStr, mirrorPrefixStr, { autoActivate: true })
          return {
            ok: true,
            msg: "已加入下载队列",
            data: buildStateSnapshot()
          }
        }

        case "installVadModel": {
          const mirrorPrefixStr = args?.githubMirrorPrefix !== undefined
            ? String(args.githubMirrorPrefix || "")
            : getConfig().githubMirrorPrefix
          enqueueVadModelDownload(mirrorPrefixStr)
          return {
            ok: true,
            msg: "已加入下载队列",
            data: buildStateSnapshot()
          }
        }

        case "cancelDownloadTask": {
          const resObj = downloadManager.cancelTask(String(args?.taskId || ""))
          return {
            ...resObj,
            data: buildStateSnapshot()
          }
        }

        case "retryDownloadTask": {
          const mirrorPatchObj = args?.githubMirrorPrefix !== undefined
            ? { githubMirrorPrefix: String(args.githubMirrorPrefix || "") }
            : {}
          const resObj = downloadManager.retryTask(String(args?.taskId || ""), mirrorPatchObj)
          return {
            ...resObj,
            data: buildStateSnapshot()
          }
        }

        case "cancelAllDownloads": {
          const resObj = downloadManager.cancelAll()
          return {
            ...resObj,
            data: buildStateSnapshot()
          }
        }

        case "clearFinishedDownloads": {
          const resObj = downloadManager.clearFinished()
          return {
            ...resObj,
            data: buildStateSnapshot()
          }
        }

        case "openDataDir": {
          const { rootDirStr } = getIntercomDirs()
          await electron.shell.openPath(rootDirStr)
          return {
            ok: true,
            msg: `已打开数据目录: ${rootDirStr}`
          }
        }

        case "clearCache": {
          const { cacheDirStr } = getIntercomDirs()
          await fsP.rm(cacheDirStr, { recursive: true, force: true })
          getIntercomDirs()
          return {
            ok: true,
            msg: "已清理对讲机临时音频缓存"
          }
        }

        default: {
          return {
            ok: false,
            msg: `未知的操作: ${action}`
          }
        }
      }
    } catch (err) {
      console.error("[IntercomBackend] dispatch 异常:", err)
      return {
        ok: false,
        msg: `对讲机执行失败: ${err.message}`
      }
    }
  }
}
