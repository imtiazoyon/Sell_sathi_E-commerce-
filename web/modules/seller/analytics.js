import {buildAnalytics} from './typed/analytics-model.js';
import {paintAnalytics,unmountAnalytics} from './typed/analytics-react.js';
export {buildAnalytics,itemNet,amountDue} from './typed/analytics-model.js';
export {unmountAnalytics};
let selectedDays=30;
export function analyticsView(host,snapshot,days=selectedDays){paintAnalytics(host,buildAnalytics(snapshot,days))}
export function handleAnalyticsClick(d,render){const days=Number(d.analyticsDays);if(![7,30,90].includes(days))return false;selectedDays=days;render();return true;}
export function resetAnalytics(){selectedDays=30;}
