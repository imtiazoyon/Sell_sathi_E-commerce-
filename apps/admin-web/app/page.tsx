import {Shell,PlatformOverview,defaultSection} from '@marketpro/web-ui';
export default function Home(){const section=defaultSection('admin');return <Shell role="admin" section={section}><PlatformOverview/></Shell>}
