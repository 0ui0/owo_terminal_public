import Picker from "../common/picker/Picker.js"
import pickerData from "./pickerData.js"
import { pageShell, group, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("选择器 Picker", [
    group("触发器外观（弹层交给 Notice）", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Picker, { placeholder: "Select 请选择一项" }),
          m(Picker, { value: "已选中的值" }),
          m(Picker, { icon: "chevronRight", placeholder: "Cascader 级联选择" }),
          m(Picker, { icon: "clock", value: "08:30" }),
          m(Picker, { icon: "calendar", value: "2026-11-27" }),
          m(Picker, { icon: "calendar", value: "2026-11-27 08:30" })
        ]
      )
    ]),

    group("颜色选择器（左侧色块）", [
      m("",
        {
          style: stackStyle()
        },
        pickerData.swatches.map(item => m(Picker,
          {
            swatch: item.color,
            value: item.label
          }
        ))
      )
    ]),

    group("尺寸 size", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Picker, { size: "small", value: "small · 28px" }),
          m(Picker, { size: "medium", value: "medium · 32px" }),
          m(Picker, { size: "large", value: "large · 40px" })
        ]
      )
    ]),

    group("禁用", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Picker, { value: "已选中但禁用", disabled: true })
        ]
      )
    ])
  ])
}
