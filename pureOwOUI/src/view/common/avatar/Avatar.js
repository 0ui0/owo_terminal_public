import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 尺寸档位：方框边长 / 字号
const SIZE_PRESETS = {
  small: {
    box: 6,
    fontSize: 3
  },
  medium: {
    box: 8,
    fontSize: 4
  },
  large: {
    box: 12,
    fontSize: 5
  }
}

// 头像：有 src 用图片，没 src 用子内容
export default {
  view: vnode => {
    const {
      color: colorName = "main",
      size: sizeName = "medium",
      round = true,
      src = "",
      ext = {}
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium

    return m("",
      {
        style: {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          overflow: "hidden",
          width: "" + size.getSize(preset.box) + "rem",
          height: "" + size.getSize(preset.box) + "rem",
          borderRadius: round ? "50%" : "" + size.getSize(2) + "rem",
          background: getColor(colorName).toHsl(),
          color: getColor(colorName).front().toHsl(),
          fontSize: "" + size.getSize(preset.fontSize) + "rem",
          lineHeight: 1.2,
          userSelect: "none"
        },
        ...ext
      },
      src === ""
        ? vnode.children
        : m("img",
          {
            src,
            style: {
              width: "100%",
              height: "100%",
              objectFit: "cover"
            }
          }
        )
    )
  }
}
