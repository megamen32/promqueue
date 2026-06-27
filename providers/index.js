/* Chat Queue providers registry. */
(function() {
    window.ChatQueueProviderOrder = ['zai', 'chatgpt', 'claude', 'gemini', 'copilot', 'deepseek', 'qwen', 'aistudio'];
    window.createChatQueueProviders = function createChatQueueProviders(baseAdapter, runtime) {
        const factories = window.ChatQueueProviderFactories || {};
        const providers = {};
        for (const key of window.ChatQueueProviderOrder) {
            if (typeof factories[key] !== 'function') {
                console.warn(`[CQ] Provider factory missing: ${key}`);
                continue;
            }
            providers[key] = factories[key]({ baseAdapter, runtime });
        }
        return providers;
    };
})();
