import Input from "../common/input/Input.js"
import Icon from "../common/icon/Icon.js"
import Button from "../common/button/Button.js"
import inputData from "./inputData.js"
import size from "../../core/size.js"
import { pageShell, group, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("输入框 Input", [
    group("尺寸 size（28 / 32 / 40）", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Input,
            {
              size: "small",
              value: inputData.value,
              placeholder: "small · 28px",
              oninput: value => inputData.setValue(value)
            }
          ),
          m(Input,
            {
              size: "medium",
              value: inputData.value,
              placeholder: "medium · 32px",
              oninput: value => inputData.setValue(value)
            }
          ),
          m(Input,
            {
              size: "large",
              value: inputData.value,
              placeholder: "large · 40px",
              oninput: value => inputData.setValue(value)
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
          m(Input,
            {
              placeholder: "占位提示文字"
            }
          ),
          m(Input,
            {
              value: "点进去看聚焦描边",
              color: "orange"
            }
          ),
          m(Input,
            {
              value: "错误态",
              invalid: true
            }
          ),
          m(Input,
            {
              value: "已禁用",
              disabled: true
            }
          )
        ]
      )
    ]),

    group("前后缀 prefix / suffix", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Input,
            {
              prefix: "搜",
              placeholder: "带前缀的搜索框"
            }
          ),
          m(Input,
            {
              suffix: "MB",
              placeholder: "带后缀与单位",
              color: "green"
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
          m(Input,
            {
              value: "带边框（默认）"
            }
          ),
          m(Input,
            {
              value: "不带边框",
              bordered: false
            }
          )
        ]
      )
    ]),

    group("带图标", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Input,
            {
              prefix: m(Icon, { name: "search", size: 4 }),
              placeholder: "搜索…"
            }
          ),
          m(Input,
            {
              value: inputData.value,
              suffix: m(Icon, { name: "close", size: 4 })
            }
          )
        ]
      )
    ]),

    group("密码框", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Input,
            {
              type: inputData.passwordVisible ? "text" : "password",
              value: inputData.password,
              oninput: value => {
                inputData.password = value
              },
              suffix: m(Button,
                {
                  round: true,
                  diameter: 4,
                  variant: "ghost",
                  color: "gray",
                  ext: {
                    onclick: event => {
                      event.stopPropagation()
                      inputData.togglePassword()
                    }
                  }
                },
                m(Icon, { name: inputData.passwordVisible ? "eyeOff" : "eye", size: 3 })
              )
            }
          )
        ]
      )
    ]),

    group("两半胶囊", [
      m("",
        {
          style: {
            display: "flex",
            alignItems: "stretch",
            maxWidth: "" + size.getSize(90) + "rem"
          }
        },
        [
          m("",
            {
              style: {
                flex: 1,
                minWidth: 0
              }
            },
            m(Input, { radius: "left", placeholder: "要搜索的内容" })
          ),
          m(Button,
            {
              color: "main",
              radius: "right"
            },
            "搜索"
          )
        ]
      )
    ])
  ])
}
