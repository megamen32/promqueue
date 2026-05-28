/* Chat Queue v1.4.0 – z.ai, Claude, ChatGPT, DeepSeek, Qwen, Gemini, AI Studio & Copilot */

const DEBUG = false;
const log = (...args) => DEBUG && console.log("[CQ]", ...args);

const storage = {
    get(key, def){return new Promise(r=>chrome.storage.local.get([key],o=>r(o[key]??def)))},
    set(key,val){return new Promise(r=>chrome.storage.local.set({[key]:val},r))}
};

const genState={v:false,set(x){this.v=!!x},is(){return this.v}};
const appState={
    queue:[],
    paused:false,
    panelVisible:false,
    processing:false,
    lastSendAt:0,
    userTyping:false,
    sendInProgress:false,
    userInput:"",
    lastTypingTime:0,
    typingTimeout:null,
    editingIndex: -1,
    editingText: "",
    draggedIndex: null,
    bulkTexts: [""],
    lastCleared: null,
    settings: {
        defaultVisible: false,
        zaiEnabled: true,
        chatgptEnabled: true,
        claudeEnabled: true,
        copilotEnabled: true,
        deepseekEnabled: true,
        qwenEnabled: true,
        geminiEnabled: true,
        aistudioEnabled: true
    }
};

const delay=ms=>new Promise(r=>setTimeout(r,ms));

function getTabId() {
    let tabId = sessionStorage.getItem('cq-tab-id');
    if (!tabId) {
        tabId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        sessionStorage.setItem('cq-tab-id', tabId);
    }
    return tabId;
}

const key=()=>`cq-queue-${location.hostname}-${getTabId()}`;
const pauseKey=()=>`cq-paused-${location.hostname}-${getTabId()}`;
const settingsKey=()=>`cq-settings`;

async function loadSettings(){
    appState.settings = await storage.get(settingsKey(), {
        defaultVisible: false,
        zaiEnabled: true,
        chatgptEnabled: true,
        claudeEnabled: true,
        copilotEnabled: true,
        deepseekEnabled: true,
        qwenEnabled: true,
        geminiEnabled: true,
        aistudioEnabled: true
    });
    appState.panelVisible = appState.settings.defaultVisible;

    const panel = document.getElementById("cq-panel");
    if (panel) {
        panel.style.display = appState.panelVisible ? "block" : "none";
        if (appState.panelVisible) { removeDock(); } else { showDock(); }
    }
}

async function load(){
    await loadSettings();
    appState.queue=await storage.get(key(),[]);
    appState.paused=await storage.get(pauseKey(),false);
    render();
    updatePauseButton();
}

async function save(){await storage.set(key(),appState.queue)}
async function savePause(){await storage.set(pauseKey(),appState.paused)}

function updatePauseButton(){
    const pauseIcon = document.querySelector("#cq-pause-btn .cq-icon[alt='Pause']");
    const playIcon = document.querySelector("#cq-pause-btn .cq-icon[alt='Play']");
    if(pauseIcon && playIcon) {
        if(appState.paused) { pauseIcon.style.display="none"; playIcon.style.display="block"; }
        else { pauseIcon.style.display="block"; playIcon.style.display="none"; }
    }
}

function toast(msg, duration = 2000){
    let el=document.getElementById("cq-toast");
    if(!el){el=document.createElement("div");el.id="cq-toast";document.body.appendChild(el)}
    el.textContent=msg;el.classList.add("show");
    setTimeout(()=>el.classList.remove("show"), duration);
}

function isEnabledForCurrentSite() {
    const h = location.hostname;
    if (h.includes("space.chatglm.site") || h.includes("z.ai")) return appState.settings.zaiEnabled;
    if (h.includes("chat.openai.com") || h.includes("chatgpt.com")) return appState.settings.chatgptEnabled;
    if (h.includes("claude.ai")) return appState.settings.claudeEnabled;
    if (h.includes("copilot.microsoft.com")) return appState.settings.copilotEnabled;
    if (h.includes("deepseek.com")) return appState.settings.deepseekEnabled;
    if (h.includes("qwen.ai")) return appState.settings.qwenEnabled;
    if (h.includes("gemini.google.com")) return appState.settings.geminiEnabled;
    if (h.includes("aistudio.google.com")) return appState.settings.aistudioEnabled;
    return false;
}

