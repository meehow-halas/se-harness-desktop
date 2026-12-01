import type { SehApi } from '../shared/api';

declare global {
  interface Window {
    seh: SehApi;
  }
}

export {};
