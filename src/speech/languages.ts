/** The languages that one can choose for speaking. The one of the phone comes first. Each is written as its own people write it. */
export const LANGUAGES = [
  { code: 'ml-IN', name: 'മലയാളം (Malayalam)' }, { code: 'en-IN', name: 'English (India)' }, { code: 'hi-IN', name: 'हिन्दी (Hindi)' }, { code: 'ta-IN', name: 'தமிழ் (Tamil)' },
  { code: 'kn-IN', name: 'ಕನ್ನಡ (Kannada)' }, { code: 'te-IN', name: 'తెలుగు (Telugu)' }, { code: 'mr-IN', name: 'मराठी (Marathi)' }, { code: 'bn-IN', name: 'বাংলা (Bengali)' }, { code: 'gu-IN', name: 'ગુજરાતી (Gujarati)' },
  { code: 'ar-SA', name: 'العربية (Arabic)' }, { code: 'en-GB', name: 'English (Britain)' }, { code: 'en-US', name: 'English (America)' }, { code: 'de-DE', name: 'Deutsch (German)' }, { code: 'fr-FR', name: 'Français (French)' }, { code: 'es-ES', name: 'Español (Spanish)' },
]
const code = navigator.language || 'en-IN'
const called = () => { try { return new Intl.DisplayNames(['en'], { type: 'language' }).of(code) ?? code } catch { return code } }
export const own = { code, name: `This device: ${called()}` }
