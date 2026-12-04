// 按钮演示页的静态目录数据
export default {
  variants: [
    { key: "solid", title: "实底 solid" },
    { key: "soft", title: "淡底 soft" },
    { key: "outline", title: "描边 outline" },
    { key: "ghost", title: "幽灵 ghost" }
  ],

  sizes: [
    { key: "small", title: "small · 24px" },
    { key: "medium", title: "medium · 28px" },
    { key: "large", title: "large · 36px" }
  ],

  extClickCount: 0,

  increaseExtClick() {
    this.extClickCount += 1
    m.redraw()
  }
}
