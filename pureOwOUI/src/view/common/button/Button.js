import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 尺寸档位只留内边距，字号与行高走统一默认并允许 attrs 覆盖
const SIZE_PRESETS = {
  small: {
    blockPadding: 1,
    inlinePadding: 2.5
  },
  medium: {
    blockPadding: 1.5,
    inlinePadding: 3
  },
  large: {
    blockPadding: 2,
    inlinePadding: 4
  }
}

// 四种变体：实底 / 淡底 / 描边 / 幽灵，颜色全程传颜色对象
const resolvePalette = (colorName, variant) => {
  const color = getColor(colorName)

  if (variant === "soft") {
    return {
      background: color.alpha(0.16),
      color: color.with({ l: 80 }),
      borderColor: null
    }
  }

  if (variant === "outline") {
    return {
      background: null,
      color: color.with({ l: 80 }),
      borderColor: color
    }
  }

  if (variant === "ghost") {
    return {
      background: null,
      color: color.with({ l: 80 }),
      borderColor: null
    }
  }

  return {
    background: color,
    color: color.front(),
    borderColor: null
  }
}

// 圆角档位：full 全胶囊 / left 只圆左 / right 只圆右 / none 直角
const resolveRadius = radius => {
  if (radius === "none") return "0"
  if (radius === "left") return "" + size.getSize(8) + "rem 0 0 " + size.getSize(8) + "rem"
  if (radius === "right") return "0 " + size.getSize(8) + "rem " + size.getSize(8) + "rem 0"
  return "" + size.getSize(8) + "rem"
}

export default {
  view: vnode => {
    const {
      size: sizeName = "medium",
      color: colorName = "main",
      variant = "solid",
      block = false,
      round = false,
      radius = "full",
      diameter = null,
      disabled = false,
      fontSize = 3.5,
      lineHeight = 1.3,
      ext = {},
      onclick = null
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium
    const palette = resolvePalette(colorName, variant)
    const roundSize = diameter === null ? fontSize * lineHeight + preset.blockPadding * 2 : diameter

    return m("button", {
      type: "button",
      disabled,
      style: {
        fontSize: "" + size.getSize(fontSize) + "rem",
        lineHeight: lineHeight,
        display: block || round ? "flex" : "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "" + size.getSize(1) + "rem",
        width: round
          ? "" + size.getSize(roundSize) + "rem"
          : block
            ? "100%"
            : "auto",
        height: round
          ? "" + size.getSize(roundSize) + "rem"
          : "auto",
        margin: 0,
        padding: round
          ? 0
          : "" + size.getSize(preset.blockPadding) + "rem " + size.getSize(preset.inlinePadding) + "rem",
        border: "" + size.getSize(0.25) + "rem solid " + (palette.borderColor === null ? "transparent" : palette.borderColor.toHsl()),
        borderRadius: round ? "50%" : resolveRadius(radius),
        background: palette.background === null ? "none" : palette.background.toHsl(),
        color: palette.color.toHsl(),
        fontWeight: 500,
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.45 : 1,
        userSelect: "none",
        whiteSpace: "nowrap"
      },
      onclick: disabled ? null : onclick,
      onpointerdown: event => {
        if (disabled) return
        event.currentTarget.style.opacity = "0.85"
      },
      onpointerup: event => {
        if (disabled) return
        event.currentTarget.style.opacity = "1"
      },
      onpointerleave: event => {
        if (disabled) return
        event.currentTarget.style.opacity = "1"
      },
      onpointercancel: event => {
        if (disabled) return
        event.currentTarget.style.opacity = "1"
      },
      ...ext
    }, vnode.children)
  }
}
