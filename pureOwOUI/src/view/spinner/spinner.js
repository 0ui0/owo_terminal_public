import Spinner from "../common/spinner/Spinner.js"
import spinnerData from "./spinnerData.js"
import { pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("加载圈 Spinner", [
    group("尺寸 size", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Spinner, { size: "small" }),
          m(Spinner, { size: "medium" }),
          m(Spinner, { size: "large" })
        ]
      )
    ]),

    group("颜色 color", [
      m("",
        {
          style: rowStyle()
        },
        spinnerData.activeColors.map(colorName => m(Spinner,
          {
            color: colorName
          }
        ))
      )
    ])
  ])
}