/* ========= Base Adapter ========= */
const baseAdapter = {
    focus(el){
        if(!el) return;
        el.focus();
        try{el.scrollIntoView({block:"nearest"})}catch{}
    },
    preserveUserInput() {
        const currentText = this.getText().trim();
        if(currentText.length > 0) { appState.userInput = currentText; return true; }
        return false;
    },
    restoreUserInput() {
        if(appState.userInput) {
            setTimeout(() => {
                this.setText(appState.userInput);
                appState.userInput = "";
                appState.userTyping = true;
                toast("Input restored", 1500);
            }, 100);
        }
    },
    setText(txt){
        const el=this.getComposer();
        if(!el) return false;
        this.focus(el);

        if(el.tagName==="TEXTAREA"){
            const lastValue = el.value;
            el.value = txt;
            const event = new Event('input', { bubbles: true });
            const tracker = el._valueTracker;
            if (tracker) tracker.setValue(lastValue);
            el.dispatchEvent(event);
        } else if(el.classList.contains('ProseMirror')) {
            try {
                const range = document.createRange();
                range.selectNodeContents(el);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(range);
                document.execCommand('delete');
                document.execCommand('insertText', false, txt);
                el.dispatchEvent(new InputEvent('input', { bubbles:true, cancelable:true, inputType:'insertText', data:txt }));
            } catch (e) {
                el.innerHTML = `<p>${txt}</p>`;
                el.dispatchEvent(new InputEvent('input', { bubbles: true }));
            }
        } else if(el.classList.contains('ql-editor')) {
            // Quill editor (Gemini)
            try {
                const container = el.closest('.ql-container');
                if(container && container.__quill){
                    container.__quill.setText('');
                    container.__quill.insertText(0, txt);
                } else {
                    el.innerHTML = '';
                    const success = document.execCommand('insertText', false, txt);
                    if(!success) el.innerHTML = `<p>${txt}</p>`;
                }
            } catch(e) {
                el.innerHTML = `<p>${txt}</p>`;
            }
            el.dispatchEvent(new InputEvent('input', { bubbles:true, cancelable:true, inputType:'insertText', data:txt }));
            el.dispatchEvent(new Event('input', { bubbles:true }));
            el.dispatchEvent(new Event('change', { bubbles:true }));
            el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles:true }));
            el.dispatchEvent(new CompositionEvent('compositionend', { bubbles:true, data:txt }));
        } else {
            try{ el.focus(); document.execCommand('selectAll', false, null); document.execCommand('insertText', false, txt); } catch {
                el.textContent = txt;
            }
            el.dispatchEvent(new InputEvent("input", {bubbles:true, data:txt, inputType:"insertText"}));
        }
        return true;
    },
    getText(){
        const el=this.getComposer();
        if(!el) return "";
        if(el.tagName==="TEXTAREA") return el.value || "";
        if(el.classList.contains('ProseMirror')) {
            const paragraphs = el.querySelectorAll('p');
            if(paragraphs.length > 0) return Array.from(paragraphs).map(p => p.textContent||'').join('\n').trim();
            return el.textContent || "";
        }
        if(el.classList.contains('ql-editor')) {
            const paragraphs = el.querySelectorAll('p');
            if(paragraphs.length > 0) return Array.from(paragraphs).map(p => p.textContent||'').join('\n').trim();
            return el.textContent || "";
        }
        return el.textContent || "";
    },
    clear(){ this.setText(""); },
    async send(text = null) {
        if(appState.sendInProgress) return false;
        appState.sendInProgress = true;
        try {
            if(text) {
                if(!this.setText(text)){ appState.sendInProgress=false; return false; }
                await delay(300);
                let attempts=0;
                while(attempts<10){
                    const sendBtn = document.querySelector('button[data-testid="send-button"], button[aria-label*="Send"], button#send-message-button');
                    if(sendBtn && !sendBtn.disabled) break;
                    await delay(100); attempts++;
                }
            }
            const methods=[()=>this.clickSend(), ()=>this.sendViaKeyboard(), ()=>this.submitForm()];
            for(const method of methods){
                if(method()){ setTimeout(()=>appState.sendInProgress=false, 1000); return true; }
                await delay(100);
            }
            appState.sendInProgress=false; return false;
        } catch(e){ appState.sendInProgress=false; return false; }
    },
    sendViaKeyboard(){
        const el=this.getComposer(); if(!el) return false;
        this.focus(el);
        el.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,cancelable:true}));
        return true;
    },
    submitForm(){
        const form=document.querySelector('form[data-type="unified-composer"], form');
        if(form){ try{ form.requestSubmit(); return true; } catch { try{ form.submit(); return true; } catch { return false; } } }
        return false;
    }
};

/* ========= z.ai Adapter ========= */
const zai = {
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

/* ========= ChatGPT Adapter ========= */
const chatgpt = {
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

/* ========= Claude Adapter ========= */
const claude = {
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

/* ========= Gemini Adapter ========= */
const gemini = {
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

/* ========= AI Studio Adapter ========= */
const aistudio = {
    ...baseAdapter,
    name:"aistudio",
    programmaticInput: false,

    getComposer(){
        const sels=['textarea[aria-label*="prompt"]','textarea[aria-label*="Type something"]','mat-form-field textarea','textarea[placeholder*="prompt"]','textarea'];
        for(const s of sels){ try{ const el=document.querySelector(s); if(el&&el.offsetParent!==null) return el; }catch(e){} }
        return null;
    },
    setText(txt){
        const el=this.getComposer(); if(!el) return false;
        this.programmaticInput=true; this.focus(el);
        if(el.tagName==="TEXTAREA"){
            const nativeSetter=Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype,'value')?.set;
            if(nativeSetter) nativeSetter.call(el,txt); else el.value=txt;
            el.dispatchEvent(new Event('input',{bubbles:true}));
            el.dispatchEvent(new Event('change',{bubbles:true}));
        } else {
            try{ el.focus(); document.execCommand('selectAll',false,null); document.execCommand('insertText',false,txt); } catch { el.textContent=txt; }
            el.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:'insertText',data:txt}));
        }
        setTimeout(()=>{this.programmaticInput=false;},100);
        return true;
    },
    getText(){ const el=this.getComposer(); if(!el) return ""; return el.value||""; },
    clear(){ this.programmaticInput=true; this.setText(""); setTimeout(()=>{this.programmaticInput=false;},100); },
    clickSend(){
        const sels=['button[aria-label*="Run"]','button[aria-label*="Send"]','button.run-button','button[type="submit"]'];
        for(const s of sels){
            const b=document.querySelector(s);
            if(b&&!b.disabled&&b.offsetParent!==null&&b.getAttribute('aria-disabled')!=='true'){ b.click(); return true; }
        }
        return false;
    },
    watch(){
        const update=()=>{
            let on=false; let reason="none";
            const stopSelectors=['button[aria-label*="Stop"]','button[aria-label*="Cancel"]'];
            for(const sel of stopSelectors){ try{ const stop=document.querySelector(sel); if(stop&&stop.offsetParent!==null){ on=true; reason=`stop: ${sel}`; break; } }catch(e){} }
            if(!on){
                const spinners=document.querySelectorAll('mat-spinner, mat-progress-spinner');
                for(const sp of spinners){ try{ if(sp.offsetParent!==null){ on=true; reason="mat-spinner"; break; } }catch(e){} }
            }
            if(!on){
                const bars=document.querySelectorAll('mat-progress-bar[mode="indeterminate"]');
                for(const bar of bars){ try{ if(bar.offsetParent!==null){ on=true; reason="progress-bar"; break; } }catch(e){} }
            }
            const prevState=genState.is();
            if(on!==prevState) log(`AI Studio gen: ${prevState}->${on} (${reason})`);
            genState.set(on);
        };
        update();
        const mo=new MutationObserver(update);
        mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-label","disabled","class","style","mode"]});
    }
};

