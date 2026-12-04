import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 轨道宽 / 轨道高 / 圆点内缩，圆点直径 = 高 - 2×内缩
const SIZE_PRESETS = {
  small: {
    trackWidth: 8,
    trackHeight: 4,
    knobInset: 0.5
  },
  medium: {
    trackWidth: 10,
    trackHeight: 5,
    knobInset: 0.5
  },
  large: {
    trackWidth: 14,
    trackHeight: 6,
    knobInset: 0.5
  }
}

export default {
  view: vnode => {
    const {
      checked = false,
      color: colorName = "main",
      size: sizeName = "medium",
      disabled = false,
      fontSize = 3.5,
      lineHeight = 1.3,
      ext = {},
      onchange = null
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium
    const knobSize = preset.trackHeight - preset.knobInset * 2

    const track = m("",
      {
        role: "switch",
        "aria-checked": checked ? "true" : "false",
        tabindex: disabled ? null : 0,
        style: {
          display: "flex",
          alignItems: "center",
          flexShrink: 0,
          width: "" + size.getSize(preset.trackWidth - preset.knobInset * 2) + "rem",
          height: "" + size.getSize(preset.trackHeight - preset.knobInset * 2) + "rem",
          padding: "" + size.getSize(preset.knobInset) + "rem",
          borderRadius: "" + size.getSize(preset.trackHeight / 2) + "rem",
          background: checked ? getColor(colorName).toHsl() : getColor("white").alpha(0.18).toHsl(),
          opacity: disabled ? 0.45 : 1,
          cursor: disabled ? "not-allowed" : "pointer",
          userSelect: "none"
        },
        onclick: disabled || !onchange ? null : () => onchange(!checked),
        onkeydown: disabled || !onchange ? null : event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            onchange(!checked)
          }
        },
        ...ext
      },
      m("",
        {
          style: {
            width: "" + size.getSize(knobSize) + "rem",
            height: "" + size.getSize(knobSize) + "rem",
            borderRadius: "50%",
            background: getColor("white").with({ l: 96 }).toHsl(),
            transform: "translateX(" + size.getSize(checked ? preset.trackWidth - preset.knobInset * 2 - knobSize : 0) + "rem)"
          }
        }
      )
    )

    if (vnode.children === undefined || vnode.children === null) return track

    return m("",
      {
        style: {
          display: "inline-flex",
          alignItems: "center",
          gap: "" + size.getSize(1.5) + "rem",
          fontSize: "" + size.getSize(fontSize) + "rem",
          lineHeight: lineHeight,
          color: getColor("white").with({ l: 88 }).toHsl(),
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.6 : 1
        }
      },
      [
        track,
        m("span", vnode.children)
      ]
    )
  }
}
