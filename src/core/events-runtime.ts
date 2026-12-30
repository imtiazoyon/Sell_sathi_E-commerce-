type Click=(e:MouseEvent,d:DOMStringMap)=>unknown;type Submit=(form:HTMLFormElement,data:FormData)=>unknown;type Input=(e:Event)=>unknown;
type Port=Record<'handleCouponClick'|'handleEngagementClick'|'handleSavedAddressClick'|'handleAuthClick'|'handleCatalogClick'|'handleCartClick'|'handleAdminClick'|'handleProductsClick'|'handleOrdersClick'|'handleAgentClick',Click>&Record<'handleCouponSubmit'|'handleEngagementSubmit'|'handleSavedAddressSubmit'|'handleCheckoutSubmit'|'handleChatSubmit'|'handleCatalogSubmit'|'handleAuthSubmit'|'handleAdminSubmit'|'handleAgentSubmit'|'handleSettingsSubmit'|'handleProductsSubmit',Submit>&Record<'handleChatInput'|'handleCouponInput'|'handleCheckoutInput'|'handleCatalogChange'|'handleCartChange'|'handleCheckoutChange',Input>&{state:{role:'buyer'|'admin'|null;busy:boolean;productQuestion:unknown};session:()=>{recovery?:boolean}|null;openVoiceDemo:()=>unknown;closeModal:()=>void;handleProductDetailClick:(d:DOMStringMap)=>unknown;handleChatClick:(d:DOMStringMap)=>unknown;product:(id:unknown)=>{active:unknown;title:string;id:number}|null|undefined;run:(job:()=>Promise<unknown>)=>unknown;refresh:()=>Promise<unknown>;requestRender:()=>void;toast:(s:string)=>void;nav:(page:unknown)=>void};
export function registerMarketEvents(p:Port){
const {openVoiceDemo,handleCouponClick,handleCouponSubmit,handleCouponInput,handleEngagementClick,handleEngagementSubmit,handleSavedAddressClick,handleSavedAddressSubmit,handleSettingsSubmit,run,requestRender,closeModal,toast,state,handleAuthClick,handleAuthSubmit,handleProductDetailClick,product,handleCatalogClick,handleCatalogSubmit,handleCatalogChange,handleCheckoutSubmit,handleCheckoutChange,handleCheckoutInput,handleCartClick,handleCartChange,handleAdminClick,handleAdminSubmit,refresh,handleProductsClick,handleProductsSubmit,handleOrdersClick,handleAgentClick,handleAgentSubmit,handleChatClick,handleChatInput,handleChatSubmit,nav}=p;

  document.addEventListener('click', (e) => {
    const button=e.target instanceof Element?e.target.closest<HTMLElement>('button,a[data-product]'):null;
    if(!button||!button.isConnected||button instanceof HTMLButtonElement&&button.disabled)return;
    const d = button.dataset;
    if (d.close !== undefined || d.detailStore !== undefined) {
      closeModal();
      return;
    }
    if (state.busy) return;
    if (d.voiceDemoOpen!==undefined){openVoiceDemo();return;}
    if(p.session()?.recovery){if(d.logout!==undefined)handleAuthClick(e,d);return;}
    if (d.nav) {
      if(d.nav==='chat'&&state.role==='buyer'&&d.productQuestion){
        const p=product(d.productQuestion);
        if(p?.active)state.productQuestion='I have a question about '+p.title+' (SKU #'+p.id+'): ';
      }
      nav(d.nav);
      return;
    }
    if (
      handleProductDetailClick(d) || handleCouponClick(e,d) || handleEngagementClick(e,d) || handleSavedAddressClick(e,d) || handleChatClick(d) ||
      handleCatalogClick(e, d) ||
      handleCartClick(e, d) ||
      handleAuthClick(e, d) ||
      handleAdminClick(e, d) ||
      handleProductsClick(e, d) ||
      handleOrdersClick(e, d)
    )
      return;
    if (d.refresh !== undefined) {
      run(async () => {
        await refresh();
        requestRender();
        toast('Data refreshed');
      });
      return;
    }
    handleAgentClick(e, d);
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.busy) return;
    const f=e.target;if(!(f instanceof HTMLFormElement)||!f.isConnected)return;
    const d=new FormData(f,e.submitter||undefined);
    if(p.session()?.recovery){if(f.dataset.form==='account-reset')handleAuthSubmit(f,d);return;}
    handleCouponSubmit(f,d) || handleEngagementSubmit(f,d) || handleSavedAddressSubmit(f,d) || handleCheckoutSubmit(f,d) ||
    handleChatSubmit(f,d) ||
    handleCatalogSubmit(f, d) ||
      handleAuthSubmit(f, d) ||
      handleAdminSubmit(f, d) ||
      handleAgentSubmit(f, d) ||
      handleSettingsSubmit(f, d) ||
      handleProductsSubmit(f, d);
  });
  document.addEventListener('input',handleChatInput);
  document.addEventListener('input',handleCouponInput);
  document.addEventListener('input',handleCheckoutInput);
  document.addEventListener('change', (e) => {
    handleCatalogChange(e);
    handleCartChange(e);
    handleCheckoutChange(e);
  });
}
