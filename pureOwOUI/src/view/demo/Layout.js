import size from "../../core/size.js"
import getColor from "../../core/colorTable.js"
import Surface from "../common/surface/Surface.js"

export default {
  view: vnode => {
    const { sections, activeKey, onSelect, content } = vnode.attrs

    // 三块底色都用色板造色，前景色一律由背景对象自己推
    const pageTone = getColor("black").with({ l: 22 })
    const asideTone = getColor("red").with({ s: 6.5, l: 33.3 })
    const activeTone = getColor("orange").with({ hue: 17, s: 7, l: 50.2 })

    return m("",
      {
        style: {
          display: "flex",
          height: "100vh",
          background: pageTone.toHsl(),
          color: pageTone.front().toHsl()
        }
      },
      [
        m("aside",
          {
            style: {
              width: "" + size.getSize(56) + "rem",
              flexShrink: 0,
              display: "flex",
              flexDirection: "column",
              margin: "" + size.getSize(3) + "rem",
              marginRight: 0
            }
          },
          [
            // 侧边栏底下那层完全交给 Surface，布局只在外层 aside 上做
            m(Surface,
              {
                tone: asideTone,
                padding: 0,
                fill: true
              },
              [
                m("",
                  {
                    style: {
                      display: "flex",
                      flexDirection: "column",
                      gap: "" + size.getSize(1) + "rem",
                      height: "100%",
                      overflowY: "auto"
                    }
                  },
                  [
                    m("",
                      {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          gap: "" + size.getSize(2) + "rem",
                          margin: "" + size.getSize(4) + "rem " + size.getSize(3) + "rem " + size.getSize(3) + "rem"
                        }
                      },
                      [
                        m("",
                          {
                            style: {
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                              width: "" + size.getSize(7) + "rem",
                              height: "" + size.getSize(7) + "rem",
                              borderRadius: "" + size.getSize(2) + "rem",
                              background: getColor("main").toHsl(),
                              color: getColor("main").front().toHsl()
                            }
                          },
                          m("svg",
                            {
                              width: "" + size.getSize(4) + "rem",
                              height: "" + size.getSize(4) + "rem",
                              viewBox: "0 0 12 12"
                            },
                            [
                              m("circle",
                                {
                                  cx: 4,
                                  cy: 6,
                                  r: 2.2,
                                  fill: "none",
                                  stroke: "currentColor",
                                  strokeWidth: 1.4
                                }
                              ),
                              m("circle",
                                {
                                  cx: 8.6,
                                  cy: 3.8,
                                  r: 1.1,
                                  fill: "currentColor"
                                }
                              ),
                              m("circle",
                                {
                                  cx: 8.6,
                                  cy: 8.2,
                                  r: 1.1,
                                  fill: "currentColor"
                                }
                              )
                            ]
                          )
                        ),

                        m("",
                          {
                            style: {
                              fontSize: "" + size.getSize(4) + "rem",
                              lineHeight: "" + size.getSize(5) + "rem",
                              color: asideTone.front().toHsl()
                            }
                          },
                          "pureOwOUI"
                        )
                      ]
                    ),

                    ...sections.map(section => m("",
                      {
                        style: {
                          margin: "0 " + size.getSize(3) + "rem",
                          padding: "" + size.getSize(1.5) + "rem " + size.getSize(2) + "rem",
                          borderRadius: "" + size.getSize(8) + "rem",
                          fontSize: "" + size.getSize(3.5) + "rem",
                          lineHeight: 1.8,
                          cursor: "pointer",
                          background: section.key === activeKey ? activeTone.toHsl() : "none",
                          color: section.key === activeKey
                            ? activeTone.front().toHsl()
                            : asideTone.front({ s: 6, l: 68 }).toHsl(),
                          userSelect: "none"
                        },
                        onclick: () => onSelect(section.key)
                      },
                      section.title
                    ))
                  ]
                )
              ]
            )
          ]
        ),

        m("main",
          {
            style: {
              flex: 1,
              minWidth: 0,
              display: "flex",
              flexDirection: "column",
              margin: "" + size.getSize(3) + "rem",
              marginLeft: 0,
              borderRadius: "" + size.getSize(8) + "rem",
              background: "none",
              overflow: "hidden"
            }
          },
          content
        )
      ]
    )
  }
}
