import React from 'react';
import { TouchableOpacity } from 'react-native';

const RepeatButton = ({ onPress, onLongAction, style, children, hitSlop, accessibilityLabel, accessibilityValue }) => {
  const intervalRef = React.useRef(null);
  const cbRef = React.useRef(onLongAction);
  React.useEffect(() => {
    cbRef.current = onLongAction;
  }, [onLongAction]);
  React.useEffect(
    () => () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    },
    []
  );
  const startRepeat = () => {
    // Tout de suite : un appui un peu lent (200 à 280 ms) annule onPress et ne ferait rien sinon.
    cbRef.current();
    intervalRef.current = setInterval(() => {
      cbRef.current();
    }, 80);
  };
  const stopRepeat = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };
  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={startRepeat}
      onPressOut={stopRepeat}
      delayLongPress={200}
      style={style}
      hitSlop={hitSlop || { top: 10, bottom: 10, left: 8, right: 8 }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValue}
    >
      {children}
    </TouchableOpacity>
  );
};

export default RepeatButton;
