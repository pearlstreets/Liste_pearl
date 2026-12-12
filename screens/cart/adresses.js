import { sansMotRepete } from '../../lib/adresse';

export const formatSavedAddress = (a) => {
  if (!a) return '';
  const hb = (a.house_building || '').toString().trim();
  const city = (a.city || '').toString().trim();
  const pincode = (a.pincode || '').toString().trim();
  // Adresses créées par géocodage : house_building contient déjà l'adresse
  // formatée complète (rue, CP, ville, pays). Ré-ajouter road_area_colony /
  // pincode / city / state la duplique (« Meaux » 2×). Si la ligne principale
  // contient déjà ville ET code postal, on l'affiche seule.
  const hbNorm = hb.toLowerCase();
  if (hb && city && pincode && hbNorm.includes(city.toLowerCase()) && hbNorm.includes(pincode.toLowerCase())) {
    return sansMotRepete(hb);
  }
  // Chaque morceau (code postal, ville, région) n'est ajouté que s'il n'est pas déjà
  // dans le texte qui précède : jamais « Le Perreux-sur-Marne » deux fois.
  const norm = (x) => x.toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const rue = [hb, a.road_area_colony].map((x) => (x || '').toString().trim()).filter(Boolean);
  const deja = (txt) => !!txt && norm(rue.join(', ')).includes(norm(txt));
  // Ville déjà là : seule dans un morceau, ou derrière un code postal (« 94170 Le Perreux »).
  // Jamais par simple inclusion : « rue de Paris » ne contient pas la ville Paris.
  const echap = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const villeLa = !!city && new RegExp('(^|,\\s*)(\\d{4,6}\\s+)?' + echap(norm(city)) + '\\s*(,|$)|\\d{4,6}\\s+' + echap(norm(city)) + '(\\s|,|$)')
    .test(norm(rue.join(', ')));
  const cpVille = [deja(pincode) ? '' : pincode, villeLa ? '' : city].filter(Boolean).join(' ').trim();
  const region = (a.state || '').toString().trim();
  const texte = [...rue, cpVille, deja(region) || (cpVille && norm(cpVille).includes(norm(region))) ? '' : region]
    .filter(Boolean)
    .join(', ');
  return sansMotRepete(texte);
};

export const formatAddressContact = (a) =>
  a
    ? [
        [a.first_name, a.last_name].filter(Boolean).join(' ').trim(),
        [a.phone_code, a.phone_number].filter(Boolean).join(' ').trim(),
      ]
        .filter(Boolean)
        .join('  •  ')
    : '';
