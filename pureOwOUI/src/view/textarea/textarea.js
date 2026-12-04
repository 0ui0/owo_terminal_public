import Textarea from "../common/textarea/Textarea.js"
import textareaData from "./textareaData.js"
import { pageShell, group, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("多行输入 Textarea", [
    group("尺寸 size 与行数 rows", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Textarea,
            {
              size: "small",
              rows: 2,
              value: textareaData.value,
              oninput: value => textareaData.setValue(value)
            }
          ),
          m(Textarea,
            {
              size: "medium",
              rows: 3,
              value: textareaData.value,
              oninput: value => textareaData.setValue(value)
            }
          ),
          m(Textarea,
            {
              size: "large",
              rows: 4,
              value: textareaData.value,
              oninput: value => textareaData.setValue(value)
            }
          )
        ]
      )
    ]),

    group("状态 state", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Textarea,
            {
              rows: 2,
              placeholder: "占位提示文字"
            }
          ),
          m(Textarea,
            {
              rows: 2,
              value: "错误态",
              invalid: true
            }
          ),
          m(Textarea,
            {
              rows: 2,
              value: "已禁用",
              disabled: true
            }
          )
        ]
      )
    ]),

    group("边框 bordered", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Textarea,
            {
              rows: 2,
              value: "带边框（默认）"
            }
          ),
          m(Textarea,
            {
              rows: 2,
              value: "不带边框",
              bordered: false
            }
          )
        ]
      )
    ])
  ])
}
