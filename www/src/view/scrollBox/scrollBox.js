// 通用多实例自研虚拟滚动容器入口组件（薄壳装配层）
//
// 两种用法：
//   用法 A（普通列表，零心智负担）：
//     m(ScrollBox, { id: "myList" }, arr.map(item => m(RowView, { key: item.id, item })))
//   用法 B（大列表 / Rows 适配器）：
//     m(ScrollBox, { groupId: "chatList_0", items, getKey, renderItem, initialPosition: "bottom", scrollbar: { ... } })

import scrollBoxData from "./scrollBoxData.js"
import createScrollBoxEngine from "./scrollBoxEngine.js"
import createScrollBoxInput from "./scrollBoxInput.js"
import ScrollBoxBar from "./scrollBoxBar.js"

export default () => {
  const engine = createScrollBoxEngine({
    instanceIdStr: scrollBoxData.createInstanceId("scrollBox")
  })

  let barBridge = {
    isIdle: () => true,
    containsTarget: () => false,
    syncThumbDom: () => {},
    reset: () => {}
  }

  const input = createScrollBoxInput({
    engine,
    isInsideBarDomFn: (targetEl) => barBridge.containsTarget(targetEl),
    isActiveFn: () => scrollBoxData.getActive(engine.groupIdStr) === engine,
    onActiveFn: () => scrollBoxData.markActive(engine)
  })

  engine.setHooks({
    onVisualSyncFn: (vis) => {
      barBridge.syncThumbDom()
      const state = engine.getState()
      if (!state.windowDirtyBool && state.latestAttrs.onScrollStateChange) {
        const curVis = vis || engine.scanVisibleInfo()
        state.latestAttrs.onScrollStateChange({
          atBottomBool: state.atBottomBool,
          isAwayFromTopBool: state.renderedStartNum > 0 || -state.trackYNum > 200,
          topIdxNum: curVis.topIdxNum,
          startNum: state.renderedStartNum,
          endNum: state.renderedEndNum,
          viewportWNum: state.viewportWNum,
          viewportHNum: state.viewportHNum
        })
      }
    },
    onStopPhysicsFn: input.stopPhysics,
    onBoundaryHitFn: input.dampenBoundary,
    isBarIdleFn: () => barBridge.isIdle()
  })

  return {
    oninit({ attrs }) {
      const groupIdStr = attrs.groupId || attrs.id || ""
      engine.groupIdStr = groupIdStr
      engine.setPrevGroupId(groupIdStr)
      scrollBoxData.register(engine)
    },

    onremove() {
      input.destroy()
      engine.destroy()
      scrollBoxData.unregister(engine)
    },

    view({ attrs, children }) {
      engine.syncItems(attrs, children, (oldGroupIdStr, nextGroupIdStr) => {
        if (oldGroupIdStr) {
          scrollBoxData.unregister(engine)
        }
        engine.groupIdStr = nextGroupIdStr
        scrollBoxData.register(engine)
        barBridge.reset()
      })
      engine.markRenderedWindow()

      const state = engine.getState()
      const totalNum = state.itemsArr.length
      const visibleSliceArr = totalNum > 0 && state.endNum >= state.startNum
        ? state.itemsArr.slice(state.startNum, Math.min(state.endNum + 1, totalNum))
        : []
      const showHeaderBool = Boolean(attrs.header) && (totalNum === 0 || state.startNum === 0)
      const showFooterBool = Boolean(attrs.footer) && (totalNum === 0 || state.endNum >= totalNum - 1)

      return m(
        "",
        {
          "data-scroll-box": "true",
          "data-scroll-group": engine.groupIdStr,
          style: {
            position: "relative",
            width: "100%",
            height: "100%",
            display: "flex",
            flexDirection: "row",
            overflow: "hidden",
            touchAction: "pan-x",
            userSelect: "none",
            WebkitUserSelect: "none",
            ...(attrs.style || {})
          },
          // 兜底：若子树意外触发原生 scrollIntoView 篡改 overflow:hidden 的 scrollTop，立刻归零防画布撕裂
          onscroll(e) {
            e.redraw = false
            if (e.currentTarget.scrollTop !== 0) {
              e.currentTarget.scrollTop = 0
            }
          },
          oncreate(v) {
            input.attach(v.dom)
          }
        },
        [
          // 左侧独立内容视口（为右侧滚动条让出物理空间，避免遮挡消息气泡与按钮）
          m(
            "",
            {
              style: {
                flex: 1,
                minWidth: 0,
                height: "100%",
                position: "relative",
                overflow: "hidden"
              },
              onscroll(e) {
                e.redraw = false
                if (e.currentTarget.scrollTop !== 0) {
                  e.currentTarget.scrollTop = 0
                }
              },
              oncreate(v) {
                engine.setViewportDom(v.dom)
              },
              onupdate(v) {
                engine.setViewportDom(v.dom)
              }
            },
            [
              // 唯一平移的轨道容器（height: auto，仅挂当前可见窗口 + 上下缓冲）
              m(
                "",
                {
                  style: {
                    width: "100%",
                    userSelect: barBridge.isIdle() ? "text" : "none",
                    WebkitUserSelect: barBridge.isIdle() ? "text" : "none",
                    transform: state.transformSuspendedBool
                      ? "none"
                      : `translate3d(0, ${Math.round(state.trackYNum * (window.devicePixelRatio || 1)) / (window.devicePixelRatio || 1)}px, 0)`,
                    willChange: state.transformSuspendedBool ? "auto" : "transform"
                  },
                  oncreate(v) {
                    engine.mountTrack(v.dom)
                  },
                  onupdate(v) {
                    engine.updateTrack(v.dom)
                  },
                  onremove(v) {
                    engine.unmountTrack(v.dom)
                  }
                },
                [
                  showHeaderBool
                    ? m("", { key: "__scrollBox_header__" }, attrs.header)
                    : m.fragment({ key: "__scrollBox_header__" }, []),

                  ...visibleSliceArr.map((item, offsetIdxNum) => {
                    const realIdxNum = state.startNum + offsetIdxNum
                    const keyStr = engine.getItemKey(item, realIdxNum)
                    return m(
                      "",
                      {
                        key: keyStr,
                        "data-scroll-key": keyStr,
                        oncreate(v) {
                          engine.mountItemDom(keyStr, v.dom)
                        },
                        onupdate(v) {
                          engine.updateItemDom(keyStr, v.dom)
                        },
                        onremove(v) {
                          engine.unmountItemDom(keyStr, v.dom)
                        }
                      },
                      state.isChildrenModeBool
                        ? item
                        : attrs.renderItem(item, realIdxNum)
                    )
                  }),

                  showFooterBool
                    ? m("", {
                      key: "__scrollBox_footer__",
                      oncreate(v) {
                        engine.mountItemDom("__scrollBox_footer__", v.dom)
                      },
                      onupdate(v) {
                        engine.updateItemDom("__scrollBox_footer__", v.dom)
                      },
                      onremove(v) {
                        engine.unmountItemDom("__scrollBox_footer__", v.dom)
                      }
                    }, attrs.footer)
                    : m.fragment({ key: "__scrollBox_footer__" }, [])
                ]
              ),

              // 外部覆盖层（与 Track 同级，仅覆盖内容区，自动避开右侧滚动条槽）
              attrs.overlay || null
            ]
          ),

          // 右侧专用滚动条标准组件（占宽布局，不覆盖内容区）
          m(ScrollBoxBar, {
            engine,
            hideScrollbar: attrs.hideScrollbar,
            scrollbar: attrs.scrollbar,
            onBeforeInteractFn: input.stopPhysics,
            onActiveFn: () => scrollBoxData.markActive(engine),
            onReadyFn: (bridge) => {
              barBridge = bridge
            }
          }),

          // 尾部同步哨兵：保证在所有卡片与滚动条 DOM 完成挂载/更新后再执行同帧校准
          m.fragment({
            oncreate: () => engine.commitDomUpdate(),
            onupdate: () => engine.commitDomUpdate()
          }, [])
        ]
      )
    }
  }
}
