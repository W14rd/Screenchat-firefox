///
function restart() {
  this.hotkeyComb = 'Meta';
  this.hotkey = null;
  this.mode = 'scan';
  this.provider = 'groq';
  this.selectedModel = 'meta-llama/llama-4-maverick-17b-128e-instruct';
	this.isSelecting = false;
	this.startX = 0;
	this.startY = 0;
	this.currentX = 0;
	this.currentY = 0;
	this.selectionBox = null;
	this.overlay = null;
	this.resultBox = null;
	this.shadowHost = null;
	this.permissionGranted = null;
	this.keyPressed = false;
	this.messageBoxVisible = false;
	this.currentMouseX = 0;
	this.currentMouseY = 0;
	this.alreadyOverlay = false;
}



class ScreenshotOCR {
  constructor() {
		this.hotkeyComb = 'Meta';
		this.hotkey = null;
		this.mode = 'scan';
		this.provider = 'groq';
		this.selectedModel = 'meta-llama/llama-4-maverick-17b-128e-instruct';
		this.isSelecting = false;
		this.startX = 0;
		this.startY = 0;
		this.currentX = 0;
		this.currentY = 0;
		this.selectionBox = null;
		this.overlay = null;
		this.resultBox = null;
		this.shadowHost = null;
		this.permissionGranted = null;
		this.keyPressed = false;
		this.messageBoxVisible = false;
		this.currentMouseX = 0;
		this.currentMouseY = 0;
		this.alreadyOverlay = false;
    this.init();
  }

  async init() {
    const config = await browser.storage.local.get(['extensionEnabled']);
    if (config.extensionEnabled === false) {
      return;

		await this.checkPermissions();
		this.setupEventListeners();
	}
    
    await this.loadimgs();
    
    this.setupEventListeners();
  }

  async checkPermissions() {
    try {
      const stored = await browser.storage.local.get(['apiKey', 'selectedModel', 'systemPrompt', 'hotkey', 'mode', 'apiProvider']);
      this.permissionGranted = stored.permissionsGranted || false;
      this.provider = stored.apiProvider || this.provider;
      if (stored.selectedModel) {this.selectedModel = stored.selectedModel} else {if (this.provider == 'groq') {this.selectedModel='meta-llama/llama-4-maverick-17b-128e-instruct'} else {this.selectedModel='openai/o3-mini-high'}}
    	if (stored.hotkey) {this.hotkeyComb = stored.hotkey};
    	if (stored.mode) {this.mode = stored.mode};
    } catch (error) {this.permissionGranted = false}
  }

  setupEventListeners() {
    document.addEventListener('keydown', this.handleKeyDown.bind(this), true);
    document.addEventListener('keyup', this.handleKeyUp.bind(this), true);
    document.addEventListener('mousemove', this.handleMouseMove.bind(this), true);
    //document.addEventListener('click', this.handleClick.bind(this), true);
  }


	createKeyComboMatcher(combo) {
		const parts = combo.split('+').map(part => part.trim().toLowerCase());
		const key = parts.pop();
		const modifiers = parts;
		
		return (e) => {
		  const eventModifiers = {
		    ctrl: e.ctrlKey,
		    shift: e.shiftKey,
		    alt: e.altKey,
		    meta: e.metaKey
		  };
		  
		  const matchesModifiers = modifiers.every(mod => eventModifiers[mod] === true);
		  const matchesKey = e.key.toLowerCase() === key;
		  
		  return matchesModifiers && matchesKey;
		};
	}


	preventIfAnyKeyInCombo(combo, e, simple=false) {
		const parts = combo.split('+').map(part => part.trim().toLowerCase());
		let anyPressed = false;
		
		for (let part of parts) {
		  if (part === 'ctrl' && e.ctrlKey) {
		    anyPressed = true;
		  } else if (part === 'shift' && e.shiftKey) {
		    anyPressed = true;
		  } else if (part === 'alt' && e.altKey) {
		    anyPressed = true;
		  } else if (part === 'meta' && e.metaKey) {
		    anyPressed = true;
		  } else if (e.key.toLowerCase() === part) {
		    anyPressed = true;
		  }
		}
		
		if (anyPressed && !simple) {
		  e.preventDefault();
		  e.stopImmediatePropagation();
		} else if (simple) {return anyPressed}
	}

	warnUser(text) {
		const notification = document.createElement('div');
		notification.style.cssText = `
		  position: fixed;
		  top: 20px;
		  left: 50%;
		  transform: translateX(-50%);
		  background-color: rgba(0, 0, 0, 0.75);
		  color: white;
		  padding: 10px 20px;
		  border-radius: 4px;
		  font-family: Arial, sans-serif;
		  font-size: 14px;
		  font-weight: bold;
		  z-index: 9999;
		  opacity: 0;
		  transition: opacity 0.3s ease-in-out;
		  pointer-events: none;
		  max-width: 200px;
		  text-align: center;
		  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.3);
		`;
		notification.textContent = text;
		document.body.appendChild(notification);
		setTimeout(() => {
		  notification.style.opacity = '1';
		}, 10);
		setTimeout(() => {
		  notification.style.opacity = '0';
		  setTimeout(() => {
		    if (notification.parentNode) {
		      notification.parentNode.removeChild(notification);
		    }
		  }, 300);
		}, 2000);
	}

  async handleKeyDown(e) {
    await this.checkPermissions();
    this.hotkey = this.createKeyComboMatcher(this.hotkeyComb)
		this.preventIfAnyKeyInCombo(this.hotkeyComb, e)
    if (e.key === 'Escape' && this.isSelecting) {
      e.preventDefault();
      e.stopPropagation();
      this.cleanup(true);
      return;
    }
    if ((this.hotkey(e)) && !this.keyPressed) {
      this.keyPressed = true;
      
      e.preventDefault();
      e.stopPropagation();
      
    	if (this.isSelecting) {
      	this.keyPressed = false;
      	return;
    	}
    	this.startSelection()}
  }

  async handleKeyUp(e) {
    if (this.preventIfAnyKeyInCombo(this.hotkeyComb, e, true) && this.isSelecting && this.keyPressed) {
      e.preventDefault();
      e.stopPropagation();
      await this.endSelection();
      this.keyPressed = false; 
    } else if (this.hotkey(e)) {this.keyPressed = false}
  }

  handleMouseMove(e) {
    this.currentMouseX = e.pageX;
    this.currentMouseY = e.pageY;
   
    if (!this.isSelecting) return;

    this.currentX = e.pageX;
    this.currentY = e.pageY;
    
    this.updateSelectionBox();
  }


