import axios from "axios"
import WebSocket from "ws"
import zlib from "zlib"

const HEADER_LEN_NUM = 16

const normalizeBiliJsonEvent = (jsonObj, roomIdStr) => {
  const cmdStr = String(jsonObj?.cmd || "").split(":")[0]
  const nowNum = Date.now()

  if (cmdStr === "DANMU_MSG") {
    const infoArr = Array.isArray(jsonObj?.info) ? jsonObj.info : []
    const contentStr = String(infoArr[1] || "").trim()
    const userArr = Array.isArray(infoArr[2]) ? infoArr[2] : []
    const medalArr = Array.isArray(infoArr[3]) ? infoArr[3] : []
    if (!contentStr) {
      return null
    }
    const uidStr = String(userArr[0] || "")
    const nickStr = String(userArr[1] || "观众")
    const fansClubObj = medalArr[1]
      ? { name: String(medalArr[1]), level: Number(medalArr[0] || 0) }
      : null
    return {
      id: `bili_dm_${uidStr}_${nowNum}_${Math.random().toString(36).slice(2, 6)}`,
      platform: "bilibili",
      roomId: roomIdStr,
      type: "chat",
      ts: nowNum,
      user: {
        id: uidStr,
        nickname: nickStr,
        avatar: "",
        payLevel: 0,
        fansClub: fansClubObj,
        badges: fansClubObj ? [`${fansClubObj.name}Lv${fansClubObj.level}`] : []
      },
      content: contentStr
    }
  }

  if (cmdStr === "SEND_GIFT") {
    const dObj = jsonObj?.data || {}
    const giftNameStr = String(dObj.giftName || "礼物")
    const numCount = Number(dObj.num || 1)
    return {
      id: String(dObj.batch_combo_id || dObj.tid || `bili_gift_${nowNum}_${Math.random().toString(36).slice(2, 6)}`),
      platform: "bilibili",
      roomId: roomIdStr,
      type: "gift",
      ts: Number(dObj.timestamp || 0) > 0 ? Number(dObj.timestamp) * 1000 : nowNum,
      user: {
        id: String(dObj.uid || ""),
        nickname: String(dObj.uname || "观众"),
        avatar: String(dObj.face || ""),
        payLevel: 0,
        fansClub: null,
        badges: []
      },
      content: `送出 ${giftNameStr} ×${numCount}`,
      gift: {
        giftId: String(dObj.giftId || ""),
        giftName: giftNameStr,
        diamondCount: Number(dObj.price || 0),
        repeatCount: numCount,
        comboCount: numCount,
        groupCount: 1,
        groupId: String(dObj.batch_combo_id || ""),
        repeatEnd: true,
        combo: false
      }
    }
  }

  if (cmdStr === "SUPER_CHAT_MESSAGE") {
    const dObj = jsonObj?.data || {}
    const userInfoObj = dObj.user_info || {}
    const priceNum = Number(dObj.price || 0)
    const msgStr = String(dObj.message || "").trim()
    return {
      id: String(dObj.id || `bili_sc_${nowNum}`),
      platform: "bilibili",
      roomId: roomIdStr,
      type: "sc",
      ts: Number(dObj.ts || 0) > 0 ? Number(dObj.ts) * 1000 : nowNum,
      user: {
        id: String(dObj.uid || ""),
        nickname: String(userInfoObj.uname || "观众"),
        avatar: String(userInfoObj.face || ""),
        payLevel: 0,
        fansClub: null,
        badges: [`SC ¥${priceNum}`]
      },
      content: `[醒目留言 ¥${priceNum}] ${msgStr}`
    }
  }

  if (cmdStr === "GUARD_BUY") {
    const dObj = jsonObj?.data || {}
    const giftNameStr = String(dObj.gift_name || "大航海")
    const numCount = Number(dObj.num || 1)
    return {
      id: `bili_guard_${dObj.uid || ""}_${dObj.start_time || nowNum}`,
      platform: "bilibili",
      roomId: roomIdStr,
      type: "gift",
      ts: nowNum,
      user: {
        id: String(dObj.uid || ""),
        nickname: String(dObj.username || "观众"),
        avatar: "",
        payLevel: 0,
        fansClub: null,
        badges: [giftNameStr]
      },
      content: `开通了 ${giftNameStr} ×${numCount}`,
      gift: {
        giftId: String(dObj.gift_id || "guard"),
        giftName: giftNameStr,
        diamondCount: Number(dObj.price || 0),
        repeatCount: numCount,
        comboCount: numCount,
        groupCount: 1,
        groupId: "",
        repeatEnd: true,
        combo: false
      }
    }
  }

  if (cmdStr === "INTERACT_WORD") {
    const dObj = jsonObj?.data || {}
    const msgTypeNum = Number(dObj.msg_type || 1)
    const isFollowBool = msgTypeNum === 2
    return {
      id: `bili_iw_${dObj.uid || ""}_${dObj.timestamp || nowNum}_${Math.random().toString(36).slice(2, 5)}`,
      platform: "bilibili",
      roomId: roomIdStr,
      type: isFollowBool ? "follow" : "member",
      ts: Number(dObj.timestamp || 0) > 0 ? Number(dObj.timestamp) * 1000 : nowNum,
      user: {
        id: String(dObj.uid || ""),
        nickname: String(dObj.uname || "观众"),
        avatar: "",
        payLevel: 0,
        fansClub: null,
        badges: []
      },
      content: isFollowBool ? "关注了主播" : "进入直播间"
    }
  }

  if (cmdStr === "LIKE_INFO_V3_CLICK") {
    const dObj = jsonObj?.data || {}
    return {
      id: `bili_like_${dObj.uid || ""}_${nowNum}_${Math.random().toString(36).slice(2, 5)}`,
      platform: "bilibili",
      roomId: roomIdStr,
      type: "like",
      ts: nowNum,
      user: {
        id: String(dObj.uid || ""),
        nickname: String(dObj.uname || "观众"),
        avatar: "",
        payLevel: 0,
        fansClub: null,
        badges: []
      },
      content: String(dObj.like_text || "为主播点赞了")
    }
  }

  if (cmdStr === "ONLINE_RANK_COUNT") {
    const countNum = Number(jsonObj?.data?.count || 0)
    if (countNum > 0) {
      return {
        id: `bili_stat_${nowNum}`,
        platform: "bilibili",
        roomId: roomIdStr,
        type: "room",
        ts: nowNum,
        user: null,
        content: `高能观众 ${countNum.toLocaleString()} 人`,
        stats: {
          online: countNum
        }
      }
    }
  }

  return null
}

