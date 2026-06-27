/* Chat Queue provider: gemini
 * Loaded before content.js. Registers a factory instead of hardcoding providers in content.js.
 */
(function() {
    window.ChatQueueProviderFactories = window.ChatQueueProviderFactories || {};
    window.ChatQueueProviderFactories.gemini = function createGeminiProvider({ baseAdapter, runtime }) {
        const { genState, log } = runtime;
        return {
    ...baseAdapter,
    name:"gemini",
    programmaticInput: false,

    getComposer(){
        const sels=['rich-textarea .ql-editor','.ql-editor[contenteditable="true"]','rich-textarea div[contenteditable="true"]','div[contenteditable="true"][aria-label*="prompt"]'];
        for(const s of sels){ try{ const el=document.querySelector(s); if(el&&el.offsetParent!==null) return el; }catch(e){} }
        return null;
    },
    clickSend(){
        const sels=['button[aria-label="Send message"]','button[aria-label*="Send"]','.send-button','button.mdc-icon-button[aria-label*="Send"]'];
        for(const s of sels){
            const b=document.querySelector(s);
            if(b&&!b.disabled&&b.offsetParent!==null&&b.getAttribute('aria-disabled')!=='true'){ b.click(); return true; }
        }
        return false;
    },
    watch(){
        const update=()=>{
            let on=false; let reason="none";
            const stopSelectors=['button[aria-label="Stop generating"]','button[aria-label*="Stop"]'];
            for(const sel of stopSelectors){ try{ const stop=document.querySelector(sel); if(stop&&stop.offsetParent!==null){ on=true; reason=`stop: ${sel}`; break; } }catch(e){} }
            if(!on){
                const spinners=document.querySelectorAll('mat-spinner, mat-progress-spinner');
                for(const sp of spinners){ try{ if(sp.offsetParent!==null){ on=true; reason="mat-spinner"; break; } }catch(e){} }
            }
            if(!on){
                const thinking=document.querySelectorAll('[class*="thinking"], [class*="generating"], [class*="loading"]');
                for(const t of thinking){ try{ if(t.offsetParent!==null){ const cs=getComputedStyle(t); if(cs.opacity!=='0'&&cs.display!=='none'){ on=true; reason="thinking-element"; break; } } }catch(e){} }
            }
            const prevState=genState.is();
            if(on!==prevState) log(`Gemini gen: ${prevState}->${on} (${reason})`);
            genState.set(on);
        };
        update();
        const mo=new MutationObserver(update);
        mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-label","disabled","class","style","hidden"]});
    }
};

    };
})();
