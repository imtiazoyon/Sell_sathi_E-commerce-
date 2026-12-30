import {state} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
// The server remains authoritative for role and revision; client guards prevent
// stale async work from painting or submitting under a different account.
import {createSellerScope} from './scope-runtime.js';
export const sellerScope=createSellerScope({state,session:()=>session,generation:()=>accountGeneration,subject});
