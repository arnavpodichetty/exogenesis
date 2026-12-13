/**
 * Monaco bootstrap. Uses the editor core with all editor contributions
 * (find/replace, bracket matching, folding, suggest, hover…) but no bundled
 * languages: Exogenesis is the only language this editor needs.
 */
import 'monaco-editor/esm/vs/editor/edcore.main.js';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import { registerExogenesis } from './museLanguage';

(self as unknown as { MonacoEnvironment: monaco.Environment }).MonacoEnvironment = {
  getWorker: () => new EditorWorker(),
};

registerExogenesis(monaco);

export { monaco };
