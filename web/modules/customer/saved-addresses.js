import {state} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
import {rpc} from '../core/api.js';
import {run,toast} from '../core/ui.js';
import {mountAddressView,unmountAddressView,addressDraft,readAddressForm,addressChange,addressReceipt,decodeSavedAddresses} from './typed/checkout-react.js';

import {createSavedAddresses} from './saved-address-runtime.js';
export const {resetSavedAddresses,unmountSavedAddresses,mountSavedAddresses,handleSavedAddressClick,handleSavedAddressSubmit}=createSavedAddresses({state,session:()=>session,generation:()=>accountGeneration,subject,rpc,run,toast,mountAddressView,unmountAddressView,addressDraft,readAddressForm,addressChange,addressReceipt,decodeSavedAddresses});
