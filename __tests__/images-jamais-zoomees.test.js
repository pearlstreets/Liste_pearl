// Garde-fou : aucune image ne doit s'afficher zoomée sur un coin, rognée de travers, déformée ou
// débordant de son cadre.
//
// Bug d'origine (components/menus/RecipeVisual.js) : une photo livrée avec l'app (require) reçoit
// d'office de React Native sa taille naturelle (Image.ios.js : style = [{width, height}, styles.base,
// props.style]). Avec style={StyleSheet.absoluteFill} seul (positions, sans width/height), Yoga gardait
// 640 x 640 et le rond de 88 n'affichait qu'un coin agrandi et flou.
//
// Règle contrôlée ici, pour chaque <Image>, <Animated.Image> et <ImageBackground> de app/, components/
// et screens/ :
//   1. le style final impose TOUJOURS une largeur ET une hauteur (nombre, '%', ou expression), quelle
//      que soit la branche d'un style conditionnel. absoluteFill, position absolute + top/left/...,
//      flex: 1 ou aspectRatio seuls ne suffisent pas.
//      Pour <ImageBackground>, la photo intérieure prend width/height du `style` du cadre, puis de
//      `imageStyle` : l'un ou l'autre doit les donner.
//   2. resizeMode="stretch" ou "repeat" est refusé (photo déformée ou répétée).
// Exception, seulement pour un cas réellement sûr mais que l'analyse ne peut pas voir : un commentaire
// « // image-taille-ok: <raison> » (ou {/* image-taille-ok: <raison> */}) sur la ligne juste au-dessus
// de la balise.

const fs = require('fs');
const path = require('path');
const { parse } = require('@babel/parser');
const traverse = require('@babel/traverse').default;

const RACINE = process.env.IMAGES_JAMAIS_ZOOMEES_RACINE || path.join(__dirname, '..');
const DOSSIERS = ['app', 'components', 'screens'];
const BALISES = new Set(['Image', 'ImageBackground', 'Animated.Image']);
const EXCEPTION = /image-taille-ok:\s*\S/;

// ---------------------------------------------------------------------------------------------
// Lecture des fichiers

