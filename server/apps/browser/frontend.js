import browserData from "./browserData.js"
import DownloadManager from "./frontendModules/DownloadManager.js"

export default ({
  appId,
  m,
  Notice,
  ioSocket,
  settingData,
  comData,
  commonData,
  Box,
  Tag,
  iconPark,
  getColor,
  getSize,
  trs,
  sysMenu
}) => {
  // === 私有状态 (Private State) ===
  let urlStr = "about:blank"
  let inputUrlStr = "about:blank"
  let isLoadingBool = false
  let loadErrorStr = ""
  let webviewDom = null
  let loadResolverArr = []
  let canGoBackBool = false
  let canGoForwardBool = false
  let webviewListenerArr = []
  const permTimerSet = new Set()

  // 经典迷你火狐布局与增强功能状态
  let hoverUrlStr = ""
  let isMutedBool = false
  let isFullScreenBool = false
  let showNavBarBool = true
  let showStatusBarBool = true
  let zoomFactorNum = 1
  let showFindBarBool = false
  let findTextStr = ""
  let lastFindKeywordStr = ""
  let findActiveNum = 0
  let findTotalNum = 0
  let findInputDom = null
  let isFindComposingBool = false
  let findDebounceTimerNum = 0
  let downloadArr = []
  const modKeyLabelStr = /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "") ? "⌘" : "Ctrl+"

  const resolveLoad = (resultObj) => {
    loadResolverArr.forEach(resolveFn => resolveFn(resultObj))
    loadResolverArr = []
  }

  const navigateTo = (targetUrlStr) => {
    let nextUrlStr = targetUrlStr.trim()
    if (!nextUrlStr) {
      return
    }
    if (!nextUrlStr.match(/^https?:\/\//i) && !nextUrlStr.includes("://")) {
      nextUrlStr = "http://" + nextUrlStr
    }
    inputUrlStr = nextUrlStr
    isLoadingBool = true
    loadErrorStr = ""

    if (webviewDom) {
      try {
        webviewDom.loadURL(nextUrlStr)
      } catch (err) {
        console.error("[BrowserFrontend] loadURL failed, fallback to urlStr:", err)
        urlStr = nextUrlStr
        m.redraw()
      }
    } else {
      urlStr = nextUrlStr
      m.redraw()
    }
  }

  const applyZoom = (nextZoomNum) => {
    zoomFactorNum = Math.round(Math.max(0.5, Math.min(2, nextZoomNum)) * 10) / 10
    if (webviewDom) {
      try {
        webviewDom.setZoomFactor(zoomFactorNum)
      } catch (err) {
        console.error("[BrowserFrontend] 设置页面缩放失败:", err)
      }
    }
    m.redraw()
  }

  const toggleMute = async () => {
    const nextMutedBool = !isMutedBool
    isMutedBool = nextMutedBool
    m.redraw()
    if (!webviewDom) {
      return
    }
    try {
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "setMuted",
        {
          webContentsId: webviewDom.getWebContentsId(),
          muted: nextMutedBool
        }
      ])
      if (resObj && resObj.ok && resObj.data) {
        isMutedBool = Boolean(resObj.data.muted)
        m.redraw()
      }
    } catch (err) {
      console.error("[BrowserFrontend] 切换静音失败:", err)
    }
  }

  const toggleDevTools = async () => {
    if (!webviewDom) {
      return
    }
    try {
      const mainIdNum = webviewDom.getWebContentsId()
      await settingData.fnCall("appDispatch", [
        appId,
        "toggleDevTools",
        {
          mainWebContentsId: mainIdNum
        }
      ])
    } catch (err) {
      console.error("[BrowserFrontend] 操作控制台失败:", err)
    }
  }

  const clearFindHighlight = async () => {
    lastFindKeywordStr = ""
    findActiveNum = 0
    findTotalNum = 0
    if (!webviewDom) {
      m.redraw()
      return
    }
    try {
      await webviewDom.executeJavaScript(`
        (() => {
          if (window.CSS && CSS.highlights) {
            CSS.highlights.delete("owo-find-all");
            CSS.highlights.delete("owo-find-active");
          }
          window.__owoFindState = { keyword: "", ranges: [], index: -1 };
        })()
      `)
    } catch (err) {
      console.error("[BrowserFrontend] 清除查找高亮失败:", err)
    }
    m.redraw()
  }

  const runFindInPage = async (forwardBool = true, stepOnlyBool = false) => {
    if (!webviewDom) {
      return
    }
    const keywordStr = findTextStr.trim()
    if (!keywordStr) {
      await clearFindHighlight()
      return
    }
    const isStepBool = stepOnlyBool && keywordStr === lastFindKeywordStr
    lastFindKeywordStr = keywordStr
    try {
      const resObj = await webviewDom.executeJavaScript(`
        (() => {
          const keyword = ${JSON.stringify(keywordStr)};
          const forward = ${Boolean(forwardBool)};
          const stepOnly = ${Boolean(isStepBool)};
          if (!document.getElementById("__owo-find-highlight-style")) {
            const styleEl = document.createElement("style");
            styleEl.id = "__owo-find-highlight-style";
            styleEl.textContent = "::highlight(owo-find-all){background-color:#ffeb3b;color:#000;}::highlight(owo-find-active){background-color:#ff9800;color:#000;}";
            (document.head || document.documentElement).appendChild(styleEl);
          }
          let state = window.__owoFindState;
          if (!state || !stepOnly || state.keyword !== keyword) {
            const ranges = [];
            const lowerKey = keyword.toLowerCase();
            const skipTagSet = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "TEXTAREA"]);
            const walker = document.createTreeWalker(document.body || document.documentElement, NodeFilter.SHOW_TEXT);
            let node = walker.nextNode();
            while (node) {
              const parentEl = node.parentElement;
              const textVal = node.nodeValue || "";
              if (parentEl && !skipTagSet.has(parentEl.tagName) && textVal.length >= lowerKey.length) {
                const lowerText = textVal.toLowerCase();
                let pos = lowerText.indexOf(lowerKey, 0);
                if (pos !== -1) {
                  const rect = parentEl.getBoundingClientRect();
                  if (rect.width > 0 || rect.height > 0) {
                    while (pos !== -1) {
                      const r = document.createRange();
                      r.setStart(node, pos);
                      r.setEnd(node, pos + keyword.length);
                      ranges.push(r);
                      pos = lowerText.indexOf(lowerKey, pos + keyword.length);
                    }
                  }
                }
              }
              node = walker.nextNode();
            }
            state = { keyword, ranges, index: ranges.length > 0 ? (forward ? 0 : ranges.length - 1) : -1 };
            window.__owoFindState = state;
            if (window.CSS && CSS.highlights) {
              if (ranges.length > 0) {
                CSS.highlights.set("owo-find-all", new Highlight(...ranges));
              } else {
                CSS.highlights.delete("owo-find-all");
              }
            }
          } else if (state.ranges.length > 0) {
            const len = state.ranges.length;
            state.index = (state.index + (forward ? 1 : -1) + len) % len;
          }
          if (state.ranges.length > 0 && state.index >= 0) {
            const activeRange = state.ranges[state.index];
            if (window.CSS && CSS.highlights) {
              CSS.highlights.set("owo-find-active", new Highlight(activeRange));
            }
            const targetEl = activeRange.startContainer.parentElement;
            if (targetEl && typeof targetEl.scrollIntoView === "function") {
              targetEl.scrollIntoView({ block: "center", inline: "nearest" });
            }
            return { active: state.index + 1, total: state.ranges.length };
          }
          if (window.CSS && CSS.highlights) {
            CSS.highlights.delete("owo-find-active");
          }
          return { active: 0, total: 0 };
        })()
      `)
      if (resObj) {
        findActiveNum = resObj.active || 0
        findTotalNum = resObj.total || 0
        m.redraw()
      }
    } catch (err) {
      console.error("[BrowserFrontend] 页内查找失败:", err)
    }
  }

  const closeFindBar = async () => {
    clearTimeout(findDebounceTimerNum)
    showFindBarBool = false
    await clearFindHighlight()
  }

  const openFindBar = () => {
    showFindBarBool = true
    m.redraw()
    setTimeout(() => {
      if (findInputDom) {
        findInputDom.focus()
        findInputDom.select()
      }
    }, 30)
  }

  const refreshDownloads = async () => {
    try {
      const resObj = await settingData.fnCall("appDispatch", [
        appId,
        "getDownloads",
        {}
      ])
      if (resObj && resObj.ok && Array.isArray(resObj.data)) {
        downloadArr = resObj.data
        m.redraw()
      }
    } catch (err) {
      console.error("[BrowserFrontend] 获取下载列表失败:", err)
    }
  }

  const openDownloadManager = () => {
    refreshDownloads()
    Notice.launch({
      newWindow: true,
      sign: `browser_downloads_${appId}`,
      width: 480,
      tip: trs(
        "浏览器/下载/标题",
        {
          cn: "下载管理器",
          en: "Download Manager"
        }
      ),
      content: {
        view: () => m(
          DownloadManager,
          {
            appId,
            m,
            Tag,
            settingData,
            getColor,
            getSize,
            trs,
            getDownloads: () => downloadArr,
            onDownloadsChange: (nextArr) => {
              downloadArr = nextArr
              m.redraw()
            }
          }
        )
      }
    })
  }

  // === 标准顶栏菜单系统（对齐 editor/frontend.js）===
  const openNoticeMenu = (menuKeyStr, e) => {
    if (e && typeof e.stopPropagation === "function") {
      e.stopPropagation()
    }
    const targetDom = e?.currentTarget || e?.target
    const rectObj = targetDom && typeof targetDom.getBoundingClientRect === "function"
      ? targetDom.getBoundingClientRect()
      : {
        left: 10,
        bottom: 40
      }

    const menuConfigMap = {
      page: {
        tip: trs(
          "浏览器/菜单/页面",
          {
            cn: "页面",
            en: "Page"
          }
        ),
        getItems: () => [
          {
            label: trs(
              "浏览器/菜单/新建窗口",
              {
                cn: "新建浏览器窗口",
                en: "New Window"
              }
            ),
            action: async () => {
              try {
                await settingData.fnCall("appLaunch", [
                  "browser",
                  {
                    data: {
                      url: "about:blank"
                    }
                  }
                ])
              } catch (err) {
                console.error("[BrowserFrontend] 新建浏览器窗口失败:", err)
              }
            }
          },
          {
            label: trs(
              "浏览器/菜单/复制网址",
              {
                cn: "复制当前网址",
                en: "Copy URL"
              }
            ),
            action: async () => {
              try {
                await navigator.clipboard.writeText(inputUrlStr)
              } catch (err) {
                console.error("[BrowserFrontend] 复制网址失败:", err)
              }
            }
          },
          {
            label: trs(
              "浏览器/菜单/外部打开",
              {
                cn: "在系统浏览器打开",
                en: "Open in Default Browser"
              }
            ),
            action: async () => {
              try {
                const resObj = await settingData.fnCall("appDispatch", [
                  appId,
                  "openExternal",
                  {
                    url: inputUrlStr
                  }
                ])
                if (resObj && !resObj.ok) {
                  Notice.launch({
                    msg: resObj.msg
                  })
                }
              } catch (err) {
                console.error("[BrowserFrontend] 外部浏览器打开失败:", err)
              }
            }
          },
          "sep",
          {
            label: isLoadingBool
              ? trs(
                "浏览器/菜单/停止加载",
                {
                  cn: "停止加载",
                  en: "Stop"
                }
              )
              : trs(
                "浏览器/菜单/刷新",
                {
                  cn: "刷新",
                  en: "Reload"
                }
              ),
            shortcut: `${modKeyLabelStr}R`,
            action: () => {
              if (!webviewDom) {
                return
              }
              if (isLoadingBool) {
                webviewDom.stop()
                isLoadingBool = false
                m.redraw()
              } else {
                webviewDom.reload()
              }
            }
          },
          {
            label: trs(
              "浏览器/菜单/强制刷新",
              {
                cn: "忽略缓存刷新",
                en: "Hard Reload"
              }
            ),
            shortcut: `${modKeyLabelStr}Shift+R`,
            action: () => {
              if (webviewDom) {
                webviewDom.reloadIgnoringCache()
              }
            }
          },
          "sep",
          {
            label: trs(
              "浏览器/菜单/打印",
              {
                cn: "打印页面...",
                en: "Print..."
              }
            ),
            action: () => {
              if (webviewDom) {
                webviewDom.print()
              }
            }
          }
        ]
      },
      edit: {
        tip: trs(
          "浏览器/菜单/编辑",
          {
            cn: "编辑",
            en: "Edit"
          }
        ),
        getItems: () => [
          {
            label: trs(
              "浏览器/菜单/撤销",
              {
                cn: "撤销",
                en: "Undo"
              }
            ),
            shortcut: `${modKeyLabelStr}Z`,
            action: () => webviewDom && webviewDom.undo()
          },
          {
            label: trs(
              "浏览器/菜单/重做",
              {
                cn: "重做",
                en: "Redo"
              }
            ),
            shortcut: `${modKeyLabelStr}Y`,
            action: () => webviewDom && webviewDom.redo()
          },
          "sep",
          {
            label: trs(
              "浏览器/菜单/剪切",
              {
                cn: "剪切",
                en: "Cut"
              }
            ),
            shortcut: `${modKeyLabelStr}X`,
            action: () => webviewDom && webviewDom.cut()
          },
          {
            label: trs(
              "浏览器/菜单/复制",
              {
                cn: "复制",
                en: "Copy"
              }
            ),
            shortcut: `${modKeyLabelStr}C`,
            action: () => webviewDom && webviewDom.copy()
          },
          {
            label: trs(
              "浏览器/菜单/粘贴",
              {
                cn: "粘贴",
                en: "Paste"
              }
            ),
            shortcut: `${modKeyLabelStr}V`,
            action: () => webviewDom && webviewDom.paste()
          },
          {
            label: trs(
              "浏览器/菜单/全选",
              {
                cn: "全选",
                en: "Select All"
              }
            ),
            shortcut: `${modKeyLabelStr}A`,
            action: () => webviewDom && webviewDom.selectAll()
          },
          "sep",
          {
            label: trs(
              "浏览器/菜单/页内查找",
              {
                cn: "页内查找...",
                en: "Find in Page..."
              }
            ),
            shortcut: `${modKeyLabelStr}F`,
            action: openFindBar
          }
        ]
      },
      view: {
        tip: trs(
          "浏览器/菜单/视图",
          {
            cn: "视图",
            en: "View"
          }
        ),
        getItems: () => [
          {
            label: trs(
              "浏览器/菜单/放大",
              {
                cn: "放大页面",
                en: "Zoom In"
              }
            ),
            shortcut: `${Math.round(zoomFactorNum * 100)}%`,
            keepOpen: true,
            action: () => applyZoom(zoomFactorNum + 0.1)
          },
          {
            label: trs(
              "浏览器/菜单/缩小",
              {
                cn: "缩小页面",
                en: "Zoom Out"
              }
            ),
            shortcut: `${Math.round(zoomFactorNum * 100)}%`,
            keepOpen: true,
            action: () => applyZoom(zoomFactorNum - 0.1)
          },
          {
            label: trs(
              "浏览器/菜单/重置缩放",
              {
                cn: "重置缩放 (100%)",
                en: "Reset Zoom"
              }
            ),
            action: () => applyZoom(1)
          },
          "sep",
          {
            label: trs(
              "浏览器/菜单/静音",
              {
                cn: "标签页静音",
                en: "Mute Tab"
              }
            ),
            shortcut: isMutedBool
              ? trs(
                "系统/状态/开启",
                {
                  cn: "开启",
                  en: "ON"
                }
              )
              : trs(
                "系统/状态/关闭",
                {
                  cn: "关闭",
                  en: "OFF"
                }
              ),
            keepOpen: true,
            action: toggleMute
          },
          {
            label: trs(
              "浏览器/菜单/地址栏",
              {
                cn: "显示导航栏",
                en: "Show Navigation Bar"
              }
            ),
            shortcut: showNavBarBool
              ? trs(
                "系统/状态/显示",
                {
                  cn: "显示",
                  en: "ON"
                }
              )
              : trs(
                "系统/状态/隐藏",
                {
                  cn: "隐藏",
                  en: "OFF"
                }
              ),
            keepOpen: true,
            action: () => {
              showNavBarBool = !showNavBarBool
              m.redraw()
            }
          },
          {
            label: trs(
              "浏览器/菜单/状态栏",
              {
                cn: "显示底部状态栏",
                en: "Show Status Bar"
              }
            ),
            shortcut: showStatusBarBool
              ? trs(
                "系统/状态/显示",
                {
                  cn: "显示",
                  en: "ON"
                }
              )
              : trs(
                "系统/状态/隐藏",
                {
                  cn: "隐藏",
                  en: "OFF"
                }
              ),
            keepOpen: true,
            action: () => {
              showStatusBarBool = !showStatusBarBool
              m.redraw()
            }
          }
        ]
      },
      tools: {
        tip: trs(
          "浏览器/菜单/工具",
          {
            cn: "工具",
            en: "Tools"
          }
        ),
        getItems: () => [
          {
            label: trs(
              "浏览器/菜单/下载管理器",
              {
                cn: "下载管理器",
                en: "Downloads"
              }
            ),
            shortcut: downloadArr.filter(d => d.state === "progressing").length > 0
              ? `${downloadArr.filter(d => d.state === "progressing").length}`
              : "",
            action: openDownloadManager
          },
          {
            label: trs(
              "浏览器/菜单/打开下载目录",
              {
                cn: "打开下载目录",
                en: "Open Downloads Folder"
              }
            ),
            action: async () => {
              try {
                await settingData.fnCall("appDispatch", [
                  appId,
                  "openDownloadFolder",
                  {}
                ])
              } catch (err) {
                console.error("[BrowserFrontend] 打开下载目录失败:", err)
              }
            }
          },
          "sep",
          {
            label: trs(
              "浏览器/菜单/开发者工具",
              {
                cn: "开发者工具",
                en: "DevTools"
              }
            ),
            action: toggleDevTools
          }
        ]
      }
    }

    const currentMenuObj = menuConfigMap[menuKeyStr]
    if (!currentMenuObj) {
      return
    }

    Notice.launch({
      newWindow: true,
      sign: `browser_menu_${appId}_${menuKeyStr}`,
      win: {
        x: Math.max(10, rectObj.left),
        y: rectObj.bottom + 6
      },
      tip: currentMenuObj.tip,
      content: {
        view: (v) => m(
          sysMenu,
          {
            menuItems: currentMenuObj.getItems().map((itemObj) => {
              if (itemObj === "sep") {
                return "sep"
              }
              return {
                name: itemObj.label,
                shortcut: itemObj.shortcut,
                onclick: () => {
                  if (!itemObj.keepOpen) {
                    v.attrs.delete()
                  }
                  if (itemObj.action) {
                    itemObj.action()
                  }
                  m.redraw()
                }
              }
            })
          }
        )
      }
    })
  }

  // === Instance Interface ===
  const instanceInterface = {
    onDispatch: async (msg, callback) => {
      const trackerIdStr = msg.trackerId || ""
      const done = async (resObj) => {
        if (trackerIdStr) {
          try {
            await settingData.fnCall("appDispatch", [
              appId,
              "resolveDispatch",
              {
                trackerId: trackerIdStr,
                res: resObj
              }
            ])
          } catch (err) {
            console.error("[BrowserFrontend] 回传指令结果失败:", err)
          }
        }
        if (typeof callback === "function") {
          callback(resObj)
        }
      }

      if (msg.action === "downloadsUpdated") {
        if (Array.isArray(msg.args?.downloads)) {
          downloadArr = msg.args.downloads
          m.redraw()
        }
        return
      }



      if (msg.action === "requestPermission") {
        const {
          requestId = "",
          permission = "",
          origin = "",
          timeoutMs = 15000
        } = msg.args || {}
        const permLabelMap = {
          media: trs(
            "浏览器/权限/音视频",
            {
              cn: "摄像头或麦克风",
              en: "Camera or Microphone"
            }
          ),
          "display-capture": trs(
            "浏览器/权限/屏幕捕获",
            {
              cn: "屏幕录制与共享",
              en: "Screen Capture"
            }
          ),
          mediaKeySystem: trs(
            "浏览器/权限/受保护媒体",
            {
              cn: "受保护媒体播放 (DRM)",
              en: "Protected Media Playback (DRM)"
            }
          ),
          geolocation: trs(
            "浏览器/权限/定位",
            {
              cn: "地理位置",
              en: "Geolocation"
            }
          ),
          notifications: trs(
            "浏览器/权限/通知",
            {
              cn: "桌面通知",
              en: "Notifications"
            }
          ),
          sensors: trs(
            "浏览器/权限/传感器",
            {
              cn: "运动与方向传感器",
              en: "Motion & Orientation Sensors"
            }
          ),
          "clipboard-read": trs(
            "浏览器/权限/读取剪贴板",
            {
              cn: "读取剪贴板",
              en: "Read Clipboard"
            }
          ),
          "clipboard-sanitized-write": trs(
            "浏览器/权限/写入剪贴板",
            {
              cn: "写入剪贴板",
              en: "Write Clipboard"
            }
          ),
          fullscreen: trs(
            "浏览器/权限/全屏",
            {
              cn: "全屏显示",
              en: "Fullscreen"
            }
          ),
          pointerLock: trs(
            "浏览器/权限/锁定鼠标",
            {
              cn: "锁定鼠标指针",
              en: "Pointer Lock"
            }
          ),
          openExternal: trs(
            "浏览器/权限/外部应用",
            {
              cn: "打开外部应用",
              en: "Open External Application"
            }
          ),
          midi: trs(
            "浏览器/权限/MIDI",
            {
              cn: "MIDI 音频设备",
              en: "MIDI Devices"
            }
          ),
          midiSysex: trs(
            "浏览器/权限/MIDI系统消息",
            {
              cn: "MIDI 系统独占消息",
              en: "MIDI SysEx"
            }
          ),
          "speaker-selection": trs(
            "浏览器/权限/扬声器选择",
            {
              cn: "选择音频输出设备",
              en: "Audio Output Device Selection"
            }
          ),
          "window-management": trs(
            "浏览器/权限/窗口管理",
            {
              cn: "多屏幕与窗口管理",
              en: "Window Management"
            }
          ),
          "idle-detection": trs(
            "浏览器/权限/空闲检测",
            {
              cn: "设备空闲状态检测",
              en: "Idle Detection"
            }
          ),
          "local-fonts": trs(
            "浏览器/权限/本地字体",
            {
              cn: "读取本地字体",
              en: "Local Fonts"
            }
          ),
          "storage-access": trs(
            "浏览器/权限/跨站存储",
            {
              cn: "跨站存储访问",
              en: "Storage Access"
            }
          ),
          "top-level-storage-access": trs(
            "浏览器/权限/顶级跨站存储",
            {
              cn: "跨站存储访问",
              en: "Top-Level Storage Access"
            }
          ),
          "background-sync": trs(
            "浏览器/权限/后台同步",
            {
              cn: "后台数据同步",
              en: "Background Sync"
            }
          ),
          "accessibility-events": trs(
            "浏览器/权限/辅助功能",
            {
              cn: "辅助功能事件",
              en: "Accessibility Events"
            }
          ),
          fileSystem: trs(
            "浏览器/权限/本地文件",
            {
              cn: "访问本地文件",
              en: "Local File System"
            }
          ),
          hid: trs(
            "浏览器/权限/HID设备",
            {
              cn: "外接 HID 设备",
              en: "HID Devices"
            }
          ),
          usb: trs(
            "浏览器/权限/USB设备",
            {
              cn: "外接 USB 设备",
              en: "USB Devices"
            }
          ),
          serial: trs(
            "浏览器/权限/串口设备",
            {
              cn: "外接串口设备",
              en: "Serial Devices"
            }
          ),
          unknown: trs(
            "浏览器/权限/未知权限",
            {
              cn: "未知权限",
              en: "Unknown Permission"
            }
          )
        }
        const permDescStr = permLabelMap[permission] || permission
        const permSignStr = `browser_perm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
        const timeoutSecNum = Math.max(1, Math.round(timeoutMs / 1000))
        let settledBool = false
        let timerNum = 0

        const settle = async (allowedBool) => {
          if (settledBool) {
            return
          }
          settledBool = true
          clearTimeout(timerNum)
          permTimerSet.delete(timerNum)
          try {
            await settingData.fnCall("appDispatch", [
              appId,
              "resolvePermission",
              {
                requestId,
                allowed: allowedBool
              }
            ])
          } catch (err) {
            console.error("[BrowserFrontend] 回传权限审批结果失败:", err)
          }
        }

        timerNum = setTimeout(() => {
          if (!settledBool) {
            Notice.closeTab(permSignStr)
            settle(false)
          }
        }, timeoutMs)
        permTimerSet.add(timerNum)

        Notice.launch({
          sign: permSignStr,
          tip: trs(
            "浏览器/权限/标题",
            {
              cn: "网页权限请求",
              en: "Website Permission Request"
            }
          ),
          msg: `${origin || trs(
            "浏览器/权限/未知来源",
            {
              cn: "当前网页",
              en: "Current page"
            }
          )}\n${trs(
            "浏览器/权限/请求内容",
            {
              cn: `请求使用「${permDescStr}」权限（${timeoutSecNum} 秒内未响应将自动拒绝）`,
              en: `Requests "${permDescStr}" permission (auto-denied in ${timeoutSecNum}s)`
            }
          )}`,
          hideBtn: 0,
          useMinus: false,
          confirm: () => {
            settle(true)
          },
          cancel: () => {
            settle(false)
          }
        })
        return
      }

      if (!webviewDom) {
        return done({
          ok: false,
          msg: trs(
            "浏览器/状态/未就绪",
            {
              cn: "webview 未就绪",
              en: "Webview not ready"
            }
          )
        })
      }

      try {
        if (msg.action === "getCookies" || msg.action === "getWebContentsId") {
          try {
            const webContentsId = webviewDom.getWebContentsId()
            done({
              ok: true,
              msg: trs(
                "浏览器/状态/获取ID成功",
                {
                  cn: "获取 WebContents ID 成功",
                  en: "Got WebContents ID"
                }
              ),
              webContentsId
            })
          } catch (err) {
            console.error("[BrowserFrontend] getWebContentsId 失败:", err)
            done({
              ok: false,
              msg: String(err.message || err)
            })
          }
        } else if (msg.action === "navigate") {
          navigateTo(msg.args.url)
          const resultObj = await new Promise((resolve) => {
            const timerNum = setTimeout(() => {
              if (isLoadingBool) {
                resolve({
                  ok: true,
                  msg: trs(
                    "浏览器/状态/导航超时提示",
                    {
                      cn: "已开始导航，但 10s 内未完成加载",
                      en: "Navigation started, timed out after 10s"
                    }
                  )
                })
              }
            }, 10000)
            loadResolverArr.push((resObj) => {
              clearTimeout(timerNum)
              resolve(resObj)
            })
          })
          done(resultObj)
        } else if (msg.action === "getContent") {
          if (isLoadingBool) {
            await new Promise((resolve) => {
              const timerNum = setTimeout(resolve, 3000)
              loadResolverArr.push((resObj) => {
                clearTimeout(timerNum)
                resolve(resObj)
              })
            })
          }
          if (loadErrorStr) {
            return done({
              ok: false,
              msg: `${trs(
                "浏览器/状态/页面加载失败",
                {
                  cn: "页面加载失败",
                  en: "Page load failed"
                }
              )}: ${loadErrorStr}`
            })
          }
          try {
            const textStr = await webviewDom.executeJavaScript("document.body.innerText")
            done({
              ok: true,
              msg: trs(
                "浏览器/状态/获取纯文本成功",
                {
                  cn: "获取纯文本成功",
                  en: "Got page text"
                }
              ),
              data: textStr || ""
            })
          } catch (err) {
            console.error("[BrowserFrontend] getContent 失败:", err)
            done({
              ok: false,
              msg: String(err.message)
            })
          }
        } else if (msg.action === "getHTML") {
          if (isLoadingBool) {
            await new Promise((resolve) => {
              const timerNum = setTimeout(resolve, 10000)
              loadResolverArr.push((resObj) => {
                clearTimeout(timerNum)
                resolve(resObj)
              })
            })
          }
          if (loadErrorStr) {
            return done({
              ok: false,
              msg: `${trs(
                "浏览器/状态/页面加载失败",
                {
                  cn: "页面加载失败",
                  en: "Page load failed"
                }
              )}: ${loadErrorStr}`
            })
          }
          try {
            const htmlStr = await webviewDom.executeJavaScript("document.documentElement.outerHTML")
            done({
              ok: true,
              msg: trs(
                "浏览器/状态/获取HTML成功",
                {
                  cn: "获取 HTML 成功",
                  en: "Got HTML"
                }
              ),
              data: htmlStr || ""
            })
          } catch (err) {
            console.error("[BrowserFrontend] getHTML 失败:", err)
            done({
              ok: false,
              msg: String(err.message)
            })
          }
        } else if (msg.action === "executeJS") {
          const resultData = await webviewDom.executeJavaScript(msg.args.code)
          done({
            ok: true,
            msg: trs(
              "浏览器/状态/执行成功",
              {
                cn: "执行成功",
                en: "Executed successfully"
              }
            ),
            data: resultData
          })
        } else if (msg.action === "click") {
          const selectorJsonStr = JSON.stringify(msg.args.selector)
          const notFoundStr = JSON.stringify(trs(
            "浏览器/状态/未找到元素",
            {
              cn: "未找到元素",
              en: "Element not found"
            }
          ))
          const clickOkStr = JSON.stringify(trs(
            "浏览器/状态/点击成功",
            {
              cn: "点击成功",
              en: "Clicked"
            }
          ))
          const invalidSelStr = JSON.stringify(trs(
            "浏览器/状态/选择器无效",
            {
              cn: "选择器无效",
              en: "Invalid selector"
            }
          ))
          const resultObj = await webviewDom.executeJavaScript(`
            (() => {
              try {
                const el = document.querySelector(${selectorJsonStr});
                if (!el) return { ok: false, msg: ${notFoundStr} + ": " + ${selectorJsonStr} };
                el.click();
                return { ok: true, msg: ${clickOkStr} };
              } catch (e) {
                return { ok: false, msg: ${invalidSelStr} + ": " + e.message };
              }
            })()
          `)
          done(resultObj)
        } else if (msg.action === "type") {
          const selectorJsonStr = JSON.stringify(msg.args.selector)
          const textJsonStr = JSON.stringify(msg.args.text || "")
          const pressEnterBool = Boolean(msg.args.pressEnter)
          const notFoundStr = JSON.stringify(trs(
            "浏览器/状态/未找到元素",
            {
              cn: "未找到元素",
              en: "Element not found"
            }
          ))
          const opOkStr = JSON.stringify(trs(
            "浏览器/状态/操作成功",
            {
              cn: "操作成功",
              en: "Operation succeeded"
            }
          ))
          const invalidSelStr = JSON.stringify(trs(
            "浏览器/状态/选择器无效",
            {
              cn: "选择器无效",
              en: "Invalid selector"
            }
          ))
          const resultObj = await webviewDom.executeJavaScript(`
            (() => {
              try {
                const el = document.querySelector(${selectorJsonStr});
                if (!el) return { ok: false, msg: ${notFoundStr} + ": " + ${selectorJsonStr} };
                const val = ${textJsonStr};
                if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") {
                  el.value = val;
                } else {
                  el.innerText = val;
                }
                el.dispatchEvent(new Event("input", { bubbles: true }));
                el.dispatchEvent(new Event("change", { bubbles: true }));
                if (${pressEnterBool}) {
                  el.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
                  el.dispatchEvent(new KeyboardEvent("keyup", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true }));
                }
                return { ok: true, msg: ${opOkStr} };
              } catch (e) {
                return { ok: false, msg: ${invalidSelStr} + ": " + e.message };
              }
            })()
          `)
          done(resultObj)
        } else if (msg.action === "pressKey") {
          const selectorJsonStr = JSON.stringify(msg.args.selector)
          const keyJsonStr = JSON.stringify(msg.args.key || "Enter")
          const notFoundStr = JSON.stringify(trs(
            "浏览器/状态/未找到元素",
            {
              cn: "未找到元素",
              en: "Element not found"
            }
          ))
          const opOkStr = JSON.stringify(trs(
            "浏览器/状态/操作成功",
            {
              cn: "操作成功",
              en: "Operation succeeded"
            }
          ))
          const invalidSelStr = JSON.stringify(trs(
            "浏览器/状态/选择器无效",
            {
              cn: "选择器无效",
              en: "Invalid selector"
            }
          ))
          const resultObj = await webviewDom.executeJavaScript(`
            (() => {
              try {
                const el = document.querySelector(${selectorJsonStr});
                if (!el) return { ok: false, msg: ${notFoundStr} + ": " + ${selectorJsonStr} };
                const k = ${keyJsonStr};
                el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true }));
                el.dispatchEvent(new KeyboardEvent("keyup", { key: k, bubbles: true }));
                return { ok: true, msg: ${opOkStr} };
              } catch (e) {
                return { ok: false, msg: ${invalidSelStr} + ": " + e.message };
              }
            })()
          `)
          done(resultObj)
        } else if (msg.action === "screenshot") {
          if (isLoadingBool) {
            await new Promise((resolve) => {
              const timerNum = setTimeout(resolve, 10000)
              loadResolverArr.push((resObj) => {
                clearTimeout(timerNum)
                resolve(resObj)
              })
            })
          }
          if (loadErrorStr) {
            return done({
              ok: false,
              msg: `${trs(
                "浏览器/状态/页面加载失败",
                {
                  cn: "页面加载失败",
                  en: "Page load failed"
                }
              )}: ${loadErrorStr}`
            })
          }

          try {
            let nativeImg = null
            if (webviewDom.capturePage.length && webviewDom.capturePage.length > 0) {
              nativeImg = await new Promise(res => webviewDom.capturePage(res))
            } else {
              const resImg = webviewDom.capturePage()
              nativeImg = resImg && typeof resImg.then === "function" ? await resImg : resImg
            }

            if (!nativeImg) {
              throw new Error(trs(
                "浏览器/状态/截图为空",
                {
                  cn: "获取的 NativeImage 为空，请检查目标网站",
                  en: "Captured NativeImage is empty"
                }
              ))
            }

            let dataUrlStr = typeof nativeImg.toDataURL === "function" ? nativeImg.toDataURL() : nativeImg.toDataURL
            if (typeof dataUrlStr === "function") {
              dataUrlStr = dataUrlStr()
            }

            const base64Res = await fetch(dataUrlStr)
            const blob = await base64Res.blob()
            const formData = new FormData()
            formData.append("file", blob, `screenshot_${Date.now()}.png`)

            const uploadRes = await fetch("/api/attachments/set", {
              method: "POST",
              body: formData
            })
            if (!uploadRes.ok) {
              throw new Error(`${trs(
                "浏览器/状态/上传失败",
                {
                  cn: "上传失败",
                  en: "Upload failed"
                }
              )}: ${uploadRes.statusText || uploadRes.status}`)
            }

            const resDataObj = await uploadRes.json()
            done({
              ok: true,
              msg: trs(
                "浏览器/状态/截图成功",
                {
                  cn: "截图成功",
                  en: "Screenshot captured"
                }
              ),
              data: resDataObj
            })
          } catch (err) {
            console.error("[BrowserFrontend] 截图处理失败:", err)
            done({
              ok: false,
              msg: `${trs(
                "浏览器/状态/截图失败",
                {
                  cn: "截图处理失败",
                  en: "Screenshot failed"
                }
              )}: ${err.message || String(err)}`
            })
          }
        } else if (msg.action === "scroll") {
          const xNum = msg.args.x ?? 0
          const yNum = msg.args.y ?? 0
          const distanceX = msg.args.distanceX
          const distanceY = msg.args.distanceY

          if (typeof distanceX === "number" || typeof distanceY === "number") {
            await webviewDom.executeJavaScript(`window.scrollBy(${distanceX ?? 0}, ${distanceY ?? 0})`)
          } else {
            await webviewDom.executeJavaScript(`window.scrollTo(${xNum}, ${yNum})`)
          }
          done({
            ok: true,
            msg: trs(
              "浏览器/状态/滚动成功",
              {
                cn: "滚动成功",
                en: "Scrolled"
              }
            )
          })
        } else {
          done({
            ok: false,
            msg: `${trs(
              "浏览器/状态/不支持操作",
              {
                cn: "不支持的操作",
                en: "Unsupported action"
              }
            )}: ${msg.action}`
          })
        }
      } catch (err) {
        console.error("[BrowserFrontend] onDispatch 异常:", err)
        done({
          ok: false,
          msg: String(err.message || err)
        })
      }
    }
  }

  // === 注册实例 ===
  browserData.addTool("commonData", commonData)
  browserData.registerInstances(appId, instanceInterface)
  if (commonData && commonData.registerApp) {
    commonData.registerApp(appId, browserData)
  }

  const isActiveNoticeWindow = () => {
    if (!Notice || !Notice.data || !Notice.data.activeWindowId) {
      return false
    }
    const activeItemObj = Notice.data.dataArr.find(i => i._winConfig?.id === Notice.data.activeWindowId)
    if (!activeItemObj) {
      return false
    }
    const winAppIdStr = activeItemObj.sign || activeItemObj.contentAttrs?.appId || ""
    return winAppIdStr.startsWith(appId)
  }

  const onKeyDown = (e) => {
    if (!isActiveNoticeWindow()) {
      return
    }
    if (e.key === "Escape" && showFindBarBool) {
      e.preventDefault()
      closeFindBar()
      return
    }
    const targetTagStr = e.target?.tagName?.toLowerCase() || ""
    if (targetTagStr === "input" || targetTagStr === "textarea") {
      return
    }
    const modBool = e.ctrlKey || e.metaKey
    if (modBool && e.key.toLowerCase() === "f") {
      e.preventDefault()
      openFindBar()
    } else if (modBool && e.key.toLowerCase() === "r") {
      e.preventDefault()
      if (webviewDom) {
        if (e.shiftKey) {
          webviewDom.reloadIgnoringCache()
        } else {
          webviewDom.reload()
        }
      }
    }
  }

  return {
    oninit(vnode) {
      if (vnode.attrs.data?.url) {
        urlStr = vnode.attrs.data.url
        inputUrlStr = urlStr
      }
      refreshDownloads()

      // 挂载标准菜单栏到 Notice 窗口顶栏（对齐 editor/frontend.js）
      const noticeConfigObj = vnode.attrs.noticeConfig
      if (noticeConfigObj) {
        noticeConfigObj.titleBar = {
          view: () => m(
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
                  [
                    "page",
                    trs(
                      "浏览器/菜单/页面",
                      {
                        cn: "页面",
                        en: "Page"
                      }
                    )
                  ],
                  [
                    "edit",
                    trs(
                      "浏览器/菜单/编辑",
                      {
                        cn: "编辑",
                        en: "Edit"
                      }
                    )
                  ],
                  [
                    "view",
                    trs(
                      "浏览器/菜单/视图",
                      {
                        cn: "视图",
                        en: "View"
                      }
                    )
                  ],
                  [
                    "tools",
                    trs(
                      "浏览器/菜单/工具",
                      {
                        cn: "工具",
                        en: "Tools"
                      }
                    )
                  ]
                ].map(([menuKeyStr, labelStr]) => m(
                  Box,
                  {
                    tagName: "div",
                    isBtn: true,
                    color: "main",
                    noValue: true,
                    style: {
                      padding: `${getSize(1)}rem ${getSize(3)}rem`,
                      borderRadius: `${getSize(8)}rem`,
                      fontSize: `${getSize(3)}rem`,
                      display: "inline-flex",
                      alignItems: "center",
                      cursor: "pointer",
                      margin: 0,
                      boxShadow: `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0, 0, 0, 0.08)`,
                      "-webkit-app-region": "no-drag",
                      transition: "opacity 0.2s ease, box-shadow 0.2s ease"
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
                    onclick: (dom, e) => openNoticeMenu(menuKeyStr, e)
                  },
                  labelStr
                ))
              )
            ]
          )
        }
      }
    },
    oncreate() {
      window.addEventListener("keydown", onKeyDown)
    },
    onremove() {
      window.removeEventListener("keydown", onKeyDown)
      clearTimeout(findDebounceTimerNum)
      findInputDom = null
      for (const timerNum of permTimerSet) {
        clearTimeout(timerNum)
      }
      permTimerSet.clear()
      if (webviewDom) {
        for (const itemObj of webviewListenerArr) {
          webviewDom.removeEventListener(itemObj.eventStr, itemObj.handlerFn)
        }
      }
      webviewListenerArr = []
      webviewDom = null
      resolveLoad({
        ok: false,
        msg: trs(
          "浏览器/状态/窗口已关闭",
          {
            cn: "浏览器窗口已关闭",
            en: "Browser window closed"
          }
        )
      })
      browserData.unregisterInstances(appId, commonData)
    },
    view(vnode) {
      return m(
        "",
        {
          tabindex: -1,
          style: {
            display: "flex",
            flexDirection: "column",
            width: "100%",
            height: "100%",
            background: getColor("gray_3").back,
            color: getColor("gray_3").front,
            outline: "none",
            overflow: "hidden"
          }
        },
        [
          // 经典迷你火狐主导航条
          (!isFullScreenBool && showNavBarBool)
            ? m(
              "form",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  padding: `${getSize(1)}rem ${getSize(2)}rem`,
                  gap: `${getSize(1)}rem`,
                  background: getColor("gray_3").back,
                  color: getColor("gray_3").front,
                  borderBottom: `${getSize(0.25)}rem solid ${getColor("gray_3").front}22`,
                  flexShrink: 0
                },
                onsubmit(e) {
                  e.preventDefault()
                  navigateTo(inputUrlStr)
                }
              },
              [
                // 后退按钮
                m(
                  "button",
                  {
                    type: "button",
                    disabled: !canGoBackBool,
                    title: trs(
                      "浏览器/工具栏/后退",
                      {
                        cn: "后退",
                        en: "Back"
                      }
                    ),
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      padding: `${getSize(1)}rem`,
                      background: "transparent",
                      border: "none",
                      borderRadius: `${getSize(8)}rem`,
                      cursor: canGoBackBool ? "pointer" : "not-allowed",
                      opacity: canGoBackBool ? 1 : 0.35
                    },
                    onclick() {
                      if (webviewDom && webviewDom.canGoBack()) {
                        webviewDom.goBack()
                      }
                    }
                  },
                  m.trust(iconPark.getIcon(
                    "Left",
                    {
                      fill: getColor("gray_3").front,
                      size: `${getSize(5)}rem`
                    }
                  ))
                ),

                // 前进按钮
                m(
                  "button",
                  {
                    type: "button",
                    disabled: !canGoForwardBool,
                    title: trs(
                      "浏览器/工具栏/前进",
                      {
                        cn: "前进",
                        en: "Forward"
                      }
                    ),
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      padding: `${getSize(1)}rem`,
                      background: "transparent",
                      border: "none",
                      borderRadius: `${getSize(8)}rem`,
                      cursor: canGoForwardBool ? "pointer" : "not-allowed",
                      opacity: canGoForwardBool ? 1 : 0.35
                    },
                    onclick() {
                      if (webviewDom && webviewDom.canGoForward()) {
                        webviewDom.goForward()
                      }
                    }
                  },
                  m.trust(iconPark.getIcon(
                    "Right",
                    {
                      fill: getColor("gray_3").front,
                      size: `${getSize(5)}rem`
                    }
                  ))
                ),

                // 刷新 / 停止加载按钮
                m(
                  "button",
                  {
                    type: "button",
                    title: isLoadingBool
                      ? trs(
                        "浏览器/工具栏/停止",
                        {
                          cn: "停止加载",
                          en: "Stop"
                        }
                      )
                      : trs(
                        "浏览器/工具栏/刷新",
                        {
                          cn: "重新加载",
                          en: "Reload"
                        }
                      ),
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      padding: `${getSize(1)}rem`,
                      background: "transparent",
                      border: "none",
                      borderRadius: `${getSize(8)}rem`,
                      cursor: "pointer"
                    },
                    onclick() {
                      if (!webviewDom) {
                        return
                      }
                      if (isLoadingBool) {
                        webviewDom.stop()
                        isLoadingBool = false
                        m.redraw()
                      } else {
                        webviewDom.reload()
                      }
                    }
                  },
                  m.trust(iconPark.getIcon(
                    isLoadingBool ? "Close" : "Refresh",
                    {
                      fill: getColor("gray_3").front,
                      size: `${getSize(5)}rem`
                    }
                  ))
                ),

                // 经典火狐统一地址栏（状态图标 + 输入框 + 跳转按钮）
                m(
                  "",
                  {
                    style: {
                      flex: 1,
                      minWidth: 0,
                      display: "flex",
                      alignItems: "center",
                      gap: `${getSize(1)}rem`,
                      padding: `${getSize(0.5)}rem ${getSize(1)}rem ${getSize(0.5)}rem ${getSize(2)}rem`,
                      border: `${getSize(0.25)}rem solid ${getColor("gray_3").front}33`,
                      borderRadius: `${getSize(8)}rem`,
                      background: getColor("brown_4").back,
                      color: getColor("brown_4").front
                    }
                  },
                  [
                    m(
                      "span",
                      {
                        style: {
                          display: "inline-flex",
                          alignItems: "center",
                          flexShrink: 0,
                          opacity: 0.75
                        }
                      },
                      m.trust(iconPark.getIcon(
                        isLoadingBool
                          ? "LoadingOne"
                          : loadErrorStr
                            ? "Attention"
                            : inputUrlStr.startsWith("https://")
                              ? "Lock"
                              : "Planet",
                        {
                          fill: getColor("brown_4").front,
                          size: `${getSize(4)}rem`
                        }
                      ))
                    ),
                    m(
                      "input",
                      {
                        style: {
                          flex: 1,
                          minWidth: 0,
                          padding: `${getSize(0.5)}rem ${getSize(1)}rem`,
                          border: "none",
                          background: "transparent",
                          color: getColor("brown_4").front,
                          outline: "none"
                        },
                        value: inputUrlStr,
                        oninput(e) {
                          inputUrlStr = e.target.value
                        }
                      }
                    ),
                    m(
                      "button",
                      {
                        type: "submit",
                        title: trs(
                          "浏览器/工具栏/跳转",
                          {
                            cn: "前往",
                            en: "Go"
                          }
                        ),
                        style: {
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          padding: `${getSize(1)}rem`,
                          background: getColor("main").back,
                          color: getColor("main").front,
                          border: "none",
                          borderRadius: `${getSize(8)}rem`,
                          cursor: "pointer"
                        }
                      },
                      m.trust(iconPark.getIcon(
                        "Check",
                        {
                          fill: getColor("main").front,
                          size: `${getSize(4)}rem`
                        }
                      ))
                    )
                  ]
                ),

                // 页内查找按钮
                m(
                  "button",
                  {
                    type: "button",
                    title: trs(
                      "浏览器/工具栏/查找",
                      {
                        cn: `页内查找 (${modKeyLabelStr}F)`,
                        en: `Find in Page (${modKeyLabelStr}F)`
                      }
                    ),
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      padding: `${getSize(1)}rem`,
                      background: showFindBarBool ? getColor("main").back : "transparent",
                      color: showFindBarBool ? getColor("main").front : getColor("gray_3").front,
                      border: "none",
                      borderRadius: `${getSize(8)}rem`,
                      cursor: "pointer"
                    },
                    onclick() {
                      if (showFindBarBool) {
                        closeFindBar()
                      } else {
                        openFindBar()
                      }
                    }
                  },
                  m.trust(iconPark.getIcon(
                    "Search",
                    {
                      fill: showFindBarBool ? getColor("main").front : getColor("gray_3").front,
                      size: `${getSize(5)}rem`
                    }
                  ))
                ),

                // 下载管理器按钮（有进行中任务时带计数角标）
                m(
                  "button",
                  {
                    type: "button",
                    title: trs(
                      "浏览器/工具栏/下载",
                      {
                        cn: "下载管理器",
                        en: "Downloads"
                      }
                    ),
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      gap: `${getSize(0.5)}rem`,
                      padding: `${getSize(1)}rem`,
                      background: downloadArr.some(d => d.state === "progressing") ? getColor("main").back : "transparent",
                      color: downloadArr.some(d => d.state === "progressing") ? getColor("main").front : getColor("gray_3").front,
                      border: "none",
                      borderRadius: `${getSize(8)}rem`,
                      cursor: "pointer"
                    },
                    onclick() {
                      openDownloadManager()
                    }
                  },
                  [
                    m.trust(iconPark.getIcon(
                      "Download",
                      {
                        fill: downloadArr.some(d => d.state === "progressing") ? getColor("main").front : getColor("gray_3").front,
                        size: `${getSize(5)}rem`
                      }
                    )),
                    downloadArr.some(d => d.state === "progressing")
                      ? m(
                        "span",
                        {
                          style: {
                            fontSize: `${getSize(3)}rem`
                          }
                        },
                        `${downloadArr.filter(d => d.state === "progressing").length}`
                      )
                      : null
                  ]
                ),

                // 静音切换按钮
                m(
                  "button",
                  {
                    type: "button",
                    title: isMutedBool
                      ? trs(
                        "浏览器/工具栏/取消静音",
                        {
                          cn: "取消静音",
                          en: "Unmute"
                        }
                      )
                      : trs(
                        "浏览器/工具栏/静音",
                        {
                          cn: "静音",
                          en: "Mute"
                        }
                      ),
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      padding: `${getSize(1)}rem`,
                      background: isMutedBool ? getColor("pink_1").back : "transparent",
                      color: isMutedBool ? getColor("pink_1").front : getColor("gray_3").front,
                      border: "none",
                      borderRadius: `${getSize(8)}rem`,
                      cursor: "pointer"
                    },
                    onclick(e) {
                      e.stopPropagation()
                      toggleMute()
                    }
                  },
                  m(
                    "span",
                    {
                      style: {
                        display: "inline-flex",
                        alignItems: "center",
                        pointerEvents: "none"
                      }
                    },
                    m.trust(iconPark.getIcon(
                      isMutedBool ? "VolumeMute" : "VolumeNotice",
                      {
                        fill: isMutedBool ? getColor("pink_1").front : getColor("gray_3").front,
                        size: `${getSize(5)}rem`
                      }
                    ))
                  )
                ),

                // 开发者工具按钮
                m(
                  "button",
                  {
                    type: "button",
                    title: trs(
                      "浏览器/工具栏/开发者工具",
                      {
                        cn: "开发者工具",
                        en: "DevTools"
                      }
                    ),
                    style: {
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      flexShrink: 0,
                      padding: `${getSize(1)}rem`,
                      background: "transparent",
                      color: getColor("gray_3").front,
                      border: "none",
                      borderRadius: `${getSize(8)}rem`,
                      cursor: "pointer"
                    },
                    onclick() {
                      toggleDevTools()
                    }
                  },
                  m.trust(iconPark.getIcon(
                    "Code",
                    {
                      fill: getColor("gray_3").front,
                      size: `${getSize(5)}rem`
                    }
                  ))
                )
              ]
            )
            : null,

          // 主视口区域（Webview + 加载失败错误遮罩 + 经典底部查找条）
          m(
            "",
            {
              style: {
                flex: 1,
                minHeight: 0,
                position: "relative",
                background: getColor("gray_1").back,
                color: getColor("gray_1").front
              }
            },
            [
              m(
                "webview",
                {
                  src: urlStr,
                  partition: "persist:browser",
                  style: {
                    width: "100%",
                    height: "100%"
                  },
                  allowpopups: true,
                  onbeforeupdate() {
                    return false
                  },
                  oncreate({ dom }) {
                    webviewDom = dom
                    const bindWebviewEvent = (eventStr, handlerFn) => {
                      dom.addEventListener(eventStr, handlerFn)
                      webviewListenerArr.push({
                        eventStr,
                        handlerFn
                      })
                    }

                    const syncAppData = async (patchObj) => {
                      try {
                        await settingData.fnCall("appUpdateData", [
                          appId,
                          patchObj
                        ])
                      } catch (err) {
                        console.error("[BrowserFrontend] 同步浏览器状态失败:", err)
                      }
                    }

                    bindWebviewEvent("did-start-loading", () => {
                      isLoadingBool = true
                      loadErrorStr = ""
                      m.redraw()
                    })
                    bindWebviewEvent("dom-ready", async () => {
                      canGoBackBool = dom.canGoBack()
                      canGoForwardBool = dom.canGoForward()
                      try {
                        await settingData.fnCall("appDispatch", [
                          appId,
                          "registerWebContents",
                          {
                            webContentsId: dom.getWebContentsId()
                          }
                        ])
                      } catch (err) {
                        console.error("[BrowserFrontend] 注册浏览器实例映射失败:", err)
                      }
                      if (zoomFactorNum !== 1) {
                        try {
                          dom.setZoomFactor(zoomFactorNum)
                        } catch (err) {
                          console.error("[BrowserFrontend] 恢复缩放失败:", err)
                        }
                      }
                      if (isMutedBool) {
                        try {
                          await settingData.fnCall("appDispatch", [
                            appId,
                            "setMuted",
                            {
                              webContentsId: dom.getWebContentsId(),
                              muted: true
                            }
                          ])
                        } catch (err) {
                          console.error("[BrowserFrontend] 恢复静音失败:", err)
                        }
                      }
                      if (isLoadingBool) {
                        isLoadingBool = false
                        resolveLoad({
                          ok: true
                        })
                      }
                      m.redraw()
                    })
                    bindWebviewEvent("did-fail-load", (e) => {
                      if (e.errorCode === -3 || !e.isMainFrame) {
                        return
                      }
                      isLoadingBool = false
                      loadErrorStr = `${e.errorDescription} (${e.errorCode})`
                      resolveLoad({
                        ok: false,
                        msg: loadErrorStr
                      })
                      m.redraw()
                    })
                    bindWebviewEvent("did-stop-loading", () => {
                      canGoBackBool = dom.canGoBack()
                      canGoForwardBool = dom.canGoForward()
                      if (isLoadingBool) {
                        isLoadingBool = false
                        resolveLoad({
                          ok: true
                        })
                      }
                      m.redraw()
                    })
                    bindWebviewEvent("did-navigate", (e) => {
                      inputUrlStr = e.url
                      canGoBackBool = dom.canGoBack()
                      canGoForwardBool = dom.canGoForward()
                      m.redraw()
                      syncAppData({
                        url: e.url
                      })
                    })
                    bindWebviewEvent("did-redirect-navigation", (e) => {
                      inputUrlStr = e.url
                      canGoBackBool = dom.canGoBack()
                      canGoForwardBool = dom.canGoForward()
                      m.redraw()
                      syncAppData({
                        url: e.url
                      })
                    })
                    bindWebviewEvent("did-navigate-in-page", () => {
                      canGoBackBool = dom.canGoBack()
                      canGoForwardBool = dom.canGoForward()
                      m.redraw()
                    })
                    bindWebviewEvent("page-title-updated", (e) => {
                      if (vnode.attrs.noticeConfig) {
                        vnode.attrs.noticeConfig.tip = e.title
                        m.redraw()
                      }
                      syncAppData({
                        title: e.title
                      })
                    })
                    bindWebviewEvent("update-target-url", (e) => {
                      hoverUrlStr = e.url || ""
                      m.redraw()
                    })
                    bindWebviewEvent("found-in-page", (e) => {
                      if (e.result) {
                        findActiveNum = e.result.activeMatchOrdinal || 0
                        findTotalNum = e.result.matches || 0
                        m.redraw()
                      }
                    })
                    bindWebviewEvent("enter-html-full-screen", () => {
                      isFullScreenBool = true
                      m.redraw()
                    })
                    bindWebviewEvent("leave-html-full-screen", () => {
                      isFullScreenBool = false
                      m.redraw()
                    })
                  }
                }
              ),

              // 加载失败错误遮罩页
              loadErrorStr
                ? m(
                  "",
                  {
                    style: {
                      position: "absolute",
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: `${getSize(6)}rem`,
                      gap: `${getSize(3)}rem`,
                      background: getColor("gray_3").back,
                      color: getColor("gray_3").front,
                      textAlign: "center",
                      zIndex: 10
                    }
                  },
                  [
                    m.trust(iconPark.getIcon(
                      "Attention",
                      {
                        fill: getColor("gray_3").front,
                        size: `${getSize(8)}rem`
                      }
                    )),
                    m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(5)}rem`
                        }
                      },
                      trs(
                        "浏览器/错误页/标题",
                        {
                          cn: "无法访问此页面",
                          en: "Unable to load this page"
                        }
                      )
                    ),
                    m(
                      "",
                      {
                        style: {
                          fontSize: `${getSize(3)}rem`,
                          opacity: 0.75,
                          wordBreak: "break-all"
                        }
                      },
                      `${inputUrlStr}\n${loadErrorStr}`
                    ),
                    m(
                      Box,
                      {
                        isBtn: true,
                        color: "main",
                        style: {
                          padding: `${getSize(1)}rem ${getSize(4)}rem`,
                          borderRadius: `${getSize(8)}rem`,
                          cursor: "pointer"
                        },
                        onclick: () => {
                          loadErrorStr = ""
                          navigateTo(inputUrlStr)
                        }
                      },
                      trs(
                        "浏览器/错误页/重试",
                        {
                          cn: "重新加载",
                          en: "Retry"
                        }
                      )
                    )
                  ]
                )
                : null,

              // 经典火狐底部页内查找条（仅在回车或点击上下按钮时触发 findInPage，杜绝 Electron 输入法卡死）
              showFindBarBool
                ? m(
                  "",
                  {
                    style: {
                      position: "absolute",
                      left: `${getSize(2)}rem`,
                      right: `${getSize(2)}rem`,
                      bottom: `${getSize(2)}rem`,
                      maxWidth: `${getSize(90)}rem`,
                      display: "flex",
                      alignItems: "center",
                      gap: `${getSize(1)}rem`,
                      padding: `${getSize(1)}rem ${getSize(2)}rem`,
                      background: getColor("gray_3").back,
                      color: getColor("gray_3").front,
                      border: `${getSize(0.25)}rem solid ${getColor("gray_3").front}33`,
                      borderRadius: `${getSize(8)}rem`,
                      boxShadow: `0 ${getSize(1)}rem ${getSize(4)}rem rgba(0, 0, 0, 0.15)`,
                      zIndex: 20
                    }
                  },
                  [
                    m(
                      "input",
                      {
                        placeholder: trs(
                          "浏览器/查找/占位",
                          {
                            cn: "输入关键词后按回车查找...",
                            en: "Type and press Enter to find..."
                          }
                        ),
                        value: findTextStr,
                        style: {
                          flex: 1,
                          minWidth: 0,
                          padding: `${getSize(0.5)}rem ${getSize(2)}rem`,
                          border: `${getSize(0.25)}rem solid ${getColor("gray_3").front}33`,
                          borderRadius: `${getSize(8)}rem`,
                          background: getColor("brown_4").back,
                          color: getColor("brown_4").front,
                          fontSize: `${getSize(3)}rem`,
                          outline: "none"
                        },
                        oncreate({ dom }) {
                          findInputDom = dom
                        },
                        oncompositionstart() {
                          isFindComposingBool = true
                        },
                        oncompositionend() {
                          isFindComposingBool = false
                          clearTimeout(findDebounceTimerNum)
                          runFindInPage(true, false)
                        },
                        oninput(e) {
                          findTextStr = e.target.value
                          if (isFindComposingBool) {
                            return
                          }
                          clearTimeout(findDebounceTimerNum)
                          findDebounceTimerNum = setTimeout(() => {
                            runFindInPage(true, false)
                          }, 150)
                        },
                        onkeydown(e) {
                          if (e.isComposing || e.keyCode === 229) {
                            return
                          }
                          if (e.key === "Enter") {
                            e.preventDefault()
                            clearTimeout(findDebounceTimerNum)
                            runFindInPage(!e.shiftKey, true)
                          } else if (e.key === "Escape") {
                            e.preventDefault()
                            closeFindBar()
                          }
                        }
                      }
                    ),
                    m(
                      "span",
                      {
                        style: {
                          fontSize: `${getSize(3)}rem`,
                          opacity: 0.75,
                          whiteSpace: "nowrap",
                          flexShrink: 0
                        }
                      },
                      `${findActiveNum} / ${findTotalNum}`
                    ),
                    m(
                      "button",
                      {
                        type: "button",
                        title: trs(
                          "浏览器/查找/上一个",
                          {
                            cn: "上一个",
                            en: "Previous"
                          }
                        ),
                        style: {
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          padding: `${getSize(0.5)}rem`,
                          background: "transparent",
                          border: "none",
                          cursor: "pointer"
                        },
                        onclick() {
                          clearTimeout(findDebounceTimerNum)
                          runFindInPage(false, true)
                        }
                      },
                      m.trust(iconPark.getIcon(
                        "Up",
                        {
                          fill: getColor("gray_3").front,
                          size: `${getSize(4)}rem`
                        }
                      ))
                    ),
                    m(
                      "button",
                      {
                        type: "button",
                        title: trs(
                          "浏览器/查找/下一个",
                          {
                            cn: "下一个",
                            en: "Next"
                          }
                        ),
                        style: {
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          padding: `${getSize(0.5)}rem`,
                          background: "transparent",
                          border: "none",
                          cursor: "pointer"
                        },
                        onclick() {
                          clearTimeout(findDebounceTimerNum)
                          runFindInPage(true, true)
                        }
                      },
                      m.trust(iconPark.getIcon(
                        "Down",
                        {
                          fill: getColor("gray_3").front,
                          size: `${getSize(4)}rem`
                        }
                      ))
                    ),
                    m(
                      "button",
                      {
                        type: "button",
                        title: trs(
                          "浏览器/查找/关闭",
                          {
                            cn: "关闭",
                            en: "Close"
                          }
                        ),
                        style: {
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                          padding: `${getSize(0.5)}rem`,
                          background: "transparent",
                          border: "none",
                          cursor: "pointer"
                        },
                        onclick() {
                          closeFindBar()
                        }
                      },
                      m.trust(iconPark.getIcon(
                        "Close",
                        {
                          fill: getColor("gray_3").front,
                          size: `${getSize(4)}rem`
                        }
                      ))
                    )
                  ]
                )
                : null
            ]
          ),

          // 经典迷你火狐底部状态栏（悬停链接预览 + 下载简报 + 缩放比例）
          (!isFullScreenBool && showStatusBarBool)
            ? m(
              "",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: `${getSize(0.5)}rem ${getSize(2)}rem`,
                  gap: `${getSize(2)}rem`,
                  background: getColor("gray_3").back,
                  color: getColor("gray_3").front,
                  borderTop: `${getSize(0.25)}rem solid ${getColor("gray_3").front}22`,
                  fontSize: `${getSize(3)}rem`,
                  flexShrink: 0
                }
              },
              [
                m(
                  "span",
                  {
                    style: {
                      flex: 1,
                      minWidth: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                      opacity: 0.75
                    }
                  },
                  hoverUrlStr || (
                    isLoadingBool
                      ? trs(
                        "浏览器/状态栏/加载中",
                        {
                          cn: "正在加载...",
                          en: "Loading..."
                        }
                      )
                      : loadErrorStr
                        ? trs(
                          "浏览器/状态栏/加载失败",
                          {
                            cn: "加载失败",
                            en: "Load failed"
                          }
                        )
                        : trs(
                          "浏览器/状态栏/就绪",
                          {
                            cn: "就绪",
                            en: "Done"
                          }
                        )
                  )
                ),
                m(
                  "",
                  {
                    style: {
                      display: "flex",
                      alignItems: "center",
                      gap: `${getSize(2)}rem`,
                      flexShrink: 0
                    }
                  },
                  [
                    downloadArr.length > 0
                      ? m(
                        "span",
                        {
                          style: {
                            cursor: "pointer",
                            opacity: 0.85,
                            whiteSpace: "nowrap"
                          },
                          onclick: () => openDownloadManager()
                        },
                        downloadArr[0].state === "progressing"
                          ? trs(
                            "浏览器/状态栏/下载中",
                            {
                              cn: `下载中: ${downloadArr[0].filename}`,
                              en: `Downloading: ${downloadArr[0].filename}`
                            }
                          )
                          : trs(
                            "浏览器/状态栏/最近下载",
                            {
                              cn: `已下载: ${downloadArr[0].filename}`,
                              en: `Downloaded: ${downloadArr[0].filename}`
                            }
                          )
                      )
                      : null,
                    m(
                      "span",
                      {
                        title: trs(
                          "浏览器/状态栏/点击重置缩放",
                          {
                            cn: "点击重置为 100%",
                            en: "Click to reset to 100%"
                          }
                        ),
                        style: {
                          cursor: "pointer",
                          opacity: 0.8,
                          whiteSpace: "nowrap"
                        },
                        onclick: () => applyZoom(1)
                      },
                      `${Math.round(zoomFactorNum * 100)}%`
                    )
                  ]
                )
              ]
            )
            : null
        ]
      )
    }
  }
}
