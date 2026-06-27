/* Chat Queue provider: zai
 * Loaded before content.js. Registers a factory instead of hardcoding providers in content.js.
 */
(function() {
    window.ChatQueueProviderFactories = window.ChatQueueProviderFactories || {};
    window.ChatQueueProviderFactories.zai = function createZaiProvider({ baseAdapter, runtime }) {
        const { genState, log } = runtime;
        return {
    ...baseAdapter,
    name:"zai",
    programmaticInput: false,

    getComposer(){
        const sels=['#chat-input','textarea[id="chat-input"]','textarea[placeholder*="Send a Message"]','textarea[placeholder*="Message"]','textarea[dir="auto"]'];
        for(const s of sels){ try{ const el=document.querySelector(s); if(el&&el.offsetParent!==null) return el; }catch(e){} }
        return null;
    },
    clickSend(){
        const sels=['button#send-message-button','button[aria-label="Send Message"]','div[aria-label="Send Message"] button'];
        for(const s of sels){
            const b=document.querySelector(s);
            if(b&&!b.disabled&&b.offsetParent!==null&&!b.hasAttribute('aria-disabled')){ b.click(); return true; }
        }
        return false;
    },
    watch(){
        const update=()=>{
            let on=false;
            let reason="none";
            const stopSelectors=['div[aria-label="Stop"]','button[aria-label="Stop"]','button[aria-label="Stop generating"]'];
            for(const sel of stopSelectors){ try{ const stop=document.querySelector(sel); if(stop&&stop.offsetParent!==null){ on=true; reason=`stop: ${sel}`; break; } }catch(e){} }
            if(!on){
                const stopArea=document.querySelector('div[aria-label="Stop"]');
                const sendArea=document.querySelector('div[aria-label="Send Message"]');
                if(stopArea&&stopArea.offsetParent!==null&&(!sendArea||sendArea.offsetParent===null)){ on=true; reason="stop-visible-send-hidden"; }
            }
            const prevState=genState.is();
            if(on!==prevState) log(`z.ai gen: ${prevState}->${on} (${reason})`);
            genState.set(on);
        };
        update();
        const mo=new MutationObserver(update);
        mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-label","disabled","class","style","data-state"]});
    }
};

    };
})();
