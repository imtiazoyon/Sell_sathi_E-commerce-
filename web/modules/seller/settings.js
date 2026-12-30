import {state} from '../core/state.js';
import {run,toast,requestRender} from '../core/ui.js';
import {mutate,refresh} from '../core/api.js';
import {sellerScope} from './scope.js';
import {baseCfg,websiteConfig,settingsSave,settingsReceipt,auditRows,paintTools} from './typed/seller-tools-react.js';
import {createSellerSettings} from './settings-runtime.js';
export const {cfg,maintenanceView,handleSettingsSubmit}=createSellerSettings({state,run,toast,requestRender,mutate,refresh,sellerScope,websiteConfig,settingsSave,settingsReceipt,auditRows,paintTools});
export {baseCfg};
