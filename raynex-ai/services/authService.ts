
import { User, LanguageOption } from "../types";
import { STORAGE_KEYS, MAX_USERNAME_LENGTH, MAX_PASSWORD_LENGTH } from "../constants";

// Simulates a delay to mimic network requests
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Internal mock DB helper with Safe Parsing
const getMockUsers = () => {
  try {
    const users = localStorage.getItem('raynex_mock_users_db');
    return users ? JSON.parse(users) : {};
  } catch (e) {
    console.error("Failed to parse mock users DB. Resetting.", e);
    // If DB corrupted, reset it to prevent app crash loops
    localStorage.removeItem('raynex_mock_users_db');
    return {};
  }
};

const saveMockUsers = (users: any) => {
  try {
    localStorage.setItem('raynex_mock_users_db', JSON.stringify(users));
  } catch (e) {
    console.error("Failed to save mock users", e);
  }
};

export const authService = {
  login: async (username: string, password: string): Promise<User> => {
    await delay(800); 
    
    const users = getMockUsers();
    const userRecord = users[username];

    // STRICT CHECK: User must exist in DB
    if (!userRecord) {
      throw new Error("Account does not exist. Please Sign Up.");
    }

    if (userRecord.password !== password) {
      throw new Error("Incorrect password");
    }

    const user: User = {
      username,
      token: `mock_jwt_${Date.now()}_${Math.random().toString(36).substring(7)}`,
      preferredLanguage: localStorage.getItem(STORAGE_KEYS.LANG_PREF) || 'en'
    };

    localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, user.token);
    localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(user));
    
    return user;
  },

  signup: async (username: string, password: string): Promise<User> => {
    await delay(1000);
    
    // USERNAME VALIDATION
    if (username.length < 4) {
      throw new Error("Username must be at least 4 characters long.");
    }
    if (username.length > MAX_USERNAME_LENGTH) {
      throw new Error(`Username cannot exceed ${MAX_USERNAME_LENGTH} characters.`);
    }
    if (/[ @!]/.test(username)) {
      throw new Error("Username cannot contain spaces, '@' or '!'.");
    }

    if (password.length < 12) {
      throw new Error("Password must be at least 12 characters long.");
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      throw new Error(`Password cannot exceed ${MAX_PASSWORD_LENGTH} characters.`);
    }

    const users = getMockUsers();
    if (users[username]) {
      throw new Error("Username already exists. Please choose another.");
    }

    // Save to mock DB
    users[username] = { password };
    saveMockUsers(users);
    
    const user: User = {
      username,
      token: `mock_jwt_${Date.now()}`,
      preferredLanguage: localStorage.getItem(STORAGE_KEYS.LANG_PREF) || 'en'
    };

    localStorage.setItem(STORAGE_KEYS.AUTH_TOKEN, user.token);
    localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(user));

    return user;
  },

  logout: () => {
    localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
    localStorage.removeItem(STORAGE_KEYS.USER_DATA);
  },

  getSession: async (): Promise<User | null> => {
    try {
      const token = localStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
      const userData = localStorage.getItem(STORAGE_KEYS.USER_DATA);

      if (token && userData) {
        try {
            return JSON.parse(userData);
        } catch (e) {
            // Invalid JSON in user data
            console.warn("Corrupted session data found, logging out.");
            localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
            localStorage.removeItem(STORAGE_KEYS.USER_DATA);
            return null;
        }
      }
    } catch(e) {
      localStorage.removeItem(STORAGE_KEYS.AUTH_TOKEN);
      localStorage.removeItem(STORAGE_KEYS.USER_DATA);
    }
    return null;
  },

  setLanguage: (langCode: string) => {
    localStorage.setItem(STORAGE_KEYS.LANG_PREF, langCode);
  },

  getLanguage: (): string | null => {
    return localStorage.getItem(STORAGE_KEYS.LANG_PREF);
  },

  // --- Profile Management ---

  updateProfile: async (currentUsername: string, newUsername: string): Promise<User> => {
    await delay(600);
    
    if (newUsername.length < 4) throw new Error("Username must be at least 4 characters.");
    if (newUsername.length > MAX_USERNAME_LENGTH) throw new Error(`Username cannot exceed ${MAX_USERNAME_LENGTH} characters.`);
    if (/[ @!]/.test(newUsername)) throw new Error("Username cannot contain spaces, '@' or '!'.");

    const users = getMockUsers();
    
    // If username changing, check availability
    if (newUsername !== currentUsername && users[newUsername]) {
      throw new Error("Username already taken");
    }

    // Migrate mock DB data
    if (users[currentUsername]) {
      users[newUsername] = users[currentUsername];
      delete users[currentUsername];
      saveMockUsers(users);
    }

    // Update Session
    const userDataStr = localStorage.getItem(STORAGE_KEYS.USER_DATA);
    let updatedUser: User = userDataStr ? JSON.parse(userDataStr) : { username: newUsername, token: 'valid' };
    updatedUser.username = newUsername;

    localStorage.setItem(STORAGE_KEYS.USER_DATA, JSON.stringify(updatedUser));
    return updatedUser;
  },

  changePassword: async (username: string, oldPass: string, newPass: string) => {
    await delay(800);
    const users = getMockUsers();
    const userRecord = users[username];

    if (!userRecord) {
      throw new Error("User record not found.");
    } else {
      if (userRecord.password !== oldPass) {
        throw new Error("Old password is incorrect");
      }
    }

    if (newPass.length < 12) {
      throw new Error("New password must be at least 12 characters");
    }
    if (newPass.length > MAX_PASSWORD_LENGTH) {
      throw new Error(`New password cannot exceed ${MAX_PASSWORD_LENGTH} characters`);
    }

    // Update
    users[username] = { ...userRecord, password: newPass };
    saveMockUsers(users);
  },

  deleteAccount: async (username: string) => {
    await delay(1000);
    const users = getMockUsers();
    if (users[username]) {
      delete users[username];
      saveMockUsers(users);
    }
    localStorage.clear();
  },

  // --- Backup & Restore ---

  exportAccountData: () => {
    const data = {
      user: localStorage.getItem(STORAGE_KEYS.USER_DATA),
      history: localStorage.getItem(STORAGE_KEYS.CHAT_HISTORY),
      lang: localStorage.getItem(STORAGE_KEYS.LANG_PREF),
      timestamp: Date.now()
    };
    
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `raynex_backup_${new Date().toISOString().split('T')[0]}.raynex`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  importAccountData: async (file: File): Promise<void> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target?.result as string;
                const data = JSON.parse(content);
                
                if (data.user) localStorage.setItem(STORAGE_KEYS.USER_DATA, data.user);
                if (data.history) localStorage.setItem(STORAGE_KEYS.CHAT_HISTORY, data.history);
                if (data.lang) localStorage.setItem(STORAGE_KEYS.LANG_PREF, data.lang);
                
                resolve();
            } catch (err) {
                reject(new Error("Invalid backup file"));
            }
        };
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsText(file);
    });
  }
};