// Reanimated sans téléphone : valeurs posées directement, styles calculés une fois.
const React = require('react');
const vue = React.forwardRef((props, ref) => React.createElement('View', { ...props, ref }));
module.exports = {
  __esModule: true,
  default: { View: vue, createAnimatedComponent: (C) => C },
  ReduceMotion: { Never: 'never' },
  runOnJS: (f) => f,
  useAnimatedReaction: () => {},
  useAnimatedStyle: (f) => f(),
  useSharedValue: (v) => React.useRef({ value: v }).current,
  withTiming: (v) => v,
};
