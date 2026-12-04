import Tag from "../common/tag/Tag.js"
import tagData from "./tagData.js"
import { COLOR_NAMES, pageShell, group, rowStyle } from "../pageBase.js"

export default {
  view: () => pageShell("标签 Tag", [
    ...tagData.variants.map(variant => group(variant.title, [
      m("",
        {
          style: rowStyle()
        },
        COLOR_NAMES.map(colorName => m(Tag,
          {
            color: colorName,
            variant: variant.key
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
        tagData.sizes.map(preset => m(Tag,
          {
            color: "main",
            size: preset.key
          },
          preset.title
        ))
      )
    ])
  ])
}
