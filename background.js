browser.runtime.onMessage.addListener(async (request, sender) => {
  
  switch (request.action) {
		case 'ping':
			return { success: true, timestamp: Date.now() };
    case 'captureTab':
      try {
        const result = await captureAndCropToRect(sender.tab.id, request.rect);
        return result;
      } catch (error) {
        throw error;
      }
      
    case 'startChat':
      return handleStartChat(request.image, request.systemPrompt);
      
    case 'sendChatMessage':
      return handleChatMessage(request.message, request.conversationId, sender);

		case 'clearConversation':
      const conversationId = request.conversationId;
				
			if (conversationId && activeConversations.has(conversationId)) {
				activeConversations.delete(conversationId);
				return { success: true };
			}
				
		  return { success: false, error: 'Conversation not found' };

    case 'permissionGranted':
      const granted = await browser.permissions.request({
        origins: ["<all_urls>"]
      });
      await browser.runtime.reload();
		case 'fetchModels':
      const models = await fetchVisionModels(request.provider)
      return models;
    case 'loadIcons':
      const imageUrl = browser.runtime.getURL(request.imagePath);
  
      try {
        const response = await fetch(imageUrl);
        const blob = await response.blob();
    
        const dataUrl = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(reader.result);
          reader.onerror = () => reject(new Error('FileReader failed'));
          reader.readAsDataURL(blob);
        });
    
        return dataUrl;
      } catch (error) {return error.message}

      return imageUrl;


    default:
      console.warn('Unknown action:', request.action);
      return { error: 'Unknown action' };
  }
});


async function captureAndAutoCrop(tabId) {
  const tab = await browser.tabs.get(tabId);
    
  if (!tab.url.startsWith('about:') && !tab.url.startsWith('file:') && !tab.url.startsWith('moz-extension:')) {
    const hasPermission = await browser.permissions.contains({
      origins: ["<all_urls>"]
    });
      
    if (!hasPermission) {
      return { error: 'Missing permission for screen capture. Please click the extension icon to grant permission.' };
    }
  }

  const dataUrl = await browser.tabs.captureVisibleTab(tab.windowId, { format: 'png' });

  const img = await new Promise(resolve => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.src = dataUrl;
  });
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = img.width;
  canvas.height = img.height;
  ctx.drawImage(img, 0, 0);

  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  const sampleSize = Math.min(10, canvas.width, canvas.height);
  let totalR = 0, totalG = 0, totalB = 0, totalA = 0, count = 0;
  for (let dy = 0; dy < sampleSize; dy++) {
    for (let dx = 0; dx < sampleSize; dx++) {
      const x = canvas.width - 1 - dx;
      const y = canvas.height - 1 - dy;
      const index = (y * canvas.width + x) * 4;
      totalR += data[index];
      totalG += data[index + 1];
      totalB += data[index + 2];
      totalA += data[index + 3];
      count++;
    }
  }
  const greyR = totalR / count;
  const greyG = totalG / count;
  const greyB = totalB / count;
  const greyA = totalA / count;

  let varR = 0, varG = 0, varB = 0;
  for (let dy = 0; dy < sampleSize; dy++) {
    for (let dx = 0; dx < sampleSize; dx++) {
      const x = canvas.width - 1 - dx;
      const y = canvas.height - 1 - dy;
      const index = (y * canvas.width + x) * 4;
      varR += Math.pow(data[index] - greyR, 2);
      varG += Math.pow(data[index + 1] - greyG, 2);
      varB += Math.pow(data[index + 2] - greyB, 2);
    }
  }
  const avgVar = Math.sqrt((varR + varG + varB) / (3 * count));
  const isUniformGrey = avgVar < 10;

  const TOLERANCE = 15;
  const isGrey = (x, y) => {
    if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return true;
    const index = (y * canvas.width + x) * 4;
    const r = data[index], g = data[index + 1], b = data[index + 2], a = data[index + 3];
    const colorMatch = Math.abs(r - greyR) < TOLERANCE &&
                       Math.abs(g - greyG) < TOLERANCE &&
                       Math.abs(b - greyB) < TOLERANCE;
    const alphaOpaque = a > 200;
    return colorMatch && alphaOpaque && isUniformGrey;
  };

  let minX = canvas.width, maxX = 0;
  let minY = canvas.height, maxY = 0;

  for (let y = 0; y < canvas.height; ++y) {
    let rowHasContent = false;
    for (let x = 0; x < canvas.width; ++x) {
      if (!isGrey(x, y)) {
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        rowHasContent = true;
        break;
      }
    }
    if (rowHasContent) {
      minY = Math.min(minY, y);
    }
  }

  for (let y = canvas.height - 1; y >= 0; --y) {
    let rowHasContent = false;
    for (let x = canvas.width - 1; x >= 0; --x) {
      if (!isGrey(x, y)) {
        maxX = Math.max(maxX, x);
        rowHasContent = true;
        break;
      }
    }
    if (rowHasContent) {
      maxY = Math.max(maxY, y);
      break;
    }
  }


  const contentWidth = maxX - minX + 1;
  const contentHeight = maxY - minY + 1;
  const areaRatio = (contentWidth * contentHeight) / (canvas.width * canvas.height);
  const skipCrop = (minX > maxX || minY > maxY) || areaRatio < 0.6 || !isUniformGrey;

  if (skipCrop) {
    return { cropCanvas: canvas, bounds: { minX: 0, minY: 0, width: canvas.width, height: canvas.height } };
  }

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = contentWidth;
  cropCanvas.height = contentHeight;
  const cropCtx = cropCanvas.getContext('2d');
  cropCtx.drawImage(canvas, minX, minY, contentWidth, contentHeight, 0, 0, contentWidth, contentHeight);
  return {cropCanvas: cropCanvas, bounds: { minX, minY, width: contentWidth, height: contentHeight } };
}


