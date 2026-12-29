import {Shell,SellerFinance,defaultSection} from '@marketpro/web-ui';
export default function Home(){const section=defaultSection('seller');return <Shell role="seller" section={section}><SellerFinance mode="dashboard"/></Shell>}
