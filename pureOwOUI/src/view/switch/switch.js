import Switch from "../common/switch/Switch.js"
import switchData from "./switchData.js"
import { pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("开关 Switch", [
    group("尺寸 size（点一下试试）", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Switch,
            {
              size: "small",
              checked: switchData.sizes.small,
              onchange: () => switchData.toggle("sizes", "small")
            }
          ),
          m(Switch,
            {
              size: "medium",
              checked: switchData.sizes.medium,
              onchange: () => switchData.toggle("sizes", "medium")
            }
          ),
          m(Switch,
            {
              size: "large",
              checked: switchData.sizes.large,
              onchange: () => switchData.toggle("sizes", "large")
            }
          )
        ]
      )
    ]),

    group("颜色 color", [
      m("",
        {
          style: rowStyle()
        },
        Object.keys(switchData.colors).map(colorName => m(Switch,
          {
            color: colorName,
            checked: switchData.colors[colorName],
            onchange: () => switchData.toggle("colors", colorName)
          },
          colorName
        ))
      )
    ]),

    group("带标签与禁用", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Switch,
            {
              checked: true
            },
            "已开启"
          ),
          m(Switch,
            {
              checked: false
            },
            "已关闭"
          ),
          m(Switch,
            {
              checked: true,
              disabled: true
            },
            "已禁用"
          ),
          m(Switch,
            {
              checked: false,
              disabled: true
            },
            "已禁用"
          )
        ]
      )
    ])
  ])
}
