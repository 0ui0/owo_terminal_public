import { renderDownloadRingButton } from "./DownloadManagerModal.js"

// 对讲机统一设置面板（参考 pureOwOUI 样式，包含「语音播报」「语音监听」「引擎与模型」三页）
export default () => {
  let activeTabStr = "voice" // voice | listen | install
  let draftObj = null
  let mirrorPrefixStr = ""
  let testTextStr = "哼，才不是专门为了测试才说话的呢！"
  let focusedFieldStr = ""
  let isSavingBool = false
  let isTestingBool = false
  let isApplyingPresetBool = false
  let ttsExpandedBool = true
  let sttExpandedBool = true
  let storageExpandedBool = false
  let voiceAdvExpandedBool = false
  let listenAdvExpandedBool = false

  return {
    oninit(vnode) {
      const {
        m,
        Notice,
        settingData,
        intercomAppId: appId,
        onSaved,
        noticeConfig
      } = vnode.attrs
      const stateObj = vnode.attrs.getState ? vnode.attrs.getState() : {}
      const srcObj = stateObj.config || vnode.attrs.config || {}
      draftObj = JSON.parse(JSON.stringify(srcObj))
      if (!draftObj.sttSherpa || typeof draftObj.sttSherpa !== "object") {
        draftObj.sttSherpa = {
          modelId: "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17",
          numThreads: 2,
          language: "auto",
          useItn: true
        }
      }
      if (!draftObj.sttCloudApi || typeof draftObj.sttCloudApi !== "object") {
        draftObj.sttCloudApi = {
          preset: "openaiCompat",
          endpoint: "https://api.openai.com/v1/audio/transcriptions",
          token: "",
          model: "whisper-1",
          language: "zh"
        }
      }
      mirrorPrefixStr = draftObj.githubMirrorPrefix || ""
      const initStatusObj = stateObj.installStatus || {}
      ttsExpandedBool = !(Array.isArray(initStatusObj.models) && initStatusObj.models.some((item) => item.installed))
      sttExpandedBool = !(Array.isArray(initStatusObj.sttModels) && initStatusObj.sttModels.some((item) => item.installed))
      if (vnode.attrs.initialTab === "install" || vnode.attrs.initialTab === "listen") {
        activeTabStr = vnode.attrs.initialTab
      }

      if (noticeConfig) {
        noticeConfig.confirm = async (dom, closeTabFn) => {
          if (isSavingBool) {
            return true
          }
          isSavingBool = true
          m.redraw()
          try {
            const resObj = await settingData.fnCall("appDispatch", [appId, "saveConfig", draftObj])
            if (resObj?.ok) {
              if (onSaved) {
                onSaved(resObj.data)
              }
              closeTabFn()
              return
            }
            Notice.launch({
              msg: resObj?.msg || "保存配置失败"
            })
            return true
          } catch (err) {
            console.error("[IntercomConfig] 保存配置失败:", err)
            Notice.launch({
              msg: `保存失败: ${err.message}`
            })
            return true
          } finally {
            isSavingBool = false
            m.redraw()
          }
        }
      }
    },

    view(vnode) {
      const {
        m,
        Notice,
        iconPark,
        getColor,
        getSize,
        trs,
        settingData,
        intercomAppId: appId,
        getState,
        onSaved,
        openDownloadManager
      } = vnode.attrs

      const t = (keyStr, dictObj) => (typeof trs === "function" ? trs(keyStr, dictObj) : (dictObj?.cn || keyStr))
      const stateObj = getState ? (getState() || {}) : {}
      const statusObj = stateObj.installStatus || {}
      const dmObj = stateObj.downloadManager || {
        activeCount: 0,
        overallPercent: 0,
        hasRunning: false,
        hasError: false,
        tasks: []
      }
      const dmTasksArr = Array.isArray(dmObj.tasks) ? dmObj.tasks : []
      const findActiveTask = (kindStr, targetIdStr) => dmTasksArr.find(
        (item) => item.kind === kindStr && item.targetId === targetIdStr && (item.status === "queued" || item.status === "running")
      )
      const presetObj = stateObj.defaultPreset || {
        ttsModelId: "vits-zh-hf-fanchen-C",
        ttsSid: 32,
        sttModelId: "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17",
        vadModelId: "silero_vad"
      }
      const modelCatalog = stateObj.modelCatalog || []
      const cloudPresets = stateObj.cloudPresets || {}
      const sttModelCatalog = stateObj.sttModelCatalog || []
      const sttCloudPresets = stateObj.sttCloudPresets || {}
      const modelsArr = Array.isArray(statusObj.models) ? statusObj.models : []
      const sttModelsArr = Array.isArray(statusObj.sttModels) ? statusObj.sttModels : []
      const engineStr = draftObj.engine || "sherpaOnnx"
      const listenModeStr = draftObj.listenMode || "realtime"
      const sttEngineStr = draftObj.sttEngine || "sherpaOnnx"
      const selectedModelObj = modelCatalog.find((item) => item.id === draftObj.sherpa?.modelId) || modelCatalog[0]
      const selectedModelInstalledBool = modelsArr.find((item) => item.id === draftObj.sherpa?.modelId)?.installed === true
      const selectedSttModelInstalledBool = sttModelsArr.find((item) => item.id === draftObj.sttSherpa?.modelId)?.installed === true

      // 原子样式辅助：分段圆角
      const resolveRadius = (radiusStr) => {
        if (radiusStr === "none") {
          return "0"
        }
        if (radiusStr === "left") {
          return `${getSize(8)}rem 0 0 ${getSize(8)}rem`
        }
        if (radiusStr === "right") {
          return `0 ${getSize(8)}rem ${getSize(8)}rem 0`
        }
        return `${getSize(8)}rem`
      }

      // 原子样式：按钮（对齐 pureOwOUI Button 比例与按压反馈）
      const renderButton = ({
        label,
        color = "gray_1",
        size = "medium",
        radius = "full",
        disabled = false,
        flex = null,
        onclick
      }) => {
        const padObj = size === "small"
          ? { b: 1, i: 2.5 }
          : size === "large"
            ? { b: 2, i: 4 }
            : { b: 1.5, i: 3 }
        return m(
          "button",
          {
            type: "button",
            disabled,
            onclick: disabled ? null : onclick,
            onpointerdown: (e) => {
              if (!disabled) {
                e.currentTarget.style.opacity = "0.82"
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
            onpointercancel: (e) => {
              if (!disabled) {
                e.currentTarget.style.opacity = "1"
              }
            },
            style: {
              fontSize: `${getSize(3.5)}rem`,
              lineHeight: 1.3,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: `${getSize(1)}rem`,
              flex: flex !== null ? flex : "0 0 auto",
              margin: 0,
              padding: `${getSize(padObj.b)}rem ${getSize(padObj.i)}rem`,
              border: `${getSize(0.25)}rem solid transparent`,
              borderRadius: resolveRadius(radius),
              background: getColor(color).back,
              color: getColor(color).front,
              cursor: disabled ? "not-allowed" : "pointer",
              opacity: disabled ? 0.48 : 1,
              userSelect: "none",
              whiteSpace: "nowrap",
              transition: "opacity 0.15s ease"
            }
          },
          label
        )
      }

      // 原子样式：微标签（对齐 pureOwOUI Tag small 比例）
      const renderBadge = (textStr, colorStr = "gray_1") => m(
        "span",
        {
          style: {
            fontSize: `${getSize(3)}rem`,
            lineHeight: 1.3,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            padding: `${getSize(0.5)}rem ${getSize(2)}rem`,
            borderRadius: `${getSize(8)}rem`,
            background: getColor(colorStr).back,
            color: getColor(colorStr).front,
            whiteSpace: "nowrap",
            userSelect: "none"
          }
        },
        textStr
      )

      // 原子样式：表单项（对齐 pureOwOUI FormItem 间距）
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

      // 原子样式：输入框（对齐 pureOwOUI Input 3.5rem 字号 + 聚焦态描边）
      const renderInput = ({
        fieldKey,
        value = "",
        placeholder = "",
        type = "text",
        radius = "full",
        align = "left",
        color = "gray_1",
        oninput
      }) => {
        const isFocusedBool = focusedFieldStr === fieldKey
        return m(
          "",
          {
            style: {
              fontSize: `${getSize(3.5)}rem`,
              lineHeight: 1.3,
              display: "flex",
              alignItems: "center",
              padding: `${getSize(1.5)}rem ${getSize(3)}rem`,
              borderRadius: resolveRadius(radius),
              border: `${getSize(0.25)}rem solid ${isFocusedBool ? getColor("main").back : "transparent"}`,
              background: getColor(color).back,
              color: getColor(color).front,
              boxShadow: isFocusedBool ? `0 0 0 ${getSize(0.5)}rem rgba(37, 99, 235, 0.18)` : "none",
              transition: "border-color 0.15s ease, box-shadow 0.15s ease"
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

      // 原子样式：下拉框（与 Input 统一高度、字号与圆角）
      const renderSelect = ({ fieldKey, value, optionsArr, color = "gray_1", onchange }) => {
        const isFocusedBool = focusedFieldStr === fieldKey
        return m(
          "",
          {
            style: {
              fontSize: `${getSize(3.5)}rem`,
              lineHeight: 1.3,
              display: "flex",
              alignItems: "center",
              padding: `${getSize(1.5)}rem ${getSize(3)}rem`,
              borderRadius: `${getSize(8)}rem`,
              border: `${getSize(0.25)}rem solid ${isFocusedBool ? getColor("main").back : "transparent"}`,
              background: getColor(color).back,
              color: getColor(color).front,
              boxShadow: isFocusedBool ? `0 0 0 ${getSize(0.5)}rem rgba(37, 99, 235, 0.18)` : "none"
            }
          },
          m(
            "select",
            {
              value,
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
              onchange: (e) => {
                onchange(e.target.value)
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
                cursor: "pointer"
              }
            },
            optionsArr.map((optObj) => m(
              "option",
              {
                value: optObj.value
              },
              optObj.label
            ))
          )
        )
      }

      // 原子样式：指针捕获胶囊滑块（对齐 pureOwOUI Slider）
      const renderSlider = ({ value, min, max, step, onChange }) => {
        const ratioNum = max === min ? 0 : Math.min(1, Math.max(0, (value - min) / (max - min)))
        const applyVal = (clientXNum, rectObj) => {
          const nextRatioNum = Math.min(1, Math.max(0, (clientXNum - rectObj.left) / rectObj.width))
          const rawValNum = min + nextRatioNum * (max - min)
          const steppedNum = Math.round(rawValNum / step) * step
          onChange(Number(Math.min(max, Math.max(min, steppedNum)).toFixed(2)))
          m.redraw()
        }
        return m(
          "",
          {
            role: "slider",
            "aria-valuenow": value,
            style: {
              position: "relative",
              display: "flex",
              alignItems: "center",
              width: "100%",
              height: `${getSize(6)}rem`,
              cursor: "pointer",
              touchAction: "none",
              userSelect: "none"
            },
            onpointerdown: (event) => {
              const trackEl = event.currentTarget
              trackEl.setPointerCapture(event.pointerId)
              applyVal(event.clientX, trackEl.getBoundingClientRect())
              const onMove = (moveEvt) => applyVal(moveEvt.clientX, trackEl.getBoundingClientRect())
              const onUp = (upEvt) => {
                try {
                  trackEl.releasePointerCapture(upEvt.pointerId)
                } catch (err) {
                  console.error("[IntercomSlider] releasePointerCapture 失败:", err)
                }
                document.removeEventListener("pointermove", onMove)
                document.removeEventListener("pointerup", onUp)
              }
              document.addEventListener("pointermove", onMove)
              document.addEventListener("pointerup", onUp)
            }
          },
          [
            m(
              "",
              {
                style: {
                  position: "absolute",
                  left: 0,
                  right: 0,
                  height: `${getSize(1.5)}rem`,
                  borderRadius: `${getSize(8)}rem`,
                  background: getColor("gray_1").back
                }
              }
            ),
            m(
              "",
              {
                style: {
                  position: "absolute",
                  left: 0,
                  width: `${ratioNum * 100}%`,
                  height: `${getSize(1.5)}rem`,
                  borderRadius: `${getSize(8)}rem`,
                  background: getColor("main").back
                }
              }
            ),
            m(
              "",
              {
                style: {
                  position: "absolute",
                  left: `${ratioNum * 100}%`,
                  width: `${getSize(4.5)}rem`,
                  height: `${getSize(4.5)}rem`,
                  borderRadius: "50%",
                  background: getColor("main").back,
                  boxShadow: `0 ${getSize(0.5)}rem ${getSize(2)}rem rgba(0, 0, 0, 0.22)`,
                  transform: "translate(-50%, 0)"
                }
              }
            )
          ]
        )
      }

      // 原子样式：分段胶囊切换组（对齐机器人设置中心 gray_4 纯白槽位 + main 选中态）
      const renderSegmented = (itemsArr, activeKeyStr, onSelectFn, trackColorStr = "gray_4") => m(
        "",
        {
          style: {
            display: "flex",
            alignItems: "center",
            width: "100%",
            gap: `${getSize(1)}rem`,
            padding: `${getSize(1)}rem`,
            boxSizing: "border-box",
            borderRadius: `${getSize(8)}rem`,
            background: getColor(trackColorStr).back
          }
        },
        itemsArr.map(([keyStr, labelStr]) => {
          const isActiveBool = activeKeyStr === keyStr
          return renderButton({
            label: labelStr,
            color: isActiveBool ? "main" : trackColorStr,
            size: "small",
            radius: "full",
            flex: 1,
            onclick: () => {
              onSelectFn(keyStr)
              m.redraw()
            }
          })
        })
      )

      // 原子样式：Surface 卡片容器（对齐机器人设置中心 GroupCard 纯白 gray_4 卡片）
      const renderCard = (childrenArr, paddingNum = 3) => m(
        "",
        {
          style: {
            display: "flex",
            flexDirection: "column",
            gap: `${getSize(2.5)}rem`,
            padding: `${getSize(paddingNum)}rem`,
            borderRadius: `${getSize(8)}rem`,
            background: getColor("gray_4").back,
            color: getColor("gray_4").front
          }
        },
        childrenArr
      )

      // 原子样式：小箭头指示器（用于折叠/展开指示）
      const renderChevronArrow = (expandedBool) => m(
        "svg",
        {
          viewBox: "0 0 16 16",
          style: {
            width: `${getSize(3.2)}rem`,
            height: `${getSize(3.2)}rem`,
            flexShrink: 0,
            transform: expandedBool ? "rotate(90deg)" : "rotate(0deg)",
            transition: "transform 0.18s ease"
          }
        },
        m("path", {
          d: "M 5.5 3.5 L 10.5 8 L 5.5 12.5",
          fill: "none",
          stroke: "currentColor",
          "stroke-width": 1.8,
          "stroke-linecap": "round",
          "stroke-linejoin": "round"
        })
      )

      // 原子样式：胶囊开关行（参考 pureOwOUI Switch）
      const renderSwitchRow = ({ label, hint = "", checked, onChange }) => m(
        "",
        {
          onclick: () => {
            onChange(!checked)
            m.redraw()
          },
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: `${getSize(2)}rem`,
            cursor: "pointer",
            userSelect: "none"
          }
        },
        [
          m(
            "",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: `${getSize(0.4)}rem`,
                minWidth: 0,
                flex: 1
              }
            },
            [
              m(
                "",
                {
                  style: {
                    fontSize: `${getSize(3.3)}rem`,
                    lineHeight: 1.3
                  }
                },
                label
              ),
              hint
                ? m(
                    "",
                    {
                      style: {
                        fontSize: `${getSize(2.8)}rem`,
                        lineHeight: 1.35,
                        opacity: 0.56
                      }
                    },
                    hint
                  )
                : null
            ]
          ),
          m(
            "",
            {
              role: "switch",
              "aria-checked": Boolean(checked),
              style: {
                position: "relative",
                width: `${getSize(9)}rem`,
                height: `${getSize(5)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: checked ? getColor("main").back : getColor("gray_1").back,
                flexShrink: 0,
                transition: "background 0.18s ease"
              }
            },
            m(
              "",
              {
                style: {
                  position: "absolute",
                  top: `${getSize(0.6)}rem`,
                  left: checked ? `${getSize(4.6)}rem` : `${getSize(0.6)}rem`,
                  width: `${getSize(3.8)}rem`,
                  height: `${getSize(3.8)}rem`,
                  borderRadius: "50%",
                  background: getColor("gray_4").back,
                  boxShadow: `0 ${getSize(0.3)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.2)`,
                  transition: "left 0.18s ease"
                }
              }
            )
          )
        ]
      )

      // 原子样式：可折叠高级参数卡片
      const renderCollapsibleCard = ({ title, subtitle = "", expanded, onToggle, children }) => renderCard([
        m(
          "",
          {
            onclick: () => {
              onToggle()
              m.redraw()
            },
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: `${getSize(2)}rem`,
              cursor: "pointer",
              userSelect: "none"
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
                m(
                  "span",
                  {
                    style: {
                      fontSize: `${getSize(3.3)}rem`
                    }
                  },
                  title
                ),
                subtitle
                  ? m(
                      "span",
                      {
                        style: {
                          fontSize: `${getSize(2.8)}rem`,
                          opacity: 0.56
                        }
                      },
                      subtitle
                    )
                  : null
              ]
            ),
            renderChevronArrow(expanded)
          ]
        ),
        ...(expanded ? children : [])
      ])

      const renderVoiceTab = () => [
        // 1. 引擎选择（四段式胶囊）
        renderFormItem(
          t("对讲机/配置/语音引擎", { cn: "语音合成引擎（配置随当前存档保存）", en: "TTS Engine (Saved per archive)" }),
          renderSegmented(
            [
              ["sherpaOnnx", t("对讲机/引擎/本地Sherpa短", { cn: "本地离线", en: "Local" })],
              ["gptSovits", "GPT-SoVITS"],
              ["cloudApi", t("对讲机/引擎/云端短", { cn: "云端 API", en: "Cloud" })],
              ["silent", t("对讲机/引擎/静音短", { cn: "仅字幕", en: "Silent" })]
            ],
            engineStr,
            (nextKeyStr) => {
              draftObj.engine = nextKeyStr
            }
          )
        ),

        // 2. 引擎专属配置卡片
        engineStr === "sherpaOnnx"
          ? renderCard([
              // 顶部状态与一键跳转安装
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
                        gap: `${getSize(1.5)}rem`,
                        flexWrap: "wrap"
                      }
                    },
                    [
                      renderBadge(
                        statusObj.binaryInstalled
                          ? t("对讲机/状态/引擎就绪", { cn: "引擎已就绪", en: "Engine Ready" })
                          : t("对讲机/状态/引擎未装", { cn: "引擎未安装", en: "Engine Missing" }),
                        statusObj.binaryInstalled ? "green_1" : "yellow_1"
                      ),
                      renderBadge(
                        selectedModelInstalledBool
                          ? t("对讲机/状态/当前模型就绪", { cn: "当前模型已下载", en: "Model Ready" })
                          : t("对讲机/状态/当前模型未下", { cn: "当前模型未下载", en: "Model Missing" }),
                        selectedModelInstalledBool ? "green_1" : "yellow_1"
                      )
                    ]
                  ),
                  renderButton({
                    label: t("对讲机/配置/管理引擎模型", { cn: "管理引擎与模型 →", en: "Manage Models →" }),
                    color: (!statusObj.binaryInstalled || !selectedModelInstalledBool) ? "yellow_1" : "gray_1",
                    size: "small",
                    onclick: () => {
                      activeTabStr = "install"
                      m.redraw()
                    }
                  })
                ]
              ),

              renderFormItem(
                t("对讲机/配置/本地模型", { cn: "本地神经语音模型", en: "Local Neural Model" }),
                renderSelect({
                  fieldKey: "sherpa_model",
                  value: draftObj.sherpa.modelId,
                  optionsArr: modelCatalog.map((item) => ({
                    value: item.id,
                    label: `${item.name} (${item.sizeDesc})`
                  })),
                  onchange: (valStr) => {
                    draftObj.sherpa.modelId = valStr
                    const nextModelObj = modelCatalog.find((item) => item.id === valStr)
                    if (nextModelObj) {
                      draftObj.sherpa.sid = nextModelObj.defaultSid
                    }
                  }
                })
              ),

              Array.isArray(selectedModelObj?.speakers) && selectedModelObj.speakers.length > 0
                ? renderFormItem(
                    t("对讲机/配置/快速选音色", { cn: "音色预设（区分男女声）", en: "Voice Preset" }),
                    renderSelect({
                      fieldKey: "sherpa_speaker",
                      value: selectedModelObj.speakers.some((s) => s.sid === Number(draftObj.sherpa.sid))
                        ? String(draftObj.sherpa.sid)
                        : "",
                      optionsArr: [
                        ...selectedModelObj.speakers.map((spObj) => ({
                          value: String(spObj.sid),
                          label: spObj.label
                        })),
                        {
                          value: "",
                          label: t("对讲机/配置/自定义编号", { cn: "自定义其他编号...", en: "Custom ID..." })
                        }
                      ],
                      onchange: (valStr) => {
                        if (valStr !== "") {
                          draftObj.sherpa.sid = parseInt(valStr, 10)
                        }
                      }
                    })
                  )
                : null,

              m(
                "",
                {
                  style: {
                    display: "grid",
                    gridTemplateColumns: "minmax(0, 1.3fr) minmax(0, 0.7fr)",
                    gap: `${getSize(2.5)}rem`
                  }
                },
                [
                  renderFormItem(
                    `${t("对讲机/配置/说话人ID", { cn: "说话人编号", en: "Speaker ID" })}${selectedModelObj ? ` (0-${selectedModelObj.maxSid})` : ""}`,
                    m(
                      "",
                      {
                        style: {
                          display: "flex",
                          alignItems: "stretch",
                          gap: 0
                        }
                      },
                      [
                        renderButton({
                          label: "−",
                          color: "gray_1",
                          size: "small",
                          radius: "left",
                          onclick: () => {
                            const maxNum = selectedModelObj?.maxSid ?? 0
                            const curNum = parseInt(draftObj.sherpa.sid ?? 0, 10) || 0
                            draftObj.sherpa.sid = curNum > 0 ? curNum - 1 : maxNum
                            m.redraw()
                          }
                        }),
                        m(
                          "",
                          {
                            style: {
                              flex: 1,
                              minWidth: 0
                            }
                          },
                          renderInput({
                            fieldKey: "sherpa_sid",
                            value: String(draftObj.sherpa.sid ?? 0),
                            placeholder: "51",
                            type: "number",
                            radius: "none",
                            align: "center",
                            oninput: (valStr) => {
                              const maxNum = selectedModelObj?.maxSid ?? 999
                              draftObj.sherpa.sid = Math.max(0, Math.min(maxNum, parseInt(valStr, 10) || 0))
                            }
                          })
                        ),
                        renderButton({
                          label: "+",
                          color: "gray_1",
                          size: "small",
                          radius: "right",
                          onclick: () => {
                            const maxNum = selectedModelObj?.maxSid ?? 0
                            const curNum = parseInt(draftObj.sherpa.sid ?? 0, 10) || 0
                            draftObj.sherpa.sid = curNum < maxNum ? curNum + 1 : 0
                            m.redraw()
                          }
                        })
                      ]
                    )
                  ),
                  renderFormItem(
                    t("对讲机/配置/CPU线程", { cn: "推理线程", en: "Threads" }),
                    renderInput({
                      fieldKey: "sherpa_threads",
                      value: String(draftObj.sherpa.numThreads ?? 2),
                      placeholder: "2",
                      type: "number",
                      align: "center",
                      oninput: (valStr) => {
                        draftObj.sherpa.numThreads = Math.max(1, Math.min(16, parseInt(valStr, 10) || 2))
                      }
                    })
                  )
                ]
              )
            ])
          : null,

        engineStr === "gptSovits"
          ? renderCard([
              renderFormItem(
                t("对讲机/配置/GSV地址", { cn: "本地 GPT-SoVITS 接口地址", en: "GPT-SoVITS Endpoint" }),
                renderInput({
                  fieldKey: "gsv_endpoint",
                  value: draftObj.gptSovits.endpoint || "",
                  placeholder: "例如 http://localhost:9880/tts",
                  oninput: (valStr) => {
                    draftObj.gptSovits.endpoint = valStr
                  }
                })
              ),
              renderFormItem(
                t("对讲机/配置/参考音频", { cn: "参考音频绝对路径 (ref_audio_path)", en: "Reference Audio Path" }),
                renderInput({
                  fieldKey: "gsv_ref",
                  value: draftObj.gptSovits.refAudioPath || "",
                  placeholder: "请输入 5-10 秒干净干声 wav 绝对路径",
                  oninput: (valStr) => {
                    draftObj.gptSovits.refAudioPath = valStr
                  }
                })
              ),
              renderFormItem(
                t("对讲机/配置/参考文本", { cn: "参考音频对应台词 (prompt_text)", en: "Reference Prompt Text" }),
                renderInput({
                  fieldKey: "gsv_prompt",
                  value: draftObj.gptSovits.promptText || "",
                  placeholder: "输入参考音频里说的话...",
                  oninput: (valStr) => {
                    draftObj.gptSovits.promptText = valStr
                  }
                })
              )
            ])
          : null,

        engineStr === "cloudApi"
          ? renderCard([
              renderFormItem(
                t("对讲机/配置/云端预设", { cn: "云端大厂预设", en: "Cloud Preset" }),
                renderSelect({
                  fieldKey: "cloud_preset",
                  value: draftObj.cloudApi.preset || "openaiCompat",
                  optionsArr: Object.entries(cloudPresets).map(([keyStr, itemObj]) => ({
                    value: keyStr,
                    label: itemObj.name
                  })),
                  onchange: (presetKeyStr) => {
                    draftObj.cloudApi.preset = presetKeyStr
                    const presetObj = cloudPresets[presetKeyStr]
                    if (presetObj) {
                      draftObj.cloudApi.endpoint = presetObj.endpoint
                      draftObj.cloudApi.model = presetObj.model
                      draftObj.cloudApi.voice = presetObj.voice
                      draftObj.cloudApi.format = presetObj.format
                    }
                  }
                })
              ),
              renderFormItem(
                t("对讲机/配置/服务地址", { cn: "服务地址 (Endpoint)", en: "Service Endpoint" }),
                renderInput({
                  fieldKey: "cloud_endpoint",
                  value: draftObj.cloudApi.endpoint || "",
                  placeholder: "请输入完整语音服务地址",
                  oninput: (valStr) => {
                    draftObj.cloudApi.endpoint = valStr
                  }
                })
              ),
              renderFormItem(
                t("对讲机/配置/服务凭证", { cn: "服务凭证 (Token)", en: "Service Token" }),
                renderInput({
                  fieldKey: "cloud_token",
                  value: draftObj.cloudApi.token || "",
                  placeholder: t("对讲机/配置/输入凭证", { cn: "请输入官方服务凭证", en: "Enter service token" }),
                  oninput: (valStr) => {
                    draftObj.cloudApi.token = valStr
                  }
                })
              ),
              m(
                "",
                {
                  style: {
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: `${getSize(2.5)}rem`
                  }
                },
                [
                  renderFormItem(
                    t("对讲机/配置/模型名", { cn: "模型名 (Model)", en: "Model" }),
                    renderInput({
                      fieldKey: "cloud_model",
                      value: draftObj.cloudApi.model || "",
                      placeholder: "cosyvoice-v2",
                      oninput: (valStr) => {
                        draftObj.cloudApi.model = valStr
                      }
                    })
                  ),
                  renderFormItem(
                    t("对讲机/配置/音色ID", { cn: "音色名 / voice_id", en: "Voice ID" }),
                    renderInput({
                      fieldKey: "cloud_voice",
                      value: draftObj.cloudApi.voice || "",
                      placeholder: "male-qn-qingse",
                      oninput: (valStr) => {
                        draftObj.cloudApi.voice = valStr
                      }
                    })
                  )
                ]
              )
            ])
          : null,

        // 3. 播报参数卡片（语速、音量、气泡尾巴）
        renderCard([
          m(
            "",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: `${getSize(3)}rem`
              }
            },
            [
              renderFormItem(
                `${t("对讲机/配置/语速", { cn: "播报语速", en: "Speed" })} · ${Number(draftObj.speed || 1).toFixed(2)}x`,
                renderSlider({
                  value: draftObj.speed ?? 1,
                  min: 0.6,
                  max: 1.6,
                  step: 0.05,
                  onChange: (valNum) => {
                    draftObj.speed = valNum
                  }
                })
              ),
              renderFormItem(
                `${t("对讲机/配置/音量", { cn: "播放音量", en: "Volume" })} · ${Math.round(Number(draftObj.volume ?? 1) * 100)}%`,
                renderSlider({
                  value: draftObj.volume ?? 1,
                  min: 0,
                  max: 1,
                  step: 0.05,
                  onChange: (valNum) => {
                    draftObj.volume = valNum
                  }
                })
              )
            ]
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
              m(
                "span",
                {
                  style: {
                    fontSize: `${getSize(3)}rem`,
                    opacity: 0.72
                  }
                },
                t("对讲机/配置/气泡朝向", { cn: "聊天气泡尾巴朝向", en: "Bubble Tail" })
              ),
              m(
                "",
                {
                  style: {
                    width: `${getSize(48)}rem`
                  }
                },
                renderSegmented(
                  [
                    ["bottom-left", t("对讲机/气泡/左下", { cn: "左下", en: "Left" })],
                    ["bottom-right", t("对讲机/气泡/右下", { cn: "右下", en: "Right" })],
                    ["none", t("对讲机/气泡/无", { cn: "无", en: "None" })]
                  ],
                  draftObj.bubbleTail || "bottom-left",
                  (valStr) => {
                    draftObj.bubbleTail = valStr
                  },
                  "gray_1"
                )
              )
            ]
          )
        ]),

        // 4. 两半胶囊试听栏（对齐 pureOwOUI Input + Button 组合）
        m(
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
              "",
              {
                style: {
                  flex: 1,
                  minWidth: 0
                }
              },
              renderInput({
                fieldKey: "test_speak",
                value: testTextStr,
                placeholder: t("对讲机/配置/试听输入", { cn: "输入一句试听台词...", en: "Enter test phrase..." }),
                radius: "left",
                color: "gray_4",
                oninput: (valStr) => {
                  testTextStr = valStr
                }
              })
            ),
            renderButton({
              label: isTestingBool
                ? t("对讲机/配置/试听中", { cn: "合成中...", en: "Speaking..." })
                : t("对讲机/配置/保存并试听", { cn: "试听", en: "Test" }),
              color: "yellow_1",
              size: "medium",
              radius: "right",
              disabled: isTestingBool,
              onclick: async () => {
                if (isTestingBool || !testTextStr.trim()) {
                  return
                }
                isTestingBool = true
                m.redraw()
                try {
                  await settingData.fnCall("appDispatch", [appId, "saveConfig", draftObj])
                  const resObj = await settingData.fnCall("appDispatch", [
                    appId,
                    "speak",
                    {
                      text: testTextStr.trim(),
                      speaker: "宅喵",
                      interrupt: true
                    }
                  ])
                  if (!resObj?.ok) {
                    Notice.launch({
                      msg: resObj?.msg || "试听失败"
                    })
                  }
                } catch (err) {
                  console.error("[IntercomConfig] 试听失败:", err)
                  Notice.launch({
                    msg: `试听异常: ${err.message}`
                  })
                } finally {
                  isTestingBool = false
                  m.redraw()
                }
              }
            })
          ]
        ),

        // 5. 可折叠高级参数卡片（按引擎动态展示有效参数）
        renderCollapsibleCard({
          title: t("对讲机/配置/播报高级参数", { cn: "高级参数", en: "Advanced Parameters" }),
          subtitle: t("对讲机/配置/播报高级提示", { cn: "格式、语种、静音与打字机速度", en: "Format, language, mute & typewriter" }),
          expanded: voiceAdvExpandedBool,
          onToggle: () => {
            voiceAdvExpandedBool = !voiceAdvExpandedBool
          },
          children: [
            engineStr === "gptSovits"
              ? m(
                  "",
                  {
                    style: {
                      display: "grid",
                      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                      gap: `${getSize(2)}rem`
                    }
                  },
                  [
                    renderFormItem(
                      t("对讲机/配置/GSV文本语种", { cn: "合成语种", en: "Text Lang" }),
                      renderSelect({
                        fieldKey: "gsv_text_lang",
                        value: draftObj.gptSovits.textLang || "zh",
                        optionsArr: [
                          { value: "zh", label: "中文 (zh)" },
                          { value: "all_zh", label: "纯中文 (all_zh)" },
                          { value: "en", label: "英文 (en)" },
                          { value: "ja", label: "日文 (ja)" },
                          { value: "auto", label: "自动 (auto)" }
                        ],
                        onchange: (valStr) => {
                          draftObj.gptSovits.textLang = valStr
                        }
                      })
                    ),
                    renderFormItem(
                      t("对讲机/配置/GSV参考语种", { cn: "参考语种", en: "Prompt Lang" }),
                      renderSelect({
                        fieldKey: "gsv_prompt_lang",
                        value: draftObj.gptSovits.promptLang || "zh",
                        optionsArr: [
                          { value: "zh", label: "中文 (zh)" },
                          { value: "all_zh", label: "纯中文 (all_zh)" },
                          { value: "en", label: "英文 (en)" },
                          { value: "ja", label: "日文 (ja)" },
                          { value: "auto", label: "自动 (auto)" }
                        ],
                        onchange: (valStr) => {
                          draftObj.gptSovits.promptLang = valStr
                        }
                      })
                    ),
                    renderFormItem(
                      t("对讲机/配置/GSV音频格式", { cn: "音频格式", en: "Media Type" }),
                      renderSelect({
                        fieldKey: "gsv_media_type",
                        value: draftObj.gptSovits.mediaType || "wav",
                        optionsArr: [
                          { value: "wav", label: "WAV" },
                          { value: "mp3", label: "MP3" },
                          { value: "ogg", label: "OGG" },
                          { value: "aac", label: "AAC" }
                        ],
                        onchange: (valStr) => {
                          draftObj.gptSovits.mediaType = valStr
                        }
                      })
                    )
                  ]
                )
              : null,
            engineStr === "cloudApi"
              ? renderFormItem(
                  t("对讲机/配置/云端音频格式", { cn: "返回音频格式 (format)", en: "Audio Format" }),
                  renderSelect({
                    fieldKey: "cloud_format",
                    value: draftObj.cloudApi.format || "mp3",
                    optionsArr: [
                      { value: "mp3", label: "MP3" },
                      { value: "wav", label: "WAV" },
                      { value: "opus", label: "OPUS" },
                      { value: "aac", label: "AAC" },
                      { value: "flac", label: "FLAC" }
                    ],
                    onchange: (valStr) => {
                      draftObj.cloudApi.format = valStr
                    }
                  })
                )
              : null,
            renderSwitchRow({
              label: t("对讲机/配置/全局静音", { cn: "静音模式（仅打字机字幕）", en: "Mute Audio (Text Only)" }),
              hint: t("对讲机/配置/静音说明", { cn: "开启后不合成音频，只以打字机字幕显示回复", en: "Skip audio synthesis and show typewriter text only" }),
              checked: Boolean(draftObj.muted),
              onChange: (nextBool) => {
                draftObj.muted = nextBool
              }
            }),
            m(
              "",
              {
                style: {
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: `${getSize(3)}rem`
                }
              },
              [
                renderFormItem(
                  `${t("对讲机/配置/打字机最短", { cn: "打字机最短间隔", en: "Typewriter Min" })} · ${Math.round(Number(draftObj.typewriterMinMs ?? 25))}ms`,
                  renderSlider({
                    value: draftObj.typewriterMinMs ?? 25,
                    min: 10,
                    max: 100,
                    step: 5,
                    onChange: (valNum) => {
                      draftObj.typewriterMinMs = valNum
                      if ((draftObj.typewriterMaxMs ?? 95) < valNum) {
                        draftObj.typewriterMaxMs = valNum
                      }
                    }
                  })
                ),
                renderFormItem(
                  `${t("对讲机/配置/打字机最长", { cn: "打字机最长间隔", en: "Typewriter Max" })} · ${Math.round(Number(draftObj.typewriterMaxMs ?? 95))}ms`,
                  renderSlider({
                    value: draftObj.typewriterMaxMs ?? 95,
                    min: 40,
                    max: 250,
                    step: 5,
                    onChange: (valNum) => {
                      draftObj.typewriterMaxMs = valNum
                      if ((draftObj.typewriterMinMs ?? 25) > valNum) {
                        draftObj.typewriterMinMs = valNum
                      }
                    }
                  })
                )
              ]
            )
          ]
        })
      ]

      const renderListenTab = () => [
        // 1. 监听模式选择（实时对讲 vs 语音输入）
        renderFormItem(
          t("对讲机/监听/工作模式", { cn: "语音监听模式（配置随当前存档保存）", en: "Listening Mode" }),
          renderSegmented(
            [
              ["realtime", t("对讲机/监听/实时对讲", { cn: "实时对讲（自动发+打断）", en: "Realtime Intercom" })],
              ["voiceInput", t("对讲机/监听/语音输入", { cn: "语音输入（仅填入输入框）", en: "Voice Input" })]
            ],
            listenModeStr,
            (nextModeStr) => {
              draftObj.listenMode = nextModeStr
            }
          ),
          listenModeStr === "realtime"
            ? t("对讲机/监听/实时说明", { cn: "说完自动发送给 AI；若对讲机正在朗读或 AI 正在回复，会先打断并停止回复后再发送。", en: "Auto-sends speech and interrupts active TTS/AI reply." })
            : t("对讲机/监听/输入说明", { cn: "相当于语音输入法，识别结果仅填入当前聊天输入框，不打断朗读与回复。", en: "Inserts recognized text into chat input box only." })
        ),

        // 2. 语音识别引擎选择
        renderFormItem(
          t("对讲机/监听/识别引擎", { cn: "语音转文字引擎 (STT)", en: "Speech-to-Text Engine" }),
          renderSegmented(
            [
              ["sherpaOnnx", t("对讲机/监听/本地离线STT", { cn: "本地离线 (sherpa-onnx)", en: "Local Offline" })],
              ["cloudApi", t("对讲机/监听/云端STT", { cn: "云端 Whisper API", en: "Cloud API" })]
            ],
            sttEngineStr,
            (nextSttStr) => {
              draftObj.sttEngine = nextSttStr
            }
          )
        ),

        // 3. 本地离线 STT 配置卡片
        sttEngineStr === "sherpaOnnx"
          ? renderCard([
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
                        gap: `${getSize(1.5)}rem`,
                        flexWrap: "wrap"
                      }
                    },
                    [
                      renderBadge(
                        statusObj.sttBinaryInstalled
                          ? t("对讲机/监听/识别引擎就绪", { cn: "识别引擎已就绪", en: "STT Binary Ready" })
                          : t("对讲机/监听/识别引擎未装", { cn: "识别引擎未安装", en: "STT Binary Missing" }),
                        statusObj.sttBinaryInstalled ? "green_1" : "yellow_1"
                      ),
                      renderBadge(
                        selectedSttModelInstalledBool
                          ? t("对讲机/监听/识别模型就绪", { cn: "识别模型已下载", en: "STT Model Ready" })
                          : t("对讲机/监听/识别模型未下", { cn: "识别模型未下载", en: "STT Model Missing" }),
                        selectedSttModelInstalledBool ? "green_1" : "yellow_1"
                      )
                    ]
                  ),
                  renderButton({
                    label: t("对讲机/监听/去下载模型", { cn: "去下载识别模型 →", en: "Download Models →" }),
                    color: (!statusObj.sttBinaryInstalled || !selectedSttModelInstalledBool) ? "yellow_1" : "gray_1",
                    size: "small",
                    onclick: () => {
                      activeTabStr = "install"
                      m.redraw()
                    }
                  })
                ]
              ),
              renderFormItem(
                t("对讲机/监听/本地识别模型", { cn: "本地语音识别模型", en: "Local ASR Model" }),
                renderSelect({
                  fieldKey: "stt_sherpa_model",
                  value: draftObj.sttSherpa.modelId,
                  optionsArr: sttModelCatalog.map((item) => ({
                    value: item.id,
                    label: `${item.name} (${item.sizeDesc})`
                  })),
                  onchange: (valStr) => {
                    draftObj.sttSherpa.modelId = valStr
                  }
                })
              ),
              m(
                "",
                {
                  style: {
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: `${getSize(2.5)}rem`
                  }
                },
                [
                  renderFormItem(
                    t("对讲机/监听/识别语言", { cn: "识别语种", en: "Language" }),
                    renderSelect({
                      fieldKey: "stt_sherpa_lang",
                      value: draftObj.sttSherpa.language || "auto",
                      optionsArr: [
                        { value: "auto", label: "自动检测 (Auto)" },
                        { value: "zh", label: "中文 (zh)" },
                        { value: "en", label: "英文 (en)" },
                        { value: "ja", label: "日文 (ja)" },
                        { value: "yue", label: "粤语 (yue)" }
                      ],
                      onchange: (valStr) => {
                        draftObj.sttSherpa.language = valStr
                      }
                    })
                  ),
                  renderFormItem(
                    t("对讲机/配置/CPU线程", { cn: "推理线程", en: "Threads" }),
                    renderInput({
                      fieldKey: "stt_sherpa_threads",
                      value: String(draftObj.sttSherpa.numThreads ?? 2),
                      placeholder: "2",
                      type: "number",
                      align: "center",
                      oninput: (valStr) => {
                        draftObj.sttSherpa.numThreads = Math.max(1, Math.min(16, parseInt(valStr, 10) || 2))
                      }
                    })
                  )
                ]
              )
            ])
          : renderCard([
              renderFormItem(
                t("对讲机/监听/云端预设", { cn: "云端识别预设", en: "Cloud STT Preset" }),
                renderSelect({
                  fieldKey: "stt_cloud_preset",
                  value: draftObj.sttCloudApi.preset || "openaiCompat",
                  optionsArr: Object.entries(sttCloudPresets).map(([keyStr, itemObj]) => ({
                    value: keyStr,
                    label: itemObj.name
                  })),
                  onchange: (presetKeyStr) => {
                    draftObj.sttCloudApi.preset = presetKeyStr
                    const presetObj = sttCloudPresets[presetKeyStr]
                    if (presetObj) {
                      draftObj.sttCloudApi.endpoint = presetObj.endpoint
                      draftObj.sttCloudApi.model = presetObj.model
                      draftObj.sttCloudApi.language = presetObj.language
                    }
                  }
                })
              ),
              renderFormItem(
                t("对讲机/配置/服务地址", { cn: "服务地址 (Endpoint)", en: "Service Endpoint" }),
                renderInput({
                  fieldKey: "stt_cloud_endpoint",
                  value: draftObj.sttCloudApi.endpoint || "",
                  placeholder: "https://api.openai.com/v1/audio/transcriptions",
                  oninput: (valStr) => {
                    draftObj.sttCloudApi.endpoint = valStr
                  }
                })
              ),
              renderFormItem(
                t("对讲机/配置/服务凭证", { cn: "服务凭证 (Token)", en: "Service Token" }),
                renderInput({
                  fieldKey: "stt_cloud_token",
                  value: draftObj.sttCloudApi.token || "",
                  placeholder: t("对讲机/配置/输入凭证", { cn: "请输入官方服务凭证", en: "Enter service token" }),
                  oninput: (valStr) => {
                    draftObj.sttCloudApi.token = valStr
                  }
                })
              ),
              m(
                "",
                {
                  style: {
                    display: "grid",
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                    gap: `${getSize(2.5)}rem`
                  }
                },
                [
                  renderFormItem(
                    t("对讲机/配置/模型名", { cn: "模型名 (Model)", en: "Model" }),
                    renderInput({
                      fieldKey: "stt_cloud_model",
                      value: draftObj.sttCloudApi.model || "",
                      placeholder: "whisper-1",
                      oninput: (valStr) => {
                        draftObj.sttCloudApi.model = valStr
                      }
                    })
                  ),
                  renderFormItem(
                    t("对讲机/监听/识别语言", { cn: "识别语种", en: "Language" }),
                    renderInput({
                      fieldKey: "stt_cloud_lang",
                      value: draftObj.sttCloudApi.language || "zh",
                      placeholder: "zh",
                      oninput: (valStr) => {
                        draftObj.sttCloudApi.language = valStr
                      }
                    })
                  )
                ]
              )
            ]),

        // 4. VAD 断句与抗杂音参数卡片
        renderCard([
          m(
            "",
            {
              style: {
                display: "grid",
                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                gap: `${getSize(3)}rem`
              }
            },
            [
              renderFormItem(
                `${t("对讲机/监听/拾音阈值", { cn: "人声触发阈值", en: "VAD Threshold" })} · ${Number(draftObj.vadThreshold ?? 0.022).toFixed(3)}`,
                renderSlider({
                  value: draftObj.vadThreshold ?? 0.022,
                  min: 0.005,
                  max: 0.08,
                  step: 0.002,
                  onChange: (valNum) => {
                    draftObj.vadThreshold = valNum
                  }
                }),
                t("对讲机/监听/阈值说明", { cn: "越高越抗环境杂音，越低越灵敏", en: "Higher ignores more noise" })
              ),
              renderFormItem(
                `${t("对讲机/监听/静音断句", { cn: "静音断句时长", en: "Silence Split" })} · ${Math.round(Number(draftObj.vadSilenceMs ?? 1600))}ms`,
                renderSlider({
                  value: draftObj.vadSilenceMs ?? 1600,
                  min: 500,
                  max: 3500,
                  step: 100,
                  onChange: (valNum) => {
                    draftObj.vadSilenceMs = valNum
                  }
                }),
                t("对讲机/监听/断句说明", { cn: "停顿超过此时长即提交识别", en: "Silence duration before sending" })
              )
            ]
          )
        ]),

        // 5. 可折叠高级参数卡片（Silero VAD 神经门限 + SenseVoice ITN + 前端采样 DSP）
        renderCollapsibleCard({
          title: t("对讲机/监听/高级参数", { cn: "高级参数", en: "Advanced Parameters" }),
          subtitle: t("对讲机/监听/高级提示", { cn: "Silero 神经 VAD、ITN 标点与麦克风处理", en: "Silero VAD, ITN & Mic DSP" }),
          expanded: listenAdvExpandedBool,
          onToggle: () => {
            listenAdvExpandedBool = !listenAdvExpandedBool
          },
          children: [
            sttEngineStr === "sherpaOnnx"
              ? m(
                  "",
                  {
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      gap: `${getSize(2.5)}rem`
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
                        m(
                          "span",
                          {
                            style: {
                              fontSize: `${getSize(3)}rem`,
                              opacity: 0.72
                            }
                          },
                          t("对讲机/监听/Silero分组", { cn: "Silero VAD 神经人声检测", en: "Silero Neural VAD" })
                        ),
                        renderBadge(
                          statusObj.vadModelInstalled
                            ? t("对讲机/状态/已启用", { cn: "已启用", en: "Active" })
                            : t("对讲机/状态/未下载", { cn: "未下载", en: "Not Installed" }),
                          statusObj.vadModelInstalled ? "green_1" : "gray_1"
                        )
                      ]
                    ),
                    m(
                      "",
                      {
                        style: {
                          display: "grid",
                          gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                          gap: `${getSize(2.5)}rem`
                        }
                      },
                      [
                        renderFormItem(
                          `${t("对讲机/监听/Silero门限", { cn: "神经人声门限", en: "Neural Threshold" })} · ${Number(draftObj.sileroVadThreshold ?? 0.65).toFixed(2)}`,
                          renderSlider({
                            value: draftObj.sileroVadThreshold ?? 0.65,
                            min: 0.3,
                            max: 0.9,
                            step: 0.05,
                            onChange: (valNum) => {
                              draftObj.sileroVadThreshold = valNum
                            }
                          }),
                          t("对讲机/监听/Silero门限说明", { cn: "越高越严格，滤掉叹气与咳嗽", en: "Higher filters coughs & sighs" })
                        ),
                        renderFormItem(
                          `${t("对讲机/监听/Silero最短人声", { cn: "最短有效人声", en: "Min Speech" })} · ${Number(draftObj.sileroVadMinSpeechSec ?? 0.35).toFixed(2)}s`,
                          renderSlider({
                            value: draftObj.sileroVadMinSpeechSec ?? 0.35,
                            min: 0.15,
                            max: 1.0,
                            step: 0.05,
                            onChange: (valNum) => {
                              draftObj.sileroVadMinSpeechSec = valNum
                            }
                          }),
                          t("对讲机/监听/Silero最短说明", { cn: "短于该时长的突发声直接丢弃", en: "Drops bursts shorter than this" })
                        )
                      ]
                    ),
                    renderFormItem(
                      `${t("对讲机/监听/Silero静音切分", { cn: "神经静音切分", en: "Neural Min Silence" })} · ${Number(draftObj.sileroVadMinSilenceSec ?? 0.35).toFixed(2)}s`,
                      renderSlider({
                        value: draftObj.sileroVadMinSilenceSec ?? 0.35,
                        min: 0.15,
                        max: 1.5,
                        step: 0.05,
                        onChange: (valNum) => {
                          draftObj.sileroVadMinSilenceSec = valNum
                        }
                      }),
                      t("对讲机/监听/Silero静音说明", { cn: "单段录音内部按此静音时长切分人声片段", en: "Splits speech segments inside each recording" })
                    ),
                    (sttModelCatalog.find((item) => item.id === draftObj.sttSherpa?.modelId)?.type || "senseVoice") === "senseVoice"
                      ? renderSwitchRow({
                          label: t("对讲机/监听/SenseVoiceITN", { cn: "自动标点与数字规整 (ITN)", en: "Auto Punctuation & ITN" }),
                          hint: t("对讲机/监听/ITN说明", { cn: "开启后自动补标点，并将口语数字转为阿拉伯数字", en: "Adds punctuation and normalizes spoken numbers" }),
                          checked: draftObj.sttSherpa?.useItn !== false,
                          onChange: (nextBool) => {
                            draftObj.sttSherpa.useItn = nextBool
                          }
                        })
                      : null
                  ]
                )
              : null,

            // 前端预检与录音时长限制
            m(
              "",
              {
                style: {
                  display: "grid",
                  gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  gap: `${getSize(2.5)}rem`,
                  paddingTop: sttEngineStr === "sherpaOnnx" ? `${getSize(2)}rem` : 0,
                  borderTop: sttEngineStr === "sherpaOnnx" ? `${getSize(0.25)}rem solid rgba(0, 0, 0, 0.08)` : "none"
                }
              },
              [
                renderFormItem(
                  `${t("对讲机/监听/前端最短时长", { cn: "前端最短说话", en: "Min Hold" })} · ${Math.round(Number(draftObj.vadMinSpeechMs ?? 320))}ms`,
                  renderSlider({
                    value: draftObj.vadMinSpeechMs ?? 320,
                    min: 100,
                    max: 1200,
                    step: 40,
                    onChange: (valNum) => {
                      draftObj.vadMinSpeechMs = valNum
                    }
                  }),
                  t("对讲机/监听/前端最短说明", { cn: "短于此时长不发送给后端", en: "Ignores bursts shorter than this" })
                ),
                renderFormItem(
                  `${t("对讲机/监听/最长单段", { cn: "单段最长录音", en: "Max Segment" })} · ${Math.round(Number(draftObj.vadMaxSegmentMs ?? 15000) / 1000)}s`,
                  renderSlider({
                    value: Math.round(Number(draftObj.vadMaxSegmentMs ?? 15000) / 1000),
                    min: 5,
                    max: 30,
                    step: 1,
                    onChange: (valNum) => {
                      draftObj.vadMaxSegmentMs = valNum * 1000
                    }
                  }),
                  t("对讲机/监听/最长单段说明", { cn: "连续说话达到上限后自动切段提交", en: "Auto-submits after max duration" })
                )
              ]
            ),

            // 浏览器麦克风底层 DSP 开关
            m(
              "",
              {
                style: {
                  display: "flex",
                  flexDirection: "column",
                  gap: `${getSize(2)}rem`,
                  paddingTop: `${getSize(2)}rem`,
                  borderTop: `${getSize(0.25)}rem solid rgba(0, 0, 0, 0.08)`
                }
              },
              [
                renderSwitchRow({
                  label: t("对讲机/监听/回声消除", { cn: "硬件回声消除 (AEC3)", en: "Echo Cancellation (AEC3)" }),
                  hint: t("对讲机/监听/回声说明", { cn: "配合 WebRTC 环回抵消 AI 播放声（重新开启监听生效）", en: "Cancels AI playback echo (re-enable listening to apply)" }),
                  checked: draftObj.micEchoCancellation !== false,
                  onChange: (nextBool) => {
                    draftObj.micEchoCancellation = nextBool
                  }
                }),
                renderSwitchRow({
                  label: t("对讲机/监听/降噪", { cn: "麦克风降噪 (NS)", en: "Noise Suppression" }),
                  checked: draftObj.micNoiseSuppression !== false,
                  onChange: (nextBool) => {
                    draftObj.micNoiseSuppression = nextBool
                  }
                }),
                renderSwitchRow({
                  label: t("对讲机/监听/自动增益", { cn: "自动增益控制 (AGC)", en: "Auto Gain Control" }),
                  hint: t("对讲机/监听/增益说明", { cn: "若环境安静时底噪被放大导致误触，可尝试关闭", en: "Try turning off if quiet room noise gets amplified" }),
                  checked: draftObj.micAutoGainControl !== false,
                  onChange: (nextBool) => {
                    draftObj.micAutoGainControl = nextBool
                  }
                })
              ]
            )
          ]
        })
      ]

      // 精简模型展示文案（避免长括号说明导致多行折行与视觉疲劳）
      const COMPACT_MODEL_META = {
        "kokoro-int8-multi-lang-v1_0": {
          title: "Kokoro 多语种",
          sub: "中英双语 · 53 音色"
        },
        "vits-zh-hf-fanchen-C": {
          title: "VITS 凡尘中文",
          sub: "纯中文 · 187 音色（推荐 32 号）"
        },
        "vits-melo-tts-zh_en": {
          title: "MeloTTS 轻量版",
          sub: "中英混读 · 单音色"
        },
        "sherpa-onnx-sense-voice-zh-en-ja-ko-yue-2024-07-17": {
          title: "SenseVoice Small",
          sub: "中英日粤韩 · 自动标点"
        },
        "sherpa-onnx-paraformer-zh-2024-03-09": {
          title: "Paraformer 中文",
          sub: "高精度普通话"
        }
      }

      const getCompactMeta = (modelObj) => COMPACT_MODEL_META[modelObj.id] || {
        title: modelObj.name,
        sub: modelObj.note
      }

      // 极简卡片外 Section Header（参考 macOS 系统设置 / Raycast，零徽章噪音）
      const renderSectionHeader = ({ title, trailing = "", expandable = false, expanded = false, onclick = null }) => m(
        "",
        {
          onclick: expandable && typeof onclick === "function" ? onclick : null,
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: `${getSize(2)}rem`,
            padding: `${getSize(0.5)}rem ${getSize(1.5)}rem 0`,
            fontSize: `${getSize(2.9)}rem`,
            opacity: 0.65,
            cursor: expandable ? "pointer" : "default",
            userSelect: "none"
          }
        },
        [
          m(
            "",
            {
              style: {
                display: "inline-flex",
                alignItems: "center",
                gap: `${getSize(0.8)}rem`
              }
            },
            [
              m("span", title),
              expandable ? renderChevronArrow(expanded) : null
            ]
          ),
          trailing
            ? m(
                "span",
                {
                  style: {
                    fontSize: `${getSize(2.7)}rem`,
                    opacity: 0.85,
                    whiteSpace: "nowrap"
                  }
                },
                trailing
              )
            : null
        ]
      )

      // 单选圆点指示器（用于 N 选 1 模型列表）
      const renderRadioDot = (isSelectedBool, installedBool) => m(
        "",
        {
          style: {
            width: `${getSize(3.6)}rem`,
            height: `${getSize(3.6)}rem`,
            borderRadius: "50%",
            border: `${getSize(0.4)}rem solid ${isSelectedBool ? getColor("main").back : "rgba(0, 0, 0, 0.22)"}`,
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            boxSizing: "border-box",
            flexShrink: 0,
            opacity: installedBool ? 1 : 0.35,
            transition: "border-color 0.15s ease"
          }
        },
        isSelectedBool
          ? m(
              "",
              {
                style: {
                  width: `${getSize(1.8)}rem`,
                  height: `${getSize(1.8)}rem`,
                  borderRadius: "50%",
                  background: getColor("main").back
                }
              }
            )
          : null
      )

      // 轻量文字操作按钮（用于「重下」「重装」等低频动作，避免满屏灰胶囊）
      const renderGhostAction = ({ label, onclick }) => m(
        "button",
        {
          type: "button",
          onclick: (e) => {
            e.stopPropagation()
            if (typeof onclick === "function") {
              onclick(e)
            }
          },
          onpointerenter: (e) => {
            e.currentTarget.style.opacity = "1"
          },
          onpointerleave: (e) => {
            e.currentTarget.style.opacity = "0.52"
          },
          style: {
            fontSize: `${getSize(3)}rem`,
            lineHeight: 1.3,
            padding: `${getSize(0.8)}rem ${getSize(1.5)}rem`,
            margin: 0,
            border: "none",
            borderRadius: `${getSize(6)}rem`,
            background: "transparent",
            color: "inherit",
            opacity: 0.52,
            cursor: "pointer",
            whiteSpace: "nowrap",
            flexShrink: 0,
            transition: "opacity 0.15s ease"
          }
        },
        label
      )

      // 统一极简列表行（支持普通组件行与 N 选 1 单选模型行）
      const renderCleanModelRow = ({
        title,
        subtitle,
        sizeDesc = "",
        installed = false,
        isRadio = false,
        isCurrent = false,
        emphasizeDownload = false,
        activeTask = null,
        onActivate = null,
        onDownload,
        reinstallLabel = "重下",
        installLabel = "下载",
        hasBorderTop = false
      }) => {
        const canClickRowBool = Boolean(isRadio && installed && !isCurrent && typeof onActivate === "function")
        const statusTextStr = installed
          ? (isCurrent ? "使用中" : "已安装")
          : (sizeDesc || "未安装")

        return m(
          "",
          {
            onclick: canClickRowBool ? onActivate : null,
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: `${getSize(2)}rem`,
              paddingTop: hasBorderTop ? `${getSize(2.2)}rem` : 0,
              borderTop: hasBorderTop ? `${getSize(0.25)}rem solid rgba(0, 0, 0, 0.06)` : "none",
              cursor: canClickRowBool ? "pointer" : "default"
            }
          },
          [
            m(
              "",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: `${getSize(2.2)}rem`,
                  flex: 1,
                  minWidth: 0
                }
              },
              [
                isRadio ? renderRadioDot(isCurrent, installed) : null,
                m(
                  "",
                  {
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      gap: `${getSize(0.4)}rem`,
                      flex: 1,
                      minWidth: 0
                    }
                  },
                  [
                    m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(3.4)}rem`,
                          lineHeight: 1.3,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap"
                        }
                      },
                      title
                    ),
                    m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(2.8)}rem`,
                          lineHeight: 1.35,
                          opacity: 0.56,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap"
                        }
                      },
                      `${subtitle} · ${statusTextStr}`
                    )
                  ]
                )
              ]
            ),
            activeTask
              ? renderButton({
                  label: activeTask.status === "running"
                    ? `${activeTask.percent || 0}%`
                    : t("对讲机/下载/排队短", { cn: "排队中", en: "Queued" }),
                  color: "blue_1",
                  size: "small",
                  onclick: (e) => {
                    e.stopPropagation()
                    if (typeof openDownloadManager === "function") {
                      openDownloadManager()
                    }
                  }
                })
              : installed
                ? renderGhostAction({
                    label: reinstallLabel,
                    onclick: onDownload
                  })
                : renderButton({
                    label: installLabel,
                    color: emphasizeDownload ? "main" : "gray_1",
                    size: "small",
                    onclick: (e) => {
                      e.stopPropagation()
                      onDownload()
                    }
                  })
          ]
        )
      }

      const renderInstallTab = () => {
        const hasAnyTtsInstalledBool = modelsArr.some((item) => item.installed)
        const hasAnySttInstalledBool = sttModelsArr.some((item) => item.installed)
        const missingPresetCountNum = [
          Boolean(statusObj.binaryInstalled),
          modelsArr.some((item) => item.id === presetObj.ttsModelId && item.installed),
          sttModelsArr.some((item) => item.id === presetObj.sttModelId && item.installed),
          Boolean(statusObj.vadModel?.installed)
        ].filter((readyBool) => !readyBool).length

        const visibleTtsModelsArr = ttsExpandedBool
          ? modelsArr
          : modelsArr.filter((item) => item.id === draftObj.sherpa?.modelId || item.installed).slice(0, 1)
        const hiddenTtsCountNum = Math.max(0, modelsArr.length - visibleTtsModelsArr.length)
        const visibleSttModelsArr = sttExpandedBool
          ? sttModelsArr
          : sttModelsArr.filter((item) => item.id === draftObj.sttSherpa?.modelId || item.installed).slice(0, 1)
        const hiddenSttCountNum = Math.max(0, sttModelsArr.length - visibleSttModelsArr.length)
        const binaryActiveTaskObj = findActiveTask("binary", "sherpa-onnx")
        const vadActiveTaskObj = statusObj.vadModel ? findActiveTask("vadModel", statusObj.vadModel.id) : null

        return [
          // 1. 极简一键配置推荐条（单行主焦点）
          renderCard([
            m(
              "",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: `${getSize(2.5)}rem`
                }
              },
              [
                m(
                  "",
                  {
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      gap: `${getSize(0.5)}rem`,
                      flex: 1,
                      minWidth: 0
                    }
                  },
                  [
                    m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(3.5)}rem`,
                          lineHeight: 1.3
                        }
                      },
                      t("对讲机/安装/一键配置标题", { cn: "一键配置推荐方案", en: "One-Click Default Setup" })
                    ),
                    m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(2.8)}rem`,
                          lineHeight: 1.4,
                          opacity: 0.6
                        }
                      },
                      missingPresetCountNum === 0
                        ? `VITS ${presetObj.ttsSid} 号 · SenseVoice · Silero VAD · 全部已就绪`
                        : `VITS ${presetObj.ttsSid} 号 · SenseVoice · Silero VAD · 将自动下载缺失的 ${missingPresetCountNum} 项`
                    )
                  ]
                ),
                renderButton({
                  label: isApplyingPresetBool
                    ? t("对讲机/安装/配置中", { cn: "配置中...", en: "Starting..." })
                    : missingPresetCountNum === 0
                      ? t("对讲机/安装/应用默认配置", { cn: "设为默认", en: "Apply" })
                      : t("对讲机/安装/一键下载配置", { cn: "一键下载", en: "Setup" }),
                  color: "main",
                  size: "small",
                  disabled: isApplyingPresetBool,
                  onclick: async () => {
                    if (isApplyingPresetBool) {
                      return
                    }
                    isApplyingPresetBool = true
                    m.redraw()
                    try {
                      const resObj = await settingData.fnCall("appDispatch", [
                        appId,
                        "applyDefaultPreset",
                        {
                          githubMirrorPrefix: mirrorPrefixStr
                        }
                      ])
                      if (resObj?.ok) {
                        if (resObj.data?.config) {
                          draftObj = JSON.parse(JSON.stringify(resObj.data.config))
                          if (onSaved) {
                            onSaved(resObj.data.config)
                          }
                        }
                        if (resObj.queuedCount > 0 && typeof openDownloadManager === "function") {
                          openDownloadManager()
                        } else if (resObj.msg) {
                          Notice.launch({ msg: resObj.msg })
                        }
                      } else {
                        Notice.launch({ msg: resObj?.msg || "一键配置失败" })
                      }
                    } catch (err) {
                      console.error("[IntercomInstall] 一键配置失败:", err)
                      Notice.launch({ msg: `一键配置异常: ${err.message}` })
                    } finally {
                      isApplyingPresetBool = false
                      m.redraw()
                    }
                  }
                })
              ]
            )
          ]),

          // 2. 分组一：基础组件（推理引擎 + 可选 Silero VAD 合并为一张清爽卡片）
          m(
            "",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: `${getSize(1.5)}rem`
              }
            },
            [
              renderSectionHeader({
                title: t("对讲机/安装/分组基础", { cn: "基础组件", en: "Core Runtime" }),
                trailing: statusObj.binaryInstalled ? "已就绪" : "缺少必装引擎"
              }),
              renderCard([
                renderCleanModelRow({
                  title: "sherpa-onnx 本地引擎",
                  subtitle: `必装 · ${statusObj.platform || ""}/${statusObj.arch || ""}`,
                  installed: Boolean(statusObj.binaryInstalled),
                  emphasizeDownload: true,
                  activeTask: binaryActiveTaskObj,
                  installLabel: t("对讲机/安装/一键安装引擎", { cn: "安装", en: "Install" }),
                  reinstallLabel: t("对讲机/安装/重新下载", { cn: "重装", en: "Reinstall" }),
                  onDownload: async () => {
                    try {
                      await settingData.fnCall("appDispatch", [
                        appId,
                        "saveConfig",
                        { githubMirrorPrefix: mirrorPrefixStr }
                      ])
                      const resObj = await settingData.fnCall("appDispatch", [
                        appId,
                        "installSherpaBinary",
                        { githubMirrorPrefix: mirrorPrefixStr }
                      ])
                      if (!resObj?.ok) {
                        Notice.launch({ msg: resObj?.msg || "引擎加入下载队列失败" })
                      }
                    } catch (err) {
                      console.error("[IntercomInstall] 下载引擎失败:", err)
                      Notice.launch({ msg: `下载引擎异常: ${err.message}` })
                    }
                  }
                }),
                statusObj.vadModel
                  ? renderCleanModelRow({
                      title: "Silero VAD 神经人声过滤",
                      subtitle: "可选 · 过滤咳嗽与敲击杂音（不装也能用）",
                      sizeDesc: statusObj.vadModel.sizeDesc,
                      installed: Boolean(statusObj.vadModel.installed),
                      emphasizeDownload: false,
                      activeTask: vadActiveTaskObj,
                      hasBorderTop: true,
                      onDownload: async () => {
                        try {
                          await settingData.fnCall("appDispatch", [
                            appId,
                            "saveConfig",
                            { githubMirrorPrefix: mirrorPrefixStr }
                          ])
                          const resObj = await settingData.fnCall("appDispatch", [
                            appId,
                            "installVadModel",
                            { githubMirrorPrefix: mirrorPrefixStr }
                          ])
                          if (!resObj?.ok) {
                            Notice.launch({ msg: resObj?.msg || "Silero VAD 加入下载队列失败" })
                          }
                        } catch (err) {
                          console.error("[IntercomInstall] 下载 Silero VAD 失败:", err)
                          Notice.launch({ msg: `下载 Silero VAD 异常: ${err.message}` })
                        }
                      }
                    })
                  : null
              ])
            ]
          ),

          // 3. 分组二：AI 说话模型（单选列表，任选 1 个，小箭头可展开/折叠）
          m(
            "",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: `${getSize(1.5)}rem`
              }
            },
            [
              renderSectionHeader({
                title: `AI 说话模型 · 任选 1 个`,
                trailing: hiddenTtsCountNum > 0
                  ? `展开其余 ${hiddenTtsCountNum} 个`
                  : (hasAnyTtsInstalledBool ? "点击已安装项可切换" : "请任选一个下载"),
                expandable: true,
                expanded: ttsExpandedBool,
                onclick: () => {
                  ttsExpandedBool = !ttsExpandedBool
                  m.redraw()
                }
              }),
              renderCard(
                visibleTtsModelsArr.map((modelObj, idxNum) => {
                  const metaObj = getCompactMeta(modelObj)
                  return renderCleanModelRow({
                    title: metaObj.title,
                    subtitle: metaObj.sub,
                    sizeDesc: modelObj.sizeDesc,
                    installed: modelObj.installed,
                    isRadio: true,
                    isCurrent: draftObj.sherpa?.modelId === modelObj.id,
                    emphasizeDownload: !hasAnyTtsInstalledBool,
                    activeTask: findActiveTask("ttsModel", modelObj.id),
                    hasBorderTop: idxNum > 0,
                    onActivate: async () => {
                      draftObj.engine = "sherpaOnnx"
                      draftObj.sherpa.modelId = modelObj.id
                      draftObj.sherpa.sid = modelObj.defaultSid
                      await settingData.fnCall("appDispatch", [
                        appId,
                        "saveConfig",
                        {
                          engine: "sherpaOnnx",
                          sherpa: {
                            modelId: modelObj.id,
                            sid: modelObj.defaultSid
                          }
                        }
                      ])
                      m.redraw()
                    },
                    onDownload: async () => {
                      try {
                        await settingData.fnCall("appDispatch", [
                          appId,
                          "saveConfig",
                          { githubMirrorPrefix: mirrorPrefixStr }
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
                          Notice.launch({ msg: resObj?.msg || "模型加入下载队列失败" })
                        }
                      } catch (err) {
                        console.error("[IntercomInstall] 下载模型失败:", err)
                        Notice.launch({ msg: `下载模型异常: ${err.message}` })
                      }
                    }
                  })
                })
              )
            ]
          ),

          // 4. 分组三：语音识别模型（单选列表，任选 1 个，小箭头可展开/折叠）
          m(
            "",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: `${getSize(1.5)}rem`
              }
            },
            [
              renderSectionHeader({
                title: `语音识别模型 · 任选 1 个`,
                trailing: hiddenSttCountNum > 0
                  ? `展开其余 ${hiddenSttCountNum} 个`
                  : (hasAnySttInstalledBool ? "点击已安装项可切换" : "请任选一个下载"),
                expandable: true,
                expanded: sttExpandedBool,
                onclick: () => {
                  sttExpandedBool = !sttExpandedBool
                  m.redraw()
                }
              }),
              renderCard(
                visibleSttModelsArr.map((modelObj, idxNum) => {
                  const metaObj = getCompactMeta(modelObj)
                  return renderCleanModelRow({
                    title: metaObj.title,
                    subtitle: metaObj.sub,
                    sizeDesc: modelObj.sizeDesc,
                    installed: modelObj.installed,
                    isRadio: true,
                    isCurrent: draftObj.sttSherpa?.modelId === modelObj.id,
                    emphasizeDownload: !hasAnySttInstalledBool,
                    activeTask: findActiveTask("sttModel", modelObj.id),
                    hasBorderTop: idxNum > 0,
                    onActivate: async () => {
                      draftObj.sttEngine = "sherpaOnnx"
                      draftObj.sttSherpa.modelId = modelObj.id
                      await settingData.fnCall("appDispatch", [
                        appId,
                        "saveConfig",
                        {
                          sttEngine: "sherpaOnnx",
                          sttSherpa: {
                            modelId: modelObj.id
                          }
                        }
                      ])
                      m.redraw()
                    },
                    onDownload: async () => {
                      try {
                        await settingData.fnCall("appDispatch", [
                          appId,
                          "saveConfig",
                          { githubMirrorPrefix: mirrorPrefixStr }
                        ])
                        const resObj = await settingData.fnCall("appDispatch", [
                          appId,
                          "installSttModel",
                          {
                            modelId: modelObj.id,
                            githubMirrorPrefix: mirrorPrefixStr
                          }
                        ])
                        if (!resObj?.ok) {
                          Notice.launch({ msg: resObj?.msg || "识别模型加入下载队列失败" })
                        }
                      } catch (err) {
                        console.error("[IntercomInstall] 下载识别模型失败:", err)
                        Notice.launch({ msg: `下载识别模型异常: ${err.message}` })
                      }
                    }
                  })
                })
              )
            ]
          ),

          // 5. 分组四：存储与加速（默认折叠，不抢主视觉）
          m(
            "",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: `${getSize(1.5)}rem`
              }
            },
            [
              renderSectionHeader({
                title: t("对讲机/安装/存储加速", { cn: "存储目录与下载加速", en: "Storage & Mirror" }),
                trailing: mirrorPrefixStr ? "已配置镜像" : "",
                expandable: true,
                expanded: storageExpandedBool,
                onclick: () => {
                  storageExpandedBool = !storageExpandedBool
                  m.redraw()
                }
              }),
              storageExpandedBool
                ? renderCard([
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
                              flex: 1,
                              minWidth: 0
                            }
                          },
                          [
                            m(
                              "",
                              {
                                style: {
                                  fontSize: `${getSize(3.3)}rem`,
                                  lineHeight: 1.3
                                }
                              },
                              t("对讲机/安装/专属目录短", { cn: "本地模型目录（不进 .owo 存档）", en: "Local Model Directory" })
                            ),
                            m(
                              "",
                              {
                                style: {
                                  fontSize: `${getSize(2.8)}rem`,
                                  opacity: 0.56,
                                  wordBreak: "break-all",
                                  marginTop: `${getSize(0.4)}rem`
                                }
                              },
                              statusObj.rootDirStr || "owo_data/appData/intercom"
                            )
                          ]
                        ),
                        renderButton({
                          label: t("对讲机/安装/打开目录", { cn: "打开目录", en: "Open" }),
                          color: "gray_1",
                          size: "small",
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
                        })
                      ]
                    ),
                    renderFormItem(
                      t("对讲机/安装/镜像前缀", { cn: "GitHub 下载加速前缀（可选）", en: "GitHub Mirror Prefix (Optional)" }),
                      renderInput({
                        fieldKey: "mirror_prefix",
                        value: mirrorPrefixStr,
                        placeholder: "例如 https://gh-proxy.com/（留空直连 GitHub）",
                        oninput: (valStr) => {
                          mirrorPrefixStr = valStr
                          draftObj.githubMirrorPrefix = valStr
                        }
                      })
                    )
                  ])
                : null
            ]
          )
        ]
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
            maxHeight: "78vh",
            overflowY: "auto"
          }
        },
        [
          // 顶部导航行：三页签分段导航 + 右侧环形下载管理器图标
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
              m(
                "",
                {
                  style: {
                    flex: 1,
                    minWidth: 0
                  }
                },
                renderSegmented(
                  [
                    ["voice", t("对讲机/标签/语音播报", { cn: "语音播报", en: "Speech (TTS)" })],
                    ["listen", t("对讲机/标签/语音监听", { cn: "语音监听", en: "Listen (STT)" })],
                    ["install", t("对讲机/标签/本地引擎", { cn: "引擎与模型", en: "Models" })]
                  ],
                  activeTabStr,
                  (nextTabStr) => {
                    activeTabStr = nextTabStr
                  }
                )
              ),
              renderDownloadRingButton({
                m,
                getColor,
                getSize,
                trs,
                downloadManager: dmObj,
                onclick: () => {
                  if (typeof openDownloadManager === "function") {
                    openDownloadManager()
                  }
                }
              })
            ]
          ),

          // 当前页签主体
          ...(activeTabStr === "voice"
            ? renderVoiceTab()
            : activeTabStr === "listen"
              ? renderListenTab()
              : renderInstallTab())
        ]
      )
    }
  }
}