/* ========= Qwen Adapter ========= */
const qwen = {
    ...baseAdapter,
    name:"qwen",
    programmaticInput: false,

    getComposer(){
        const sels=['textarea.message-input-textarea','textarea[placeholder*="How can I help you"]','textarea[placeholder*="help you today"]'];
        for(const s of sels){ try{ const el=document.querySelector(s); if(el&&el.offsetParent!==null) return el; }catch(e){} }
        return null;
    },
    clickSend(){
        const btn=document.querySelector('button.send-button');
        if(btn&&!btn.classList.contains('disabled')&&!btn.disabled&&btn.offsetParent!==null){ btn.click(); return true; }
        return false;
    },
    watch(){
        const update=()=>{
            let on=false; let reason="none";
            const stopBtn=document.querySelector('button.stop-button');
            if(stopBtn&&stopBtn.offsetParent!==null){ on=true; reason="stop-button"; }
            const prevState=genState.is();
            if(on!==prevState) log(`Qwen gen: ${prevState}->${on} (${reason})`);
            genState.set(on);
        };
        update();
        const mo=new MutationObserver(update);
        mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["class","disabled","style"]});
    }
};

/* ========= DeepSeek Adapter ========= */
const deepseek = {
    ...baseAdapter,
    name:"deepseek",
    programmaticInput: false,

    getComposer(){
        const sels=['textarea[placeholder="Message DeepSeek"]','textarea[placeholder*="DeepSeek"]','textarea._27c9245','textarea[placeholder*="Message"]'];
        for(const s of sels){ try{ const el=document.querySelector(s); if(el&&el.offsetParent!==null) return el; }catch(e){} }
        return null;
    },
    _getSendButton(){
        const buttons=document.querySelectorAll('div.ds-icon-button--l');
        for(const btn of buttons){
            if(btn.offsetParent===null) continue;
            const svg=btn.querySelector('svg'); if(!svg) continue;
            const paths=svg.querySelectorAll('path');
            for(const p of paths){
                const d=p.getAttribute('d')||'';
                if(d.includes('M8.3125')||d.includes('M2 4.88C2 3.68009')) return btn;
            }
        }
        return null;
    },
    clickSend(){
        const btn=this._getSendButton();
        if(btn&&!btn.classList.contains('ds-icon-button--disabled')&&btn.getAttribute('aria-disabled')!=='true'){ btn.click(); return true; }
        return false;
    },
    watch(){
        const update=()=>{
            let on=false; let reason="none";
            const btn=this._getSendButton();
            if(btn){
                const svg=btn.querySelector('svg');
                if(svg){
                    const paths=svg.querySelectorAll('path');
                    for(const p of paths){
                        const d=p.getAttribute('d')||'';
                        if(d.includes('M2 4.88C2 3.68009')){ on=true; reason="stop-icon"; break; }
                    }
                }
            }
            const prevState=genState.is();
            if(on!==prevState) log(`DeepSeek gen: ${prevState}->${on} (${reason})`);
            genState.set(on);
        };
        update();
        const mo=new MutationObserver(update);
        mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-disabled","class","style","disabled"]});
    }
};

