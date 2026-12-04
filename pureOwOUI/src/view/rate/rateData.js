// 评分页的演示状态
export default {
  score: 3,

  setScore(next) {
    this.score = next
    m.redraw()
  }
}
