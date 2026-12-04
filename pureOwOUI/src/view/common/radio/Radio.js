import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 尺寸档位：外圈直径 / 内部白点直径
const SIZE_PRESETS = {
  small: {
    box: 4,
    dot: 1
  },
  medium: {
    box: 5,
    dot: 1.5
  },
  large: {
    box: 6,
    dot: 2
  }
}

// 单选框：未选中是细圆环，选中是实心圆盘 + 中心白点
export default {
  view: vnode => {
    const {
      checked = false,
      color: colorName = "main",
      size: sizeName = "medium",
      disabled = false,
      fontSize = 3.5,
      lineHeight = 1.3,
      onchange = null,
      ext = {}
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium
    const hasLabel = vnode.children !== undefined && vnode.children !== null
    const activate = disabled || !onchange ? null : () => onchange(true)

    const circle = m("",
      {
        role: "radio",
        "aria-checked": checked ? "true" : "false",
        tabindex: disabled ? null : 0,
        style: {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          width: "" + size.getSize(preset.box) + "rem",
          height: "" + size.getSize(preset.box) + "rem",
          borderRadius: "50%",
          background: checked ? getColor(colorName).toHsl() : "none",
          boxShadow: checked
            ? "none"
            : "inset 0 0 0 " + size.getSize(0.25) + "rem " + getColor("white").alpha(0.42).toHsl(),
          opacity: disabled ? 0.45 : 1,
          cursor: disabled ? "not-allowed" : "pointer",
          userSelect: "none"
        },
        onclick: hasLabel ? null : activate,
        onkeydown: disabled || !onchange ? null : event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            onchange(true)
          }
        },
        ...ext
      },
      checked
        ? m("",
          {
            style: {
              width: "" + size.getSize(preset.dot) + "rem",
              height: "" + size.getSize(preset.dot) + "rem",
              borderRadius: "50%",
              background: getColor(colorName).front().toHsl()
            }
          }
        )
        : null
    )

    if (vnode.children === undefined || vnode.children === null) return circle

    return m("",
      {
        style: {
          display: "inline-flex",
          alignItems: "center",
          gap: "" + size.getSize(1.5) + "rem",
          fontSize: "" + size.getSize(fontSize) + "rem",
          lineHeight: lineHeight,
          color: checked
            ? getColor(colorName).with({ l: 84 }).toHsl()
            : getColor("white").with({ l: 82 }).toHsl(),
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.6 : 1
        },
        onclick: activate
      },
      [
        circle,
        m("span", vnode.children)
      ]
    )
  }
}
