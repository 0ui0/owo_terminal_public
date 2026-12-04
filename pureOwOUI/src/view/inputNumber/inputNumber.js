import InputNumber from "../common/inputNumber/InputNumber.js"
import inputNumberData from "./inputNumberData.js"
import { pageShell, group, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("计数器 InputNumber", [
    group("基础 basic", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(InputNumber, {
            value: inputNumberData.count,
            onChange: next => inputNumberData.setCount(next)
          })
        ]
      )
    ]),

    group("步长与范围", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(InputNumber, {
            value: inputNumberData.count,
            step: 5,
            min: 0,
            max: 20,
            color: "green",
            onChange: next => inputNumberData.setCount(next)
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
          m(InputNumber, {
            value: 8,
            disabled: true
          })
        ]
      )
    ])
  ])
}
