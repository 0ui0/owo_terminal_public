import Checkbox from "../common/checkbox/Checkbox.js"
import checkboxData from "./checkboxData.js"
import { pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("勾选框 Checkbox", [
    group("尺寸 size（点一下试试）", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Checkbox,
            {
              size: "small",
              checked: checkboxData.sizes.small,
              onchange: () => checkboxData.toggle("sizes", "small")
            }
          ),
          m(Checkbox,
            {
              size: "medium",
              checked: checkboxData.sizes.medium,
              onchange: () => checkboxData.toggle("sizes", "medium")
            }
          ),
          m(Checkbox,
            {
              size: "large",
              checked: checkboxData.sizes.large,
              onchange: () => checkboxData.toggle("sizes", "large")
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
        Object.keys(checkboxData.colors).map(colorName => m(Checkbox,
          {
            color: colorName,
            checked: checkboxData.colors[colorName],
            onchange: () => checkboxData.toggle("colors", colorName)
          },
          colorName
        ))
      )
    ]),

    group("圆形 round", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Checkbox,
            {
              round: true,
              checked: true
            },
            "已勾选"
          ),
          m(Checkbox,
            {
              round: true,
              checked: false
            },
            "未勾选"
          ),
          m(Checkbox,
            {
              round: true,
              checked: true,
              color: "green"
            },
            "其他颜色"
          ),
          m(Checkbox,
            {
              round: true,
              checked: true,
              disabled: true
            },
            "已禁用"
          ),
          m(Checkbox,
            {
              round: true,
              checked: true,
              size: "small"
            }
          ),
          m(Checkbox,
            {
              round: true,
              checked: true,
              size: "medium"
            }
          ),
          m(Checkbox,
            {
              round: true,
              checked: true,
              size: "large"
            }
          )
        ]
      )
    ]),

    group("带文字与禁用", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Checkbox,
            {
              checked: true
            },
            "已勾选"
          ),
          m(Checkbox,
            {
              checked: false
            },
            "未勾选"
          ),
          m(Checkbox,
            {
              checked: true,
              disabled: true
            },
            "已禁用"
          ),
          m(Checkbox,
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
