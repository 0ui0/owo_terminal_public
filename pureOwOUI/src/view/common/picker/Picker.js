import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"
import Icon from "../icon/Icon.js"

const SIZE_PRESETS = {
  small: {
    blockPadding: 1,
    inlinePadding: 3
  },
  medium: {
    blockPadding: 1.5,
    inlinePadding: 3
  },
  large: {
    blockPadding: 2.5,
    inlinePadding: 3
  }
}

// 选择器触发器：只负责「长得像输入框、右侧带图标」，弹层交给 Notice
export default {
  view: vnode => {
    const {
      value = "",
      placeholder = "请选择",
      icon = "chevronDown",
      swatch = null,
      size: sizeName = "medium",
      disabled = false,
      bordered = true,
      onclick = null,
      ext = {}
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium
    const hasValue = value !== ""

    return m("",
      {
        role: "button",
        style: {
          display: "flex",
          alignItems: "center",
          gap: "" + size.getSize(2) + "rem",
          padding: "" + size.getSize(preset.blockPadding) + "rem " + size.getSize(preset.inlinePadding) + "rem",
          border: "" + size.getSize(0.25) + "rem solid " + (bordered
            ? getColor("yellow").with({ hue: 30, s: 7.24, l: 32.55 }).border().toHsl()
            : "transparent"),
          borderRadius: "" + size.getSize(8) + "rem",
          background: getColor("yellow").with({ hue: 30, s: 7.24, l: 32.55 }).toHsl(),
          color: hasValue ? getColor("white").with({ l: 92 }).toHsl() : getColor("white").with({ l: 60 }).toHsl(),
          fontSize: "" + size.getSize(3.5) + "rem",
          lineHeight: 1.8,
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.5 : 1,
          userSelect: "none"
        },
        onclick: disabled ? null : onclick,
        ...ext
      },
      [
        swatch === null
          ? null
          : m("",
            {
              style: {
                flexShrink: 0,
                width: "" + size.getSize(4) + "rem",
                height: "" + size.getSize(4) + "rem",
                borderRadius: "" + size.getSize(1) + "rem",
                background: swatch.toHsl()
              }
            }
          ),

        m("span",
          {
            style: {
              flex: 1,
              minWidth: 0,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap"
            }
          },
          hasValue ? value : placeholder
        ),

        m(Icon, { name: icon, size: 4 })
      ]
    )
  }
}
