// Market entrypoint. Routes, event dispatch, account restoration and polling
// are independently maintained under app/. Boot order is deliberate.
import {registerRenderer} from './core/ui.js';
import {render,nav,registerHistory} from './app/router.js';
import {registerEvents} from './app/events.js';
import {restoreSession} from './app/bootstrap.js';
import {startOrderPolling} from './app/order-polling.js';
export {render,nav};

registerRenderer(render);
registerEvents();
registerHistory();
restoreSession();
startOrderPolling();
