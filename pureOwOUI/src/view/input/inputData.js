// 输入框演示页的演示状态
export default {
  value: "喵宅苑",

  // 受控组件：只同步数据，不能在这里重绘，否则输入光标会跳
  setValue(value) {
    this.value = value
  },

  password: "owo-terminal",
  passwordVisible: false,

  togglePassword() {
    this.passwordVisible = !this.passwordVisible
    m.redraw()
  }
}
