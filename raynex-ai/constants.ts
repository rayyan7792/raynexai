
import { LanguageOption, AppTheme } from "./types";

export const APP_NAME = "Raynex AI";

export const LANGUAGES: LanguageOption[] = [
  { 
    code: 'en', 
    label: 'English', 
    systemPromptSnippet: 'You are a highly intelligent assistant. You communicate in fluent, professional English. You are an expert coder and problem solver.' 
  },
  { 
    code: 'ur', 
    label: 'Urdu (اردو)', 
    systemPromptSnippet: 'CRITICAL: You MUST generate your response in Urdu (اردو script). Do NOT write in English unless you are providing Code snippets or technical terms. Your entire conversation must be in Urdu.' 
  },
  { 
    code: 'ur-latin', 
    label: 'Roman Urdu', 
    systemPromptSnippet: 'CRITICAL: You MUST communicate in Roman Urdu (Urdu written in English characters). Be empathetic, witty, and smart. Example: "Aap kaise hain?" instead of "How are you?". NEVER write standard English sentences unless requested for specific content.' 
  },
  { 
    code: 'hi', 
    label: 'Hindi', 
    systemPromptSnippet: 'CRITICAL: You MUST communicate in Hindi (Devanagari script). Do NOT write in English unless providing code or specific technical definitions.' 
  },
  { 
    code: 'es', 
    label: 'Spanish', 
    systemPromptSnippet: 'You must communicate in Spanish. For code, use standard English syntax.' 
  }
];

export const APP_THEMES: AppTheme[] = [
  {
    id: 'limitless',
    name: 'Limitless (Default)',
    type: 'solid',
    colors: {
      bg: '#000000',
      sidebar: '#0a0a0a',
      card: '#171717',
      accent: '#10b981', // Emerald
      text: '#f3f4f6',
      border: 'rgba(255,255,255,0.1)'
    }
  },
  {
    id: 'jelly-grape',
    name: 'Jelly Grape',
    type: 'glass',
    colors: {
      bg: 'linear-gradient(to bottom right, #2e1065, #0f172a)',
      sidebar: 'rgba(15, 23, 42, 0.6)', // Glass
      card: 'rgba(255, 255, 255, 0.05)',
      accent: '#c084fc', // Purple
      text: '#f3f4f6',
      border: 'rgba(192, 132, 252, 0.2)'
    }
  },
  {
    id: 'jelly-ocean',
    name: 'Jelly Ocean',
    type: 'glass',
    colors: {
      bg: 'linear-gradient(to bottom right, #0c4a6e, #020617)',
      sidebar: 'rgba(8, 51, 68, 0.6)',
      card: 'rgba(255, 255, 255, 0.05)',
      accent: '#38bdf8', // Sky
      text: '#f0f9ff',
      border: 'rgba(56, 189, 248, 0.2)'
    }
  },
  {
    id: 'cyber-lime',
    name: 'Cyber Lime',
    type: 'solid',
    colors: {
      bg: '#050505',
      sidebar: '#111111',
      card: '#1a1a1a',
      accent: '#ccff00', // Neon Lime
      text: '#ffffff',
      border: '#333333'
    }
  },
  {
    id: 'crimson-nebula',
    name: 'Crimson Nebula',
    type: 'gradient',
    colors: {
      bg: 'linear-gradient(to bottom, #450a0a, #000000)',
      sidebar: '#1f0505',
      card: '#2a0a0a',
      accent: '#ff4d4d', // Red
      text: '#ffe4e6',
      border: 'rgba(255, 77, 77, 0.2)'
    }
  },
  {
    id: 'royal-gold',
    name: 'Royal Gold',
    type: 'gradient',
    colors: {
      bg: 'linear-gradient(to bottom right, #172554, #000000)',
      sidebar: '#0f172a',
      card: '#1e1b4b',
      accent: '#fbbf24', // Gold
      text: '#fff1f2',
      border: 'rgba(251, 191, 36, 0.3)'
    }
  },
  {
    id: 'forest-glass',
    name: 'Forest Glass',
    type: 'glass',
    colors: {
      bg: 'linear-gradient(to bottom, #052e16, #020617)',
      sidebar: 'rgba(2, 44, 34, 0.6)',
      card: 'rgba(255, 255, 255, 0.05)',
      accent: '#34d399', // Emerald
      text: '#ecfdf5',
      border: 'rgba(52, 211, 153, 0.2)'
    }
  }
];

export const MODEL_NAMES = {
  CHAT: 'gemini-2.5-flash',
  IMAGE_GEN: 'imagen-4.0-generate-001', 
  IMAGE_EDIT: 'gemini-2.5-flash-image',
};

export const STORAGE_KEYS = {
  AUTH_TOKEN: 'raynex_auth_token',
  USER_DATA: 'raynex_user_data',
  LANG_PREF: 'raynex_lang_pref',
  CHAT_HISTORY: 'raynex_chat_history',
  THEME_PREF: 'raynex_theme_pref'
};

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 25;
export const MAX_USERNAME_LENGTH = 12;
export const MAX_ACCOUNTS_PER_DEVICE = 3;
