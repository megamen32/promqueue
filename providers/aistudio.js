/* Chat Queue provider: aistudio
 * Google AI Studio prompt UI.
 */
(function() {
    window.ChatQueueProviderFactories = window.ChatQueueProviderFactories || {};
    window.ChatQueueProviderFactories.aistudio = function createAIStudioProvider({ baseAdapter, runtime }) {
        const { genState, log } = runtime;
        const visible = (el) => !!(el && el.offsetParent !== null);
        const firstVisible = (selectors) => {
            for (const selector of selectors) {
                try {
                    const el = document.querySelector(selector);
                    if (visible(el)) return el;
                } catch (e) {}
            }
            return null;
        };
        return {
            ...baseAdapter,
            name: "aistudio",

            getComposer() {
                return firstVisible(['textarea[aria-label*="prompt" i]', 'textarea[placeholder*="prompt" i]', 'textarea[placeholder*="Message" i]', '[contenteditable="true"]', 'textarea[placeholder]', 'textarea', '[contenteditable="true"][role="textbox"]', '[contenteditable="true"]', '[role="textbox"]']);
            },

            clickSend() {
                const btn = firstVisible(['button[aria-label*="Run" i]', 'button[aria-label*="Send" i]', 'button[type="submit"]', 'button[type="submit"]', 'button[aria-label*="Send" i]', 'button[aria-label*="Submit" i]', 'button[data-testid*="send" i]', 'button[data-testid*="submit" i]']);
                if (btn) { btn.click(); genState.set(true); return true; }
                return baseAdapter.clickSend.call(this);
            },

            watch() {
                const update = () => {
                    const on = !!firstVisible(['button[aria-label*="Stop" i]', 'button[aria-label*="Cancel" i]', 'button[aria-label*="Stop" i]', 'button[data-testid*="stop" i]', '[aria-busy="true"]', '[data-state="loading"]']);
                    genState.set(on);
                };
                update();
                const mo = new MutationObserver(update);
                mo.observe(document.documentElement, {
                    childList: true,
                    subtree: true,
                    attributes: true,
                    attributeFilter: ["aria-label", "disabled", "class", "style", "hidden", "data-testid", "data-state", "aria-busy"]
                });
            }
        };
    };
})();
