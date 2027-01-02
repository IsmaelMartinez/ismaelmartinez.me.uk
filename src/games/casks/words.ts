/** Puts a verb and a thing into one sentence, which in Spanish and Catalan runs two words together. */
export function sentence(template: string, parts: Record<string, string>): string {
  return template
    .replace(/\{(\w+)\}/g, (_, name: string) => parts[name] ?? '')
    .replace(/\b(de|a) (els?)\b/gi, (_, prep: string, article: string) => (prep.toLowerCase() === 'de' ? 'd' : 'a') + (prep.toLowerCase() === 'de' ? article : article.slice(1)))
    // Catalan says d’en Quim and d’una cosa, where Spanish keeps its de una, so this goes by the one verb that ends in it.
    .replace(/\b(Queixar-se d)e (?=(?:en|una?)\b)/g, '$1’')
    .trim();
}
