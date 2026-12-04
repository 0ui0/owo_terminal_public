// 穿梭框演示状态
export default {
  left: ["按钮 Button", "输入框 Input", "开关 Switch", "滑块 Slider"],
  right: ["标签 Tag", "图标 Icon"],
  leftPicked: "",
  rightPicked: "",

  pickLeft(name) {
    this.leftPicked = this.leftPicked === name ? "" : name
    m.redraw()
  },

  pickRight(name) {
    this.rightPicked = this.rightPicked === name ? "" : name
    m.redraw()
  },

  moveRight() {
    if (this.leftPicked === "") return
    this.left = this.left.filter(item => item !== this.leftPicked)
    this.right = this.right.concat([this.leftPicked])
    this.leftPicked = ""
    m.redraw()
  },

  moveLeft() {
    if (this.rightPicked === "") return
    this.right = this.right.filter(item => item !== this.rightPicked)
    this.left = this.left.concat([this.rightPicked])
    this.rightPicked = ""
    m.redraw()
  }
}
