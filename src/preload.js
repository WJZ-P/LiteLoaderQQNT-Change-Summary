// Electron 主进程 与 渲染进程 交互的桥梁
const {contextBridge, ipcRenderer} = require("electron");

// console.log('[Change Summary] preload.js 开始加载...')

// 存储配置的缓存
let configCache = null;

// 初始化时获取配置
(async () => {
    try {
        configCache = await ipcRenderer.invoke("LiteLoader.change_summary.getConfig");
        // console.log('[Change Summary] 配置已加载:', configCache)
    } catch (e) {
        console.error('[Change Summary] 加载配置失败:', e);
    }
})();

// 获取随机文本（同步版本，使用 XMLHttpRequest）
function getRandomTextSync(config) {
    try {
        const xhr = new XMLHttpRequest();
        xhr.open('GET', config.randomTextApi, false);
        xhr.send();
        if (xhr.status === 200) {
            const json = JSON.parse(xhr.responseText);
            if (json.hasOwnProperty(config.randomTextApiKey)) {
                return json[config.randomTextApiKey];
            }
        }
        return false;
    } catch (e) {
        console.error('[Change Summary] 获取随机文本失败:', e);
        return false;
    }
}

// 修改消息中的图片外显（同步版本）
function modifyPicSummarySync(msgElements, config) {
    for (let item of msgElements) {
        if (item.elementType === 2 && item.picElement) {
            // console.log('[Change Summary] 修改前 picElement:', JSON.stringify(item.picElement))
            const subtype = item.picElement.picSubType;
            const useRandom = subtype === 1 ? config.isMemeOTuseRandom : config.isPicOTuseRandom;
            const outsideText = subtype === 1 ? config.memeOutsideText : config.picOutsideText;

            let summary = outsideText;
            if (useRandom) {
                const randomText = getRandomTextSync(config);
                if (randomText) summary = randomText;
            }
            item.picElement.summary = summary;
            // console.log('[Change Summary] 修改后 picElement:', JSON.stringify(item.picElement))
        }
        else if (item.elementType === 11 && item.marketFaceElement) {
            // console.log('[Change Summary] 修改前 marketFaceElement:', JSON.stringify(item.marketFaceElement))
            const useRandom = config.isMemeOTuseRandom;
            const outsideText = config.memeOutsideText;

            let summary = outsideText;
            if (useRandom) {
                const randomText = getRandomTextSync(config);
                if (randomText) summary = randomText;
            }
            item.marketFaceElement.faceName = summary;
            // console.log('[Change Summary] 修改后 marketFaceElement:', JSON.stringify(item.marketFaceElement))
        }
    }
}

// 代理 ipcRenderer.send 来拦截消息发送
const originalSend = ipcRenderer.send.bind(ipcRenderer);
ipcRenderer.send = function(channel, ...args) {
    const cmdName = args?.[0]?.cmdName;
    
    if (cmdName === 'nodeIKernelMsgService/sendMsg' && configCache) {
        // console.log('[Change Summary] 拦截到 sendMsg，channel:', channel)
        try {
            const payload = args?.[0]?.payload;
            if (payload && Array.isArray(payload) && payload[0]?.msgElements) {
                // console.log('[Change Summary] 修改前完整 args[0]:', JSON.stringify(args[0]))
                modifyPicSummarySync(payload[0].msgElements, configCache);
                // console.log('[Change Summary] 修改后完整 args[0]:', JSON.stringify(args[0]))
            }
        } catch (e) {
            console.error('[Change Summary] 处理消息失败:', e);
        }
    }
    
    return originalSend(channel, ...args);
};

// console.log('[Change Summary] IPC 拦截已设置')

// 在window对象下导出只读对象
contextBridge.exposeInMainWorld("change_summary", {
    getMenuHTML: () => ipcRenderer.invoke("LiteLoader.change_summary.getMenuHTML"),
    getConfig: () => ipcRenderer.invoke("LiteLoader.change_summary.getConfig"),
    setConfig: (newConfig) => {
        configCache = newConfig;
        return ipcRenderer.invoke("LiteLoader.change_summary.setConfig", newConfig);
    },
});

// console.log('[Change Summary] preload.js 加载完成')