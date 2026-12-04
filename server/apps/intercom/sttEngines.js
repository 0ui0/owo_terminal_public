import electron from "electron"
import fs from "fs"
import fsP from "fs/promises"
import pathLib from "path"
import { execFile } from "child_process"
import { promisify } from "util"
import tempPath from "../../tools/tempPath.js"
import { APP_TYPE, getIntercomDirs } from "./ttsEngines.js"

const execFileAsync = promisify(execFile)

const smartFetch = (urlStr, optsObj) => {
  if (electron?.net?.fetch) {
    return electron.net.fetch(urlStr, optsObj)
  }
  return fetch(urlStr, optsObj)
}

export const SILERO_VAD_MODEL = {
  id: "silero_vad",
  name: "Silero VAD 神经人声检测（防咳嗽/敲击杂音）",
  sizeDesc: "约 1.8 MB",
  url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx",
  fileName: "silero_vad.onnx",
  note: "推荐下载：轻量神经网络先过滤非人声，再送入识别模型"
}

export const STT_MODEL_CATALOG = [
  {
    id: "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17",
    name: "SenseVoice Small int8（中/英/日/粤/韩 + 自动标点）",
    type: "senseVoice",
    sizeDesc: "约 230 MB",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17.tar.bz2",
    dirName: "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17",
    note: "推荐：多语种高精度离线识别，自动加标点且推理极快"
  },
  {
    id: "sherpa-onnx-paraformer-zh-2024-03-09",
    name: "Paraformer 中文 int8（高精度普通话）",
    type: "paraformer",
    sizeDesc: "约 220 MB",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-paraformer-zh-2024-03-09.tar.bz2",
    dirName: "sherpa-onnx-paraformer-zh-2024-03-09",
    note: "纯中文普通话高精度识别模型"
  }
]

export const STT_CLOUD_PRESETS = {
  openaiCompat: {
    name: "OpenAI Whisper 兼容 (/v1/audio/transcriptions)",
    endpoint: "https://api.openai.com/v1/audio/transcriptions",
    model: "whisper-1",
    language: "zh"
  },
  groqWhisper: {
    name: "Groq Whisper Turbo (/v1/audio/transcriptions)",
    endpoint: "https://api.groq.com/openai/v1/audio/transcriptions",
    model: "whisper-large-v3-turbo",
    language: "zh"
  }
}

export const getDefaultSttConfig = () => ({
  listenMode: "realtime", // realtime | voiceInput
  sttEngine: "sherpaOnnx", // sherpaOnnx | cloudApi
  vadThreshold: 0.022,
  vadSilenceMs: 1600,
  vadMinSpeechMs: 320,
  vadMaxSegmentMs: 15000,
  sileroVadThreshold: 0.65,
  sileroVadMinSpeechSec: 0.35,
  sileroVadMinSilenceSec: 0.35,
  micEchoCancellation: true,
  micNoiseSuppression: true,
  micAutoGainControl: true,
  sttSherpa: {
    modelId: "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17",
    numThreads: 2,
    language: "auto",
    useItn: true
  },
  sttCloudApi: {
    preset: "openaiCompat",
    endpoint: STT_CLOUD_PRESETS.openaiCompat.endpoint,
    token: "",
    model: STT_CLOUD_PRESETS.openaiCompat.model,
    language: "zh"
  }
})

export const getSttDirs = () => ({
  ...getIntercomDirs(),
  sttModelsDirStr: tempPath.getAppDataDir(APP_TYPE, "sttModels")
})

const applyMirrorPrefix = (rawUrlStr, mirrorPrefixStr) => {
  const cleanPrefixStr = String(mirrorPrefixStr || "").trim()
  if (!cleanPrefixStr || !rawUrlStr.startsWith("https://github.com/")) {
    return rawUrlStr
  }
  const normalizedPrefixStr = cleanPrefixStr.endsWith("/")
    ? cleanPrefixStr
    : `${cleanPrefixStr}/`
  return `${normalizedPrefixStr}${rawUrlStr}`
}

const findFileRecursive = (dirStr, targetNameArr, maxDepthNum = 4) => {
  if (!fs.existsSync(dirStr) || maxDepthNum < 0) {
    return ""
  }
  const entryArr = fs.readdirSync(dirStr, { withFileTypes: true })
  for (const entry of entryArr) {
    const fullPathStr = pathLib.join(dirStr, entry.name)
    if (entry.isFile() && targetNameArr.includes(entry.name)) {
      return fullPathStr
    }
    if (entry.isDirectory()) {
      const foundStr = findFileRecursive(fullPathStr, targetNameArr, maxDepthNum - 1)
      if (foundStr) {
        return foundStr
      }
    }
  }
  return ""
}

