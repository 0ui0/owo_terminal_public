import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 骨架块：宽高以 k 档位传入，circle 为真时是圆
export default {
  view: vnode => {
    const {
      color: colorName = "white",
      width = 20,
      height = 3,
      circle = false,
      alpha = 0.08,
      ext = {}
    } = vnode.attrs

    return m("",
      {
        style: {
          width: circle ? "" + size.getSize(height) + "rem" : "" + size.getSize(width) + "rem",
          height: "" + size.getSize(height) + "rem",
          borderRadius: circle ? "50%" : "" + size.getSize(1) + "rem",
          background: getColor(colorName).alpha(alpha).toHsl()
        },
        ...ext
      }
    )
  }
}
