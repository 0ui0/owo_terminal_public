import Rate from "../common/rate/Rate.js"
import rateData from "./rateData.js"
import { pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("评分 Rate", [
    group("基础 basic（点星星）", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Rate, {
            value: rateData.score,
            onChange: next => rateData.setScore(next)
          }),
          "当前 " + rateData.score + " 分"
        ]
      )
    ]),

    group("颜色 color", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Rate, { value: 4, color: "orange" }),
          m(Rate, { value: 4, color: "red" }),
          m(Rate, { value: 4, color: "main" }),
          m(Rate, { value: 4, color: "green" })
        ]
      )
    ]),

    group("数量与尺寸", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Rate, { value: 2, max: 3, size: 5 }),
          m(Rate, { value: 4, max: 10, size: 4 }),
          m(Rate, { value: 5, size: 8 })
        ]
      )
    ]),

    group("禁用", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Rate, { value: 3, disabled: true })
        ]
      )
    ])
  ])
}
