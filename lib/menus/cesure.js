// Nom sous la vignette, sur une case étroite : les mots longs (« Hähnchenbrustfilet ») reçoivent des césures
// invisibles entre syllabes, le trait d'union n'apparaît que si le mot passe vraiment à la ligne.
const VOYELLE = /[aeiouyàâäáãåæéèêëíìîïóòôöõøœúùûüаеёиоуыэюя]/i;
const ATTAQUE = /^(sch[lmnrw]?|str|spr|st|sp|zw|ch|ck|ph|th|qu|gn|[bcfgkpv][rl]|[dt]r)$/i;
// fins de mots composés allemands que les syllabes seules couperaient mal (« Sonnen-blumenöl »)
const FIN_COMPOSEE = /(blumenöl|öl|schnitzel|erbsen|erbsenmehl|extrakt|steak|tomaten?|keulen?)$/i;
export function cesure(nom) {
  return String(nom).replace(/[a-z\u00C0-\u024F\u0400-\u04FF]{11,}/gi, (mot) => {
    const fin = mot.match(FIN_COMPOSEE);
    if (fin && fin.index >= 4) return `${mot.slice(0, fin.index)}\u00AD${fin[0]}`;
    let out = mot.slice(0, 4);
    for (let i = 4; i < mot.length; i += 1) {
      // début de syllabe : une consonne (ou un groupe comme « br », « sch ») suivie d'une voyelle
      const attaque = [4, 3, 2, 1]
        .map((n) => mot.slice(i, i + n))
        .find((x) => (x.length === 1 ? !VOYELLE.test(x) && !/[ьъ]/i.test(x) : ATTAQUE.test(x)));
      const suite = attaque ? mot[i + attaque.length] : '';
      const dansGroupe = [1, 2, 3].some((k) =>
        [2, 3, 4].some((n) => n > k && ATTAQUE.test(mot.slice(i - k, i - k + n)))
      );
      if (suite && VOYELLE.test(suite) && !dansGroupe && mot.length - i >= 4) out += '\u00AD';
      out += mot[i];
    }
    return out;
  });
}
