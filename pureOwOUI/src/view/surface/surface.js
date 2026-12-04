import Surface from "../common/surface/Surface.js"
import surfaceData from "./surfaceData.js"
import size from "../../core/size.js"
import { pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("容器 Surface", [
    group("基础 basic", [
      m(Surface, {}, "Surface 是个不带任何结构的容器：只有底色、圆角与内边距，里面放什么都行。")
    ]),

    group("颜色 color", [
      m("",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
            gap: "" + size.getSize(2) + "rem"
          }
        },
        surfaceData.colors.map(colorName => m(Surface,
          {
            color: colorName,
            padding: 3,
            style: {
              textAlign: "center"
            }
          },
          colorName
        ))
      )
    ]),

    group("内边距 padding", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Surface, { padding: 2 }, "padding 2"),
          m(Surface, { padding: 3 }, "padding 3"),
          m(Surface, { padding: 4 }, "padding 4"),
          m(Surface, { padding: 0 }, "padding 0")
        ]
      )
    ]),

    group("当铺底大容器", [
      m(Surface,
        {
          padding: 0,
          shadow: true
        },
        [
          m("",
            {
              style: {
                padding: "" + size.getSize(6) + "rem"
              }
            },
            "padding 传 0，Surface 只负责底色与圆角，内距由内容自己控。"
          )
        ]
      )
    ]),

    group("投影 / 描边 / 直角", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Surface, { shadow: true }, "浮窗投影"),
          m(Surface, { bordered: true }, "描边"),
          m(Surface, { radius: false }, "直角")
        ]
      )
    ]),

    group("嵌套", [
      m(Surface,
        {
          padding: 1,
          color: "black"
        },
        [
          m(Surface, { padding: 3 }, "圆角套圆角，嵌套间距取 getSize(1)")
        ]
      )
    ]),

    group("布局补丁 style", [
      m(Surface,
        {
          padding: 3,
          style: {
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "" + size.getSize(3) + "rem"
          }
        },
        [
          m("", "左侧项"),
          m("", "中间项"),
          m("", "右侧项")
        ]
      ),

      m(Surface,
        {
          padding: 3,
          style: {
            display: "grid",
            gridTemplateColumns: "repeat(3, 1fr)",
            gap: "" + size.getSize(2) + "rem"
          }
        },
        surfaceData.colors.slice(0, 6).map(colorName => m(Surface,
          {
            color: colorName,
            padding: 2
          },
          colorName
        ))
      )
    ])
  ])
}