async function captureAndCropToRect(tabId, rect) {
  const data = await captureAndAutoCrop(tabId);
  const cropCanvas = data.cropCanvas
  const bounds = data.bounds
  const { minX, minY, width: contentWidth, height: contentHeight } = bounds
  const contentCtx = cropCanvas.getContext('2d');
  let mappedX = rect.x - minX;
  let mappedY = rect.y - minY;
  let mappedWidth = rect.width;
  let mappedHeight = rect.height;

  mappedX = Math.max(0, mappedX);
  mappedY = Math.max(0, mappedY);
  mappedWidth = Math.min(mappedWidth, contentWidth - mappedX);
  mappedHeight = Math.min(mappedHeight, contentHeight - mappedY);

  if (mappedWidth <= 0 || mappedHeight <= 0) {
    return {error: 'Oops! This are doesnt exist'}
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = mappedWidth;
  finalCanvas.height = mappedHeight;
  const finalCtx = finalCanvas.getContext('2d');
  finalCtx.drawImage(cropCanvas, mappedX, mappedY, mappedWidth, mappedHeight, 0, 0, mappedWidth, mappedHeight);

  return {dataURL: finalCanvas.toDataURL('image/png')};
}


const activeConversations = new Map();

async function handleStartChat(imageDataURL, systemPrompt) {
  try {
    const config = await browser.storage.local.get(['apiKey', 'selectedModel', 'apiProvider']);
    const API_KEY = config.apiKey || '';
    const model = config.selectedModel || 'meta-llama/llama-4-maverick-17b-128e-instruct';
    const apiProvider = config.apiProvider || 'groq';
    
    if (!API_KEY || API_KEY.trim() === '') {
      return { 
        error: `Please configure your ${apiProvider} API key in the extension popup.`,
        text: 'API key not configured' 
      };
    }
    

    const conversationId = 'conv_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    

    const hasImage = imageDataURL && imageDataURL.trim() !== '';
    

    let messageContent;
    if (hasImage) {
      messageContent = [
        {
          type: 'text',
          text: systemPrompt || 'Extract all text from this image.'
        },
        {
          type: 'image_url',
          image_url: {
            url: imageDataURL
          }
        }
      ];
    } else {
      messageContent = systemPrompt || 'Hello! How can I help you today?';
    }
    
    const requestBody = {
      model: model,
      messages: [
        {
          role: 'user',
          content: messageContent
        }
      ],
      temperature: 0.3,
      stream: true
    };
    
    const apiEndpoint = apiProvider === 'openrouter' 
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.groq.com/openai/v1/chat/completions';
    
    const response = await fetch(apiEndpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    
    if (!response.ok) {
      const errorData = await response.json();
      const errorMessage = errorData.error?.message || 'Unknown API error';
      throw new Error(errorMessage);
    }
    
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullResponse = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n').filter(line => line.trim().startsWith('data:'));
      
      for (const line of lines) {
        if (line.includes('[DONE]')) continue;
        
        try {
          const data = JSON.parse(line.replace('data: ', ''));
          const content = data.choices?.[0]?.delta?.content || '';
          
          if (content) {
            fullResponse += content;
          }
        } catch (e) {}
      }
    }
    
    const assistantMessage = fullResponse || 'No response from AI';
    
    const userMessage = {
      role: 'user',
      content: messageContent
    };
    
    activeConversations.set(conversationId, {
      messages: [
        userMessage,
        {
          role: 'assistant',
          content: assistantMessage
        }
      ],
      image: hasImage ? imageDataURL : null,
      hasImage: hasImage,
      created: Date.now()
    });
    
    return { 
      success: true, 
      text: assistantMessage.trim(),
      conversationId: conversationId
    };
    
  } catch (error) {
    const apiProvider = (await browser.storage.local.get('apiProvider')).apiProvider || 'groq';
    let errorMessage = error.message;
    if (error.message.includes('401')) {
      errorMessage = `Invalid API key. Please check your ${apiProvider} API key configuration in the extension popup.`;
    } else if (error.message.includes('429')) {
      errorMessage = 'API rate limit exceeded. Please try again later.';
    } else if (error.message.includes('Failed to fetch')) {
      errorMessage = 'Network error. Please check your internet connection.';
    }
    
    return { 
      text: `Chat failed: ${errorMessage}`,
      error: errorMessage 
    };
  }
}

async function handleChatMessage(message, conversationId, sender) {
  try {
    const conversation = activeConversations.get(conversationId);
    if (!conversation) {
      return {
        error: 'Conversation not found',
        text: 'This conversation has expired or was not found.'
      };
    }
    
    const config = await browser.storage.local.get(['apiKey', 'selectedModel', 'apiProvider']);
    const API_KEY = config.apiKey || '';
    const model = config.selectedModel || 'meta-llama/llama-4-maverick-17b-128e-instruct';
    const apiProvider = config.apiProvider || 'groq';
    
    conversation.messages.push({
      role: 'user',
      content: message
    });
    
    const requestBody = {
      model: model,
      messages: conversation.messages,
      temperature: 0.3,
      stream: true 
    };

    const apiEndpoint = apiProvider === 'openrouter' 
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : 'https://api.groq.com/openai/v1/chat/completions';
    const response = await fetch(apiEndpoint, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(requestBody)
    });
    
    if (!response.ok) {
      const errorData = await response.json();
      const errorMessage = errorData.error?.message || 'Unknown API error';
      throw new Error(errorMessage);
    }
    
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let fullResponse = '';

    browser.tabs.sendMessage(sender.tab.id, {
      action: 'streamStart',
      conversationId: conversationId
    });
    
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
  
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n').filter(line => line.trim().startsWith('data:'));
  
      for (const line of lines) {
        if (line.includes('[DONE]')) continue;
    
        try {
          const data = JSON.parse(line.replace('data: ', ''));
          const content = data.choices?.[0]?.delta?.content || '';
      
          if (content) {
            fullResponse += content;
        
            browser.tabs.sendMessage(sender.tab.id, {
              action: 'streamChunk',
              content: content,
              conversationId: conversationId
            });
          }
        } catch (e) {}
      }
    }

    browser.tabs.sendMessage(sender.tab.id, {
      action: 'streamEnd',
      conversationId: conversationId
    });
    
  } catch (error) {
    
    const apiProvider = (await browser.storage.local.get('apiProvider')).apiProvider || 'groq';
    let errorMessage = error.message;
    if (error.message.includes('401')) {
      errorMessage = `Invalid API key. Please check your ${apiProvider} configuration.`;
    } else if (error.message.includes('429')) {
      errorMessage = 'API rate limit exceeded. Please try again later.';
    }
    
    return { 
      text: `Error: ${errorMessage}`,
      error: errorMessage 
    };
  }
}

