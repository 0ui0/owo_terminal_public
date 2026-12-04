import Slider from "../common/slider/Slider.js"
import sliderData from "./sliderData.js"
import { pageShell, group, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("滑块 Slider", [
    group("基础 basic（拖动或点击轨道）", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Slider, {
            value: sliderData.first,
            onChange: next => sliderData.setFirst(next)
          }),
          "当前值：" + sliderData.first
        ]
      )
    ]),

    group("颜色与粗细", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Slider, {
            value: sliderData.second,
            color: "green",
            height: 1,
            onChange: next => sliderData.setSecond(next)
          }),
          m(Slider, {
            value: sliderData.second,
            color: "orange",
            height: 4,
            knob: 6,
            onChange: next => sliderData.setSecond(next)
          })
        ]
      )
    ]),

    group("禁用", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Slider, {
            value: 60,
            disabled: true
          })
        ]
      )
    ])
  ])
}
