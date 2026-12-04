import size from "../../../core/size.js"
import getColor from "../../../core/colorTable.js"

// 图标集：24×24 视口，stroke 类统一线宽 1.6，dots 类用实心圆点
const ICONS = {
  check: {
    d: "M4.5 12.5 L9.5 17.5 L19.5 7"
  },
  close: {
    d: "M7 7 L17 17 M17 7 L7 17"
  },
  minus: {
    d: "M5 12 L19 12"
  },
  square: {
    d: "M6.5 6.5 H17.5 V17.5 H6.5 Z"
  },
  maximize: {
    d: "M4 9 V4 H9 M15 4 H20 V9 M20 15 V20 H15 M9 20 H4 V15"
  },
  restore: {
    d: "M8 8 H18 V18 H8 Z M6 16 H4 V4 H16 V6"
  },
  pin: {
    d: "M9 3.5 H15 M12 3.5 V10 M8 10 H16 L14 14.5 V19 L12 21 L10 19 V14.5 L8 10 Z"
  },
  browser: {
    d: "M3.5 5.5 H20.5 V18.5 H3.5 Z M3.5 9.5 H20.5"
  },
  more: {
    dots: [[6, 12, 1.5], [12, 12, 1.5], [18, 12, 1.5]]
  },
  drag: {
    dots: [[9, 7, 1.3], [15, 7, 1.3], [9, 12, 1.3], [15, 12, 1.3], [9, 17, 1.3], [15, 17, 1.3]]
  },
  chevronDown: {
    d: "M6 9 L12 15 L18 9"
  },
  chevronUp: {
    d: "M6 15 L12 9 L18 15"
  },
  chevronLeft: {
    d: "M15 6 L9 12 L15 18"
  },
  chevronRight: {
    d: "M9 6 L15 12 L9 18"
  },
  search: {
    d: "M10.5 4 A6.5 6.5 0 1 0 10.5 17 A6.5 6.5 0 1 0 10.5 4 M15.5 15.5 L20 20"
  },
  plus: {
    d: "M12 5 V19 M5 12 H19"
  },
  upload: {
    d: "M12 16 V4 M7.5 8.5 L12 4 L16.5 8.5 M4.5 16 V19.5 H19.5 V16"
  },
  download: {
    d: "M12 4 V16 M7.5 11.5 L12 16 L16.5 11.5 M4.5 16 V19.5 H19.5 V16"
  },
  eye: {
    d: "M2.5 12 C6 6.5 18 6.5 21.5 12 C18 17.5 6 17.5 2.5 12 Z M12 9.5 A2.5 2.5 0 1 0 12 14.5 A2.5 2.5 0 1 0 12 9.5"
  },
  eyeOff: {
    d: "M2.5 12 C6 6.5 18 6.5 21.5 12 C20 14.4 17.6 15.9 15 16.2 M4.5 4.5 L19.5 19.5"
  },
  file: {
    d: "M6 3.5 H14 L18 7.5 V20.5 H6 Z M14 3.5 V7.5 H18"
  },
  folder: {
    d: "M3.5 6.5 H9.5 L11.5 9 H20.5 V18.5 H3.5 Z"
  },
  loading: {
    d: "M12 3.5 A8.5 8.5 0 1 1 4.5 9"
  },
  success: {
    d: "M12 3.5 A8.5 8.5 0 1 0 12 20.5 A8.5 8.5 0 1 0 12 3.5 M8 12.2 L11 15.2 L16.5 9.5"
  },
  warning: {
    d: "M12 3.5 L21 20 H3 Z M12 9 V14 M12 16.5 V17"
  },
  info: {
    d: "M12 3.5 A8.5 8.5 0 1 0 12 20.5 A8.5 8.5 0 1 0 12 3.5 M12 10.5 V16 M12 7.5 V8"
  },
  star: {
    d: "M12 3.5 L14.7 9.2 L21 10.1 L16.5 14.5 L17.6 20.8 L12 17.9 L6.4 20.8 L7.5 14.5 L3 10.1 L9.3 9.2 Z"
  },
  clock: {
    d: "M12 3.5 A8.5 8.5 0 1 0 12 20.5 A8.5 8.5 0 1 0 12 3.5 M12 7.5 V12 L15.5 14"
  },
  calendar: {
    d: "M4 6.5 H20 V20 H4 Z M4 10 H20 M8 3.5 V7 M16 3.5 V7"
  }
}

export const iconNames = Object.keys(ICONS)

export default {
  view: vnode => {
    const {
      name = "",
      size: sizeName = 4,
      color: colorName = "",
      bold = 1.6,
      filled = false,
      ext = {}
    } = vnode.attrs

    const icon = ICONS[name]
    if (icon === undefined) {
      throw new Error("Icon: 未定义的图标 " + name)
    }

    const strokeColor = colorName === "" ? "currentColor" : getColor(colorName).toHsl()
    const box = "" + size.getSize(sizeName) + "rem"

    const shape = icon.dots === undefined
      ? m("path",
        {
          d: icon.d,
          fill: filled ? strokeColor : "none",
          stroke: filled ? "none" : strokeColor,
          strokeWidth: bold,
          strokeLinecap: "round",
          strokeLinejoin: "round"
        }
      )
      : icon.dots.map(dot => m("circle",
        {
          cx: dot[0],
          cy: dot[1],
          r: dot[2],
          fill: strokeColor
        }
      ))

    return m("svg",
      {
        width: box,
        height: box,
        viewBox: "0 0 24 24",
        style: {
          display: "block",
          flexShrink: 0
        },
        ...ext
      },
      shape
    )
  }
}
