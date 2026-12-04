import FormItem from "../common/formItem/FormItem.js"
import Input from "../common/input/Input.js"
import Switch from "../common/switch/Switch.js"
import Checkbox from "../common/checkbox/Checkbox.js"
import Button from "../common/button/Button.js"
import formItemData from "./formItemData.js"
import size from "../../core/size.js"
import { pageShell, group, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("表单项 FormItem", [
    group("基础 basic", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(FormItem,
            {
              label: formItemData.labels.name,
              hint: "支持中英文与数字"
            },
            m(Input, { placeholder: "请输入用户名" })
          ),
          m(FormItem,
            {
              label: "密码"
            },
            m(Input, { type: "password", placeholder: "请输入密码" })
          )
        ]
      )
    ]),

    group("必填与错误", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(FormItem,
            {
              label: formItemData.labels.mail,
              required: true
            },
            m(Input, { placeholder: "name@example.com" })
          ),
          m(FormItem,
            {
              label: formItemData.labels.mail,
              required: true,
              error: "这个邮箱已经被占用了"
            },
            m(Input, { value: "me@example.com", invalid: true })
          )
        ]
      )
    ]),

    group("拼一个完整表单", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(FormItem,
            {
              label: formItemData.labels.project,
              required: true,
              hint: "会作为文件夹名"
            },
            m(Input, { placeholder: "pureOwOUI" })
          ),
          m(FormItem,
            {
              label: "启用同步",
              hint: "开启后本地改动会自动推送"
            },
            m(Switch, { checked: true }, "自动同步")
          ),
          m(FormItem,
            {
              label: "协议"
            },
            m(Checkbox, { checked: true }, "我已阅读并同意")
          ),
          m("",
            {
              style: {
                display: "flex",
                gap: "" + size.getSize(2) + "rem"
              }
            },
            [
              m(Button, { color: "main" }, "提交"),
              m(Button, { color: "gray", variant: "soft" }, "取消")
            ]
          )
        ]
      )
    ])
  ])
}
