import zlib from "zlib"

// 轻量纯 JS Protobuf Wire 解码器（零第三方依赖），字段号对齐抖音 Webcast Push 协议

const readVarintBigInt = (buf, offsetNum, endNum) => {
  let resultBig = 0n
  let shiftBig = 0n
  let posNum = offsetNum
  while (posNum < endNum) {
    const byteNum = buf[posNum++]
    resultBig |= BigInt(byteNum & 0x7f) << shiftBig
    if ((byteNum & 0x80) === 0) {
      return {
        valueBig: resultBig,
        nextPosNum: posNum
      }
    }
    shiftBig += 7n
    if (shiftBig > 70n) {
      throw new Error("varint overflow")
    }
  }
  throw new Error("truncated varint")
}

const iterateFields = (buf, onFieldFn) => {
  if (!buf || buf.length === 0) {
    return
  }
  let posNum = 0
  const endNum = buf.length
  while (posNum < endNum) {
    const tagObj = readVarintBigInt(buf, posNum, endNum)
    posNum = tagObj.nextPosNum
    const tagNum = Number(tagObj.valueBig)
    const fieldNum = tagNum >>> 3
    const wireTypeNum = tagNum & 0x07
    if (fieldNum <= 0) {
      break
    }

    if (wireTypeNum === 0) {
      const valObj = readVarintBigInt(buf, posNum, endNum)
      posNum = valObj.nextPosNum
      onFieldFn(fieldNum, 0, valObj.valueBig)
    } else if (wireTypeNum === 1) {
      if (posNum + 8 > endNum) {
        break
      }
      const sliceBuf = buf.subarray(posNum, posNum + 8)
      posNum += 8
      onFieldFn(fieldNum, 1, sliceBuf)
    } else if (wireTypeNum === 2) {
      const lenObj = readVarintBigInt(buf, posNum, endNum)
      posNum = lenObj.nextPosNum
      const lenNum = Number(lenObj.valueBig)
      if (lenNum < 0 || posNum + lenNum > endNum) {
        break
      }
      const sliceBuf = buf.subarray(posNum, posNum + lenNum)
      posNum += lenNum
      onFieldFn(fieldNum, 2, sliceBuf)
    } else if (wireTypeNum === 5) {
      if (posNum + 4 > endNum) {
        break
      }
      const sliceBuf = buf.subarray(posNum, posNum + 4)
      posNum += 4
      onFieldFn(fieldNum, 5, sliceBuf)
    } else {
      break
    }
  }
}

const decodeUtf8 = (buf) => {
  try {
    return Buffer.from(buf).toString("utf8")
  } catch {
    return ""
  }
}

const decodeHeadersList = (buf) => {
  let keyStr = ""
  let valueStr = ""
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 2 && fieldNum === 1) {
      keyStr = decodeUtf8(val)
    } else if (wireTypeNum === 2 && fieldNum === 2) {
      valueStr = decodeUtf8(val)
    }
  })
  return {
    keyStr,
    valueStr
  }
}

const decodePushFrame = (buf) => {
  const headersObj = {}
  let payloadTypeStr = ""
  let payloadBuf = Buffer.alloc(0)
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 2 && fieldNum === 5) {
      const hObj = decodeHeadersList(val)
      if (hObj.keyStr) {
        headersObj[hObj.keyStr] = hObj.valueStr
      }
    } else if (wireTypeNum === 2 && fieldNum === 7) {
      payloadTypeStr = decodeUtf8(val)
    } else if (wireTypeNum === 2 && fieldNum === 8) {
      payloadBuf = Buffer.from(val)
    }
  })
  return {
    headersObj,
    payloadTypeStr,
    payloadBuf
  }
}

const decodeMessageWrapper = (buf) => {
  let methodStr = ""
  let payloadBuf = Buffer.alloc(0)
  let msgIdStr = ""
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 2 && fieldNum === 1) {
      methodStr = decodeUtf8(val)
    } else if (wireTypeNum === 2 && fieldNum === 2) {
      payloadBuf = Buffer.from(val)
    } else if (wireTypeNum === 0 && fieldNum === 3) {
      msgIdStr = val.toString()
    }
  })
  return {
    methodStr,
    payloadBuf,
    msgIdStr
  }
}

const decodeResponse = (buf) => {
  const messagesArr = []
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 2 && fieldNum === 1) {
      const msgObj = decodeMessageWrapper(val)
      if (msgObj.methodStr) {
        messagesArr.push(msgObj)
      }
    }
  })
  return messagesArr
}

