export function createAnalytics(p) {
    let selectedDays = 30;
    function analyticsView(host, snapshot, days = selectedDays) { p.paintAnalytics(host, p.buildAnalytics(snapshot, days)); }
    function handleAnalyticsClick(d, render) { const days = Number(d.analyticsDays); if (![7, 30, 90].includes(days))
        return false; selectedDays = days; render(); return true; }
    function resetAnalytics() { selectedDays = 30; }
    return { analyticsView, handleAnalyticsClick, resetAnalytics };
}
