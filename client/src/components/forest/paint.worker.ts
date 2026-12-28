import { bakePaint } from './brush';

const pixels = bakePaint();
self.postMessage(pixels, { transfer:[pixels.brush.buffer, pixels.grain.buffer] });
