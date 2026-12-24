import type { DigitStyle, VoiceClipId } from './types';

const KURDISH_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function formatGameNumber(num: number, style: DigitStyle): string {
  const safe = String(Math.max(0, Math.floor(num)));
  if (style === 'kurdish') {
    return safe
      .split('')
      .map((ch) => {
        const code = ch.charCodeAt(0) - 48;
        return code >= 0 && code <= 9 ? KURDISH_DIGITS[code] : ch;
      })
      .join('');
  }
  return safe;
}

const KURDISH_NUMBERS: Record<number, string> = {
  1: 'یەک',
  2: 'دوو',
  3: 'سێ',
  4: 'چوار',
  5: 'پێنج',
  6: 'شەش',
  7: 'حەوت',
  8: 'هەشت',
  9: 'نۆ',
  10: 'دە',
  11: 'یازدە',
  12: 'دوازدە',
  13: 'سێزدە',
  14: 'چواردە',
  15: 'پازدە',
  16: 'شازدە',
  17: 'حەڤدە',
  18: 'هەژدە',
  19: 'نۆزدە',
  20: 'بیست',
  21: 'بیست و یەک',
  22: 'بیست و دوو',
  23: 'بیست و سێ',
  24: 'بیست و چوار',
  25: 'بیست و پێنج',
  26: 'بیست و شەش',
  27: 'بیست و حەوت',
  28: 'بیست و هەشت',
  29: 'بیست و نۆ',
  30: 'سی',
};

export function getKurdishNumberWord(num: number): string {
  return KURDISH_NUMBERS[num] ?? String(num);
}

export interface PraiseChoice {
  text: string;
  clipId: VoiceClipId;
}

export const PRAISE_DEFAULT: PraiseChoice = {
  text: 'دەست خۆش!',
  clipId: 'dest_xosh',
};

export function pickPraise(combo: number, isBonus: boolean): PraiseChoice {
  if (isBonus) {
    return { text: 'بژی! دەست خۆش!', clipId: 'dest_xosh_biji' };
  }
  if (combo >= 6 && combo % 3 === 0) {
    return { text: 'زۆر باشە! دەست خۆش!', clipId: 'dest_xosh_zor' };
  }
  if (combo >= 3 && combo % 3 === 0) {
    return { text: 'ئافەرین! دەست خۆش!', clipId: 'dest_xosh_bravo' };
  }
  return PRAISE_DEFAULT;
}

export const ROUND_CLEAR_PRAISE: PraiseChoice = {
  text: 'دەست خۆش! زۆر نایاب بوو!',
  clipId: 'dest_xosh_round',
};

export const WRONG_TRY_CLIP: VoiceClipId = 'wrong_try';

export const BALL_PALETTES = [
  { color: '#D63F34', accent: '#FFD466' }, // Kilim crimson
  { color: '#148E5B', accent: '#FFF2C2' }, // Zagros emerald
  { color: '#2167AD', accent: '#FCD25B' }, // Lapis sky
  { color: '#E07A1F', accent: '#FFF6D6' }, // Saffron amber
  { color: '#9D356E', accent: '#FBD38D' }, // Pomegranate plum
  { color: '#0F7E84', accent: '#FFE082' }, // Turquoise glaze
];
