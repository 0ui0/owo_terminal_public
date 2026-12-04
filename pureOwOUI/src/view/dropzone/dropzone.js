import Dropzone from "../common/dropzone/Dropzone.js"
import Icon from "../common/icon/Icon.js"
import Tag from "../common/tag/Tag.js"
import dropzoneData from "./dropzoneData.js"
import size from "../../core/size.js"
import { pageShell, group, stackStyle } from "../pageBase.js"

export default {
  view: () => pageShell("投递区 Dropzone", [
    group("基础 basic", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Dropzone,
            {
              onFiles: list => dropzoneData.setFiles(list)
            },
            [
              m(Icon, { name: "upload", size: 8 }),
              "把文件拖到这里，或点击选择",
              m("",
                {
                  style: {
                    fontSize: "" + size.getSize(2) + "rem"
                  }
                },
                "任意格式，可多选，移动端直接点击"
              )
            ]
          )
        ]
      )
    ]),

    group("已选文件", [
      m("",
        {
          style: stackStyle()
        },
        dropzoneData.files.length === 0
          ? ["还没有选择文件"]
          : dropzoneData.files.map(fileName => m(Tag,
            {
              color: "main",
              variant: "soft"
            },
            fileName
          ))
      )
    ]),

    group("只收图片 accept", [
      m("",
        {
          style: stackStyle()
        },
        [
          m(Dropzone,
            {
              accept: "image/*",
              color: "green",
              height: 10,
              onFiles: list => dropzoneData.setFiles(list)
            },
            [
              m(Icon, { name: "file", size: 6 }),
              "只接收图片"
            ]
          )
        ]
      )
    ])
  ])
}