export const findSherpaSttBinary = () => {
  const { binDirStr } = getSttDirs()
  const targetNameArr = process.platform === "win32"
    ? ["sherpa-onnx-offline.exe"]
    : ["sherpa-onnx-offline"]
  return findFileRecursive(binDirStr, targetNameArr, 4)
}

export const findSherpaVadAsrBinary = () => {
  const { binDirStr } = getSttDirs()
  const targetNameArr = process.platform === "win32"
    ? ["sherpa-onnx-vad-with-offline-asr.exe"]
    : ["sherpa-onnx-vad-with-offline-asr"]
  return findFileRecursive(binDirStr, targetNameArr, 4)
}

export const getSileroVadPath = () => {
  const { sttModelsDirStr } = getSttDirs()
  const vadPathStr = pathLib.join(sttModelsDirStr, SILERO_VAD_MODEL.fileName)
  return fs.existsSync(vadPathStr) ? vadPathStr : ""
}

export const inspectSttModelDir = (modelItemObj) => {
  const { sttModelsDirStr } = getSttDirs()
  const modelDirStr = pathLib.join(sttModelsDirStr, modelItemObj.dirName)
  if (!fs.existsSync(modelDirStr)) {
    return {
      installed: false,
      modelDirStr
    }
  }
  const fileArr = fs.readdirSync(modelDirStr)
  const onnxCandidateArr = fileArr.filter((nameStr) => nameStr.endsWith(".onnx")).sort()
  const onnxFileStr = onnxCandidateArr.find((nameStr) => nameStr.includes(".int8.")) || onnxCandidateArr[0] || ""
  const tokensPathStr = fs.existsSync(pathLib.join(modelDirStr, "tokens.txt"))
    ? pathLib.join(modelDirStr, "tokens.txt")
    : ""
  if (!onnxFileStr || !tokensPathStr) {
    return {
      installed: false,
      modelDirStr
    }
  }
  return {
    installed: true,
    modelDirStr,
    onnxPathStr: pathLib.join(modelDirStr, onnxFileStr),
    tokensPathStr
  }
}

export const getSttInstallStatus = () => {
  const dirsObj = getSttDirs()
  const sttBinaryPathStr = findSherpaSttBinary()
  const vadBinaryPathStr = findSherpaVadAsrBinary()
  const sileroVadPathStr = getSileroVadPath()
  const sttModelsArr = STT_MODEL_CATALOG.map((itemObj) => {
    const inspectObj = inspectSttModelDir(itemObj)
    return {
      ...itemObj,
      installed: inspectObj.installed,
      modelDirStr: inspectObj.modelDirStr
    }
  })
  return {
    sttModelsDirStr: dirsObj.sttModelsDirStr,
    sttBinaryInstalled: Boolean(sttBinaryPathStr || vadBinaryPathStr),
    sttBinaryPathStr: sttBinaryPathStr || vadBinaryPathStr,
    vadBinaryInstalled: Boolean(vadBinaryPathStr),
    vadModelInstalled: Boolean(sileroVadPathStr),
    vadModel: {
      ...SILERO_VAD_MODEL,
      installed: Boolean(sileroVadPathStr)
    },
    sttModels: sttModelsArr
  }
}

