import Avatar from "../common/avatar/Avatar.js"
import avatarData from "./avatarData.js"
import { pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("头像 Avatar", [
    group("尺寸 size", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Avatar, { size: "small" }, "喵"),
          m(Avatar, { size: "medium" }, "喵"),
          m(Avatar, { size: "large" }, "喵")
        ]
      )
    ]),

    group("颜色 color", [
      m("",
        {
          style: rowStyle()
        },
        avatarData.colors.map(colorName => m(Avatar,
          {
            color: colorName,
            size: "small"
          },
          colorName.slice(0, 1)
        ))
      )
    ]),

    group("圆形 / 方形", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Avatar, { round: true }, "圆"),
          m(Avatar, { round: false }, "方"),
          m(Avatar, { round: false, color: "green", size: "large" }, "方")
        ]
      )
    ])
  ])
}
