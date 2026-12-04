import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 尺寸档位只留内边距，字号与行高全部继承 body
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

export default {
  view: vnode => {
    const {
      value = "",
      placeholder = "",
      color: colorName = "main",
      size: sizeName = "medium",
      type = "text",
      disabled = false,
      invalid = false,
      bordered = true,
      radius = "full",
      align = "left",
      fontSize = 3.5,
      lineHeight = 1.3,
      ext = {},
      prefix = null,
      suffix = null,
      oninput = null,
      onchange = null
    } = vnode.attrs

    const preset = SIZE_PRESETS[sizeName] || SIZE_PRESETS.medium
    const isFocused = vnode.state.isFocused === true

    // 背景色对象：边框、文字、占位都从它派生，保证同族
    const fieldTone = getColor("red").with({ s: 7.24, l: 32.55 })

    return m("",
      {
        style: {
          fontSize: "" + size.getSize(fontSize) + "rem",
          lineHeight: lineHeight,
          display: "flex",
          alignItems: "center",
          gap: "" + size.getSize(1) + "rem",
          margin: 0,
          padding: "" + size.getSize(preset.blockPadding) + "rem " + size.getSize(preset.inlinePadding) + "rem",
          border: "" + size.getSize(0.25) + "rem solid " + (bordered
            ? invalid
              ? getColor("red").border(true).toHsl()
              : isFocused
                ? getColor(colorName).border(true).toHsl()
                : fieldTone.border().toHsl()
            : "transparent"),
          borderRadius: radius === "none"
            ? "0"
            : radius === "left"
              ? "" + size.getSize(8) + "rem 0 0 " + size.getSize(8) + "rem"
              : radius === "right"
                ? "0 " + size.getSize(8) + "rem " + size.getSize(8) + "rem 0"
                : "" + size.getSize(8) + "rem",
          background: fieldTone.toHsl(),
          boxShadow: isFocused && !invalid
            ? "0 0 0 " + size.getSize(0.5) + "rem " + getColor(colorName).alpha(0.22).toHsl()
            : "none",
          opacity: disabled ? 0.5 : 1,
          cursor: disabled ? "not-allowed" : "text"
        },
        ...ext
      },
      [
        prefix === null
          ? null
          : m("span",
            {
              style: {
                flexShrink: 0,
                color: fieldTone.front().with({ l: 55 }).toHsl()
              }
            },
            prefix
          ),

        m("",
          {
            style: {
              position: "relative",
              flex: 1,
              minWidth: 0,
              display: "flex",
              alignItems: "center"
            }
          },
          [
            m("input",
              {
                type,
                value,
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
                  width: "100%",
                  minWidth: 0,
                  margin: 0,
                  padding: 0,
                  border: "none",
                  outline: "none",
                  background: "transparent",
                  color: fieldTone.front().toHsl(),
                  textAlign: align
                }
              }
            ),

            value === "" && placeholder !== ""
              ? m("span",
                {
                  style: {
                    position: "absolute",
                    top: 0,
                    bottom: 0,
                    left: 0,
                    right: 0,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: align === "center" ? "center" : align === "right" ? "flex-end" : "flex-start",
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
        ),

        suffix === null
          ? null
          : m("span",
            {
              style: {
                flexShrink: 0,
                color: fieldTone.front().with({ l: 55 }).toHsl()
              }
            },
            suffix
          )
      ]
    )
  }
}
