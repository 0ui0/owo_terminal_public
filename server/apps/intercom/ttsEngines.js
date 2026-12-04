import electron from "electron"
import fs from "fs"
import fsP from "fs/promises"
import pathLib from "path"
import { execFile } from "child_process"
import { promisify } from "util"
import tempPath from "../../tools/tempPath.js"

const execFileAsync = promisify(execFile)

// 优先走 Electron 原生网络栈（自动跟随 macOS/Windows 系统代理）
const smartFetch = (urlStr, optsObj) => {
  if (electron?.net?.fetch) {
    return electron.net.fetch(urlStr, optsObj)
  }
  return fetch(urlStr, optsObj)
}

export const APP_TYPE = "intercom"

// 预置 sherpa-onnx 本地神经语音模型清单（均为官方 tts-models 发布包）
export const SHERPA_MODEL_CATALOG = [
  {
    id: "kokoro-int8-multi-lang-v1_0",
    name: "Kokoro 多语种 int8（53 音色，含中文男/女声）",
    type: "kokoro",
    sizeDesc: "约 132 MB",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-multi-lang-v1_0.tar.bz2",
    dirName: "kokoro-int8-multi-lang-v1_0",
    defaultSid: 51,
    maxSid: 52,
    note: "中英双语，中文男声 49-52（51 云夏偏少年），中文女声 45-48",
    speakers: [
      { sid: 51, label: "51 · 中文男声 · 云夏（少年/正太）" },
      { sid: 50, label: "50 · 中文男声 · 云希（青年/少年）" },
      { sid: 49, label: "49 · 中文男声 · 云健（男声）" },
      { sid: 52, label: "52 · 中文男声 · 云扬（播音男声）" },
      { sid: 47, label: "47 · 中文女声 · 晓晓（温柔女声）" },
      { sid: 48, label: "48 · 中文女声 · 晓伊（活泼女声）" },
      { sid: 45, label: "45 · 中文女声 · 小贝（女声）" },
      { sid: 46, label: "46 · 中文女声 · 小妮（女声）" }
    ]
  },
  {
    id: "vits-zh-hf-fanchen-C",
    name: "VITS 凡尘中文多说话人（187 音色）",
    type: "vits",
    sizeDesc: "约 120 MB",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-zh-hf-fanchen-C.tar.bz2",
    dirName: "vits-zh-hf-fanchen-C",
    defaultSid: 32,
    maxSid: 186,
    note: "纯中文 187 说话人（推荐默认 32 号音色，也可用下拉预设或 +/- 快速切换）",
    speakers: [
      { sid: 32, label: "32 · 推荐默认音色 #32" },
      { sid: 14, label: "14 · 官方示例音色 #14" },
      { sid: 88, label: "88 · 官方示例音色 #88" },
      { sid: 102, label: "102 · 官方示例音色 #102" },
      { sid: 0, label: "0 · 默认编号 #0" }
    ]
  },
  {
    id: "vits-melo-tts-zh_en",
    name: "MeloTTS 中英混读轻量版",
    type: "vits",
    sizeDesc: "约 165 MB",
    url: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-melo-tts-zh_en.tar.bz2",
    dirName: "vits-melo-tts-zh_en",
    defaultSid: 0,
    maxSid: 0,
    note: "中英文自然混读，单说话人轻量版",
    speakers: [
      { sid: 0, label: "0 · 默认中英混读音色（单说话人）" }
    ]
  }
]

// 预置云端正规大厂服务模板
export const CLOUD_PRESETS = {
  openaiCompat: {
    name: "OpenAI 兼容接口 (/v1/audio/speech)",
    endpoint: "https://api.openai.com/v1/audio/speech",
    model: "tts-1",
    voice: "alloy",
    format: "mp3"
  },
  aliyunQwen: {
    name: "阿里云百炼 (Qwen-TTS / CosyVoice 兼容端点)",
    endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1/audio/speech",
    model: "cosyvoice-v2",
    voice: "longxiaochun",
    format: "mp3"
  },
  minimax: {
    name: "MiniMax 海螺语音 (T2A)",
    endpoint: "https://api.minimax.chat/v1/t2a_v2",
    model: "speech-02-hd",
    voice: "male-qn-qingse",
    format: "mp3"
  }
}

