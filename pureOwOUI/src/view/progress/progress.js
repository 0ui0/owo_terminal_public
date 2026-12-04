import Progress from "../common/progress/Progress.js"
import progressData from "./progressData.js"
import { pageShell, group, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("进度 Progress", [
    group("数值 value", [
      m("",
        {
          style: stackStyle()
        },
        progressData.values.map(value => m(Progress, { value: value }))
      )
    ]),

    group("颜色 color", [
      m("",
        {
          style: stackStyle()
        },
        progressData.colors.map((colorName, index) => m(Progress,
          {
            color: colorName,
            value: (index + 1) * 20
          }
        ))
      )
    ]),

    group("粗细 height", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Progress, { value: 60, height: 1 }),
          m(Progress, { value: 60, height: 2 }),
          m(Progress, { value: 60, height: 4 })
        ]
      )
    ])
  ])
}
