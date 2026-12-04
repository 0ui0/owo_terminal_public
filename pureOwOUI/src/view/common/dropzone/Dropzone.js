import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 投递区：点击选择是主路径，拖拽是桌面增强
export default {
  view: vnode => {
    const {
      color: colorName = "main",
      accept = "",
      multiple = true,
      height = 14,
      onFiles = null,
      ext = {}
    } = vnode.attrs

    const isDragging = vnode.state.isDragging === true

    return m("",
      {
        style: {
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "" + size.getSize(2) + "rem",
          minHeight: "" + size.getSize(height) + "rem",
          padding: "" + size.getSize(3) + "rem",
          borderRadius: "" + size.getSize(8) + "rem",
          border: "" + size.getSize(0.25) + "rem dashed " + (isDragging
            ? getColor(colorName).toHsl()
            : getColor("white").alpha(0.24).toHsl()),
          background: isDragging ? getColor(colorName).alpha(0.12).toHsl() : "none",
          color: getColor("white").with({ l: 76 }).toHsl(),
          cursor: "pointer",
          textAlign: "center",
          userSelect: "none"
        },
        onclick: event => {
          if (event.target.tagName === "INPUT") return
          const picker = event.currentTarget.querySelector("input[type=file]")
          if (picker) picker.click()
        },
        ondragover: event => {
          event.preventDefault()
          vnode.state.isDragging = true
          m.redraw()
        },
        ondragleave: () => {
          vnode.state.isDragging = false
          m.redraw()
        },
        ondrop: event => {
          event.preventDefault()
          vnode.state.isDragging = false
          m.redraw()
          if (onFiles) onFiles(Array.from(event.dataTransfer.files))
        },
        ...ext
      },
      [
        vnode.children,
        m("input",
          {
            type: "file",
            accept,
            multiple,
            style: {
              display: "none"
            },
            onchange: event => {
              if (onFiles) onFiles(Array.from(event.target.files))
              event.target.value = ""
            }
          }
        )
      ]
    )
  }
}
