import Badge from "../common/badge/Badge.js"
import badgeData from "./badgeData.js"
import { pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("角标 Badge", [
    group("数字 count", [
      m("",
        {
          style: rowStyle()
        },
        badgeData.counts.map(count => m(Badge, {}, count))
      )
    ]),

    group("颜色 color", [
      m("",
        {
          style: rowStyle()
        },
        badgeData.colors.map(colorName => m(Badge,
          {
            color: colorName
          },
          colorName
        ))
      )
    ]),

    group("尺寸 size", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Badge, { size: "small" }, "9"),
          m(Badge, { size: "medium" }, "9"),
          m(Badge, { size: "large" }, "9")
        ]
      )
    ]),

    group("圆点 dot", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Badge, { dot: true, size: "small" }),
          m(Badge, { dot: true }),
          m(Badge, { dot: true, size: "large" }),
          m(Badge, { dot: true, color: "green" }),
          m(Badge, { dot: true, color: "orange" }),
          m(Badge, { dot: true, color: "gray" })
        ]
      )
    ])
  ])
}