/**
 * 解析 B 站二进制弹幕包（兼容浏览器 CDP 帧和直连 WS 帧）
 */
export const decodeBilibiliBuffer = (buf, roomIdStr = "") => {
  const eventsArr = []
  let isBiliPacketBool = false
  if (!buf || buf.length < HEADER_LEN_NUM) {
    return {
      isBiliPacketBool,
      eventsArr
    }
  }

  let offsetNum = 0
  while (offsetNum + HEADER_LEN_NUM <= buf.length) {
    const packetLenNum = buf.readUInt32BE(offsetNum)
    const headerLenNum = buf.readUInt16BE(offsetNum + 4)
    const verNum = buf.readUInt16BE(offsetNum + 6)
    const opNum = buf.readUInt32BE(offsetNum + 8)

    if (packetLenNum < HEADER_LEN_NUM || headerLenNum !== HEADER_LEN_NUM || offsetNum + packetLenNum > buf.length) {
      break
    }
    if (verNum > 3 || (opNum !== 3 && opNum !== 5 && opNum !== 8)) {
      break
    }

    isBiliPacketBool = true
    const bodyBuf = buf.subarray(offsetNum + headerLenNum, offsetNum + packetLenNum)
    offsetNum += packetLenNum

    if (opNum === 3 && bodyBuf.length >= 4) {
      const popNum = bodyBuf.readUInt32BE(0)
      eventsArr.push({
        id: `bili_pop_${Date.now()}`,
        platform: "bilibili",
        roomId: roomIdStr,
        type: "room",
        ts: Date.now(),
        user: null,
        content: `人气值 ${popNum.toLocaleString()}`,
        stats: {
          popularity: popNum
        }
      })
      continue
    }

    if (opNum !== 5) {
      continue
    }

    if (verNum === 2) {
      try {
        const inflatedBuf = zlib.inflateSync(bodyBuf)
        const subObj = decodeBilibiliBuffer(inflatedBuf, roomIdStr)
        for (const evObj of subObj.eventsArr) {
          eventsArr.push(evObj)
        }
      } catch {
        // ignore corrupt frame
      }
      continue
    }

    if (verNum === 3) {
      try {
        const brotliBuf = zlib.brotliDecompressSync(bodyBuf)
        const subObj = decodeBilibiliBuffer(brotliBuf, roomIdStr)
        for (const evObj of subObj.eventsArr) {
          eventsArr.push(evObj)
        }
      } catch {
        // ignore corrupt frame
      }
      continue
    }

    try {
      const jsonObj = JSON.parse(bodyBuf.toString("utf8"))
      const evObj = normalizeBiliJsonEvent(jsonObj, roomIdStr)
      if (evObj) {
        eventsArr.push(evObj)
      }
    } catch {
      // ignore non-json
    }
  }

  return {
    isBiliPacketBool,
    eventsArr
  }
}

