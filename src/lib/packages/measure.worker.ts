/** Solves one circuit away from the page, so a long sweep never holds up typing. */
import { measure } from './measure.ts';

globalThis.onmessage = ({ data }: MessageEvent<string>) => globalThis.postMessage(measure(data));
