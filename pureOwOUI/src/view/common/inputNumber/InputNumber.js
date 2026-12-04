import size from "../../../core/size.js"
import Input from "../input/Input.js"
import Button from "../button/Button.js"
import Icon from "../icon/Icon.js"

// 计数器：输入框两侧各一个步进按钮，值始终夹在 min/max 之间
export default {
  view: vnode => {
    const {
      value = 0,
      min = 0,
      max = 100,
      step = 1,
      color: colorName = "main",
      size: sizeName = "medium",
      disabled = false,
      onChange = null,
      ext = {}
    } = vnode.attrs

    const apply = next => {
      const clamped = Math.min(max, Math.max(min, next))
      if (onChange) onChange(clamped)
    }

    return m("",
      {
        style: {
          maxWidth: "" + size.getSize(40) + "rem"
        },
        ...ext
      },
      m(Input,
        {
          value: String(value),
          color: colorName,
          size: sizeName,
          align: "center",
          disabled: disabled,
          oninput: raw => {
            const parsed = Number(raw)
            if (raw === "" || Number.isNaN(parsed)) return
            apply(parsed)
          },
          prefix: m(Button,
            {
              round: true,
              diameter: 4,
              variant: "ghost",
              color: "gray",
              disabled: disabled,
              ext: {
                onclick: event => {
                  event.stopPropagation()
                  apply(value - step)
                }
              }
            },
            m(Icon, { name: "minus", size: 3 })
          ),
          suffix: m(Button,
            {
              round: true,
              diameter: 4,
              variant: "ghost",
              color: "gray",
              disabled: disabled,
              ext: {
                onclick: event => {
                  event.stopPropagation()
                  apply(value + step)
                }
              }
            },
            m(Icon, { name: "plus", size: 3 })
          )
        }
      )
    )
  }
}
