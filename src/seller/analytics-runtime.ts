import type {buildAnalytics} from './analytics.js';
import type {paintAnalytics} from '../ui/analytics.js';
export function createAnalytics(p:{buildAnalytics:typeof buildAnalytics;paintAnalytics:typeof paintAnalytics}){
 let selectedDays=30;
 function analyticsView(host:HTMLElement,snapshot:unknown,days=selectedDays){p.paintAnalytics(host,p.buildAnalytics(snapshot,days))}
 function handleAnalyticsClick(d:DOMStringMap,render:()=>void){const days=Number(d.analyticsDays);if(![7,30,90].includes(days))return false;selectedDays=days;render();return true;}
 function resetAnalytics(){selectedDays=30;}
 return {analyticsView,handleAnalyticsClick,resetAnalytics};
}
