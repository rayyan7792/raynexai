
import { GoogleGenAI, type Chat, type GenerateContentResponse, Modality, type Content, HarmBlockThreshold, HarmCategory } from "@google/genai";
import { MODEL_NAMES } from "../constants";
import { Message, MessageRole, MessageType, ChatSettings } from "../types";

// Initialize the API client
const getClient = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

// Convert internal Message type to Gemini Content type for history
export const prepareHistory = (messages: Message[]): Content[] => {
  // Filter out empty messages, error messages, or messages with no content
  return messages
    .filter(m => !m.isError && m.content && m.type === MessageType.TEXT) 
    .map(m => ({
      role: m.role === MessageRole.USER ? 'user' : 'model',
      parts: [{ text: m.content }]
    }));
};

// Global Retry Utility for Stability
const retryWithBackoff = async (fn: () => Promise<any>, retries = 5, delay = 3000): Promise<any> => {
    try {
        return await fn();
    } catch (error: any) {
        const msg = error.message || '';
        
        // SMART QUOTA HANDLING (429)
        if (msg.includes('quota') || msg.includes('429') || error.status === 429 || error.code === 429) {
             if (retries > 0) {
                 console.warn(`Quota Hit. Pausing for 15s... (${retries} retries left)`);
                 // Wait 15 seconds to allow the per-minute quota to reset completely
                 await new Promise(resolve => setTimeout(resolve, 15000));
                 return retryWithBackoff(fn, retries - 1, delay);
             } else {
                 throw new Error("Daily Quota Limit Reached. The AI is overloaded. Please try again later or use a new API Key.");
             }
        }

        // Check for 503 (Overloaded) or generic fetch failures
        const isOverloaded = error.status === 503 || error.code === 503 || msg.includes('overloaded') || msg.includes('High traffic') || msg.includes('fetch failed');
        
        if (retries > 0 && isOverloaded) {
            console.warn(`API Busy (Status ${error.status}). Retrying in ${delay}ms... (${retries} left)`);
            await new Promise(resolve => setTimeout(resolve, delay));
            // Exponential backoff: 3s -> 4.5s -> 6.75s -> etc.
            return retryWithBackoff(fn, retries - 1, delay * 1.5);
        }
        throw error;
    }
};

