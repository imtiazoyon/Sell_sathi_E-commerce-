import {BASE,KEY} from '../config.js';
import {createCallRecords} from './call-records-runtime.js';
export {validCallId,callOutcome,callDuration} from './call-records-runtime.js';
export const {recordCallStart,recordCallEnd}=createCallRecords(BASE,KEY);
