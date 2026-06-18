// Registry for module rendering functions to decouple circular dependencies
export const renderFuncs = {};

export function registerRenderer(viewName, renderFunc) {
  renderFuncs[viewName] = renderFunc;
}