export const getDefaultConfig = () => ({
  engine: "sherpaOnnx",
  muted: false,
  volume: 1,
  speed: 1.0,
  typewriterMinMs: 25,
  typewriterMaxMs: 95,
  bubbleTail: "bottom-left",
  showHistory: false,
  githubMirrorPrefix: "",
  sherpa: {
    modelId: "kokoro-int8-multi-lang-v1_0",
    sid: 51,
    numThreads: 2
  },
  gptSovits: {
    endpoint: "http://localhost:9880/tts",
    refAudioPath: "",
    promptText: "",
    promptLang: "zh",
    textLang: "zh",
    mediaType: "wav"
  },
  cloudApi: {
    preset: "openaiCompat",
    endpoint: CLOUD_PRESETS.openaiCompat.endpoint,
    token: "",
    model: CLOUD_PRESETS.openaiCompat.model,
    voice: CLOUD_PRESETS.openaiCompat.voice,
    format: "mp3"
  }
})

export const getIntercomDirs = () => ({
  rootDirStr: tempPath.getAppDataDir(APP_TYPE),
  binDirStr: tempPath.getAppDataDir(APP_TYPE, "bin"),
  modelsDirStr: tempPath.getAppDataDir(APP_TYPE, "models"),
  cacheDirStr: tempPath.getAppDataDir(APP_TYPE, "cache")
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

export const findSherpaBinary = () => {
  const { binDirStr } = getIntercomDirs()
  const targetNameArr = process.platform === "win32"
    ? ["sherpa-onnx-offline-tts.exe"]
    : ["sherpa-onnx-offline-tts"]
  return findFileRecursive(binDirStr, targetNameArr, 4)
}

export const inspectModelDir = (modelItemObj) => {
  const { modelsDirStr } = getIntercomDirs()
  const modelDirStr = pathLib.join(modelsDirStr, modelItemObj.dirName)
  if (!fs.existsSync(modelDirStr)) {
    return {
      installed: false,
      modelDirStr
    }
  }
  const fileArr = fs.readdirSync(modelDirStr)
  const onnxCandidateArr = fileArr.filter((nameStr) => nameStr.endsWith(".onnx")).sort()
  const onnxFileStr = onnxCandidateArr.find((nameStr) => !nameStr.includes(".int8.")) || onnxCandidateArr[0] || ""
  if (!onnxFileStr) {
    return {
      installed: false,
      modelDirStr
    }
  }
  const lexiconPathArr = fileArr
    .filter((nameStr) => nameStr.startsWith("lexicon") && nameStr.endsWith(".txt"))
    .sort()
    .map((nameStr) => pathLib.join(modelDirStr, nameStr))
  return {
    installed: true,
    modelDirStr,
    onnxPathStr: pathLib.join(modelDirStr, onnxFileStr),
    tokensPathStr: fs.existsSync(pathLib.join(modelDirStr, "tokens.txt"))
      ? pathLib.join(modelDirStr, "tokens.txt")
      : "",
    lexiconPathArr,
    voicesPathStr: fs.existsSync(pathLib.join(modelDirStr, "voices.bin"))
      ? pathLib.join(modelDirStr, "voices.bin")
      : "",
    dataDirStr: fs.existsSync(pathLib.join(modelDirStr, "espeak-ng-data"))
      ? pathLib.join(modelDirStr, "espeak-ng-data")
      : "",
    dictDirStr: fs.existsSync(pathLib.join(modelDirStr, "dict"))
      ? pathLib.join(modelDirStr, "dict")
      : "",
    ruleFstArr: fileArr
      .filter((nameStr) => nameStr.endsWith(".fst"))
      .map((nameStr) => pathLib.join(modelDirStr, nameStr))
  }
}

export const getInstallStatus = () => {
  const dirsObj = getIntercomDirs()
  const binaryPathStr = findSherpaBinary()
  const modelsArr = SHERPA_MODEL_CATALOG.map((itemObj) => {
    const inspectObj = inspectModelDir(itemObj)
    return {
      ...itemObj,
      installed: inspectObj.installed,
      modelDirStr: inspectObj.modelDirStr
    }
  })
  return {
    platform: process.platform,
    arch: process.arch,
    rootDirStr: dirsObj.rootDirStr,
    binaryInstalled: Boolean(binaryPathStr),
    binaryPathStr,
    models: modelsArr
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

const getFallbackSherpaAsset = () => {
  const tagStr = "v2.0.3"
  let nameStr = ""
  if (process.platform === "darwin") {
    const macArchStr = process.arch === "arm64" ? "arm64" : "x64"
    nameStr = `sherpa-onnx-${tagStr}-osx-${macArchStr}-static.tar.bz2`
  } else if (process.platform === "win32") {
    nameStr = `sherpa-onnx-${tagStr}-win-x64-shared-MT-Release.tar.bz2`
  } else {
    nameStr = `sherpa-onnx-${tagStr}-linux-x64-static.tar.bz2`
  }
  return {
    tagStr,
    nameStr,
    urlStr: `https://github.com/k2-fsa/sherpa-onnx/releases/download/${tagStr}/${nameStr}`
  }
}

const resolveSherpaBinaryAssetUrl = async () => {
  try {
    const res = await smartFetch("https://api.github.com/repos/k2-fsa/sherpa-onnx/releases/latest", {
      headers: {
        "User-Agent": "owo-terminal-intercom/1.0",
        "Accept": "application/vnd.github+json"
      }
    })
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }
    const releaseObj = await res.json()
    const assetArr = Array.isArray(releaseObj.assets) ? releaseObj.assets : []
    // 排除仅含库文件 (-lib/-jni) 及不含 TTS (-no-tts) 的包，确保包含 bin/sherpa-onnx-offline-tts
    const isCliArchive = (nameStr) => nameStr.endsWith(".tar.bz2")
      && !nameStr.includes("-no-tts")
      && !nameStr.endsWith("-lib.tar.bz2")
      && !nameStr.includes("-jni")

    let matchedAsset = null
    if (process.platform === "darwin") {
      const macArchStr = process.arch === "arm64" ? "arm64" : "x64"
      const preferArr = [
        (n) => isCliArchive(n) && n.endsWith(`-osx-${macArchStr}-static.tar.bz2`),
        (n) => isCliArchive(n) && n.endsWith(`-osx-${macArchStr}-shared.tar.bz2`),
        (n) => isCliArchive(n) && n.endsWith("-osx-universal2-static.tar.bz2"),
        (n) => isCliArchive(n) && n.endsWith("-osx-universal2-shared.tar.bz2"),
        (n) => isCliArchive(n) && n.includes(`-osx-${macArchStr}-`)
      ]
      for (const predFn of preferArr) {
        matchedAsset = assetArr.find((a) => predFn(a.name))
        if (matchedAsset) {
          break
        }
      }
    } else if (process.platform === "win32") {
      const preferArr = [
        (n) => isCliArchive(n) && n.endsWith("-win-x64-static-MT-Release.tar.bz2"),
        (n) => isCliArchive(n) && n.endsWith("-win-x64-shared-MT-Release.tar.bz2"),
        (n) => isCliArchive(n) && n.endsWith("-win-x64-static.tar.bz2"),
        (n) => isCliArchive(n) && n.endsWith("-win-x64-shared.tar.bz2")
      ]
      for (const predFn of preferArr) {
        matchedAsset = assetArr.find((a) => predFn(a.name))
        if (matchedAsset) {
          break
        }
      }
    } else {
      const preferArr = [
        (n) => isCliArchive(n) && n.endsWith("-linux-x64-static.tar.bz2"),
        (n) => isCliArchive(n) && n.endsWith("-linux-x64-shared.tar.bz2")
      ]
      for (const predFn of preferArr) {
        matchedAsset = assetArr.find((a) => predFn(a.name))
        if (matchedAsset) {
          break
        }
      }
    }

    if (matchedAsset && matchedAsset.browser_download_url) {
      return {
        tagStr: releaseObj.tag_name || "",
        nameStr: matchedAsset.name,
        urlStr: matchedAsset.browser_download_url
      }
    }
  } catch (err) {
    console.error("[Intercom] 查询 GitHub 最新版本失败，回退使用固定发行版 v2.0.3:", err)
  }
  return getFallbackSherpaAsset()
}

export const installSherpaBinary = async (mirrorPrefixStr, onProgressFn, signal) => {
  const { binDirStr, cacheDirStr } = getIntercomDirs()
  if (onProgressFn) {
    onProgressFn({
      stage: "resolving",
      percent: 5,
      message: "正在查询 sherpa-onnx 官方最新版本..."
    })
  }
  const assetObj = await resolveSherpaBinaryAssetUrl()
  const downloadUrlStr = applyMirrorPrefix(assetObj.urlStr, mirrorPrefixStr)
  const archivePathStr = pathLib.join(cacheDirStr, assetObj.nameStr)

  await downloadFileWithProgress(downloadUrlStr, archivePathStr, (progObj) => {
    if (onProgressFn) {
      onProgressFn({
        ...progObj,
        message: `正在下载 ${assetObj.nameStr} (${progObj.percent}%)`
      })
    }
  }, signal)

  if (onProgressFn) {
    onProgressFn({
      stage: "extracting",
      percent: 96,
      message: "正在解压 sherpa-onnx 引擎..."
    })
  }
  await fsP.rm(binDirStr, { recursive: true, force: true })
  await fsP.mkdir(binDirStr, { recursive: true })
  await extractTarBz2(archivePathStr, binDirStr)
  await fsP.rm(archivePathStr, { force: true })

  const binaryPathStr = findSherpaBinary()
  if (!binaryPathStr) {
    throw new Error(`解压完成（${assetObj.nameStr}）但未找到 sherpa-onnx-offline-tts 可执行文件`)
  }
  return {
    binaryPathStr,
    tagStr: assetObj.tagStr
  }
}

export const installSherpaModel = async (modelIdStr, mirrorPrefixStr, onProgressFn, signal) => {
  const modelItemObj = SHERPA_MODEL_CATALOG.find((itemObj) => itemObj.id === modelIdStr)
  if (!modelItemObj) {
    throw new Error(`未知的模型 ID: ${modelIdStr}`)
  }
  const { modelsDirStr, cacheDirStr } = getIntercomDirs()
  const downloadUrlStr = applyMirrorPrefix(modelItemObj.url, mirrorPrefixStr)
  const archivePathStr = pathLib.join(cacheDirStr, `${modelItemObj.id}.tar.bz2`)

  await downloadFileWithProgress(downloadUrlStr, archivePathStr, (progObj) => {
    if (onProgressFn) {
      onProgressFn({
        ...progObj,
        message: `正在下载模型 ${modelItemObj.name} (${progObj.percent}%)`
      })
    }
  }, signal)

  if (onProgressFn) {
    onProgressFn({
      stage: "extracting",
      percent: 96,
      message: `正在解压模型 ${modelItemObj.id}...`
    })
  }
  await extractTarBz2(archivePathStr, modelsDirStr)
  await fsP.rm(archivePathStr, { force: true })

  const inspectObj = inspectModelDir(modelItemObj)
  if (!inspectObj.installed) {
    throw new Error(`模型解压完成但未检测到 .onnx 文件: ${inspectObj.modelDirStr}`)
  }
  return inspectObj
}

const synthesizeWithSherpa = async (textStr, configObj) => {
  const binaryPathStr = findSherpaBinary()
  if (!binaryPathStr) {
    throw new Error("尚未安装本地 sherpa-onnx 语音引擎，请先点击顶部「引擎与模型」菜单一键安装")
  }
  const modelIdStr = configObj.sherpa?.modelId || SHERPA_MODEL_CATALOG[0].id
  const modelItemObj = SHERPA_MODEL_CATALOG.find((itemObj) => itemObj.id === modelIdStr) || SHERPA_MODEL_CATALOG[0]
  const inspectObj = inspectModelDir(modelItemObj)
  if (!inspectObj.installed) {
    throw new Error(`尚未下载本地语音模型 ${modelItemObj.name}，请在「引擎与模型」菜单中下载`)
  }

  const { cacheDirStr } = getIntercomDirs()
  const outWavPathStr = pathLib.join(cacheDirStr, `tts_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.wav`)
  const speedNum = Number(configObj.speed) || 1.0
  const sidNum = Math.max(0, parseInt(configObj.sherpa?.sid ?? modelItemObj.defaultSid, 10) || 0)
  const numThreadsNum = Math.max(1, parseInt(configObj.sherpa?.numThreads ?? 2, 10) || 2)

  const argArr = [
    `--sid=${sidNum}`,
    `--num-threads=${numThreadsNum}`,
    `--output-filename=${outWavPathStr}`
  ]

  if (modelItemObj.type === "kokoro") {
    argArr.push(
      `--kokoro-model=${inspectObj.onnxPathStr}`,
      `--kokoro-voices=${inspectObj.voicesPathStr}`,
      `--kokoro-tokens=${inspectObj.tokensPathStr}`,
      `--kokoro-length-scale=${(1 / Math.max(0.5, Math.min(2.0, speedNum))).toFixed(2)}`
    )
    if (inspectObj.lexiconPathArr && inspectObj.lexiconPathArr.length > 0) {
      argArr.push(`--kokoro-lexicon=${inspectObj.lexiconPathArr.join(",")}`)
    }
  } else {
    argArr.push(
      `--vits-model=${inspectObj.onnxPathStr}`,
      `--vits-tokens=${inspectObj.tokensPathStr}`,
      `--vits-length-scale=${(1 / Math.max(0.5, Math.min(2.0, speedNum))).toFixed(2)}`
    )
    if (inspectObj.lexiconPathArr && inspectObj.lexiconPathArr.length > 0) {
      argArr.push(`--vits-lexicon=${inspectObj.lexiconPathArr.join(",")}`)
    }
    if (inspectObj.dataDirStr) {
      argArr.push(`--vits-data-dir=${inspectObj.dataDirStr}`)
    }
  }

  if (inspectObj.ruleFstArr && inspectObj.ruleFstArr.length > 0) {
    argArr.push(`--tts-rule-fsts=${inspectObj.ruleFstArr.join(",")}`)
  }
  argArr.push(textStr)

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
    await execFileAsync(binaryPathStr, argArr, {
      env: envObj,
      timeout: 60000,
      maxBuffer: 4 * 1024 * 1024
    })
    const wavBuf = await fsP.readFile(outWavPathStr)
    return {
      mimeType: "audio/wav",
      audioBase64: wavBuf.toString("base64")
    }
  } catch (execErr) {
    const stderrLinesArr = String(execErr?.stderr || "")
      .split("\n")
      .map((lineStr) => lineStr.trim())
      .filter((lineStr) => lineStr && !lineStr.includes("parse-options.cc"))
    const detailMsgStr = stderrLinesArr.slice(-12).join("\n") || String(execErr?.stdout || "").trim() || execErr.message
    console.error("[Intercom] sherpa-onnx-offline-tts 执行失败:", {
      modelId: modelItemObj.id,
      args: argArr,
      stderr: execErr?.stderr || "",
      stdout: execErr?.stdout || "",
      message: execErr?.message || ""
    })
    throw new Error(`本地语音合成失败：${detailMsgStr}`)
  } finally {
    await fsP.rm(outWavPathStr, { force: true }).catch(() => {})
  }
}

const synthesizeWithGptSovits = async (textStr, configObj) => {
  const gsvObj = configObj.gptSovits || {}
  const endpointStr = String(gsvObj.endpoint || "").trim()
  if (!endpointStr) {
    throw new Error("请先在语音配置中填写本地 GPT-SoVITS 接口地址")
  }
  const payloadObj = {
    text: textStr,
    text_lang: gsvObj.textLang || "zh",
    ref_audio_path: gsvObj.refAudioPath || "",
    prompt_text: gsvObj.promptText || "",
    prompt_lang: gsvObj.promptLang || "zh",
    media_type: gsvObj.mediaType || "wav",
    speed_factor: Number(configObj.speed) || 1.0
  }
  const res = await smartFetch(endpointStr, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payloadObj)
  })
  if (!res.ok) {
    const errTextStr = await res.text().catch(() => "")
    throw new Error(`GPT-SoVITS 接口错误 (HTTP ${res.status}): ${errTextStr.slice(0, 200)}`)
  }
  const arrBuf = await res.arrayBuffer()
  const mimeTypeStr = res.headers.get("content-type") || "audio/wav"
  return {
    mimeType: mimeTypeStr.split(";")[0].trim(),
    audioBase64: Buffer.from(arrBuf).toString("base64")
  }
}

