import React, { useEffect, useState } from "react";
import { Platform, TextInput } from "react-native";
import { styles } from "./styles";

export const QtyInput = ({ value, onCommit }) => {
  const [temp, setTemp] = useState(String(value ?? 1));
  useEffect(() => { setTemp(String(value ?? 1)); }, [value]);

  return (
    <TextInput
      value={temp}
      onChangeText={(t) => {
        const digits = (t || "").replace(/[^\d.,]/g, "");
        setTemp(digits);
      }}
      onEndEditing={() => {
        const n = parseFloat(String(temp).replace(',', '.'));
        const next = !temp || !isFinite(n) ? 1 : Math.max(1, Math.round(n * 100) / 100);
        onCommit(next);
        setTemp(String(next));
      }}
      keyboardType="decimal-pad"
      // Web : sans largeur, le champ prend sa taille intrinsèque (~155 px) et écrase le nom de l'article.
      // Largeur selon le contenu, comme sur mobile (minWidth 26 conservé) ; natif inchangé.
      style={Platform.OS === "web" ? [styles.qtyInput, { width: Math.max(26, temp.length * 8 + 6) }] : styles.qtyInput}
    />
  );
};
