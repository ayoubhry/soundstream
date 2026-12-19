import { render } from 'solid-js/web';

import './styles.css';
import { App } from './App';

import type { MiniPlayerApi } from './types';

declare global {
  interface Window {
    miniPlayerApi: MiniPlayerApi;
  }
}

const root = document.getElementById('root');
if (root) {
  render(() => <App />, root);
}