const downloadFileWithProgress = async (urlStr, destPathStr, onProgressFn, signal) => {
  const res = await smartFetch(urlStr, {
    redirect: "follow",
    signal,
    headers: {
      "User-Agent": "owo-terminal-intercom/1.0"
    }
  })
  if (!res.ok) {
    throw new Error(`下载失败 (HTTP ${res.status} ${res.statusText || ""})`)
  }
  const totalBytesNum = Number(res.headers.get("content-length") || 0)
  await fsP.mkdir(pathLib.dirname(destPathStr), { recursive: true })
  const writeStream = fs.createWriteStream(destPathStr)

  if (!res.body) {
    throw new Error("下载响应体为空")
  }

  const reader = res.body.getReader()
  const onAbort = () => {
    reader.cancel().catch(() => {})
  }
  if (signal) {
    if (signal.aborted) {
      onAbort()
    } else {
      signal.addEventListener("abort", onAbort, { once: true })
    }
  }
  let receivedBytesNum = 0
  let lastEmitNum = 0
  try {
    while (true) {
      if (signal?.aborted) {
        const abortErr = new Error("已取消下载")
        abortErr.name = "AbortError"
        throw abortErr
      }
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      if (signal?.aborted) {
        const abortErr = new Error("已取消下载")
        abortErr.name = "AbortError"
        throw abortErr
      }
      if (value && value.byteLength > 0) {
        const chunkBuf = Buffer.from(value)
        if (!writeStream.write(chunkBuf)) {
          await new Promise((resolve, reject) => {
            writeStream.once("drain", resolve)
            writeStream.once("error", reject)
          })
        }
        receivedBytesNum += chunkBuf.byteLength
        const nowNum = Date.now()
        if (onProgressFn && nowNum - lastEmitNum >= 250) {
          lastEmitNum = nowNum
          const percentNum = totalBytesNum > 0
            ? Math.min(99, Math.round((receivedBytesNum / totalBytesNum) * 100))
            : 0
          onProgressFn({
            stage: "downloading",
            percent: percentNum,
            receivedBytes: receivedBytesNum,
            totalBytes: totalBytesNum
          })
        }
      }
    }
    await new Promise((resolve, reject) => {
      writeStream.end(() => resolve())
      writeStream.once("error", reject)
    })
  } catch (err) {
    writeStream.destroy()
    await fsP.rm(destPathStr, { force: true }).catch(() => {})
    throw err
  } finally {
    if (signal) {
      signal.removeEventListener("abort", onAbort)
    }
  }
}

const extractTarBz2 = async (archivePathStr, targetDirStr) => {
  await fsP.mkdir(targetDirStr, { recursive: true })
  await execFileAsync("tar", ["-xjf", archivePathStr, "-C", targetDirStr], {
    maxBuffer: 10 * 1024 * 1024
  })
}

export const installSttModel = async (modelIdStr, mirrorPrefixStr, onProgressFn, signal) => {
  const modelItemObj = STT_MODEL_CATALOG.find((itemObj) => itemObj.id === modelIdStr)
  if (!modelItemObj) {
    throw new Error(`未知的语音识别模型 ID: ${modelIdStr}`)
  }
  const { sttModelsDirStr, cacheDirStr } = getSttDirs()
  const downloadUrlStr = applyMirrorPrefix(modelItemObj.url, mirrorPrefixStr)
  const archivePathStr = pathLib.join(cacheDirStr, `${modelItemObj.id}.tar.bz2`)

  await downloadFileWithProgress(downloadUrlStr, archivePathStr, (progObj) => {
    if (onProgressFn) {
      onProgressFn({
        ...progObj,
        message: `正在下载识别模型 ${modelItemObj.name} (${progObj.percent}%)`
      })
    }
  }, signal)

  if (onProgressFn) {
    onProgressFn({
      stage: "extracting",
      percent: 96,
      message: `正在解压识别模型 ${modelItemObj.id}...`
    })
  }
  await extractTarBz2(archivePathStr, sttModelsDirStr)
  await fsP.rm(archivePathStr, { force: true })

  const inspectObj = inspectSttModelDir(modelItemObj)
  if (!inspectObj.installed) {
    throw new Error(`识别模型解压完成但未检测到 .onnx / tokens.txt: ${inspectObj.modelDirStr}`)
  }
  return inspectObj
}

export const installVadModel = async (mirrorPrefixStr, onProgressFn, signal) => {
  const { sttModelsDirStr } = getSttDirs()
  const downloadUrlStr = applyMirrorPrefix(SILERO_VAD_MODEL.url, mirrorPrefixStr)
  const destPathStr = pathLib.join(sttModelsDirStr, SILERO_VAD_MODEL.fileName)

  await downloadFileWithProgress(downloadUrlStr, destPathStr, (progObj) => {
    if (onProgressFn) {
      onProgressFn({
        ...progObj,
        message: `正在下载 ${SILERO_VAD_MODEL.name} (${progObj.percent}%)`
      })
    }
  }, signal)

  if (!fs.existsSync(destPathStr)) {
    throw new Error(`Silero VAD 模型下载完成但文件不存在: ${destPathStr}`)
  }
  return {
    installed: true,
    vadPathStr: destPathStr
  }
}

