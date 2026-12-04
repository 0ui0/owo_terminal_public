import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 表单项：标签 + 控件槽 + 提示/错误，本身不包含任何控件
export default {
  view: vnode => {
    const {
      label = "",
      hint = "",
      error = "",
      required = false,
      color: colorName = "red",
      ext = {}
    } = vnode.attrs

    return m("",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          gap: "" + size.getSize(1.5) + "rem"
        },
        ...ext
      },
      [
        label === ""
          ? null
          : m("",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: "" + size.getSize(1) + "rem",
                fontSize: "" + size.getSize(3) + "rem",
                color: getColor("white").with({ l: 78 }).toHsl()
              }
            },
            [
              label,
              required
                ? m("span",
                  {
                    style: {
                      color: getColor(colorName).toHsl()
                    }
                  },
                  "*"
                )
                : null
            ]
          ),

        vnode.children,

        error !== ""
          ? m("",
            {
              style: {
                fontSize: "" + size.getSize(3) + "rem",
                color: getColor(colorName).toHsl()
              }
            },
            error
          )
          : hint === ""
            ? null
            : m("",
              {
                style: {
                  fontSize: "" + size.getSize(3) + "rem",
                  color: getColor("white").with({ l: 56 }).toHsl()
                }
              },
              hint
            )
      ]
    )
  }
}
