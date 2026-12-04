import newColor from "./newColor.js"

// 基础色表：每一项都是颜色对象实例
const colorTable = {
  main: newColor("#927273"),
  red: newColor("#a85d5d"),
  orange: newColor("#d27a45"),
  yellow: newColor("#a17520"),
  green: newColor("#4f825b"),
  cyan: newColor("#468e91"),
  blue: newColor("#5a6f8c"),
  purple: newColor("#6b607b"),
  gray: newColor("#857e7a"),
  white: newColor("#ededed"),
  black: newColor("#1c1917")
}

// 色名清单，给需要遍历的地方用
export const colorNames = Object.keys(colorTable)

// 换主题或定制：直接换掉某个色名对应的颜色对象
export const setColor = (name, cssValue) => {
  colorTable[name] = newColor(cssValue)
  return colorTable[name]
}

// getColor("颜色名") → 颜色对象
export default function (name) {
  const color = colorTable[name]

  if (!color) {
    throw new Error("getColor: 未定义的颜色名 " + name)
  }

  return color
}
