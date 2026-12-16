const VOICE_STORAGE_KEY = 'sas_rfid_voice_enabled';

let cachedIndonesianVoice: SpeechSynthesisVoice | null = null;
let voicesInitialized = false;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let pendingTimer: number | null = null;

function pickIndonesianVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const idVoices = voices.filter((v) => {
    const lang = (v.lang || '').toLowerCase();
    const name = (v.name || '').toLowerCase();
    return lang === 'id-id' || lang === 'id_id' || lang.startsWith('id') || name.includes('indonesia');
  });

  if (idVoices.length === 0) return null;

  const preferredKeywords = ['google', 'gadis', 'damayanti', 'ardi', 'natural', 'online', 'neural'];
  for (const kw of preferredKeywords) {
    const match = idVoices.find((v) => v.name.toLowerCase().includes(kw));
    if (match) return match;
  }

  return idVoices[0];
}

function ensureVoicesListener(): void {
  if (voicesInitialized || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  voicesInitialized = true;
  cachedIndonesianVoice = pickIndonesianVoice();
  window.speechSynthesis.addEventListener?.('voiceschanged', () => {
    cachedIndonesianVoice = pickIndonesianVoice();
  });
}

export function getVoiceEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(VOICE_STORAGE_KEY);
    return saved === null ? true : saved === 'true';
  } catch {
    return true;
  }
}

export function setVoiceEnabledStorage(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(VOICE_STORAGE_KEY, String(enabled));
  } catch {
    // Ignore storage restriction
  }
}

export function formatSpeechText(rawText: string): string {
  return rawText
    .replace(/\b(\d{2}):(\d{2}):\d{2}\s*WIB\b/gi, 'pukul $1 lewat $2')
    .replace(/\b(\d{2}):(\d{2})\s*WIB\b/gi, 'pukul $1 lewat $2')
    .replace(/\bRFID-SMAN1M-/gi, 'R F I D ')
    .replace(/[·|—•]/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stopHumanVoice(): void {
  if (pendingTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore synthesis cancel error
    }
  }
  activeUtterance = null;
}

export function speakHumanVoice(
  text: string,
  options?: { force?: boolean; delayMs?: number; rate?: number; pitch?: number }
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  if (!options?.force && !getVoiceEnabled()) return;

  const cleaned = formatSpeechText(text);
  if (!cleaned) return;

  ensureVoicesListener();

  if (pendingTimer !== null) {
    window.clearTimeout(pendingTimer);
    pendingTimer = null;
  }

  try {
    window.speechSynthesis.cancel();
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  } catch {
    // Ignore synthesis cancel/resume restriction
  }

  const delay = options?.delayMs ?? 30;
  pendingTimer = window.setTimeout(() => {
    pendingTimer = null;
    try {
      const utterance = new SpeechSynthesisUtterance(cleaned);
      const voice = cachedIndonesianVoice || pickIndonesianVoice();
      if (voice) {
        cachedIndonesianVoice = voice;
        utterance.voice = voice;
        utterance.lang = voice.lang || 'id-ID';
      } else {
        utterance.lang = 'id-ID';
      }
      utterance.rate = options?.rate ?? 1.02;
      utterance.pitch = options?.pitch ?? 1.04;
      utterance.volume = 1;
      utterance.onend = () => {
        if (activeUtterance === utterance) {
          activeUtterance = null;
        }
      };
      utterance.onerror = () => {
        if (activeUtterance === utterance) {
          activeUtterance = null;
        }
      };
      activeUtterance = utterance;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Ignore speech synthesis restriction
    }
  }, delay);
}