  startSelection() {
    this.isSelecting = true;
    this.startX = this.currentMouseX;
    this.startY = this.currentMouseY;
    this.currentX = this.startX;
    this.currentY = this.startY;
    
    this.createSelectionBox();
  }

  createOverlay() {
    this.overlay = document.createElement('div');
    this.overlay.style.cssText = `
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      background: rgba(0, 0, 0, 0.3);
      z-index: 999997;
      pointer-events: none;
    `;
    document.body.appendChild(this.overlay);
  }

  createSelectionBox() {
    this.selectionBox = document.createElement('div');
    this.selectionBox.style.cssText = `
      position: absolute;
      border: 2px dashed #00ff00;
      background: rgba(0, 255, 0, 0.1);
      z-index: 999998;
      pointer-events: none;
      box-sizing: border-box;
    `;
    
    if (!document.getElementById('screenshot-ocr-styles')) {
      const style = document.createElement('style');
      style.id = 'screenshot-ocr-styles';
      style.style.display = 'none';
      style.textContent = `
        @keyframes pulse {
          0% { opacity: 1; }
          50% { opacity: 0.6; }
          100% { opacity: 1; }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `;
      document.head.appendChild(style);
    }
    
    document.body.appendChild(this.selectionBox);
  }

  updateSelectionBox() {
    if (!this.selectionBox) return;
    
    const rect = this.getSelectionRect();
    if (!this.alreadyOverlay) {this.createOverlay(); this.alreadyOverlay = true}
    const left = isNaN(rect.x) ? 0 : Math.round(rect.x);
    const top = isNaN(rect.y) ? 0 : Math.round(rect.y);
    const width = isNaN(rect.width) ? 0 : Math.round(rect.width);
    const height = isNaN(rect.height) ? 0 : Math.round(rect.height);
    
    this.selectionBox.style.left = `${left}px`;
    this.selectionBox.style.top = `${top}px`;
    this.selectionBox.style.width = `${width}px`;
    this.selectionBox.style.height = `${height}px`;
  }

  getSelectionRect() {
    const startX = isNaN(this.startX) ? 0 : this.startX;
    const startY = isNaN(this.startY) ? 0 : this.startY;
    const currentX = isNaN(this.currentX) ? 0 : this.currentX;
    const currentY = isNaN(this.currentY) ? 0 : this.currentY;

    let x = Math.min(startX, currentX)
    let y =  Math.min(startY, currentY)
    const width = Math.abs(currentX - startX)
    const height = Math.abs(currentY - startY) 
    

    return { x, y, width, height };
  }

  getCaptureRect() {
    const visualRect = this.getSelectionRect();
  
    const zoom = this.getZoomLevel();
    const vx = visualRect.x - window.scrollX;
    const vy = visualRect.y - window.scrollY;


    const captureRect = {
      x: vx,
      y: vy,
      width: visualRect.width,
      height: visualRect.height
    };

    captureRect.x *= zoom;
    captureRect.y *= zoom;
    captureRect.width *= zoom;
    captureRect.height *= zoom;
    captureRect.x = Math.max(0, Math.min(captureRect.x, window.innerWidth - captureRect.width));
    captureRect.y = Math.max(0, Math.min(captureRect.y, window.innerHeight - captureRect.height));
  
    return captureRect;
  }

  async endSelection() {
    if (!this.isSelecting) return;
  
    this.isSelecting = false;
    const visualRect = this.getSelectionRect();

    if (visualRect.width <= 0 || visualRect.height <= 0) {
      this.cleanup();
      return;
    }
  
    const captureRect = this.getCaptureRect();
    if (this.selectionBox) {
      this.selectionBox.remove();
      this.selectionBox = null;
    }
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
  
    await new Promise(resolve => setTimeout(resolve, 50));
  
    try {
      const captureResponse = await browser.runtime.sendMessage({
        action: 'captureTab',
        rect: captureRect
      });
    
      if (captureResponse.error) {
        throw new Error(captureResponse.error);
      }
      if (this.mode === 'copy') {this.copyImageToClipboard(captureResponse.dataURL); this.warnUser('Copied to clipboard'); return}
      if (this.mode === 'download') {this.downloadImage(captureResponse.dataURL); this.warnUser('Downloaded'); return}
      if (this.shadowHost) {
        this.addImageToBuffer(captureResponse.dataURL);
        return;
      }
			this.warnUser('Scanning...')
      const systemPrompt = await this.getSystemPrompt()
      const chatResponse = await browser.runtime.sendMessage({
        action: 'startChat',
        image: captureResponse.dataURL,
        systemPrompt: systemPrompt
      });
      this.showChatResult(chatResponse, captureResponse.dataURL, visualRect, systemPrompt)
    
	} catch (error) {
		this.showChatResult(
		  { text: `Error: ${error.message}`, error: true }, 
		  null, 
		  visualRect,
		  '',
		  true
		);
	}}
  async cropImage(dataURL, rect) { 
    return new Promise((resolve, reject) => {
      const img = new Image();
    
      img.onload = () => {
        try {
          const scaleX = img.width / window.screen.width;
          const scaleY = img.height / window.screen.height;
        
          const scale = Math.max(scaleX, scaleY, window.devicePixelRatio || 1);
          const cropX = rect.x * scale;
          const cropY = rect.y * scale;
          const cropWidth = rect.width * scale;
          const cropHeight = rect.height * scale;
        
          const safeCropX = Math.max(0, Math.min(cropX, img.width - 1));
          const safeCropY = Math.max(0, Math.min(cropY, img.height - 1));
          const safeCropWidth = Math.min(cropWidth, img.width - safeCropX);
          const safeCropHeight = Math.min(cropHeight, img.height - safeCropY);
        
          const canvas = new OffscreenCanvas(rect.width, rect.height);
          const ctx = canvas.getContext('2d');
        
          ctx.drawImage(
            img,
            safeCropX, safeCropY, safeCropWidth, safeCropHeight,
            0, 0, rect.width, rect.height
          );
        
          canvas.convertToBlob({ type: 'image/png', quality: 1 })
            .then(blob => {
              const reader = new FileReader();
              reader.onloadend = () => {
                resolve(reader.result);
              };
              reader.readAsDataURL(blob);
            })
            .catch(reject);
          
        } catch (error) {
          reject(error);
        }
      };
    
      img.onerror = () => {
        reject(new Error('Failed to load image for cropping'));
      };
    
      img.src = dataURL;
    });
  }