/* ========= Copilot Adapter ========= */
const copilot = {
    ...baseAdapter,
    name:"copilot",
    programmaticInput: false,

    getComposer(){
        const sels=['#userInput','textarea[data-testid="composer-input"]','textarea[placeholder*="Message Copilot"]','textarea[role="textbox"]'];
        for(const s of sels){ const el=document.querySelector(s); if(el&&el.offsetParent!==null) return el; }
        return null;
    },
    setText(txt){
        const el=this.getComposer(); if(!el) return false;
        this.programmaticInput=true; this.focus(el);
        if(el.tagName==="TEXTAREA"){
            const lastValue=el.value; el.value=txt;
            const event=new Event('input',{bubbles:true}); const tracker=el._valueTracker;
            if(tracker) tracker.setValue(lastValue); el.dispatchEvent(event);
        }
        setTimeout(()=>{this.programmaticInput=false;},100);
        return true;
    },
    getText(){ const el=this.getComposer(); if(!el) return ""; return el.value||""; },
    clear(){ this.programmaticInput=true; this.setText(""); setTimeout(()=>{this.programmaticInput=false;},100); },
    clickSend(){
        const sels=['button[data-testid="submit-button"]','button[aria-label*="Submit"]','button[title*="Submit"]','.send-button'];
        for(const s of sels){ const b=document.querySelector(s); if(b&&!b.disabled&&b.offsetParent!==null&&!b.hasAttribute('aria-disabled')){ b.click(); return true; } }
        return false;
    },
    watch(){
        const update=()=>{
            let on=false;
            const stopSelectors=['button[aria-label*="Stop"]','button[data-testid*="stop"]','[aria-busy="true"]','[data-state="loading"]'];
            for(const sel of stopSelectors){ const stop=document.querySelector(sel); if(stop&&stop.offsetParent!==null){ on=true; break; } }
            if(!on){ const cmp=this.getComposer(); if(cmp&&cmp.disabled) on=true; }
            genState.set(on);
        };
        update();
        const mo=new MutationObserver(update);
        mo.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:["aria-busy","data-state","disabled","style","class"]});
    }
};

function adapter(){
    const h=location.hostname;
    if(h.includes("space.chatglm.site")||h.includes("z.ai")) return zai;
    if(h.includes("chat.openai.com")||h.includes("chatgpt.com")) return chatgpt;
    if(h.includes("claude.ai")) return claude;
    if(h.includes("gemini.google.com")) return gemini;
    if(h.includes("aistudio.google.com")) return aistudio;
    if(h.includes("copilot.microsoft.com")) return copilot;
    if(h.includes("deepseek.com")) return deepseek;
    if(h.includes("qwen.ai")) return qwen;
    return null;
}

/* ========= Settings Listener ========= */
function setupSettingsListener() {
    chrome.runtime.onMessage.addListener(async (msg, sender, sendResponse) => {
        if (msg?.type === "settings-changed") {
            await loadSettings();
            if (!isEnabledForCurrentSite()) {
                const panel = document.getElementById("cq-panel"); if(panel) panel.style.display="none";
                removeDock(); toast("Chat Queue disabled for this site");
                sendResponse({ status: "disabled" }); return;
            }
            const panel = document.getElementById("cq-panel");
            if (panel) {
                panel.style.display = appState.panelVisible ? "block" : "none";
                if(appState.panelVisible) removeDock(); else showDock();
            }
            sendResponse({ status: "updated" });
        }
        return true;
    });
    chrome.storage.onChanged.addListener(async (changes) => {
        if (changes[settingsKey()]) {
            await loadSettings();
            if (!isEnabledForCurrentSite()) {
                const panel = document.getElementById("cq-panel"); if(panel) panel.style.display="none";
                removeDock();
            }
        }
    });
}

/* ========= UI Building ========= */
function buildUI(){
    if(document.getElementById("cq-panel")) return;
    const panel=document.createElement("div");
    panel.id="cq-panel";
    panel.style.display = appState.panelVisible ? "block" : "none";

    const header=document.createElement("div"); header.id="cq-header";
    const left=document.createElement("div"); left.id="cq-left";
    const count=document.createElement("span"); count.id="cq-count"; count.textContent="0";
    left.append(count);
    const actions=document.createElement("div"); actions.id="cq-actions";

    const btnQueue=button("Queue","primary",async ()=>{
        const ad=adapter(); if(!ad) return;
        const t=(ad.getText()||"").trim(); if(!t){toast("Empty");return}
        enqueue(t); ad.clear(); toast("Queued");
    });
    btnQueue.id="cq-queue-btn"; btnQueue.style.display="none";

    const btnPause=document.createElement("button");
    btnPause.className="cq-btn ghost cq-icon-btn"; btnPause.id="cq-pause-btn";
    const pauseIcon=document.createElement("img");
    pauseIcon.src=chrome.runtime.getURL("icons/pause.png"); pauseIcon.alt="Pause"; pauseIcon.className="cq-icon";
    const playIcon=document.createElement("img");
    playIcon.src=chrome.runtime.getURL("icons/play.png"); playIcon.alt="Play"; playIcon.className="cq-icon"; playIcon.style.display="none";
    btnPause.append(pauseIcon, playIcon);
    btnPause.addEventListener("click",async ()=>{
        appState.paused=!appState.paused; await savePause();
        if(appState.paused){pauseIcon.style.display="none";playIcon.style.display="block";}
        else{pauseIcon.style.display="block";playIcon.style.display="none";}
        toast(appState.paused?"Paused":"Resumed"); updateStatus();
    });

    const btnClear=button("Clear","ghost",async ()=>{
        if(appState.lastCleared){
            appState.queue=[...appState.lastCleared.queue]; appState.bulkTexts=[...appState.lastCleared.bulkTexts]; appState.lastCleared=null;
            await save(); render(); updateClearBtn(); toast("Restored");
        } else {
            const hasBulk=appState.bulkTexts.some(t=>t.trim().length>0);
            if(appState.queue.length===0&&!hasBulk) return;
            appState.lastCleared={queue:[...appState.queue],bulkTexts:[...appState.bulkTexts]};
            appState.queue=[]; appState.bulkTexts=[""]; await save(); render();
            panel.style.display="block"; appState.panelVisible=true; removeDock(); updateClearBtn(); toast("Cleared - tap Undo to restore");
        }
    });
    btnClear.id="cq-clear-btn";

    const btnHide=button("Hide","ghost",()=>{ panel.style.display="none"; appState.panelVisible=false; showDock(); });
    actions.append(btnQueue,btnPause,btnClear,btnHide);
    header.append(left,actions);

    const status=document.createElement("div"); status.id="cq-status"; status.className="cq-status";
    const body=document.createElement("div"); body.id="cq-body";
    panel.append(header,status,body);
    document.body.appendChild(panel);
    updateStatus();
    if(!appState.panelVisible) showDock();
}

