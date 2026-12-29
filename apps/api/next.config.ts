import type {NextConfig} from 'next';
const config:NextConfig={transpilePackages:['@marketpro/db','@marketpro/contracts'],serverExternalPackages:['@prisma/adapter-pg','pg'],devIndicators:false,poweredByHeader:false};
export default config;
