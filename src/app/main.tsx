import { render } from 'solid-js/web';

import './styles.css';
import { App } from './App';
import './types';

const root = document.getElementById('root');
if (root) {
  render(App, root);
}
