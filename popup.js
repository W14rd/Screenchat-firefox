document.addEventListener('DOMContentLoaded', async () => {
  const body = document.getElementById('body');
  const content = document.getElementById('content');
  const content2 = document.getElementById('content2');
  const extensionToggle = document.getElementById('extensionToggle');
  const powerToggle = document.getElementById('powerToggle');
  const extensionStatus = document.getElementById('extensionStatus');
  const extensionStatusText = document.getElementById('extensionStatusText');
  const statusIndicator = document.getElementById('statusIndicator');
  const configForm = document.getElementById('configForm');
  const apiKeyInput = document.getElementById('apiKey');
  const modelChoice = document.getElementById('modelChoice');
  const systemPromptInput = document.getElementById('systemPrompt');
  const errorMessage = document.getElementById('errorMessage');
  const hotkeyInput = document.getElementById('hotkeyInput');
  const bindButton = document.getElementById('bindButton');
  const modeCopy = document.getElementById('modeCopy');
  const modeDownload = document.getElementById('modeDownload');
  const modeScan = document.getElementById('modeScan');
  const apiProviderSelect = document.getElementById('apiProvider');
  const apiText = document.getElementById('apiText');
  const modelText = document.getElementById('modelText'); 
	const TOSbutton = document.createElement('button')
  TOSbutton.addEventListener('click', async () => {
		const granted = browser.permissions.request({origins: ["<all_urls>"]});
    await browser.storage.local.set({ firstInstallShown: true });
    await browser.storage.local.set({ extensionEnabled: true });
		browser.runtime.reload()
	})
  TOSbutton.className = 'save-btn'
  TOSbutton.textContent = 'Accept & continue'
  let apiProviderValue;
  const models = {};
  const DEFAULT_PROMPT = 'Extract all text from this image';
  let saveTimeout;
  await checkFirstInstall();
  
  await loadConfiguration();
  
  await checkExtensionStatus();

  setupEventListeners();
  async function checkFirstInstall() {
    try {
      const result = await browser.storage.local.get(['firstInstallShown']);
      
      if (!result.firstInstallShown) {
        content.style.display = 'none'
        content2.style.display = ''
				content2.appendChild(TOSbutton)
      } else {content2.style.display = 'none'; content.style.display = ''}
    } catch (error) {}
  }
  
  async function loadConfiguration() {
    try {
      const result = await browser.storage.local.get(['apiKey', 'selectedModel', 'systemPrompt', 'hotkey', 'mode', 'apiProvider']);
      if (result.apiKey) {
        apiKeyInput.value = result.apiKey;
      }
      apiProviderValue = result.apiProvider || 'groq'
    	if (apiProviderValue == 'groq') {document.getElementById(`providergroq`).selected = 'selected'}
    	if (apiProviderValue == 'openrouter') {document.getElementById(`provideropenrouter`).selected = 'selected'}
      models.groq = await loadModels('groq')
      models.openrouter = await loadModels('openrouter')
      dumpModels(apiProviderValue, result.selectedModel)
      systemPromptInput.value = result.systemPrompt || DEFAULT_PROMPT;
      
      hotkeyInput.value = mapKeyInput(result.hotkey) || 'Meta';
      
      const mode = result.mode || 'scan';
      if (mode === 'copy') {
        modeCopy.checked = true;
      } else if (mode === 'download') {
        modeDownload.checked = true;
      } else {
        modeScan.checked = true;
      }
			await handleModeChange('mode', {mode: mode})
      result.mode = 'scan'
    } catch (error) {showError('Failed to load configuration');}
  }
  
  async function checkExtensionStatus() {
    try {
      const config = await browser.storage.local.get(['extensionEnabled']);
      const extensionEnabled = config.extensionEnabled === true;
      
      let hasPermissions = false;
      if (extensionEnabled) {
        hasPermissions = await browser.permissions.contains({
          origins: ["<all_urls>"]
        });
      }
      
      updateExtensionUI(extensionEnabled, hasPermissions);
      
    } catch (error) {updateExtensionUI(false, false)}
  }
  
  
  function setupEventListeners() {
    powerToggle.addEventListener('click', () => {
      toggleExtension()
    });
    
    extensionToggle.addEventListener('click', async (e) => {
      if (e.target === powerToggle) return;
      
      const config = await browser.storage.local.get(['extensionEnabled']);
      const extensionEnabled = config.extensionEnabled == true;
      
      if (extensionEnabled) {
        const hasPermissions = await browser.permissions.contains({
          origins: ["<all_urls>"]
        });
      }
    });

    configForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveConfiguration();
    });
    
apiProviderSelect.addEventListener('change', async () => {
    apiKeyInput.value = ''
    if (document.getElementById(`providergroq`).selected) {apiProviderValue = 'groq'}
    if (document.getElementById(`provideropenrouter`).selected) {apiProviderValue = 'openrouter'}
    await browser.storage.local.set({apiProvider: apiProviderValue});
    dumpModels(apiProviderValue, '')
    apiText.innerHTML = apiProviderSelect.value === 'groq' ? 'Get your free Groq API key from <a href="https://console.groq.com/keys" target="_blank">console.groq.com/keys</a>' : 'Get your (possibly BYOK) OpenRouter API key from <a href="https://openrouter.ai/keys" target="_blank">openrouter.ai/keys</a>';
    apiKey.placeholder = apiProviderSelect.value === 'groq' ? 'gsk_xxxxxxxx...' : 'sk-or-v1-xxxxxxxxxx...';
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(saveConfiguration, 1000);
    await browser.runtime.sendMessage({ action: 'providerOrModelChange', provider: apiProviderSelect.value, model: modelChoice.value});
  });

    [apiKeyInput, systemPromptInput].forEach(input => {
      input.addEventListener('input', () => {
        clearTimeout(saveTimeout);
        saveTimeout = setTimeout(saveConfiguration, 200);
      });
    });
    modelChoice.addEventListener('change', async (event) => {
      await browser.storage.local.set({selectedModel: event.target.value});
	    await browser.runtime.sendMessage({ action: 'providerOrModelChange', provider: apiProviderSelect.value, model: modelChoice.value});
    });
    hotkeyInput.addEventListener('keydown', async (e) => {
			if (e.key === 'Enter') {
				await handleBind(true);
      	return
			}
      await handleBind(false);
    });
    bindButton.addEventListener('click', handleBind);

    modeCopy.addEventListener('click', async () => {await handleModeChange('mode', {mode: 'copy'})});
    modeDownload.addEventListener('change', async () => {await handleModeChange('mode', {mode: 'download'})});
    modeScan.addEventListener('change', async () => {await handleModeChange('mode', {mode: 'scan'})});
  }
  
  async function saveConfiguration() {
    try {
      const config = {
        apiKey: apiKeyInput.value.trim(),
        systemPrompt: systemPromptInput.value.trim() || DEFAULT_PROMPT,
        selectedModel: modelChoice.value.trim() || 'meta-llama/llama-4-maverick-17b-128e-instruct',
        hotkey: mapKeyInput(hotkeyInput.value.trim()),
        mode: getSelectedMode() || 'scan',
        apiProvider: apiProviderValue || 'groq'
      };
      
      await browser.storage.local.set(config);
      
      if ((apiProviderValue=='groq' || !apiProviderValue) ** models.groq.length === 1) {await dumpModels('groq', '', force=true)}
    } catch (error) {showError('Failed to save configuration: ' + error.message);}
  }

		
	async function handleBind(fast=false) {
		clearTimeout(saveTimeout);
    let time;
		if (fast) {time=30} else {time=4500}
	  setTimeout(() => hotkeyInput.value = mapKeyInput(hotkeyInput.value), time);
		saveTimeout = setTimeout(saveConfiguration, time+200);
	  await browser.runtime.sendMessage({ action: 'hotkeyChange', hotkey: hotkeyInput.value});
	}

	async function handleModeChange(param, dict) {
				clearTimeout(saveTimeout);
				saveTimeout = setTimeout(saveConfiguration, 200);
				const mode = dict.mode
				const isScan = mode === 'scan';
		    await browser.runtime.sendMessage({ action: 'modeChange', mode: mode});
				apiKeyInput.disabled = !isScan;
				modelChoice.disabled = !isScan;
        systemPromptInput.disabled = !isScan;
        apiProviderSelect.disabled = !isScan;
				if (mode === 'copy') {
					modeCopy.parentElement.style.color = 'white';
					modeDownload.parentElement.style.color = '';
					modeScan.parentElement.style.color = '';
					apiKeyInput.classList.add('disabled');
					systemPromptInput.classList.add('disabled');
					apiProviderSelect.classList.add('disabled');
					apiKeyInput.style.opacity = '0.4';
					systemPromptInput.style.opacity = '0.4';
					apiProviderSelect.style.opacity = '0.4';
					modelChoice.classList.add('disabled');
					modelChoice.style.opacity = '0.4';
				} else if (mode === 'download') {
					modeCopy.parentElement.style.color = '';
					modeDownload.parentElement.style.color = 'white';
					modeScan.parentElement.style.color = '';
					apiKeyInput.classList.add('disabled');
					systemPromptInput.classList.add('disabled');
					apiProviderSelect.classList.add('disabled');
					apiKeyInput.style.opacity = '0.4';
					systemPromptInput.style.opacity = '0.4';
					apiProviderSelect.style.opacity = '0.4';
					modelChoice.classList.add('disabled');
					modelChoice.style.opacity = '0.4';
				} else {
					modeCopy.parentElement.style.color = '';
					modeDownload.parentElement.style.color = '';
					modeScan.parentElement.style.color = 'white';
	   			apiKeyInput.classList.remove('disabled');
		 			systemPromptInput.classList.remove('disabled');
		 			apiProviderSelect.classList.remove('disabled');
		 			apiKeyInput.style.opacity = '1';
		 			systemPromptInput.style.opacity = '1';
		 			apiProviderSelect.style.opacity = '1';
		 			modelChoice.classList.remove('disabled');
		 			modelChoice.style.opacity = '1';
				}
     }


  function getSelectedMode() {
    for (let i of ['Copy', 'Download', 'Scan']) {
      const inn = document.getElementById(`mode${i}`);
      if (inn.checked) {return inn.value.toLowerCase()}
    }
  }

	function hideMessages() {
		errorMessage.classList.add('hidden');
	}


	function showError(message) {
		hideMessages();
		errorMessage.textContent = message;
		errorMessage.classList.remove('hidden');
		  
		setTimeout(() => {
		  errorMessage.classList.add('hidden');
		}, 3000);
	}

	function updateExtensionUI(enabled, hasPermissions) {
		if (enabled && hasPermissions) {
		  extensionStatus.textContent = 'Extension On';
		  extensionStatusText.innerHTML = `Ready! Hold ${hotkeyInput.value} key and drag to capture an image.`;
		  statusIndicator.style.background = '#28a745';
		  extensionToggle.classList.remove('extension-off');
		} else if (!enabled && hasPermissions) {
		  extensionStatus.textContent = 'Extension Off';
		  extensionStatusText.innerHTML = 'Good luck next time! Submit bugs: <a href="github.com/W14rd/Screenchat-firefox">github.com/W14rd/Screenchat-firefox</a>';
		  statusIndicator.style.background = '#dc3545';
		  extensionToggle.classList.add('extension-off');
		} else if (!hasPermissions) {}
	}

  async function toggleExtension() {
    try {
      const config = await browser.storage.local.get(['extensionEnabled']);
      const currentEnabled = config.extensionEnabled == true;
      const newEnabled = !currentEnabled;
      
      await browser.storage.local.set({ extensionEnabled: newEnabled });
      
      const hasPermissions = await browser.permissions.contains({
        origins: ["<all_urls>"]
      });
      updateExtensionUI(newEnabled, hasPermissions);
      
    } catch (error) {
      showError('Failed to toggle extension: ' + error.message);
    }
  }

	async function loadModels(provider, force=false) {
		try {
		  let config = await browser.storage.local.get([`${provider}models`, 'selectedModel', 'apiProvider']);
      models[provider] = config[`${provider}models`] || []
		  
		  if (models[provider].length === 0 || force) {
		    await browser.runtime.sendMessage({ action: 'fetchModels', provider: provider});
		    const newConfig = await browser.storage.local.get([`${provider}models`]);
		    localmodels = newConfig[`${provider}models`] || [];
        return localmodels;
		  } else {return models[provider]}
		} catch (error) {}
	}

	async function dumpModels(provider, selectedModel, force=false) {
    let imodels;
    if (!selectedModel) {(provider == 'groq' ? selectedModel = 'meta-llama/llama-4-maverick-17b-128e-instruct' : selectedModel = 'openai/o3-mini-high')}
    if (force) {imodels = await loadModels(provider, force=true)} else {imodels = provider == 'groq' ? models.groq : models.openrouter}
    modelChoice.innerHTML = ''
    for (let model of imodels) {
      option = document.createElement('option')
		  option.value = model.id;
		  option.textContent = model.name || model.id;
			if (option.textContent == selectedModel) {option.selected = 'selected'}
			modelChoice.appendChild(option)
    }
    await browser.storage.local.set({selectedModel: selectedModel});
    await browser.runtime.sendMessage({ action: 'providerOrModelChange', provider: apiProviderSelect.value, model: selectedModel});
	}

  browser.runtime.onMessage.addListener((message) => {
    if (message.action === 'permissionGranted') {
      checkExtensionStatus();
    }
  });
});



