/**
 * Re-export of the shared learning engine.
 *
 * The client (`src/lib/engine`) and the server (`functions/lib/engine`) both
 * import the same implementation, so the scoring, mastery, weakness, review
 * and recommendation logic cannot drift between the two.
 */

export * from '../../shared/engine/index.js';
