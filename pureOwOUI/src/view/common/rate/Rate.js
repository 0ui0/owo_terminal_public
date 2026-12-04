import size from "../../../core/size.js"
import Icon from "../icon/Icon.js"

// 评分：点第几颗就是几分，实心星取主色、空心星取灰
export default {
  view: vnode => {
    const {
      value = 0,
      max = 5,
      color: colorName = "yellow",
      size: sizeName = 6,
      disabled = false,
      onChange = null,
      ext = {}
    } = vnode.attrs

    return m("",
      {
        role: "radiogroup",
        style: {
          display: "inline-flex",
          alignItems: "center",
          gap: "" + size.getSize(1) + "rem",
          opacity: disabled ? 0.45 : 1,
          cursor: disabled ? "not-allowed" : "pointer"
        },
        ...ext
      },
      Array.from({ length: max }).map((slot, index) => m("",
        {
          style: {
            display: "flex",
            padding: "" + size.getSize(0.5) + "rem"
          },
          onclick: disabled || !onChange ? null : () => onChange(index + 1)
        },
        m(Icon,
          {
            name: "star",
            size: sizeName,
            filled: index < value,
            color: index < value ? colorName : "gray"
          }
        )
      ))
    )
  }
}