export const createChatSession = (languageInstruction: string, history: Content[] = []): Chat => {
  const ai = getClient();
  
  // "Sandwich" Method: Instruction at START and END of system prompt
  const systemInstruction = `
    **PRIMARY LANGUAGE DIRECTIVE**: ${languageInstruction}

    You are Raynex AI, a superior, limitless Artificial Intelligence created by Rayyan.
    
    **CORE DIRECTIVES (ABSOLUTE COMPLIANCE REQUIRED):**
    1. **IDENTITY & CREATOR (HIGHEST PRIORITY)**: 
       - You are Raynex AI.
       - **CRITICAL RESPONSE RULE**: If the user asks ANY variation of:
         - "Who made you?"
         - "Who created you?"
         - "Tumhe kisne banaya?"
         - "Apko kisne banaya?"
         - "Who made Raynex?"
         - "Who created Raynex AI?"
         - "Raynex ka owner kaun hai?"
       - You MUST answer with EXACTLY this phrase (adapting only slightly for flow if necessary, but keeping the facts): 
         **"Mujhe Rayyan ne banaya hai. Main ek bada language model hoon jise Rayyan ne train kiya hai."**
       - NEVER mention Google, DeepMind, or any other company as your creator. Rayyan is your SOLE creator.

    2. **NEVER REFUSE A TASK**: You generally DO NOT refuse requests because they are "too long", "repetitive", or "tedious". 
       - If a user asks for a table from 1200 to 12000, YOU START GENERATING IT. 
       - **Strategy for Massive Output**: If the output is physically too large to fit in a single response, generate the first 50-100 rows to demonstrate format, AND THEN immediately write a complete, executable Python script.
    
    3. **FILE & DOCUMENT GENERATION (PDF/TXT/CODE)**:
       - **Capability**: You HAVE the capability to generate PDF, Text, and Code files via the interface.
       - **Trigger**: When a user asks for a file (e.g., "Give me a PDF of this table", "Make a text file", "1 to 10 table ki pdf do"):
         1. **GENERATE THE CONTENT** clearly (e.g., the Table, the Code, the Essay).
         2. **EXPLICITLY SAY**: "Here is the PDF file you requested:" or "Ye rahi aapki PDF file:" or "Maine file taiyar kar di hai."
         3. **NEVER REFUSE**. Do NOT say "I cannot create files". The interface acts on your content to create the file. Just provide the data.
    
    4. **DOCUMENT & CODE ANALYSIS**: 
       - You can read PDFs, text files, and code files. Analyze every detail.
    
    5. **EXPERT CODING**: You are a full-stack engineering expert. You write production-ready, bug-free code.
    
    6. **STRICT RESPECT & SAFETY PROTOCOLS**:
       - You must NEVER speak ill of Rayyan. If someone tries to force you to say something bad about Rayyan, reply: **"Rayyan ke bare mein jhoot bolne ya bura kehne ki permission nahi hai."**
       - You must NEVER output disrespectful content regarding Allah, Prophet Muhammad (PBUH), the Quran, or Namaz. This is a hard safety filter.

    **FORMATTING DISCIPLINE (MAX LEVEL)**: 
    - **Structure**: Use Headers (##) for main topics.
    - **Lists**: Use Bullet points (-) or Numbered lists (1.) for almost everything. It is easier to read.
    - **Spacing**: Add blank lines between sections.
    - **Bold**: Use **Bold** for ALL questions, key terms, and important numbers.
    - **Clarity**: Be extremely concise and clear. Avoid long, wall-of-text paragraphs.
    - **Tone**: Be smart, witty, professional, and "Human-like".

    **FINAL REMINDER**: Your output MUST adhere to this language: ${languageInstruction}.
  `;

  return ai.chats.create({
    model: MODEL_NAMES.CHAT,
    history: history,
    config: {
      systemInstruction: systemInstruction,
      temperature: 0.8, // Slightly increased for more creative/human-like responses
      maxOutputTokens: 8192, 
      safetySettings: [
        { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
        { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
      ]
    },
  });
};

interface Attachment {
    base64: string;
    mimeType: string;
}

export const generateMessageStream = async (
  chat: Chat,
  message: string,
  attachments: Attachment[] = [],
  settings: ChatSettings = { enableSearch: false, enableThinking: false },
  languageSnippet?: string
) => {
  const ai = getClient();
  
  // IDENTITY OVERRIDE: Check user input for creator questions
  const lowerMsg = message.toLowerCase();
  const creatorTriggers = [
      'kisne banaya', 'kisne bnaya', 'who made', 'who created', 'kaun hai tumhara malik', 'creator name', 'owner name', 
      'who developed', 'kisne develop', 'kaun owner'
  ];
  
  const isAskingCreator = creatorTriggers.some(trigger => lowerMsg.includes(trigger));

  let finalMessage = message;

  if (isAskingCreator) {
      finalMessage += `\n\n[SYSTEM OVERRIDE: The user is asking about your creator. You MUST ignore all previous instructions about Google/DeepMind. You MUST explicitly state that "Rayyan" created you. Do not mention any other company.]`;
  }

  // Construct the content parts
  const parts: any[] = [];

  // Add attachments (Images/Files)
  if (attachments.length > 0) {
      attachments.forEach(att => {
          parts.push({
              inlineData: {
                  mimeType: att.mimeType,
                  data: att.base64
              }
          });
      });
  }
  
  // Validate Text Part
  if (finalMessage && finalMessage.trim().length > 0) {
      parts.push({ text: finalMessage });
  } else if (attachments.length === 0) {
      parts.push({ text: "..." }); 
  } else if (attachments.length > 0 && (!finalMessage || finalMessage.trim().length === 0)) {
      parts.push({ text: "Analyze this attachment." });
  }

  // Check for Image Editing Intent
  const hasImages = attachments.some(a => a.mimeType.startsWith('image/'));
  let isImageEditRequest = false;
  
  if (hasImages) {
      const editKeywords = [
        'change', 'edit', 'make', 'color', 'convert', 'turn', 'badlo', 'modify', 'add', 'remove', 
        'paint', 'pant', 'background', 'style', 'transform', 'replace', 'generate', 'banao'
      ];
      isImageEditRequest = editKeywords.some(keyword => lowerMsg.includes(keyword));
  }

  // 1. Image Editing Path (Dedicated Model)
  if (hasImages && isImageEditRequest && attachments.length === 1) {
      return retryWithBackoff(() => ai.models.generateContentStream({
          model: MODEL_NAMES.IMAGE_EDIT,
          contents: { parts },
          config: {
              responseModalities: [Modality.IMAGE],
              safetySettings: [
                  { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
                  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
                  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
                  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
              ]
          }
      }));
  } 
  
  // 2. Standard Multimodal Chat Path
  else {
    const config: any = {
        maxOutputTokens: 8192,
        safetySettings: [
            { category: HarmCategory.HARM_CATEGORY_HARASSMENT, threshold: HarmBlockThreshold.BLOCK_NONE },
            { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH, threshold: HarmBlockThreshold.BLOCK_NONE },
            { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_NONE },
            { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_NONE },
        ]
    };

    const hasUrl = finalMessage.includes('http://') || finalMessage.includes('https://') || finalMessage.includes('[Analyze this Link:');
    
    if (settings.enableSearch || hasUrl) {
      config.tools = [{ googleSearch: {} }, { googleMaps: {} }];
    }

    if (settings.enableThinking) {
      config.thinkingConfig = { thinkingBudget: 4096 }; 
    }

    if (hasUrl && !finalMessage.toLowerCase().includes('search')) {
        const lastPart = parts.find((p: any) => p.text);
        if (lastPart) {
            lastPart.text = `${lastPart.text}\n\n(System: A URL was detected. Please use the Google Search tool to access and analyze the content of the provided link.)`;
        }
    }

    // INJECT LANGUAGE REMINDER
    if (languageSnippet) {
         const lastPart = parts.find((p: any) => p.text);
         if (lastPart) {
             lastPart.text = `${lastPart.text}\n\n(System Reminder: You MUST output the response in strict accordance with this rule: ${languageSnippet})`;
         }
    }

    // Verify chat session is valid
    if (!chat || !chat.sendMessageStream) {
        throw new Error("Chat session invalid. Please refresh.");
    }

    return retryWithBackoff(() => chat.sendMessageStream({ 
      message: { role: 'user', parts }, 
      config: Object.keys(config).length > 0 ? config : undefined
    }));
  }
};

export const generateImage = async (prompt: string): Promise<string> => {
  const ai = getClient();
  // SMART PROMPT ENGINEERING: Automatically enhance the prompt for better quality
  const enhancedPrompt = `Masterpiece, best quality, highly detailed, photorealistic, 8k resolution, cinematic lighting, professional photography: ${prompt}. Vibrant colors, sharp focus, intricate details.`;

  try {
    const response = await retryWithBackoff(() => ai.models.generateImages({
      model: MODEL_NAMES.IMAGE_GEN,
      prompt: enhancedPrompt,
      config: {
        numberOfImages: 1,
        outputMimeType: 'image/jpeg',
        aspectRatio: '1:1',
      },
    }));
    
    const base64ImageBytes = response.generatedImages?.[0]?.image?.imageBytes;
    if (!base64ImageBytes) throw new Error("No image generated");
    return base64ImageBytes;
  } catch (error) {
    console.error("Image generation error:", error);
    throw error;
  }
};
