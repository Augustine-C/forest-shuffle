import { useState } from 'react';

// Only a deliberate switch changes the device preference. The E preview
// can still be opened directly without altering an existing player's choice.
const preference = 'forest_shuffle_art';

export function useForestStyle() {
  const [painted, setPainted] = useState(() =>
    new URLSearchParams(location.search).get('style') === 'E' || localStorage.getItem(preference) !== 'original');
  function choose(value: boolean) {
    setPainted(value);
    localStorage.setItem(preference, value ? 'E' : 'original');
  }
  return [painted, choose] as const;
}
