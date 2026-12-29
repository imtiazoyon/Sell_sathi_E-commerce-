import {proxyLocal} from "@marketpro/web-ui/api-proxy";
export const runtime="nodejs";export const dynamic="force-dynamic";
async function handle(req:Request,{params}:{params:Promise<{route:string[]}>}){return proxyLocal(req,"SELLER",(await params).route)}
export const GET=handle;export const POST=handle;

export const PATCH=handle;
