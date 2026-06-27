/* Chat Queue provider: chatgpt
 * Loaded before content.js. Registers a factory instead of hardcoding providers in content.js.
 */
(function() {
    window.ChatQueueProviderFactories = window.ChatQueueProviderFactories || {};
    window.ChatQueueProviderFactories.chatgpt = function createChatgptProvider({ baseAdapter, runtime }) {
        const { genState, log } = runtime;
        return {
    ...baseAdapter,
    name:"chatgpt",

    getComposer(){
        const sels=['#prompt-textarea','div.ProseMirror[contenteditable="true"]','textarea[data-testid="prompt-textarea"]','textarea[name="prompt-textarea"]','textarea[placeholder*="Message"]','div[contenteditable="true"][role="textbox"]'];
        for(const s of sels){ try{ const el=document.querySelector(s); if(el&&el.offsetParent!==null) return el; }catch(e){} }
        return null;
    },
    clickSend(){
        const sels=['button[data-testid="send-button"]','button[id="composer-submit-button"]','button[aria-label*="Send"]','button[data-testid*="send"]','form button[type="submit"]'];
        for(const s of sels){
            const b=document.querySelector(s);
            if(b&&!b.disabled&&b.offsetParent!==null&&!b.hasAttribute('aria-disabled')){ b.click(); return true; }
        }
        return false;
    },
    watch(){
        const update=()=>{
            let on=false; let reason="none";
            const streamingAnimation=document.querySelector('.streaming-animation');
            if(streamingAnimation&&streamingAnimation.offsetParent!==null){ on=true; reason="streaming-animation"; }
            if(!on){
                const stopSelectors=['button[aria-label*="Stop streaming"]','button[data-testid="stop-button"]','button[aria-label="Stop generating"]'];
                for(const sel of stopSelectors){
                    try{ const stop=document.querySelector(sel); if(stop&&stop.offsetParent!==null&&!stop.disabled&&!stop.hasAttribute('aria-disabled')){
                        const ariaLabel=stop.getAttribute('aria-label')||''; const testId=stop.getAttribute('data-testid')||'';
                        if(ariaLabel.toLowerCase().includes('stop')||testId.includes('stop')){ on=true; reason=`stop: ${sel}`; break; }
                    }}catch(e){}
                }
            }
            if(!on){
                const busySelectors=['[aria-busy="true"]','[role="progressbar"]','[data-state="loading"]','[data-state="streaming"]'];
                for(const sel of busySelectors){
                    try{ const busy=document.querySelector(sel); if(busy&&busy.offsetParent!==null){
                        const cs=window.getComputedStyle(busy); const r=busy.getBoundingClientRect();
                        if(cs.opacity!=='0'&&cs.visibility!=='hidden'&&cs.display!=='none'&&r.width>0&&r.height>0&&!busy.classList.contains('pointer-events-none')){ on=true; reason=`busy: ${sel}`; break; }
                    }}catch(e){}
                }
            }
            if(!on){
                const cmp=this.getComposer();
                if(cmp&&(cmp.disabled||cmp.getAttribute("contenteditable")==="false")){ on=true; reason="composer-disabled"; }
            }
            const prevState=genState.is();
            if(on!==prevState) log(`ChatGPT gen: ${prevState}->${on} (${reason})`);
            genState.set(on);
        };
        update();
        const mo=new MutationObserver(update);
        mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-busy","data-state","disabled","style","class","aria-label","data-streaming","data-testid","contenteditable"]});
    }
};

    };
})();
