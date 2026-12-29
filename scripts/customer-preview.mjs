import {startCustomerServer} from '../tests/customer-web-server.mjs';
const server=await startCustomerServer();
for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>server.close(()=>process.exit(0)));
console.log('Customer preview listening on 127.0.0.1:8081');
