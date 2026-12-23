/* 숫자나 한글로 끝나는 말 뒤의 조사: josa('B4', '과', '와') → 'B4와', josa('6', '으로', '로') → '6으로' */
export function josa(word, closed, open) {
  const c = word.at(-1), n = /\d/.test(c) ? [21, 8, 0, 16, 0, 0, 1, 8, 8, 0][+c] : /[가-힣]/.test(c) ? (c.charCodeAt(0) - 44032) % 28 : 0;
  return word + (n && !(closed === '으로' && n === 8) ? closed : open);
}
