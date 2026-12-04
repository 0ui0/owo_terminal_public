import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 尺寸档位只留内边距，字号与行高走统一默认并允许 attrs 覆盖
const SIZE_PRESETS = {
  small: {
    blockPadding: 0.5,
    inlinePadding: 2
  },
  medium: {
    blockPadding: 1,
    inlinePadding: 2.5
  },
  large: {
    blockPadding: 1.5,
    inlinePadding: 3
  }
}

// 三种变体：实底 / 淡底 / 描边，颜色全程传颜色对象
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

  return {
    background: color,
    color: color.front(),
    borderColor: null
  }
}

export default {
  view: vnode => {
    const {
      size: sizeName = "medium",
      color: colorName = "gray",
      variant = "solid",
      fontSize = 3.5,
      lineHeight = 1.3,
      ext = {}
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium
    const palette = resolvePalette(colorName, variant)

    return m("span", {
      style: {
        fontSize: "" + size.getSize(fontSize) + "rem",
        lineHeight: lineHeight,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "" + size.getSize(0.5) + "rem",
        margin: 0,
        padding: "" + size.getSize(preset.blockPadding) + "rem " + size.getSize(preset.inlinePadding) + "rem",
        border: "" + size.getSize(0.25) + "rem solid " + (palette.borderColor === null ? "transparent" : palette.borderColor.toHsl()),
        borderRadius: "" + size.getSize(8) + "rem",
        background: palette.background === null ? "none" : palette.background.toHsl(),
        color: palette.color.toHsl(),
        whiteSpace: "nowrap",
        userSelect: "none"
      },
      ...ext
    }, vnode.children)
  }
}