const decodeCommon = (buf) => {
  let msgIdStr = ""
  let roomIdStr = ""
  let createTimeNum = 0
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 0 && fieldNum === 2) {
      msgIdStr = val.toString()
    } else if (wireTypeNum === 0 && fieldNum === 3) {
      roomIdStr = val.toString()
    } else if (wireTypeNum === 0 && fieldNum === 4) {
      createTimeNum = Number(val)
    }
  })
  return {
    msgIdStr,
    roomIdStr,
    createTimeNum
  }
}

const decodeImageContent = (buf) => {
  let nameStr = ""
  let altTextStr = ""
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 2 && fieldNum === 1) {
      nameStr = decodeUtf8(val)
    } else if (wireTypeNum === 2 && fieldNum === 4) {
      altTextStr = decodeUtf8(val)
    }
  })
  return {
    nameStr,
    altTextStr
  }
}

const decodeImage = (buf) => {
  const urlListArr = []
  let uriStr = ""
  let imageTypeNum = 0
  let contentObj = {
    nameStr: "",
    altTextStr: ""
  }
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 2 && fieldNum === 1) {
      urlListArr.push(decodeUtf8(val))
    } else if (wireTypeNum === 2 && fieldNum === 2) {
      uriStr = decodeUtf8(val)
    } else if (wireTypeNum === 0 && fieldNum === 6) {
      imageTypeNum = Number(val)
    } else if (wireTypeNum === 2 && fieldNum === 8) {
      contentObj = decodeImageContent(val)
    }
  })
  return {
    urlListArr,
    uriStr,
    imageTypeNum,
    contentObj
  }
}

const decodePayGrade = (buf) => {
  let levelNum = 0
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 0 && fieldNum === 6) {
      levelNum = Number(val)
    }
  })
  return levelNum
}

const decodeFansClubData = (buf) => {
  let clubNameStr = ""
  let levelNum = 0
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 2 && fieldNum === 1) {
      clubNameStr = decodeUtf8(val)
    } else if (wireTypeNum === 0 && fieldNum === 2) {
      levelNum = Number(val)
    }
  })
  return {
    clubNameStr,
    levelNum
  }
}

const decodeFansClub = (buf) => {
  let dataObj = {
    clubNameStr: "",
    levelNum: 0
  }
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 2 && fieldNum === 1) {
      dataObj = decodeFansClubData(val)
    }
  })
  return dataObj
}

const extractFirstHttpUrl = (urlListArr) => {
  for (const urlStr of urlListArr) {
    if (typeof urlStr === "string" && urlStr.startsWith("http")) {
      return urlStr
    }
  }
  return ""
}

const extractBadges = (imgArr) => {
  const badgesArr = []
  for (const imgObj of imgArr) {
    const urlStr = extractFirstHttpUrl(imgObj.urlListArr) || imgObj.uriStr
    if (imgObj.imageTypeNum === 59 || /\/subscribe_/.test(urlStr)) {
      badgesArr.push(/yearly/.test(urlStr) ? "V年" : "V")
      continue
    }
    const textStr = String(imgObj.contentObj?.altTextStr || "").trim()
    if (textStr && textStr !== "勋章") {
      badgesArr.push(textStr)
    }
  }
  return Array.from(new Set(badgesArr))
}

const decodeUser = (buf) => {
  let idStr = ""
  let idExplicitStr = ""
  let nickNameStr = ""
  let avatarUrlStr = ""
  let payLevelNum = 0
  let fansClubObj = null
  const oldBadgesArr = []
  const newBadgesArr = []

  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 0 && fieldNum === 1) {
      idStr = val.toString()
    } else if (wireTypeNum === 2 && fieldNum === 3) {
      nickNameStr = decodeUtf8(val)
    } else if (wireTypeNum === 2 && (fieldNum === 9 || fieldNum === 10 || fieldNum === 11)) {
      if (!avatarUrlStr) {
        avatarUrlStr = extractFirstHttpUrl(decodeImage(val).urlListArr)
      }
    } else if (wireTypeNum === 2 && fieldNum === 21) {
      oldBadgesArr.push(decodeImage(val))
    } else if (wireTypeNum === 2 && fieldNum === 23) {
      payLevelNum = decodePayGrade(val)
    } else if (wireTypeNum === 2 && fieldNum === 24) {
      const clubObj = decodeFansClub(val)
      if (clubObj.clubNameStr || clubObj.levelNum > 0) {
        fansClubObj = {
          name: clubObj.clubNameStr,
          level: clubObj.levelNum
        }
      }
    } else if (wireTypeNum === 2 && fieldNum === 61) {
      newBadgesArr.push(decodeImage(val))
    } else if (wireTypeNum === 2 && fieldNum === 1029) {
      idExplicitStr = decodeUtf8(val)
    }
  })

  const badgesArr = extractBadges(newBadgesArr.length > 0 ? newBadgesArr : oldBadgesArr)
  return {
    id: idExplicitStr || idStr || "",
    nickname: nickNameStr || "匿名观众",
    avatar: avatarUrlStr,
    payLevel: payLevelNum,
    fansClub: fansClubObj,
    badges: badgesArr
  }
}

