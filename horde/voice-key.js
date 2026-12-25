/* Ключ записи голоса: кто говорит + точный текст. Правка текста меняет ключ, поэтому старая запись не звучит поверх новой реплики. */
function voiceKey(who, text) {
  let a = 0xdeadbeef, b = 0x41c6ce57; const s = who + '|' + String(text).trim();
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}
