/* Chat Queue provider: claude
 * Loaded before content.js. Registers a factory instead of hardcoding providers in content.js.
 */
(function() {
    window.ChatQueueProviderFactories = window.ChatQueueProviderFactories || {};
    window.ChatQueueProviderFactories.claude = function createClaudeProvider({ baseAdapter, runtime }) {
        const { genState, log } = runtime;
        return {
    ...baseAdapter,
    name:"claude",

    getComposer(){
        const sels=['textarea[placeholder*="Message"]','div[contenteditable="true"][role="textbox"]','div[contenteditable="true"]'];
        for(const s of sels){ const el=document.querySelector(s); if(el&&el.offsetParent!==null) return el; }
        return null;
    },
    clickSend(){
        const sels=['button[aria-label*="Send"]','button[data-testid*="send"]','button[type="submit"]'];
        for(const s of sels){ const b=document.querySelector(s); if(b&&!b.disabled&&b.offsetParent!==null){ b.click(); return true; } }
        return false;
    },
    watch(){
        const update=()=>{
            let on=false;
            const stop=document.querySelector('button[aria-label*="Stop"], button[data-testid*="stop"]');
            if(stop&&stop.offsetParent!==null) on=true;
            if(!on){ const busy=document.querySelector('[aria-busy="true"], [role="progressbar"], [data-state="loading"]'); if(busy) on=true; }
            genState.set(on);
        };
        update();
        const mo=new MutationObserver(update);
        mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-busy","data-state","disabled","style","class"]});
    }
};

    };
})();