const decodeTextPlain = (buf) => {
  const segArr = []
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 2 && fieldNum === 4) {
      let textStr = ""
      let mentionStr = ""
      let emoteStr = ""
      iterateFields(val, (pFieldNum, pWireTypeNum, pVal) => {
        if (pWireTypeNum === 2 && pFieldNum === 11) {
          textStr = decodeUtf8(pVal)
        } else if (pWireTypeNum === 2 && pFieldNum === 21) {
          iterateFields(pVal, (uFieldNum, uWireTypeNum, uVal) => {
            if (uWireTypeNum === 2 && uFieldNum === 1) {
              const uObj = decodeUser(uVal)
              if (uObj.nickname) {
                mentionStr = `@${uObj.nickname}`
              }
            }
          })
        } else if (pWireTypeNum === 2 && pFieldNum === 25) {
          iterateFields(pVal, (iFieldNum, iWireTypeNum, iVal) => {
            if (iWireTypeNum === 2 && iFieldNum === 1) {
              const imgObj = decodeImage(iVal)
              const labelStr = imgObj.contentObj?.nameStr || imgObj.contentObj?.altTextStr || "表情"
              emoteStr = `[${labelStr}]`
            }
          })
        }
      })
      if (mentionStr) {
        segArr.push(mentionStr)
      } else if (emoteStr) {
        segArr.push(emoteStr)
      } else if (textStr) {
        segArr.push(textStr)
      }
    }
  })
  return segArr.join("")
}

const decodeGiftStruct = (buf) => {
  let idStr = ""
  let nameStr = ""
  let diamondCountNum = 0
  let comboBool = false
  iterateFields(buf, (fieldNum, wireTypeNum, val) => {
    if (wireTypeNum === 0 && fieldNum === 5) {
      idStr = val.toString()
    } else if (wireTypeNum === 0 && fieldNum === 10) {
      comboBool = Number(val) !== 0
    } else if (wireTypeNum === 0 && fieldNum === 12) {
      diamondCountNum = Number(val)
    } else if (wireTypeNum === 2 && fieldNum === 16) {
      nameStr = decodeUtf8(val)
    }
  })
  return {
    idStr,
    nameStr,
    diamondCountNum,
    comboBool
  }
}

const normalizeTs = (rawTsNum) => {
  if (!Number.isFinite(rawTsNum) || rawTsNum <= 0) {
    return Date.now()
  }
  return rawTsNum < 1e12 ? rawTsNum * 1000 : rawTsNum
}

