import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 尺寸档位：外径 / 边框粗细
const SIZE_PRESETS = {
  small: {
    box: 4,
    border: 0.25
  },
  medium: {
    box: 6,
    border: 0.375
  },
  large: {
    box: 8,
    border: 0.5
  }
}

// 加载圈：用 Web Animations 自转，不依赖 CSS keyframes
export default {
  view: vnode => {
    const {
      color: colorName = "main",
      size: sizeName = "medium",
      ext = {}
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium

    return m("",
      {
        style: {
          display: "inline-block",
          flexShrink: 0,
          width: "" + size.getSize(preset.box) + "rem",
          height: "" + size.getSize(preset.box) + "rem",
          borderRadius: "50%",
          border: "" + size.getSize(preset.border) + "rem solid " + getColor(colorName).alpha(0.2).toHsl(),
          borderTopColor: getColor(colorName).toHsl()
        },
        oncreate: created => {
          created.dom.animate(
            [
              {
                transform: "rotate(0deg)"
              },
              {
                transform: "rotate(360deg)"
              }
            ],
            {
              duration: 900,
              iterations: Infinity
            }
          )
        },
        ...ext
      }
    )
  }
}
