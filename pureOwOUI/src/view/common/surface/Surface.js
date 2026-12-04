import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 不带任何结构的容器：只有底色、圆角、内边距，可选描边与投影
// padding 传 0 就是铺底大容器，内容自己控内距
export default {
  view: vnode => {
    const {
      color: colorName = "",
      tone = null,
      bordered = false,
      radius = true,
      shadow = false,
      padding = 3,
      fill = false,
      style = {},
      ext = {}
    } = vnode.attrs

    // 默认容器底色：hsl(247 6.04% 29.2%) 即 #47464F，比页面亮一档的冷灰
    const base = tone !== null
      ? tone
      : colorName === ""
        ? getColor("purple").with({ hue: 247, s: 6.04, l: 29.2 })
        : getColor(colorName)

    return m("",
      {
        style: {
          width: fill ? "100%" : "auto",
          height: fill ? "100%" : "auto",
          padding: "" + size.getSize(padding) + "rem",
          border: "" + size.getSize(0.25) + "rem solid " + (bordered ? base.border().toHsl() : "transparent"),
          borderRadius: radius ? "" + size.getSize(8) + "rem" : 0,
          background: base.toHsl(),
          color: base.front().toHsl(),
          boxShadow: shadow
            ? "0 " + size.getSize(1) + "rem " + size.getSize(4) + "rem " + base.shadow().alpha(0.35).toHsl()
            : "none",
          ...style
        },
        ...ext
      },
      vnode.children
    )
  }
}