// 清洗 SenseVoice 内部控制标签与空白，过滤空文本
export const cleanRecognizedText = (rawTextStr) => {
  const strippedStr = String(rawTextStr || "")
    .replace(/<\|[^|>]*\|>/g, "")
    .replace(/\s+/g, " ")
    .trim()
  const semanticStr = strippedStr.replace(/[\s\p{P}\p{S}]/gu, "")
  return semanticStr ? strippedStr : ""
}

const parseSherpaOfflineOutput = (combinedOutStr) => {
  const linesArr = String(combinedOutStr || "")
    .split("\n")
    .map((lineStr) => lineStr.trim())
    .filter(Boolean)

  // 1. 优先解析 sherpa-onnx-vad-with-offline-asr 的时间段行输出（如 `0.32 -- 1.85: 你好`）
  const vadSegArr = []
  for (const lineStr of linesArr) {
    const segMatch = lineStr.match(/^\d+(?:\.\d+)?\s*--\s*\d+(?:\.\d+)?:\s*(.+)$/)
    if (segMatch && segMatch[1]) {
      vadSegArr.push(segMatch[1].trim())
    }
  }
  if (vadSegArr.length > 0) {
    return vadSegArr.join(" ")
  }

  // 2. 兼容 sherpa-onnx-offline 的 JSON 行输出
  for (let iNum = linesArr.length - 1; iNum >= 0; iNum--) {
    const lineStr = linesArr[iNum]
    if (lineStr.startsWith("{") && lineStr.endsWith("}")) {
      try {
        const parsedObj = JSON.parse(lineStr)
        if (typeof parsedObj.text === "string") {
          return parsedObj.text
        }
      } catch {
        // 忽略非 JSON 行
      }
    }
  }
  return ""
}

const transcribeWithSherpa = async (wavPathStr, configObj) => {
  const vadBinaryPathStr = findSherpaVadAsrBinary()
  const sileroVadPathStr = getSileroVadPath()
  const useNeuralVadBool = Boolean(vadBinaryPathStr && sileroVadPathStr)
  const binaryPathStr = useNeuralVadBool ? vadBinaryPathStr : findSherpaSttBinary()
  if (!binaryPathStr) {
    throw new Error("尚未安装本地 sherpa-onnx 引擎（未找到 sherpa-onnx-offline），请先在「设置 → 引擎与模型」安装引擎")
  }
  const modelIdStr = configObj.sttSherpa?.modelId || STT_MODEL_CATALOG[0].id
  const modelItemObj = STT_MODEL_CATALOG.find((itemObj) => itemObj.id === modelIdStr) || STT_MODEL_CATALOG[0]
  const inspectObj = inspectSttModelDir(modelItemObj)
  if (!inspectObj.installed) {
    throw new Error(`尚未下载本地语音识别模型 ${modelItemObj.name}，请在「设置 → 引擎与模型」下载`)
  }

  const numThreadsNum = Math.max(1, parseInt(configObj.sttSherpa?.numThreads ?? 2, 10) || 2)
  const argArr = [
    `--tokens=${inspectObj.tokensPathStr}`,
    `--num-threads=${numThreadsNum}`
  ]
  if (useNeuralVadBool) {
    const sileroThNum = Math.max(0.1, Math.min(0.95, Number(configObj.sileroVadThreshold ?? 0.65) || 0.65))
    const sileroMinSpeechNum = Math.max(0.1, Math.min(2.0, Number(configObj.sileroVadMinSpeechSec ?? 0.35) || 0.35))
    const sileroMinSilenceNum = Math.max(0.1, Math.min(2.0, Number(configObj.sileroVadMinSilenceSec ?? 0.35) || 0.35))
    argArr.push(
      `--silero-vad-model=${sileroVadPathStr}`,
      `--silero-vad-threshold=${sileroThNum.toFixed(2)}`,
      `--silero-vad-min-silence-duration=${sileroMinSilenceNum.toFixed(2)}`,
      `--silero-vad-min-speech-duration=${sileroMinSpeechNum.toFixed(2)}`
    )
  }

  if (modelItemObj.type === "senseVoice") {
    const useItnNum = configObj.sttSherpa?.useItn === false ? 0 : 1
    argArr.push(
      `--sense-voice-model=${inspectObj.onnxPathStr}`,
      `--sense-voice-use-itn=${useItnNum}`
    )
    if (configObj.sttSherpa?.language && configObj.sttSherpa.language !== "auto") {
      argArr.push(`--sense-voice-language=${configObj.sttSherpa.language}`)
    }
  } else {
    argArr.push(`--paraformer=${inspectObj.onnxPathStr}`)
  }
  argArr.push(wavPathStr)

  const binParentDirStr = pathLib.dirname(pathLib.dirname(binaryPathStr))
  const libDirStr = pathLib.join(binParentDirStr, "lib")
  const envObj = { ...process.env }
  if (fs.existsSync(libDirStr)) {
    if (process.platform === "darwin") {
      envObj.DYLD_LIBRARY_PATH = envObj.DYLD_LIBRARY_PATH
        ? `${libDirStr}:${envObj.DYLD_LIBRARY_PATH}`
        : libDirStr
    } else if (process.platform === "linux") {
      envObj.LD_LIBRARY_PATH = envObj.LD_LIBRARY_PATH
        ? `${libDirStr}:${envObj.LD_LIBRARY_PATH}`
        : libDirStr
    } else if (process.platform === "win32") {
      envObj.PATH = `${libDirStr};${pathLib.dirname(binaryPathStr)};${envObj.PATH || ""}`
    }
  }

  try {
    const { stdout, stderr } = await execFileAsync(binaryPathStr, argArr, {
      env: envObj,
      timeout: 60000,
      maxBuffer: 4 * 1024 * 1024
    })
    const rawTextStr = parseSherpaOfflineOutput(`${stdout || ""}\n${stderr || ""}`)
    return cleanRecognizedText(rawTextStr)
  } catch (execErr) {
    const stderrLinesArr = String(execErr?.stderr || "")
      .split("\n")
      .map((lineStr) => lineStr.trim())
      .filter((lineStr) => lineStr && !lineStr.includes("parse-options.cc"))
    const detailMsgStr = stderrLinesArr.slice(-10).join("\n") || String(execErr?.stdout || "").trim() || execErr.message
    console.error("[Intercom] sherpa-onnx-offline 识别失败:", {
      modelId: modelItemObj.id,
      args: argArr,
      stderr: execErr?.stderr || "",
      message: execErr?.message || ""
    })
    throw new Error(`本地语音识别失败：${detailMsgStr}`)
  }
}

