
import crypto from "crypto"
let options = {};

options["global_terminalShell"] = {
  group1: "全局",
  group2: "终端",
  group3: "配置",
  type: "string",
  key: "global_terminalShell",
  name: "命令行程序",
  value: {
    win: "powershell.exe",
    mac: "zsh",
    linux: "zsh",
  },
  joi: function () {
    return Joi.object({
      win: Joi.string(),
      mac: Joi.string(),
      linux: Joi.string()
    })
  }
};

options["global_terminalFontFamily"] = {
  group1: "全局",
  group2: "终端",
  group3: "配置",
  type: "string",
  key: "global_terminalFontFamily",
  name: "终端字体",
  value: 'Fira Code, Menlo, Monaco, "Courier New", monospace',
  joi: function () {
    return Joi.string()
  }
};

options["global_actorSwitch"] = {
  group1: "全局",
  group2: "界面",
  group3: "互动角色",
  type: "object",
  key: "global_actorSwitch",
  name: "角色开关",
  value: 1,
  joi: function () {
    return Joi.number().valid(0, 1).strict();
  }
};

options["global_themeColor"] = {
  group1: "全局",
  group2: "界面",
  group3: "主题",
  type: "number",
  key: "global_themeColor",
  name: "主题颜色",
  value: 2,
  joi: function () {
    return Joi.number().valid(0, 1, 2).strict();
  }
};

options["ai_aiSwitch"] = {
  group1: "全局",
  group2: "人工智能",
  group3: "大模型",
  type: "number",
  key: "ai_aiSwitch",
  name: "模型开关",
  value: 1,
  joi: function () {
    return Joi.number().valid(0, 1).strict();
  }
};

options["ai_aiList"] = {
  group1: "全局",
  group2: "人工智能",
  group3: "大模型",
  type: "array",
  key: "ai_aiList",
  name: "模型列表",
  value: [
    {
      name: "模型1",
      model: "model1",
      apiKey: "your_apiKey",
      price: 0.1,
      url: "https://test.com",
      tokenRate: 1,
      system: 0, //是否系统内部使用
      prompt: ``.trim(), //初始提示词
      switch: 1,
      preTokens: 10000,
      contextWindow: 1000000,
    }
  ],
  joi: function () {
    return Joi.array().items(Joi.object({
      id: Joi.string().uuid({ version: "uuidv4" }).default(() => crypto.randomUUID()),
      name: Joi.string().required(),
      model: Joi.string().required(),
      apiKey: Joi.string().required(),
      appid: Joi.string(), //兼容旧版 新版作废
      agentKey: Joi.string(), //兼容旧版 新版作废
      price: Joi.number().strict().required(),
      url: Joi.string().uri().required(),
      tokenRate: Joi.number().strict().required(),
      system: Joi.number().strict().required(),
      prompt: Joi.string().allow("").required(),
      switch: Joi.number().strict().required(),
      preTokens: Joi.number().strict().required(),
      contextWindow: Joi.number().strict().default(1000000)
    }));
  }
};

options["global_language"] = {
  group1: "全局",
  group2: "界面",
  group3: "基本",
  type: "string",
  key: "global_language",
  name: "系统语言",
  value: "cn",
  joi: function () {
    return Joi.string().valid("cn", "en").strict();
  }
};

options["global_projectAutoSave"] = {
  group1: "全局",
  group2: "基本",
  group3: "项目",
  type: "number",
  key: "global_projectAutoSave",
  name: "自动保存",
  value: 1,
  joi: function () {
    return Joi.number().valid(0, 1).strict();
  }
};

export default options;
