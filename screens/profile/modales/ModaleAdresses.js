// Profil > Adresse de livraison : UNE fenêtre, deux vues (liste puis formulaire)
// au lieu de deux Modal empilées. Liste : adresse par défaut, modifier,
// supprimer, ajouter. Formulaire : géolocalisation, autocomplétion Photon
// (lib/photon), tous les champs. Ouverte directement sur le formulaire depuis
// le Panier (`direct`) : le retour ferme la fenêtre.
import React from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert, ActivityIndicator, ScrollView, Platform, KeyboardAvoidingView, Animated } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { basSur } from '../../../components/ui/zonesSures';
import { useTranslation } from 'react-i18next';
import * as Location from 'expo-location';
import Modal from '../../../components/DeuxEcrans';
import { Ionicons } from '../../../components/ui/IoniconsSens';
import { MARCHE } from '../../../components/ui/marche';
import { THEME } from '../../../components/commun/theme';
import { lstyles } from '../../../components/commun/lstyles';
import TexteEquilibre from '../../../components/ui/TexteEquilibre';
import { createAddress, updateAddress, deleteAddressById, makeAddressDefault } from '../../../services/addresses';
import { fetchPhotonSuggestions } from '../../../lib/photon';
import { formatSavedAddress } from '../../cart/adresses';
import { profStyles } from '../profStyles';
import EnTeteModale from './EnTeteModale';
import { useGlisserPourFermer } from '../../../components/ui/GlisserPourFermer';
import CarteErreur from './CarteErreur';
import { FORMULAIRE_ADRESSE_VIDE, formulaireDepuisAdresse, adresseComplete, corpsAdresse, marquerParDefaut } from './adresseLogique';

const HIT = { top: 8, bottom: 8, left: 8, right: 8 };

