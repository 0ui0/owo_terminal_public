import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 进度条：value 取 0~100，height 是轨道粗细档位
export default {
  view: vnode => {
    const {
      value = 0,
      color: colorName = "main",
      height = 2,
      ext = {}
    } = vnode.attrs

    const percent = Math.max(0, Math.min(100, value))

    return m("",
      {
        style: {
          width: "100%",
          height: "" + size.getSize(height) + "rem",
          borderRadius: "" + size.getSize(height / 2) + "rem",
          background: getColor(colorName).alpha(0.16).toHsl(),
          overflow: "hidden"
        },
        ...ext
      },
      m("",
        {
          style: {
            width: percent + "%",
            height: "100%",
            borderRadius: "" + size.getSize(height / 2) + "rem",
            background: getColor(colorName).toHsl()
          }
        }
      )
    )
  }
}
