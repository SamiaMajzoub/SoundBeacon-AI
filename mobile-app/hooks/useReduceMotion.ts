import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

// Reanimated's useReducedMotion only reads the setting at startup, this one updates live.
export function useReduceMotion(): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setEnabled);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setEnabled);
    return () => subscription.remove();
  }, []);
  return enabled;
}
