import Surface from "../common/surface/Surface.js"
import Button from "../common/button/Button.js"
import Icon from "../common/icon/Icon.js"
import transferData from "./transferData.js"
import size from "../../core/size.js"
import getColor from "../../core/colorTable.js"
import { pageShell, group } from "../pageBase.js"

// 行样式：选中时用主色淡底
const rowStyle = isPicked => ({
  display: "flex",
  alignItems: "center",
  padding: "" + size.getSize(1.5) + "rem " + size.getSize(2) + "rem",
  borderRadius: "" + size.getSize(8) + "rem",
  fontSize: "" + size.getSize(3.5) + "rem",
  cursor: "pointer",
  userSelect: "none",
  background: isPicked ? getColor("main").alpha(0.18).toHsl() : "none",
  color: isPicked ? getColor("main").with({ l: 84 }).toHsl() : getColor("white").with({ l: 82 }).toHsl()
})

// 一栏列表：空时显示占位
export const renderPane = (list, pickedName, onPick) => m(Surface,
  {
    color: "black",
    padding: 1,
    style: {
      flex: 1,
      minWidth: 0,
      minHeight: "" + size.getSize(40) + "rem"
    }
  },
  list.length === 0
    ? [m("", { style: { padding: size.getSize(2) + "rem", fontSize: size.getSize(3) + "rem", color: getColor("white").with({ l: 50 }).toHsl() } }, "空")]
    : list.map(name => m("", { style: rowStyle(pickedName === name), onclick: () => onPick(name) }, name))
)

export default {
  view: () => pageShell("穿梭框 Transfer（组合示范）", [
    group("说明", [
      m("", "穿梭框不单独造成组件：两个 Surface + 若干行 + 中间两个圆按钮，全部由现有原子拼出来。点一行选中它，再点中间箭头搬家。")
    ]),

    group("基础 basic", [
      m("",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: "" + size.getSize(3) + "rem"
          }
        },
        [
          renderPane(transferData.left, transferData.leftPicked, name => transferData.pickLeft(name)),

          m("",
            {
              style: {
                display: "flex",
                flexDirection: "column",
                gap: "" + size.getSize(2) + "rem",
                flexShrink: 0
              }
            },
            [
              m(Button,
                {
                  round: true,
                  diameter: 6,
                  color: "main",
                  ext: {
                    onclick: () => transferData.moveRight()
                  }
                },
                m(Icon, { name: "chevronRight", size: 4 })
              ),
              m(Button,
                {
                  round: true,
                  diameter: 6,
                  color: "gray",
                  variant: "soft",
                  ext: {
                    onclick: () => transferData.moveLeft()
                  }
                },
                m(Icon, { name: "chevronLeft", size: 4 })
              )
            ]
          ),

          renderPane(transferData.right, transferData.rightPicked, name => transferData.pickRight(name))
        ]
      )
    ])
  ])
}
