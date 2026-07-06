// popup.js - Chat Queue for z.ai, Claude, ChatGPT & Copilot

class PopupManager {
    constructor() {
        this.currentSite = 'none';
        this.isSupported = false;
        this.settings = {
            defaultVisible: false,
            zaiEnabled: true,
            chatgptEnabled: true,
            claudeEnabled: true,
            copilotEnabled: true,
            deepseekEnabled: true,
            qwenEnabled: true,
            geminiEnabled: true,
            aistudioEnabled: true,
            settleMs: 10000,
            hardTimeoutSec: 120
        };
        this.init();
    }

    async init() {
        await this.loadSettings();
        await this.detectCurrentSite();
        this.bindEvents();
        this.updateUI();
    }

    async loadSettings() {
        return new Promise((resolve) => {
            chrome.storage.local.get(['cq-settings'], (result) => {
                if (result['cq-settings']) {
                    this.settings = { ...this.settings, ...result['cq-settings'] };
                }
                resolve();
            });
        });
    }

    async saveSettings() {
        await new Promise((resolve) => {
            chrome.storage.local.set({ 'cq-settings': this.settings }, resolve);
        });
        chrome.runtime.sendMessage({
            type: 'send-to-content',
            data: { type: 'settings-changed' }
        });
    }

    async detectCurrentSite() {
        return new Promise((resolve) => {
            chrome.runtime.sendMessage({ type: 'get-current-tab' }, (response) => {
                if (response) {
                    this.isSupported = response.isSupported;
                    this.currentSite = response.site;
                }
                resolve();
            });
        });
    }

    bindEvents() {
        document.getElementById('default-visible-toggle').addEventListener('click', () => {
            this.settings.defaultVisible = !this.settings.defaultVisible;
            this.saveSettings(); this.updateUI();
        });
        document.getElementById('zai-toggle').addEventListener('click', () => {
            this.settings.zaiEnabled = !this.settings.zaiEnabled;
            this.saveSettings(); this.updateUI();
        });
        document.getElementById('chatgpt-toggle').addEventListener('click', () => {
            this.settings.chatgptEnabled = !this.settings.chatgptEnabled;
            this.saveSettings(); this.updateUI();
        });
        document.getElementById('claude-toggle').addEventListener('click', () => {
            this.settings.claudeEnabled = !this.settings.claudeEnabled;
            this.saveSettings(); this.updateUI();
        });
        document.getElementById('copilot-toggle').addEventListener('click', () => {
            this.settings.copilotEnabled = !this.settings.copilotEnabled;
            this.saveSettings(); this.updateUI();
        });
        document.getElementById('deepseek-toggle').addEventListener('click', () => {
            this.settings.deepseekEnabled = !this.settings.deepseekEnabled;
            this.saveSettings(); this.updateUI();
        });
        document.getElementById('qwen-toggle').addEventListener('click', () => {
            this.settings.qwenEnabled = !this.settings.qwenEnabled;
            this.saveSettings(); this.updateUI();
        });
        document.getElementById('gemini-toggle').addEventListener('click', () => {
            this.settings.geminiEnabled = !this.settings.geminiEnabled;
            this.saveSettings(); this.updateUI();
        });
        document.getElementById('aistudio-toggle').addEventListener('click', () => {
            this.settings.aistudioEnabled = !this.settings.aistudioEnabled;
            this.saveSettings(); this.updateUI();
        });
        document.getElementById('toggle-panel-btn').addEventListener('click', () => this.togglePanel());
        document.getElementById('clear-queue-btn').addEventListener('click', () => this.clearQueue());

        const settleInput = document.getElementById('settle-input');
        settleInput.addEventListener('change', () => {
            const v = parseInt(settleInput.value, 10);
            if (isNaN(v) || v < 0) { settleInput.value = this.settings.settleMs; return; }
            this.settings.settleMs = v;
            this.saveSettings();
        });
        const hardTimeoutInput = document.getElementById('hard-timeout-input');
        hardTimeoutInput.addEventListener('change', () => {
            const v = parseInt(hardTimeoutInput.value, 10);
            if (isNaN(v) || v < 10) { hardTimeoutInput.value = this.settings.hardTimeoutSec; return; }
            this.settings.hardTimeoutSec = v;
            this.saveSettings();
        });
    }

