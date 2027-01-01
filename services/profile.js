import { apiGet, apiPost, apiPut, apiUpload, getTokens } from './api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSecureItem, setSecureItem } from './secureStorage';

const KEY_PROFILE = 'KEY_PROFILE';

// Get user profile from backend
export async function getProfile() {
  try {
    // Visiteur sans compte : rien à demander au serveur, seulement la copie du téléphone.
    const invite = typeof getTokens === 'function' && !(await getTokens())?.access;
    const data = invite ? null : await apiGet('/users/get-users-profile/');
    if (data && (data.id || data.user)) {
      const user = data.user || data;
      const profile = {
        id: user.id,
        username: user.username,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        pseudo: user.username,
        prenom: user.firstName,
        nom: user.lastName,
        phone: user.phone,
        photo: user.profileImage || null,
        gender: user.gender,
        dob: user.dob,
        address: user.manualAddress?.address1 || '',
        addressSupplement: user.manualAddress?.address2 || '',
        city: user.manualAddress?.city || '',
        postalCode: user.manualAddress?.postalCode || '',
        country: user.manualAddress?.country || '',
        role: user.role_name || user.role || 'user',
      };
      await setSecureItem(KEY_PROFILE, JSON.stringify(profile));
      return profile;
    }
  } catch {
    console.log('Failed to fetch profile from backend, using local cache');
  }

  // Fallback to local profile
  const raw = await getSecureItem(KEY_PROFILE);
  return raw ? JSON.parse(raw) : null;
}

// Identifiant du compte connecté (posé à la connexion dans KEY_AUTH).
// La vue /users/update-profile/ n'accepte que PUT et exige `?id=<id>`.
async function currentUserId() {
  try {
    const raw = await getSecureItem('KEY_AUTH');
    const auth = raw ? JSON.parse(raw) : null;
    return auth && auth.id ? auth.id : null;
  } catch {
    return null;
  }
}

// Update profile on backend
export async function updateProfile(profileData) {
  const userId = await currentUserId();
  if (!userId) return { success: false, message: 'Update failed' };
  const data = await apiPut(`/users/update-profile/?id=${encodeURIComponent(userId)}`, {
    firstName: profileData.prenom || profileData.firstName,
    lastName: profileData.nom || profileData.lastName,
    username: profileData.pseudo || profileData.username,
    email: profileData.email,
    phone: profileData.phone,
  });

  if (data.status || data.id) {
    // Update local cache
    const current = await getProfile();
    const updated = { ...current, ...profileData };
    await setSecureItem(KEY_PROFILE, JSON.stringify(updated));
    return { success: true, profile: updated };
  }

  // Détail du refus gardé : l'écran le traduit (cleRefusProfil), le message brut
  // du serveur n'est jamais affiché.
  return {
    success: false,
    message: data.message || 'Update failed',
    errors: data.errors,
    code: data.error_code || data.reason || (data.code_required ? 'code_required' : undefined),
  };
}

// Save the user's delivery address to the Marketplace backend,
// so it stays in sync with the address set on the website / user app.
export async function updateUserAddress(userId, address) {
  if (!userId) return { success: false };
  try {
    const data = await apiPut(`/users/update-profile/?id=${userId}`, {
      manualAddress: {
        address1: address.address || '',
        address2: address.addressSupplement || '',
        city: address.city || '',
        postalCode: address.postalCode || '',
        country: address.country || '',
      },
    });
    return { success: !!(data && (data.status || data.id || data.statusCode === 200)), data };
  } catch {
    return { success: false };
  }
}

// Upload profile photo
export async function uploadProfilePhoto(uri) {
  const formData = new FormData();
  formData.append('profileImage', {
    uri,
    type: 'image/jpeg',
    name: 'profile.jpg',
  });

  const userId = await currentUserId();
  if (!userId) return { status: false };
  const data = await apiUpload(
    `/users/update-profile/?id=${encodeURIComponent(userId)}`,
    formData,
    'PUT'
  );
  return data;
}

// Get/update address
export async function updateAddress(addressData) {
  const data = await apiPost('/users/get-automatic-address/', addressData);
  return data;
}

// Save user data locally (for offline support)
export async function saveUserDataLocally(key, data) {
  const authRaw = await getSecureItem('KEY_AUTH');
  if (!authRaw) return;
  let auth;
  try {
    auth = JSON.parse(authRaw);
  } catch {
    return;
  }
  if (!auth || typeof auth !== 'object') return;
  const userKey = 'USER_' + (auth.email || '').toLowerCase().replace(/[^a-z0-9]/g, '_');
  const savedRaw = await AsyncStorage.getItem(userKey + '_DATA');
  const saved = savedRaw ? JSON.parse(savedRaw) : {};
  saved[key] = data;
  await AsyncStorage.setItem(userKey + '_DATA', JSON.stringify(saved));
}