function button(label,cls,onclick){
    const b=document.createElement("button"); b.className=`cq-btn ${cls||""}`.trim();
    b.textContent=label; b.addEventListener("click",onclick); return b;
}

function updateStatus() {
    const status = document.getElementById("cq-status"); if(!status) return;
    let text = "Ready"; let className = "cq-status";
    if(appState.editingIndex===0&&appState.queue.length>0&&!genState.is()){ text="Waiting for edit to finish..."; className+=" waiting"; }
    else if(appState.userTyping&&appState.queue.length>0){ text="Waiting for you to stop typing..."; className+=" waiting"; }
    else if(genState.is()){ text="AI is responding..."; className+=" generating"; }
    else if(appState.sendInProgress){ text="Sending..."; className+=" sending"; }
    else if(appState.paused){ text="Queue paused"; className+=" paused"; }
    else if(appState.queue.length>0){ text=`${appState.queue.length} item${appState.queue.length===1?'':'s'} queued`; }
    status.textContent=text; status.className=className;
}

function updateClearBtn(){
    const btn=document.getElementById("cq-clear-btn"); if(!btn) return;
    if(appState.lastCleared){ btn.textContent="Undo"; btn.style.display=""; }
    else { btn.textContent="Clear"; const hasBulk=appState.bulkTexts.some(t=>t.trim().length>0); btn.style.display=(appState.queue.length>0||hasBulk)?"":"none"; }
}

function updateQueueBtn(){
    const btn=document.getElementById("cq-queue-btn"); if(!btn) return;
    const ad=adapter(); if(!ad){btn.style.display="none";return}
    btn.style.display=(ad.getText()||"").trim().length>0?"":"none";
}

function resetUndo(){ if(!appState.lastCleared) return; appState.lastCleared=null; updateClearBtn(); }

function showDock(){
    removeDock();
    const d=document.createElement("div"); d.id="cq-dock";
    const queueCount=appState.queue.length;
    d.title=queueCount>0?`Open Queue (${queueCount} item${queueCount===1?'':'s'})`:"Open Queue";
    d.addEventListener("click",()=>{ d.remove(); const p=document.getElementById("cq-panel"); if(p){p.style.display="block";appState.panelVisible=true;} });
    if(queueCount>0){ const badge=document.createElement("div"); badge.id="cq-dock-badge"; badge.textContent=queueCount>99?"99+":queueCount; d.appendChild(badge); }
    document.body.appendChild(d);
}

function removeDock(){ const d=document.getElementById("cq-dock"); if(d) d.remove(); }

function ensureUIExists(){
    let panel=document.getElementById("cq-panel");
    if(!panel){
        log("Chat Queue UI missing, rebuilding...");
        buildUI(); render(); updateStatus();
        const ad=adapter();
        if(ad){ document.querySelectorAll('[data-cq-bound]').forEach(c=>c.removeAttribute('data-cq-bound')); setTimeout(()=>bindKeys(),100); }
        toast("Chat Queue restored",1500); return;
    }
    if(!document.body.contains(panel)){
        document.body.appendChild(panel);
        panel.style.display=appState.panelVisible?"block":"none";
        if(!appState.panelVisible) showDock();
    }
    if(!appState.panelVisible){ const dock=document.getElementById("cq-dock"); if(!dock) showDock(); }
}

