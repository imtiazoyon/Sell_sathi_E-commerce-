import {buildAnalytics} from './typed/analytics-model.js';
import {paintAnalytics,unmountAnalytics} from './typed/analytics-react.js';
export {buildAnalytics,itemNet,amountDue} from './typed/analytics-model.js';
export {unmountAnalytics};
import {createAnalytics} from './analytics-runtime.js';
export const {analyticsView,handleAnalyticsClick,resetAnalytics}=createAnalytics({buildAnalytics,paintAnalytics});
