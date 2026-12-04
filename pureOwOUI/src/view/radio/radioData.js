// 单选框页的演示状态
export default {
  picked: "平衡",
  options: ["性能", "平衡", "画质"],

  pick(option) {
    this.picked = option
    m.redraw()
  }
}