const decodeSingleDouyinMessage = (msgObj, roomIdStr) => {
  const methodStr = msgObj.methodStr
  const buf = msgObj.payloadBuf
  let commonObj = {
    msgIdStr: "",
    roomIdStr: "",
    createTimeNum: 0
  }
  let userObj = null

  if (methodStr === "WebcastChatMessage") {
    let contentStr = ""
    let rtfStr = ""
    iterateFields(buf, (fieldNum, wireTypeNum, val) => {
      if (wireTypeNum === 2 && fieldNum === 1) {
        commonObj = decodeCommon(val)
      } else if (wireTypeNum === 2 && fieldNum === 2) {
        userObj = decodeUser(val)
      } else if (wireTypeNum === 2 && fieldNum === 3) {
        contentStr = decodeUtf8(val)
      } else if (wireTypeNum === 2 && (fieldNum === 40 || fieldNum === 41)) {
        const parsedStr = decodeTextPlain(val)
        if (parsedStr) {
          rtfStr = parsedStr
        }
      }
    })
    const finalContentStr = (contentStr || rtfStr || "").trim()
    if (!finalContentStr) {
      return null
    }
    return {
      id: msgObj.msgIdStr || commonObj.msgIdStr || `dy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      platform: "douyin",
      roomId: roomIdStr || commonObj.roomIdStr || "",
      type: "chat",
      ts: normalizeTs(commonObj.createTimeNum),
      user: userObj || { id: "", nickname: "匿名观众", avatar: "", payLevel: 0, fansClub: null, badges: [] },
      content: finalContentStr
    }
  }

  if (methodStr === "WebcastEmojiChatMessage") {
    let defaultContentStr = ""
    let emojiTextStr = ""
    iterateFields(buf, (fieldNum, wireTypeNum, val) => {
      if (wireTypeNum === 2 && fieldNum === 1) {
        commonObj = decodeCommon(val)
      } else if (wireTypeNum === 2 && fieldNum === 2) {
        userObj = decodeUser(val)
      } else if (wireTypeNum === 2 && fieldNum === 4) {
        emojiTextStr = decodeTextPlain(val)
      } else if (wireTypeNum === 2 && fieldNum === 5) {
        defaultContentStr = decodeUtf8(val)
      }
    })
    return {
      id: msgObj.msgIdStr || commonObj.msgIdStr || `dy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      platform: "douyin",
      roomId: roomIdStr || commonObj.roomIdStr || "",
      type: "chat",
      ts: normalizeTs(commonObj.createTimeNum),
      user: userObj || { id: "", nickname: "匿名观众", avatar: "", payLevel: 0, fansClub: null, badges: [] },
      content: (defaultContentStr || emojiTextStr || "[大表情]").trim()
    }
  }

  if (methodStr === "WebcastGiftMessage") {
    let giftIdStr = ""
    let groupCountNum = 1
    let repeatCountNum = 1
    let comboCountNum = 1
    let repeatEndBool = false
    let groupIdStr = ""
    let giftStructObj = {
      idStr: "",
      nameStr: "",
      diamondCountNum: 0,
      comboBool: false
    }
    iterateFields(buf, (fieldNum, wireTypeNum, val) => {
      if (wireTypeNum === 2 && fieldNum === 1) {
        commonObj = decodeCommon(val)
      } else if (wireTypeNum === 0 && fieldNum === 2) {
        giftIdStr = val.toString()
      } else if (wireTypeNum === 0 && fieldNum === 4) {
        groupCountNum = Number(val) || 1
      } else if (wireTypeNum === 0 && fieldNum === 5) {
        repeatCountNum = Number(val) || 1
      } else if (wireTypeNum === 0 && fieldNum === 6) {
        comboCountNum = Number(val) || 1
      } else if (wireTypeNum === 2 && fieldNum === 7) {
        userObj = decodeUser(val)
      } else if (wireTypeNum === 0 && fieldNum === 9) {
        repeatEndBool = Number(val) !== 0
      } else if (wireTypeNum === 0 && fieldNum === 11) {
        groupIdStr = val.toString()
      } else if (wireTypeNum === 2 && fieldNum === 15) {
        giftStructObj = decodeGiftStruct(val)
      }
    })
    const resolvedGiftIdStr = giftIdStr || giftStructObj.idStr || "unknown"
    const giftNameStr = giftStructObj.nameStr || "礼物"
    return {
      id: msgObj.msgIdStr || commonObj.msgIdStr || `dy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      platform: "douyin",
      roomId: roomIdStr || commonObj.roomIdStr || "",
      type: "gift",
      ts: normalizeTs(commonObj.createTimeNum),
      user: userObj || { id: "", nickname: "匿名观众", avatar: "", payLevel: 0, fansClub: null, badges: [] },
      content: `送出 ${giftNameStr} ×${repeatCountNum}`,
      gift: {
        giftId: resolvedGiftIdStr,
        giftName: giftNameStr,
        diamondCount: giftStructObj.diamondCountNum,
        repeatCount: repeatCountNum,
        comboCount: comboCountNum,
        groupCount: groupCountNum,
        groupId: groupIdStr,
        repeatEnd: repeatEndBool,
        combo: giftStructObj.comboBool
      }
    }
  }

  if (methodStr === "WebcastMemberMessage") {
    let memberCountNum = 0
    iterateFields(buf, (fieldNum, wireTypeNum, val) => {
      if (wireTypeNum === 2 && fieldNum === 1) {
        commonObj = decodeCommon(val)
      } else if (wireTypeNum === 2 && fieldNum === 2) {
        userObj = decodeUser(val)
      } else if (wireTypeNum === 0 && fieldNum === 3) {
        memberCountNum = Number(val) || 0
      }
    })
    return {
      id: msgObj.msgIdStr || commonObj.msgIdStr || `dy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      platform: "douyin",
      roomId: roomIdStr || commonObj.roomIdStr || "",
      type: "member",
      ts: normalizeTs(commonObj.createTimeNum),
      user: userObj || { id: "", nickname: "观众", avatar: "", payLevel: 0, fansClub: null, badges: [] },
      content: "进入直播间",
      stats: {
        online: memberCountNum
      }
    }
  }

  if (methodStr === "WebcastLikeMessage") {
    let countNum = 1
    let totalNum = 0
    iterateFields(buf, (fieldNum, wireTypeNum, val) => {
      if (wireTypeNum === 2 && fieldNum === 1) {
        commonObj = decodeCommon(val)
      } else if (wireTypeNum === 0 && fieldNum === 2) {
        countNum = Number(val) || 1
      } else if (wireTypeNum === 0 && fieldNum === 3) {
        totalNum = Number(val) || 0
      } else if (wireTypeNum === 2 && fieldNum === 5) {
        userObj = decodeUser(val)
      }
    })
    return {
      id: msgObj.msgIdStr || commonObj.msgIdStr || `dy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      platform: "douyin",
      roomId: roomIdStr || commonObj.roomIdStr || "",
      type: "like",
      ts: normalizeTs(commonObj.createTimeNum),
      user: userObj || { id: "", nickname: "观众", avatar: "", payLevel: 0, fansClub: null, badges: [] },
      content: `点赞 ×${countNum}`,
      stats: {
        likeCount: countNum,
        totalLike: totalNum
      }
    }
  }

  if (methodStr === "WebcastSocialMessage") {
    iterateFields(buf, (fieldNum, wireTypeNum, val) => {
      if (wireTypeNum === 2 && fieldNum === 1) {
        commonObj = decodeCommon(val)
      } else if (wireTypeNum === 2 && fieldNum === 2) {
        userObj = decodeUser(val)
      }
    })
    return {
      id: msgObj.msgIdStr || commonObj.msgIdStr || `dy_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      platform: "douyin",
      roomId: roomIdStr || commonObj.roomIdStr || "",
      type: "follow",
      ts: normalizeTs(commonObj.createTimeNum),
      user: userObj || { id: "", nickname: "观众", avatar: "", payLevel: 0, fansClub: null, badges: [] },
      content: "关注了主播"
    }
  }

  if (methodStr === "WebcastRoomUserSeqMessage") {
    let totalNum = 0
    let popularityNum = 0
    iterateFields(buf, (fieldNum, wireTypeNum, val) => {
      if (wireTypeNum === 2 && fieldNum === 1) {
        commonObj = decodeCommon(val)
      } else if (wireTypeNum === 0 && fieldNum === 3) {
        totalNum = Number(val) || 0
      } else if (wireTypeNum === 0 && fieldNum === 6) {
        popularityNum = Number(val) || 0
      }
    })
    return {
      id: msgObj.msgIdStr || commonObj.msgIdStr || `dy_stat_${Date.now()}`,
      platform: "douyin",
      roomId: roomIdStr || commonObj.roomIdStr || "",
      type: "room",
      ts: normalizeTs(commonObj.createTimeNum),
      user: null,
      content: `在线 ${totalNum.toLocaleString()} 人`,
      stats: {
        online: totalNum,
        popularity: popularityNum
      }
    }
  }

  return null
}