async function fetchVisionModels(provider) {
  try {
    const models = {}
    const config = await browser.storage.local.get(['apiKey', 'apiProvider']);
    const API_KEY = config.apiKey
    if (!provider) {const provider = config.apiProvider};
    
    const apiEndpoint = provider === 'openrouter' 
      ? 'https://openrouter.ai/api/v1/models'
      : 'https://api.groq.com/openai/v1/models';
    
    const response = await fetch(apiEndpoint, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'Content-Type': 'application/json'
      }
    });
    
    const data = await response.json();
    if (provider === 'groq') {
      models[provider] = data.data.map(model => ({
        id: model.id,
        name: model.id,
        contextWindow: model.context_window || 8192
      }));
    } else if (provider === 'openrouter') {
      models[provider] = data.data.filter(model => {
        const id = model.id;
        const description = model.description?.toLowerCase() || '';
        const architecture = model.architecture?.modality || '';
        return ['vision', 'multimodal', 'images'].some(option => id.includes(option)) || 
               ['vision', 'multimodal', 'images'].some(option => description.includes(option)) || 
               ['vision', 'multimodal', 'images'].some(option => architecture.includes(option));
      }).map(model => ({
        id: model.id,
        name: model.id,
        contextWindow: model.context_length || 8192
      }));
    }
    
    if (models[provider].length === 0) {
      models[provider] = [{
        id: '401-model',
        name: 'Enter API key',
        contextWindow: 8192
      }];
    }
    
    provider == 'groq' ? await browser.storage.local.set({ 
      groqmodels: models[provider],
      modelsLastFetched: Date.now()
    }) : await browser.storage.local.set({ 
      openroutermodels: models[provider],
      modelsLastFetched: Date.now()
    })
    return { success: true, models: models[provider] };
    
  } catch (error) {
    
    const fallbackModels = [{
      id: '401-model',
      name: 'API key needed',
      contextWindow: 8192
    }];
    
    provider == 'groq' ? await browser.storage.local.set({ groqmodels: fallbackModels }) : await browser.storage.local.set({ openroutermodels: fallbackModels })
    
    return { success: false, error: error.message, models: fallbackModels };
  }
}

    
setInterval(() => {
  const now = Date.now();
  const maxAge = 24 * 60 * 60 * 1000;
  
  for (let [id, conversation] of activeConversations) {
    if (now - conversation.created > maxAge) {
      activeConversations.delete(id);
    }
  }
}, 5 * 60 * 1000);


