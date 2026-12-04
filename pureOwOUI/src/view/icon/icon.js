import Icon from "../common/icon/Icon.js"
import iconData from "./iconData.js"
import size from "../../core/size.js"
import getColor from "../../core/colorTable.js"
import { pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("图标 Icon", [
    group("全部图标", [
      m("",
        {
          style: {
            display: "grid",
            gridTemplateColumns: "repeat(6, minmax(0, 1fr))",
            gap: "" + size.getSize(2) + "rem"
          }
        },
        iconData.names.map(name => m("",
          {
            style: {
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "" + size.getSize(1) + "rem",
              padding: "" + size.getSize(2) + "rem",
              color: getColor("white").with({ l: 78 }).toHsl(),
              fontSize: "" + size.getSize(2) + "rem"
            }
          },
          [
            m(Icon, { name: name, size: 6 }),
            name
          ]
        ))
      )
    ]),

    group("尺寸 size", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Icon, { name: "success", size: 4 }),
          m(Icon, { name: "success", size: 6 }),
          m(Icon, { name: "success", size: 8 }),
          m(Icon, { name: "success", size: 12 })
        ]
      )
    ]),

    group("颜色 color", [
      m("",
        {
          style: rowStyle()
        },
        iconData.colors.map(colorName => m(Icon,
          {
            name: "success",
            size: 6,
            color: colorName
          }
        ))
      )
    ]),

    group("线宽 bold", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Icon, { name: "search", size: 8, bold: 1 }),
          m(Icon, { name: "search", size: 8, bold: 1.6 }),
          m(Icon, { name: "search", size: 8, bold: 2.4 })
        ]
      )
    ])
  ])
}