export const decodeBilibiliWsBase64Frame = (payloadBase64Str, roomIdStr = "") => {
  if (!payloadBase64Str) {
    return {
      isBiliPacketBool: false,
      eventsArr: []
    }
  }
  try {
    const rawBuf = Buffer.from(payloadBase64Str, "base64")
    return decodeBilibiliBuffer(rawBuf, roomIdStr)
  } catch {
    return {
      isBiliPacketBool: false,
      eventsArr: []
    }
  }
}

const buildBiliPacket = (bodyStr, opNum) => {
  const bodyBuf = Buffer.from(bodyStr, "utf8")
  const headerBuf = Buffer.alloc(HEADER_LEN_NUM)
  headerBuf.writeUInt32BE(HEADER_LEN_NUM + bodyBuf.length, 0)
  headerBuf.writeUInt16BE(HEADER_LEN_NUM, 4)
  headerBuf.writeUInt16BE(1, 6)
  headerBuf.writeUInt32BE(opNum, 8)
  headerBuf.writeUInt32BE(1, 12)
  return Buffer.concat([headerBuf, bodyBuf])
}

/**
 * 可选：B 站免浏览器轻量 WS 直连客户端
 */
export const createBilibiliDirectClient = ({ roomIdStr, onEventsFn, onStatusFn }) => {
  let wsInstance = null
  let heartbeatTimer = null
  let stoppedBool = false

  const stop = () => {
    stoppedBool = true
    if (heartbeatTimer) {
      clearInterval(heartbeatTimer)
      heartbeatTimer = null
    }
    if (wsInstance) {
      try {
        wsInstance.close()
      } catch {
        // ignore
      }
      wsInstance = null
    }
  }

  const start = async () => {
    stoppedBool = false
    onStatusFn("connecting", "正在解析 B 站真实房间号...")
    let realRoomIdNum = Number(roomIdStr) || 0
    try {
      const initRes = await axios.get(`https://api.live.bilibili.com/room/v1/Room/room_init?id=${encodeURIComponent(roomIdStr)}`, {
        timeout: 8000,
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        }
      })
      if (initRes?.data?.code === 0 && initRes?.data?.data?.room_id) {
        realRoomIdNum = Number(initRes.data.data.room_id)
      }
    } catch (err) {
      console.error("[BilibiliDirect] 获取真实房间号失败，使用原房间号重试:", err?.message || err)
    }

    if (stoppedBool) {
      return
    }
    if (!realRoomIdNum) {
      onStatusFn("error", "房间号无效，请输入数字房间号")
      return
    }

    wsInstance = new WebSocket("wss://broadcastlv.chat.bilibili.com/sub")
    wsInstance.on("open", () => {
      if (stoppedBool) {
        stop()
        return
      }
      const authStr = JSON.stringify({
        uid: 0,
        roomid: realRoomIdNum,
        protover: 3,
        platform: "web",
        type: 2
      })
      wsInstance.send(buildBiliPacket(authStr, 7))
      onStatusFn("live", `已直连 B 站房间 ${realRoomIdNum}（游客态昵称可能打码，推荐用浏览器旁观模式）`)
      heartbeatTimer = setInterval(() => {
        if (wsInstance && wsInstance.readyState === WebSocket.OPEN) {
          wsInstance.send(buildBiliPacket("[object Object]", 2))
        }
      }, 30000)
    })

    wsInstance.on("message", (dataBuf) => {
      if (stoppedBool) {
        return
      }
      const buf = Buffer.isBuffer(dataBuf) ? dataBuf : Buffer.from(dataBuf)
      const parsedObj = decodeBilibiliBuffer(buf, String(realRoomIdNum))
      if (parsedObj.eventsArr.length > 0) {
        onEventsFn(parsedObj.eventsArr)
      }
    })

    wsInstance.on("close", () => {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer)
        heartbeatTimer = null
      }
      if (!stoppedBool) {
        onStatusFn("disconnected", "B 站直连连接已断开")
      }
    })

    wsInstance.on("error", (err) => {
      console.error("[BilibiliDirect] WS 异常:", err)
      if (!stoppedBool) {
        onStatusFn("error", `B 站直连失败: ${err?.message || String(err)}`)
      }
    })
  }

  return {
    start,
    stop
  }
}
