import {requestRender,run,toast} from '../core/ui.js';
import {state} from '../core/state.js';
import {cfg} from './settings.js';
import {mutate,refresh} from '../core/api.js';
import {sellerScope} from './scope.js';
import {agentMessages,evaluateCommand,agentReceipt,paintTools} from './typed/seller-tools-react.js';
import {createSellerAgent} from './agent-runtime.js';
export const {agentView,askAgent,handleAgentClick,handleAgentSubmit}=createSellerAgent({state,requestRender,run,toast,cfg:()=>cfg(),mutate,refresh,sellerScope,agentMessages,evaluateCommand,agentReceipt,paintTools});