const synthesizeWithCloudApi = async (textStr, configObj) => {
  const cloudObj = configObj.cloudApi || {}
  const endpointStr = String(cloudObj.endpoint || "").trim()
  const tokenStr = String(cloudObj.token || "").trim()
  if (!endpointStr) {
    throw new Error("请先在语音配置中填写云端语音服务地址")
  }
  if (!tokenStr) {
    throw new Error("请先在语音配置中填写云端语音服务凭证")
  }

  const reqHeadersObj = {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${tokenStr}`
  }

  if (cloudObj.preset === "minimax") {
    const res = await smartFetch(endpointStr, {
      method: "POST",
      headers: reqHeadersObj,
      body: JSON.stringify({
        model: cloudObj.model || "speech-02-hd",
        text: textStr,
        stream: false,
        voice_setting: {
          voice_id: cloudObj.voice || "male-qn-qingse",
          speed: Number(configObj.speed) || 1.0,
          vol: Number(configObj.volume) || 1.0
        },
        audio_setting: {
          format: cloudObj.format || "mp3"
        }
      })
    })
    if (!res.ok) {
      const errTextStr = await res.text().catch(() => "")
      throw new Error(`MiniMax 语音接口错误 (HTTP ${res.status}): ${errTextStr.slice(0, 200)}`)
    }
    const jsonObj = await res.json()
    const hexAudioStr = jsonObj?.data?.audio || ""
    if (!hexAudioStr) {
      throw new Error(`MiniMax 未返回音频数据: ${jsonObj?.base_resp?.status_msg || "未知错误"}`)
    }
    return {
      mimeType: `audio/${cloudObj.format || "mp3"}`,
      audioBase64: Buffer.from(hexAudioStr, "hex").toString("base64")
    }
  }

  const res = await smartFetch(endpointStr, {
    method: "POST",
    headers: reqHeadersObj,
    body: JSON.stringify({
      model: cloudObj.model || "tts-1",
      input: textStr,
      voice: cloudObj.voice || "alloy",
      speed: Number(configObj.speed) || 1.0,
      response_format: cloudObj.format || "mp3"
    })
  })
  if (!res.ok) {
    const errTextStr = await res.text().catch(() => "")
    throw new Error(`云端语音接口错误 (HTTP ${res.status}): ${errTextStr.slice(0, 200)}`)
  }
  const arrBuf = await res.arrayBuffer()
  const contentTypeStr = res.headers.get("content-type") || `audio/${cloudObj.format || "mp3"}`
  return {
    mimeType: contentTypeStr.split(";")[0].trim(),
    audioBase64: Buffer.from(arrBuf).toString("base64")
  }
}

export const synthesizeSpeech = async (textStr, configObj) => {
  const cleanTextStr = String(textStr || "").trim()
  if (!cleanTextStr) {
    throw new Error("播报文本不能为空")
  }
  if (configObj.muted || configObj.engine === "silent") {
    return {
      mimeType: "",
      audioBase64: "",
      silent: true
    }
  }
  if (configObj.engine === "sherpaOnnx") {
    return await synthesizeWithSherpa(cleanTextStr, configObj)
  }
  if (configObj.engine === "gptSovits") {
    return await synthesizeWithGptSovits(cleanTextStr, configObj)
  }
  if (configObj.engine === "cloudApi") {
    return await synthesizeWithCloudApi(cleanTextStr, configObj)
  }
  throw new Error(`不支持的语音引擎类型: ${configObj.engine}`)
}