function upcase(str) {
		return String(str).charAt(0).toUpperCase() + String(str).slice(1);
	}

function mapKeyInput(input) {
  if (!input || typeof input !== 'string') {
    return null;
  }

  const cleaned = input.trim().replace(/\+/g, ' ').replace(/\s+/g, ' ').toLowerCase();
  const parts = cleaned.split(' ');

  if (parts.length === 0) {
    return null;
  }

  const modifierMap = {
    'ctrl': 'ctrl', 'control': 'ctrl', 'cntrl': 'ctrl',
    'alt': 'alt', 'option': 'alt',
    'shift': 'shift', 'shft': 'shift',
    'meta': 'meta', 'cmd': 'meta', 'command': 'meta', 'win': 'meta', 'windows': 'meta',
    'super': 'meta'
  };

  const specialKeyMap = {
    'f1': 'F1', 'f2': 'F2', 'f3': 'F3', 'f4': 'F4', 'f5': 'F5', 'f6': 'F6',
    'f7': 'F7', 'f8': 'F8', 'f9': 'F9', 'f10': 'F10', 'f11': 'F11', 'f12': 'F12',
    
    'up': 'ArrowUp', 'down': 'ArrowDown', 'left': 'ArrowLeft', 'right': 'ArrowRight',
    'arrowup': 'ArrowUp', 'arrowdown': 'ArrowDown', 'arrowleft': 'ArrowLeft', 'arrowright': 'ArrowRight',
    
    'home': 'Home', 'end': 'End', 'pageup': 'PageUp', 'pagedown': 'PageDown',
    'pgup': 'PageUp', 'pgdn': 'PageDown',
    
    'enter': 'Enter', 'return': 'Enter', 'space': 'Space', 'spacebar': 'Space',
    'tab': 'Tab', 'escape': 'Escape', 'esc': 'Escape',
    'backspace': 'Backspace', 'delete': 'Delete', 'del': 'Delete',
    'insert': 'Insert', 'ins': 'Insert',
    
    'plus': '+', 'minus': '-', 'equals': '=', 'equal': '=',
    'semicolon': ';', 'comma': ',', 'period': '.', 'dot': '.',
    'slash': '/', 'backslash': '\\', 'quote': "'", 'doublequote': '"',
    'backtick': '`', 'tilde': '~',
    
    'leftbracket': '[', 'rightbracket': ']', 'openbracket': '[', 'closebracket': ']',
    'leftparen': '(', 'rightparen': ')', 'openparen': '(', 'closeparen': ')'
  };

  const displayNames = {
    'ctrl': 'Ctrl',
    'alt': 'Alt',
    'shift': 'Shift',
    'meta': 'Meta',
    'enter': 'Enter',
    'space': 'Space',
    'tab': 'Tab',
    'escape': 'Escape',
    'backspace': 'Backspace',
    'delete': 'Delete',
    'insert': 'Insert',
    'f1': 'F1', 'f2': 'F2', 'f3': 'F3', 'f4': 'F4', 'f5': 'F5', 'f6': 'F6',
    'f7': 'F7', 'f8': 'F8', 'f9': 'F9', 'f10': 'F10', 'f11': 'F11', 'f12': 'F12',
    'arrowup': 'ArrowUp', 'arrowdown': 'ArrowDown', 'arrowleft': 'ArrowLeft', 'arrowright': 'ArrowRight',
    'home': 'Home', 'end': 'End', 'pageup': 'PageUp', 'pagedown': 'PageDown',
    '+': '+', '-': '-', '=': '=', ';': ';', ',': ',', '.': '.', '/': '/', '\\': '\\',
    "'": "'", '"': '"', '`': '`', '~': '~', '[': '[', ']': ']', '(': '(', ')': ')'
  };

  const canonParts = new Set();

  for (const part of parts) {
    const canon = modifierMap[part] || (specialKeyMap[part] ? part : (part.length === 1 ? part : null));
    if (!canon) {
      return null;
    }
    canonParts.add(canon);
  }

  if (canonParts.size === 0) {
    return null;
  }

  const modSet = new Set(['ctrl', 'alt', 'shift', 'meta']);
  const mods = [];
  let main = null;

  canonParts.forEach(p => {
    if (modSet.has(p)) {
      mods.push(p);
    } else {
      if (main) {
        return null;
      }
      main = p;
    }
  });

  const sortOrder = ['ctrl', 'alt', 'shift', 'meta'];
  mods.sort((a, b) => sortOrder.indexOf(a) - sortOrder.indexOf(b));

  const displayParts = [...mods];
  if (main) {
    displayParts.push(main);
  }

  if (displayParts.length === 0) {
    return null;
  }

  const display = displayParts.map(p => displayNames[p] || (p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1))).join('+');
  return display;
}