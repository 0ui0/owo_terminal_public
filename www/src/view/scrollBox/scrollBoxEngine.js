// ScrollBox 核心引擎：虚拟窗口区间、局部锚点相机、同帧 0 跳变校准、扩窗与迟滞带裁剪

const INIT_BATCH = 16
const EXPAND_STEP = 2
const MAX_MOUNTED_ITEMS = 80
const BUFFER_PX = 400
const TRIM_SAFETY_PX = 600
const TRIM_PX = 3600
const KEEP_PX = 1800
const FOOTER_ANCHOR_KEY = "__scrollBox_footer__"

export default ({
  instanceIdStr = ""
} = {}) => {
  let onVisualSyncFn = null
  let onStopPhysicsFn = null
  let onBoundaryHitFn = null
  let isBarIdleFn = () => true
  let viewportDom = null
  let trackDom = null
  let latestAttrs = {}
  let destroyedBool = false
  let initializedBool = false

  // 渲染窗口与相机状态（100% 实例闭包隔离）
  let itemsArr = []
  let isChildrenModeBool = false
  let startNum = 0
  let endNum = -1
  let renderedStartNum = 0
  let renderedEndNum = -1
  let windowDirtyBool = false
  let lastExpandSideStr = ""
  let trackYNum = 0
  let viewportHNum = 0
  let viewportWNum = 0
  let trackHNum = 0
  let anchorKeyStr = ""
  let anchorIdxNum = -1
  let anchorOffsetNum = 0
  let atBottomBool = false
  let prevTotalNum = 0
  let prevGroupIdStr = ""
  let transformSuspendedBool = false

  // 已挂载卡片 DOM 索引表（key -> wrapper dom）与布局快照缓存（滚动热路径 0 次强制回流）
  const itemDomsMap = new Map()
  const itemMetricsMap = new Map()



  const getItemKey = (item, indexNum) => {
    if (isChildrenModeBool) {
      return item && item.key !== undefined && item.key !== null ? String(item.key) : `__idx_${indexNum}`
    }
    if (latestAttrs.getKey) {
      return String(latestAttrs.getKey(item, indexNum))
    }
    return item && item.key !== undefined ? String(item.key) : `__idx_${indexNum}`
  }

  const getKeyIndex = (keyStr) => {
    if (!keyStr || itemsArr.length === 0) {
      return -1
    }
    if (latestAttrs.findIndexByKey) {
      return latestAttrs.findIndexByKey(keyStr, itemsArr)
    }
    for (let iNum = 0; iNum < itemsArr.length; iNum++) {
      if (getItemKey(itemsArr[iNum], iNum) === keyStr) {
        return iNum
      }
    }
    return -1
  }

  const applyTrackTransform = () => {
    if (!trackDom) {
      return
    }
    if (transformSuspendedBool) {
      trackDom.style.transform = "none"
      return
    }
    const dprNum = window.devicePixelRatio || 1
    const snappedYNum = Math.round(trackYNum * dprNum) / dprNum
    trackDom.style.transform = `translate3d(0, ${snappedYNum}px, 0)`
  }

  const setAtBottom = (nextBool) => {
    if (nextBool) {
      anchorKeyStr = ""
      anchorIdxNum = -1
      anchorOffsetNum = 0
    }
    if (atBottomBool === nextBool) {
      return
    }
    atBottomBool = nextBool
    if (latestAttrs.onAtBottomChange) {
      latestAttrs.onAtBottomChange(nextBool)
    }
  }

  // 批量读取一次布局并刷新所有已挂载卡片快照（仅在 DOM 落盘与 ResizeObserver 时调用）
  const measureGeometry = () => {
    if (!viewportDom || !trackDom) {
      return false
    }
    viewportHNum = viewportDom.clientHeight
    viewportWNum = viewportDom.clientWidth
    trackHNum = trackDom.offsetHeight
    itemMetricsMap.clear()
    for (const [keyStr, dom] of itemDomsMap) {
      itemMetricsMap.set(keyStr, {
        topNum: dom.offsetTop,
        heightNum: Math.max(1, dom.offsetHeight)
      })
    }
    return viewportHNum > 0
  }

  // 在实际已挂载区间内扫描视口顶边与底边命中的卡片及卡片内比例（纯读缓存，0 次 DOM 回流）
  const scanVisibleInfo = () => {
    if (itemsArr.length === 0 || renderedEndNum < renderedStartNum || viewportHNum <= 0) {
      return {
        topIdxNum: 0,
        topFractionNum: 0,
        botIdxNum: 0,
        botFractionNum: 1,
        visibleCountNum: 1
      }
    }
    const safeStartNum = Math.max(0, renderedStartNum)
    const safeEndNum = Math.min(renderedEndNum, itemsArr.length - 1)
    let topIdxNum = safeEndNum
    let topFractionNum = 0
    let botIdxNum = safeStartNum
    let botFractionNum = 1
    let visibleCountNum = 0
    let foundTopBool = false

    for (let iNum = safeStartNum; iNum <= safeEndNum; iNum++) {
      const metric = itemMetricsMap.get(getItemKey(itemsArr[iNum], iNum))
      if (!metric) {
        continue
      }
      const cardTopNum = trackYNum + metric.topNum
      const cardHNum = metric.heightNum
      const cardBotNum = cardTopNum + cardHNum
      if (cardBotNum <= 0) {
        continue
      }
      if (!foundTopBool) {
        foundTopBool = true
        topIdxNum = iNum
        topFractionNum = Math.max(0, Math.min(1, -cardTopNum / cardHNum))
      }
      if (cardTopNum < viewportHNum) {
        visibleCountNum++
        botIdxNum = iNum
        botFractionNum = Math.max(0, Math.min(1, (viewportHNum - cardTopNum) / cardHNum))
      } else {
        break
      }
    }
    return {
      topIdxNum,
      topFractionNum,
      botIdxNum: foundTopBool ? botIdxNum : topIdxNum,
      botFractionNum: foundTopBool ? botFractionNum : 1,
      visibleCountNum: Math.max(1, visibleCountNum)
    }
  }

  // 从当前视口已挂载卡片（含 footer 审批卡）中挑选最稳妥的可见元素作为新锚点（纯读缓存）
  const sampleAnchor = () => {
    anchorKeyStr = ""
    anchorIdxNum = -1
    anchorOffsetNum = 0
    if (itemsArr.length === 0 || renderedEndNum < renderedStartNum || viewportHNum <= 0) {
      return
    }
    const safeStartNum = Math.max(0, renderedStartNum)
    const safeEndNum = Math.min(renderedEndNum, itemsArr.length - 1)
    const stickyInsetNum = latestAttrs.stickyTopPx ? latestAttrs.stickyTopPx : 0

    // 优先选取位于顶部悬浮栏下方的普通卡片；若都被 footer 顶到悬浮栏上方，则退而取视口内任意普通卡片
    let fallbackIdxNum = -1
    let fallbackKeyStr = ""
    let fallbackTopNum = 0
    for (let iNum = safeStartNum; iNum <= safeEndNum; iNum++) {
      const keyStr = getItemKey(itemsArr[iNum], iNum)
      const metric = itemMetricsMap.get(keyStr)
      if (!metric) {
        continue
      }
      const cardTopNum = trackYNum + metric.topNum
      const cardBotNum = cardTopNum + metric.heightNum
      if (cardBotNum <= 0 || cardTopNum >= viewportHNum) {
        continue
      }
      if (fallbackIdxNum < 0) {
        fallbackIdxNum = iNum
        fallbackKeyStr = keyStr
        fallbackTopNum = cardTopNum
      }
      if (cardBotNum > stickyInsetNum) {
        anchorKeyStr = keyStr
        anchorIdxNum = iNum
        anchorOffsetNum = cardTopNum
        return
      }
    }
    if (fallbackIdxNum >= 0) {
      anchorKeyStr = fallbackKeyStr
      anchorIdxNum = fallbackIdxNum
      anchorOffsetNum = fallbackTopNum
      return
    }

    // 若整个视口当前被 footer（如审批卡）占满，则直接以 footer 作为锚点，确保 0 跳变
    const footerMetric = itemMetricsMap.get(FOOTER_ANCHOR_KEY)
    if (footerMetric) {
      const footerTopNum = trackYNum + footerMetric.topNum
      const footerBotNum = footerTopNum + footerMetric.heightNum
      if (footerBotNum > 0 && footerTopNum < viewportHNum) {
        anchorKeyStr = FOOTER_ANCHOR_KEY
        anchorIdxNum = -1
        anchorOffsetNum = footerTopNum
      }
    }
  }

  // 若旧锚点已滚出视口，则换手到当前视口可见卡片（纯读缓存）
  const ensureVisibleAnchor = () => {
    if (atBottomBool || itemsArr.length === 0 || viewportHNum <= 0) {
      return
    }
    const metric = anchorKeyStr ? itemMetricsMap.get(anchorKeyStr) : null
    if (!metric) {
      sampleAnchor()
      return
    }
    const cardTopNum = trackYNum + metric.topNum
    const cardBotNum = cardTopNum + metric.heightNum
    if (cardBotNum < 0 || cardTopNum > viewportHNum) {
      sampleAnchor()
    } else {
      anchorOffsetNum = cardTopNum
    }
  }

  // 硬钳位边界（无 iOS 橡皮筋，严格基于当前已挂载 DOM 区间）
  const clampBoundaries = () => {
    const totalNum = itemsArr.length
    if (totalNum === 0 || viewportHNum <= 0) {
      trackYNum = 0
      return
    }
    const atTopEdgeBool = renderedStartNum === 0
    const atBottomEdgeBool = renderedEndNum >= totalNum - 1

    if (atTopEdgeBool && atBottomEdgeBool && trackHNum <= viewportHNum) {
      trackYNum = 0
      if (onStopPhysicsFn) {
        onStopPhysicsFn()
      }
      setAtBottom(true)
      return
    }

    let hitTopBool = false
    let hitBottomBool = false

    if (atTopEdgeBool && trackYNum > 0) {
      trackYNum = 0
      hitTopBool = true
    }

    const minTrackYNum = viewportHNum - trackHNum
    if (atBottomEdgeBool && trackHNum >= viewportHNum && trackYNum < minTrackYNum) {
      trackYNum = minTrackYNum
      hitBottomBool = true
      setAtBottom(true)
    }

    if ((hitTopBool || hitBottomBool) && onBoundaryHitFn) {
      onBoundaryHitFn(hitTopBool, hitBottomBool)
    }
  }

  // 像素余量自检：不足 BUFFER_PX 则扩窗，超过 TRIM_PX 且满足安全守卫则裁剪
  // 带有 windowDirtyBool 单飞锁与同侧禁裁保护，彻底杜绝“刚扩完立刻被剪”的乒乓循环
  const checkWindowBalance = (allowSameSideTrimBool = false) => {
    const totalNum = itemsArr.length
    if (windowDirtyBool || totalNum === 0 || viewportHNum <= 0 || renderedEndNum < renderedStartNum) {
      return false
    }

    const topReserveNum = -trackYNum
    const bottomReserveNum = (trackYNum + trackHNum) - viewportHNum
    let nextStartNum = renderedStartNum
    let nextEndNum = renderedEndNum
    const mountedCountNum = renderedEndNum - renderedStartNum + 1
    const blockedTrimSideStr = allowSameSideTrimBool ? "" : lastExpandSideStr

    // 1. 扩窗判定（受最大挂载上限保护）
    if (topReserveNum < BUFFER_PX && nextStartNum > 0 && mountedCountNum < MAX_MOUNTED_ITEMS) {
      nextStartNum = Math.max(0, nextStartNum - EXPAND_STEP)
    }
    if (bottomReserveNum < BUFFER_PX && nextEndNum < totalNum - 1 && (nextEndNum - nextStartNum + 1) < MAX_MOUNTED_ITEMS) {
      nextEndNum = Math.min(totalNum - 1, nextEndNum + EXPAND_STEP)
    }

    const expandedTopBool = nextStartNum < renderedStartNum
    const expandedBottomBool = nextEndNum > renderedEndNum

    // 2. 裁剪判定（带 TRIM_SAFETY_PX 安全守卫，且禁止立刻裁剪刚扩窗的同一侧）
    if (nextStartNum === renderedStartNum && blockedTrimSideStr !== "top" && topReserveNum > TRIM_PX) {
      let remTopNum = topReserveNum
      while (nextStartNum < nextEndNum && remTopNum > KEEP_PX) {
        const keyStr = getItemKey(itemsArr[nextStartNum], nextStartNum)
        if (!atBottomBool && keyStr === anchorKeyStr) {
          break
        }
        const metric = itemMetricsMap.get(keyStr)
        if (!metric) {
          break
        }
        const cardHNum = metric.heightNum
        if (remTopNum - cardHNum < TRIM_SAFETY_PX) {
          break
        }
        remTopNum -= cardHNum
        nextStartNum++
      }
    }

    if (nextEndNum === renderedEndNum && blockedTrimSideStr !== "bottom" && bottomReserveNum > TRIM_PX) {
      let remBotNum = bottomReserveNum
      while (nextEndNum > nextStartNum && remBotNum > KEEP_PX) {
        const keyStr = getItemKey(itemsArr[nextEndNum], nextEndNum)
        if (!atBottomBool && keyStr === anchorKeyStr) {
          break
        }
        const metric = itemMetricsMap.get(keyStr)
        if (!metric) {
          break
        }
        const cardHNum = metric.heightNum
        if (remBotNum - cardHNum < TRIM_SAFETY_PX) {
          break
        }
        remBotNum -= cardHNum
        nextEndNum--
      }
    }

    if (nextStartNum !== renderedStartNum || nextEndNum !== renderedEndNum) {
      if (!atBottomBool) {
        ensureVisibleAnchor()
      }
      lastExpandSideStr = expandedTopBool ? "top" : (expandedBottomBool ? "bottom" : "")
      startNum = nextStartNum
      endNum = nextEndNum
      windowDirtyBool = true
      return true
    }
    lastExpandSideStr = ""
    return false
  }

  const notifyRangeChange = (canEvictBool) => {
    if (latestAttrs.onRangeChange) {
      latestAttrs.onRangeChange(renderedStartNum, renderedEndNum, canEvictBool)
    }
  }

  // 施加纵向位移（热路径 0 次强制布局回流，纯算术 + GPU translate3d）
  const applyDeltaY = (dyNum) => {
    if (itemsArr.length === 0 || Math.abs(dyNum) < 0.01) {
      return
    }
    if (viewportHNum <= 0 && !measureGeometry()) {
      return
    }
    if (dyNum > 0.2 && atBottomBool && (renderedStartNum > 0 || trackHNum > viewportHNum + 1)) {
      setAtBottom(false)
      sampleAnchor()
    }

    trackYNum += dyNum
    clampBoundaries()
    applyTrackTransform()

    if (!atBottomBool) {
      ensureVisibleAnchor()
    }

    if (onVisualSyncFn) {
      onVisualSyncFn(scanVisibleInfo())
    }

    if (checkWindowBalance(true)) {
      m.redraw()
    } else if (!windowDirtyBool) {
      notifyRangeChange(isBarIdleFn())
    }
  }

  // 跳转到指定逻辑下标（支持瞬移到当前窗口外）
  const scrollToIndex = (indexNum, offsetPxNum = 0) => {
    const totalNum = itemsArr.length
    if (totalNum === 0) {
      return
    }
    if (onStopPhysicsFn) {
      onStopPhysicsFn()
    }
    const safeIdxNum = Math.max(0, Math.min(totalNum - 1, Math.round(indexNum)))
    const halfNum = INIT_BATCH >> 1
    startNum = Math.max(0, safeIdxNum - halfNum)
    endNum = Math.min(totalNum - 1, Math.max(startNum + INIT_BATCH - 1, safeIdxNum + halfNum))
    anchorKeyStr = getItemKey(itemsArr[safeIdxNum], safeIdxNum)
    anchorIdxNum = safeIdxNum
    anchorOffsetNum = offsetPxNum
    windowDirtyBool = true
    setAtBottom(false)
    m.redraw()
  }

  const scrollToBottom = () => {
    if (onStopPhysicsFn) {
      onStopPhysicsFn()
    }
    const totalNum = itemsArr.length
    setAtBottom(true)
    anchorKeyStr = ""
    anchorIdxNum = -1
    anchorOffsetNum = 0
    if (totalNum > 0) {
      endNum = totalNum - 1
      startNum = Math.max(0, endNum - INIT_BATCH + 1)
    } else {
      startNum = 0
      endNum = -1
    }
    windowDirtyBool = true
    m.redraw()
  }

  const scrollToTop = () => {
    if (onStopPhysicsFn) {
      onStopPhysicsFn()
    }
    const totalNum = itemsArr.length
    setAtBottom(false)
    if (totalNum > 0) {
      startNum = 0
      endNum = Math.min(totalNum - 1, INIT_BATCH - 1)
      anchorKeyStr = getItemKey(itemsArr[0], 0)
      anchorIdxNum = 0
      anchorOffsetNum = 0
      trackYNum = 0
    }
    windowDirtyBool = true
    m.redraw()
  }

  const scrollToKey = async (keyStr, offsetPxNum = 0) => {
    try {
      const idxNum = getKeyIndex(keyStr)
      if (idxNum >= 0) {
        scrollToIndex(idxNum, offsetPxNum)
        return true
      }
      if (!latestAttrs.onResolveKey) {
        return false
      }
      const requestGroupIdStr = prevGroupIdStr
      const resolvedItemsArr = await latestAttrs.onResolveKey(keyStr)
      if (destroyedBool || prevGroupIdStr !== requestGroupIdStr || !Array.isArray(resolvedItemsArr)) {
        return false
      }
      itemsArr = resolvedItemsArr
      prevTotalNum = itemsArr.length
      const nextIdxNum = getKeyIndex(keyStr)
      if (nextIdxNum < 0) {
        return false
      }
      scrollToIndex(nextIdxNum, offsetPxNum)
      return true
    } catch (err) {
      console.error("[scrollBoxEngine] scrollToKey 定位失败:", err)
      return false
    }
  }

  // 同帧校准出口（oncreate / onupdate 与 ResizeObserver 共用）
  const syncAfterDomUpdate = () => {
    if (destroyedBool || !measureGeometry()) {
      return
    }
    const totalNum = itemsArr.length
    if (totalNum === 0) {
      trackYNum = 0
      applyTrackTransform()
      if (onVisualSyncFn) {
        onVisualSyncFn()
      }
      return
    }

    // 1. 锚点同帧校准（0px 跳变核心）
    if (atBottomBool) {
      trackYNum = trackHNum <= viewportHNum && renderedStartNum === 0
        ? 0
        : viewportHNum - trackHNum
    } else if (anchorKeyStr) {
      const anchorMetric = itemMetricsMap.get(anchorKeyStr)
      if (anchorMetric) {
        trackYNum = anchorOffsetNum - anchorMetric.topNum
      } else {
        sampleAnchor()
      }
    }

    clampBoundaries()
    applyTrackTransform()
    if (onVisualSyncFn) {
      onVisualSyncFn(scanVisibleInfo())
    }

    // 2. 像素余量自检（铺满视口闭环 + 迟滞带裁剪）
    if (checkWindowBalance()) {
      m.redraw()
      return
    }

    // 3. 通知外部数据源当前窗口（驱动 rowsSource 单飞拉页与远页淘汰）
    notifyRangeChange(isBarIdleFn())
  }

  // 实例级 ResizeObserver：卡片展开/折叠/图片加载/窗口缩放时自动触发同帧 0 跳变校准
  const resizeObserver = new ResizeObserver(() => {
    if (destroyedBool || windowDirtyBool || !viewportDom || !trackDom) {
      return
    }
    const prevWNum = viewportWNum
    const prevHNum = viewportHNum
    syncAfterDomUpdate()
    if (Math.abs(viewportWNum - prevWNum) >= 1 || Math.abs(viewportHNum - prevHNum) >= 1) {
      m.redraw()
    }
  })

  // 同步外部列表长度/切换群组时的窗口边界
  const syncItems = (attrs, childrenArr, onGroupChangeFn = null) => {
    latestAttrs = attrs
    const nextGroupIdStr = attrs.groupId || attrs.id || ""
    if (nextGroupIdStr !== prevGroupIdStr) {
      const oldGroupIdStr = prevGroupIdStr
      prevGroupIdStr = nextGroupIdStr
      if (onGroupChangeFn) {
        onGroupChangeFn(oldGroupIdStr, nextGroupIdStr)
      }
      initializedBool = false
      if (onStopPhysicsFn) {
        onStopPhysicsFn()
      }
      itemDomsMap.clear()
      itemMetricsMap.clear()
      renderedStartNum = 0
      renderedEndNum = -1
      windowDirtyBool = false
      anchorKeyStr = ""
      anchorIdxNum = -1
      anchorOffsetNum = 0
      trackYNum = 0
      prevTotalNum = 0
    }

    if (Array.isArray(attrs.items)) {
      isChildrenModeBool = false
      itemsArr = attrs.items
    } else {
      isChildrenModeBool = true
      itemsArr = Array.isArray(childrenArr)
        ? childrenArr.flat().filter((v) => v !== null && v !== undefined && v !== false)
        : []
    }

    const totalNum = itemsArr.length
    if (totalNum === 0) {
      startNum = 0
      endNum = -1
      renderedStartNum = 0
      renderedEndNum = -1
      prevTotalNum = 0
      return
    }

    const startFromBottomBool = attrs.initialPosition === "bottom"

    // 首次有数据到达或列表被清空重置
    if (!initializedBool || prevTotalNum === 0) {
      initializedBool = true
      if (startFromBottomBool) {
        endNum = totalNum - 1
        startNum = Math.max(0, endNum - INIT_BATCH + 1)
        atBottomBool = true
        anchorKeyStr = ""
        anchorIdxNum = -1
        anchorOffsetNum = 0
      } else {
        startNum = 0
        endNum = Math.min(totalNum - 1, INIT_BATCH - 1)
        atBottomBool = false
        anchorKeyStr = getItemKey(itemsArr[0], 0)
        anchorIdxNum = 0
        anchorOffsetNum = 0
      }
      prevTotalNum = totalNum
      return
    }

    // 总数变化时按锚点位移平移区间，尽量保留视口内已挂载卡片不重建
    if (totalNum !== prevTotalNum) {
      if (atBottomBool || anchorKeyStr === FOOTER_ANCHOR_KEY) {
        const spanNum = Math.max(INIT_BATCH, endNum - startNum + 1)
        endNum = totalNum - 1
        startNum = Math.max(0, endNum - spanNum + 1)
      } else if (anchorKeyStr) {
        const newAnchorIdxNum = getKeyIndex(anchorKeyStr)
        if (newAnchorIdxNum >= 0) {
          const shiftNum = anchorIdxNum >= 0 ? (newAnchorIdxNum - anchorIdxNum) : 0
          startNum = Math.max(0, Math.min(newAnchorIdxNum, startNum + shiftNum))
          endNum = Math.min(totalNum - 1, Math.max(newAnchorIdxNum, endNum + shiftNum))
          anchorIdxNum = newAnchorIdxNum
        } else {
          startNum = Math.max(0, Math.min(startNum, totalNum - 1))
          endNum = Math.max(startNum, Math.min(endNum, totalNum - 1))
        }
      } else {
        startNum = Math.max(0, Math.min(startNum, totalNum - 1))
        endNum = Math.max(startNum, Math.min(endNum, totalNum - 1))
      }
      prevTotalNum = totalNum
    }
  }

  return {
    instanceIdStr,
    groupIdStr: "",
    setHooks: (hooksObj) => {
      onVisualSyncFn = hooksObj.onVisualSyncFn || null
      onStopPhysicsFn = hooksObj.onStopPhysicsFn || null
      onBoundaryHitFn = hooksObj.onBoundaryHitFn || null
      isBarIdleFn = hooksObj.isBarIdleFn || (() => true)
    },
    getState: () => ({
      viewportDom,
      trackDom,
      latestAttrs,
      itemsArr,
      isChildrenModeBool,
      startNum,
      endNum,
      renderedStartNum,
      renderedEndNum,
      windowDirtyBool,
      trackYNum,
      viewportHNum,
      viewportWNum,
      trackHNum,
      atBottomBool,
      transformSuspendedBool,
      destroyedBool
    }),
    getViewportDom: () => viewportDom,
    getTrackDom: () => trackDom,
    isAtBottom: () => atBottomBool,
    collectProtectedPages: (rows, protectedSet) => {
      if (latestAttrs.collectProtectedPages) {
        latestAttrs.collectProtectedPages(rows, itemsArr, renderedStartNum, renderedEndNum, protectedSet)
      }
    },
    setPrevGroupId: (groupIdStr) => {
      prevGroupIdStr = groupIdStr
    },
    getItemKey,
    getKeyIndex,
    scanVisibleInfo,
    syncItems,
    markRenderedWindow: () => {
      renderedStartNum = startNum
      renderedEndNum = endNum
    },
    setViewportDom: (dom) => {
      if (viewportDom !== dom) {
        if (viewportDom) {
          resizeObserver.unobserve(viewportDom)
        }
        viewportDom = dom
        if (dom) {
          resizeObserver.observe(dom)
        }
      }
    },
    commitDomUpdate: () => {
      windowDirtyBool = false
      syncAfterDomUpdate()
    },
    mountTrack: (dom) => {
      trackDom = dom
      resizeObserver.observe(dom)
    },
    updateTrack: (dom) => {
      trackDom = dom
    },
    unmountTrack: (dom) => {
      resizeObserver.unobserve(dom)
      if (trackDom === dom) {
        trackDom = null
      }
    },
    mountItemDom: (keyStr, dom) => {
      itemDomsMap.set(keyStr, dom)
      resizeObserver.observe(dom)
    },
    updateItemDom: (keyStr, dom) => {
      itemDomsMap.set(keyStr, dom)
    },
    unmountItemDom: (keyStr, dom) => {
      if (itemDomsMap.get(keyStr) === dom) {
        itemDomsMap.delete(keyStr)
      }
      resizeObserver.unobserve(dom)
    },
    applyDeltaY,
    scrollToIndex,
    scrollToBottom,
    scrollToTop,
    scrollToKey,
    setTransformSuspended: (suspendedBool) => {
      transformSuspendedBool = Boolean(suspendedBool)
      applyTrackTransform()
    },
    notifyRangeChange,
    destroy: () => {
      destroyedBool = true
      resizeObserver.disconnect()
      itemDomsMap.clear()
      itemMetricsMap.clear()
      viewportDom = null
      trackDom = null
      latestAttrs = {}
    }
  }
}
