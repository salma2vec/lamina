import {createNotebook, parseNotebook, serializeNotebook} from './notebook.js';

export const STORAGE_KEY = 'lamina.studio.v1';
export const DESIGN_KEY = 'lamina.studio.design.v1';

/** A broken or newer saved file is preserved until the user explicitly recovers. */
export function loadNotebook(storage) {
  try {
    const source = storage.getItem(STORAGE_KEY);
    if (source === null) return {status: 'new', notebook: createNotebook(), raw: null};
    try { return {status: 'saved', notebook: parseNotebook(source), raw: source}; }
    catch (error) { return {status: 'blocked', notebook: null, raw: source, message: error.message}; }
  } catch (error) {
    return {status: 'unavailable', notebook: createNotebook(), raw: null, message: error.message};
  }
}

export function saveNotebook(storage, notebook, expectedRaw) {
  try {
    if (expectedRaw !== undefined && storage.getItem(STORAGE_KEY) !== expectedRaw) {
      return {ok: false, conflict: true, message: 'Another tab changed the saved notebook. Export this tab before choosing which copy to keep.'};
    }
    const raw = serializeNotebook(notebook);
    storage.setItem(STORAGE_KEY, raw);
    return {ok: true, raw};
  }
  catch (error) { return {ok: false, message: error.message}; }
}
