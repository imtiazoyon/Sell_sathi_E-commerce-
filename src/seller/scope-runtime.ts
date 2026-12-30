export function createSellerScope(p:{state:{role:string|null;data:{role?:unknown;email?:unknown}};session:()=>{access_token:string;recovery?:boolean}|null;generation:()=>number;subject:(v:unknown)=>string|null}){
 return ()=>{const session=p.session(),state=p.state;return session&&!session.recovery&&state.role==='admin'&&state.data.role==='admin'&&state.data.email?JSON.stringify([p.generation(),p.subject(session.access_token),state.data.email,state.role]):null};
}
