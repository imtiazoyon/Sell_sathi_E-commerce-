import {PrismaClient,Prisma} from './generated/client/client';
import {PrismaPg} from '@prisma/adapter-pg';
export {Prisma,PrismaClient};
export function createDb(connectionString:string){
 if(!connectionString)throw Error('Database configuration missing');
 return new PrismaClient({adapter:new PrismaPg({connectionString,max:8,connectionTimeoutMillis:4000,idleTimeoutMillis:10000})});
}
let db:PrismaClient|undefined;
export function runtimeDb(){if(!db){const url=process.env.DATABASE_URL;if(!url)throw Error('Database configuration missing');db=createDb(url)}return db}
export function moneyMinor(value:string):Prisma.Decimal{if(!/^(0|[1-9][0-9]{0,19})$/.test(value))throw Error('Invalid minor-unit amount');return new Prisma.Decimal(value)}
