import getSize from "./getSize.js"

const createSmoothMaskImage = (sideStr) => {
  const horizDirStr = sideStr === "right"
    ? "to left"
    : "to right"
  const verticalMaskStr = [
    "linear-gradient(to bottom,",
    "rgba(0,0,0,0) 0%,",
    "rgba(0,0,0,0.04) 4%,",
    "rgba(0,0,0,0.16) 10%,",
    "rgba(0,0,0,0.42) 17%,",
    "rgba(0,0,0,0.74) 24%,",
    "rgba(0,0,0,0.94) 31%,",
    "rgba(0,0,0,1) 36%,",
    "rgba(0,0,0,1) 64%,",
    "rgba(0,0,0,0.94) 69%,",
    "rgba(0,0,0,0.74) 76%,",
    "rgba(0,0,0,0.42) 83%,",
    "rgba(0,0,0,0.16) 90%,",
    "rgba(0,0,0,0.04) 96%,",
    "rgba(0,0,0,0) 100%)"
  ].join(" ")
  const horizontalMaskStr = [
    `linear-gradient(${horizDirStr},`,
    "rgba(0,0,0,1) 0%,",
    "rgba(0,0,0,1) 42%,",
    "rgba(0,0,0,0.94) 52%,",
    "rgba(0,0,0,0.76) 63%,",
    "rgba(0,0,0,0.48) 74%,",
    "rgba(0,0,0,0.22) 84%,",
    "rgba(0,0,0,0.06) 93%,",
    "rgba(0,0,0,0) 100%)"
  ].join(" ")
  return `${verticalMaskStr}, ${horizontalMaskStr}`
}

const leftSmoothMaskStr = createSmoothMaskImage("left")
const rightSmoothMaskStr = createSmoothMaskImage("right")

// 气泡底层彩雾背景组件：严格零外扩贴合父容器尺寸，采用大跨度多点 Smoothstep 缓动渐变正交融合遮罩，使三侧边缘无缝消融进大背景
export default () => ({
  view({ attrs }) {
    return m("",
      {
        style: {
          position: "absolute",
          top: `${getSize(0)}rem`,
          bottom: `${getSize(0)}rem`,
          left: `${getSize(0)}rem`,
          right: `${getSize(0)}rem`,
          zIndex: -1,
          pointerEvents: "none",
          opacity: attrs.opacity !== undefined
            ? attrs.opacity
            : 0.8,
          borderRadius: "inherit",
          ...(attrs.side === "right" ? {
            borderRight: `${getSize(0.25)}rem solid ${attrs.borderColor}`
          } : {
            borderLeft: `${getSize(0.25)}rem solid ${attrs.borderColor}`
          }),
          background: attrs.background,
          WebkitMaskImage: attrs.side === "right"
            ? rightSmoothMaskStr
            : leftSmoothMaskStr,
          WebkitMaskComposite: "source-in",
          maskImage: attrs.side === "right"
            ? rightSmoothMaskStr
            : leftSmoothMaskStr,
          maskComposite: "intersect"
        }
      }
    )
  }
})
