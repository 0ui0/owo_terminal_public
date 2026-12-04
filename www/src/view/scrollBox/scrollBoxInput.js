// ScrollBox 多端输入与独立物理运动引擎
// 滚轮/触控板：彻底解耦系统步长，识别方向并按输入强度与频率动态调节加速度，由独立 RAF 速度场平滑驱动
// 触摸屏：业内标准手感（按住 1:1 紧跟手指，松手瞬间将末速度无缝交接给同一套物理滑行循环）

const WHEEL_FRICTION_DECAY = 0.010
const WHEEL_DISTANCE_GAIN = 1.05
const TOUCH_FRICTION_DECAY = 0.0038
const MAX_TOUCH_VEL_PX_PER_MS = 5.5
const WHEEL_COMP_THRESHOLD = 2.2
const WHEEL_COMP_RATIO = 3.5
const WHEEL_COMP_CEILING = 4.2
const WHEEL_COMP_ENV_ATTACK_MS = 35
const WHEEL_COMP_ENV_RELEASE_MS = 160
const STOP_VEL_PX_PER_MS = 0.025
const TOUCH_DRAG_THRESHOLD = 6
const EDGE_SELECT_ZONE = 36
const EDGE_SELECT_MAX_SPEED = 14

const shouldYieldToNested = (targetDom, viewportDom, deltaYNum) => {
  let curDom = targetDom
  while (curDom && curDom !== viewportDom && curDom !== document.body) {
    if (curDom.dataset && curDom.dataset.scrollBox === "true") {
      return true
    }
    const styleObj = window.getComputedStyle(curDom)
    const overflowYStr = styleObj.overflowY
    if ((overflowYStr === "auto" || overflowYStr === "scroll") && curDom.scrollHeight > curDom.clientHeight + 1) {
      const canScrollUpBool = curDom.scrollTop > 0.5
      const canScrollDownBool = curDom.scrollTop + curDom.clientHeight < curDom.scrollHeight - 0.5
      if ((deltaYNum < 0 && canScrollUpBool) || (deltaYNum > 0 && canScrollDownBool)) {
        return true
      }
    }
    curDom = curDom.parentElement
  }
  return false
}

const isEditableElement = (targetEl) => Boolean(
  targetEl
  && (
    targetEl.tagName === "INPUT"
    || targetEl.tagName === "TEXTAREA"
    || targetEl.tagName === "SELECT"
    || targetEl.isContentEditable
  )
)