/**
 * 解码一帧来自浏览器 CDP 的抖音 WebSocket Base64 帧
 * 返回 { isPushFrameBool, eventsArr }
 */
export const decodeDouyinWsBase64Frame = (payloadBase64Str, roomIdStr = "") => {
  if (!payloadBase64Str) {
    return {
      isPushFrameBool: false,
      eventsArr: []
    }
  }
  try {
    const rawBuf = Buffer.from(payloadBase64Str, "base64")
    if (rawBuf.length < 4) {
      return {
        isPushFrameBool: false,
        eventsArr: []
      }
    }
    const frameObj = decodePushFrame(rawBuf)
    const isPushFrameBool = frameObj.payloadTypeStr === "msg" || frameObj.payloadTypeStr === "push"
    if (!isPushFrameBool || frameObj.payloadBuf.length === 0) {
      return {
        isPushFrameBool,
        eventsArr: []
      }
    }

    let bodyBuf = frameObj.payloadBuf
    if (frameObj.headersObj.compress_type === "gzip") {
      try {
        bodyBuf = zlib.gunzipSync(bodyBuf)
      } catch {
        return {
          isPushFrameBool: true,
          eventsArr: []
        }
      }
    }

    const rawMsgArr = decodeResponse(bodyBuf)
    const eventsArr = []
    for (const rawMsgObj of rawMsgArr) {
      const evObj = decodeSingleDouyinMessage(rawMsgObj, roomIdStr)
      if (evObj) {
        eventsArr.push(evObj)
      }
    }
    return {
      isPushFrameBool: true,
      eventsArr
    }
  } catch {
    return {
      isPushFrameBool: false,
      eventsArr: []
    }
  }
}
