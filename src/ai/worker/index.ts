/**
 * Exceed Fighting System — Modern Planner Worker Barrel & Bootstrap
 */

export * from '../layer1/index.ts';
export * from '../layer2/index.ts';
export * from '../layer3/index.ts';
export * from '../calibration/index.ts';
export * from './protocol.ts';
export * from './runtime.ts';

import { attachWorkerGlobalListener } from './runtime.ts';

// Automatically bind `self.onmessage` when executed inside the inline Blob Web Worker.
attachWorkerGlobalListener();
