import { state } from '../core/state.js';
import { esc, pretty, run } from '../core/ui.js';
import { doAction } from '../core/api.js';
export const baseCfg = {
  hero_title: 'Discover more. Shop smarter.',
  hero_subtitle: 'Explore our curated catalog across 24 categories.',
  announcement: 'Catalog preview · Payments and delivery are not available',
  maintenance: false,
};

export const cfg = () => {
 const current={...baseCfg,...(state.data.settings||{})};
 // Map only the old built-in defaults; preserve administrator-authored settings.
 if(current.hero_subtitle==='500 sample products, 24 categories. Explore Bangladesh’s test marketplace.')current.hero_subtitle=baseCfg.hero_subtitle;
 if(current.announcement==='TEST STORE — No real payments or delivery')current.announcement=baseCfg.announcement;
 return current;
};

export function maintenanceView() {
  const c = cfg();
  return (
    '<div class="panel"><h2>Website maintenance</h2><p class="muted">Update the storefront banner and announcement, or temporarily pause checkout. Changes appear immediately in the buyer view.</p><form class="form" data-form="site-settings"><label>Banner title<input name="hero_title" maxlength="80" required value="' +
    esc(c.hero_title) +
    '"></label><label>Banner subtitle<input name="hero_subtitle" maxlength="160" required value="' +
    esc(c.hero_subtitle) +
    '"></label><label>Store announcement<input name="announcement" maxlength="100" required value="' +
    esc(c.announcement) +
    '"></label><label class="row"><input name="maintenance" type="checkbox" ' +
    (c.maintenance ? 'checked' : '') +
    ' style="width:auto"> Pause checkout (maintenance mode)</label><button class="primary">Save website settings</button></form><div class="row" style="margin:14px 0"><button data-refresh>Refresh storefront data</button><button data-admin="products">Manage product visibility</button></div><h3>Recent audit</h3>' +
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
