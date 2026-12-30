// Input-only projection. Passwords are never retained in the view model.
export type AuthTask='account-login'|'account-register'|'account-forgot'|'account-resend'|'account-reset';
export type AuthMode='login'|'register'|'forgot'|'resend';
export type AuthSubmission={task:'account-login';email:string;password:string}|{task:'account-register';email:string;password:string;name:string}|{task:'account-reset';password:string}|{task:'account-forgot'|'account-resend';email:string};
export type AccountRole='buyer'|'admin';
export function authTask(task:unknown):task is AuthTask{return typeof task==='string'&&['account-login','account-register','account-forgot','account-resend','account-reset'].includes(task)}
export function authSubmission(task:AuthTask,form:FormData,recovery:boolean):AuthSubmission{
 if(recovery!==(task==='account-reset'))throw Error('Request a fresh reset link.');
 const get=(key:string)=>{const v=form.get(key);return typeof v==='string'?v:''};
 const email=get('email').trim(),password=get('password');
 if(task!=='account-reset'&&(!email||email.length>254||!/^[^\s@]+@[^\s@]+$/.test(email)))throw Error('Enter a valid email address.');
 if(task==='account-forgot'||task==='account-resend')return {task,email};
 if(task!=='account-login'&&password!==get('confirm'))throw Error('Passwords do not match.');
 if(password.length<8||password.length>128)throw Error('Use a password with 8–128 characters.');
 if(task==='account-reset')return {task,password};
 if(task==='account-login')return {task,email,password};
 const name=get('name').trim();if(!name||name.length>100)throw Error('Enter your name.');
 return {task:'account-register',email,password,name};
}
export function accountIdentity(data:unknown,role:unknown):{role:AccountRole;name:string;email:string}|null{
 if(!data||typeof data!=='object'||Array.isArray(data)||(role!=='buyer'&&role!=='admin'))return null;
 const x=data as Record<string,unknown>;
 if(x.role!==role||typeof x.name!=='string'||typeof x.email!=='string'||!x.email.trim())return null;
 return {role,name:x.name,email:x.email};
}
