import Joi from "joi"
import appManager from "../../../apps/appManager.js"

// 隔离的动态工具缓存 Map: appType -> Map(id -> toolModule)
const dynamicToolsCache = new Map()

async function loadAppTools(appType) {
  const appTools = await appManager.scanAppTools(appType)
  const toolMap = new Map()
  for (const tool of appTools) {
    toolMap.set(tool.id, tool)
  }
  dynamicToolsCache.set(appType, toolMap)
}

export default {
  name: "代理调用App工具",
  id: "appCall",

  mode: {
    async read(argObj, metaData) {
      try {
        if (!dynamicToolsCache.has(argObj.appType)) {
          await loadAppTools(argObj.appType)
        }
        const tool = dynamicToolsCache.get(argObj.appType).get(argObj.id)
        return tool.mode.read
      } catch (err) {
        console.error(`[appCall] 读取工具 mode.read 失败 (${argObj?.appType}/${argObj?.id}):`, err)
        throw new Error(
          `读取 App "${argObj?.appType}" 工具 "${argObj?.id}" 权限模式失败（可能 App 不存在或该工具不在该 App 的 appCall 中，请先用 appGetHelp 核对）。原始错误: ${err.message}`,
          { cause: err }
        )
      }
    },
    async write(argObj, metaData) {
      try {
        if (!dynamicToolsCache.has(argObj.appType)) {
          await loadAppTools(argObj.appType)
        }
        const tool = dynamicToolsCache.get(argObj.appType).get(argObj.id)
        return tool.mode.write
      } catch (err) {
        console.error(`[appCall] 读取工具 mode.write 失败 (${argObj?.appType}/${argObj?.id}):`, err)
        throw new Error(
          `读取 App "${argObj?.appType}" 工具 "${argObj?.id}" 权限模式失败（可能 App 不存在或该工具不在该 App 的 appCall 中，请先用 appGetHelp 核对）。原始错误: ${err.message}`,
          { cause: err }
        )
      }
    }
  },

  async fn(argObj, metaData) {
    const { value, error } = this.joi().validate(argObj)
    if (error) return "错误：" + error.details[0].message

    const { appType, id, arguments: toolArgs } = value

    // 1. 确保对应 App 的工具已扫描加载到隔离缓存中
    if (!dynamicToolsCache.has(appType)) {
      if (!appManager.appDefs.has(appType)) {
        return `错误：未知的 App 类型 "${appType}"。请调用 appGetList 确认已安装列表。`
      }

      try {
        await loadAppTools(appType)
      } catch (e) {
        return `扫描 App "${appType}" 的工具集失败：${e.message}`
      }
    }

    const tool = dynamicToolsCache.get(appType).get(id)

    if (!tool) {
      return `错误：App "${appType}" 不支持 ID 为 "${id}" 的工具。请使用 appGetHelp 查询该 App 的专属工具列表。`
    }

    // 权限校验：已在全局工具表中的工具必须直接调用（由外层 aiAsk.js 的 allowUseTools 统一管控），禁止借道 appCall 代理；
    // 未进入全局表的按需 App 工具（如 svgEditor）则由外层 appCall 权限本身管控放行
    if (metaData?.config?.toolAccessMode === 'chatOnly') {
      return "当前为仅聊天模式，该工具调用已被系统拦截"
    }
    if (appManager.getTools().some(t => t.id === tool.id)) {
      return `错误：工具 "${tool.id}" 已在系统全局工具列表中，请直接调用该工具，不要通过 appCall 代理调用。`
    }

    // 2. 参数二次 Joi 强校验
    let validatedArgs = toolArgs
    if (typeof tool.joi === 'function') {
      const toolSchema = tool.joi()
      if (toolSchema) {
        const { value: resArgs, error: valError } = toolSchema.validate(toolArgs)
        if (valError) {
          return `参数校验错误：App "${appType}" 工具 "${id}" 输入参数格式不正确。\n原因：${valError.details[0].message}`
        }
        validatedArgs = resArgs
      }
    }

    // 3. 执行工具逻辑
    try {
      return await tool.fn(validatedArgs, metaData)
    } catch (e) {
      return `执行 App "${appType}" 工具 "${id}" 失败：${e.message}`
    }
  },

  joi() {
    return Joi.object({
      appType: Joi.string().required().description("必填 目标 App 的类型 ID，例如 aiRpg"),
      id: Joi.string().required().description("必填 目标工具的唯一 ID，对应 tool.id，可调用 appGetHelp 查询"),
      arguments: Joi.object().unknown(true).default({}).description("必填 工具入参对象，具体结构请参考 appGetHelp")
    })
  },

  getDoc() {
    return "代理调用指定 App 的专属工具。可配合 appGetHelp 查询各 App 支持的工具详情与入参格式。"
  }
}
