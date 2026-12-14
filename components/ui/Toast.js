import React from 'react';
import { Animated, Platform } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MARCHE, TAILLES } from './marche';
import TexteEquilibre from './TexteEquilibre';

// Accepts an optional `brand` color override to avoid a cross-file constant dependency.
const Toast = ({ visible, message, brand = MARCHE.terra }) => {
  const opacity = React.useRef(new Animated.Value(0)).current;
  const insets = React.useContext(SafeAreaInsetsContext);
  const natif = Platform.OS !== 'web';
  React.useEffect(() => {
    if (visible) {
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: natif }),
        Animated.delay(1200),
        Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: natif }),
      ]).start();
    }
  }, [visible, message, opacity, natif]);
  if (!visible) return null;
  return (
    <Animated.View
      pointerEvents="none"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={{
        position: 'absolute',
        top: (insets ? insets.top : 0) + 8,
        left: TAILLES.marge,
        right: TAILLES.marge,
        zIndex: 9999,
        backgroundColor: MARCHE.subtle,
        borderWidth: 1,
        borderColor: MARCHE.border,
        borderRadius: TAILLES.rayonCarte,
        minHeight: TAILLES.boutonPetit + 4,
        paddingVertical: 12,
        paddingHorizontal: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        opacity,
        shadowColor: '#000',
        shadowOpacity: 0.06,
        shadowOffset: { width: 0, height: 2 },
        shadowRadius: 6,
        elevation: 2,
      }}
    >
      <Ionicons name="checkmark-circle" size={20} color={brand} style={{ marginRight: 8, flexShrink: 0 }} />
      <TexteEquilibre numberOfLines={2} style={{ color: MARCHE.ink, fontWeight: '600', fontSize: 14, flexShrink: 1 }}>
        {message}
      </TexteEquilibre>
    </Animated.View>
  );
};

export default Toast;
