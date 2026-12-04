import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 小 16px / 中 20px / 大 24px
const SIZE_PRESETS = {
  small: {
    box: 4
  },
  medium: {
    box: 5
  },
  large: {
    box: 6
  }
}

export default {
  view: vnode => {
    const {
      checked = false,
      color: colorName = "main",
      size: sizeName = "medium",
      round = false,
      disabled = false,
      fontSize = 3.5,
      lineHeight = 1.3,
      ext = {},
      onchange = null
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium
    const hasLabel = vnode.children !== undefined && vnode.children !== null
    const toggle = disabled || !onchange ? null : () => onchange(!checked)

    const box = m("",
      {
        role: "checkbox",
        "aria-checked": checked ? "true" : "false",
        tabindex: disabled ? null : 0,
        style: {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
          width: "" + size.getSize(preset.box) + "rem",
          height: "" + size.getSize(preset.box) + "rem",
          borderRadius: round ? "50%" : "" + size.getSize(1) + "rem",
          background: checked ? getColor(colorName).toHsl() : "none",
          boxShadow: "inset 0 0 0 " + size.getSize(0.25) + "rem " + (checked
            ? getColor(colorName)
            : getColor("white").alpha(0.28)).toHsl(),
          color: checked ? getColor(colorName).front().toHsl() : "transparent",
          opacity: disabled ? 0.45 : 1,
          cursor: disabled ? "not-allowed" : "pointer",
          userSelect: "none"
        },
        onclick: hasLabel ? null : toggle,
        onkeydown: disabled || !onchange ? null : event => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault()
            onchange(!checked)
          }
        },
        ...ext
      },
      m("svg",
        {
          width: "" + size.getSize(preset.box - 1) + "rem",
          height: "" + size.getSize(preset.box - 1) + "rem",
          viewBox: "0 0 12 12"
        },
        m("path",
          {
            d: "M2.6 6.2 L5 8.5 L9.4 3.5",
            fill: "none",
            stroke: "currentColor",
            strokeWidth: 1.8,
            strokeLinecap: "round",
            strokeLinejoin: "round"
          }
        )
      )
    )

    if (vnode.children === undefined || vnode.children === null) return box

    return m("",
      {
        style: {
          display: "inline-flex",
          alignItems: "center",
          gap: "" + size.getSize(1.5) + "rem",
          fontSize: "" + size.getSize(fontSize) + "rem",
          lineHeight: lineHeight,
          color: getColor("white").with({ l: 88 }).toHsl()
        },
        onclick: toggle
      },
      [
        box,
        m("span", vnode.children)
      ]
    )
  }
}