function render(){
    const body=document.getElementById("cq-body"); if(!body) return;
    const count=document.getElementById("cq-count"); if(count) count.textContent=String(appState.queue.length);
    updateStatus(); body.innerHTML="";

    if(appState.queue.length===0){
        const empty=document.createElement("div"); empty.className="cq-empty"; empty.textContent="Queue is empty"; body.appendChild(empty);
        const hasBulkText=appState.bulkTexts.some(t=>t.trim().length>0);
        if(!hasBulkText){ const panel=document.getElementById("cq-panel"); if(panel&&appState.panelVisible){panel.style.display="none";appState.panelVisible=false;showDock();} if(!appState.panelVisible) showDock(); }
    } else { if(!appState.panelVisible) showDock(); }

    appState.queue.forEach((text,idx)=>{
        const row=document.createElement("div");
        const isShort=text.length<=50&&!text.includes('\n');
        row.className=isShort?"cq-item compact":"cq-item"; row.draggable=true; row.dataset.idx=idx;

        row.addEventListener("dragstart",(e)=>{row.classList.add("dragging");e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",idx);appState.draggedIndex=idx;});
        row.addEventListener("dragend",()=>{row.classList.remove("dragging");document.querySelectorAll(".cq-item.drag-over").forEach(el=>el.classList.remove("drag-over"));appState.draggedIndex=null;});
        row.addEventListener("dragover",(e)=>{e.preventDefault();e.dataTransfer.dropEffect="move";const d=document.querySelector(".cq-item.dragging");if(d&&d!==row)row.classList.add("drag-over");});
        row.addEventListener("dragleave",()=>{row.classList.remove("drag-over");});
        row.addEventListener("drop",async(e)=>{e.preventDefault();row.classList.remove("drag-over");const fi=parseInt(e.dataTransfer.getData("text/plain"));if(fi!==idx&&!isNaN(fi)){const[item]=appState.queue.splice(fi,1);appState.queue.splice(idx,0,item);if(appState.editingIndex===fi)appState.editingIndex=idx;else if(fi<appState.editingIndex&&idx>=appState.editingIndex)appState.editingIndex--;else if(fi>appState.editingIndex&&idx<=appState.editingIndex)appState.editingIndex++;await save();render();}});

        const t=document.createElement("div");
        t.className=isShort?"cq-text single-line":"cq-text multi-line";
        t.textContent=text.length>150?text.substring(0,150)+"...":text; t.title=text;

        let nextBadge=null;
        if(idx===0){ row.classList.add("cq-next"); nextBadge=document.createElement("span"); nextBadge.className="cq-next-badge"; nextBadge.textContent="NEXT"; }

        const a=document.createElement("div"); a.className="cq-actions";
        const arrows=document.createElement("div"); arrows.className="cq-arrows"; arrows.title="Drag to reorder, or click arrows";
        const upHalf=document.createElement("div"); upHalf.className="cq-arrow-up"; upHalf.innerHTML="▲"; if(idx===0)upHalf.classList.add("disabled");
        upHalf.addEventListener("click",async(e)=>{e.stopPropagation();if(idx===0)return;[appState.queue[idx-1],appState.queue[idx]]=[appState.queue[idx],appState.queue[idx-1]];if(appState.editingIndex===idx)appState.editingIndex=idx-1;else if(appState.editingIndex===idx-1)appState.editingIndex=idx;await save();render();});
        const downHalf=document.createElement("div"); downHalf.className="cq-arrow-down"; downHalf.innerHTML="▼"; if(idx===appState.queue.length-1)downHalf.classList.add("disabled");
        downHalf.addEventListener("click",async(e)=>{e.stopPropagation();if(idx===appState.queue.length-1)return;[appState.queue[idx+1],appState.queue[idx]]=[appState.queue[idx],appState.queue[idx+1]];if(appState.editingIndex===idx)appState.editingIndex=idx+1;else if(appState.editingIndex===idx+1)appState.editingIndex=idx;await save();render();});
        arrows.append(upHalf,downHalf);

        const startEdit=(initialText)=>{
            appState.editingIndex=idx; appState.editingText=initialText||text; row.className="cq-item editing";
            const ec=document.createElement("div"); ec.className="cq-edit-container";
            const ta=document.createElement("textarea"); ta.className="cq-edit-input"; ta.value=appState.editingText;
            ta.addEventListener("input",()=>{appState.editingText=ta.value;});
            const ea=document.createElement("div"); ea.className="cq-edit-actions";
            const saveBtn=button("Save","primary",async()=>{const nt=appState.editingText.trim();appState.editingIndex=-1;appState.editingText="";if(nt&&nt!==text){appState.queue[idx]=nt;await save();toast("Saved");}render();});
            const cancelBtn=button("Cancel","ghost",()=>{appState.editingIndex=-1;appState.editingText="";render();});
            ea.append(cancelBtn,saveBtn); ec.append(ta,ea); row.appendChild(ec); ta.focus(); ta.setSelectionRange(ta.value.length,ta.value.length);
        };
        if(appState.editingIndex===idx) setTimeout(()=>startEdit(appState.editingText),0);
        const edit=button("Edit","ghost",()=>startEdit()); edit.title="Edit";
        const del=button("X","ghost",async()=>{if(appState.editingIndex===idx){appState.editingIndex=-1;appState.editingText="";}else if(appState.editingIndex>idx)appState.editingIndex--;appState.queue.splice(idx,1);await save();render();});
        del.title="Remove";
        a.append(arrows,edit,del);
        if(nextBadge) row.append(nextBadge,t,a); else row.append(t,a);
        body.appendChild(row);
    });

    // Bulk section
    const bulkSection=document.createElement("div"); bulkSection.className="cq-bulk-section";
    const rowsContainer=document.createElement("div"); rowsContainer.className="cq-bulk-rows";
    if(!appState.bulkTexts||appState.bulkTexts.length===0) appState.bulkTexts=[""];
    const bulkActions=document.createElement("div"); bulkActions.className="cq-bulk-actions"; bulkActions.style.display="none";
    let addAllBtn=null,splitBtn=null,splitUndoBtn=null,preSplitTexts=null;

    const updateAddAllVisibility=()=>{const f=appState.bulkTexts.filter(t=>t.trim().length>0).length;bulkActions.style.display=f>0?"flex":"none";if(addAllBtn)addAllBtn.textContent=f>1?"Add All to Queue":"Add to Queue";const hb=appState.bulkTexts.some(t=>t.includes("\n"));if(splitBtn)splitBtn.style.display=hb?"block":"none";if(splitUndoBtn&&preSplitTexts){if(JSON.stringify(appState.bulkTexts)!==JSON.stringify(preSplitTexts._after)){preSplitTexts=null;splitUndoBtn.style.display="none";}}};
    const getRowIndex=(row)=>Array.from(rowsContainer.querySelectorAll(".cq-bulk-row")).indexOf(row);
    const updatePlaceholders=()=>{rowsContainer.querySelectorAll(".cq-bulk-row").forEach((r,n)=>{const i=r.querySelector("textarea");if(i)i.placeholder=rowsContainer.querySelectorAll(".cq-bulk-row").length>1?`Prompt ${n+1}`:"Enter prompt";});};
    const rebuildRows=()=>{rowsContainer.innerHTML="";appState.bulkTexts.forEach(t=>addRow(t));updatePlaceholders();updateAddAllVisibility();};
    const addInsertBtn=(afterIdx)=>{const ins=document.createElement("div");ins.className="cq-bulk-insert";const btn=document.createElement("button");btn.className="cq-bulk-insert-btn";btn.textContent="\u25C2";btn.title="Insert prompt here";btn.addEventListener("click",()=>{const allIns=rowsContainer.querySelectorAll(".cq-bulk-insert");const pos=Array.from(allIns).indexOf(ins)+1;appState.bulkTexts.splice(pos,0,"");rebuildRows();const rows=rowsContainer.querySelectorAll(".cq-bulk-row");const ni=rows[pos]?.querySelector("textarea");if(ni)ni.focus();});ins.appendChild(btn);rowsContainer.appendChild(ins);};

    const addRow=(value="")=>{
        const rowCount=rowsContainer.querySelectorAll(".cq-bulk-row").length;
        if(rowCount>0)addInsertBtn(rowCount-1);
        const row=document.createElement("div");row.className="cq-bulk-row";
        const input=document.createElement("textarea");input.className="cq-bulk-field";input.rows=1;input.placeholder=rowCount>0?`Prompt ${rowCount+1}`:"Enter prompt";input.value=value;
        const autoResize=()=>{input.style.height="auto";input.style.height=input.scrollHeight+"px";};setTimeout(autoResize,0);
        const removeBtn=document.createElement("button");removeBtn.className="cq-btn ghost cq-bulk-remove";removeBtn.textContent="\u2715";
        removeBtn.addEventListener("click",()=>{const i=getRowIndex(row);const rows=rowsContainer.querySelectorAll(".cq-bulk-row");if(rows.length>1){appState.bulkTexts.splice(i,1);rebuildRows();}else{input.value="";appState.bulkTexts[0]="";autoResize();updateAddAllVisibility();}});
        input.addEventListener("input",()=>{autoResize();const i=getRowIndex(row);appState.bulkTexts[i]=input.value;const rows=rowsContainer.querySelectorAll(".cq-bulk-row");if(i===rows.length-1&&input.value.trim().length>0){appState.bulkTexts.push("");addRow("");updatePlaceholders();const bodyEl=document.getElementById("cq-body");if(bodyEl)bodyEl.scrollTop=bodyEl.scrollHeight;}updateAddAllVisibility();if(input.value.trim().length>0)resetUndo();});
        row.append(input,removeBtn);rowsContainer.appendChild(row);return input;
    };
    appState.bulkTexts.forEach(t=>addRow(t));

    addAllBtn=button("Add to Queue","primary",async()=>{const prompts=appState.bulkTexts.map(t=>t.trim()).filter(t=>t.length>0);if(prompts.length===0){toast("Nothing to add");return;}for(const p of prompts)appState.queue.push(p);await save();appState.bulkTexts=[""];resetUndo();render();toast(`Added ${prompts.length} prompt${prompts.length===1?"":"s"}`);});
    splitBtn=button("Split by Lines","ghost",()=>{const before=[...appState.bulkTexts];const newTexts=[];for(const t of appState.bulkTexts)t.split("\n").map(l=>l.trim()).filter(l=>l.length>0).forEach(l=>newTexts.push(l));if(newTexts.length===0)return;newTexts.push("");appState.bulkTexts=newTexts;preSplitTexts={before:before,_after:[...newTexts]};rebuildRows();if(splitUndoBtn)splitUndoBtn.style.display="block";});splitBtn.style.display="none";
    splitUndoBtn=button("Undo Split","ghost",()=>{if(!preSplitTexts)return;appState.bulkTexts=[...preSplitTexts.before];preSplitTexts=null;splitUndoBtn.style.display="none";rebuildRows();});splitUndoBtn.style.display="none";
    bulkActions.append(splitUndoBtn,splitBtn,addAllBtn);updateAddAllVisibility();
    bulkSection.append(rowsContainer,bulkActions);body.appendChild(bulkSection);
}

function enqueue(text,front=false){
    if(!text||!text.trim()) return; const trimmed=text.trim();
    if(appState.queue.includes(trimmed)){toast("Already queued");return;}
    front?appState.queue.unshift(trimmed):appState.queue.push(trimmed);
    resetUndo();save().then(render);
    if(!appState.panelVisible){const panel=document.getElementById("cq-panel");if(panel){panel.style.display="block";appState.panelVisible=true;removeDock();}}
}

/* ========= Navigation Detection ========= */
function setupNavigationWatcher(){
    let lastUrl=location.href;
    const checkForNavigation=()=>{if(location.href!==lastUrl){log("Navigation detected...");lastUrl=location.href;setTimeout(()=>ensureUIExists(),1000);}};
    setInterval(checkForNavigation,1000);
    window.addEventListener('popstate',()=>setTimeout(()=>ensureUIExists(),1000));
    const oPS=history.pushState;const oRS=history.replaceState;
    history.pushState=function(...args){oPS.apply(this,args);setTimeout(()=>ensureUIExists(),1000);};
    history.replaceState=function(...args){oRS.apply(this,args);setTimeout(()=>ensureUIExists(),1000);};
}

/* ========= Send Next ========= */
async function maybeSendNext(force=false){
    const ad=adapter(); if(!ad) return;
    if(appState.paused) return; if(!force&&Date.now()-appState.lastSendAt<1200) return;
    if(!force&&genState.is()) return; if(appState.queue.length===0) return; if(appState.sendInProgress) return;
    if(appState.editingIndex===0){updateStatus();return;}
    if(appState.userTyping&&!force){updateStatus();setTimeout(()=>maybeSendNext(false),1000);return;}

    const next=appState.queue.shift();
    if(appState.editingIndex>0) appState.editingIndex--;
    await save(); render();
    const hadUserInput=ad.preserveUserInput();
    let sent=false; let attempts=0; const maxAttempts=3;
    while(attempts<maxAttempts&&!sent){attempts++;log(`${ad.name}: Send attempt ${attempts}/${maxAttempts}`);if(await ad.send(next)){sent=true;toast("Sent");break;}if(attempts<maxAttempts)await delay(500);}
    if(sent){appState.lastSendAt=Date.now();appState.userTyping=false;setTimeout(()=>{if(hadUserInput)ad.restoreUserInput();},1000);}
    else{log(`${ad.name}: Failed to send after ${maxAttempts} attempts`);toast("Failed to send - re-queued");appState.queue.unshift(next);await save();render();if(hadUserInput)ad.restoreUserInput();}
}

/* ========= Typing & Key Bindings ========= */
function bindKeys(){
    const ad=adapter(); if(!ad) return;
    chrome.runtime.onMessage.addListener((msg,sender,sendResponse)=>{
        if(!isEnabledForCurrentSite()){sendResponse({status:"disabled"});return true;}
        if(msg?.type==="cq-toggle"){const p=document.getElementById("cq-panel");if(!p){sendResponse({status:"panel_not_found"});return true;}if(!appState.panelVisible){p.style.display="block";appState.panelVisible=true;removeDock();}else{p.style.display="none";appState.panelVisible=false;showDock();}sendResponse({status:"toggled",visible:appState.panelVisible});return true;}
        if(msg?.type==="cq-clear-queue"){appState.lastCleared={queue:[...appState.queue],bulkTexts:[...appState.bulkTexts]};appState.queue=[];appState.bulkTexts=[""];save().then(()=>{render();updateClearBtn();toast("Queue cleared");sendResponse({status:"cleared"});});return true;}
        return true;
    });

    const trackTyping=()=>{
        const cmp=ad.getComposer(); if(!cmp) return; if(cmp.dataset.cqBound==="1") return; cmp.dataset.cqBound="1";
        const handleInput=()=>{if(ad.programmaticInput)return;appState.userTyping=true;appState.lastTypingTime=Date.now();if(appState.typingTimeout)clearTimeout(appState.typingTimeout);appState.typingTimeout=setTimeout(()=>{appState.userTyping=false;updateStatus();},2000);updateStatus();};
        cmp.addEventListener("input",handleInput); cmp.addEventListener("keydown",handleInput); cmp.addEventListener("paste",handleInput);
        cmp.addEventListener("keydown",(e)=>{
            if(e.key!=="Enter")return; if(ad.programmaticInput) return;
            if(genState.is()&&!e.shiftKey&&!e.ctrlKey&&!e.altKey){
                const t=(ad.getText()||"").trim(); if(!t) return;
                e.preventDefault(); e.stopPropagation();
                enqueue(t); ad.clear(); toast("Queued (Enter during generation)");
                appState.userTyping=false; updateStatus();
            }
        },true);
    };
    trackTyping();
    const mo=new MutationObserver(trackTyping);
    mo.observe(document.documentElement,{childList:true,subtree:true});
}

function startLoop(){
    if(appState.processing) return; appState.processing=true;
    setInterval(async()=>{
        const ad=adapter(); if(!ad) return;
        if(!isEnabledForCurrentSite()) return;
        ensureUIExists(); updateStatus(); updateQueueBtn(); updateClearBtn();
        if(!appState.paused&&!genState.is()&&appState.queue.length>0&&!appState.sendInProgress) await maybeSendNext(false);
    },500);
}

/* ========= Boot ========= */
(async function(){
    const ad=adapter(); if(!ad) return;
    await loadSettings();
    if(!isEnabledForCurrentSite()){ log("Chat Queue disabled for this site"); return; }
    log(`Chat Queue v1.4.0 initializing for ${ad.name}`);
    buildUI(); await load();
    setupSettingsListener(); setupNavigationWatcher();
    ad.watch(); bindKeys(); startLoop();

    window.chatQueueDebug={
        forceReset:()=>{genState.set(false);appState.userTyping=false;appState.sendInProgress=false;updateStatus();log("State reset");},
        getState:()=>({generating:genState.is(),userTyping:appState.userTyping,sendInProgress:appState.sendInProgress,paused:appState.paused,queueLength:appState.queue.length,site:ad.name}),
        clearQueue:async()=>{appState.queue=[];await save();render();}
    };
    setTimeout(()=>{render();updateStatus();},1000);
})();
