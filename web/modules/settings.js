import { state } from './state.js';
import { esc, pretty, run } from './ui.js';
import { doAction } from './api.js';
export const baseCfg = {
  hero_title: 'Discover more. Shop smarter.',
  hero_subtitle: '500 sample products, 24 categories. Explore Bangladesh’s test marketplace.',
  announcement: 'TEST STORE — No real payments or delivery',
  maintenance: false,
};

export const cfg = () => ({
  ...baseCfg,
  ...(state.data.settings || {}),
});

export function maintenanceView() {
  const c = cfg();
  return (
    '<div class="panel"><h2>Website maintenance</h2><p class="muted">Update the storefront banner and announcement, or temporarily pause test checkout. Changes appear immediately in the buyer view.</p><form class="form" data-form="site-settings"><label>Banner title<input name="hero_title" maxlength="80" required value="' +
    esc(c.hero_title) +
    '"></label><label>Banner subtitle<input name="hero_subtitle" maxlength="160" required value="' +
    esc(c.hero_subtitle) +
    '"></label><label>Store announcement<input name="announcement" maxlength="100" required value="' +
    esc(c.announcement) +
    '"></label><label class="row"><input name="maintenance" type="checkbox" ' +
    (c.maintenance ? 'checked' : '') +
    ' style="width:auto"> Pause checkout (maintenance mode)</label><button class="primary">Save website settings</button></form><div class="row" style="margin:14px 0"><button data-refresh>Refresh storefront data</button><button data-admin="products">Manage product visibility</button><button data-codes>View test access codes</button></div><h3>Recent audit</h3>' +
    (state.data.audit.length
      ? state.data.audit
          .map(
            (a) =>
              '<div class="order"><b>' +
              esc(pretty(a.kind)) +
              '</b><small>' +
              esc(new Date(a.created_at).toLocaleString()) +
              '</small></div>',
          )
          .join('')
      : '<p class="muted">No actions recorded.</p>') +
    '</div>'
  );
}

export function handleSettingsSubmit(f, d) {
  if (f.dataset.form === 'site-settings') {
    run(() =>
      doAction('site_update', {
        hero_title: String(d.get('hero_title')).trim(),
        hero_subtitle: String(d.get('hero_subtitle')).trim(),
        announcement: String(d.get('announcement')).trim(),
        maintenance: d.has('maintenance'),
      }),
    );
    return true;
  }
  return false;
}
