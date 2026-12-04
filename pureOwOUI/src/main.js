import Layout from "./view/demo/Layout.js"
import buttonPage from "./view/button/button.js"
import tagPage from "./view/tag/tag.js"
import inputPage from "./view/input/input.js"
import textareaPage from "./view/textarea/textarea.js"
import switchPage from "./view/switch/switch.js"
import checkboxPage from "./view/checkbox/checkbox.js"
import size from "./core/size.js"
import formItemPage from "./view/formItem/formItem.js"
import radioPage from "./view/radio/radio.js"
import inputNumberPage from "./view/inputNumber/inputNumber.js"
import sliderPage from "./view/slider/slider.js"
import ratePage from "./view/rate/rate.js"
import pickerPage from "./view/picker/picker.js"
import transferPage from "./view/transfer/transfer.js"
import surfacePage from "./view/surface/surface.js"
import dividerPage from "./view/divider/divider.js"
import badgePage from "./view/badge/badge.js"
import avatarPage from "./view/avatar/avatar.js"
import spinnerPage from "./view/spinner/spinner.js"
import skeletonPage from "./view/skeleton/skeleton.js"
import progressPage from "./view/progress/progress.js"
import iconPage from "./view/icon/icon.js"
import dropzonePage from "./view/dropzone/dropzone.js"

const SECTIONS = [
  {
    key: "button",
    title: "按钮 Button",
    component: buttonPage
  },
  {
    key: "tag",
    title: "标签 Tag",
    component: tagPage
  },
  {
    key: "input",
    title: "输入框 Input",
    component: inputPage
  },
  {
    key: "textarea",
    title: "多行输入 Textarea",
    component: textareaPage
  },
  {
    key: "switch",
    title: "开关 Switch",
    component: switchPage
  },
  {
    key: "checkbox",
    title: "勾选框 Checkbox",
    component: checkboxPage
  },
  {
    key: "formItem",
    title: "表单项 FormItem",
    component: formItemPage
  },
  {
    key: "radio",
    title: "单选框 Radio",
    component: radioPage
  },
  {
    key: "inputNumber",
    title: "计数器 InputNumber",
    component: inputNumberPage
  },
  {
    key: "slider",
    title: "滑块 Slider",
    component: sliderPage
  },
  {
    key: "rate",
    title: "评分 Rate",
    component: ratePage
  },
  {
    key: "picker",
    title: "选择器 Picker",
    component: pickerPage
  },
  {
    key: "transfer",
    title: "穿梭框 Transfer",
    component: transferPage
  },
  {
    key: "surface",
    title: "容器 Surface",
    component: surfacePage
  },
  {
    key: "divider",
    title: "分隔线 Divider",
    component: dividerPage
  },
  {
    key: "badge",
    title: "角标 Badge",
    component: badgePage
  },
  {
    key: "avatar",
    title: "头像 Avatar",
    component: avatarPage
  },
  {
    key: "spinner",
    title: "加载圈 Spinner",
    component: spinnerPage
  },
  {
    key: "skeleton",
    title: "骨架 Skeleton",
    component: skeletonPage
  },
  {
    key: "progress",
    title: "进度 Progress",
    component: progressPage
  },
  {
    key: "icon",
    title: "图标 Icon",
    component: iconPage
  },
  {
    key: "dropzone",
    title: "投递区 Dropzone",
    component: dropzonePage
  }
]

const rootElement = document.createElement("div")
document.body.appendChild(rootElement)

// 用 hash 路由，静态服务不会因为 /button 这类路径 404
m.route.prefix = "#"

// 所有路由指向同一个 App 组件引用，mithril diff 时会复用实例，
// Layout 不会被卸载重建；各页 DOM 常驻，切页只切 display，滚动位置自然保留
const App = {
  view: () => {
    const activeSection = SECTIONS.find(section => "/" + section.key === m.route.get()) || SECTIONS[0]

    return m(Layout,
      {
        sections: SECTIONS,
        activeKey: activeSection.key,
        content: SECTIONS.map(section => m("",
          {
            key: section.key,
            style: {
              display: section.key === activeSection.key ? "block" : "none",
              height: "100%",
              overflowY: "auto"
            }
          },
          m("",
            {
              style: {
                padding: "" + size.getSize(6) + "rem " + size.getSize(5) + "rem"
              }
            },
            m(section.component)
          )
        )),
        onSelect: key => m.route.set("/" + key)
      }
    )
  }
}

// 一个页面一个独立路由
m.route(rootElement, "/button", Object.fromEntries(SECTIONS.map(section => ["/" + section.key, App])))
