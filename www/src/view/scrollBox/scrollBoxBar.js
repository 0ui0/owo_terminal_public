// ScrollBox 内置自绘滚动条标准 Mithril 闭包组件（严格单调进度 + 稳定滑块高度 + 滑块原生 Pointer 捕获与空白轨道纯点击定位）

import getColor from "../common/getColor.js"
import getSize from "../common/getSize.js"

const SCROLLBAR_LONG_PRESS_MS = 260
const SCROLLBAR_DRAG_THRESHOLD = 8
const SCROLLBAR_MIN_THUMB_PX = 40
const SCROLLBAR_MIN_RATIO = 0.08
const SCROLLBAR_MAX_RATIO = 0.45
const DRAG_JUMP_THROTTLE_MS = 50

export default () => {
  let latestAttrs = {}
  let barTrackDom = null
  let barThumbDom = null
  let barModeStr = "idle"
  let barVisibleBool = false
  let barPointerIdNum = -1
  let trackTapPointerIdNum = -1
  let trackTapStartXNum = 0
  let trackTapStartYNum = 0
  let barTrackHNum = 0
  let targetThumbTopNum = 0
  let displayThumbTopNum = 0
  let thumbInitializedBool = false
  let thumbRafIdNum = 0
  let thumbLastFrameAtNum = 0
  let barThumbHNum = SCROLLBAR_MIN_THUMB_PX
  let barStartXNum = 0
  let barStartYNum = 0
  let barLastYNum = 0
  let barGrabOffsetYNum = 0
  let barDragRatioNum = 0
  let barLongPressTimerNum = 0
  let dragJumpTimerNum = 0
  let lastDragJumpAtNum = 0
  let pendingDragRatioNum = -1

  const stopThumbRaf = () => {
    if (thumbRafIdNum) {
      cancelAnimationFrame(thumbRafIdNum)
      thumbRafIdNum = 0
    }
    thumbLastFrameAtNum = 0
  }

  const applyThumbTransform = () => {
    if (!barThumbDom) {
      return
    }
    const scaleNum = barModeStr === "custom" ? 1.03 : 1
    const yNum = Math.round(displayThumbTopNum * 100) / 100
    barThumbDom.style.transform = `translate3d(0, ${yNum}px, 0) scale(${scaleNum})`
    barThumbDom.style.height = `${barThumbHNum}px`
  }

  const ensureThumbRaf = () => {
    if (thumbRafIdNum) {
      return
    }
    thumbLastFrameAtNum = performance.now()
    const stepFn = (nowNum) => {
      thumbRafIdNum = 0
      const dtNum = Math.min(48, Math.max(1, nowNum - thumbLastFrameAtNum))
      thumbLastFrameAtNum = nowNum
      const diffNum = targetThumbTopNum - displayThumbTopNum
      if (Math.abs(diffNum) <= 0.25) {
        displayThumbTopNum = targetThumbTopNum
        applyThumbTransform()
        return
      }
      displayThumbTopNum += diffNum * Math.min(1, 0.24 * (dtNum / 16))
      applyThumbTransform()
      thumbRafIdNum = requestAnimationFrame(stepFn)
    }
    thumbRafIdNum = requestAnimationFrame(stepFn)
  }

  // 计算严格单调进度（above / (above + below)）与稳定滑块高度
  const computeMetrics = () => {
    const engine = latestAttrs.engine
    if (!engine) {
      return { ratioNum: 0, showBool: false }
    }
    const state = engine.getState()
    const totalNum = state.itemsArr.length
    const activeTrackHNum = barTrackHNum || state.viewportHNum
    if (totalNum === 0 || activeTrackHNum <= 0) {
      barThumbHNum = SCROLLBAR_MIN_THUMB_PX
      targetThumbTopNum = 0
      return { ratioNum: 0, showBool: false }
    }

    const vis = engine.scanVisibleInfo()
    const allMountedFitBool = state.renderedStartNum === 0
      && state.renderedEndNum >= totalNum - 1
      && state.trackHNum <= state.viewportHNum + 1
    if (allMountedFitBool && barModeStr === "idle") {
      return { ratioNum: 0, showBool: false }
    }

    let topPosNum = vis.topIdxNum + vis.topFractionNum
    let botPosNum = vis.botIdxNum + vis.botFractionNum
    let totalSpanNum = totalNum

    if (state.latestAttrs.getProgress) {
      const customObj = state.latestAttrs.getProgress({
        itemsArr: state.itemsArr,
        startNum: state.renderedStartNum,
        endNum: state.renderedEndNum,
        topIdxNum: vis.topIdxNum,
        topFractionNum: vis.topFractionNum,
        botIdxNum: vis.botIdxNum,
        botFractionNum: vis.botFractionNum,
        visibleCountNum: vis.visibleCountNum,
        totalNum,
        atBottomBool: state.atBottomBool
      })
      topPosNum = customObj.topPosNum
      botPosNum = customObj.botPosNum
      totalSpanNum = Math.max(1, customObj.totalNum)
    }

    let ratioNum = 0
    if (barModeStr === "normal") {
      ratioNum = barDragRatioNum
    } else if (state.atBottomBool) {
      ratioNum = 1
    } else if (state.renderedStartNum === 0 && state.trackYNum >= -0.5) {
      ratioNum = 0
    } else {
      const aboveNum = Math.max(0, topPosNum)
      const belowNum = Math.max(0, totalSpanNum - botPosNum)
      const sumNum = aboveNum + belowNum
      ratioNum = sumNum > 0.0001 ? Math.max(0, Math.min(1, aboveNum / sumNum)) : 0
    }

    // 滑块高度：基于固定总规模平滑映射到 [max(40px, 8%), 45%] 允许区间，加载历史页不缩水
    const thumbTotalNum = state.latestAttrs.thumbTotalCount > 0
      ? state.latestAttrs.thumbTotalCount
      : totalSpanNum
    const minThumbHNum = Math.max(SCROLLBAR_MIN_THUMB_PX, Math.round(activeTrackHNum * SCROLLBAR_MIN_RATIO))
    const maxThumbHNum = Math.max(minThumbHNum, Math.round(activeTrackHNum * SCROLLBAR_MAX_RATIO))
    const weightNum = 1 / (1 + Math.pow(Math.max(0, thumbTotalNum - 12) / 60, 0.65))
    barThumbHNum = Math.round(minThumbHNum + (maxThumbHNum - minThumbHNum) * weightNum)
    targetThumbTopNum = Math.max(0, Math.min(1, ratioNum)) * Math.max(0, activeTrackHNum - barThumbHNum)
    return { ratioNum, showBool: true }
  }

  // 直接同步滑块 DOM 位置（拖拽时 1:1 瞬时跟手，内容滚动时采用亚像素平滑阻尼追随，杜绝抽动）
  const syncThumbDom = () => {
    const engine = latestAttrs.engine
    if (!engine) {
      return
    }
    const state = engine.getState()
    const metrics = computeMetrics()
    const visibilityChangedBool = barVisibleBool !== metrics.showBool
    barVisibleBool = metrics.showBool
    if (metrics.showBool) {
      if (!thumbInitializedBool || barModeStr !== "idle") {
        thumbInitializedBool = true
        stopThumbRaf()
        displayThumbTopNum = targetThumbTopNum
        applyThumbTransform()
      } else if (Math.abs(targetThumbTopNum - displayThumbTopNum) <= 0.25) {
        displayThumbTopNum = targetThumbTopNum
        applyThumbTransform()
      } else {
        ensureThumbRaf()
      }
    }
    if (visibilityChangedBool && !state.windowDirtyBool) {
      m.redraw()
    }
  }

  const barRatioAt = (clientYNum, grabOffsetNum = barThumbHNum / 2) => {
    const engine = latestAttrs.engine
    const state = engine.getState()
    const activeHNum = barTrackHNum || state.viewportHNum
    if (!barTrackDom || activeHNum <= barThumbHNum) {
      return 0
    }
    const rect = barTrackDom.getBoundingClientRect()
    return Math.max(
      0,
      Math.min(1, (clientYNum - rect.top - grabOffsetNum) / Math.max(1, activeHNum - barThumbHNum))
    )
  }

  const buildBarContext = (clientXNum, clientYNum) => {
    const engine = latestAttrs.engine
    const state = engine.getState()
    const vis = engine.scanVisibleInfo()
    return {
      itemsArr: state.itemsArr,
      startNum: state.renderedStartNum,
      endNum: state.renderedEndNum,
      topIdxNum: vis.topIdxNum,
      visibleCountNum: vis.visibleCountNum,
      trackDom: barTrackDom,
      trackHNum: barTrackHNum || state.viewportHNum,
      thumbTopNum: displayThumbTopNum,
      thumbHNum: barThumbHNum,
      ratioNum: barDragRatioNum,
      clientXNum,
      clientYNum,
      jumpToIndex: engine.scrollToIndex,
      jumpToBottom: engine.scrollToBottom,
      jumpToTop: engine.scrollToTop
    }
  }

  const commitRatioJump = (ratioNum) => {
    const engine = latestAttrs.engine
    const state = engine.getState()
    const totalNum = state.itemsArr.length
    if (totalNum === 0) {
      return
    }
    const safeRatioNum = Math.max(0, Math.min(1, ratioNum))
    barDragRatioNum = safeRatioNum
    pendingDragRatioNum = -1
    lastDragJumpAtNum = performance.now()

    const barCfg = state.latestAttrs.scrollbar || null
    if (barCfg && barCfg.onDragRatio) {
      barCfg.onDragRatio(safeRatioNum, buildBarContext(barStartXNum, barLastYNum))
      return
    }
    if (safeRatioNum >= 0.995) {
      engine.scrollToBottom()
      return
    }
    if (safeRatioNum <= 0.005) {
      engine.scrollToTop()
      return
    }
    const vis = engine.scanVisibleInfo()
    const maxTopIdxNum = Math.max(0, totalNum - Math.max(1, vis.visibleCountNum))
    const targetIdxNum = Math.min(totalNum - 1, Math.round(safeRatioNum * maxTopIdxNum))
    const stickyInsetNum = state.latestAttrs.stickyTopPx ? state.latestAttrs.stickyTopPx : 0
    engine.scrollToIndex(targetIdxNum, stickyInsetNum)
  }

  // 拖拽中：滑块 1:1 瞬时贴合指针（零追随动画），列表重绘轻度节流防卡主线程
  const applyBarRatioJump = (ratioNum, immediateJumpBool = false) => {
    const engine = latestAttrs.engine
    const state = engine.getState()
    if (state.itemsArr.length === 0) {
      return
    }
    barDragRatioNum = Math.max(0, Math.min(1, ratioNum))
    const activeTrackHNum = barTrackHNum || state.viewportHNum
    if (activeTrackHNum > 0) {
      stopThumbRaf()
      targetThumbTopNum = barDragRatioNum * Math.max(0, activeTrackHNum - barThumbHNum)
      displayThumbTopNum = targetThumbTopNum
      applyThumbTransform()
    }
    if (immediateJumpBool) {
      clearTimeout(dragJumpTimerNum)
      dragJumpTimerNum = 0
      commitRatioJump(barDragRatioNum)
      return
    }
    pendingDragRatioNum = barDragRatioNum
    const elapsedNum = performance.now() - lastDragJumpAtNum
    if (elapsedNum >= DRAG_JUMP_THROTTLE_MS && !state.windowDirtyBool) {
      clearTimeout(dragJumpTimerNum)
      dragJumpTimerNum = 0
      commitRatioJump(pendingDragRatioNum)
    } else if (!dragJumpTimerNum) {
      dragJumpTimerNum = setTimeout(() => {
        dragJumpTimerNum = 0
        if (pendingDragRatioNum >= 0 && barModeStr === "normal") {
          commitRatioJump(pendingDragRatioNum)
        }
      }, Math.max(16, DRAG_JUMP_THROTTLE_MS - elapsedNum))
    }
  }

  const releaseThumbCapture = () => {
    if (barThumbDom && barPointerIdNum >= 0 && barThumbDom.hasPointerCapture && barThumbDom.hasPointerCapture(barPointerIdNum)) {
      barThumbDom.releasePointerCapture(barPointerIdNum)
    }
    barPointerIdNum = -1
  }

  const startThumbPress = (clientXNum, clientYNum) => {
    const engine = latestAttrs.engine
    const state = engine.getState()
    if (state.destroyedBool) {
      return
    }
    if (latestAttrs.onActiveFn) {
      latestAttrs.onActiveFn()
    }
    if (latestAttrs.onBeforeInteractFn) {
      latestAttrs.onBeforeInteractFn()
    }
    clearTimeout(barLongPressTimerNum)
    barLongPressTimerNum = 0

    barModeStr = "pending"
    barStartXNum = clientXNum
    barStartYNum = clientYNum
    barLastYNum = clientYNum
    const localYNum = barTrackDom ? clientYNum - barTrackDom.getBoundingClientRect().top : displayThumbTopNum
    barGrabOffsetYNum = localYNum - displayThumbTopNum

    const barCfg = state.latestAttrs.scrollbar
    if (barCfg && barCfg.onLongPress) {
      const longPressMsNum = barCfg.longPressMs !== undefined ? barCfg.longPressMs : SCROLLBAR_LONG_PRESS_MS
      barLongPressTimerNum = setTimeout(() => {
        const curState = engine.getState()
        if (curState.destroyedBool || barModeStr !== "pending" || !curState.latestAttrs.scrollbar || !curState.latestAttrs.scrollbar.onLongPress) {
          return
        }
        barModeStr = "custom"
        curState.latestAttrs.scrollbar.onLongPress(buildBarContext(barStartXNum, barStartYNum))
        m.redraw()
      }, longPressMsNum)
    }
  }

  const moveThumbPress = (clientXNum, clientYNum) => {
    const engine = latestAttrs.engine
    const state = engine.getState()
    if (state.destroyedBool || barModeStr === "idle") {
      return
    }
    let enteredNormalBool = false
    if (barModeStr === "pending") {
      if (Math.hypot(clientXNum - barStartXNum, clientYNum - barStartYNum) <= SCROLLBAR_DRAG_THRESHOLD) {
        return
      }
      clearTimeout(barLongPressTimerNum)
      barLongPressTimerNum = 0
      barModeStr = "normal"
      enteredNormalBool = true
    }

    if (barModeStr === "normal") {
      if (!enteredNormalBool && Math.abs(clientYNum - barLastYNum) < 0.5) {
        return
      }
      barLastYNum = clientYNum
      applyBarRatioJump(barRatioAt(clientYNum, barGrabOffsetYNum), false)
      return
    }

    if (barModeStr === "custom" && state.latestAttrs.scrollbar && state.latestAttrs.scrollbar.onCustomMove) {
      barLastYNum = clientYNum
      state.latestAttrs.scrollbar.onCustomMove(buildBarContext(clientXNum, clientYNum))
    }
  }

  const endThumbPress = (commitBool) => {
    const engine = latestAttrs.engine
    const prevModeStr = barModeStr
    clearTimeout(barLongPressTimerNum)
    barLongPressTimerNum = 0
    clearTimeout(dragJumpTimerNum)
    dragJumpTimerNum = 0
    releaseThumbCapture()
    barModeStr = "idle"

    const state = engine.getState()
    if (state.destroyedBool) {
      return
    }

    const barCfg = state.latestAttrs.scrollbar
    if (prevModeStr === "custom" && barCfg && barCfg.onCustomEnd) {
      barCfg.onCustomEnd(commitBool, buildBarContext(barStartXNum, barLastYNum))
    } else if (prevModeStr === "normal") {
      if (pendingDragRatioNum >= 0) {
        commitRatioJump(pendingDragRatioNum)
      }
      if (barCfg && barCfg.onDragEnd) {
        barCfg.onDragEnd(buildBarContext(barStartXNum, barLastYNum))
      }
      engine.notifyRangeChange(true)
    }
    m.redraw()
  }

  const reset = () => {
    stopThumbRaf()
    clearTimeout(barLongPressTimerNum)
    barLongPressTimerNum = 0
    clearTimeout(dragJumpTimerNum)
    dragJumpTimerNum = 0
    pendingDragRatioNum = -1
    releaseThumbCapture()
    trackTapPointerIdNum = -1
    barModeStr = "idle"
    barVisibleBool = false
    thumbInitializedBool = false
    targetThumbTopNum = 0
    displayThumbTopNum = 0
  }

  const barBridge = {
    isIdle: () => barModeStr === "idle",
    containsTarget: (targetEl) => Boolean(barModeStr === "custom" || (barThumbDom && barThumbDom.contains(targetEl))),
    syncThumbDom,
    reset
  }

  return {
    oninit({ attrs }) {
      latestAttrs = attrs
      if (attrs.onReadyFn) {
        attrs.onReadyFn(barBridge)
      }
    },

    onremove() {
      stopThumbRaf()
      clearTimeout(barLongPressTimerNum)
      barLongPressTimerNum = 0
      clearTimeout(dragJumpTimerNum)
      dragJumpTimerNum = 0
      pendingDragRatioNum = -1
      releaseThumbCapture()
      trackTapPointerIdNum = -1
      barTrackDom = null
      barThumbDom = null
      latestAttrs = {}
    },

    view({ attrs }) {
      latestAttrs = attrs
      const hideScrollbarBool = Boolean(attrs.hideScrollbar)
      if (hideScrollbarBool || !barVisibleBool) {
        return null
      }
      const barCfg = attrs.scrollbar || null
      const isCustomBarBool = barModeStr === "custom"

      return m(
        "",
        {
          style: {
            position: "relative",
            flexShrink: 0,
            height: "100%",
            width: `${getSize(3.5)}rem`,
            overflow: "visible",
            zIndex: 90,
            cursor: "pointer",
            touchAction: isCustomBarBool ? "none" : "pan-x",
            userSelect: "none",
            WebkitUserSelect: "none",
            WebkitTouchCallout: "none"
          },
          oncreate(v) {
            barTrackDom = v.dom
            barTrackHNum = v.dom.clientHeight
          },
          onupdate(v) {
            barTrackDom = v.dom
            barTrackHNum = v.dom.clientHeight
          },
          onremove(v) {
            releaseThumbCapture()
            trackTapPointerIdNum = -1
            if (barTrackDom === v.dom) {
              barTrackDom = null
            }
          },
          // 空白轨道：仅记录轻点坐标，不阻止冒泡、不拖拽、不长按，确保手机右侧滑屏完全透传
          onpointerdown(e) {
            if (e.pointerType === "mouse" && e.button !== 0) {
              return
            }
            if (barThumbDom && barThumbDom.contains(e.target)) {
              return
            }
            e.redraw = false
            trackTapPointerIdNum = e.pointerId
            trackTapStartXNum = e.clientX
            trackTapStartYNum = e.clientY
          },
          onpointerup(e) {
            if (e.pointerId !== trackTapPointerIdNum) {
              return
            }
            trackTapPointerIdNum = -1
            e.redraw = false
            if (Math.hypot(e.clientX - trackTapStartXNum, e.clientY - trackTapStartYNum) > SCROLLBAR_DRAG_THRESHOLD) {
              return
            }
            if (attrs.onActiveFn) {
              attrs.onActiveFn()
            }
            if (attrs.onBeforeInteractFn) {
              attrs.onBeforeInteractFn()
            }
            applyBarRatioJump(barRatioAt(trackTapStartYNum, barThumbHNum / 2), true)
          },
          onpointercancel(e) {
            if (e.pointerId === trackTapPointerIdNum) {
              trackTapPointerIdNum = -1
              e.redraw = false
            }
          }
        },
        [
          // 外部自定义滚动条浮层组件（如 ChatList 的放大镜电视阶梯菜单）
          isCustomBarBool && barCfg && barCfg.OverlayView
            ? m(barCfg.OverlayView, { ctx: buildBarContext(barStartXNum, barLastYNum) })
            : null,

          // 透明轨道
          m(
            "",
            {
              style: {
                position: "absolute",
                right: `${getSize(0)}rem`,
                top: `${getSize(0)}rem`,
                bottom: `${getSize(0)}rem`,
                width: isCustomBarBool ? `${getSize(4)}rem` : `${getSize(3)}rem`,
                background: "transparent",
                borderRadius: `${getSize(8)}rem`,
                pointerEvents: "none",
                transition: "width 0.2s ease"
              }
            }
          ),

          // 滑块本体（直接绑定原生 Pointer 捕获与 touchAction: none）
          m(
            "",
            {
              style: {
                position: "absolute",
                top: 0,
                right: `${getSize(0)}rem`,
                width: isCustomBarBool ? `${getSize(5)}rem` : `${getSize(3.5)}rem`,
                height: `${barThumbHNum}px`,
                minHeight: `${getSize(6)}rem`,
                borderRadius: `${getSize(8)}rem`,
                background: isCustomBarBool ? getColor("pink_1").back : getColor("main").back,
                color: isCustomBarBool ? getColor("pink_1").front : getColor("main").front,
                boxShadow: isCustomBarBool
                  ? `0 ${getSize(1)}rem ${getSize(4)}rem rgba(0,0,0,0.15)`
                  : `0 ${getSize(0.25)}rem ${getSize(1)}rem rgba(0,0,0,0.08)`,
                transform: `translate3d(0, ${Math.round(displayThumbTopNum * 100) / 100}px, 0) scale(${isCustomBarBool ? 1.03 : 1})`,
                transformOrigin: "right center",
                willChange: "transform",
                touchAction: "none",
                userSelect: "none",
                WebkitUserSelect: "none",
                WebkitTouchCallout: "none",
                transition: "width 0.2s ease, background 0.2s ease",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden"
              },
              oncontextmenu(e) {
                e.preventDefault()
                e.stopPropagation()
              },
              onclick(e) {
                e.stopPropagation()
              },
              onpointerdown(e) {
                if (e.pointerType === "mouse" && e.button !== 0) {
                  return
                }
                if (barPointerIdNum >= 0) {
                  return
                }
                e.preventDefault()
                e.stopPropagation()
                e.redraw = false
                trackTapPointerIdNum = -1
                barPointerIdNum = e.pointerId
                if (e.currentTarget && e.currentTarget.setPointerCapture) {
                  e.currentTarget.setPointerCapture(e.pointerId)
                }
                startThumbPress(e.clientX, e.clientY)
              },
              onpointermove(e) {
                if (e.pointerId !== barPointerIdNum) {
                  return
                }
                e.preventDefault()
                e.stopPropagation()
                e.redraw = false
                moveThumbPress(e.clientX, e.clientY)
              },
              onpointerup(e) {
                if (e.pointerId !== barPointerIdNum) {
                  return
                }
                e.stopPropagation()
                e.redraw = false
                endThumbPress(true)
              },
              onpointercancel(e) {
                if (e.pointerId !== barPointerIdNum) {
                  return
                }
                e.stopPropagation()
                e.redraw = false
                endThumbPress(true)
              },
              onlostpointercapture(e) {
                if (e.pointerId !== barPointerIdNum) {
                  return
                }
                e.stopPropagation()
                e.redraw = false
                endThumbPress(false)
              },
              oncreate(v) {
                barThumbDom = v.dom
                applyThumbTransform()
              },
              onupdate(v) {
                barThumbDom = v.dom
              },
              onremove(v) {
                releaseThumbCapture()
                if (barThumbDom === v.dom) {
                  barThumbDom = null
                }
              }
            },
            isCustomBarBool && barCfg && barCfg.ThumbInnerView
              ? m(barCfg.ThumbInnerView)
              : null
          )
        ]
      )
    }
  }
}
