import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 尺寸档位：圆点直径 / 胶囊高度 / 字号 / 左右内边距
const SIZE_PRESETS = {
  small: {
    dot: 2,
    height: 4,
    fontSize: 2,
    padding: 1
  },
  medium: {
    dot: 3,
    height: 5,
    fontSize: 3,
    padding: 1.5
  },
  large: {
    dot: 4,
    height: 6,
    fontSize: 3,
    padding: 2
  }
}

// 角标：dot 为真时是纯圆点，否则是带数字/文字的胶囊
export default {
  view: vnode => {
    const {
      color: colorName = "red",
      size: sizeName = "medium",
      dot = false,
      ext = {}
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium

    if (dot) {
      return m("",
        {
          style: {
            display: "inline-block",
            flexShrink: 0,
            width: "" + size.getSize(preset.dot) + "rem",
            height: "" + size.getSize(preset.dot) + "rem",
            borderRadius: "50%",
            background: getColor(colorName).toHsl()
          },
          ...ext
        }
      )
    }

    return m("",
      {
        style: {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          minWidth: "" + size.getSize(preset.height) + "rem",
          height: "" + size.getSize(preset.height) + "rem",
          padding: "0 " + size.getSize(preset.padding) + "rem",
          borderRadius: "" + size.getSize(8) + "rem",
          background: getColor(colorName).toHsl(),
          color: getColor(colorName).front().toHsl(),
          fontSize: "" + size.getSize(preset.fontSize) + "rem",
          lineHeight: 1.2
        },
        ...ext
      },
      vnode.children
    )
  }
}
