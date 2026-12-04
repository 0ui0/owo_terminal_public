import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 分隔线：水平 / 垂直 / 带文字
export default {
  view: vnode => {
    const {
      color: colorName = "white",
      alpha = 0.12,
      vertical = false,
      label = "",
      ext = {}
    } = vnode.attrs

    if (vertical) {
      return m("",
        {
          style: {
            width: "" + size.getSize(0.25) + "rem",
            alignSelf: "stretch",
            background: getColor(colorName).alpha(alpha).toHsl()
          },
          ...ext
        }
      )
    }

    if (label !== "") {
      return m("",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: "" + size.getSize(2) + "rem",
            color: getColor("white").with({ l: 62 }).toHsl(),
            fontSize: "" + size.getSize(3) + "rem"
          },
          ...ext
        },
        [
          m("",
            {
              style: {
                flex: 1,
                height: "" + size.getSize(0.25) + "rem",
                background: getColor(colorName).alpha(alpha).toHsl()
              }
            }
          ),
          label,
          m("",
            {
              style: {
                flex: 1,
                height: "" + size.getSize(0.25) + "rem",
                background: getColor(colorName).alpha(alpha).toHsl()
              }
            }
          )
        ]
      )
    }

    return m("",
      {
        style: {
          height: "" + size.getSize(0.25) + "rem",
          background: getColor(colorName).alpha(alpha).toHsl()
        },
        ...ext
      }
    )
  }
}
