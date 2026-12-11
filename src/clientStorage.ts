import { createEcoBrowserPreferences } from '@eco/browser-preferences';

const preferences = createEcoBrowserPreferences('eco');

export const ECO_STORAGE_KEYS = preferences.storageKeys;
export const readSessionPreference = preferences.readSessionPreference;
export const writeSessionPreference = preferences.writeSessionPreference;
export const setEcoCookie = preferences.setCookie;
export const readEcoCookie = preferences.readCookie;
export const readEcoIntegerCookie = preferences.readIntegerCookie;
