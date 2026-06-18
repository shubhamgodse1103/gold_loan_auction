// Node.js mock environment provider for GLAMS test runs
// Evaluated immediately upon import to ensure document/window are ready before other ESM imports load.

const dummyElement = {
  addEventListener: () => {},
  querySelector: () => dummyElement,
  querySelectorAll: () => [],
  classList: {
    add: () => {},
    remove: () => {},
    contains: () => false
  },
  style: {},
  getAttribute: () => "",
  setAttribute: () => "",
  removeAttribute: () => "",
  files: [],
  value: "",
  textContent: "",
  innerHTML: ""
};

global.window = {
  addEventListener: () => {},
  localStorage: {
    getItem: () => null,
    setItem: () => {},
    clear: () => {}
  }
};

global.document = {
  getElementById: (id) => {
    // Mock basic inputs
    if (id === 'cfg-overdue-days') return { ...dummyElement, value: '365' };
    if (id === 'cfg-emi-default') return { ...dummyElement, value: '3' };
    if (id === 'cfg-ltv-critical') return { ...dummyElement, value: '85' };
    if (id === 'cfg-notice-period') return { ...dummyElement, value: '14' };
    if (id === 'cfg-reserve-formula') return { ...dummyElement, value: '85avg30' };
    if (id === 'cfg-min-bidders') return { ...dummyElement, value: '3' };
    if (id === 'cfg-refund-mode') return { ...dummyElement, value: 'neft' };
    if (id === 'cfg-surplus-interest') return { ...dummyElement, value: '6.0' };
    return dummyElement;
  },
  querySelectorAll: () => [dummyElement],
  querySelector: () => dummyElement,
  addEventListener: () => {}
};

global.localStorage = global.window.localStorage;

// Suppress browser alerts
global.alert = (msg) => console.log(`[ALERT] ${msg}`);

export function mockEnvironment() {
  // Already initialized at module load
}