browser.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    await browser.storage.local.set({ 
      extensionEnabled: false,
      permissionsGranted: false 
    });
  }  


  if (message.action === 'extensionEnabled') {
    this.permissionGranted = true;
  } else if (message.action === 'extensionDisabled') {
    this.permissionGranted = false;
    this.cleanup();
  }

  const hasPermissions = await browser.permissions.contains({
    origins: ["<all_urls>"]
  });
  
  await browser.storage.local.set({ permissionsGranted: hasPermissions });
  
  browser.action.setTitle({
    title: hasPermissions ? 
      'Screenshot OCR - Ready! Hold Win key to select text' : 
      'Screenshot OCR - Click to grant permissions'
  });
  
  if (details.reason === 'install' && !hasPermissions) {}
});

browser.permissions.onAdded.addListener(async (permissions) => {
  await browser.storage.local.set({ permissionsGranted: true });
  
  browser.action.setTitle({
    title: 'Screenshot OCR - Ready! Hold Win key to select text'
  });
  
  const tabs = await browser.tabs.query({});
  tabs.forEach(tab => {
    browser.tabs.sendMessage(tab.id, { action: 'permissionGranted' }).catch(() => {
    });
  });
});

browser.permissions.onRemoved.addListener(async (permissions) => {
  await browser.storage.local.set({ permissionsGranted: false });
  browser.action.setTitle({
    title: 'Screenshot OCR - Click to grant permissions'
  });
});

function upcase(str) {
	return String(str).charAt(0).toUpperCase() + String(str).slice(1);
}