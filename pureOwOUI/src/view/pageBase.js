import size from "../core/size.js"
import getColor, { colorNames } from "../core/colorTable.js"

// 预览页统一色名顺序，直接取色表全集
export const COLOR_NAMES = colorNames

const pageStyle = () => ({
  display: "flex",
  flexDirection: "column",
  gap: "" + size.getSize(6) + "rem"
})

const pageTitleStyle = () => ({
  fontSize: "" + size.getSize(7) + "rem",
  lineHeight: "" + size.getSize(8) + "rem"
})

const groupStyle = () => ({
  display: "flex",
  flexDirection: "column",
  gap: "" + size.getSize(3) + "rem"
})

const groupTitleStyle = () => ({
  fontSize: "" + size.getSize(3) + "rem",
  lineHeight: "" + size.getSize(4) + "rem",
  color: getColor("white").with({ l: 62 }).toHsl()
})

export const rowStyle = () => ({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: "" + size.getSize(2) + "rem"
})

export const stackStyle = () => ({
  display: "flex",
  flexDirection: "column",
  gap: "" + size.getSize(2) + "rem",
  maxWidth: "" + size.getSize(90) + "rem"
})

// 一组 = 小标题 + 若干块内容
export const group = (title, children) => m("",
  {
    style: groupStyle()
  },
  [
    m("",
      {
        style: groupTitleStyle()
      },
      title
    ),
    ...children
  ]
)

// 一页 = 大标题 + 若干组
export const pageShell = (title, groups) => m("",
  {
    style: pageStyle()
  },
  [
    m("",
      {
        style: pageTitleStyle()
      },
      title
    ),
    ...groups
  ]
)