function listerJs(dossier) {
  if (!fs.existsSync(dossier)) return [];
  const out = [];
  for (const e of fs.readdirSync(dossier, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
    const p = path.join(dossier, e.name);
    if (e.isDirectory()) out.push(...listerJs(p));
    else if (e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

const cache = new Map();
function analyser(fichier, code) {
  if (!code && cache.has(fichier)) return cache.get(fichier);
  const source = code != null ? code : fs.readFileSync(fichier, 'utf8');
  const ast = parse(source, {
    sourceType: 'module',
    plugins: ['jsx', 'classProperties', 'optionalChaining', 'nullishCoalescingOperator'],
    errorRecovery: true,
  });
  let programme = null;
  traverse(ast, {
    Program(p) {
      programme = p;
      p.stop();
    },
  });
  const info = { fichier, source, lignes: source.split(/\r?\n/), ast, programme };
  if (code == null) cache.set(fichier, info);
  return info;
}

function resoudreModule(depuis, req) {
  if (!req.startsWith('.')) return null;
  const base = path.resolve(path.dirname(depuis), req);
  for (const c of [base, `${base}.js`, path.join(base, 'index.js')]) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------
// Résolution des styles : on calcule les propriétés GARANTIES (présentes dans toutes les branches).
// Résultat : Map nom -> 'oui' (valeur donnée) | 'vide' (undefined/null : retire la valeur).

const INCONNU = null; // style impossible à suivre (prop reçue, appel de fonction...)

function estVide(n) {
  if (!n) return true;
  if (n.type === 'NullLiteral') return true;
  if (n.type === 'Identifier' && n.name === 'undefined') return true;
  if (n.type === 'UnaryExpression' && n.operator === 'void') return true;
  if (n.type === 'ConditionalExpression') return estVide(n.consequent) || estVide(n.alternate);
  if (n.type === 'LogicalExpression' && n.operator === '&&') return true; // peut valoir false
  return false;
}

const ABSOLUTE_FILL = () =>
  new Map([
    ['position', 'oui'],
    ['top', 'oui'],
    ['left', 'oui'],
    ['right', 'oui'],
    ['bottom', 'oui'],
  ]);

function cle(prop) {
  if (prop.computed) return prop.key.type === 'StringLiteral' ? prop.key.value : null;
  if (prop.key.type === 'Identifier') return prop.key.name;
  if (prop.key.type === 'StringLiteral') return prop.key.value;
  return null;
}

function fusion(a, b) {
  // b par-dessus a ; b INCONNU n'ajoute rien de garanti.
  const r = new Map(a || []);
  if (b) for (const [k, v] of b) r.set(k, v);
  return r;
}

function intersection(a, b) {
  if (!a || !b) return new Map();
  const r = new Map();
  for (const [k, v] of a) if (b.get(k) === 'oui' && v === 'oui') r.set(k, 'oui');
  return r;
}

// Liaison d'un identifiant -> { noeud, ctx } (ctx = { info, scope }) ou null.
function lier(nom, ctx, profondeur) {
  const b = ctx.scope && ctx.scope.getBinding(nom);
  if (!b) return null;
  const p = b.path;
  if (p.isVariableDeclarator()) {
    if (!p.node.init) return null;
    return { noeud: p.node.init, ctx: { info: ctx.info, scope: p.scope } };
  }
  if (p.isImportSpecifier() || p.isImportDefaultSpecifier()) {
    const req = p.parentPath.node.source.value;
    const cible = resoudreModule(ctx.info.fichier, req);
    if (!cible || profondeur > 6) return null;
    const autre = analyser(cible);
    const exporte = p.isImportDefaultSpecifier()
      ? 'default'
      : p.node.imported.name || p.node.imported.value;
    return trouverExport(autre, exporte, profondeur + 1);
  }
  return null; // paramètre de fonction, etc.
}

function trouverExport(info, nom, profondeur) {
  const ctx = { info, scope: info.programme.scope };
  for (const st of info.ast.program.body) {
    if (st.type === 'ExportNamedDeclaration' && st.declaration && st.declaration.type === 'VariableDeclaration') {
      for (const d of st.declaration.declarations) {
        if (d.id.type === 'Identifier' && d.id.name === nom && d.init) return { noeud: d.init, ctx };
      }
    }
    if (st.type === 'ExportNamedDeclaration' && !st.declaration && !st.source) {
      for (const sp of st.specifiers) {
        const ex = sp.exported.name || sp.exported.value;
        if (ex === nom) return lier(sp.local.name, ctx, profondeur);
      }
    }
    if (nom === 'default' && st.type === 'ExportDefaultDeclaration') {
      const d = st.declaration;
      if (d.type === 'Identifier') return lier(d.name, ctx, profondeur);
      return { noeud: d, ctx };
    }
  }
  return null;
}

// Objet de feuille de style : StyleSheet.create({..}), creerStyles(() => ({..})), {..}.
function objetFeuille(noeud, ctx, profondeur) {
  if (!noeud || profondeur > 12) return null;
  if (noeud.type === 'ObjectExpression') return { noeud, ctx };
  if (noeud.type === 'Identifier') {
    const l = lier(noeud.name, ctx, profondeur);
    return l ? objetFeuille(l.noeud, l.ctx, profondeur + 1) : null;
  }
  if (noeud.type === 'CallExpression' && noeud.arguments.length) {
    const a = noeud.arguments[0];
    if (a.type === 'ObjectExpression') return { noeud: a, ctx };
    if (a.type === 'ArrowFunctionExpression' || a.type === 'FunctionExpression') {
      if (a.body.type === 'ObjectExpression') return { noeud: a.body, ctx };
      if (a.body.type === 'BlockStatement') {
        const ret = a.body.body.find((s) => s.type === 'ReturnStatement');
        if (ret && ret.argument && ret.argument.type === 'ObjectExpression') return { noeud: ret.argument, ctx };
      }
    }
  }
  return null;
}

function style(noeud, ctx, profondeur = 0) {
  if (!noeud || profondeur > 20) return INCONNU;
  switch (noeud.type) {
    case 'ObjectExpression': {
      let r = new Map();
      for (const p of noeud.properties) {
        if (p.type === 'SpreadElement') {
          r = fusion(r, style(p.argument, ctx, profondeur + 1));
        } else if (p.type === 'ObjectProperty') {
          const k = cle(p);
          if (k) r.set(k, estVide(p.value) ? 'vide' : 'oui');
        }
      }
      return r;
    }
    case 'ArrayExpression': {
      let r = new Map();
      for (const el of noeud.elements) {
        if (!el) continue;
        if (el.type === 'LogicalExpression' && el.operator === '&&') {
          // Élément facultatif : n'ajoute rien de garanti, mais peut retirer (valeur vide).
          const s = style(el.right, ctx, profondeur + 1);
          if (s) for (const [k, v] of s) if (v === 'vide') r.set(k, 'vide');
          continue;
        }
        if (el.type === 'SpreadElement') continue;
        r = fusion(r, style(el, ctx, profondeur + 1));
      }
      return r;
    }
    case 'ConditionalExpression':
      return intersection(style(noeud.consequent, ctx, profondeur + 1), style(noeud.alternate, ctx, profondeur + 1));
    case 'LogicalExpression':
      if (noeud.operator === '||' || noeud.operator === '??') {
        // a || b : si a est garanti « vrai » (objet), c'est a ; sinon on ne sait pas.
        const a = style(noeud.left, ctx, profondeur + 1);
        return a && noeud.left.type === 'ObjectExpression' ? a : intersection(a, style(noeud.right, ctx, profondeur + 1));
      }
      return new Map();
    case 'NullLiteral':
    case 'BooleanLiteral':
      return new Map();
    case 'Identifier': {
      if (noeud.name === 'undefined') return new Map();
      const l = lier(noeud.name, ctx, profondeur);
      return l ? style(l.noeud, l.ctx, profondeur + 1) : INCONNU;
    }
    case 'MemberExpression': {
      if (noeud.computed && noeud.property.type !== 'StringLiteral') return INCONNU;
      const nomProp = noeud.computed ? noeud.property.value : noeud.property.name;
      if (noeud.object.type === 'Identifier' && noeud.object.name === 'StyleSheet') {
        return nomProp === 'absoluteFill' || nomProp === 'absoluteFillObject' ? ABSOLUTE_FILL() : INCONNU;
      }
      const f = objetFeuille(noeud.object, ctx, profondeur + 1);
      if (!f) return INCONNU;
      const p = f.noeud.properties.find((q) => q.type === 'ObjectProperty' && cle(q) === nomProp);
      return p ? style(p.value, f.ctx, profondeur + 1) : INCONNU;
    }
    default:
      return INCONNU;
  }
}

// ---------------------------------------------------------------------------------------------
// Contrôle d'une balise

function nomBalise(n) {
  if (n.type === 'JSXIdentifier') return n.name;
  if (n.type === 'JSXMemberExpression') return `${nomBalise(n.object)}.${n.property.name}`;
  return '';
}

function attribut(el, nom) {
  const a = el.attributes.find((x) => x.type === 'JSXAttribute' && x.name.name === nom);
  if (!a) return undefined;
  if (!a.value) return { type: 'BooleanLiteral', value: true };
  if (a.value.type === 'JSXExpressionContainer') return a.value.expression;
  return a.value; // StringLiteral
}

function decrire(s) {
  if (s === INCONNU) return 'style impossible à suivre';
  const k = [...s].filter(([, v]) => v === 'oui').map(([x]) => x);
  return k.length ? `propriétés garanties : ${k.join(', ')}` : 'aucune propriété garantie';
}

function controler(info, p) {
  const el = p.node;
  const balise = nomBalise(el.name);
  if (!BALISES.has(balise)) return null;
  const ligne = el.loc.start.line;
  const avant = info.lignes[ligne - 2] || '';
  if (EXCEPTION.test(avant)) return null;
  const ctx = { info, scope: p.scope };
  const ou = `${path.relative(RACINE, info.fichier)}:${ligne} <${balise}>`;

  const rm = attribut(el, 'resizeMode');
  if (rm && rm.type === 'StringLiteral' && (rm.value === 'stretch' || rm.value === 'repeat')) {
    return `${ou} : resizeMode="${rm.value}" déforme ou répète la photo. Mettre "cover" (photo dans une vignette) ou "contain" (logo, visionneuse).`;
  }
  if (el.attributes.some((a) => a.type === 'JSXSpreadAttribute')) {
    return `${ou} : props étalées ({...props}), la taille de l'image ne peut pas être vérifiée. Donner style avec width ET height explicites, ou justifier par « // image-taille-ok: <raison> » sur la ligne au-dessus.`;
  }

  let s;
  if (balise === 'ImageBackground') {
    // RN : image intérieure = [absoluteFill, {width: style.width, height: style.height}, imageStyle].
    const cadre = style(attribut(el, 'style'), ctx);
    const base = new Map();
    if (cadre) for (const k of ['width', 'height']) if (cadre.has(k)) base.set(k, cadre.get(k));
    const im = attribut(el, 'imageStyle');
    s = fusion(base, im ? style(im, ctx) : new Map());
    if (cadre === INCONNU && !s.has('width') && !s.has('height')) s = INCONNU;
  } else {
    const st = attribut(el, 'style');
    if (!st) {
      return `${ou} : aucun style. Sans width ET height, une photo livrée (require) garde sa taille naturelle et une photo distante peut valoir 0 ou déborder. Donner width ET height.`;
    }
    s = style(st, ctx);
  }

  const ok = s && s.get('width') === 'oui' && s.get('height') === 'oui';
  if (ok) return null;

  const abs = s && s.get('position') === 'oui';
  const quoi = balise === 'ImageBackground' ? 'ni `style` (du cadre) ni `imageStyle` ne garantissent' : 'le style ne garantit pas';
  const pourquoi = abs
    ? 'StyleSheet.absoluteFill / position absolute ne donne que des positions : une photo livrée (require) garde sa taille naturelle (ex. 640 x 640) et n\'affiche qu\'un coin agrandi et flou (bug de RecipeVisual).'
    : 'Sans taille imposée, une photo livrée (require) garde sa taille naturelle (coin zoomé, débordement) et une photo distante peut valoir 0 x 0 ou dépasser son cadre.';
  return `${ou} : ${quoi} width ET height (${decrire(s)}). ${pourquoi} Correctif : ajouter { width: '100%', height: '100%' } (ou la taille voulue) au style${balise === 'ImageBackground' ? ' ou à imageStyle' : ''} ; si c'est vraiment sûr, « // image-taille-ok: <raison> » sur la ligne au-dessus.`;
}

function defauts(info) {
  const out = [];
  traverse(info.ast, {
    JSXOpeningElement(p) {
      const d = controler(info, p);
      if (d) out.push(d);
    },
  });
  return out;
}

function defautsCode(code, fichier = path.join(RACINE, 'components', '__essai__.js')) {
  return defauts(analyser(fichier, code));
}

// ---------------------------------------------------------------------------------------------

describe('images jamais zoomées, rognées de travers ni débordantes', () => {
  it('chaque <Image>, <Animated.Image>, <ImageBackground> de app/, components/, screens/ a une taille imposée', () => {
    const fichiers = DOSSIERS.flatMap((d) => listerJs(path.join(RACINE, d)));
    expect(fichiers.length).toBeGreaterThan(0);
    const tous = fichiers.flatMap((f) => defauts(analyser(f)));
    if (tous.length) {
      throw new Error(`${tous.length} image(s) à risque :\n\n${tous.join('\n\n')}`);
    }
  });

  describe('le garde-fou détecte bien les cas à risque', () => {
    const entete = "import { Image, ImageBackground, Animated, StyleSheet } from 'react-native';\n";

    it('bug d\'origine : photo livrée en absoluteFill seul', () => {
      const d = defautsCode(
        `${entete}export const X = () => <Image source={require('./a.png')} resizeMode="cover" style={StyleSheet.absoluteFill} />;`,
      );
      expect(d).toHaveLength(1);
      expect(d[0]).toMatch(/absoluteFill/);
      expect(d[0]).toMatch(/__essai__\.js:2/);
    });

    it('correctif de référence accepté', () => {
      expect(
        defautsCode(
          `${entete}export const X = () => <Image source={require('./a.png')} style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />;`,
        ),
      ).toEqual([]);
    });

    it('feuille de style, position absolute sans taille, flex seul, aspectRatio seul', () => {
      const d = defautsCode(`${entete}
const s = StyleSheet.create({ a: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, b: { flex: 1 }, c: { width: '100%', aspectRatio: 1 }, ok: { width: 10, height: 10 } });
export const X = () => (<>
  <Image source={{ uri: 'u' }} style={s.a} />
  <Image source={{ uri: 'u' }} style={s.b} />
  <Image source={require('./a.png')} style={s.c} />
  <Image source={{ uri: 'u' }} style={s.ok} />
</>);`);
      expect(d).toHaveLength(3);
    });

    it('style conditionnel où la taille peut manquer, valeur undefined, Animated.Image', () => {
      const d = defautsCode(`${entete}
const s = StyleSheet.create({ a: { width: 10, height: 10 }, b: { borderRadius: 4 } });
export const X = ({ c }) => (<>
  <Image source={{ uri: 'u' }} style={c ? s.a : s.b} />
  <Image source={{ uri: 'u' }} style={[s.a, c && { width: undefined }]} />
  <Animated.Image source={{ uri: 'u' }} style={{ ...StyleSheet.absoluteFillObject }} />
  <Image source={{ uri: 'u' }} />
  <Image source={{ uri: 'u' }} style={c ? s.a : { width: 3, height: 4 }} />
</>);`);
      expect(d).toHaveLength(4);
    });

    it('ImageBackground : taille venant du cadre ou de imageStyle', () => {
      const d = defautsCode(`${entete}
export const X = () => (<>
  <ImageBackground source={require('./a.png')} style={{ height: 232 }} />
  <ImageBackground source={require('./a.png')} style={{ height: 232 }} imageStyle={{ width: '100%', height: '100%' }} />
  <ImageBackground source={require('./a.png')} style={{ width: 100, height: 232 }} />
</>);`);
      expect(d).toHaveLength(1);
      expect(d[0]).toMatch(/:4 <ImageBackground>/);
    });

    it('resizeMode stretch refusé ; exception commentée acceptée ; style reçu en prop refusé', () => {
      const d = defautsCode(`${entete}
export const X = ({ style }) => (<>
  <Image source={{ uri: 'u' }} style={{ width: 1, height: 1 }} resizeMode="stretch" />
  <Image source={{ uri: 'u' }} style={style} />
  {/* image-taille-ok: cadre fixe imposé par le parent unique */}
  <Image source={{ uri: 'u' }} style={style} />
</>);`);
      expect(d).toHaveLength(2);
      expect(d[0]).toMatch(/stretch/);
    });
  });
});
