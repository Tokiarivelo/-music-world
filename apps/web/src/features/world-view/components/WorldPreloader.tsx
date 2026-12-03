'use client';

import { useEffect } from 'react';
import { preloadModels, preloadRuntime } from '@/xr/preload';

/** Renders nothing: warms the 3D runtime and the model files in idle time once the shell is shown. */
export function WorldPreloader() {
  useEffect(() => {
    preloadRuntime();
    preloadModels();
  }, []);
  return null;
}
