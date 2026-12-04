import Button from "../common/button/Button.js"
import Icon from "../common/icon/Icon.js"
import Surface from "../common/surface/Surface.js"
import buttonData from "./buttonData.js"
import size from "../../core/size.js"
import { COLOR_NAMES, pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("按钮 Button", [
    ...buttonData.variants.map(variant => group(variant.title, [
      m("",
        {
          style: rowStyle()
        },
        COLOR_NAMES.map(colorName => m(Button,
          {
            color: colorName,
            variant: variant.key,
            size: "medium"
          },
          colorName
        ))
      )
    ])),

    group("尺寸 size（主色 main）", [
      m("",
        {
          style: rowStyle()
        },
        buttonData.sizes.map(preset => m(Button,
          {
            color: "main",
            size: preset.key
          },
          preset.title
        ))
      )
    ]),

    group("状态 state", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Button,
            {
              color: "main"
            },
            "可点击"
          ),
          m(Button,
            {
              color: "main",
              disabled: true
            },
            "已禁用"
          ),
          m(Button,
            {
              color: "green",
              variant: "soft"
            },
            "淡底操作"
          )
        ]
      )
    ]),

    group("块级 block", [
      m(Button,
        {
          color: "purple",
          block: true
        },
        "撑满父容器的按钮"
      )
    ]),

    group("纯图标圆形 round", [
      m("",
        {
          style: rowStyle()
        },
        buttonData.sizes.map(preset => m(Button,
          {
            color: "main",
            size: preset.key,
            round: true
          },
          m("svg",
            {
              width: "" + size.getSize(4) + "rem",
              height: "" + size.getSize(4) + "rem",
              viewBox: "0 0 12 12"
            },
            m("path",
              {
                d: "M6 2 L6 10 M2 6 L10 6",
                fill: "none",
                stroke: "currentColor",
                strokeWidth: 1.6,
                strokeLinecap: "round"
              }
            )
          )
        ))
      )
    ]),

    group("圆形 × 颜色", [
      m("",
        {
          style: rowStyle()
        },
        COLOR_NAMES.map(colorName => m(Button,
          {
            color: colorName,
            round: true
          },
          m("svg",
            {
              width: "" + size.getSize(4) + "rem",
              height: "" + size.getSize(4) + "rem",
              viewBox: "0 0 12 12"
            },
            m("path",
              {
                d: "M3.5 3.5 L8.5 8.5 M8.5 3.5 L3.5 8.5",
                fill: "none",
                stroke: "currentColor",
                strokeWidth: 1.6,
                strokeLinecap: "round"
              }
            )
          )
        ))
      )
    ]),

    group("圆形 × 变体与禁用", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Button,
            {
              color: "main",
              round: true
            },
            m("svg",
              {
                width: "" + size.getSize(4) + "rem",
                height: "" + size.getSize(4) + "rem",
                viewBox: "0 0 12 12"
              },
              m("path",
                {
                  d: "M6 2 L6 10 M2 6 L10 6",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: 1.6,
                  strokeLinecap: "round"
                }
              )
            )
          ),
          m(Button,
            {
              color: "main",
              variant: "soft",
              round: true
            },
            m("svg",
              {
                width: "" + size.getSize(4) + "rem",
                height: "" + size.getSize(4) + "rem",
                viewBox: "0 0 12 12"
              },
              m("path",
                {
                  d: "M6 2 L6 10 M2 6 L10 6",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: 1.6,
                  strokeLinecap: "round"
                }
              )
            )
          ),
          m(Button,
            {
              color: "main",
              variant: "outline",
              round: true
            },
            m("svg",
              {
                width: "" + size.getSize(4) + "rem",
                height: "" + size.getSize(4) + "rem",
                viewBox: "0 0 12 12"
              },
              m("path",
                {
                  d: "M6 2 L6 10 M2 6 L10 6",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: 1.6,
                  strokeLinecap: "round"
                }
              )
            )
          ),
          m(Button,
            {
              color: "main",
              variant: "ghost",
              round: true
            },
            m("svg",
              {
                width: "" + size.getSize(4) + "rem",
                height: "" + size.getSize(4) + "rem",
                viewBox: "0 0 12 12"
              },
              m("path",
                {
                  d: "M6 2 L6 10 M2 6 L10 6",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: 1.6,
                  strokeLinecap: "round"
                }
              )
            )
          ),
          m(Button,
            {
              color: "main",
              round: true,
              disabled: true
            },
            m("svg",
              {
                width: "" + size.getSize(4) + "rem",
                height: "" + size.getSize(4) + "rem",
                viewBox: "0 0 12 12"
              },
              m("path",
                {
                  d: "M6 2 L6 10 M2 6 L10 6",
                  fill: "none",
                  stroke: "currentColor",
                  strokeWidth: 1.6,
                  strokeLinecap: "round"
                }
              )
            )
          )
        ]
      )
    ]),

    group("事件 ext", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Button,
            {
              color: "main",
              ext: {
                title: "ext 里的属性会整体覆盖根元素，onclick 也能这样注入",
                onclick: () => buttonData.increaseExtClick()
              }
            },
            "点我 " + buttonData.extClickCount + " 次"
          ),
          m(Button,
            {
              color: "green",
              variant: "soft",
              ext: {
                title: "悬停能看到这个 title"
              }
            },
            "悬停看提示"
          )
        ]
      )
    ]),

    group("带图标", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Button,
            {
              color: "main"
            },
            [m(Icon, { name: "plus", size: 4 }), "新建"]
          ),
          m(Button,
            {
              color: "green",
              variant: "soft"
            },
            ["继续", m(Icon, { name: "chevronRight", size: 4 })]
          ),
          m(Button,
            {
              color: "red",
              variant: "outline"
            },
            [m(Icon, { name: "close", size: 4 }), "取消"]
          )
        ]
      )
    ]),

    group("按钮组（三段式）", [
      m("",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: 0
          }
        },
        [
          m(Button,
            {
              color: "main",
              radius: "left"
            },
            [m(Icon, { name: "chevronLeft", size: 4 }), "上一页"]
          ),
          m(Button,
            {
              color: "main",
              radius: "none"
            },
            "第 3 / 8 页"
          ),
          m(Button,
            {
              color: "main",
              radius: "right"
            },
            ["下一页", m(Icon, { name: "chevronRight", size: 4 })]
          )
        ]
      ),
      m("",
        {
          style: {
            display: "flex",
            alignItems: "center",
            gap: 0
          }
        },
        [
          m(Button, { color: "gray", variant: "soft", radius: "left" }, "日"),
          m(Button, { color: "gray", variant: "soft", radius: "none" }, "周"),
          m(Button, { color: "main", radius: "none" }, "月"),
          m(Button, { color: "gray", variant: "soft", radius: "right" }, "年")
        ]
      )
    ]),

    group("下拉菜单（静态展开态）", [
      m("",
        {
          style: {
            display: "inline-flex",
            flexDirection: "column",
            alignItems: "flex-start",
            gap: "" + size.getSize(1) + "rem"
          }
        },
        [
          m(Button,
            {
              color: "gray",
              variant: "soft"
            },
            ["选择操作", m(Icon, { name: "chevronDown", size: 4 })]
          ),
          m(Surface,
            {
              color: "black",
              shadow: true,
              padding: 1,
              style: {
                minWidth: "" + size.getSize(40) + "rem"
              }
            },
            ["打开", "另存为", "删除"].map(label => m("",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: "" + size.getSize(1.5) + "rem",
                  padding: "" + size.getSize(1.5) + "rem " + size.getSize(2) + "rem",
                  borderRadius: "" + size.getSize(8) + "rem",
                  fontSize: "" + size.getSize(3.5) + "rem",
                  cursor: "pointer",
                  userSelect: "none"
                }
              },
              label
            ))
          )
        ]
      )
    ])
  ])
}