export default ({
  engine,
  isInsideBarDomFn = () => false,
  isActiveFn = () => false,
  onActiveFn = null
}) => {
  let boundDom = null
  let destroyedBool = false

  // 独立物理运动状态（唯一驱动源）
  let rafIdNum = 0
  let lastFrameAtNum = 0
  let velPxPerMsNum = 0
  let activeDecayNum = WHEEL_FRICTION_DECAY
  let lastWheelAtNum = 0
  let wheelEnvNum = 0

  // 移动端 Pointer 拖拽与桌面端 Pointer 拖选触边状态
  let dragPointerIdNum = -1
  let dragStartXNum = 0
  let dragStartYNum = 0
  let dragLastYNum = 0
  let dragAxisLockStr = ""
  let dragSamplesArr = []
  let mouseSelectingBool = false
  let selectPointerIdNum = -1
  let selectClientYNum = 0

  // 事件监听引用（用于精准卸载）
  let wheelListenerFn = null
  let keyDownListenerFn = null
  let pointerDownFn = null
  let pointerMoveFn = null
  let pointerUpFn = null
  let winSelectMoveFn = null
  let winSelectUpFn = null

  const stopPhysics = () => {
    velPxPerMsNum = 0
    wheelEnvNum = 0
    if (rafIdNum) {
      cancelAnimationFrame(rafIdNum)
      rafIdNum = 0
    }
    lastFrameAtNum = 0
  }

  const dampenBoundary = (hitTopBool, hitBottomBool) => {
    if (hitTopBool && velPxPerMsNum > 0) {
      velPxPerMsNum = 0
    }
    if (hitBottomBool && velPxPerMsNum < 0) {
      velPxPerMsNum = 0
    }
  }

  const ensureRafRunning = () => {
    if (rafIdNum || destroyedBool) {
      return
    }
    lastFrameAtNum = performance.now()
    const stepFn = (nowNum) => {
      rafIdNum = 0
      if (destroyedBool) {
        return
      }
      const state = engine.getState()
      const dtNum = Math.min(20, Math.max(1, nowNum - lastFrameAtNum))
      lastFrameAtNum = nowNum
      let totalDyNum = 0

      // 1. 统一物理速度场推进与自然指数摩擦减速（滚轮超阈值时附带压缩器软回拉）
      const absVelNum = Math.abs(velPxPerMsNum)
      if (absVelNum >= STOP_VEL_PX_PER_MS) {
        totalDyNum += velPxPerMsNum * dtNum
        let decayNum = activeDecayNum
        if (activeDecayNum === WHEEL_FRICTION_DECAY && absVelNum > WHEEL_COMP_THRESHOLD) {
          const overshootNum = absVelNum - WHEEL_COMP_THRESHOLD
          decayNum += (overshootNum / WHEEL_COMP_RATIO) * 0.008
        }
        velPxPerMsNum *= Math.exp(-decayNum * dtNum)
      } else {
        velPxPerMsNum = 0
      }
      if (wheelEnvNum > 0.01) {
        wheelEnvNum *= Math.exp(-dtNum / WHEEL_COMP_ENV_RELEASE_MS)
      } else {
        wheelEnvNum = 0
      }

      // 2. 桌面鼠标拖选文字触边自动滚屏
      if (mouseSelectingBool && state.viewportDom) {
        const rect = state.viewportDom.getBoundingClientRect()
        if (selectClientYNum < rect.top + EDGE_SELECT_ZONE) {
          const factorNum = Math.min(1, (rect.top + EDGE_SELECT_ZONE - selectClientYNum) / EDGE_SELECT_ZONE)
          totalDyNum += EDGE_SELECT_MAX_SPEED * factorNum
        } else if (selectClientYNum > rect.bottom - EDGE_SELECT_ZONE) {
          const factorNum = Math.min(1, (selectClientYNum - (rect.bottom - EDGE_SELECT_ZONE)) / EDGE_SELECT_ZONE)
          totalDyNum -= EDGE_SELECT_MAX_SPEED * factorNum
        }
      }

      if (Math.abs(totalDyNum) >= 0.05) {
        engine.applyDeltaY(totalDyNum)
      }

      if (Math.abs(velPxPerMsNum) >= STOP_VEL_PX_PER_MS || mouseSelectingBool) {
        rafIdNum = requestAnimationFrame(stepFn)
      }
    }
    rafIdNum = requestAnimationFrame(stepFn)
  }

  // 动态范围压缩器 + 砖墙限幅：阈值以下 1:1 透传，超阈值（如 Mos 高频连发/猛甩）柔和压低增益并稳稳封顶
  const injectWheelAcceleration = (deltaPxNum) => {
    const nowNum = performance.now()
    const dirNum = deltaPxNum > 0 ? -1 : 1
    const gapMsNum = Math.max(4, Math.min(250, lastWheelAtNum > 0 ? (nowNum - lastWheelAtNum) : 200))
    lastWheelAtNum = nowNum

    // 反向滚动瞬间刹停旧方向余速并释放包络，确保换向干脆利落
    if (velPxPerMsNum !== 0 && Math.sign(velPxPerMsNum) !== dirNum) {
      velPxPerMsNum = 0
      wheelEnvNum = 0
    }

    // 物理距离守恒注入（Δv = 位移 × 阻尼）：离散单格与 Mos 高频流总行程天然一致，不猜发包间隔
    wheelEnvNum *= Math.exp(-gapMsNum / WHEEL_COMP_ENV_RELEASE_MS)
    const rawImpulseNum = Math.abs(deltaPxNum) * WHEEL_FRICTION_DECAY * WHEEL_DISTANCE_GAIN
    const curAbsVelNum = Math.abs(velPxPerMsNum)
    const attackCoeffNum = 1 - Math.exp(-gapMsNum / WHEEL_COMP_ENV_ATTACK_MS)
    wheelEnvNum += (Math.max(curAbsVelNum + rawImpulseNum, curAbsVelNum) - wheelEnvNum) * attackCoeffNum

    // 压缩增益计算：阈值以下 1:1 透传，超阈值按 4:1 压缩比并结合余量平滑衰减
    const levelNum = Math.max(curAbsVelNum, wheelEnvNum)
    let gainNum = 1
    if (levelNum > WHEEL_COMP_THRESHOLD) {
      const compressedLevelNum = WHEEL_COMP_THRESHOLD + (levelNum - WHEEL_COMP_THRESHOLD) / WHEEL_COMP_RATIO
      const ratioGainNum = compressedLevelNum / levelNum
      const headroomNum = Math.max(0, 1 - (curAbsVelNum - WHEEL_COMP_THRESHOLD) / Math.max(0.1, WHEEL_COMP_CEILING - WHEEL_COMP_THRESHOLD))
      gainNum = Math.max(0.08, ratioGainNum * (0.35 + 0.65 * headroomNum))
    }

    activeDecayNum = WHEEL_FRICTION_DECAY
    velPxPerMsNum = Math.max(
      -WHEEL_COMP_CEILING,
      Math.min(WHEEL_COMP_CEILING, velPxPerMsNum + dirNum * rawImpulseNum * gainNum)
    )
    ensureRafRunning()
  }

  const detach = () => {
    if (winSelectMoveFn) {
      window.removeEventListener("pointermove", winSelectMoveFn)
      winSelectMoveFn = null
    }
    if (winSelectUpFn) {
      window.removeEventListener("pointerup", winSelectUpFn)
      window.removeEventListener("pointercancel", winSelectUpFn)
      winSelectUpFn = null
    }
    if (keyDownListenerFn) {
      window.removeEventListener("keydown", keyDownListenerFn)
      keyDownListenerFn = null
    }
    if (boundDom) {
      if (wheelListenerFn) {
        boundDom.removeEventListener("wheel", wheelListenerFn)
      }
      if (pointerDownFn) {
        boundDom.removeEventListener("pointerdown", pointerDownFn)
      }
      if (pointerMoveFn) {
        boundDom.removeEventListener("pointermove", pointerMoveFn)
      }
      if (pointerUpFn) {
        boundDom.removeEventListener("pointerup", pointerUpFn)
        boundDom.removeEventListener("pointercancel", pointerUpFn)
      }
    }
    boundDom = null
  }

  const attach = (viewportDom) => {
    detach()
    boundDom = viewportDom

    // 1. 滚轮 / 触控板 / Mos：仅作为方向与加速度输入源，由自身物理节拍驱动
    viewportDom.addEventListener("wheel", wheelListenerFn = (e) => {
      const state = engine.getState()
      if (destroyedBool || !state.viewportDom || state.itemsArr.length === 0) {
        return
      }
      if (e.ctrlKey || Math.abs(e.deltaY) < 0.01) {
        return
      }
      if (shouldYieldToNested(e.target, state.viewportDom, e.deltaY)) {
        return
      }
      e.preventDefault()
      e.stopPropagation()
      if (onActiveFn) {
        onActiveFn()
      }
      if (state.latestAttrs && state.latestAttrs.onUserScroll) {
        state.latestAttrs.onUserScroll()
      }

      const deltaPxNum = e.deltaMode === 1
        ? e.deltaY * 32
        : e.deltaMode === 2
          ? e.deltaY * Math.max(200, state.viewportHNum)
          : e.deltaY
      injectWheelAcceleration(deltaPxNum)
    }, { passive: false })

    // 2. 统一 Pointer 手势：业内标准触屏跟手 + 松手惯性 & 桌面鼠标拖选触边滚屏
    viewportDom.addEventListener("pointerdown", pointerDownFn = (e) => {
      const state = engine.getState()
      if (destroyedBool || !state.viewportDom) {
        return
      }
      if (onActiveFn) {
        onActiveFn()
      }

      if (e.pointerType === "mouse") {
        if (e.button === 0 && !isEditableElement(e.target)) {
          mouseSelectingBool = true
          selectPointerIdNum = e.pointerId
          selectClientYNum = e.clientY
          if (!winSelectMoveFn) {
            window.addEventListener("pointermove", winSelectMoveFn = (moveEvt) => {
              const curState = engine.getState()
              if (!mouseSelectingBool || !curState.viewportDom || moveEvt.pointerId !== selectPointerIdNum) {
                return
              }
              selectClientYNum = moveEvt.clientY
              const rect = curState.viewportDom.getBoundingClientRect()
              if (moveEvt.clientY < rect.top + EDGE_SELECT_ZONE || moveEvt.clientY > rect.bottom - EDGE_SELECT_ZONE) {
                ensureRafRunning()
              }
            })
          }
          if (!winSelectUpFn) {
            winSelectUpFn = (upEvt) => {
              if (upEvt.pointerId !== selectPointerIdNum) {
                return
              }
              mouseSelectingBool = false
              selectPointerIdNum = -1
            }
            window.addEventListener("pointerup", winSelectUpFn)
            window.addEventListener("pointercancel", winSelectUpFn)
          }
        }
        return
      }

      if (isInsideBarDomFn(e.target) || dragPointerIdNum >= 0) {
        return
      }
      // 手指按下立刻接住正在滑行的列表（标准触屏反馈）
      stopPhysics()
      dragPointerIdNum = e.pointerId
      dragStartXNum = e.clientX
      dragStartYNum = e.clientY
      dragLastYNum = e.clientY
      dragAxisLockStr = ""
      dragSamplesArr = [{ yNum: e.clientY, tNum: performance.now() }]
    })

    viewportDom.addEventListener("pointermove", pointerMoveFn = (e) => {
      if (destroyedBool || e.pointerId !== dragPointerIdNum) {
        return
      }
      const state = engine.getState()
      const dxNum = e.clientX - dragStartXNum
      const dyTotalNum = e.clientY - dragStartYNum
      if (!dragAxisLockStr) {
        if (Math.hypot(dxNum, dyTotalNum) < TOUCH_DRAG_THRESHOLD) {
          return
        }
        if (Math.abs(dxNum) > Math.abs(dyTotalNum)) {
          dragAxisLockStr = "x"
          return
        }
        if (shouldYieldToNested(e.target, state.viewportDom, -dyTotalNum)) {
          dragAxisLockStr = "nested"
          return
        }
        dragAxisLockStr = "y"
        if (state.viewportDom && state.viewportDom.setPointerCapture) {
          state.viewportDom.setPointerCapture(e.pointerId)
        }
        if (state.latestAttrs && state.latestAttrs.onUserScroll) {
          state.latestAttrs.onUserScroll()
        }
      }
      if (dragAxisLockStr !== "y") {
        return
      }

      const dyNum = e.clientY - dragLastYNum
      dragLastYNum = e.clientY
      const nowNum = performance.now()
      dragSamplesArr.push({ yNum: e.clientY, tNum: nowNum })
      while (dragSamplesArr.length > 6 || (dragSamplesArr.length > 2 && nowNum - dragSamplesArr[0].tNum > 100)) {
        dragSamplesArr.shift()
      }
      engine.applyDeltaY(dyNum)
    })

    viewportDom.addEventListener("pointerup", pointerUpFn = (e) => {
      if (e.pointerId !== dragPointerIdNum) {
        return
      }
      const state = engine.getState()
      if (state.viewportDom && state.viewportDom.hasPointerCapture && state.viewportDom.hasPointerCapture(e.pointerId)) {
        state.viewportDom.releasePointerCapture(e.pointerId)
      }
      const wasVerticalBool = dragAxisLockStr === "y"
      dragPointerIdNum = -1
      dragAxisLockStr = ""
      if (!wasVerticalBool || dragSamplesArr.length < 2) {
        dragSamplesArr = []
        return
      }
      const firstSample = dragSamplesArr[0]
      const lastSample = dragSamplesArr[dragSamplesArr.length - 1]
      const dtNum = Math.max(1, lastSample.tNum - firstSample.tNum)
      const velNum = (lastSample.yNum - firstSample.yNum) / dtNum
      dragSamplesArr = []
      if (Math.abs(velNum) >= STOP_VEL_PX_PER_MS) {
        activeDecayNum = TOUCH_FRICTION_DECAY
        velPxPerMsNum = Math.max(-MAX_TOUCH_VEL_PX_PER_MS, Math.min(MAX_TOUCH_VEL_PX_PER_MS, velNum))
        ensureRafRunning()
      }
    })
    viewportDom.addEventListener("pointercancel", pointerUpFn)

    // 3. 键盘翻页（复用同一套物理速度场）
    window.addEventListener("keydown", keyDownListenerFn = (e) => {
      if (destroyedBool || !isActiveFn() || isEditableElement(e.target)) {
        return
      }
      const state = engine.getState()
      const pageStepNum = Math.max(160, Math.round(state.viewportHNum * 0.85))
      if (e.key === "ArrowUp") {
        e.preventDefault()
        injectWheelAcceleration(-60)
      } else if (e.key === "ArrowDown") {
        e.preventDefault()
        injectWheelAcceleration(60)
      } else if (e.key === "PageUp") {
        e.preventDefault()
        injectWheelAcceleration(-pageStepNum)
      } else if (e.key === "PageDown" || e.key === " ") {
        e.preventDefault()
        injectWheelAcceleration(pageStepNum)
      } else if (e.key === "Home") {
        e.preventDefault()
        engine.scrollToTop()
      } else if (e.key === "End") {
        e.preventDefault()
        engine.scrollToBottom()
      }
    })
  }

  return {
    attach,
    stopPhysics,
    dampenBoundary,
    destroy: () => {
      destroyedBool = true
      stopPhysics()
      detach()
    }
  }
}
