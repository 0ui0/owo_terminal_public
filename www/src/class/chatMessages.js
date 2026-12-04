import m from "/@npm/mithril.js"
import Rows from "./rows.js"
import Row from "./row.js"

const apiHostStr = window.apiHost || ""

class ChatMessage extends Row {
  constructor(...argsArr) {
    super(...argsArr)
  }
}

class ChatMessages extends Rows {
  constructor(...argsArr) {
    super(...argsArr)
    this.Row = ChatMessage
  }

  // 查询指定 uuid 消息在当前排序条件下的 0 基位置与所在分页页码
  async getOffsetByUuid(uuidStr) {
    if (typeof uuidStr !== "string" || !uuidStr) {
      throw new Error("ChatMessages.getOffsetByUuid requires non-empty uuidStr")
    }
    try {
      const resObj = await m.request({
        method: "GET",
        url: `${apiHostStr}/api/${this.apiName}/get`,
        params: {
          countByUuidCondition: uuidStr,
          order: this.order,
          limit: 0,
          cacheRandom: this.cacheRandom,
          ...this.params
        }
      })
      if (!resObj.ok || typeof resObj.allCount !== "number" || resObj.allCount <= 0) {
        return {
          foundBool: false,
          offsetNum: -1,
          pageIndexNum: -1
        }
      }
      const offsetNum = resObj.allCount - 1
      return {
        foundBool: true,
        offsetNum,
        pageIndexNum: Math.floor(offsetNum / this.limit)
      }
    } catch (err) {
      console.error("[ChatMessages] getOffsetByUuid 失败:", err)
      throw err
    }
  }
}

export default ChatMessages
export {
  ChatMessage,
  ChatMessages
}
