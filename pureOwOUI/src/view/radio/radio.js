import Radio from "../common/radio/Radio.js"
import radioData from "./radioData.js"
import { pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("单选框 Radio", [
    group("基础 basic", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Radio, { checked: true }, "已选中"),
          m(Radio, { checked: false }, "未选中"),
          m(Radio, { checked: true, disabled: true }, "已禁用"),
          m(Radio, { checked: false, disabled: true }, "已禁用")
        ]
      )
    ]),

    group("尺寸 size", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Radio, { size: "small", checked: true }),
          m(Radio, { size: "medium", checked: true }),
          m(Radio, { size: "large", checked: true })
        ]
      )
    ]),

    group("颜色 color", [
      m("",
        {
          style: rowStyle()
        },
        ["main", "red", "orange", "green", "blue", "purple"].map(colorName => m(Radio,
          {
            color: colorName,
            checked: true
          },
          colorName
        ))
      )
    ]),

    group("单选组（点一下试试）", [
      m("",
        {
          style: rowStyle()
        },
        radioData.options.map(option => m(Radio,
          {
            checked: radioData.picked === option,
            onchange: () => radioData.pick(option)
          },
          option
        ))
      )
    ])
  ])
}
