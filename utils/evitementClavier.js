// Corrige le KeyboardAvoidingView de React Native dans toute l'app : ses méthodes
// sont remplacées une fois, au chargement de ce fichier par App.js.
//
// Celui d'origine anime sa marge avec LayoutAnimation, sans effet dès que
// Reanimated est chargé (voir utils/suivreClavier.js) : l'écran sautait d'un
// coup pendant que le clavier glissait (user 02/01/2027). Tout son calcul est
// gardé, seule la marge est animée autrement. Android et web : rien ne change.
import React, { useLayoutEffect } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { noterClavier, reglageClavier } from './suivreClavier';

const MargeAnimee = ({ vue, bas, style, ...props }) => {
  const marge = useSharedValue(bas);
  useLayoutEffect(() => {
    const reglage = reglageClavier();
    marge.value = reglage ? withTiming(bas, reglage) : bas;
  }, [bas, marge]);
  const anime = useAnimatedStyle(() => ({ paddingBottom: marge.value }));
  return <Animated.View ref={vue} {...props} style={[style, anime]} />;
};

const proto = KeyboardAvoidingView?.prototype;
if (Platform.OS === 'ios' && proto?.render && !proto._glisseAvecClavier) {
  proto._glisseAvecClavier = true;
  const { componentDidMount, componentWillUnmount, render } = proto;

  proto.componentDidMount = function () {
    // Avant l'écoute d'origine : la durée est connue quand la marge change.
    this._suivi = ['keyboardWillShow', 'keyboardWillHide'].map((nom) =>
      Keyboard.addListener(nom, noterClavier)
    );
    componentDidMount.call(this);
  };

  proto.componentWillUnmount = function () {
    this._suivi?.forEach((a) => a.remove());
    componentWillUnmount.call(this);
  };

  proto.render = function () {
    if (this.props.behavior !== 'padding') return render.call(this);
    const {
      behavior: _b,
      contentContainerStyle: _c,
      keyboardVerticalOffset: _k,
      enabled = true,
      onLayout: _o,
      ...props
    } = this.props;
    return (
      <MargeAnimee
        vue={this.viewRef}
        bas={enabled === true ? this.state.bottom : 0}
        onLayout={this._onLayout}
        {...props}
      />
    );
  };
}