export default function ModaleAdresses({
  visible, vue = 'liste', direct = false,
  adresses = [], chargement = false, erreur = false,
  onRecharger, onMajLocale, onVue, onFermer, onDismiss, onAdresseEnregistree,
}) {
  const { t, i18n } = useTranslation();
  const [editionId, setEditionId] = React.useState(null);
  const [form, setForm] = React.useState(FORMULAIRE_ADRESSE_VIDE);
  const [suggestions, setSuggestions] = React.useState([]);
  const [enregistrement, setEnregistrement] = React.useState(false);
  const [geoEnCours, setGeoEnCours] = React.useState(false);
  const minuteurPhoton = React.useRef(null);
  const requetePhoton = React.useRef(0);
  const vivant = React.useRef(true);
  const formulairePrepare = React.useRef(false);

  React.useEffect(() => () => {
    vivant.current = false;
    if (minuteurPhoton.current) clearTimeout(minuteurPhoton.current);
  }, []);

  // Formulaire ouvert sans passer par « Ajouter » / « Modifier » (depuis le Panier) : nouvelle adresse.
  React.useEffect(() => {
    if (!visible || vue !== 'formulaire') {
      formulairePrepare.current = false;
      if (minuteurPhoton.current) { clearTimeout(minuteurPhoton.current); minuteurPhoton.current = null; }
      requetePhoton.current += 1;
      setSuggestions([]);
      return;
    }
    if (!formulairePrepare.current) {
      formulairePrepare.current = true;
      setEditionId(null);
      setForm(FORMULAIRE_ADRESSE_VIDE);
    }
  }, [visible, vue]);

  const listeSure = Array.isArray(adresses) ? adresses.filter((a) => a && typeof a === 'object') : [];
  const setChamp = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const ouvrirAjout = () => {
    formulairePrepare.current = true;
    setEditionId(null);
    setForm(FORMULAIRE_ADRESSE_VIDE);
    onVue && onVue('formulaire');
  };
  const ouvrirEdition = (item) => {
    formulairePrepare.current = true;
    setEditionId(item.id);
    setForm(formulaireDepuisAdresse(item));
    onVue && onVue('formulaire');
  };
  const retour = () => {
    if (vue === 'formulaire' && !direct) onVue && onVue('liste');
    else onFermer && onFermer();
  };

  // Autocomplétion (Photon) : on tape la rue, on choisit, tout se remplit.
  const surRue = (v) => {
    setChamp('house_building', v);
    if (minuteurPhoton.current) clearTimeout(minuteurPhoton.current);
    const q = (v || '').trim();
    if (q.length < 3) { requetePhoton.current += 1; setSuggestions([]); return; }
    const cc = (form.countryFlag || 'FR').toUpperCase();
    minuteurPhoton.current = setTimeout(async () => {
      minuteurPhoton.current = null;
      const id = ++requetePhoton.current;
      let res = [];
      try { res = await fetchPhotonSuggestions(q, cc, i18n.language); } catch { res = []; }
      if (vivant.current && id === requetePhoton.current) setSuggestions(Array.isArray(res) ? res : []);
    }, 300);
  };
  const choisirSuggestion = (s) => {
    if (minuteurPhoton.current) clearTimeout(minuteurPhoton.current);
    requetePhoton.current += 1;
    setForm((f) => ({
      ...f,
      house_building: s.address || s.label,
      pincode: s.postcode || f.pincode,
      city: s.city || f.city,
      lat: s.lat ?? f.lat,
      lang: s.lng ?? f.lang,
    }));
    setSuggestions([]);
  };

  const geolocaliser = async () => {
    try {
      setGeoEnCours(true);
      const { status, android } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (vivant.current) setGeoEnCours(false);
        Alert.alert(t('profile.locationDenied'), t('profile.locationDeniedMsg'));
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      if (!vivant.current) return;
      // Coordonnées GPS exactes gardées telles quelles ; le géocodage inverse ne
      // remplit que l'adresse texte (rue seulement si elle est connue).
      // Position approximative (Android) : elle peut tomber à plus d'un kilomètre,
      // on ne garde donc ni le point ni la rue, à taper soi-même.
      const approximative = android?.accuracy === 'coarse';
      setForm((f) => (approximative
        ? { ...f, house_building: '', lat: FORMULAIRE_ADRESSE_VIDE.lat, lang: FORMULAIRE_ADRESSE_VIDE.lang }
        : { ...f, lat: loc.coords.latitude, lang: loc.coords.longitude }));
      let r = null;
      try {
        const results = await Location.reverseGeocodeAsync({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
        r = results && results[0];
      } catch (_) {
        r = null;
      }
      if (!vivant.current) return;
      if (r) {
        setForm((f) => ({
          ...f,
          house_building: r.street && !approximative ? ((r.streetNumber || '') + ' ' + r.street).trim() : f.house_building,
          road_area_colony: r.district || r.subregion || f.road_area_colony,
          city: r.city || r.region || f.city,
          pincode: r.postalCode || f.pincode,
          state: r.region || f.state,
          countryFlag: r.isoCountryCode || f.countryFlag,
        }));
      } else {
        Alert.alert(t('profile.deliveryAddress'), t('profile.locationError'));
      }
      setGeoEnCours(false);
    } catch (e) {
      if (vivant.current) setGeoEnCours(false);
      Alert.alert(t('profile.deliveryAddress'), t('profile.locationError'));
    }
  };

  const enregistrer = async () => {
    if (enregistrement) return;
    if (!adresseComplete(form)) {
      Alert.alert(t('profile.deliveryAddress'), t('profile.pwdErrorEmpty'));
      return;
    }
    setEnregistrement(true);
    const nouvelle = !editionId;
    try {
      const corps = corpsAdresse(form);
      const r = editionId ? await updateAddress(editionId, corps) : await createAddress(corps);
      // Refus du serveur (réponse lue, pas d'exception) : le formulaire reste ouvert.
      if (!r || r.status !== true) throw new Error('adresse');
      if (onRecharger) { try { await onRecharger(); } catch {} }
      if (!vivant.current) return;
      setEnregistrement(false);
      if (onAdresseEnregistree) onAdresseEnregistree({ nouvelle, direct });
      else if (direct) onFermer && onFermer();
      else onVue && onVue('liste');
    } catch (e) {
      if (vivant.current) setEnregistrement(false);
      Alert.alert(t('profile.deliveryAddress'), t('profile.addrSaveError', "Impossible d'enregistrer l'adresse."));
    }
  };

  const confirmerSuppression = (id) => {
    Alert.alert(
      t('profile.deliveryAddress'),
      t('profile.addrDeleteConfirm', 'Supprimer cette adresse ?'),
      [
        { text: t('profile.cancel'), style: 'cancel' },
        { text: t('profile.delete', 'Supprimer'), style: 'destructive', onPress: async () => {
          try {
            await deleteAddressById(id);
          } catch (e) {
            Alert.alert(t('profile.deliveryAddress'), t('profile.addrDeleteError', "Impossible de supprimer l'adresse. Vérifiez votre connexion et réessayez."));
          }
          if (onRecharger) { try { await onRecharger(); } catch {} }
        } },
      ]
    );
  };

  const choisirParDefaut = async (id) => {
    if (onMajLocale) onMajLocale((prev) => marquerParDefaut(prev, id));
    try {
      await makeAddressDefault(id);
    } catch (e) {
      Alert.alert(t('profile.deliveryAddress'), t('profile.addrDefaultError', "Impossible de changer l'adresse par défaut. Vérifiez votre connexion et réessayez."));
    }
    if (onRecharger) { try { await onRecharger(); } catch {} }
  };

  const titre = vue === 'formulaire'
    ? (editionId ? t('profile.addrEditTitle', "Modifier l'adresse") : t('profile.addrAdd', 'Ajouter une adresse'))
    : t('profile.deliveryAddress');

  const rendreListe = () => {
    if (chargement && listeSure.length === 0) {
      return (
        <View style={profStyles.modalCentre}>
          <ActivityIndicator color={THEME.brand} size="large" />
        </View>
      );
    }
    const vide = listeSure.length === 0;
    return (
      <ScrollView contentContainerStyle={[profStyles.modalContenuListe, vide && profStyles.addrVideWrap]} showsVerticalScrollIndicator={false}>
        {vide ? (
          erreur ? (
            <CarteErreur dansModale texte={t('profile.addrChargementErreur', 'Impossible de charger vos adresses. Vérifiez votre connexion.')} onReessayer={onRecharger} />
          ) : (
            <View style={profStyles.addrEmpty}>
              <View style={profStyles.addrEmptyIcon}>
                <Ionicons name="location-outline" size={26} color={MARCHE.ink} />
              </View>
              <TexteEquilibre style={profStyles.addrEmptyTxt}>{t('profile.addrEmpty', 'Aucune adresse enregistrée')}</TexteEquilibre>
            </View>
          )
        ) : (
          <>
            <TexteEquilibre style={profStyles.addrSectionTitle}>{t('profile.addrSelect', 'Sélectionnez une adresse de livraison')}</TexteEquilibre>
            {listeSure.map((item) => {
              const isDef = !!item.is_default;
              const isWork = item.address_type === 'work';
              const who = [item.first_name, item.last_name].filter(Boolean).join(' ');
              const phone = [item.phone_code, item.phone_number].filter(Boolean).join(' ');
              return (
                <TouchableOpacity key={String(item.id)} activeOpacity={0.85} onPress={() => { if (!isDef) choisirParDefaut(item.id); }}
                  style={[profStyles.addrCard, isDef && profStyles.addrCardOn]}
                  accessibilityRole="radio" accessibilityState={{ selected: isDef }}>
                  <View style={profStyles.addrCardHead}>
                    <View style={profStyles.addrTypeIcon}>
                      <Ionicons name={isWork ? 'briefcase' : 'home'} size={14} color={MARCHE.ink} />
                    </View>
                    <Text numberOfLines={1} style={profStyles.addrType}>{isWork ? t('profile.addrWork', 'Travail') : t('profile.addrHome', 'Domicile')}</Text>
                    {isDef && (
                      <View style={profStyles.addrBadge}>
                        <Text numberOfLines={1} style={profStyles.addrBadgeTxt}>{t('profile.addrDefault', 'Par défaut')}</Text>
                      </View>
                    )}
                    <View style={{ flex: 1 }} />
                    {isDef && (
                      <View style={profStyles.addrCheck}>
                        <Ionicons name="checkmark" size={15} color={MARCHE.ink} />
                      </View>
                    )}
                  </View>
                  {!!(who || phone) && (
                    <Text style={profStyles.addrName} numberOfLines={1}>{[who, phone].filter(Boolean).join('  •  ')}</Text>
                  )}
                  <Text style={profStyles.addrText}>{formatSavedAddress(item)}</Text>
                  <View style={profStyles.addrDivider} />
                  <View style={profStyles.addrActions}>
                    <TouchableOpacity activeOpacity={0.7} onPress={() => ouvrirEdition(item)} style={profStyles.addrAction} hitSlop={HIT} accessibilityRole="button">
                      <Ionicons name="create-outline" size={16} color={THEME.ink} />
                      <Text numberOfLines={1} style={profStyles.addrActionTxt}>{t('profile.edit', 'Modifier')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity activeOpacity={0.7} onPress={() => confirmerSuppression(item.id)} style={profStyles.addrAction} hitSlop={HIT} accessibilityRole="button">
                      <Ionicons name="trash-outline" size={16} color={THEME.danger} />
                      <Text numberOfLines={1} style={[profStyles.addrActionTxt, { color: THEME.danger }]}>{t('profile.delete', 'Supprimer')}</Text>
                    </TouchableOpacity>
                  </View>
                </TouchableOpacity>
              );
            })}
          </>
        )}
      </ScrollView>
    );
  };

  const rendreFormulaire = () => (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={[profStyles.modalContenuForm, { paddingBottom: 20 + basSur(zones, 0) }]} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <TouchableOpacity activeOpacity={0.85} onPress={geolocaliser} disabled={geoEnCours} style={[profStyles.geoBtn, geoEnCours && { backgroundColor: THEME.subtle }]}>
          {geoEnCours ? <ActivityIndicator color={THEME.brand} /> : <Ionicons name="navigate" size={18} color={THEME.brandDark} />}
          <Text numberOfLines={2} style={[profStyles.geoBtnTxt, { flexShrink: 1, textAlign: 'center' }]}>{geoEnCours ? t('profile.locating') : t('profile.useMyLocation')}</Text>
        </TouchableOpacity>

        <View style={profStyles.fieldGroup}>
          <Text style={profStyles.fieldLabel}>{t('profile.addrType', "Type d'adresse")}</Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            {[['home', 'home', t('profile.addrHome', 'Domicile')], ['work', 'briefcase', t('profile.addrWork', 'Travail')]].map(([key, icon, label]) => {
              const on = form.address_type === key;
              return (
                <TouchableOpacity key={key} activeOpacity={0.8} onPress={() => setChamp('address_type', key)} style={[profStyles.addrTypeBtn, on && profStyles.addrTypeBtnOn]}
                  accessibilityRole="radio" accessibilityState={{ selected: on }}>
                  <Ionicons name={on ? icon : icon + '-outline'} size={16} color={on ? MARCHE.blanc : THEME.muted} />
                  <Text numberOfLines={1} style={[profStyles.addrTypeBtnTxt, on && profStyles.addrTypeBtnTxtOn]}>{label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View style={profStyles.fieldRow}>
          <View style={{ flex: 1 }}>
            <Text style={profStyles.fieldLabel}>{t('profile.firstName')}</Text>
            <TextInput value={form.first_name} onChangeText={(v) => setChamp('first_name', v)} placeholder={t('profile.firstNamePlaceholder')} placeholderTextColor={THEME.faint} style={profStyles.field} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={profStyles.fieldLabel}>{t('profile.lastName')}</Text>
            <TextInput value={form.last_name} onChangeText={(v) => setChamp('last_name', v)} placeholder={t('profile.lastNamePlaceholder')} placeholderTextColor={THEME.faint} style={profStyles.field} />
          </View>
        </View>

        <View style={profStyles.fieldGroup}>
          <Text style={profStyles.fieldLabel}>{t('profile.addrPhone', 'Téléphone')}</Text>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <TextInput value={form.phone_code} onChangeText={(v) => setChamp('phone_code', v)} placeholder="+33" placeholderTextColor={THEME.faint} keyboardType="phone-pad" style={[profStyles.field, { width: 88 }]} />
            <TextInput value={form.phone_number} onChangeText={(v) => setChamp('phone_number', v)} placeholder="6 12 34 56 78" placeholderTextColor={THEME.faint} keyboardType="phone-pad" style={[profStyles.field, { flex: 1 }]} />
          </View>
        </View>

        <View style={profStyles.fieldGroup}>
          <Text style={profStyles.fieldLabel}>{t('profile.street')}</Text>
          <TextInput value={form.house_building} onChangeText={surRue} placeholder={t('auth.addressAutoPlaceholder', 'Commencez à taper votre adresse…')} placeholderTextColor={THEME.faint} style={profStyles.field} />
          {suggestions.length > 0 && (
            <View style={lstyles.suggestBox}>
              {suggestions.map((s, i) => (
                <TouchableOpacity key={s.label + i} onPress={() => choisirSuggestion(s)} activeOpacity={0.7}
                  style={[lstyles.suggestRow, i < suggestions.length - 1 && { borderBottomWidth: 1, borderBottomColor: THEME.border }]}>
                  <Ionicons name="location-outline" size={16} color={THEME.brandDark} style={{ marginRight: 8 }} />
                  <Text style={{ flex: 1, fontSize: 13, color: THEME.ink }} numberOfLines={2}>{s.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        <View style={profStyles.fieldGroup}>
          <Text style={profStyles.fieldLabel}>{t('profile.addressSupplement')}</Text>
          <TextInput value={form.road_area_colony} onChangeText={(v) => setChamp('road_area_colony', v)} placeholder={t('profile.supplementPlaceholder')} placeholderTextColor={THEME.faint} style={profStyles.field} />
        </View>

        <View style={profStyles.fieldRow}>
          <View style={{ flex: 1 }}>
            <Text style={profStyles.fieldLabel}>{t('profile.postalCode')}</Text>
            <TextInput value={form.pincode} onChangeText={(v) => setChamp('pincode', v)} placeholder={t('profile.postalCodePlaceholder')} keyboardType="number-pad" placeholderTextColor={THEME.faint} style={profStyles.field} />
          </View>
          <View style={{ flex: 2 }}>
            <Text style={profStyles.fieldLabel}>{t('profile.city')}</Text>
            <TextInput value={form.city} onChangeText={(v) => setChamp('city', v)} placeholder={t('profile.cityPlaceholder')} placeholderTextColor={THEME.faint} style={profStyles.field} />
          </View>
        </View>

        <View style={[profStyles.fieldGroup, { marginBottom: 24 }]}>
          <Text style={profStyles.fieldLabel}>{t('profile.addrState', 'Région / Département')}</Text>
          <TextInput value={form.state} onChangeText={(v) => setChamp('state', v)} placeholder={t('profile.addrState', 'Région / Département')} placeholderTextColor={THEME.faint} style={profStyles.field} />
        </View>

        <View style={profStyles.btnRow}>
          <TouchableOpacity activeOpacity={0.85} onPress={retour} style={[profStyles.cancelBtn, profStyles.annulerSecondaire]}>
            <Text numberOfLines={1} style={[profStyles.cancelBtnTxt, profStyles.annulerSecondaireTxt]}>{t('profile.cancel')}</Text>
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.85} onPress={enregistrer} disabled={enregistrement} style={profStyles.saveBtn}>
            {enregistrement ? <ActivityIndicator color={MARCHE.surAccent} /> : <Text numberOfLines={1} style={profStyles.saveBtnTxt}>{t('profile.save')}</Text>}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  // Haut de la page : toucher la poignée ou glisser vers le bas ferme (comme la flèche).
  const glisser = useGlisserPourFermer(retour);
  // Pied « Ajouter une adresse » et boutons du formulaire au-dessus de la barre d'accueil /
  // barre Android (zones lues dans la Modal, appliquées une seule fois).
  const zones = useSafeAreaInsets();

  return (
    <Modal figer visible={visible} animationType="slide" onRequestClose={retour} onDismiss={onDismiss}>
      <Animated.View style={[profStyles.modalGlisser, glisser.style]}>
        <SafeAreaView style={profStyles.modalScreen} edges={[]}>
          <EnTeteModale titre={titre} onRetour={retour} glisser={glisser} />
          {vue === 'formulaire' ? rendreFormulaire() : (
            <>
              {rendreListe()}
              <View style={[profStyles.addrFooter, { paddingBottom: basSur(zones, 16) }]}>
                <TouchableOpacity activeOpacity={0.9} onPress={ouvrirAjout} style={[profStyles.primaryBtn, profStyles.boutonPlein]} accessibilityRole="button">
                  <Ionicons name="add" size={18} color={MARCHE.blanc} />
                  <Text numberOfLines={1} style={[profStyles.primaryBtnTxt, profStyles.boutonPleinTxt]}>{t('profile.addrAdd', 'Ajouter une adresse')}</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}
