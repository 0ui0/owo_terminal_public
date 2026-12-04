export default function getDefaultComData(appManager) {
  const toolIdList = appManager.getTools().map(tool => tool.id)
  return {
    currentModel: "",
    call: null,
    chatLists: [
      {
        id: 0,
        linkid: 0,
        lockedListId: null,
        currentModelId: null,
        toolsMode: 5,
        enableThinking: false,
        thinkControl: false,
        thinkStrength: "medium",
        workDirs: [],
        tokenCompressSwitch: true,
        autoLaunchEditor: false,
        autoConfirmWorkspacePatch: false,
        confirmDeleteScope: 0,
        skipConfirmTools: [],
        defaultTools: [...toolIdList],
        allowUseTools: [...toolIdList],
        replying: false,
        streamChunks: "",
        streamDisplayContent: "",
        streamReasoningChunks: "",
        confirmCmds: [
          /* {
            id: "uuid",
            type: "tip",
            title: "标题",
            content: "内容",
            confirm: "pending", // yes, no
            comment: "", // 管理员备注回传
            listId: 0
          } */
        ],
        tasks: [],
        notes: [],
        graph: { nodes: {}, links: [] }
      }
    ],
    quotes: [],
    darkMode: true,
    faceAction: "smile",
    playFaces: {
      current: "",
      //list: ["待机状态", "腾空", "上下漂浮", "降落", "待机状态", "待机状态", "待机状态", "左右行走"],
      list: ["待机状态"],
      index: 0
    },
    currentTid: "",
    toolsMode: 5, //1提示词模式 2标准工具模式 3 miao模式 4 嫁接模式 5编程模式
    targetChatListId: 0, //光标最后聚焦的会话 id
    enableThinking: false, //深度思考
    thinkControl: false, //思考控制
    thinkStrength: "medium",
    defaultPet: "zCatBlue",
    tokenCompressSwitch: true,
    desktopLayout: [],
    appStates: {}
  }
}
