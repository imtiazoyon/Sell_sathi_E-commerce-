import {state} from '../core/state.js';
import {session,accountGeneration} from '../core/account-session.js';
import {subject} from '../core/auth-storage.js';
// The server remains authoritative for role and revision; client guards prevent
// stale async work from painting or submitting under a different account.
export function sellerScope(){
 return session&&!session.recovery&&state.role==='admin'&&state.data.role==='admin'&&state.data.email
  ?JSON.stringify([accountGeneration,subject(session.access_token),state.data.email,state.role]):null;
}
