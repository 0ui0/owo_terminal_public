import Joi from "joi"
import { Op } from "sequelize"
import archiveDb from "../../db/archiveDb.js"
import createAPI from "../../tools/createAPI.js"

// 构造聊天消息列表与计数共用的查询条件（支持按 countByUuidCondition 计算目标消息排序位置）
const buildWhereAfn = async (sendParams) => {
  try {
    const {
      listId,
      uuid,
      order,
      countByUuidCondition
    } = sendParams.que
    const whereObj = {}

    if (listId !== undefined) {
      whereObj.chatListId = Number(listId)
    }

    if (countByUuidCondition !== undefined) {
      const targetWhereObj = {
        uuid: countByUuidCondition
      }
      if (listId !== undefined) {
        targetWhereObj.chatListId = Number(listId)
      }
      const targetChatObj = await archiveDb.tb_chat_messages.findOne({
        where: targetWhereObj,
        attributes: [
          "id",
          "chatListId"
        ]
      })
      if (!targetChatObj) {
        whereObj.id = -1
        return whereObj
      }
      whereObj.chatListId = targetChatObj.chatListId
      whereObj.id = {
        [order.toLowerCase() === "desc" ? Op.gte : Op.lte]: targetChatObj.id
      }
      return whereObj
    }

    if (uuid !== undefined) {
      whereObj.uuid = uuid
    }

    return whereObj
  } catch (err) {
    console.error("[api_chatMessages] 构造查询条件失败:", err)
    throw err
  }
}

export default async () => {
  const apis = createAPI("chatMessage", {
    db: archiveDb,
    tableName: "tb_chat_messages",
    idName: "id",
    cnName: "聊天消息",
    setFields: [
      "content",
      "reasoning",
      "name",
      "group",
      "timestamp",
      "chatListId",
      "attachments",
      "ask",
      "snapshotId"
    ],
    getQuery: {
      listId: Joi.number().integer().optional(),
      uuid: Joi.string().optional(),
      countByUuidCondition: Joi.string().optional()
    },
    getFindAllWhere: buildWhereAfn,
    getAllCountWhere: buildWhereAfn
  })
  return [
    apis.get,
    apis.set,
    apis.del
  ]
}
