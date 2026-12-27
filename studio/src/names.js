// Latin diacritics travel with their letter so initials and truncation stay aligned.
const folds = {
  æ: 'ae',
  œ: 'oe',
  ß: 'ss',
  þ: 'th',
  ð: 'd',
  ı: 'i',
  đ: 'd',
  ł: 'l',
  ø: 'o',
  ħ: 'h',
  ŋ: 'n',
  ĸ: 'k',
  ə: 'e',
}
const marks = {
  '\u0300': 'M5 10 L14 1',
  '\u0301': 'M9 1 L19 11',
  '\u0302': 'M3 1 L11 10 L19 1',
  '\u0303': 'M1 3 Q6 10 11 5 Q16 0 21 7',
  '\u0304': 'M2 5 L20 6',
  '\u0306': 'M2 8 Q11 -2 20 9',
  '\u0307': 'M11 3 l1 3',
  '\u0308': 'M5 3 l1 3 M16 3 l1 3',
  '\u030A': 'M11 1 C-1 1 11 16 15 8 Q17 1 11 1',
  '\u030B': 'M4 1 L12 10 M13 1 L21 10',
  '\u030C': 'M3 10 L11 1 L19 10',
  '\u0327': 'M12 0 Q1 -6 15 -7 Q22 -11 4 -14',
  '\u0328': 'M13 0 Q1 -14 17 -10',
  '\u0323': 'M11 -7 l1 -3',
}
export function normalizeName(input) {
  return input.normalize('NFC').trim().replace(/\s+/gu, ' ').replace(/[‐‑–]/g, '-').replace(/[‘ʼ]/g, '’')
}
function splitWord(word) {
  const values = []
  for (const symbol of word.normalize('NFC')) {
    const raw = symbol.toLowerCase()
    if (/[.]/.test(raw)) continue
    if (/^[а-яё]$/i.test(raw)) {
      values.push({ char: raw })
      continue
    }
    const [base, ...accents] = raw.normalize('NFD')
    const letters = folds[base] || base
    if (!/^[a-z'’-]+$/.test(letters)) return null
    for (const char of letters) values.push({ char, accents: accents.filter((a) => marks[a]), raw })
  }
  return values.length && /^[a-zа-яё]$/i.test(values[0].char) ? values : null
}
export function parseName(input, order) {
  const words = normalizeName(input).split(' ').map(splitWord)
  if (words.some((w) => !w)) return null
  const last = order === 'last'
  const family = last ? words.pop() : words.shift()
  const initials = words.slice(0, 4).map((w) => w[0])
  return { family: family.slice(0, 32), initials, last }
}
export function accentsFor(letter, big, advance) {
  const extras = []
  for (const key of letter.accents || []) {
    const below = /[\u0323\u0327\u0328]/.test(key)
    const ascender = /[bdfhklt]/.test(letter.char)
    const y = below ? 0 : big ? 82 : ascender ? 58 : 36
    extras.push([marks[key], advance / 2 - 10, y])
  }
  if (letter.raw === 'ø' || letter.raw === 'ł' || letter.raw === 'đ')
    extras.push(['M-2 2 L' + (advance + 3) + ' ' + (big ? 72 : 31), 0, 0])
  return extras
}
