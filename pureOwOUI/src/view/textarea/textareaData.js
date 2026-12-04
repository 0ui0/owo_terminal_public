// 多行输入演示页的演示状态
export default {
  value: "多行输入支持换行，右下角可以拖拽调整高度。",

  // 受控组件：只同步数据，不能在这里重绘，否则输入光标会跳
  setValue(value) {
    this.value = value
  }
}
