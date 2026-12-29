import {Shell,AuthPanel,defaultSection} from '@marketpro/web-ui';
export default function Login(){return <Shell role="admin" section={defaultSection('admin')}><AuthPanel role="ADMIN"/></Shell>}
