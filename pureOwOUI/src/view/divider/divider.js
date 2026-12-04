import Divider from "../common/divider/Divider.js"
import dividerData from "./dividerData.js"
import size from "../../core/size.js"
import { pageShell, group, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("分隔线 Divider", [
    group("水平 horizontal", [
      m("",
        {
          style: stackStyle()
        },
        [
          "上方的内容",
          m(Divider),
          "下方的内容"
        ]
      )
    ]),

    group("带文字 label", [
      m("",
        {
          style: stackStyle()
        },
        dividerData.labels.map(label => m(Divider, { label: label }))
      )
    ]),

    group("垂直 vertical", [
      m("",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: "" + size.getSize(3) + "rem",
            height: "" + size.getSize(8) + "rem"
          }
        },
        [
          "左侧",
          m(Divider, { vertical: true }),
          "中间",
          m(Divider, { vertical: true }),
          "右侧"
        ]
      )
    ]),

    group("深浅 alpha", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Divider, { alpha: 0.06 }),
          m(Divider, { alpha: 0.12 }),
          m(Divider, { alpha: 0.3 }),
          m(Divider, { alpha: 0.6 })
        ]
      )
    ])
  ])
}
