import AsyncStorage from '@react-native-async-storage/async-storage';

// remember=false keeps the session in memory only, so closing the app logs out
let remember = true;
const memory = new Map<string, string>();

export function setRememberSession(value: boolean): void {
  remember = value;
}

export const sessionStorage = {
  async getItem(key: string): Promise<string | null> {
    return memory.get(key) ?? (await AsyncStorage.getItem(key));
  },
  async setItem(key: string, value: string): Promise<void> {
    memory.set(key, value);
    if (remember) await AsyncStorage.setItem(key, value);
    else await AsyncStorage.removeItem(key);
  },
  async removeItem(key: string): Promise<void> {
    memory.delete(key);
    await AsyncStorage.removeItem(key);
  },
};