  async getSystemPrompt() {
    try {
      const config = await browser.storage.local.get(['systemPrompt']);
      return config.systemPrompt || 'Extract all text from this image.';
    } catch (error) {
      return 'Extract all text from this image.';
    }
  }

  async sendImageToExistingChat(imageDataURL) {
    this.addImageMessageToChat('user', imageDataURL, '');
    const response = await browser.runtime.sendMessage({
      action: 'sendChatMessage',
      message: [
        { type: 'text', text: 'image' },
        { type: 'image_url', image_url: { url: imageDataURL } }
      ],
      conversationId: this.conversationId
    });
  }

  showChatResult(chatResponse, capturedImage, rect, systemPromptOrIsError, isError = false) {
		this.startBackgroundKeepalive();
		let systemPrompt = '';
		if (typeof systemPromptOrIsError === 'string') {
		  systemPrompt = systemPromptOrIsError;
		} else if (typeof systemPromptOrIsError === 'boolean') {
		  isError = systemPromptOrIsError;
		}

    if (this.selectionBox) {
      this.selectionBox.remove();
      this.selectionBox = null;
    }
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
    
    const shadowHost = document.createElement('div');
    shadowHost.id = 'screenshot-ocr-result-host';
    shadowHost.style.cssText = `
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      pointer-events: none !important;
      z-index: 999995 !important;
      visibility: hidden !important;
    `;
    
    const shadowRoot = shadowHost.attachShadow({ mode: 'closed' });
    
    this.resultBox = document.createElement('div');
    
		const leftPosition = 'calc(3vw)';
		const bottomPosition = 'calc(3vh)';
    
    const styles = document.createElement('style');
    styles.style.display = 'none'; 
    styles.textContent = `
      * {
        all: initial;
        box-sizing: border-box;
        overflow-x: hidden !important;
      }
      
      .result-container {
				position: fixed !important;
				left: ${leftPosition} !important;
				bottom: ${bottomPosition} !important;
				top: auto !important; 
				width: 600px;
				max-height: 785px !important;
        padding: 0 !important;
        background: ${isError ? '#ffebee' : '#ffffff'} !important;
        border: 2px solid ${isError ? '#f44336' : '#34cf57'} !important;
        border-radius: 12px !important;
        box-shadow: 0 12px 40px rgba(0,0,0,0.3) !important;
        z-index: 2147483647 !important;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif !important;
        font-size: 14px !important;
        color: ${isError ? '#c62828' : '#333'} !important;
        animation: slideUp 0.3s ease-out !important;
        overflow: hidden !important;
        box-sizing: border-box !important;
        line-height: normal !important;
        text-align: left !important;
        direction: ltr !important;
        flex-direction: column !important;
        overflow-x: hidden !important;
      }
      
      .result-header {
        display: flex !important;
        align-items: center !important;
        padding: 15px 20px !important;
        margin: 0 !important;
        border-bottom: 1px solid ${isError ? '#ffcdd2' : '#d4edda'} !important;
        background: ${isError ? '#ffebee' : '#f8f9fa'} !important;
        flex-shrink: 0 !important;
        max-height: 75px !important;
      }


			.jsl {display: flex !important; width: 100% !important; justify-content: flex-start !important;}
      .jsr {display: flex !important; width: 100% !important; justify-content: flex-end !important;}
      
      .result-title {
        margin: 0 !important;
        padding: 0 !important;
        color: ${isError ? '#c62828' : '#333'} !important;
        font-size: 16px !important;
        font-weight: 600 !important;
        line-height: 1.2 !important;
      }
      
      .close-button, .collapse-button, .new-button {
        background: none !important;
        border: none !important;
        color: #666 !important;
        cursor: pointer !important;
        font-size: 24px !important;
        padding: 5px !important;
        margin: 0 !important;
        width: 32px !important;
        height: 32px !important;
        border-radius: 50% !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        transition: background-color 0.2s !important;
        line-height: 1 !important;
        font-family: inherit !important;
      }

      .buttonimages {
        width: 24px;
      }
      
      .close-button:hover, .collapse-button:hover, .new-button:hover {
        background-color: rgba(0,0,0,0.1) !important;
      }
      
			.result-container.collapsed {
				max-height: 60px !important;
				max-width: 130px !important;
				overflow: hidden !important;
			}

			.result-container.collapsed .chat-container,
			.result-container.collapsed .image-preview {
				display: none !important;
			}


      .image-preview {
        display: flex !important;
        gap: 15px !important;
        padding: 15px 20px !important;
        margin: 0 !important;
        align-items: flex-start !important;
        border-bottom: 1px solid #e9ecef !important;
        flex-shrink: 0 !important;
      }
      
      .preview-image {
        min-width: 100px !important;
        min-height: 70px !important;
        max-width: 200px !important;
        max-height: 140px !important;
        border: 1px solid #ccc !important;
        border-radius: 6px !important;
        object-fit: contain !important;
        background: #f9f9f9 !important;
        flex-shrink: 0 !important;
      }
      
      .image-actions {
        display: flex !important;
        flex-direction: column !important;
        gap: 8px !important;
      }
      
      .action-button {
        background: #f8f9fa !important;
        border: 1px solid #ccc !important;
        border-radius: 6px !important;
        padding: 8px 12px !important;
        cursor: pointer !important;
        font-size: 12px !important;
        font-weight: 500 !important;
        transition: all 0.2s !important;
        display: flex !important;
        align-items: center !important;
        gap: 8px !important;
        color: #333 !important;
        font-family: inherit !important;
        margin: 0 !important;
        line-height: 1 !important;
        text-decoration: none !important;
      }
      
      .action-button:hover {
        background: #e9ecef !important;
        border-color: #adb5bd !important;
        border: 1px solid #ccc !important;
      }
      
      .action-icon {
        width: 16px !important;
        height: 16px !important;
      }
      
      .chat-container {
        flex: 1 !important;
        display: flex !important;
        flex-direction: column !important;
        overflow: hidden !important;
      }
      
      .chat-messages {
        overflow-y: auto !important;
        max-height: 600px;
        padding: 15px 20px !important;
        margin: 0 !important;

      }
      
			.chat-message {
				margin: 0 0 15px 0 !important;
				padding: 0 !important;
				display: block !important;
				clear: both !important;
			}

			.chat-message.user {
				text-align: right !important;
			}

			.chat-message.assistant {
				text-align: left !important;
			}

			.message-bubble {
				display: inline-block !important;
				padding: 10px 14px !important;
				margin: 0 !important;
        color: #333 !important;
				border-radius: 18px !important;
				max-width: 70% !important;
				word-wrap: break-word !important;
				white-space: pre-wrap !important;
				line-height: 1.4 !important;
				text-align: left !important;
			}
      
      .message-bubble.user {
        background: #34cf57 !important;
      }
      
      .message-bubble.assistant {
        background: #f1f3f5 !important;
      }
      
      .chat-input-container {
        border-top: 1px solid #e9ecef !important;
        padding: 15px 20px !important;
        margin: 0 !important;
        background: #f8f9fa !important;
        flex-shrink: 0 !important;
        max-height: 120px !important;
        overflow-y: auto !important;
      }


			.chat-input::-webkit-scrollbar, .chat-input-container::-webkit-scrollbar, .result-header::-webkit-scrollbar, .result-container::-webkit-scrollbar, .chat-messages::-webkit-scrollbar {
				width: 8px !important;
				height: 8px !important;
			}

			.chat-input::-webkit-scrollbar-track, .chat-input-container::-webkit-scrollbar-track, .result-header::-webkit-scrollbar-track, .result-container::-webkit-scrollbar-track, .chat-messages::-webkit-scrollbar-track {
				background: transparent !important;
			}

			.chat-input::-webkit-scrollbar-thumb, .chat-input-container::-webkit-scrollbar-thumb, .result-header::-webkit-scrollbar-thumb, .result-container::-webkit-scrollbar-thumb, .chat-messages::-webkit-scrollbar-thumb {
				background: #222 !important;
				border-radius: 4px !important;
				border: none !important;
			}

			.chat-input::-webkit-scrollbar-thumb:hover, .chat-input-container::-webkit-scrollbar-thumb:hover, .result-header::-webkit-scrollbar-thumb:hover, .result-container::-webkit-scrollbar-thumb:hover, .chat-messages::-webkit-scrollbar-thumb:hover {
				background: #333 !important;
			}

			.chat-input, .chat-input-container, .result-header, .result-container, .chat-messages {
				scrollbar-width: thin !important;
				scrollbar-color: #333 transparent !important;
			}


      .chat-input-form {
        display: flex !important;
        gap: 10px !important;
        align-items: flex-end !important;
      }
      
      .chat-input {
        flex: 1 !important;
        border: 2px solid #999 !important;
        border-radius: 20px !important;
        padding: 10px 15px !important;
        font-size: 14px !important;
        font-family: inherit !important;
        resize: none !important;
        outline: none !important;
        background: white !important;
        color: #333 !important;
        line-height: 1.4 !important;
        max-height: 80px !important;
        min-height: 40px !important;
      }
      
      .chat-input:checked {border: 2px solid #444 !important;}

			.chat-input:focus {border: 2px solid #444 !important;}

      .send-button {
        background: #34cf57 !important;
        border: none !important;
        border-radius: 50% !important;
        width: 40px !important;
        height: 40px !important;
        color: white !important;
        cursor: pointer !important;
        display: flex !important;
        align-items: center !important;
        justify-content: center !important;
        font-size: 16px !important;
        transition: background-color 0.2s !important;
        flex-shrink: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      
      .send-button:hover:not(:disabled) {
        background: #218838 !important;
      }
      
      .send-button:disabled {
        background: #ccc !important;
        cursor: not-allowed !important;
      }

      .image-buffer {
        display: flex !important;
        padding: 10px !important;
        background: #f8f9fa !important;
        border-bottom: 1px solid #e9ecef !important;
        gap: 15px !important;
        flex-wrap: wrap !important;
      }

      .buffered-image {
        position: relative !important;
        display: inline-block !important;
      }

      .buffered-image img {
        object-fit: cover !important;
      }


			@keyframes slideUp {
				from { 
					opacity: 0 !important;
					transform: translateY(40px) scale(0.95) !important;
				}
				to { 
					opacity: 1 !important;
					transform: translateY(0) scale(1) !important;
				}
			}

			@keyframes collapse {
				from {
					max-height: 785px !important;
					opacity: 1 !important;
				}
				to {
					max-height: 60px !important;
					opacity: 0.95 !important;
				}
			}

			.result-container.collapsed {
				animation: collapse 0.3s ease-out !important;
			}

			.result-container:not(.collapsed) {
				animation: slideUp 0.3s ease-out !important;
			}


			.chat-messages {
				scrollbar-width: thin !important;
				scrollbar-color: #333 transparent !important;
			}

			.image-action-btn {
				background: rgba(40, 167, 69, 0.1) !important;
				border: 1px solid #34cf57 !important;
				border-radius: 4px !important;
				padding: 4px 8px !important;
				cursor: pointer !important;
				transition: all 0.2s !important;
				display: flex !important;
				align-items: center !important;
				justify-content: center !important;
			}

			.image-action-btn:hover {
				background: rgba(40, 167, 69, 0.2) !important;
				border-color: #218838 !important;
			}

			.buffer-action-btn {
				background: transparent !important;
				border: none !important;
				padding: 2px !important;
				cursor: pointer !important;
				display: flex !important;
				align-items: center !important;
				justify-content: center !important;
				width: 20px !important;
				height: 20px !important;
			}

			.buffer-action-btn .delete {background: #fff !important;}

			.buffer-action-btn:hover {
				background: rgba(255,255,255,0.2) !important;
				border-radius: 2px !important;
			}


			.model-selector {
				background: #f8f9fa !important;
				border: 1px solid #333 !important;
				border-radius: 6px !important;
				padding: 4px 8px !important;
				font-size: 12px !important;
				color: #333 !important;
				cursor: pointer !important;
				outline: none !important;
				font-family: inherit !important;
				max-width: 150px !important;
				margin-left: 10px !important;
			}

			.model-selector:hover {
				border-color: #222 !important;
				background: #e9ecef !important;
			}

			.model-selector:focus {
				border-color: #222 !important;
				box-shadow: 0 0 0 2px rgba(40, 167, 69, 0.2) !important;
			}

    .handle {
      position: absolute !important;
      background: #666 !important;
      z-index: 2147483648 !important;
      opacity: 0% !important;
    }
    .handle-top {
      left: -2px !important;
      width: calc(100% + 4px) !important;
      height: 8px !important;
      cursor: ns-resize !important;
    }
    .handle-right {
      right: 0px !important;
      left: auto !important;
      top: -2px !important;
      width: 8px !important;
      height: calc(100% + 4px) !important;
      cursor: ew-resize !important;
    }
    `;
    
    this.handleTop = document.createElement('div');
    this.handleRight = document.createElement('div');
    this.resultBox.className = 'result-container';
    this.handleTop.className = "handle handle-top";
    this.handleRight.className = "handle handle-right";
    this.inline = document.createElement('div');
    this.inline.setAttribute('style', 'display:flex', 'important')
    this.inline.setAttribute('class', 'result-header', 'important')
    this.inline.setAttribute('min-width', '100%', 'important')
    this.header1 = document.createElement('div');
    this.header1.className = 'jsl';

    this.header2 = document.createElement('div');
    this.header2.className = 'jsr';
    
    const title = document.createElement('h3');
    title.textContent = isError ? 'Error!' : `Screenchat (${this.upcase(this.provider)}/${this.selectedModel})`;
    title.className = 'result-title';

    
    const closeBtn = document.createElement('button');
    closeBtn.innerHTML = `<img class="buttonimages" src="${this.btnimgs.close}" alt="×">`;
    closeBtn.className = 'close-button';
    closeBtn.title = 'Close';
    closeBtn.onclick = () => this.closeResult();

		const newChatBtn = document.createElement('button');
		newChatBtn.innerHTML = `<img src="${this.btnimgs.new}" style="width: 16px; height: 16px;" />`;
		newChatBtn.className = 'new-button';
		newChatBtn.title = 'New Chat';
		newChatBtn.onclick = () => this.startNewChat();

		const collapseBtn = document.createElement('button');
		collapseBtn.innerHTML = `<img class="buttonimages" src='${this.btnimgs.collapse}' alt='−'>`;
		collapseBtn.className = 'collapse-button';
		collapseBtn.title = 'Collapse';
		collapseBtn.onclick = () => this.toggleCollapse();

    this.resultBox.appendChild(this.handleTop)
    this.inline.appendChild(this.header1)
		this.inline.appendChild(this.header2)

    this.header1.appendChild(title);
		this.header2.appendChild(collapseBtn);
		this.header2.appendChild(newChatBtn);
    this.header2.appendChild(closeBtn);
    this.resultBox.appendChild(this.inline);

    let isDragging = false;
    let currentHandle = null;

    function startDragging(e, handle) {
      isDragging = true;
      currentHandle = handle;
      e.preventDefault();
    }


    this.handleTop.addEventListener('mousedown', (e) => startDragging(e, 'top'));
    this.handleRight.addEventListener('mousedown', (e) => startDragging(e, 'right'));

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;

      const rect = this.messagesContainer.getBoundingClientRect();
      const brect = this.resultBox.getBoundingClientRect();
      const minWidth = 160;
      const minHeight = 60;
      if (currentHandle === 'top') {
        const newHeight = brect.bottom - e.clientY;
        if (newHeight >= minHeight && newHeight <= window.innerHeight-(window.innerHeight*0.4)) {
          this.messagesContainer.style.height = `${newHeight}px`;
          this.messagesContainer.style.top = `auto`;
          this.messagesContainer.style.bottom = `${window.innerHeight - e.clientY}px`;
        }
      } else if (currentHandle === 'right') {
        const newWidth = e.clientX - brect.left;
        if (!isNaN(newWidth) && newWidth >= minWidth) {
          this.resultBox.style.width = `${newWidth}px`;
        } else {}
      }
    });

    document.addEventListener('mouseup', () => {
      isDragging = false;
      currentHandle = null;
    });
   
    if (isError) {
      const errorContent = document.createElement('div');
      errorContent.className = 'chat-messages';
      errorContent.style.cssText = `
        padding: 20px !important;
        text-align: center !important;
        color: #c62828 !important;
      `;
      errorContent.textContent = chatResponse.text || 'An error occurred';
      this.resultBox.appendChild(errorContent);
    } else {this.createChatInterface(chatResponse, capturedImage, systemPrompt)}
    
    this.shadowHost = shadowHost;
    this.conversationId = chatResponse.conversationId;
    
    this.resultBox.style.visibility = 'visible';
    shadowHost.style.pointerEvents = 'auto';
    shadowRoot.appendChild(styles);
    this.resultBox.appendChild(this.handleRight)
    shadowRoot.appendChild(this.resultBox);
    
    document.body.appendChild(shadowHost);

  }

	async startNewChat() {
		this.conversationId = null;
		if (this.messagesContainer) {
		  this.messagesContainer.innerHTML = '';
		}
		
		this.pendingImages = [];
		if (this.imageBuffer) {
		  this.imageBuffer.innerHTML = '';
		  this.imageBuffer.style.display = 'none';
		}
		
		if (this.chatInputElement) {
		  this.chatInputElement.value = '';
		  this.chatInputElement.style.height = 'auto';
		}
		this.addMessageToChat('assistant', 'New session started.');
	}

	handlePaste(e) {
		const items = e.clipboardData.items;
		
		for (let item of items) {
		  if (item.type.indexOf('image') !== -1) {
		    e.preventDefault();
		    const blob = item.getAsFile();
		    
		    const reader = new FileReader();
		    reader.onload = (event) => {
		      this.addImageToBuffer(event.target.result);
		    };
		    reader.readAsDataURL(blob);
		  }
		}
	}

	addImageToBuffer(imageDataURL) {
		const imageId = 'img_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
		this.pendingImages.push({ id: imageId, dataURL: imageDataURL });
		
		if (this.imageBuffer.style.display === 'none') {
		  this.imageBuffer.style.display = 'flex';
		}
		
		const imageContainer = document.createElement('div');
		imageContainer.className = 'buffered-image';
		imageContainer.dataset.imageId = imageId;
		
		const img = document.createElement('img');
    img.className = 'preview-image';
		img.src = imageDataURL;
		
		const buttonContainer = document.createElement('div');
		buttonContainer.style.cssText = `
		  position: absolute !important;
		  top: 4px !important;
		  right: 4px !important;
		  display: flex !important;
		  gap: 4px !important;
		  background: rgba(0,0,0,0.6) !important;
		  border-radius: 4px !important;
		  padding: 2px !important;
		`;
		
		const copyBtn = document.createElement('button');
		copyBtn.innerHTML = `<img src="${this.btnimgs.copy}" style="width: 12px !important; height: 12px !important; filter: brightness(0) invert(1) !important;" />`;
		copyBtn.className = 'buffer-action-btn';
		copyBtn.title = 'Copy';
		copyBtn.onclick = (e) => {
		  e.stopPropagation();
		  this.copyImageToClipboard(imageDataURL);
		};
		
		const downloadBtn = document.createElement('button');
		downloadBtn.innerHTML = `<img src="${this.btnimgs.download}" style="width: 12px !important; height: 12px !important; filter: brightness(0) invert(1) !important;" />`;
		downloadBtn.className = 'buffer-action-btn';
		downloadBtn.title = 'Download';
		downloadBtn.onclick = (e) => {
		  e.stopPropagation();
		  this.downloadImage(imageDataURL);
		};


		const removeBtn = document.createElement('button');
		removeBtn.className = 'buffer-action-btn';
		removeBtn.innerHTML = `<img src='${this.btnimgs.close}' alt='×' style="width: 12px !important; height: 12px !important; filter: brightness(0) invert(1) !important;">`;
		removeBtn.type = 'button';
 	  removeBtn.title = 'Remove';
		removeBtn.onclick = () => this.removeImageFromBuffer(imageId);
		
		buttonContainer.appendChild(copyBtn);
		buttonContainer.appendChild(downloadBtn);
		buttonContainer.appendChild(removeBtn);
		
		imageContainer.appendChild(img);
		imageContainer.appendChild(buttonContainer);
		this.imageBuffer.appendChild(imageContainer);
	}

	removeImageFromBuffer(imageId) {
		this.pendingImages = this.pendingImages.filter(img => img.id !== imageId);
		
		const element = this.imageBuffer.querySelector(`[data-image-id="${imageId}"]`);
		if (element) {
		  element.remove();
		}
		
		if (this.pendingImages.length === 0) {
		  this.imageBuffer.style.display = 'none';
		}
	}



	createChatInterface(initialResponse, capturedImage, systemPrompt) {
		const chatContainer = document.createElement('div');
		chatContainer.className = 'chat-container';
		
		const messagesContainer = document.createElement('div');
		messagesContainer.className = 'chat-messages';
		this.messagesContainer = messagesContainer;
		
		if (capturedImage && systemPrompt) {
		  this.addImageMessageToChat('user', capturedImage, systemPrompt);
		}
		
		if (initialResponse.text) {
		  this.addMessageToChat('assistant', initialResponse.text);
		}
		
		const inputContainer = document.createElement('div');
		inputContainer.className = 'chat-input-container';
		
		const imageBuffer = document.createElement('div');
		imageBuffer.className = 'image-buffer';
		imageBuffer.style.cssText = `
		  display: none !important;
		  padding: 10px !important;
		  background: #f8f9fa !important;
		  border-bottom: 1px solid #e9ecef !important;
		  gap: 10px !important;
		  flex-wrap: wrap !important;
		`;
		this.imageBuffer = imageBuffer;
		this.pendingImages = [];
		
		const inputForm = document.createElement('form');
		inputForm.className = 'chat-input-form';
		
		const textarea = document.createElement('textarea');
		textarea.className = 'chat-input';
		textarea.placeholder = 'Ask about the image or request changes...';
		this.chatInputElement = textarea;
		
		textarea.addEventListener('paste', (e) => {
		  console.log('[ScreenshotOCR] Paste event triggered');
		  this.handlePaste(e);
      e.preventDefault()
      e.stopPropagation()
		});

		this.globalKeydownHandler = (e) => {
				const isTextareaOrParent = e.target === textarea || 
				                           e.target.id === 'screenshot-ocr-result-host' ||
				                           e.target.contains(textarea) ||
				                           textarea.contains(e.target);

				if (isTextareaOrParent) {
				    
				    if (e.key === ' ' || e.code === 'Space') {
				        e.preventDefault();
				        e.stopPropagation();
				        e.stopImmediatePropagation();
				        const start = textarea.selectionStart;
				        const end = textarea.selectionEnd;
				        const value = textarea.value;
				        textarea.value = value.substring(0, start) + ' ' + value.substring(end);
				        textarea.selectionStart = textarea.selectionEnd = start + 1;
				        textarea.dispatchEvent(new Event('input', { bubbles: true }));
				        
				        return false;
				    }

				    if (e.key === 'Enter') {
				        if (!e.shiftKey) {
				            e.preventDefault();
				            e.stopPropagation();
				            e.stopImmediatePropagation();
				            this.sendChatMessage();
				            return false;
				        } else {}
				    }

				    e.stopImmediatePropagation();
				    e.stopPropagation();
				}
		};

		this.textareaKeydownHandler = (e) => {
				if (e.key === ' ' || e.code === 'Space') {
				    e.preventDefault();
				    e.stopPropagation();
				    e.stopImmediatePropagation();
				    
				    const start = textarea.selectionStart;
				    const end = textarea.selectionEnd;
				    const value = textarea.value;
				    textarea.value = value.substring(0, start) + ' ' + value.substring(end);
				    textarea.selectionStart = textarea.selectionEnd = start + 1;
				    textarea.dispatchEvent(new Event('input', { bubbles: true }));
				    
				    return false;
				}
				
				if (e.key === 'Enter' && !e.shiftKey) {
				    e.preventDefault();
				    e.stopPropagation();
				    e.stopImmediatePropagation();
				    this.sendChatMessage();
				    return false;
				}
		};

		textarea.setAttribute('tabindex', '0');
		const parentDiv = document.getElementById('screenshot-ocr-result-host');
		if (parentDiv) {
				parentDiv.setAttribute('tabindex', '-1');
		}

		const focusTextarea = () => {
				textarea.focus();
		};

		textarea.addEventListener('click', focusTextarea);
		if (parentDiv) {
				parentDiv.addEventListener('click', focusTextarea);
		}

		document.addEventListener('keydown', this.globalKeydownHandler, true);
		textarea.addEventListener('keydown', this.textareaKeydownHandler, true);

		['keyup', 'keypress'].forEach(eventType => {
				document.addEventListener(eventType, (e) => {
				    const isTextareaOrParent = e.target === textarea || 
				                               e.target.id === 'screenshot-ocr-result-host';
				    if (isTextareaOrParent && (e.key === ' ' || e.code === 'Space')) {
				        e.preventDefault();
				        e.stopPropagation();
				        e.stopImmediatePropagation();
				        return false;
				    }
				}, true);
		});

		const sendButton = document.createElement('button');
		sendButton.className = 'send-button';
		sendButton.innerHTML = `<img class="buttonimages" src='${this.btnimgs.send}' alt='➤'>`;
		sendButton.type = 'submit';
		this.sendButton = sendButton;
		
		inputForm.addEventListener('submit', (e) => {
		  e.preventDefault();
		  e.stopPropagation();
		  this.sendChatMessage();
		});

		inputForm.appendChild(textarea);
		inputForm.appendChild(sendButton);
		inputContainer.appendChild(imageBuffer);
		inputContainer.appendChild(inputForm);
		
		chatContainer.appendChild(messagesContainer);
		chatContainer.appendChild(inputContainer);
		
		this.resultBox.appendChild(chatContainer);
	}

  startStreamingResponse() {
    this.currentStreamingMessage = this.addMessageToChat('assistant', '');
    this.streamingBubble = this.currentStreamingMessage.querySelector('.message-bubble');
  }

  appendStreamingChunk(content) {
    if (this.streamingBubble) {
      this.streamingBubble.innerHTML = this.streamingBubble.innerHTML + content;
      this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
    }
  }

  endStreamingResponse() {
    this.streamingBubble.innerHTML = this.wrap(this.streamingBubble.innerHTML)
    this.currentStreamingMessage = null;
    this.streamingBubble = null;
  }

  addImageMessageToChat(role, imageUrl, text) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-message ${role}`;
  
    const bubble = document.createElement('div');
    bubble.className = `message-bubble ${role}`;
	  bubble.style.position = 'relative';
  
    const img = document.createElement('img');
    img.src = imageUrl;
    img.style.cssText = `
      max-width: 200px !important;
      max-height: 150px !important;
      border-radius: 8px !important;
      margin-bottom: 8px !important;
      display: block !important;
    `;
  
    const textDiv = document.createElement('div');
    textDiv.style.color = `#333`;
    textDiv.innerHTML = this.wrap(text);
  
    bubble.appendChild(img);
    bubble.appendChild(textDiv);

		if (role === 'user') {
		  const buttonContainer = this.createImageActionButtons(imageUrl);
		  bubble.appendChild(buttonContainer);
		}

    messageDiv.appendChild(bubble);
    this.messagesContainer.appendChild(messageDiv);
  
    this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
  }

  addMessageToChat(role, content) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-message ${role}`;
  
    const bubble = document.createElement('div');
    bubble.className = `message-bubble ${role}`;
    bubble.innerHTML = this.wrap(content);
  
    messageDiv.appendChild(bubble);
    this.messagesContainer.appendChild(messageDiv);
  
    this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
  
    return messageDiv;
  }

	async sendChatMessage() {
		const message = this.chatInputElement.value.trim();
		if (!this.chatInputElement) return;
		if (!message && this.pendingImages.length === 0) return;

		const messageContent = [];
		if (message) {messageContent.push({ type: 'text', text: message })}
		
		const imagesToSend = [...this.pendingImages];
		for (let img of imagesToSend) {
		  messageContent.push({
		    type: 'image_url',
		    image_url: { url: img.dataURL }
		  });
		}
		
		if (imagesToSend.length > 0) {
			if (imagesToSend.length > 0) {
				this.addImageGalleryToChat('user', imagesToSend.map(img => img.dataURL), message || '‌‌ ');
			} else {
				this.addMessageToChat('user', message);
			}
		} else {
		  this.addMessageToChat('user', message);
		}

		this.chatInputElement.value = '';
		this.chatInputElement.style.height = 'auto';
		this.pendingImages = [];
		this.imageBuffer.innerHTML = '';
		this.imageBuffer.style.display = 'none';
		this.sendButton.disabled = true;
		this.sendButton.innerHTML = '...';
		
		try {
		  const response = this.conversationId ? await browser.runtime.sendMessage({
		    action: 'sendChatMessage',
		    message: messageContent,
		    conversationId: this.conversationId
		  }) : await browser.runtime.sendMessage({
		    action: 'startChat',
		    systemPrompt: messageContent,
		    image: ''
		  });
		  
		  if (response && response.text) {
		    this.addMessageToChat('assistant', this.wrap(response.text));
		  } else if (response && response.error) {
		    this.addMessageToChat('assistant', `Error: ${response.error}`);
		  }
		  
		} catch (error) {this.addMessageToChat('assistant', `Error: ${error.message}`)} finally {
		  this.sendButton.disabled = false;
		  this.sendButton.innerHTML = `<img class="buttonimages" src='${this.btnimgs.send}' alt='➤'>`;
		  this.chatInputElement.focus();
		}
	}


	addImageGalleryToChat(role, imageUrls, text) {
		const messageDiv = document.createElement('div');
		messageDiv.className = `chat-message ${role}`;
		
		const bubble = document.createElement('div');
		bubble.className = `message-bubble ${role}`;

		const gallery = document.createElement('div');
		gallery.style.cssText = `
		  display: grid !important;
		  grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)) !important;
		  gap: 8px !important;
		  margin-bottom: ${text ? '8px' : '0'} !important;
		`;

		for (let url of imageUrls) {
		  const img = document.createElement('img');
		  img.src = url;
		  img.style.cssText = `
		    width: 100% !important;
		    max-width: 300px !important;
		    max-height: 299px !important;
		    border-radius: 8px !important;
		    object-fit: cover !important;
		    display: block !important;
		  `;
		  gallery.appendChild(img);
		}
		
		bubble.appendChild(gallery);

		if (text) {
		  const textDiv = document.createElement('div');
		  textDiv.innerHTML = text;
		  bubble.appendChild(textDiv);

		if (role === 'user' && imageUrls.length > 0) {
		  const buttonContainer = this.createImageActionButtons(imageUrls[0]);
		  bubble.appendChild(buttonContainer);
		}
		
		messageDiv.appendChild(bubble);
		this.messagesContainer.appendChild(messageDiv);
		this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
		}
		
		messageDiv.appendChild(bubble);
		this.messagesContainer.appendChild(messageDiv);
		this.messagesContainer.scrollTop = this.messagesContainer.scrollHeight;
	}

	createImageActionButtons(imageUrl) {
		const buttonContainer = document.createElement('div');
		buttonContainer.style.cssText = `
		  display: flex !important;
		  gap: 6px !important;
		  margin-top: 8px !important;
		  justify-content: flex-end !important;
		`;
		
		const copyBtn = document.createElement('button');
		copyBtn.innerHTML = `<img src="${this.btnimgs.copy}" style="width: 14px; height: 14px;" />`;
		copyBtn.className = 'image-action-btn';
		copyBtn.title = 'Copy image';
		copyBtn.onclick = (e) => {
		  e.stopPropagation();
		  this.copyImageToClipboard(imageUrl);
		};
		
		const downloadBtn = document.createElement('button');
		downloadBtn.innerHTML = `<img src="${this.btnimgs.download}" style="width: 14px; height: 14px;" />`;
		downloadBtn.className = 'image-action-btn';
		downloadBtn.title = 'Download image';
		downloadBtn.onclick = (e) => {
		  e.stopPropagation();
		  this.downloadImage(imageUrl);
		};
		
		buttonContainer.appendChild(copyBtn);
		buttonContainer.appendChild(downloadBtn);
		
		return buttonContainer;
	}

  copyImageToClipboard(imageDataURL) {
    fetch(imageDataURL)
      .then(res => res.blob())
      .then(blob => {
        const item = new ClipboardItem({ 'image/png': blob });
        navigator.clipboard.write([item]).then(() => {
        }).catch(err => {});
      })
      .catch(err => {});
  }

  downloadImage(imageDataURL) {
    const link = document.createElement('a');
    link.download = `screenshot-ocr-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.png`;
    link.href = imageDataURL;
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  closeResult() {
		this.stopBackgroundKeepalive();
		window.removeEventListener('keydown', this.globalKeydownHandler, true);
    if (this.resultBox) {
      this.resultBox.remove();
      this.resultBox = null;
    }
    if (this.shadowHost) {
      this.shadowHost.remove();
      this.shadowHost = null;
    }
		this.conversationId = null;
		this.messageBoxVisible = false;
    this.cleanup()
  }

	toggleCollapse() {
		this.resultBox.classList.toggle('collapsed');
		const collapseBtn = this.resultBox.querySelector('.collapse-button');
		if (this.resultBox.classList.contains('collapsed')) {
		  collapseBtn.innerHTML = `<img class="buttonimages" src='${this.btnimgs.expand}' alt='+'>`;
		  collapseBtn.title = 'Expand';
      this.header1.style.setProperty('display', 'none', 'important');
      
		} else {
		  collapseBtn.innerHTML = `<img class="buttonimages" src='${this.btnimgs.collapse}' alt='−'>`;
		  collapseBtn.title = 'Collapse';
      this.header1.style.setProperty('display', '', 'important');
		}
	}

  async loadimgs() {
    const btnimgs = {};
    for (let i of ['download.png', 'copy.png', 'new.png', 'expand.png', 'collapse.png', 'send.png', 'close.png']) {
      const response = await browser.runtime.sendMessage({ action: 'loadIcons', imagePath: i })
      if (response) {
        btnimgs[String(i.slice(0, -4))] = response
      }
    }
    this.btnimgs = btnimgs;
  }
	upcase(str) {
		return String(str).charAt(0).toUpperCase() + String(str).slice(1);
	}

	getZoomLevel() {
		const zoom = Math.round(window.devicePixelRatio*10)/10;
		return zoom;
	}

	getDeviceSize() {
		return window.devicePixelRatio;
	}


	wrap(text) {
		  text = text.replace(/\^([^\^]+)\^/g, '<sup style="vertical-align: super !important; font-size: smaller !important; color: #333 !important;">$1</sup>');
		  // Subscript: ~text~
		  text = text.replace(/~([^~]+)~/g, '<sub style="vertical-align: sub !important; font-size: smaller !important; color: #333 !important;">$1</sub>');
		  // Strikethrough: ~~text~~
		  text = text.replace(/~~(.*?)~~/g, '<span style="text-decoration: line-through !important; color: #333 !important;">$1</span>');
		  // Bold and italic: ***text***
		  text = text.replace(/\*\*\*(.*?)\*\*\*/g, '<span style="font-weight: bold !important; font-style: italic !important; color: #333 !important;">$1</span>');
		  // Bold: **text**
		  text = text.replace(/\*\*(.*?)\*\*/g, '<span style="font-weight: bold !important; color: #333 !important;">$1</span>');
		  // Italic: *text*
		  text = text.replace(/\*(.*?)\*/g, '<span style="font-style: italic !important; color: #333 !important;">$1</span>');
		  // Links: [text](url)
		  text = text.replace(/\[(.*?)\]\((.*?)\)/g, '<a href="$2" style="color: blue !important; text-decoration: underline !important; cursor: pointer !important;">$1</a>');
		return text;
	}

	startBackgroundKeepalive() {
		if (this.backgroundKeepaliveInterval) {
		  clearInterval(this.backgroundKeepaliveInterval);
		}
		
		this.backgroundKeepaliveInterval = setInterval(async () => {
		  try {
		    await browser.runtime.sendMessage({ action: 'ping' });
		  } catch (error) {}
		}, 20000);
		
	}

	stopBackgroundKeepalive() {
		if (this.backgroundKeepaliveInterval) {
		  clearInterval(this.backgroundKeepaliveInterval);
		  this.backgroundKeepaliveInterval = null;
		}
	}

  cleanup(mini=false) {
    if (!mini) {this.stopBackgroundKeepalive();}
    if (this.selectionBox) {
      this.selectionBox.remove();
      this.selectionBox = null;
    }
    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
    if (!mini) {if (this.shadowHost) {
      this.shadowHost.remove();
      this.shadowHost = null;
      this.resultBox = null;
    }}
    
    this.isSelecting = false;
    this.keyPressed = false;
    this.alreadyOverlay = false;
		if (mini) return
		const allShadowHosts = document.querySelectorAll('#screenshot-ocr-result-host');
		allShadowHosts.forEach(host => {
		  host.remove();
		});
		
		const allOverlays = document.querySelectorAll('[id^="screenshot-ocr-"]');
		allOverlays.forEach(element => {
		  if (element.id.includes('overlay') || element.id.includes('selection')) {
		    element.remove();
		  }
		});
		const chatElements = document.querySelectorAll('.screenshot-ocr-overlay, .screenshot-ocr-selection');
		chatElements.forEach(el => el.remove());
  }
}
let screenshotOCR = null;

function initializeExtension() {
  if (screenshotOCR) {
    restart()
  }
  screenshotOCR = new ScreenshotOCR();
}


browser.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.extensionEnabled) {
    	initializeExtension();
  } else {}
});

if (document.readyState === 'loading') {
	document.addEventListener('DOMContentLoaded', () => {
	  initializeExtension();
	});
} else {
	initializeExtension();
}