    updateUI() {
        const supportedContent = document.getElementById('supported-content');
        const unsupportedContent = document.getElementById('unsupported-content');
        const siteIndicator = document.getElementById('site-indicator');
        const siteText = document.getElementById('current-site-text');

        if (this.isSupported) {
            supportedContent.style.display = 'block';
            unsupportedContent.style.display = 'none';
            siteIndicator.className = 'site-indicator';
            const siteNames = { zai: 'z.ai Chat', chatgpt: 'ChatGPT', claude: 'Claude AI', copilot: 'Microsoft Copilot', deepseek: 'DeepSeek', qwen: 'Qwen', gemini: 'Gemini', aistudio: 'AI Studio' };
            siteText.textContent = siteNames[this.currentSite] || 'Unknown';
        } else {
            supportedContent.style.display = 'none';
            unsupportedContent.style.display = 'block';
            siteIndicator.className = 'site-indicator unsupported';
            siteText.textContent = 'Unsupported page';
        }

        document.getElementById('default-visible-toggle').className = `toggle ${this.settings.defaultVisible ? 'active' : ''}`;
        document.getElementById('settle-input').value = this.settings.settleMs;
        document.getElementById('hard-timeout-input').value = this.settings.hardTimeoutSec;
        document.getElementById('zai-toggle').className = `toggle ${this.settings.zaiEnabled ? 'active' : ''}`;
        document.getElementById('chatgpt-toggle').className = `toggle ${this.settings.chatgptEnabled ? 'active' : ''}`;
        document.getElementById('claude-toggle').className = `toggle ${this.settings.claudeEnabled ? 'active' : ''}`;
        document.getElementById('copilot-toggle').className = `toggle ${this.settings.copilotEnabled ? 'active' : ''}`;
        document.getElementById('deepseek-toggle').className = `toggle ${this.settings.deepseekEnabled ? 'active' : ''}`;
        document.getElementById('qwen-toggle').className = `toggle ${this.settings.qwenEnabled ? 'active' : ''}`;
        document.getElementById('gemini-toggle').className = `toggle ${this.settings.geminiEnabled ? 'active' : ''}`;
        document.getElementById('aistudio-toggle').className = `toggle ${this.settings.aistudioEnabled ? 'active' : ''}`;

        const currentSiteEnabled =
            (this.currentSite === 'zai' && this.settings.zaiEnabled) ||
            (this.currentSite === 'chatgpt' && this.settings.chatgptEnabled) ||
            (this.currentSite === 'claude' && this.settings.claudeEnabled) ||
            (this.currentSite === 'copilot' && this.settings.copilotEnabled) ||
            (this.currentSite === 'deepseek' && this.settings.deepseekEnabled) ||
            (this.currentSite === 'qwen' && this.settings.qwenEnabled) ||
            (this.currentSite === 'gemini' && this.settings.geminiEnabled) ||
            (this.currentSite === 'aistudio' && this.settings.aistudioEnabled);
        document.querySelectorAll('.action-btn').forEach(btn => {
            btn.className = `action-btn ${btn.classList.contains('secondary') ? 'secondary' : ''} ${!currentSiteEnabled ? 'disabled' : ''}`;
        });
    }

    togglePanel() {
        if (!this.isSupported) return;
        chrome.runtime.sendMessage({ type: 'send-to-content', data: { type: 'cq-toggle' } }, () => window.close());
    }

    clearQueue() {
        if (!this.isSupported) return;
        chrome.runtime.sendMessage({ type: 'send-to-content', data: { type: 'cq-clear-queue' } }, () => window.close());
    }
}

document.addEventListener('DOMContentLoaded', () => new PopupManager());
