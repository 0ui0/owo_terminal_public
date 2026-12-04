import Skeleton from "../common/skeleton/Skeleton.js"
import Surface from "../common/surface/Surface.js"
import skeletonData from "./skeletonData.js"
import size from "../../core/size.js"
import { pageShell, group, rowStyle, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("骨架 Skeleton", [
    group("基础 basic", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Skeleton, { width: 40 }),
          m(Skeleton, { width: 30, height: 4 }),
          m(Skeleton, { width: 20, height: 6 })
        ]
      )
    ]),

    group("圆形 circle", [
      m("",
        {
          style: rowStyle()
        },
        [
          m(Skeleton, { circle: true, height: 6 }),
          m(Skeleton, { circle: true, height: 8 }),
          m(Skeleton, { circle: true, height: 12 })
        ]
      )
    ]),

    group("拼一个卡片骨架", [
      m(Surface,
        {
          color: "black",
          padding: 4
        },
        [
          m("",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: "" + size.getSize(3) + "rem"
              }
            },
            [
              m(Skeleton, { circle: true, height: 8 }),
              m("",
                {
                  style: {
                    display: "flex",
                    flexDirection: "column",
                    gap: "" + size.getSize(2) + "rem"
                  }
                },
                skeletonData.lines.map(width => m(Skeleton, { width: width }))
              )
            ]
          )
        ]
      )
    ]),

    group("深浅 alpha", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Skeleton, { width: 30, alpha: 0.04 }),
          m(Skeleton, { width: 30, alpha: 0.08 }),
          m(Skeleton, { width: 30, alpha: 0.16 })
        ]
      )
    ])
  ])
}
