// Classic- and module-script compatible entry point for cached older HTML.
import('./modules/main.js?v=maintainable-r1').catch((error) => {
  const app = document.getElementById('app');
  if (app) app.textContent = 'Could not load SalesSathi Market. Please refresh and retry.';
  console.error('SalesSathi Market failed to load', error);
});
