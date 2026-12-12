import React from "react";
import { View, TouchableOpacity } from "react-native";
import { Ionicons } from "../ui/IoniconsSens";
import { styles } from "./styles";
import { MARCHE } from '../ui/marche';

export const Square = ({ value, onPress }) => (
  <TouchableOpacity onPress={onPress} hitSlop={{ top: 9, bottom: 9, left: 9, right: 9 }} style={[styles.square, value && styles.squareOn]}>
    {value ? <Ionicons name="checkmark" size={14} color={MARCHE.surAccent} /> : null}
  </TouchableOpacity>
);
export const Radio = ({ value, onPress, style }) => {
  const Cmp = onPress ? TouchableOpacity : View;
  return (
    <Cmp onPress={onPress} style={[styles.radioOuter, value && { borderColor: MARCHE.accent, backgroundColor: MARCHE.accent }, style]}>
      {value ? <Ionicons name="checkmark" size={14} color={MARCHE.surAccent} /> : null}
    </Cmp>
  );
};
