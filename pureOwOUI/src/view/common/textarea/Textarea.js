import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 尺寸档位只留内边距，字号与行高全部继承 body
const SIZE_PRESETS = {
  small: {
    blockPadding: 3,
    inlinePadding: 3
  },
  medium: {
    blockPadding: 3,
    inlinePadding: 3
  },
  large: {
    blockPadding: 3,
    inlinePadding: 3
  }
}

export default {
  view: vnode => {
    const {
      value = "",
      placeholder = "",
      color: colorName = "main",
      size: sizeName = "medium",
      rows = 3,
      disabled = false,
      invalid = false,
      bordered = true,
      fontSize = 3.5,
      lineHeight = 1.8,
      ext = {},
      resize = "none",
      oninput = null,
      onchange = null
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium
    const isFocused = vnode.state.isFocused === true

    // 背景色对象：描边、文字、占位都从它派生
    const fieldTone = getColor("red").with({ s: 7.24, l: 32.55 })

    return m("",
      {
        style: {
          fontSize: "" + size.getSize(fontSize) + "rem",
          lineHeight: lineHeight,
          position: "relative",
          width: "100%"
        },
        ...ext
      },
      [
        m("textarea",
          {
            value,
            rows,
            disabled,
            onfocus: () => {
              vnode.state.isFocused = true
              m.redraw()
            },
            onblur: () => {
              vnode.state.isFocused = false
              m.redraw()
            },
            oninput: oninput ? event => oninput(event.target.value, event) : null,
            onchange: onchange ? event => onchange(event.target.value, event) : null,
            style: {
              font: "inherit",
              display: "block",
              width: "100%",
              margin: 0,
              padding: "" + size.getSize(preset.blockPadding) + "rem " + size.getSize(preset.inlinePadding) + "rem",
              border: "none",
              borderRadius: "" + size.getSize(8) + "rem",
              background: fieldTone.toHsl(),
              boxShadow: [
                bordered
                  ? "inset 0 0 0 " + size.getSize(0.25) + "rem " + (invalid
                    ? getColor("red").border(true).toHsl()
                    : isFocused
                      ? getColor(colorName).border(true).toHsl()
                      : fieldTone.border().toHsl())
                  : "",
                isFocused && !invalid
                  ? "0 0 0 " + size.getSize(0.5) + "rem " + getColor(colorName).alpha(0.22).toHsl()
                  : ""
              ].filter(Boolean).join(", "),
              color: fieldTone.front().toHsl(),
              outline: "none",
              resize,
              opacity: disabled ? 0.5 : 1
            }
          }
        ),

        value === "" && placeholder !== ""
          ? m("span",
            {
              style: {
                position: "absolute",
                top: "" + size.getSize(preset.blockPadding) + "rem",
                left: "" + size.getSize(preset.inlinePadding) + "rem",
                right: "" + size.getSize(preset.inlinePadding) + "rem",
                overflow: "hidden",
                whiteSpace: "nowrap",
                textOverflow: "ellipsis",
                pointerEvents: "none",
                color: fieldTone.front().with({ l: 60 }).toHsl()
              }
            },
            placeholder
          )
          : null
      ]
    )
  }
}
