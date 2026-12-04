import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 滑块：点轨道跳转，拖滑块连续调整
export default {
  view: vnode => {
    const {
      value = 0,
      min = 0,
      max = 100,
      color: colorName = "main",
      height = 2,
      knob = 5,
      disabled = false,
      onChange = null,
      ext = {}
    } = vnode.attrs

    const ratio = max === min ? 0 : Math.min(1, Math.max(0, (value - min) / (max - min)))

    return m("",
      {
        role: "slider",
        "aria-valuenow": value,
        style: {
          position: "relative",
          display: "flex",
          alignItems: "center",
          width: "100%",
          height: "" + size.getSize(knob + 2) + "rem",
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.45 : 1,
          touchAction: "none",
          userSelect: "none"
        },
        onpointerdown: disabled || !onChange ? null : event => {
          const track = event.currentTarget
          track.setPointerCapture(event.pointerId)

          const apply = clientX => {
            const rect = track.getBoundingClientRect()
            const nextRatio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
            onChange(min + nextRatio * (max - min))
          }

          apply(event.clientX)

          const onMove = moveEvent => apply(moveEvent.clientX)
          const onUp = upEvent => {
            track.releasePointerCapture(upEvent.pointerId)
            document.removeEventListener("pointermove", onMove)
            document.removeEventListener("pointerup", onUp)
          }

          document.addEventListener("pointermove", onMove)
          document.addEventListener("pointerup", onUp)
        },
        ...ext
      },
      [
        m("",
          {
            style: {
              position: "absolute",
              left: 0,
              right: 0,
              height: "" + size.getSize(height) + "rem",
              borderRadius: "" + size.getSize(height / 2) + "rem",
              background: getColor(colorName).alpha(0.2).toHsl()
            }
          }
        ),
        m("",
          {
            style: {
              position: "absolute",
              left: 0,
              width: ratio * 100 + "%",
              height: "" + size.getSize(height) + "rem",
              borderRadius: "" + size.getSize(height / 2) + "rem",
              background: getColor(colorName).toHsl()
            }
          }
        ),
        m("",
          {
            style: {
              position: "absolute",
              left: ratio * 100 + "%",
              width: "" + size.getSize(knob) + "rem",
              height: "" + size.getSize(knob) + "rem",
              borderRadius: "50%",
              background: getColor(colorName).toHsl(),
              boxShadow: "0 " + size.getSize(0.5) + "rem " + size.getSize(2) + "rem " + getColor(colorName).shadow().alpha(0.5).toHsl(),
              transform: "translate(-50%, 0)"
            }
          }
        )
      ]
    )
  }
}