const transcribeWithCloudApi = async (wavBuf, configObj) => {
  const cloudObj = configObj.sttCloudApi || {}
  const endpointStr = String(cloudObj.endpoint || "").trim()
  const tokenStr = String(cloudObj.token || "").trim()
  if (!endpointStr) {
    throw new Error("请先在设置中填写云端语音识别接口地址")
  }
  if (!tokenStr) {
    throw new Error("请先在设置中填写云端语音识别服务凭证")
  }

  const formData = new FormData()
  formData.append("file", new Blob([wavBuf], { type: "audio/wav" }), "speech.wav")
  formData.append("model", cloudObj.model || "whisper-1")
  if (cloudObj.language && cloudObj.language !== "auto") {
    formData.append("language", cloudObj.language)
  }

  const res = await smartFetch(endpointStr, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${tokenStr}`
    },
    body: formData
  })
  if (!res.ok) {
    const errTextStr = await res.text().catch(() => "")
    throw new Error(`云端语音识别接口错误 (HTTP ${res.status}): ${errTextStr.slice(0, 200)}`)
  }
  const jsonObj = await res.json()
  return cleanRecognizedText(jsonObj?.text || "")
}

export const transcribeSpeech = async (wavBase64Str, configObj) => {
  const cleanBase64Str = String(wavBase64Str || "").trim()
  if (!cleanBase64Str) {
    return ""
  }
  const wavBuf = Buffer.from(cleanBase64Str, "base64")
  if (wavBuf.byteLength <= 44) {
    return ""
  }

  if (configObj.sttEngine === "cloudApi") {
    return await transcribeWithCloudApi(wavBuf, configObj)
  }

  const { cacheDirStr } = getSttDirs()
  const wavPathStr = pathLib.join(cacheDirStr, `stt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.wav`)
  await fsP.writeFile(wavPathStr, wavBuf)
  try {
    return await transcribeWithSherpa(wavPathStr, configObj)
  } finally {
    await fsP.rm(wavPathStr, { force: true }).catch(() => {})
  }
}
