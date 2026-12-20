// MIT WhiteBr1ck and contributors, see lib/LICENSE-agy
const helpers=()=>globalThis.__agyAccounts||null;
const stripTrailingZero=s=>s.replace(/\.0+$|(\.\d*[1-9])0+$/,'$1');
const FALLBACK_CURRENCY_META={
      USD:{code:'USD',symbol:'$',decimals:2,fallback:1,min:1,max:1,label:'USD ($)'},
      CNY:{code:'CNY',symbol:'¥',decimals:2,fallback:6.7,min:3,max:15,label:'CNY (¥)'},
      HKD:{code:'HKD',symbol:'HK$',decimals:2,fallback:7.8,min:4,max:16,label:'HKD (HK$)'},
      TWD:{code:'TWD',symbol:'NT$',decimals:2,fallback:32.5,min:15,max:65,label:'TWD (NT$)'},
      EUR:{code:'EUR',symbol:'€',decimals:2,fallback:0.92,min:0.4,max:2.5,label:'EUR (€)'},
      GBP:{code:'GBP',symbol:'£',decimals:2,fallback:0.79,min:0.35,max:2.0,label:'GBP (£)'},
      JPY:{code:'JPY',symbol:'¥',decimals:0,fallback:150,min:50,max:400,label:'JPY (¥)'},
      KRW:{code:'KRW',symbol:'₩',decimals:0,fallback:1380,min:600,max:3500,label:'KRW (₩)'},
      THB:{code:'THB',symbol:'฿',decimals:2,fallback:34.5,min:15,max:70,label:'THB (฿)'},
      SGD:{code:'SGD',symbol:'S$',decimals:2,fallback:1.34,min:0.6,max:3.0,label:'SGD (S$)'},
      CAD:{code:'CAD',symbol:'C$',decimals:2,fallback:1.38,min:0.6,max:3.0,label:'CAD (C$)'},
      AUD:{code:'AUD',symbol:'A$',decimals:2,fallback:1.54,min:0.7,max:3.5,label:'AUD (A$)'},
      BRL:{code:'BRL',symbol:'R$',decimals:2,fallback:5.8,min:2,max:15,label:'BRL (R$)'},
      TRY:{code:'TRY',symbol:'₺',decimals:2,fallback:34.5,min:5,max:200,label:'TRY (₺)'},
      VND:{code:'VND',symbol:'₫',decimals:0,fallback:25400,min:10000,max:60000,label:'VND (₫)'},
      RUB:{code:'RUB',symbol:'₽',decimals:2,fallback:96,min:20,max:400,label:'RUB (₽)'}
    };
const currencyMeta=(globalThis.__agyCurrencyMeta&&typeof globalThis.__agyCurrencyMeta==='object')?globalThis.__agyCurrencyMeta:FALLBACK_CURRENCY_META;
const activeCurrency=()=>{const c=env.options?.()?.currency;return Object.hasOwn(currencyMeta,c)?c:'USD';};
const activeRateFor=cur=>{
      if(cur==='USD')return 1;
      const m=Object.hasOwn(currencyMeta,cur)?currencyMeta[cur]:null;
      if(!m)return 1;
      const r=env.fxRates?.()?.[cur]??(cur==='CNY'?env.fxRate?.():null);
      return typeof r==='number'&&Number.isFinite(r)&&r>0&&r>=m.min&&r<=m.max?r:m.fallback;
    };
const n=value=>{
      if(value==null||!Number.isFinite(Number(value)))return '-';
      const v=Number(value),opts=env.options?.()||{};
      if(opts.tokenUnit==='zh'){
        const abs=Math.abs(v),wan=opts.language==='zh-TW'?'萬':'万',yi=opts.language==='zh-TW'?'億':'亿';
        if(abs>=1e8)return `${stripTrailingZero((v/1e8).toFixed(2))}${yi}`;
        if(abs>=1e4)return `${stripTrailingZero((v/1e4).toFixed(abs>=1e6?1:2))}${wan}`;
        return String(Math.round(v));
      }
      return new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(v);
    };
const money=value=>{
      if(value==null||!Number.isFinite(Number(value)))return '-';
      const cur=activeCurrency();
      const meta=currencyMeta[cur]||currencyMeta.USD;
      const amt=Number(value)*activeRateFor(cur);
      const abs=Math.abs(amt),sign=amt<0?'-':'',sym=meta.symbol;
      if(meta.decimals===0){
        if(abs===0)return `${sym}0`;
        if(abs>=1)return `${sign}${sym}${Math.round(abs).toLocaleString('en-US')}`;
        if(abs>=0.01)return `${sign}${sym}${stripTrailingZero(abs.toFixed(2))}`;
        return `${sign}< ${sym}0.01`;
      }
      return `${sign}${sym}${abs.toFixed(abs!==0&&abs<0.01?4:2)}`;
    };
const pad2=v=>String(v).padStart(2,'0');
const time=value=>{if(!value)return '-';const d=new Date(value);return Number.isFinite(d.getTime())?`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`:'-';};
const icon=(name,size=16,extra={})=>h(dq,{name:({token:'stacks',payments:'receipt_long',swap_horiz:'compare_arrows',expand_more:'keyboard_arrow_down',delete_sweep:'cleaning_services'})[name]||name,size,...extra});
const emptyRows=[];
const emptyCapabilities=[];
const useScopedData=(select,deps=[])=>{
      const snapshot=useMemo(()=>{
        let hasRev=false,lastRev,previous,version=0;
        return ()=>{
          const rev=typeof env.revision==='function'?env.revision():undefined;
          if(rev!==undefined&&hasRev&&Object.is(rev,lastRev))return version;
          const next=select();
          lastRev=rev;
          hasRev=rev!==undefined;
          if(!previous||next.length!==previous.length||next.some((value,index)=>!Object.is(value,previous[index]))){previous=next;version++;}
          return version;
        };
      },deps);
      return typeof env.subscribe==='function'?R.useSyncExternalStore?.(env.subscribe,snapshot):0;
    };
const button=(label,onClick,extra={})=>h(Uy,{variant:'ghost',size:'sm',onClick,...extra},t(label));
const section=(title,children)=>h(VP,{title:t(title)},children);
const card=(title,children,right)=>h('section',{className:'pt-card'},h('div',{className:'pt-card-head'},typeof title==='string'?h('h2',null,t(title)):title,right),children);
function positionTabIndicator(nav,animate=false){
      const selected=nav?.querySelector('[aria-current="page"]');
      if(!selected?.offsetWidth)return;
      nav.toggleAttribute('data-tab-moving',animate&&nav.hasAttribute('data-tab-indicator'));
      nav.style.setProperty('--pt-tab-x',`${selected.offsetLeft}px`);
      nav.style.setProperty('--pt-tab-y',`${selected.offsetTop}px`);
      nav.style.setProperty('--pt-tab-w',`${selected.offsetWidth}px`);
      nav.style.setProperty('--pt-tab-h',`${selected.offsetHeight}px`);
      nav.setAttribute('data-tab-indicator','');
    };
function useTabIndicator(value){
      const [nav,setNav]=R.useState(null);
      const useLayout=R.useLayoutEffect||R.useEffect;
      useLayout?.(()=>{positionTabIndicator(nav,true);},[nav,value]);
      useLayout?.(()=>{
        if(!nav||typeof ResizeObserver!=='function')return;
        const observer=new ResizeObserver(()=>positionTabIndicator(nav));
        observer.observe(nav);
        for(const tab of nav.children)observer.observe(tab);
        return()=>observer.disconnect();
      },[nav]);
      return setNav;
    };
function navigateTabs(event,index,items,onChange){
      const {key,currentTarget}=event;
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(key))return;
      event.preventDefault();
      const next=key==='Home'?0:key==='End'?items.length-1:(index+(key==='ArrowRight'?1:-1)+items.length)%items.length;
      onChange(items[next][0]);
      currentTarget.parentElement?.children?.[next]?.focus?.();
    };
function Tabs({value,onChange,items,testId}){
      const indicatorRef=useTabIndicator(value);
      return h('nav',{ref:indicatorRef,className:'agy-pill pt-tabs','aria-label':'Powertools','data-testid':testId},
        ...items.map(([key,label],index)=>h('button',{
          key,type:'button',className:'agy-pill pt-tab',
          'aria-current':value===key?'page':undefined,
          'data-testid':testId==='agy-page-tabs'?`agy-tab-${key}`:undefined,
          onClick:()=>onChange(key),onKeyDown:event=>navigateTabs(event,index,items,onChange)
        },t(label))));
    };
function Select({value,onChange,label,items,testId,disabled=false,preserveValueText=false}){const selected=items.find(([key])=>String(key)===String(value));const display=name=>typeof name!=='string'||preserveValueText||Object.values(globalThis.__agyLanguages || {}).includes(name)?name:t(name);if(disabled)return h('button',{type:'button',disabled:true,'aria-label':t(label),'data-testid':testId,className:'agy-field pt-field'},h('span',null,display(selected?.[1]||label)),icon('expand_more'));return h(kT,null,h(lT,{asChild:true},h('button',{type:'button','aria-label':t(label),'data-testid':testId,className:'agy-field pt-field'},h('span',{translate:preserveValueText&&selected?.[0]?'no':undefined},display(selected?.[1]||label)),icon('expand_more'))),h(mT,{align:'end',className:'min-w-44 max-h-80 overflow-y-auto'},...items.map(([key,name,tip])=>h(nT,{key,selected:String(key)===String(value),onClick:()=>onChange(key),'data-testid':testId?`${testId}-${key}`:undefined,'data-pt-tip':tip||undefined,translate:preserveValueText&&key?'no':undefined},display(name)))));};
function CalendarDropdown({value,onChange,options:choices,...props}){const year=String(props['aria-label']||'').toLowerCase().includes('year')||Number(value)>31;return h(Select,{value,onChange:next=>onChange?.({target:{value:String(next)}}),label:year?text('选择年份','Choose year'):text('选择月份','Choose month'),items:choices.filter(option=>!option.disabled).map(option=>[option.value,option.label]),testId:year?'agy-calendar-year':'agy-calendar-month'});};
function DateRangePicker({start,end,onChange}){const [open,setOpen]=R.useState(false),Calendar=globalThis.__agyLoadCalendar?.().DateRangeCalendar,from=start?new Date(start+'T00:00:00'):undefined,to=end?new Date(end+'T00:00:00'):undefined,label=from&&to?`${from.toLocaleDateString(env.options().language)} - ${to.toLocaleDateString(env.options().language)}`:text('选择日期范围','Select date range'),key=date=>`${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;return h(HC,{open,onOpenChange:setOpen,placement:'bottom-start'},h(IC,{asChild:true},h('button',{type:'button',className:'agy-field pt-field','data-testid':'agy-date-range','aria-label':text('选择日期范围','Select date range')},icon('schedule'),h('span',null,label))),h(JC,{className:'!w-auto p-0 max-w-[calc(100vw-32px)] pt-popover-card','data-testid':'agy-date-range-popup','aria-label':text('日期范围','Date range'),role:'dialog'},Calendar&&h(Calendar,{value:from&&to?{from,to}:undefined,language:env.options().language,Dropdown:CalendarDropdown,Chevron:({orientation})=>icon(orientation==='left'?'chevron_left':'chevron_right'),onComplete:range=>{onChange(key(range.from),key(range.to));setOpen(false);}})));};
function Tip({label,children}){const id=R.useId();return h(R.Fragment,null,h('span',{'data-tooltip-id':id,tabIndex:0},children),h(Sy,{id},label));};
function Refresh({onClick,busy,label='刷新数据',testId}){return h(Uy,{variant:'ghost',size:'icon-lg',onClick,disabled:busy,'aria-busy':busy||undefined,tooltip:t(label),'aria-label':t(label),'data-testid':testId,className:'rounded-full border border-border'},icon('refresh',18,{className:busy?'pt-refresh-icon animate-spin':'pt-refresh-icon'}));};
function Spark({values}){
      const points=values.length>1?values:[values[0]??0,values[0]??0];
      const rawMax=Math.max(0,...points),max=rawMax>0?rawMax:1,line=points.map((value,index)=>`${index/(points.length-1)*300},${34-Math.max(0,value)/max*30}`).join(' ');
      return h('svg',{viewBox:'0 0 300 36',className:'pt-spark',preserveAspectRatio:'none','aria-hidden':true},
        h('polygon',{points:`0,36 ${line} 300,36`,fill:'currentColor',opacity:.08}),
        h('polyline',{points:line,fill:'none',stroke:'currentColor',strokeWidth:1.5,vectorEffect:'non-scaling-stroke'}));
    };
const readBucketFraction=b=>{const raw=b?.remaining?.case==='remainingFraction'?b.remaining.value:b?.remainingFraction;return typeof raw==='number'&&Number.isFinite(raw)?Math.max(0,Math.min(1,raw)):null;};
const readBucketResetMs=(b,frac=readBucketFraction(b))=>{if(frac!=null&&frac>=1&&b?.description==='')return null;return D?.timestampToMs?D.timestampToMs(b?.resetTime??b?.resetTimeMs):(Number.isFinite(b?.resetTimeMs)?b.resetTimeMs:(b?.resetTime?.seconds!=null?Number(b.resetTime.seconds)*1000+Math.floor((Number(b.resetTime.nanos)||0)/1e6):null));};
const readWeeklyPace=(b,now=Date.now())=>{
      const fn=globalThis.__agyQuota?.weeklyPaceSummary||globalThis.__agyAccounts?.weeklyPaceSummary;
      return typeof fn==='function'?fn(b,now):null;
    };
const normalizeLiveGroups=rawGroups=>(Array.isArray(rawGroups)?rawGroups:[]).filter(g=>g&&typeof g==='object').map(g=>({
      displayName:typeof g.displayName==='string'?g.displayName:'',
      buckets:(Array.isArray(g.buckets)?g.buckets:[]).filter(b=>b&&b.disabled!==true).map(b=>{
        const remainingFraction=readBucketFraction(b);
        return{bucketId:String(b.bucketId||''),window:b.window==='weekly'||/weekly/i.test(b.bucketId||'')?'weekly':'5h',remainingFraction,resetTimeMs:readBucketResetMs(b,remainingFraction)};
      })
    }));
const resolveEffectiveActiveAccount=(store,cap,{fallbackFirst=false}={})=>{
      const accounts=Array.isArray(store?.accounts)?store.accounts:emptyRows;
      const capEmail=String(cap?.email||'').trim().toLowerCase();
      const capMatched=capEmail?accounts.find(a=>String(a?.email||'').trim().toLowerCase()===capEmail)||null:null;
      const stored=!capEmail&&!store?.switchPending?accounts.find(a=>a.id===store?.activeId)||null:null;
      const active=capMatched||stored||(!capEmail&&!store?.switchPending&&fallbackFirst?accounts[0]||null:null);
      return{accounts,capEmail,capMatched,active};
    };
const windowCredentialMismatch=(store,capEmail)=>{
      const mismatch=store?.credentialMismatch;
      if(!mismatch)return null;
      const uiEmail=String(mismatch.uiEmail||'').trim().toLowerCase();
      if(capEmail)return !uiEmail||uiEmail===capEmail?mismatch:null;
      return mismatch.afterSwitch?mismatch:null;
    };
const isAccountPrivacy=()=>Boolean(env.options?.()?.accountPrivacyMode);
const maskAccountEmail=raw=>{
      const clean=String(raw||'').trim();
      if(!clean)return '';
      const at=clean.indexOf('@');
      if(at<=0)return clean.length<=2?'***':`${clean.slice(0,2)}***`;
      const local=clean.slice(0,at),domain=clean.slice(at+1);
      const maskedLocal=local.length>=3?`${local.slice(0,2)}***`:local.length===2?`${local[0]}***`:'***';
      return domain?`${maskedLocal}@${domain}`:maskedLocal;
    };
const shownAccountEmail=(raw,masked=isAccountPrivacy())=>masked?maskAccountEmail(raw):String(raw||'');
const credentialMismatchBannerText=(store,mismatch)=>{
      if(!mismatch)return '';
      const masked=isAccountPrivacy();
      if(mismatch.afterSwitch&&mismatch.targetEmail){
        const targetLabel=shownAccountEmail(mismatch.targetEmail,masked);
        if(mismatch.quarantined){
          return `${text('目标账号的凭据登录到了其他账号，已自动隔离。请移除目标账号，或通过“添加账号”重新登录。','Powertools automatically quarantined the saved credentials because they matched a different account. Remove the selected account or click "Add account" to sign in again.')} (${targetLabel})`;
        }
        const reason=String(mismatch.reason||'').trim();
        if(reason==='credential-writers-still-running'){
          return `${text('上次切号已中止：检测到外部凭据进程（如 agy CLI 或其他编辑器插件拉起的 language_server）仍在运行，请关闭后重试','Powertools stopped the account switch because another process may update your credentials. Close the process (for example, the agy CLI or another editor’s language_server) and try again.')} (${targetLabel})`;
        }
        if(reason==='profile-cleanup-failed'){
          return `${text('上次切号未生效：配置文件（app_storage.json 或凭据作用域缓存）被其他进程占用锁定，请关闭占用程序后重试','Powertools could not switch accounts because another process locked app_storage.json or the credential scope files. Close the application using those files and try again.')} (${targetLabel})`;
        }
        if(reason==='elevated-process-running'){
          return `${text('上次切号已中止：存在以管理员权限运行的客户端或 language_server 进程无法自动关闭，请手动退出后重试','Powertools could not close Antigravity or language_server because it was running as Administrator. Close it manually and try switching accounts again.')} (${targetLabel})`;
        }
        if(reason==='credential-readback-mismatch'){
          return `${text('上次切号未生效：系统凭据写入后立即校验不一致（可能被外部 CLI 或第三方工具覆写），请关闭相关工具后重试','Powertools could not verify the credentials it just saved. Another tool may have overwritten them. Close any tools that manage these credentials and try again.')} (${targetLabel})`;
        }
        return `${text('上次切号未生效，当前登录与目标账号不一致，请检查当前登录后重试','The account switch failed. You’re still signed in to a different account. Check which account is active and try again.')} (${targetLabel})`;
      }
      const ownerEmail=String(mismatch.credentialEmail||'').trim().toLowerCase();
      const owner=store?.accounts?.find(a=>String(a.email||'').trim().toLowerCase()===ownerEmail);
      const ownerName=owner?displayAccountName(owner,masked):'';
      const shownOwnerMail=shownAccountEmail(owner?.email||ownerEmail,masked);
      const label=ownerName&&ownerName.toLowerCase()!==ownerEmail&&ownerName.toLowerCase()!==shownOwnerMail.toLowerCase()?`${ownerName} (${shownOwnerMail})`:shownOwnerMail;
      if(label&&ownerEmail!==String(mismatch.uiEmail||'').trim().toLowerCase()){
        return text(`系统凭据属于 ${label}。当前窗口的账号未通过校验，实时额度已暂停。`,`System credentials belong to ${label}. The window account could not be verified. Live quota is paused.`);
      }
      return text('当前窗口的账号未通过凭据校验，实时额度已暂停。','The window account could not be verified. Live quota is paused.');
    };
const fuseActiveAccount=(acct,isActive,liveGroups,capEmail,capTier=null)=>{
      if(!acct||!isActive)return acct;
      const acctEmail=String(acct.email||'').trim().toLowerCase(),liveEmail=String(capEmail||'').trim().toLowerCase();
      if(liveEmail&&acctEmail&&liveEmail!==acctEmail)return acct;
      const hasLiveGroups=Array.isArray(liveGroups)&&liveGroups.length>0;
      const prevTier=acct.tier||{};
      const capHasIdOrName=Boolean(capTier&&(capTier.id||capTier.name));
      const capHasEnrichment=Boolean(capTier&&(capTier.upgradeSubscriptionText||capTier.upgradeSubscriptionUri||capTier.multiplier));
      const prevHasIdOrName=Boolean(prevTier.id||prevTier.name);
      const tierIdentityChanged=capHasIdOrName&&(
        !prevHasIdOrName
        ||(Boolean(capTier.id)&&Boolean(prevTier.id)&&capTier.id!==prevTier.id)
        ||(Boolean(capTier.name)&&Boolean(prevTier.name)&&capTier.name!==prevTier.name)
      );
      const useCapTier=Boolean(capTier&&(capHasEnrichment||tierIdentityChanged));
      const nextTier=useCapTier
        ?{
            ...capTier,
            ...(!capTier.id&&prevTier.id&&!tierIdentityChanged?{id:prevTier.id}:{}),
            ...(!capTier.name&&prevTier.name&&!tierIdentityChanged?{name:prevTier.name}:{})
          }
        :acct.tier;
      if(!hasLiveGroups&&nextTier===acct.tier)return acct;
      return{...acct,...(hasLiveGroups?{groups:liveGroups}:{}),...(nextTier!==acct.tier?{tier:nextTier}:{})};
    };
let geminiIconSeq=0;
const OFFICIAL_GEMINI_ICON_URL='https://www.gstatic.com/images/branding/productlogos/gemini_2026/v1/192px.svg';
const resolveOfficialGeminiIconSrc=()=>{
      try{
        const live=typeof document!=='undefined'?document.querySelector?.('[data-testid="model-selector-icon"][src*="gemini"]')?.getAttribute?.('src'):'';
        if(live&&/^https:\/\/www\.gstatic\.com\/images\/branding\/productlogos\/gemini/i.test(live))return live;
      }catch{}
      return OFFICIAL_GEMINI_ICON_URL;
    };
const GeminiSparkleIcon=({size=14}={})=>{
      const [fallback,setFallback]=R.useState?R.useState(false):[false,()=>{}];
      const uid=(typeof R.useId==='function'?R.useId():`g${++geminiIconSeq}`).replace(/[^a-zA-Z0-9_-]/g,'');
      if(!fallback){
        return h('img',{
          src:resolveOfficialGeminiIconSrc(),
          alt:'',
          'aria-hidden':true,
          draggable:false,
          referrerPolicy:'no-referrer',
          width:size,
          height:size,
          style:{width:size,height:size,objectFit:'contain'},
          onError:()=>setFallback(true)
        });
      }
      const clipId=`pt-gem-c-${uid}`,redId=`pt-gem-r-${uid}`,yelId=`pt-gem-y-${uid}`,grnId=`pt-gem-g-${uid}`;
      const starPath='M12 1.2C12 7.16 7.16 12 1.2 12C7.16 12 12 16.84 12 22.8C12 16.84 16.84 12 22.8 12C16.84 12 12 7.16 12 1.2Z';
      return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none','aria-hidden':true},
        h('defs',null,
          h('clipPath',{id:clipId},h('path',{d:starPath})),
          h('radialGradient',{id:redId,cx:'42%',cy:'10%',r:'44%'},
            h('stop',{offset:'0%',stopColor:'#EA4335'}),
            h('stop',{offset:'60%',stopColor:'#EA4335',stopOpacity:0.88}),
            h('stop',{offset:'100%',stopColor:'#EA4335',stopOpacity:0})),
          h('radialGradient',{id:yelId,cx:'8%',cy:'52%',r:'42%'},
            h('stop',{offset:'0%',stopColor:'#FBBC04'}),
            h('stop',{offset:'58%',stopColor:'#FBBC04',stopOpacity:0.9}),
            h('stop',{offset:'100%',stopColor:'#FBBC04',stopOpacity:0})),
          h('radialGradient',{id:grnId,cx:'42%',cy:'92%',r:'44%'},
            h('stop',{offset:'0%',stopColor:'#34A853'}),
            h('stop',{offset:'60%',stopColor:'#34A853',stopOpacity:0.88}),
            h('stop',{offset:'100%',stopColor:'#34A853',stopOpacity:0}))),
        h('g',{clipPath:`url(#${clipId})`},
          h('rect',{x:0,y:0,width:24,height:24,fill:'#4285F4'}),
          h('rect',{x:0,y:0,width:24,height:24,fill:`url(#${redId})`}),
          h('rect',{x:0,y:0,width:24,height:24,fill:`url(#${grnId})`}),
          h('rect',{x:0,y:0,width:24,height:24,fill:`url(#${yelId})`})));
    };
const MiniClockIcon=()=>h('svg',{width:10,height:10,viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:1.7,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
      h('circle',{cx:8,cy:8,r:6}),
      h('path',{d:'M8 4.8V8l2.2 1.4'}));
const isClaudeQuotaGroup=(group,H)=>{
      const key=group?.key||H?.quotaGroupMeta?.(group)?.key;
      if(key)return key==='claude';
      const name=String(group?.displayName||group?.shortName||'');
      return /claude|gpt|openai|\b3p\b/i.test(name);
    };
const filterVisibleQuotaGroups=(groups,hideClaude,H)=>{
      if(!hideClaude||!Array.isArray(groups))return Array.isArray(groups)?groups:[];
      const filtered=groups.filter(g=>!isClaudeQuotaGroup(g,H));
      return filtered.length>0?filtered:groups;
    };
const buildAccountQuotaSlots=(groups,{winMode='5h',hideClaude=false,H}={})=>{
      const visible=filterVisibleQuotaGroups(groups,hideClaude,H);
      if(!hideClaude){
        return visible.map(group=>({
          key:group.key,
          group,
          bucket:group.buckets.find(item=>item.window===winMode)||group.buckets[0],
          dualWindow:false
        }));
      }
      const slots=[];
      for(const group of visible){
        const b5=group.buckets.find(item=>item.window==='5h');
        const bw=group.buckets.find(item=>item.window==='weekly');
        if(b5&&bw){
          slots.push({key:`${group.key}:5h`,group,bucket:b5,dualWindow:true});
          slots.push({key:`${group.key}:weekly`,group,bucket:bw,dualWindow:true});
        }else{
          slots.push({key:group.key,group,bucket:b5||bw||group.buckets[0],dualWindow:false});
        }
      }
      return slots;
    };
const groupQuotaHint=(group,bucket,winMode)=>{
      const weeklyBucket=winMode==='5h'&&bucket?.window==='5h'?group.buckets.find(item=>item.window==='weekly'):null;
      const weeklyTight=Boolean(weeklyBucket&&!weeklyBucket.isReset&&(weeklyBucket.tone==='critical'||weeklyBucket.tone==='warning')&&(bucket.effectiveFraction==null||(weeklyBucket.effectiveFraction!=null&&weeklyBucket.effectiveFraction<bucket.effectiveFraction)));
      const displayTone=weeklyTight?weeklyBucket.tone:(bucket?.tone||'ok');
      const weeklyPct=weeklyTight&&weeklyBucket?.effectiveFraction!=null?Math.round(weeklyBucket.effectiveFraction*100):null;
      const parts=[];
      if(bucket?.isReset)parts.push(text('按上次记录的重置窗口本地推算（非实时）','Local estimate based on the last recorded reset window. Not updated in real time.'));
      if(weeklyPct!=null)parts.push(text(`周限额仅剩 ${weeklyPct}%`,`Weekly quota at ${weeklyPct}%`));
      return{displayTone,weeklyTight,weeklyPct,tip:parts.length?parts.join(String(env.options?.()?.language||'').startsWith('zh-')?'；':'; '):undefined};
    };
function Metric({label,value,detail,values,iconName,tip}){
      return h('div',{className:'pt-card pt-metric','data-pt-tip':tip},
        h('div',{className:'pt-metric-label pt-muted'},h('span',null,t(label)),
          h('span',{className:'pt-metric-icon','aria-hidden':true},icon(iconName,16))),
        h('div',{className:'pt-value'},value),detail&&h('div',{className:'pt-muted'},detail),h(Spark,{values}));
    };
function Heatmap({requests,range,metric:controlledMetric,onMetricChange}){
      const [localMetric,setLocalMetric]=R.useState('tokens');
      const metric=controlledMetric||localMetric;
      const setMetric=next=>{if(typeof onMetricChange==='function')onMetricChange(next);else setLocalMetric(next);};
      const totalCells=371;
      const fmtVal=v=>metric==='cost'?money(v):n(v);
      const cellStyle=(v,max)=>v?{background:'var(--primary)',opacity:.2+.8*Math.ceil(v/max*4)/4}:undefined;
      const metricOf=r=>metric==='tokens'?(r.inputTokens||0)+(r.cacheReadTokens||0)+(r.outputTokens||0):metric==='cost'?(r.costUsd||0):1;
      const rangeEnd=Number.isFinite(range?.end)?range.end:Date.now();
      const rangeStart=Number.isFinite(range?.start)&&range.start<rangeEnd?range.start:rangeEnd-864e5;
      const spanMs=Math.max(60000,rangeEnd-rangeStart);
      const spanDays=spanMs/864e5;
      const pad2=v=>String(v).padStart(2,'0');
      const fmtDate=d=>`${pad2(d.getMonth()+1)}/${pad2(d.getDate())}`;
      const fmtTime=d=>`${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
      const dayKey=d=>`${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`;

      const opts=env.options?.()||{};
      const curCode=activeCurrency();
      const curRate=activeRateFor(curCode);
      const {cells,ticks}=useMemo(()=>{
        let cells=[],ticks=[];
        if(spanDays>=365){
        const days=new Map();
        for(const r of requests){
          if(!Number.isFinite(r.timestampMs))continue;
          const k=dayKey(new Date(r.timestampMs));
          days.set(k,(days.get(k)||0)+metricOf(r));
        }
        const endDay=new Date(rangeEnd);endDay.setHours(12,0,0,0);
        const start=new Date(endDay);start.setDate(start.getDate()-364-start.getDay());
        const visibleCells=365+endDay.getDay();
        const visibleDays=[];
        let max=1e-9;
        for(let i=0;i<visibleCells;i++){
          const d=new Date(start);d.setDate(start.getDate()+i);
          const key=dayKey(d),v=days.get(key)||0;
          if(v>max)max=v;
          visibleDays.push({key,v});
        }
        for(const {key,v} of visibleDays){
          const tip=`${key}: ${fmtVal(v)}`;
          cells.push(h('span',{key,className:'pt-heat-cell','data-pt-tip':tip,'aria-label':tip,role:'img',style:cellStyle(v,max)}));
        }
        const lastIdx=visibleCells-1;
        ticks=[0,Math.round(lastIdx*0.25),Math.round(lastIdx*0.5),Math.round(lastIdx*0.75),lastIdx].map(i=>{const d=new Date(start);d.setDate(start.getDate()+i);return fmtDate(d);});
      }else{
        const stepMs=spanMs/totalCells;
        const values=Array(totalCells).fill(0);
        for(const r of requests){
          if(!Number.isFinite(r.timestampMs))continue;
          const idx=Math.min(totalCells-1,Math.max(0,Math.floor((r.timestampMs-rangeStart)/stepMs)));
          values[idx]+=metricOf(r);
        }
        const max=Math.max(1e-9,...values);
        const showTime=spanDays<=2;
        for(let i=0;i<totalCells;i++){
          const s=new Date(rangeStart+i*stepMs),e=new Date(rangeStart+(i+1)*stepMs);
          const label=stepMs>=864e5?dayKey(s):showTime?`${fmtDate(s)} ${fmtTime(s)} - ${fmtTime(e)}`:`${fmtDate(s)} ${fmtTime(s)} - ${fmtDate(e)} ${fmtTime(e)}`;
          const tip=`${label}: ${fmtVal(values[i])}`;
          cells.push(h('span',{key:i,className:'pt-heat-cell','data-pt-tip':tip,'aria-label':tip,role:'img',style:cellStyle(values[i],max)}));
        }
        ticks=[0,92,185,278,370].map(i=>{
          const d=new Date(rangeStart+i*stepMs);
          return showTime?fmtTime(d):fmtDate(d);
        });
      }
      return {cells,ticks};
      },[requests,rangeStart,rangeEnd,metric,curCode,curRate,opts.tokenUnit,opts.language]);
      return card('用量热力图',h('div',{className:'pt-heat'},
        h('div',{className:'pt-heat-grid','data-testid':'agy-usage-heatmap'},...cells),
        h('div',{className:'pt-heat-axis'},...ticks.map((lbl,i)=>h('span',{key:i},lbl)))),
        h(Tabs,{value:metric,onChange:setMetric,items:[['tokens','Token'],['requests',text('请求','Requests')],['cost','费用']]}));
    };
const retryErrorsLabel=()=>text('重试错误','Retry errors');
function Health({summary}){
      const entries=summary.models.filter(m=>m.requests).slice(0,8);
      const successRate=({success,errors})=>success+errors?`${Math.round(success/(success+errors)*100)}%`:null;
      const overallRate=successRate(summary);
      const renderBucket=(bucket,index)=>{
        const {good=0,errors=0,recorded=0,retryErrorCount=0}=bucket||{};
        const completed=good+errors;
        const counts=[completed?`${good}/${completed} ${t('成功')}`:'',recorded?`${recorded} ${t('已记录')}`:''].filter(Boolean).join(' + ');
        const retryCount=retryErrorCount?`${retryErrorCount} ${retryErrorsLabel()}`:'';
        const tip=[counts,retryCount].filter(Boolean).join(' / ')||text('无请求','No requests');
        const background=errors?'var(--error)':good?'var(--success)':recorded?'color-mix(in srgb,var(--primary) 22%,var(--secondary))':undefined;
        return h('span',{key:index,className:'pt-health-cell','data-pt-tip':tip,style:background?{background,opacity:good&&!errors ? .75 : 1}:undefined});
      };
      return card(text('模型健康时间线','Model health timeline'),h('div',{className:'pt-health'},
        ...entries.map(model=>{
          const modelLabel=model.id||t('未知模型');
          return h('div',{key:model.id||'__unknown__',className:'pt-health-row'},
            h('span',{className:'pt-label','data-pt-tip':modelLabel},modelLabel),
            h('div',{className:'pt-health-rail'},...Array.from({length:32},(_,index)=>renderBucket(model.healthBuckets[index],index))),
            h('span',null,successRate(model)||'-'));
        }),
        !entries.length&&h('div',{className:'pt-distribution-empty pt-muted'},text('此时间范围内暂无请求','No requests in this time range'))),
      h('span',{className:'pt-muted'},overallRate?`${overallRate} ${t('成功')}`:'-'));
    };
function DistributionRing({metric,total,entries,testIdPrefix='',ariaLabels=null,nameOf=null,dataAttr='data-model',onSelect=null}){
      const cost=metric==='cost',cur=activeCurrency(),label=cost?`${text('费用','Cost')} (${cur})`:'Token';
      const ariaLabel=cost?(ariaLabels?.cost||text('各模型已记录费用占比','Recorded cost share by model')):(ariaLabels?.tokens||text('各模型 Token 占比','Token share by model'));
      const ring={cx:100,cy:100,r:78,fill:'none',strokeWidth:12};
      const circumference=2*Math.PI*ring.r;
      const slices=total>0?entries.map((model,index)=>({model,index,value:cost?model.cost:model.tokens})).filter(slice=>slice.value>0):[];
      let offset=0;
      return h('figure',{className:'pt-distribution-chart'},h('div',{className:'pt-donut'},
        h('svg',{viewBox:'0 0 200 200',role:'img','aria-label':ariaLabel,'data-testid':`agy-${testIdPrefix}${cost?'cost':'usage'}-donut`},
          h('circle',{...ring,className:'pt-donut-track'}),
          ...slices.map(({model,index,value})=>{
            const share=value/total,length=share*circumference;
            const gap=slices.length>1?Math.min(3,length*.25):0;
            const dash=length-gap,start=offset+gap/2;
            offset+=length;
            const name=nameOf?nameOf(model):(model.id==='__other__'?text('其他','Other'):(model.id||t('未知模型')));
            const segTip=`${name}: ${cost?money(value):n(value)} (${(share*100).toFixed(1)}%)`;
            const clickable=model.id!=='__other__'&&typeof onSelect==='function';
            return h('circle',{...ring,key:model.id||'__unknown__',className:`pt-donut-segment pt-chart-${index}`,strokeDasharray:`${dash} ${Math.max(0,circumference-dash)}`,strokeDashoffset:-start,transform:'rotate(-90 100 100)',[dataAttr]:model.id,'data-share':share,'data-clickable':clickable?'true':undefined,'data-pt-tip':segTip,'aria-label':segTip,onClick:clickable?()=>onSelect(model.id||'__unknown__'):undefined});
          })),
        h('div',{className:'pt-donut-total'},h('strong',{'data-testid':`agy-${testIdPrefix}distribution-${metric}-total`,'data-pt-tip':total==null?undefined:(cost?money(total):String(total))},cost?money(total):n(total)),h('span',{className:'pt-muted'},label))));
    };
function Distribution({summary,selectedModelId=null,onSelectModel=null}) {
      const entries=D.distributionModels(summary.models),empty=!entries.length,unpriced=!empty&&summary.cost==null;
      const fmtShare=(val,tot)=>(tot>0&&Number.isFinite(val)&&val>0)?`${(val/tot*100).toFixed(1)}%`:'-';
      const renderCard=(metric,title,legendTestId)=>{
        const cost=metric==='cost',total=cost?summary.cost:summary.tokens;
        const rows=entries.map((model,index)=>{
          const modelLabel=model.id==='__other__'?text('其他','Other'):(model.id||t('未知模型'));
          const mKey=model.id||'__unknown__';
          const clickable=model.id!=='__other__'&&typeof onSelectModel==='function';
          const selected=Boolean(clickable&&selectedModelId===mKey);
          const val=cost?model.cost:model.tokens;
          return h('div',{
            key:mKey,
            className:`pt-dist-card-row pt-chart-${index}${clickable?' pt-distribution-legend-clickable':''}`,
            'data-selected':selected?'true':undefined,
            role:clickable?'button':undefined,
            tabIndex:clickable?0:undefined,
            onClick:clickable?()=>onSelectModel(mKey):undefined,
            onKeyDown:clickable?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelectModel(mKey);}}:undefined
          },
            h('span',{className:'pt-distribution-model'},h('span',{className:'pt-donut-dot','aria-hidden':true}),h('span',{className:'pt-label','data-pt-tip':modelLabel},modelLabel)),
            h('span',{className:'tabular-nums','data-pt-tip':cost?undefined:String(model.tokens)},cost?money(val):n(val)),
            h('span',{className:'pt-dist-card-share tabular-nums'},cost&&val==null?'-':fmtShare(val,total)));
        });
        return card(title,h('div',{className:'pt-dist-card'},
          h(DistributionRing,{metric,total,entries,onSelect:onSelectModel}),
          empty
            ?h('div',{className:'pt-dist-card-empty','data-testid':cost?undefined:'agy-distribution-empty'},text('此时间范围内暂无请求','No requests in this time range'))
            :(cost&&unpriced
              ?h('div',{className:'pt-dist-card-empty'},text('暂无价格数据','No pricing data'))
              :h('div',{className:'pt-dist-card-legend','data-testid':legendTestId},...rows))));
      };
      return h('div',{className:'pt-grid2 pt-distribution-split','data-testid':'agy-usage-distribution'},
        renderCard('tokens',text('Token 分布','Token distribution'),'agy-distribution-legend'),
        renderCard('cost',text('费用分布','Cost distribution'),'agy-distribution-cost-legend'));
    };
function DeviceDistribution({summary,devices,onSelectDevice}) {
      if(typeof D.summarizeDevices!=='function'||typeof D.distributionDevices!=='function')return null;
      const stats=D.summarizeDevices(summary.requests,devices),entries=D.distributionDevices(stats),empty=!entries.length,unpriced=!empty&&summary.cost==null;
      const labelOf=item=>item.id==='__other__'?text('其他','Other'):(item.isLocal?`${item.name} (${text('本机','This device')})`:item.name);
      const ariaLabels={tokens:text('各设备 Token 占比','Token share by device'),cost:text('各设备已记录费用占比','Recorded cost share by device')};
      const fmtShare=(val,tot)=>(tot>0&&Number.isFinite(val)&&val>0)?`${(val/tot*100).toFixed(1)}%`:'-';
      const renderCard=(metric,title,legendTestId,rowTestIdPrefix)=>{
        const cost=metric==='cost',total=cost?summary.cost:summary.tokens;
        const rows=entries.map((item,index)=>{
          const clickable=item.id!=='__other__'&&typeof onSelectDevice==='function',label=labelOf(item);
          const val=cost?item.cost:item.tokens;
          const tipParts=[label,`${t('请求次数')}: ${n(item.requests)}`];
          if(item.cacheHitPercent!=null)tipParts.push(`${t('缓存命中')}: ${item.cacheHitPercent.toFixed(1)}%`);
          if(item.avgTps!=null)tipParts.push(`${t('平均速度')}: ${item.avgTps.toFixed(1)} tok/s`);
          const rowTip=tipParts.join('\n');
          return h('div',{
            key:item.id,
            className:`pt-dist-card-row pt-chart-${index}${clickable?' pt-distribution-legend-clickable':''}`,
            'data-testid':`${rowTestIdPrefix}${item.id}`,
            'data-pt-tip':rowTip,
            role:clickable?'button':undefined,
            tabIndex:clickable?0:undefined,
            onClick:clickable?()=>onSelectDevice(item.id):undefined,
            onKeyDown:clickable?e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelectDevice(item.id);}}:undefined
          },
            h('span',{className:'pt-distribution-model'},h('span',{className:'pt-donut-dot','aria-hidden':true}),h('span',{className:'pt-label','data-pt-tip':label},label)),
            h('span',{className:'tabular-nums','data-pt-tip':cost?undefined:String(item.tokens)},cost?money(val):n(val)),
            h('span',{className:'pt-dist-card-share tabular-nums'},cost&&val==null?'-':fmtShare(val,total)));
        });
        return card(title,h('div',{className:'pt-dist-card'},
          h(DistributionRing,{metric,total,entries,testIdPrefix:'device-',ariaLabels,nameOf:labelOf,dataAttr:'data-device',onSelect:onSelectDevice}),
          empty
            ?h('div',{className:'pt-dist-card-empty','data-testid':cost?undefined:'agy-device-distribution-empty'},text('此时间范围内暂无请求','No requests in this time range'))
            :(cost&&unpriced
              ?h('div',{className:'pt-dist-card-empty'},text('暂无价格数据','No pricing data'))
              :h('div',{className:'pt-dist-card-legend','data-testid':legendTestId},...rows))));
      };
      return h('div',{className:'pt-grid2 pt-distribution-split','data-testid':'agy-device-distribution'},
        renderCard('tokens',text('设备 Token 分布','Device token distribution'),'agy-device-distribution-legend','agy-device-distribution-row-'),
        renderCard('cost',text('设备费用分布','Device cost distribution'),'agy-device-distribution-cost-legend','agy-device-distribution-cost-row-'));
    };
function ProjectUsage({summary,range,selectedProjectId,onSelectProject,metric:controlledMetric,onMetricChange,expanded:controlledExpanded,onExpandedChange,onDrillDown}){
      const [localMetric,setLocalMetric]=R.useState('tokens');
      const [localSelectedId,setLocalSelectedId]=R.useState(null);
      const [localExpanded,setLocalExpanded]=R.useState(false);
      if(typeof D.summarizeProjects!=='function')return null;
      const metric=controlledMetric||localMetric;
      const setMetric=next=>{if(typeof onMetricChange==='function')onMetricChange(next);else setLocalMetric(next);};
      const isControlledSelect=typeof onSelectProject==='function';
      const selectedId=isControlledSelect?(selectedProjectId??null):localSelectedId;
      const toggleSelectedId=id=>{
        if(isControlledSelect)onSelectProject(prev=>prev===id?null:id);
        else setLocalSelectedId(prev=>prev===id?null:id);
      };
      const clearSelectedId=()=>{
        if(isControlledSelect)onSelectProject(null);
        else setLocalSelectedId(null);
      };
      const expanded=typeof onExpandedChange==='function'?Boolean(controlledExpanded):localExpanded;
      const toggleExpanded=()=>{
        if(typeof onExpandedChange==='function')onExpandedChange(!expanded);
        else setLocalExpanded(v=>!v);
      };
      const rawProjects=D.summarizeProjects(summary.requests||[]);
      const isCostPriced=p=>Number.isFinite(p?.cost);
      const metricVal=p=>metric==='cost'?(isCostPriced(p)?p.cost:0):metric==='requests'?(p?.requests||0):(p?.tokens||0);
      const projects=[...rawProjects].sort((a,b)=>metricVal(b)-metricVal(a)||b.tokens-a.tokens||b.requests-a.requests||a.displayName.localeCompare(b.displayName));
      const hasPricedProjects=projects.some(isCostPriced);
      const labelOf=p=>p.isOther?text('其他','Other'):p.unassigned?text('未归属项目','Unassigned'):(p.displayName||p.name);
      const fmtVal=v=>metric==='cost'?money(v):n(v);
      const totalMetric=projects.reduce((sum,p)=>sum+metricVal(p),0);
      const selectedProject=selectedId?projects.find(p=>p.id===selectedId)||null:null;

      const body=(()=>{
        if(!projects.length){
          return h('div',{className:'pt-distribution-empty pt-muted','data-testid':'agy-project-usage-empty'},text('此时间范围内暂无请求','No requests in this time range'));
        }
        const cur=activeCurrency();
        const metricLabel=metric==='cost'?`${text('费用','Cost')} (${cur})`:metric==='requests'?text('请求','Requests'):'Token';
        const topEntries=typeof D.distributionProjects==='function'
          ?D.distributionProjects(projects,{metric,limit:5}).map(entry=>({...entry,name:labelOf(entry)}))
          :[
              ...projects.slice(0,5).map(p=>({id:p.id,name:labelOf(p),value:metricVal(p),unassigned:p.unassigned,isOther:false})),
              ...(projects.length>5?[{id:'__other__',name:text('其他','Other'),value:projects.slice(5).reduce((sum,p)=>sum+metricVal(p),0),isOther:true}]:[])
            ];
        const ring={cx:100,cy:100,r:78,fill:'none',strokeWidth:12};
        const circumference=2*Math.PI*ring.r;
        const slices=totalMetric>0?topEntries.map((entry,index)=>({entry,index})).filter(({entry})=>entry.value>0):[];
        const selectedInTop=Boolean(selectedProject&&topEntries.some(e=>!e.isOther&&e.id===selectedProject.id));
        let offset=0;
        const centerVal=metric==='cost'
          ?(selectedProject?money(selectedProject.cost):(hasPricedProjects?money(totalMetric):'-'))
          :(selectedProject?fmtVal(metricVal(selectedProject)):fmtVal(totalMetric));
        const centerLabel=selectedProject?labelOf(selectedProject):metricLabel;
        const donutEl=h('div',{className:'pt-project-donut-wrap'},
          h('div',{className:'pt-donut'},
            h('svg',{viewBox:'0 0 200 200',role:'img','aria-label':text('项目用量统计','Project usage'),'data-testid':'agy-project-donut'},
              h('circle',{...ring,className:'pt-donut-track'}),
              ...slices.map(({entry,index})=>{
                const share=entry.value/totalMetric,length=share*circumference;
                const gap=slices.length>1?Math.min(3,length*.25):0;
                const dash=length-gap,start=offset+gap/2;
                offset+=length;
                const segTip=`${entry.name}: ${fmtVal(entry.value)} (${(share*100).toFixed(1)}%)`;
                const clickable=!entry.isOther;
                const dimmed=Boolean(selectedProject&&(selectedInTop?selectedProject.id!==entry.id:!entry.isOther));
                return h('circle',{
                  ...ring,
                  key:entry.id,
                  className:`pt-donut-segment pt-chart-${index}`,
                  strokeDasharray:`${dash} ${Math.max(0,circumference-dash)}`,
                  strokeDashoffset:-start,
                  transform:'rotate(-90 100 100)',
                  'data-project':entry.id,
                  'data-share':share,
                  'data-dim':dimmed?'true':undefined,
                  'data-clickable':clickable?'true':undefined,
                  'data-pt-tip':segTip,
                  'aria-label':segTip,
                  onClick:clickable?()=>toggleSelectedId(entry.id):undefined
                });
              })),
            h('div',{className:'pt-donut-total'},
              h('strong',{'data-testid':'agy-project-donut-total'},centerVal),
              h('span',{className:'pt-muted pt-label',style:{maxWidth:'74%'}},centerLabel))),
          selectedProject&&h('div',{className:'pt-project-donut-chip','data-testid':'agy-project-donut-chip'},
            h('span',{className:'pt-label','data-pt-tip':selectedProject.path||labelOf(selectedProject)},labelOf(selectedProject)),
            h('button',{type:'button',className:'pt-project-donut-clear','aria-label':text('返回全部项目','Back to all projects'),onClick:clearSelectedId},'×')));

        const bucketsCount=28;
        const rangeEnd=Number.isFinite(range?.end)?range.end:Date.now();
        const rangeStart=Number.isFinite(range?.start)&&range.start<rangeEnd?range.start:rangeEnd-864e5;
        const spanMs=Math.max(60000,rangeEnd-rangeStart);
        const stepMs=spanMs/bucketsCount;
        const showTime=spanMs/864e5<=2;
        const pad2=v=>String(v).padStart(2,'0');
        const fmtDate=d=>`${pad2(d.getMonth()+1)}/${pad2(d.getDate())}`;
        const fmtTime=d=>`${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
        const bucketMap=new Map();
        for(const p of projects)bucketMap.set(p.id,Array(bucketsCount).fill(0));
        const reqMetric=r=>metric==='cost'?(r.costUsd||0):metric==='requests'?1:(r.inputTokens||0)+(r.cacheReadTokens||0)+(r.outputTokens||0);
        for(const r of summary.requests||[]){
          if(!Number.isFinite(r.timestampMs))continue;
          const pid=typeof D.projectIdentity==='function'?D.projectIdentity(r).id:(r.projectPath||r.projectName||'__unassigned__');
          const arr=bucketMap.get(pid);
          if(!arr)continue;
          const idx=Math.min(bucketsCount-1,Math.max(0,Math.floor((r.timestampMs-rangeStart)/stepMs)));
          arr[idx]+=reqMetric(r);
        }
        const bucketLabels=Array.from({length:bucketsCount},(_,i)=>{
          const s=new Date(rangeStart+i*stepMs),e=new Date(rangeStart+(i+1)*stepMs);
          return stepMs>=864e5?`${fmtDate(s)} - ${fmtDate(e)}`:showTime?`${fmtDate(s)} ${fmtTime(s)} - ${fmtTime(e)}`:`${fmtDate(s)} ${fmtTime(s)} - ${fmtDate(e)} ${fmtTime(e)}`;
        });
        const visibleProjects=expanded?projects:projects.slice(0,6);
        const listEl=h('div',{className:'pt-project-list','data-testid':'agy-project-heatmap-list'},
          ...visibleProjects.map((p,idx)=>{
            const label=labelOf(p),val=metricVal(p),rowUnpriced=metric==='cost'&&!isCostPriced(p);
            const displayVal=rowUnpriced?'-':fmtVal(val);
            const shareText=rowUnpriced?'-':(totalMetric>0?`${(val/totalMetric*100).toFixed(1)}%`:'0.0%');
            const arr=bucketMap.get(p.id)||Array(bucketsCount).fill(0);
            const pMax=Math.max(1e-9,...arr);
            const isSelected=selectedProject?.id===p.id;
            const rowTipParts=[p.path||label,`${t('请求次数')}: ${n(p.requests)} / ${text('会话','Sessions')}: ${n(p.conversations)}`];
            if(p.cacheHitPercent!=null)rowTipParts.push(`${text('缓存命中','Cache hit')}: ${p.cacheHitPercent.toFixed(1)}%`);
            if(p.cost!=null)rowTipParts.push(`${t('费用')}: ${money(p.cost)}`);
            const secondary=metric==='requests'?`${n(p.tokens)} Token`:`${n(p.requests)} ${text('次','req')}`;
            return h('div',{
              key:p.id,
              role:'button',
              tabIndex:0,
              'aria-pressed':isSelected,
              className:'pt-project-row',
              'data-testid':`agy-project-row-${idx}`,
              'data-project-id':p.id,
              'data-selected':isSelected?'true':undefined,
              onClick:()=>toggleSelectedId(p.id),
              onKeyDown:e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleSelectedId(p.id);}}
            },
              h('div',{className:'pt-project-row-head'},
                h('span',{className:`pt-project-row-name pt-chart-${idx<5?idx:5}`,'data-pt-tip':rowTipParts.join('\n')},
                  h('span',{className:'pt-donut-dot','aria-hidden':true}),
                  h('span',{className:'pt-label'},label),
                  h('span',{className:'pt-project-row-share'},shareText)),
                h('span',{className:'pt-project-row-stats'},
                  h('span',null,displayVal),
                  h('span',{className:'pt-muted'},secondary),
                  typeof onDrillDown==='function'&&h('button',{
                    type:'button',
                    className:'pt-drill-btn',
                    'data-testid':`agy-project-drill-${idx}`,
                    'aria-label':text('在请求事件中查看','View in Requests'),
                    'data-pt-tip':text('在请求事件中查看','View in Requests'),
                    onClick:e=>{e?.stopPropagation?.();onDrillDown(p.id,label);}
                  },icon('open_in_new',12)))),
              h('div',{className:'pt-project-heat'},
                ...arr.map((v,bi)=>h('span',{
                  key:bi,
                  className:'pt-project-heat-cell',
                  'data-pt-tip':`${label}\n${bucketLabels[bi]}: ${fmtVal(v)}`,
                  style:v>0?{background:'var(--primary)',opacity:(.22+.78*Math.ceil(v/pMax*4)/4).toFixed(2)}:undefined
                }))));
          }),
          h('div',{className:'pt-project-axis'},
            h('span',null,showTime?fmtTime(new Date(rangeStart)):fmtDate(new Date(rangeStart))),
            h('span',null,showTime?fmtTime(new Date(rangeStart+spanMs/2)):fmtDate(new Date(rangeStart+spanMs/2))),
            h('span',null,showTime?fmtTime(new Date(rangeEnd)):fmtDate(new Date(rangeEnd)))),
          projects.length>6&&h('button',{type:'button',className:'pt-project-more','data-testid':'agy-project-toggle-all',onClick:toggleExpanded},
            expanded?text('收起','Collapse'):text(`展开全部 ${projects.length} 个项目`,`Show all ${projects.length} projects`)));

        return h('div',{className:'pt-projects'},donutEl,listEl);
      })();

      return card(text('项目用量统计','Project usage'),body,h(Tabs,{value:metric,onChange:setMetric,items:[['tokens','Token'],['requests',text('请求','Requests')],['cost','费用']]}));
    };
function Status({value}){return h('span',{className:'pt-status','data-state':value},h('span',{className:'pt-status-dot','aria-hidden':true}),t(value==='success'?'成功':value==='error'?'错误':'已记录'));};
const cacheTone=(pct,anomaly)=>anomaly?'drop':pct==null?'neutral':pct>=75?'high':pct>0&&pct<40?'low':'neutral';
const overviewRangeItems=(includeCustom=true)=>[['weeklyQuota',text('本轮周限额内用量','Current weekly quota')],['today',text('今天','Today')],['24h',text('最近 24 小时','Last 24 hours')],['yesterday',text('昨天','Yesterday')],['week',text('本周','This week')],['month',text('本月','This month')],['30d',text('最近 30 天','Last 30 days')],['all',text('全部时间','All time')],...(includeCustom?[['custom',text('自定义','Custom')]]:[])];
const accountMetaMap=()=>{const map=new Map();for(const acct of env.accounts?.()?.accounts||[]){const key=String(acct?.email||'').trim().toLowerCase();if(key)map.set(key,acct);}return map;};
const formatAccountLabel=(email,metaMap,compact=false)=>{const key=String(email||'').trim().toLowerCase();if(!key)return text('未归属','Unattributed');const acct=metaMap?.get(key);const masked=isAccountPrivacy();const shownMail=shownAccountEmail(acct?.email||key,masked);if(acct?.alias){if(masked)return compact?displayAccountName(acct,true):`${displayAccountName(acct,true)} (${shownMail})`;return compact?acct.alias:`${acct.alias} (${acct.email||key})`;}if(compact)return masked?(shownMail.split('@')[0]||shownMail):(key.split('@')[0]||key);return shownMail;};
const collectAccountEmails=(dashboard,rows,activeEmail,rowsAreEmails=false)=>{const seen=new Set(),list=[];const add=value=>{const key=String(value||'').trim().toLowerCase();if(key&&!seen.has(key)){seen.add(key);list.push(key);}};if(!dashboard?.isRemoteSsh)add(activeEmail);for(const e of dashboard?.accountEmails||[])add(e);for(const r of rows||[])add(rowsAreEmails?r:r?.accountEmail);if(!dashboard?.isRemoteSsh){for(const acct of env.accounts?.()?.accounts||[])add(acct?.email);}return list;};
const collectDevices=(dashboard,rows)=>{const map=new Map();for(const d of dashboard?.devices||[]){if(d?.deviceId&&!map.has(d.deviceId))map.set(d.deviceId,d);}for(const r of rows||[]){if(r?.deviceId&&!map.has(r.deviceId))map.set(r.deviceId,{deviceId:r.deviceId,deviceName:r.deviceName||r.deviceId,isLocal:'isLocal' in r?Boolean(r.isLocal):!r.isRemotePeer});}return [...map.values()];};
function OverviewSkeleton(){
      const bar=(w,hPx=12,cls='')=>h('span',{className:`pt-skel ${cls}`.trim(),style:{width:typeof w==='number'?`${w}px`:w,height:`${hPx}px`},'aria-hidden':true});
      return h('div',{className:'pt-stack','data-testid':'agy-overview-skeleton','aria-busy':'true','aria-label':text('正在加载概览数据','Loading overview data')},
        h('div',{className:'pt-toolbar'},
          bar(156,32,'pt-skel-pill'),
          bar(210,14)),
        h('div',{className:'pt-metrics'},
          ...[0,1,2].map(i=>h('div',{key:i,className:'pt-card pt-metric'},
            h('div',{className:'pt-metric-label'},bar(68,12),bar(28,28)),
            bar(i===1?112:88,28),
            bar(i===0?124:142,12),
            bar('100%',34,'pt-spark')))),
        h('section',{className:'pt-card'},
          h('div',{className:'pt-card-head'},bar(88,14),bar(124,26,'pt-skel-pill')),
          h('div',{className:'pt-heat'},bar('100%',118),h('div',{className:'pt-row'},bar(42,10),bar(42,10),bar(42,10)))),
        h('section',{className:'pt-card'},
          h('div',{className:'pt-card-head'},bar(96,14),bar(64,12)),
          h('div',{className:'pt-health'},
            ...[0,1,2].map(i=>h('div',{key:i,className:'pt-health-row'},bar(104,12),bar('100%',16),bar(32,12))))),
        h('div',{className:'pt-grid2'},
          ...[0,1].map(cardIdx=>h('section',{key:cardIdx,className:'pt-card'},
            h('div',{className:'pt-card-head'},bar(88,14)),
            h('div',{className:'pt-dist-card'},
              h('div',{className:'pt-distribution-chart'},h('div',{className:'pt-skel-ring pt-skel-ring-sm','aria-hidden':true})),
              h('div',{className:'pt-dist-card-legend'},
                ...[0,1,2].map(i=>h('div',{key:i,className:'pt-dist-card-row'},bar(112,12),bar(48,12),bar(32,12)))))))));
    };
function EventTableSkeleton({errors=false}){
      const bar=(w,hPx=12,cls='')=>h('span',{className:`pt-skel ${cls}`.trim(),style:{width:typeof w==='number'?`${w}px`:w,height:`${hPx}px`},'aria-hidden':true});
      return h('div',{className:'pt-stack','data-testid':'agy-events-skeleton','aria-busy':'true','aria-label':text('正在加载事件记录','Loading event log')},
        h('div',{className:'pt-toolbar'},
          h('span',{className:'pt-skel pt-skel-pill',style:{flex:1,minWidth:'160px',height:'32px'},'aria-hidden':true}),
          bar(112,32,'pt-skel-pill'),
          !errors&&bar(96,32,'pt-skel-pill')),
        h('div',{className:'pt-card pt-skel-table'},
          ...[0,1,2,3,4,5].map(i=>h('div',{key:i,className:'pt-skel-tr'},
            bar(112,12),
            bar(i%2===0?'78%':'64%',12),
            bar(52,12,'pt-skel-pill'),
            bar(66,12),
            bar(56,12)))));
    };
const activePricingMode=dashboard=>{const raw=env.options?.().pricingMode||dashboard?.pricing?.mode||'standard';return raw==='promo'?'promo':'standard';};
const activePlanContext=()=>{
      const cap=env.capabilities?.()||{};
      const store=env.accounts?.();
      const H=helpers();
      const activeAcct=H?.resolveCurrentAccount?H.resolveCurrentAccount(store,cap):resolveEffectiveActiveAccount(store,cap,{fallbackFirst:false}).active;
      const capTier=cap.tier||((cap.subscription?.id||cap.subscription?.label)?{id:cap.subscription.id,name:cap.subscription.label,...(cap.subscription.multiplier?{multiplier:cap.subscription.multiplier}:{})}:((cap.planId||cap.plan)?{id:cap.planId,name:cap.plan}:null));
      const hasTier=t=>Boolean(t&&(t.id||t.name));
      const hasEnrichment=t=>Boolean(t&&(t.upgradeSubscriptionText||t.upgradeSubscriptionUri||t.multiplier));
      const capEmail=String(cap.email||'').trim().toLowerCase();
      const acctEmail=String(activeAcct?.email||'').trim().toLowerCase();
      const emailMatches=Boolean(!capEmail||!acctEmail||capEmail===acctEmail);
      let tier;
      if(activeAcct){
        const fused=emailMatches?fuseActiveAccount(activeAcct,true,null,capEmail,capTier):activeAcct;
        tier=hasEnrichment(fused?.tier)?fused.tier:(emailMatches&&hasTier(capTier)?capTier:(hasTier(fused?.tier)?fused.tier:capTier));
      }else{
        tier=capTier;
      }
      const plan=planInfoOf(tier);
      const isSubscription=['ultra','pro','plus','free'].includes(plan.family);
      return{...plan,isSubscription};
    };
const pricingBasisTooltip=(mode,plan)=>{
      const planText=plan?.isSubscription&&plan?.label&&plan.label!=='-'?plan.label:text('Google One AI','Google One AI');
      if(mode==='promo'){
        return plan?.isSubscription
          ?text(`按含 API 限时首发优惠的公开 API 单价估算（优惠仅适用于 API / Cloud 付费账单，不适用于 ${planText} 订阅配额）。可在「价格」或「设置」中切换为正式标准价。`,`Estimated with public API rates including introductory promos (paid API/Cloud billing only, not ${planText} subscription quotas). Switch to Standard in Pricing or Settings.`)
          :text('按含 API 限时首发优惠的公开 API 单价估算（优惠仅适用于 API / Cloud 付费账单），不代表订阅实付账单。可在「价格」或「设置」中切换为正式标准价。','Estimated with public API rates including introductory promos (paid API/Cloud billing only), not subscription billing. Switch to Standard in Pricing or Settings.');
      }
      return plan?.isSubscription
        ?text(`按公开 API 正式标准单价估算等效参考费用（不含仅限 API / Cloud 付费账单的限时首发优惠）；当前 ${planText} 订阅按周期配额计费，不按 Token 实付。可在「价格」或「设置」中切换口径。`,`Estimated API-equivalent cost using official standard list rates (excluding API/Cloud-only introductory promos). Your ${planText} subscription is quota-based, not billed per token. Switch basis in Pricing or Settings.`)
        :text('按公开 API 正式标准单价估算等效参考费用（不含限时首发优惠），不代表订阅实付账单。可在「价格」或「设置」中切换口径。','Estimated API-equivalent cost using official standard list rates (excluding introductory promos), not subscription billing. Switch basis in Pricing or Settings.');
    };
const promoThroughDate=until=>{
      const ms=Date.parse(`${until}T00:00:00Z`);
      return Number.isFinite(ms)?new Date(ms-86400000).toISOString().slice(0,10):String(until||'');
    };
const eventSourceOf=r=>r?.source==='cli'||r?.source==='safety'||r?.source==='t3'||r?.source==='orca'||r?.source==='acp'?r.source:'app';
const usageSourceItems=rowsOrSet=>{
      let sources;
      if(rowsOrSet instanceof Set){
        sources=rowsOrSet;
      }else{
        sources=new Set();
        for(const r of rowsOrSet||[])sources.add(eventSourceOf(r));
      }
      const o=env.options();
      const hasCli=sources.has('cli');
      const hasT3=Boolean(o.includeT3Acp||o.includeExternalAcp)||sources.has('t3');
      const hasOrca=Boolean(o.includeOrcaAcp||o.includeExternalAcp)||sources.has('orca');
      const hasAcp=Boolean(o.includeExternalAcp||(Array.isArray(o.extraAcpDirs)&&o.extraAcpDirs.length>0))||sources.has('acp');
      const hasSafety=Boolean(o.includeSafetyMonitor)||sources.has('safety');
      return hasCli||hasT3||hasOrca||hasAcp||hasSafety?[
        ['all',text('全部来源','All sources')],['app','App'],
        ...(hasCli?[['cli','CLI']]:[]),...(hasT3?[['t3','T3 Code']]:[]),...(hasOrca?[['orca','Orca']]:[]),...(hasAcp?[['acp',text('外部 ACP','External ACP')]]:[]),...(hasSafety?[['safety',text('权限审核','Safety')]]:[])
      ]:[];
    };
const estimatedTokens=()=>h('span',{className:'pt-muted pt-estimated-tokens','data-testid':'agy-estimated-tokens'},text('估算','est.'));
const formatLocalYmd=ms=>{const d=new Date(ms);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const createOverviewViewState=defaultPreset=>({
      preset:defaultPreset||'weeklyQuota',
      lastDefaultPreset:defaultPreset||'weeklyQuota',
      start:formatLocalYmd(Date.now()-864e5),
      end:formatLocalYmd(Date.now()),
      accountFilter:null,
      userPickedAccount:false,
      deviceFilter:'all',
      sourceFilter:'all',
      projectFilter:null,
      modelFilter:null,
      heatmapMetric:'tokens',
      projectMetric:'tokens',
      projectExpanded:false
    });
const modelFilterKey=id=>(id?String(id):'__unknown__');
const requestModelKey=r=>modelFilterKey(typeof D.modelIdentity==='function'?D.modelIdentity(r?.model).id:String(r?.model||'').trim().toLowerCase());
const requestProjectId=r=>typeof D.projectIdentity==='function'?D.projectIdentity(r).id:(r?.projectPath||r?.projectName||'__unassigned__');
const fmtTtft=ms=>(!Number.isFinite(ms)||ms<=0)?'-':(ms<1000?`${Math.round(ms)}ms`:`${(ms/1000).toFixed(2)}s`);
function Overview({dashboard,viewState:externalViewState=null,onViewStateChange=null,onDrillDown=null}){
      const opts=env.options?.()||{},lang=opts.language||'zh-CN',defaultPreset=opts.overviewRange||'weeklyQuota';
      const [localViewState,setLocalViewState]=R.useState(()=>createOverviewViewState(defaultPreset));
      const [expandedModelVariants,setExpandedModelVariants]=R.useState(()=>({}));
      const viewState=externalViewState||localViewState;
      const updateViewState=patch=>{
        const apply=prev=>{
          const base=prev||createOverviewViewState(defaultPreset);
          const nextPatch=typeof patch==='function'?patch(base):patch;
          return{...base,...nextPatch};
        };
        if(typeof onViewStateChange==='function')onViewStateChange(apply);
        else setLocalViewState(apply);
      };
      const preset=viewState.preset||defaultPreset;
      const start=viewState.start||formatLocalYmd(Date.now()-864e5);
      const end=viewState.end||formatLocalYmd(Date.now());
      const deviceFilter=viewState.deviceFilter||'all';
      const sourceFilter=viewState.sourceFilter||'all';
      const rawProjectFilter=viewState.projectFilter??null;
      const rawModelFilter=viewState.modelFilter??null;
      const activeEmail=String(dashboard?.activeAccountEmail||env.capabilities?.()?.email||'').trim().toLowerCase();
      const allRequests=dashboard?.requests||emptyRows;
      const reqIndex=useMemo(()=>{
        const sources=new Set();
        const rowEmailSet=new Set();
        const rowEmails=[];
        const devMap=new Map();
        let hasUnattributed=false;
        for(let i=0;i<allRequests.length;i++){
          const r=allRequests[i];
          sources.add(eventSourceOf(r));
          const email=String(r?.accountEmail||'').trim().toLowerCase();
          if(!email)hasUnattributed=true;
          else if(!rowEmailSet.has(email)){rowEmailSet.add(email);rowEmails.push(email);}
          if(r?.deviceId&&!devMap.has(r.deviceId))devMap.set(r.deviceId,{deviceId:r.deviceId,deviceName:r.deviceName||r.deviceId,isLocal:!r.isRemotePeer});
        }
        return {sources,rowEmailSet,rowEmails,hasUnattributed,rowDevices:[...devMap.values()]};
      },[allRequests]);
      const sourceItems=useMemo(()=>usageSourceItems(reqIndex.sources),[reqIndex,opts.includeSafetyMonitor,opts.includeT3Acp,opts.includeOrcaAcp,opts.includeExternalAcp,opts.extraAcpDirs,opts.language]);
      const isRemoteSsh=Boolean(dashboard?.isRemoteSsh);
      const accountEmails=collectAccountEmails(dashboard,reqIndex.rowEmails,activeEmail,true);
      const hasUnattributed=reqIndex.hasUnattributed;
      const showAccountFilter=isRemoteSsh?(accountEmails.length>1||(accountEmails.length>=1&&hasUnattributed)):(accountEmails.length>1||(Boolean(opts.multiAccount)&&accountEmails.length>=1&&hasUnattributed));
      const hasActiveRows=Boolean(activeEmail&&reqIndex.rowEmailSet.has(activeEmail));
      const defaultAllAccounts=Boolean(opts.syncSharedQuotaPool)&&accountEmails.length>1;
      const autoAccountFilter=(!isRemoteSsh&&!defaultAllAccounts&&showAccountFilter&&hasActiveRows&&activeEmail)?activeEmail:'all';
      const accountFilter=viewState.userPickedAccount?(viewState.accountFilter??'all'):autoAccountFilter;
      const devices=collectDevices(dashboard,reqIndex.rowDevices);
      const showDeviceFilter=!isRemoteSsh&&devices.length>1;
      const validAccountFilter=accountFilter==='all'||(accountFilter==='__unattributed__'&&hasUnattributed)||accountEmails.includes(accountFilter);
      const effectiveAccountFilter=showAccountFilter&&validAccountFilter?accountFilter:'all';
      const effectiveDeviceFilter=showDeviceFilter&&devices.some(d=>d.deviceId===deviceFilter)?deviceFilter:'all';
      const effectiveSourceFilter=sourceItems.some(([key])=>key===sourceFilter)?sourceFilter:'all';
      const baseScopedRequests=useMemo(()=>!dashboard||(effectiveAccountFilter==='all'&&effectiveDeviceFilter==='all')?allRequests:allRequests.filter(r=>{
        const reqEmail=String(r?.accountEmail||'').trim().toLowerCase();
        const accountOk=effectiveAccountFilter==='all'||(effectiveAccountFilter==='__unattributed__'?!reqEmail:reqEmail===effectiveAccountFilter);
        const deviceOk=effectiveDeviceFilter==='all'||r?.deviceId===effectiveDeviceFilter;
        return accountOk&&deviceOk;
      }),[allRequests,effectiveAccountFilter,effectiveDeviceFilter]);
      const now=Date.now();
      const oldestRequestTimestamp=useMemo(()=>{
        let oldest=Infinity;
        for(const r of baseScopedRequests){if((effectiveSourceFilter==='all'||eventSourceOf(r)===effectiveSourceFilter)&&Number.isFinite(r.timestampMs)&&r.timestampMs<oldest)oldest=r.timestampMs;}
        return oldest;
      },[baseScopedRequests,effectiveSourceFilter]);
      const oldestTimestamp=Math.min(now,oldestRequestTimestamp);
      const rangeEmail=effectiveAccountFilter==='all'?(preset==='weeklyQuota'?activeEmail:''):(effectiveAccountFilter==='__unattributed__'?'':effectiveAccountFilter);
      const range=dashboard?D.dateRange(preset,now,{start,end,oldestTimestamp,account:env.account?.(),estimates:env.estimates?.(),accounts:env.accounts?.(),quotaSamples:dashboard?.quotaSamples,email:rangeEmail,filterByEmail:effectiveAccountFilter!=='all',activeEmail,fetchedAtMs:env.accountFetchedAt?.()}):null;
      const catalog=env.capabilities?.()?.models||emptyCapabilities;
      const rangeKey=range&&(D.overviewSummaryRangeKey?.(baseScopedRequests,range)??JSON.stringify(range));
      const rangeSummary=useMemo(()=>range?D.summarizeRequests(baseScopedRequests,range,catalog,{source:effectiveSourceFilter}):null,[baseScopedRequests,rangeKey,catalog,effectiveSourceFilter]);
      const rangeReqs=rangeSummary?.requests||[];
      const effectiveProjectFilter=dashboard&&rawProjectFilter!=null&&rangeReqs.some(r=>requestProjectId(r)===rawProjectFilter)?rawProjectFilter:null;
      const projectCheckedReqs=effectiveProjectFilter?rangeReqs.filter(r=>requestProjectId(r)===effectiveProjectFilter):rangeReqs;
      const effectiveModelFilter=dashboard&&rawModelFilter!=null&&projectCheckedReqs.some(r=>requestModelKey(r)===rawModelFilter)?rawModelFilter:null;
      const staleProject=Boolean(dashboard&&rawProjectFilter!=null&&effectiveProjectFilter==null);
      const staleModel=Boolean(dashboard&&rawModelFilter!=null&&effectiveModelFilter==null);
      R.useEffect(()=>{
        if(viewState.lastDefaultPreset!==defaultPreset){
          updateViewState({preset:defaultPreset,lastDefaultPreset:defaultPreset});
        }
      },[defaultPreset,viewState.lastDefaultPreset]);
      R.useEffect(()=>{
        if(!staleProject&&!staleModel)return;
        updateViewState({
          ...(staleProject?{projectFilter:null}:{}),
          ...(staleModel?{modelFilter:null}:{})
        });
      },[staleProject,staleModel]);
      const {summary,projectSummary,modelSummary}=useMemo(()=>{
        if(!rangeSummary)return {};
        const hasCrossFilter=Boolean(effectiveProjectFilter||effectiveModelFilter);
        const crossFilteredReqs=hasCrossFilter
          ?rangeReqs.filter(r=>(!effectiveProjectFilter||requestProjectId(r)===effectiveProjectFilter)&&(!effectiveModelFilter||requestModelKey(r)===effectiveModelFilter))
          :rangeReqs;
        const summary=hasCrossFilter
          ?D.summarizeRequests(crossFilteredReqs,range,catalog,{source:effectiveSourceFilter})
          :rangeSummary;
        const projectSummary=effectiveProjectFilter
          ?(effectiveModelFilter
            ?D.summarizeRequests(rangeReqs.filter(r=>requestModelKey(r)===effectiveModelFilter),range,[],{source:effectiveSourceFilter})
            :rangeSummary)
          :summary;
        const modelSummary=effectiveModelFilter
          ?(effectiveProjectFilter
            ?D.summarizeRequests(rangeReqs.filter(r=>requestProjectId(r)===effectiveProjectFilter),range,catalog,{source:effectiveSourceFilter})
            :rangeSummary)
          :summary;
        return {summary,projectSummary,modelSummary};
      },[rangeSummary,rangeKey,catalog,effectiveSourceFilter,effectiveProjectFilter,effectiveModelFilter]);
      const modelVariantsById=useMemo(()=>modelSummary?.requests&&typeof D.summarizeModelVariants==='function'?D.summarizeModelVariants(modelSummary.requests):new Map(),[modelSummary?.requests]);
      if(!dashboard)return h(OverviewSkeleton);
      const setPreset=next=>updateViewState({preset:next});
      const setStart=next=>updateViewState({start:next});
      const setEnd=next=>updateViewState({end:next});
      const setAccountFilter=next=>updateViewState({accountFilter:next,userPickedAccount:true});
      const setDeviceFilter=next=>updateViewState({deviceFilter:next});
      const setSourceFilter=next=>updateViewState({sourceFilter:next});
      const setProjectFilter=next=>updateViewState(prev=>({projectFilter:typeof next==='function'?next(prev.projectFilter??null):next}));
      const toggleModelFilter=key=>updateViewState(prev=>({modelFilter:(prev.modelFilter??null)===key?null:key}));
      const metaMap=showAccountFilter?accountMetaMap():null;
      const accountItems=[['all',text('全部账号','All accounts')],...accountEmails.map(email=>[email,formatAccountLabel(email,metaMap,false)]),...(hasUnattributed?[['__unattributed__',text('历史未归属','Unattributed history')]]:[])];
      const deviceItems=[['all',text('全部设备','All devices')],...devices.map(d=>[d.deviceId,d.isLocal?`${d.deviceName} (${text('本机','This device')})`:d.deviceName])];
      const activeModels=modelSummary.models.filter(m=>m.requests>0),distEntries=D.distributionModels(modelSummary.models);
      const safetyRequests=summary.requests.filter(r=>eventSourceOf(r)==='safety');
      const hasEstimatedTokens=safetyRequests.some(r=>r.trajectoryLength!=null);
      const billableCount=summary.requests.length-safetyRequests.length;
      const billablePriced=summary.priced-safetyRequests.filter(r=>r.costUsd!=null).length;
      const totalIn=(summary.inputTokens||0)+(summary.cacheReadTokens||0),avgCost=billablePriced>0?summary.cost/billablePriced:null;
      const hasUnpriced=billablePriced<billableCount;
      const fmtCycleFull=ms=>new Date(ms).toLocaleString(lang,{year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
      const fmtCycleShort=ms=>new Date(ms).toLocaleString(lang,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
      const activePools=range.activePools||[];
      const singleReset=activePools.length<=1||activePools.every(p=>Math.abs(p.resetTimeMs-activePools[0].resetTimeMs)<60000);
      const weeklyLabel=range.status==='active'
        ?(singleReset
          ?text(`${fmtCycleFull(range.start)} - 现在（${fmtCycleShort(range.resetTimeMs)} 重置）`,`${fmtCycleFull(range.start)} - Now (resets ${fmtCycleShort(range.resetTimeMs)})`)
          :text(`${fmtCycleFull(range.start)} - 现在（${activePools.map(p=>`${p.label} ${fmtCycleShort(p.resetTimeMs)}`).join(' / ')} 重置）`,`${fmtCycleFull(range.start)} - Now (resets ${activePools.map(p=>`${p.label} ${fmtCycleShort(p.resetTimeMs)}`).join(' / ')})`))
        :range.status==='unstarted'
          ?text('本轮周限额尚未开始消耗（剩余 100%）','Current weekly quota untouched (100% remaining)')
          :range.status==='expired'
            ?text('本轮周限额已过重置时间，待刷新最新周期','Weekly reset time passed; awaiting latest quota refresh')
            :!env.account?.()
              ?text('最近 7 天（正在同步周限额重置时间…）','Last 7 days (syncing weekly reset time…)')
              :text('最近 7 天（暂未读取到周限额周期）','Last 7 days (weekly quota window unavailable)');
      const weeklyTitle=range.status==='active'&&activePools.length>0?activePools.map(p=>`${p.label}: ${fmtCycleFull(p.startMs)} - ${fmtCycleFull(p.resetTimeMs)}`).join('\n'):undefined;
      const rangeSummaryText=preset==='weeklyQuota'
        ?weeklyLabel
        :preset==='all'
          ?text('全部时间','All time')
          :preset==='today'
            ?`${new Date(range.start).toLocaleDateString(lang)} 00:00 - ${text('现在','Now')}`
            :preset==='yesterday'
              ?`${new Date(range.start).toLocaleDateString(lang)} 00:00 - 24:00`
              :preset==='24h'
                ?`${fmtCycleShort(range.start)} - ${text('现在','Now')}`
                :`${new Date(range.start).toLocaleDateString(lang)} - ${new Date(range.end).toLocaleDateString(lang)}`;
      const showWeeklySourceNote=Boolean(!opts.syncSharedQuotaPool&&showAccountFilter&&accountEmails.length>1&&effectiveAccountFilter==='all'&&preset==='weeklyQuota');
      const weeklySourceTip=`${text('未开启共享额度池，全部账号按当前主账号的周限额重置周期统计','Shared quota pool is off; all accounts use the active account weekly reset cycle')}${activeEmail?` (${activeEmail})`:''}`;
      const activeDeviceObj=effectiveDeviceFilter!=='all'?devices.find(d=>d.deviceId===effectiveDeviceFilter)||null:null;
      const activeDeviceLabel=activeDeviceObj?(activeDeviceObj.isLocal?`${activeDeviceObj.deviceName} (${text('本机','This device')})`:activeDeviceObj.deviceName):'';
      const activeProjectObj=effectiveProjectFilter&&typeof D.summarizeProjects==='function'?D.summarizeProjects(rangeReqs).find(p=>p.id===effectiveProjectFilter)||null:null;
      const activeProjectLabel=effectiveProjectFilter?(effectiveProjectFilter==='__unassigned__'?text('未归属项目','Unassigned'):(activeProjectObj?.displayName||activeProjectObj?.name||effectiveProjectFilter)):'';
      const activeModelLabel=effectiveModelFilter?(effectiveModelFilter==='__unknown__'?t('未知模型'):effectiveModelFilter):'';
      const buildDrillPayload=(extra={})=>({
        account:showAccountFilter?effectiveAccountFilter:undefined,
        device:showDeviceFilter?effectiveDeviceFilter:undefined,
        source:sourceItems.length?effectiveSourceFilter:undefined,
        projectId:effectiveProjectFilter||undefined,
        projectLabel:activeProjectLabel||undefined,
        modelId:effectiveModelFilter||undefined,
        ...extra
      });
      const requestCount=(state,count,label)=>h('span',{className:'pt-status','data-state':state},h('span',{className:'pt-status-dot','aria-hidden':true}),`${count} ${t(label)}`);
      const errorCountEl=(typeof onDrillDown==='function'&&summary.errors>0)
        ?h('button',{
          type:'button',
          className:'pt-status pt-drill-link',
          'data-state':'error',
          'data-testid':'agy-overview-errors-drill',
          'data-pt-tip':text('查看错误事件','View error events'),
          onClick:()=>onDrillDown(buildDrillPayload({tab:'errors'}))
        },h('span',{className:'pt-status-dot','aria-hidden':true}),`${summary.errors} ${t('错误')}`)
        :requestCount('error',summary.errors,'错误');
      const requestDetail=h('div',null,
        h('div',{className:'pt-metric-counts'},
          requestCount('success',summary.success,'成功'),errorCountEl,
          summary.recorded>0&&requestCount('recorded',summary.recorded,'已记录')),
        summary.retryErrorCount>0&&h('div',null,`${summary.retryErrorCount} ${retryErrorsLabel()}`));
      const costDetail=(avgCost!=null||hasUnpriced)
        ?h('div',{style:{display:'flex',flexDirection:'column',gap:2}},
          avgCost!=null&&h('span',null,text(`单次均价 ${money(avgCost)}`,`Avg ${money(avgCost)} / req`)),
          hasUnpriced&&h('span',{
            'data-testid':'agy-overview-unpriced-hint',
            'data-pt-tip':text('未定价模型的请求不计入费用总计','Requests from unpriced models are excluded from total cost')
          },text(`已定价 ${billablePriced} / ${billableCount} 次请求`,`Priced ${billablePriced} / ${billableCount} requests`)))
        :false;
      const ttftTip=model=>{
        if(!(Number.isFinite(model.avgTtftMs)&&model.avgTtftMs>0))return undefined;
        const lines=[`${text('平均','Avg')}: ${fmtTtft(model.avgTtftMs)}`];
        const qParts=[];
        if(Number.isFinite(model.p50TtftMs)&&model.p50TtftMs>0)qParts.push(`P50: ${fmtTtft(model.p50TtftMs)}`);
        if(Number.isFinite(model.p90TtftMs)&&model.p90TtftMs>0)qParts.push(`P90: ${fmtTtft(model.p90TtftMs)}`);
        if(qParts.length)lines.push(qParts.join(' / '));
        const sampleCount=Number.isFinite(model.ttftCount)&&model.ttftCount>0?model.ttftCount:null;
        const bufferedCount=Number.isFinite(model.bufferedTtftCount)&&model.bufferedTtftCount>0?model.bufferedTtftCount:0;
        const genuineCount=Number.isFinite(model.genuineTtftCount)?model.genuineTtftCount:(sampleCount!=null?Math.max(0,sampleCount-bufferedCount):null);
        if(sampleCount!=null){
          if(genuineCount===0&&bufferedCount>0)lines.push(`${text('样本','Samples')}: ${sampleCount} (${text('仅短尾缓冲','buffered only')})`);
          else if(bufferedCount>0)lines.push(`${text('样本','Samples')}: ${sampleCount} (${text('已排除短尾缓冲','buffered excluded')}: ${bufferedCount})`);
          else lines.push(`${text('样本','Samples')}: ${sampleCount}`);
        }else if(bufferedCount>0){
          lines.push(`${text('短尾缓冲样本','Buffered samples')}: ${bufferedCount}`);
        }
        return lines.join('\n');
      };
      const tokensTip=model=>{
        if(!(model.tokens>0))return undefined;
        const lines=[
          `${text('未缓存输入','Uncached input')}: ${n(model.inputTokens||0)}`,
          `${t('缓存读取')}: ${n(model.cacheReadTokens||0)}`,
          `${t('输出')}: ${n(model.outputTokens||0)}`
        ];
        if(model.thinkingTokens>0)lines.push(`${t('思考 Token')}: ${n(model.thinkingTokens)}`);
        return lines.join('\n');
      };
      const activeChips=[];
      if(effectiveDeviceFilter!=='all'){
        activeChips.push(h('span',{key:'device',className:'pt-filter-chip','data-testid':'agy-overview-chip-device'},
          h('span',{'data-pt-tip':activeDeviceLabel},`${text('设备','Device')}: ${activeDeviceLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-overview-chip-device-clear','aria-label':text('清除设备筛选','Clear device filter'),onClick:()=>setDeviceFilter('all')},'×')));
      }
      if(effectiveProjectFilter){
        activeChips.push(h('span',{key:'project',className:'pt-filter-chip','data-testid':'agy-overview-chip-project'},
          h('span',{'data-pt-tip':activeProjectObj?.path||activeProjectLabel},`${text('项目','Project')}: ${activeProjectLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-overview-chip-project-clear','aria-label':text('清除项目筛选','Clear project filter'),onClick:()=>setProjectFilter(null)},'×')));
      }
      if(effectiveModelFilter){
        activeChips.push(h('span',{key:'model',className:'pt-filter-chip','data-testid':'agy-overview-chip-model'},
          h('span',{'data-pt-tip':activeModelLabel},`${text('模型','Model')}: ${activeModelLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-overview-chip-model-clear','aria-label':text('清除模型筛选','Clear model filter'),onClick:()=>updateViewState({modelFilter:null})},'×')));
      }
      return h('div',{className:'pt-stack'},
        h('div',{className:'pt-toolbar pt-filter-bar','data-testid':'agy-overview-filter-bar'},
          h(Select,{value:preset,onChange:next=>{setPreset(next);if(next!=='custom'&&next!==opts.overviewRange)void env.change?.({overviewRange:next});},label:text('时间范围','Time range'),testId:'agy-range',items:overviewRangeItems(true)}),
          showAccountFilter&&h(Select,{value:effectiveAccountFilter,onChange:setAccountFilter,label:text('账号','Account'),testId:'agy-overview-account-filter',items:accountItems,preserveValueText:true}),
          showDeviceFilter&&h(Select,{value:effectiveDeviceFilter,onChange:setDeviceFilter,label:text('设备','Device'),testId:'agy-overview-device-filter',items:deviceItems,preserveValueText:true}),
          sourceItems.length>0&&h(Select,{value:effectiveSourceFilter,onChange:setSourceFilter,label:text('来源','Source'),testId:'agy-overview-source-filter',items:sourceItems,preserveValueText:true}),
          preset==='custom'&&h(DateRangePicker,{start,end,onChange:(a,b)=>{setStart(a);setEnd(b);}}),
          preset!=='custom'&&h('span',{className:'pt-muted','data-testid':'agy-range-summary','data-pt-tip':preset==='weeklyQuota'?weeklyTitle:undefined},rangeSummaryText),
          showWeeklySourceNote&&h('span',{className:'pt-range-note','data-testid':'agy-weekly-source-note','data-pt-tip':weeklySourceTip},text('周周期按当前主账号计算','Weekly window follows active account')),
          activeChips.length>0&&h('div',{className:'pt-active-filters','data-testid':'agy-overview-active-filters'},
            ...activeChips,
            typeof onDrillDown==='function'&&h('button',{
              type:'button',
              className:'pt-filter-chip-action',
              'data-testid':'agy-overview-drill-requests',
              onClick:()=>onDrillDown(buildDrillPayload({tab:'requests'}))
            },icon('open_in_new',12),text('查看筛选请求','View filtered requests')),
            activeChips.length>1&&h('button',{
              type:'button',
              className:'pt-filter-chip-action',
              'data-testid':'agy-overview-chips-clear-all',
              onClick:()=>updateViewState({deviceFilter:'all',projectFilter:null,modelFilter:null})
            },t('清除筛选')))),
        h('div',{className:'pt-metrics'},
          h(Metric,{label:'请求次数',value:n(summary.requests.length),detail:requestDetail,values:summary.points.map(p=>p.requests),iconName:'swap_horiz'}),
          h(Metric,{label:'累计 Token',value:h(R.Fragment,null,n(summary.tokens),hasEstimatedTokens&&estimatedTokens()),detail:h('div',{style:{display:'flex',flexDirection:'column',gap:2}},h('span',null,`${n(totalIn)} ${t('输入')} / ${n(summary.outputTokens)} ${t('输出')}`),summary.cacheHitPercent!=null&&h('span',{'data-pt-tip':text(`缓存读取 ${n(summary.cacheReadTokens)} / 总输入 ${n(totalIn)}`,`Cache read ${n(summary.cacheReadTokens)} / Total input ${n(totalIn)}`)},text('缓存命中 ','Cache hit '),h('span',{className:'pt-cache-hit','data-tone':cacheTone(summary.cacheHitPercent,false),'data-testid':'agy-overview-cache-hit'},`${summary.cacheHitPercent.toFixed(1)}%`),` (${n(summary.cacheReadTokens)})`)),values:summary.points.map(p=>p.tokens),iconName:'token'}),
          h(Metric,{label:'费用',value:money(summary.cost),detail:costDetail,values:summary.points.map(p=>p.cost),iconName:'payments'})),
        h(Heatmap,{requests:summary.requests,range,metric:viewState.heatmapMetric||'tokens',onMetricChange:next=>updateViewState({heatmapMetric:next})}),
        h(Health,{summary}),
        h(Distribution,{summary,selectedModelId:effectiveModelFilter,onSelectModel:toggleModelFilter}),
        showDeviceFilter&&effectiveDeviceFilter==='all'&&h(DeviceDistribution,{summary,devices,onSelectDevice:setDeviceFilter}),
        h(ProjectUsage,{
          summary:projectSummary,
          range,
          selectedProjectId:effectiveProjectFilter,
          onSelectProject:setProjectFilter,
          metric:viewState.projectMetric||'tokens',
          onMetricChange:next=>updateViewState({projectMetric:next}),
          expanded:Boolean(viewState.projectExpanded),
          onExpandedChange:next=>updateViewState({projectExpanded:next}),
          onDrillDown:typeof onDrillDown==='function'?(pid,plabel)=>onDrillDown(buildDrillPayload({tab:'requests',projectId:pid,projectLabel:plabel})):null
        }),
        card(text('模型数据','Model statistics'),activeModels.length?h('div',{className:'pt-table-wrap'},h('table',{className:'pt-table','data-testid':'agy-model-statistics'},h('thead',null,h('tr',null,...[['模型',text('模型','Model')],['请求次数',t('请求次数')],['Token',t('Token')],['缓存命中',t('缓存命中')],['费用',t('费用')],['平均首字',text('平均首字','Avg TTFT')],['平均速度',t('平均速度')],['峰值速度',t('峰值速度')]].map(([key,label])=>h('th',{key,className:key==='模型'?'':'numeric'},label)))),h('tbody',null,...activeModels.flatMap(model=>{
          const mKey=modelFilterKey(model.id);
          const colorIdx=distEntries.findIndex(e=>e.id===model.id),chartClass=`pt-chart-${colorIdx>=0?colorIdx:5}`,mTotalIn=(model.inputTokens||0)+(model.cacheReadTokens||0),modelLabel=model.id||t('未知模型');
          const isSelected=effectiveModelFilter===mKey;
          const variantGroup=modelVariantsById.get(model.id||'')||null;
          const isVariantsExpanded=Boolean(variantGroup&&expandedModelVariants[mKey]);
          const parentRow=h('tr',{
            key:mKey,
            className:'pt-model-row',
            'data-testid':`agy-model-row-${mKey}`,
            'data-model-id':mKey,
            'data-selected':isSelected?'true':undefined,
            'data-dim':(effectiveModelFilter&&!isSelected)?'true':undefined,
            role:'button',
            tabIndex:0,
            'aria-pressed':isSelected,
            onClick:()=>toggleModelFilter(mKey),
            onKeyDown:e=>{if(e.target!==e.currentTarget)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();toggleModelFilter(mKey);}}
          },
            h('td',null,h('span',{className:`pt-distribution-model ${chartClass}`},
              h('span',{className:'pt-donut-dot','aria-hidden':true}),
              h('span',{className:'pt-label','data-pt-tip':`${modelLabel}\n${text('点击按此模型筛选概览','Click to filter overview by this model')}`},modelLabel),
              variantGroup&&h('button',{
                type:'button',
                className:'pt-variant-toggle',
                'data-testid':`agy-model-variants-toggle-${mKey}`,
                'aria-expanded':isVariantsExpanded,
                'aria-label':isVariantsExpanded?text('收起路由变体对照','Collapse routing variants'):text('展开路由变体对照','Expand routing variants'),
                'data-pt-tip':`${isVariantsExpanded?text('收起路由变体对照','Collapse routing variants'):text('展开路由变体对照','Expand routing variants')} (${variantGroup.variantCount})`,
                onKeyDown:e=>e?.stopPropagation?.(),
                onClick:e=>{e?.stopPropagation?.();setExpandedModelVariants(prev=>({...prev,[mKey]:!prev[mKey]}));}
              },h('span',{className:'pt-variant-chevron','aria-hidden':true},icon('chevron_right',12)),String(variantGroup.variantCount)),
              typeof onDrillDown==='function'&&h('button',{
                type:'button',
                className:'pt-drill-btn',
                'data-testid':`agy-model-drill-${mKey}`,
                'aria-label':text('在请求事件中查看','View in Requests'),
                'data-pt-tip':text('在请求事件中查看','View in Requests'),
                onKeyDown:e=>e?.stopPropagation?.(),
                onClick:e=>{e?.stopPropagation?.();onDrillDown(buildDrillPayload({tab:'requests',modelId:mKey}));}
              },icon('open_in_new',12)))),
            h('td',{className:'numeric'},n(model.requests)),
            h('td',{className:'numeric','data-testid':'agy-model-tokens','data-pt-tip':tokensTip(model)},n(model.tokens)),
            h('td',{className:'numeric','data-testid':'agy-model-cache-hit','data-pt-tip':mTotalIn>0?text(`缓存读取 ${n(model.cacheReadTokens)} / 总输入 ${n(mTotalIn)}`,`Cache read ${n(model.cacheReadTokens)} / Total input ${n(mTotalIn)}`):undefined},h('span',{className:'pt-cache-hit','data-tone':cacheTone(model.cacheHitPercent,false)},model.cacheHitPercent==null?'-':`${model.cacheHitPercent.toFixed(1)}%`)),
            h('td',{className:'numeric'},money(model.cost)),
            h('td',{className:'numeric','data-testid':'agy-model-avg-ttft','data-pt-tip':ttftTip(model)},Number.isFinite(model.avgTtftMs)&&model.avgTtftMs>0?`${(model.avgTtftMs/1000).toFixed(1)}s`:'-'),
            h('td',{className:'numeric'},model.avgTps==null?'-':`${model.avgTps.toFixed(1)} tok/s`),
            h('td',{className:'numeric'},model.peakTps==null?'-':`${model.peakTps.toFixed(1)} tok/s`));
          if(!isVariantsExpanded)return[parentRow];
          const variantRows=variantGroup.variants.map((v,vIdx)=>{
            const vTotalIn=(v.inputTokens||0)+(v.cacheReadTokens||0);
            const vLabel=v.unrecorded?text('未记录','Unrecorded'):v.label;
            const vRoutingDesc=v.routingKind==='mismatch'?text('异族返回','Cross-family model')
              :v.routingKind==='variant'?text('同族路由变体（多为灰度或分档）','Same-family routing variant (often rollout or tiering)')
              :v.routingKind==='matched'?text('一致','Matched'):'';
            const vNameTip=v.unrecorded
              ?text('历史缓存或空流请求未记录实际返回模型','Historical cache or empty-stream requests without recorded response model')
              :[`${text('实际返回','Actual response')}: ${v.responseModel}`,vRoutingDesc].filter(Boolean).join('\n');
            const vSpeedTip=v.avgTps==null
              ?undefined
              :(v.avgTpsMode==='stream'
                ?[
                  `${text('流式均速（已隔离短尾缓冲）','Streaming avg (excl. buffered)')}: ${v.streamAvgTps.toFixed(1)} tok/s (${v.streamCount})`,
                  v.wholeCount>0?`${text('另含端到端样本未混算','Whole-request samples excluded')}: ${v.wholeCount}`:''
                ].filter(Boolean).join('\n')
                :`${text('仅端到端样本（未混入流式均速）','Whole-request samples only')}: ${v.wholeAvgTps.toFixed(1)} tok/s (${v.wholeCount})`);
            const vReqTip=`${v.sharePercent.toFixed(1)}% (${v.success} ${t('成功')} / ${v.errors} ${t('错误')}${v.recorded>0?` / ${v.recorded} ${t('已记录')}`:''})`;
            return h('tr',{
              key:`${mKey}::var::${v.key}`,
              className:'pt-model-variant-row',
              'data-testid':`agy-model-variant-row-${mKey}-${vIdx}`,
              'data-routing':v.routingKind,
              'data-unrecorded':v.unrecorded?'true':undefined,
              'data-dim':(effectiveModelFilter&&!isSelected)?'true':undefined
            },
              h('td',null,h('span',{className:'pt-model-variant-label'},
                h('span',{className:'pt-model-variant-name','data-pt-tip':vNameTip},vLabel),
                v.routingKind==='mismatch'&&h('span',{className:'pt-routing-tag','data-routing':'mismatch'},text('异族返回','Cross-family model')),
                !v.unrecorded&&typeof onDrillDown==='function'&&h('button',{
                  type:'button',
                  className:'pt-drill-btn',
                  'data-testid':`agy-model-variant-drill-${mKey}-${vIdx}`,
                  'aria-label':text('在请求事件中查看此变体','View variant in Requests'),
                  'data-pt-tip':text('在请求事件中查看此变体','View variant in Requests'),
                  onKeyDown:e=>e?.stopPropagation?.(),
                  onClick:e=>{e?.stopPropagation?.();onDrillDown(buildDrillPayload({tab:'requests',modelId:mKey,variantResponseModel:v.responseModel,variantModelEnum:v.modelEnum??null}));}
                },icon('open_in_new',11)))),
              h('td',{className:'numeric','data-pt-tip':vReqTip},n(v.requests)),
              h('td',{className:'numeric','data-pt-tip':tokensTip(v)},n(v.tokens)),
              h('td',{className:'numeric','data-pt-tip':vTotalIn>0?text(`缓存读取 ${n(v.cacheReadTokens)} / 总输入 ${n(vTotalIn)}`,`Cache read ${n(v.cacheReadTokens)} / Total input ${n(vTotalIn)}`):undefined},h('span',{className:'pt-cache-hit','data-tone':cacheTone(v.cacheHitPercent,false)},v.cacheHitPercent==null?'-':`${v.cacheHitPercent.toFixed(1)}%`)),
              h('td',{className:'numeric'},money(v.cost)),
              h('td',{className:'numeric','data-pt-tip':ttftTip(v)},Number.isFinite(v.avgTtftMs)&&v.avgTtftMs>0?`${(v.avgTtftMs/1000).toFixed(1)}s`:'-'),
              h('td',{className:'numeric','data-testid':`agy-model-variant-tps-${mKey}-${vIdx}`,'data-pt-tip':vSpeedTip},v.avgTps==null?'-':`${v.avgTps.toFixed(1)} tok/s`),
              h('td',{className:'numeric'},v.peakTps==null?'-':`${v.peakTps.toFixed(1)} tok/s`));
          });
          return[parentRow,...variantRows];
        })))):h('div',{className:'p-6 text-center pt-muted'},text('此时间范围内暂无请求','No requests in this time range'))));
    };
const eventIndexes=new WeakMap();
function EventTable({dashboard,errors=false,initialFilter=null}) {
      const data=env.state();
      const raw=useMemo(()=>errors?[...(dashboard?.errors||[]).filter(e=>e?.error&&String(e.error).trim()),...(data?.errors||[]).filter(e=>e?.message&&String(e.message).trim()).map(e=>({...e,error:e.message,status:'error',model:data.modelName,conversationId:data.conversationId,accountEmail:dashboard?.activeAccountEmail||env.capabilities?.()?.email||''}))].sort((a,b)=>(b.timestampMs||0)-(a.timestampMs||0)):dashboard?.requests||emptyRows,[errors,dashboard?.errors,dashboard?.requests,dashboard?.activeAccountEmail,errors?data?.errors:null,errors?data?.modelName:null,errors?data?.conversationId:null,errors?env.capabilities?.()?.email:null]);
      let index=eventIndexes.get(raw);
      if(!index){
        const modelSet=new Set();
        const routingCache=new Map();
        const classify=typeof D.classifyModelRouting==='function'?D.classifyModelRouting:null;
        const unknownRouting={kind:'unknown',badge:''};
        const rowsMeta=new Array(raw.length);
        for(let i=0;i<raw.length;i++){
          const r=raw[i];
          if(r?.model)modelSet.add(r.model);
          const email=String(r?.accountEmail||'').trim().toLowerCase();
          const source=eventSourceOf(r);
          const compaction=r?.kind==='compaction'||r?.role==='compaction';
          let routing=unknownRouting;
          if(!compaction&&classify&&r?.responseModel){
            const rk=`${r.model||''}\0${r.responseModel}\0${r.modelEnum||''}`;
            routing=routingCache.get(rk);
            if(!routing){routing=classify(r);routingCache.set(rk,routing);}
          }
          rowsMeta[i]={email,source,routing,compaction};
        }
        index={models:[...modelSet],rows:rowsMeta,searches:null,anomalies:!errors&&typeof D.annotateCacheAnomalies==='function'?D.annotateCacheAnomalies(raw):new Map()};
        eventIndexes.set(raw,index);
      }
      const {models,anomalies}=index;
      const routingSwitches=useMemo(()=>!errors&&typeof D.annotateModelRoutingSwitches==='function'?D.annotateModelRoutingSwitches(raw,{accountTimeline:dashboard?.accountSwitchTimestamps||[]}):new Map(),[errors,raw,dashboard?.accountSwitchTimestamps]);

      const resolveModelDrill=(targetModelId,targetExact)=>{
        if(targetExact&&targetExact!=='all')return{exact:targetExact,group:null};
        if(!targetModelId)return{exact:'all',group:null};
        const matched=[...new Set(raw.filter(r=>requestModelKey(r)===targetModelId).map(r=>r.model).filter(Boolean))];
        if(matched.length===1)return{exact:matched[0],group:null};
        return{exact:'all',group:targetModelId};
      };
      const initModel=useMemo(()=>resolveModelDrill(initialFilter?.modelId,initialFilter?.model),[raw,initialFilter?.modelId,initialFilter?.model]);
      const [query,setQuery]=R.useState(()=>initialFilter?.query||''),[model,setModel]=R.useState(()=>initModel.exact),[modelGroup,setModelGroup]=R.useState(()=>initModel.group),[variantFilter,setVariantFilter]=R.useState(()=>initialFilter?.variantResponseModel?{responseModel:initialFilter.variantResponseModel,modelEnum:initialFilter.variantModelEnum??null}:null),[projectFilter,setProjectFilter]=R.useState(()=>initialFilter?.projectId||null),[projectLabelHint,setProjectLabelHint]=R.useState(()=>initialFilter?.projectLabel||''),[scope,setScope]=R.useState('all'),[status,setStatus]=R.useState(()=>(!errors&&initialFilter?.status)?initialFilter.status:'all'),[limit,setLimit]=R.useState(50),[copied,setCopied]=R.useState(''),[copyError,setCopyError]=R.useState('');
      const searchRef=R.useRef?.(null);
      const activeEmail=String(dashboard?.activeAccountEmail||env.capabilities?.()?.email||'').trim().toLowerCase();
      const isRemoteSsh=Boolean(dashboard?.isRemoteSsh);
      const accountEmails=collectAccountEmails(dashboard,raw,activeEmail);
      const hasUnattributed=raw.some(r=>!String(r?.accountEmail||'').trim());
      const showAccountFilter=isRemoteSsh?(accountEmails.length>1||(accountEmails.length>=1&&hasUnattributed)):(accountEmails.length>1||(Boolean(env.options?.().multiAccount)&&accountEmails.length>=1&&hasUnattributed));
      const hasActiveRows=Boolean(activeEmail&&raw.some(r=>String(r?.accountEmail||'').trim().toLowerCase()===activeEmail));
      const hasInitAccount=typeof initialFilter?.account==='string'&&initialFilter.account.length>0;
      const [accountFilter,setAccountFilter]=R.useState(()=>hasInitAccount?initialFilter.account:(!isRemoteSsh&&showAccountFilter&&hasActiveRows&&activeEmail?activeEmail:'all'));
      const [userPickedAccount,setUserPickedAccount]=R.useState(()=>hasInitAccount);
      const devices=collectDevices(dashboard,raw);
      const showDeviceFilter=!isRemoteSsh&&devices.length>1;
      const [deviceFilter,setDeviceFilter]=R.useState(()=>initialFilter?.device||'all');
      const eventOptions=env.options();
      const sourceItems=useMemo(()=>usageSourceItems(errors?[...raw,...(dashboard?.requests||[])]:raw),
        [raw,dashboard?.requests,eventOptions.includeSafetyMonitor,eventOptions.includeT3Acp,eventOptions.includeOrcaAcp,eventOptions.includeExternalAcp,eventOptions.extraAcpDirs,eventOptions.language,errors]);
      const [sourceFilter,setSourceFilter]=R.useState(()=>initialFilter?.source||'all');
      const [appliedFilterSeq,setAppliedFilterSeq]=R.useState(()=>initialFilter?.seq??null);
      R.useEffect(()=>{
        if(initialFilter?.seq==null||initialFilter.seq===appliedFilterSeq)return;
        setAppliedFilterSeq(initialFilter.seq);
        const resolved=resolveModelDrill(initialFilter.modelId,initialFilter.model);
        setQuery(initialFilter.query||'');
        setModel(resolved.exact);
        setModelGroup(resolved.group);
        setVariantFilter(initialFilter.variantResponseModel?{responseModel:initialFilter.variantResponseModel,modelEnum:initialFilter.variantModelEnum??null}:null);
        setProjectFilter(initialFilter.projectId||null);
        setProjectLabelHint(initialFilter.projectLabel||'');
        if(typeof initialFilter.account==='string'&&initialFilter.account.length>0){
          setAccountFilter(initialFilter.account);
          setUserPickedAccount(true);
        }
        if(typeof initialFilter.device==='string'&&initialFilter.device.length>0)setDeviceFilter(initialFilter.device);
        if(typeof initialFilter.source==='string'&&initialFilter.source.length>0)setSourceFilter(initialFilter.source);
        if(!errors&&typeof initialFilter.status==='string'&&initialFilter.status.length>0)setStatus(initialFilter.status);
        setScope('all');
        setLimit(50);
      },[initialFilter?.seq]);
      R.useEffect(()=>{
        if(userPickedAccount)return;
        if(!isRemoteSsh&&showAccountFilter&&hasActiveRows&&activeEmail)setAccountFilter(activeEmail);
        else if(!showAccountFilter||!hasActiveRows||isRemoteSsh)setAccountFilter('all');
      },[showAccountFilter,hasActiveRows,activeEmail,userPickedAccount,isRemoteSsh]);
      if(!dashboard)return h(EventTableSkeleton,{errors});
      const validAccountFilter=accountFilter==='all'||(accountFilter==='__unattributed__'&&hasUnattributed)||accountEmails.includes(accountFilter);
      const effectiveAccountFilter=showAccountFilter&&validAccountFilter?accountFilter:'all';
      const effectiveDeviceFilter=showDeviceFilter&&devices.some(d=>d.deviceId===deviceFilter)?deviceFilter:'all';
      const effectiveSourceFilter=sourceItems.some(([key])=>key===sourceFilter)?sourceFilter:'all';
      const metaMap=showAccountFilter?accountMetaMap():null;
      const accountItems=[['all',text('全部账号','All accounts')],...accountEmails.map(email=>[email,formatAccountLabel(email,metaMap,false)]),...(hasUnattributed?[['__unattributed__',text('历史未归属','Unattributed history')]]:[])];
      const deviceItems=[['all',text('全部设备','All devices')],...devices.map(d=>[d.deviceId,d.isLocal?`${d.deviceName} (${text('本机','This device')})`:d.deviceName])];
      const isCompaction=r=>r?.kind==='compaction'||r?.role==='compaction';
      const normalizedQuery=query.toLowerCase();
      if(normalizedQuery&&!index.searches){
        index.searches=raw.map((r,i)=>{
          const {email,source,routing,compaction}=index.rows[i];
          return `${r.model} ${r.responseModel||''} ${r.responseModelFull||''} ${r.serviceTier||''} ${routing.kind==='variant'||routing.kind==='mismatch'?routing.kind:''} ${r.id} ${r.error||''} ${r.safetyReason||''} ${r.safetyTool||''} ${email} ${r.deviceName||''} ${source} ${compaction?'compact compaction 压缩 checkpoint':''}`.toLowerCase();
        });
      }
      const rows=raw.filter((r,i)=>{
        const {email:reqEmail,source:reqSource,routing}=index.rows[i];
        const accountOk=effectiveAccountFilter==='all'||(effectiveAccountFilter==='__unattributed__'?!reqEmail:reqEmail===effectiveAccountFilter);
        const deviceOk=effectiveDeviceFilter==='all'||r?.deviceId===effectiveDeviceFilter;
        const sourceOk=effectiveSourceFilter==='all'||reqSource===effectiveSourceFilter;
        const projectOk=!projectFilter||requestProjectId(r)===projectFilter;
        const modelOk=modelGroup?requestModelKey(r)===modelGroup:(model==='all'||r.model===model);
        const variantOk=!variantFilter||(String(r?.responseModel||'').trim()===variantFilter.responseModel&&(variantFilter.modelEnum==null||r?.modelEnum===variantFilter.modelEnum));
        const statusOk=errors||status==='all'||(status==='cache-drop'?anomalies.has(r.id):(status==='routing-diff'?(routing.kind==='variant'||routing.kind==='mismatch'||routingSwitches.has(r.id)):r.status===status));
        return accountOk&&deviceOk&&sourceOk&&projectOk&&modelOk&&variantOk&&(scope==='all'||r.conversationId===data?.conversationId)&&statusOk&&(!normalizedQuery||index.searches[i].includes(normalizedQuery));
      });
      const resetFilters=()=>{
        setQuery('');
        setModel('all');
        setModelGroup(null);
        setVariantFilter(null);
        setProjectFilter(null);
        setProjectLabelHint('');
        setScope('all');
        setStatus('all');
        setAccountFilter('all');
        setDeviceFilter('all');
        setSourceFilter('all');
        setUserPickedAccount(true);
        setLimit(50);
        searchRef?.current?.focus?.();
      };
      const activeProjectObj=projectFilter&&typeof D.summarizeProjects==='function'?D.summarizeProjects(raw).find(p=>p.id===projectFilter)||null:null;
      const activeProjectLabel=projectFilter?(projectFilter==='__unassigned__'?text('未归属项目','Unassigned'):(activeProjectObj?.displayName||activeProjectObj?.name||projectLabelHint||projectFilter)):'';
      const activeModelGroupLabel=modelGroup?(modelGroup==='__unknown__'?t('未知模型'):modelGroup):'';
      const eventChips=[];
      if(projectFilter){
        eventChips.push(h('span',{key:'project',className:'pt-filter-chip','data-testid':'agy-events-chip-project'},
          h('span',{'data-pt-tip':activeProjectObj?.path||activeProjectLabel},`${text('项目','Project')}: ${activeProjectLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-events-chip-project-clear','aria-label':text('清除项目筛选','Clear project filter'),onClick:()=>{setProjectFilter(null);setProjectLabelHint('');}},'×')));
      }
      if(modelGroup){
        eventChips.push(h('span',{key:'model',className:'pt-filter-chip','data-testid':'agy-events-chip-model'},
          h('span',{'data-pt-tip':activeModelGroupLabel},`${text('模型','Model')}: ${activeModelGroupLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-events-chip-model-clear','aria-label':text('清除模型筛选','Clear model filter'),onClick:()=>setModelGroup(null)},'×')));
      }
      if(variantFilter){
        const variantChipLabel=variantFilter.modelEnum!=null?`${variantFilter.responseModel} (#${variantFilter.modelEnum})`:variantFilter.responseModel;
        eventChips.push(h('span',{key:'variant',className:'pt-filter-chip','data-testid':'agy-events-chip-variant'},
          h('span',{'data-pt-tip':variantChipLabel},`${text('实际返回','Actual response')}: ${variantChipLabel}`),
          h('button',{type:'button',className:'pt-filter-chip-clear','data-testid':'agy-events-chip-variant-clear','aria-label':text('清除变体筛选','Clear variant filter'),onClick:()=>setVariantFilter(null)},'×')));
      }
      const columns=errors?['时间',text('模型','Model'),'错误','']:['时间',text('模型','Model'),'结果','速度 / 延迟','输入','缓存读取',text('缓存命中率','Cache hit rate'),'输出','费用'];
      const costTip=!errors?pricingBasisTooltip(activePricingMode(dashboard),activePlanContext()):undefined;
      const copy=async r=>{try{await navigator.clipboard.writeText(r.error);setCopied(r.id);setCopyError('');}catch{setCopyError(text('复制失败，请重试','Copy failed. Try again.'));}};
      const speedTip=r=>{
        const parts=[];
        const compact=isCompaction(r);
        if(compact){
          if(r.tps!=null&&r.tps>0)parts.push(text(`压缩总吞吐（含预填充）：${r.tps} tok/s`,`Compaction throughput (incl. prefill): ${r.tps} tok/s`));
          if(r.durationMs!=null)parts.push(text(`压缩总耗时：${(r.durationMs/1000).toFixed(1)}s`,`Compaction duration: ${(r.durationMs/1000).toFixed(1)}s`));
          return parts.length?parts.join('\n'):undefined;
        }
        if(r.tps!=null)parts.push(r.tpsMode==='whole'?text(`端到端吞吐（短尾缓冲）：${r.tps} tok/s`,`Whole-request throughput (buffered): ${r.tps} tok/s`):text(`流式生成速度：${r.tps} tok/s`,`Streaming decode speed: ${r.tps} tok/s`));
        if(r.wholeTps!=null&&r.tpsMode==='stream')parts.push(text(`含首字端到端吞吐：${r.wholeTps} tok/s`,`End-to-end (incl. TTFT): ${r.wholeTps} tok/s`));
        if(r.ttftMs!=null)parts.push(text(`首字延迟 (TTFT)：${(r.ttftMs/1000).toFixed(1)}s`,`TTFT: ${(r.ttftMs/1000).toFixed(1)}s`));
        if(r.streamingMs!=null)parts.push(text(`流式输出耗时：${(r.streamingMs/1000).toFixed(1)}s`,`Streaming duration: ${(r.streamingMs/1000).toFixed(1)}s`));
        return parts.length?parts.join('\n'):undefined;
      };
      const anomalyTip=a=>{
        if(!a)return undefined;
        const sec=Math.round(a.gapMs/1000);
        if(a.kind==='missed')return text(`短间隔连续未命中：距上次同模型请求（输入 ${n(a.prevTotalIn)}）仅 ${sec} 秒，缓存读取仍为 0`,`Repeated cache miss ${sec}s after previous same-model request (${n(a.prevTotalIn)} input): 0 cache read`);
        return text(`短间隔${a.kind==='cleared'?'缓存清空':'缓存骤降'}：距上次同模型请求 ${sec} 秒，缓存命中率由 ${a.prevHit.toFixed(1)}% (${n(a.prevCache)}) 降至 ${a.curHit.toFixed(1)}% (${n(a.curCache)})`,`Cache ${a.kind==='cleared'?'wiped':'dropped'} ${sec}s after previous same-model request: ${a.prevHit.toFixed(1)}% (${n(a.prevCache)}) -> ${a.curHit.toFixed(1)}% (${n(a.curCache)})`);
      };
      return h('div',{className:'pt-stack'},
        h('div',{className:'pt-toolbar pt-filter-bar','data-testid':errors?'agy-errors-filter-bar':'agy-requests-filter-bar'},
          h('div',{className:'pt-search'},icon('search',15,{'aria-hidden':true}),h('input',{ref:searchRef,type:'search',value:query,style:{outline:'none',boxShadow:'none',border:0,background:'transparent'},'aria-label':t('搜索事件'),placeholder:t('搜索事件'),onChange:e=>setQuery(e.target.value)})),
          showAccountFilter&&h(Select,{value:effectiveAccountFilter,onChange:next=>{setUserPickedAccount(true);setAccountFilter(next);},label:text('账号','Account'),testId:'agy-account-filter',items:accountItems,preserveValueText:true}),
          showDeviceFilter&&h(Select,{value:effectiveDeviceFilter,onChange:setDeviceFilter,label:text('设备','Device'),testId:'agy-device-filter',items:deviceItems,preserveValueText:true}),
          sourceItems.length>0&&h(Select,{value:effectiveSourceFilter,onChange:setSourceFilter,label:text('来源','Source'),testId:'agy-source-filter',items:sourceItems,preserveValueText:true}),
          h(Select,{value:model,onChange:next=>{setModel(next);setModelGroup(null);},label:text('模型','Model'),testId:'agy-model-filter',items:[['all','全部模型'],...models.map(m=>[m,m])]}),
          h(Select,{value:scope,onChange:setScope,label:text('会话','Conversation'),testId:'agy-scope-filter',items:[['all','全部会话'],['current','当前会话']]}),
          !errors&&h(Select,{value:status,onChange:setStatus,label:'结果',testId:'agy-result-filter',items:[['all','全部结果'],['success','成功'],['error','错误'],['recorded','已记录'],['cache-drop',text('缓存异常','Cache anomaly')],['routing-diff',text('路由变体/差异','Routing variant/diff')]]}),
          eventChips.length>0&&h('div',{className:'pt-active-filters','data-testid':'agy-events-active-filters'},...eventChips)),
        copyError&&h('div',{role:'alert'},copyError),
        h('div',{className:'pt-card pt-table-wrap',role:rows.length?'region':undefined,tabIndex:rows.length?0:undefined,'aria-label':rows.length?t(errors?'错误事件':'请求事件'):undefined},
          h('table',{key:errors?'errors':'requests',className:`pt-table ${errors?'pt-errors':'pt-requests'}`,'data-testid':errors?'agy-errors-table':'agy-requests-table'},
            h('colgroup',null,...(errors?[164,190,null,48]:[164,null,74,98,78,86,88,76,78]).map((width,index)=>h('col',{key:index,style:width?{width}:undefined}))),
            h('thead',null,h('tr',null,...columns.map((label,index)=>h('th',{key:index,className:!errors&&index>=3?(label==='费用'?'numeric pt-cost-th':'numeric'):'','data-pt-tip':!errors&&label==='费用'?costTip:undefined},t(label))))),
            h('tbody',null,...rows.slice(0,limit).map((r,index)=>{
              const anomaly=!errors?anomalies.get(r.id):null;
              const compact=isCompaction(r);
              const reqSource=eventSourceOf(r);
              const showSourceBadge=sourceItems.length>0;
              const safetyDetails=r.safetyStage?[
                r.safetyStage==='stage2'?text('第二阶段','Stage 2'):text('第三阶段','Stage 3'),
                r.safetyReason&&`${text('触发原因','Trigger reason')} ${r.safetyReason}${r.safetyTool?` (${r.safetyTool})`:''}`,
                r.trajectoryLength!=null&&`${text('轨迹字符数','Trajectory characters')} ${n(r.trajectoryLength)}`,
                r.parentFailed&&text('第二阶段失败后启动','Started after Stage 2 failed')
              ].filter(Boolean).join(' / '):'';
              const hitTone=cacheTone(r.cacheHitPercent,Boolean(anomaly));
              const reqEmail=String(r?.accountEmail||'').trim().toLowerCase();
              const routing=!compact&&typeof D.classifyModelRouting==='function'?D.classifyModelRouting(r):{kind:'unknown',badge:''};
              const routingSwitch=!errors?routingSwitches.get(r.id):null;
              const switchTip=routingSwitch?`${routingSwitch.from} → ${routingSwitch.to} (${routingSwitch.nearAccountSwitch?text('与切号同步','Synced with account switch'):text('同账号内切换','Switched within same account')})`:'';
              const modelTip=[
                r.model||'',
                r.responseModel?`${text('实际返回','Actual response')}: ${r.responseModel}`:'',
                r.responseModelFull&&r.responseModelFull!==r.responseModel?`${text('完整模型','Full model')}: ${r.responseModelFull}`:'',
                r.serviceTier?`${text('服务档位','Service tier')}: ${r.serviceTier}`:'',
                routing.kind==='mismatch'?text('异族返回','Cross-family model'):routing.kind==='variant'?text('同族路由变体（多为灰度或分档）','Same-family routing variant (often rollout or tiering)'):'',
                switchTip
              ].filter(Boolean).join('\n')||undefined;
              const showRoutingSubline=Boolean(!compact&&r.responseModel&&(routing.kind==='variant'||routing.kind==='mismatch'||routingSwitch));
              const sourceBadgeEl=showSourceBadge&&h('span',{className:'pt-source-tag','data-source':reqSource,'data-testid':'agy-request-source-badge',translate:reqSource==='safety'?undefined:'no','data-pt-tip':reqSource==='safety'?safetyDetails:reqSource==='cli'?text('Antigravity CLI 终端','Antigravity CLI'):reqSource==='t3'?'T3 Code Antigravity ACP':reqSource==='orca'?'Orca Antigravity ACP':reqSource==='acp'?`${r.acpLabel||'ACP'} Antigravity ACP`:text('Antigravity 桌面端','Antigravity Desktop App')},reqSource==='safety'?text('权限审核','Safety'):reqSource==='cli'?'CLI':reqSource==='t3'?'T3 Code':reqSource==='orca'?'Orca':reqSource==='acp'?(r.acpLabel||'ACP'):'App');
              const mismatchBadgeEl=routing.kind==='mismatch'&&h('span',{className:'pt-routing-tag','data-routing':'mismatch','data-testid':'agy-request-routing-badge','data-pt-tip':modelTip},text('异族返回','Cross-family model'));
              const switchBadgeEl=routingSwitch&&h('span',{className:'pt-routing-tag','data-routing':'switched','data-testid':'agy-request-routing-switch-badge','data-pt-tip':switchTip},'⇄');
              const inlineSubMeta=showRoutingSubline&&!errors;
              return h('tr',{key:`${errors?'err':'req'}:${r.id}:${index}`,className:anomaly?'pt-cache-drop-row':undefined,'data-cache-anomaly':anomaly?anomaly.kind:undefined},
                h('td',{className:'pt-muted pt-date'},h(errors?'div':R.Fragment,errors?{className:'pt-error-cell-content'}:null,time(r.timestampMs),((showAccountFilter&&effectiveAccountFilter==='all')||(isRemoteSsh&&Boolean(reqEmail)))&&h('div',{className:'pt-label','data-testid':'agy-request-account',style:{fontSize:11,opacity:.85},'data-pt-tip':reqEmail?(isAccountPrivacy()?undefined:reqEmail):text('升级前或未记录账号时间线的历史请求','Historical request recorded before account timeline tracking')},formatAccountLabel(reqEmail,metaMap,true)),showDeviceFilter&&effectiveDeviceFilter==='all'&&r.deviceName&&h('div',{className:'pt-label','data-testid':'agy-request-device',style:{fontSize:11,opacity:.75}},r.deviceName))),
                h('td',{'data-pt-tip':modelTip},h(errors?'div':R.Fragment,errors?{className:'pt-error-cell-content'}:null,
                  h('div',{className:'pt-model-cell'},
                    h('span',{className:'pt-error-text'},r.model||t('未知模型')),
                    !inlineSubMeta&&mismatchBadgeEl,
                    !inlineSubMeta&&switchBadgeEl,
                    !inlineSubMeta&&sourceBadgeEl,
                    compact&&h('span',{className:'pt-compaction-tag','data-testid':'agy-request-compaction-badge','data-pt-tip':text('上下文压缩','Context compaction')},text('压缩','Compact'))),
                  showRoutingSubline&&h('div',{className:'pt-routing-meta'},
                    inlineSubMeta&&sourceBadgeEl,
                    inlineSubMeta&&mismatchBadgeEl,
                    inlineSubMeta&&switchBadgeEl,
                    h('span',{className:'pt-routing-subline','data-routing':routing.kind,'data-testid':'agy-request-routing-subline','data-pt-tip':modelTip},r.responseModel)),
                  safetyDetails&&h('div',{className:'pt-muted pt-label','data-testid':'agy-safety-event-details','data-pt-tip':safetyDetails},safetyDetails))),
                errors?h(R.Fragment,null,h('td',null,
                  /stream\s+idle\s+timeout|stream\s+reading\s+error\b.*(?:unexpected\s+eof|context\s+deadline\s+exceeded|idle\s+timeout)/i.test(String(r.error||''))
                    ?h('span',{className:'pt-model-cell'},
                        h('span',{className:'pt-cache-drop-tag','data-testid':'agy-error-stream-stall-badge','data-pt-tip':text('上游流式连接意外中断或触发内核 10 分钟空闲超时','Upstream stream connection dropped or hit the 10m idle timeout')},text('断流超时','Stream stall')),
                        h('span',{className:'pt-error-text',title:r.error||undefined,'data-pt-tip':r.error||undefined,'data-pt-tip-mono':'true'},r.error))
                    :h('span',{className:'pt-error-text',title:r.error||undefined,'data-pt-tip':r.error||undefined,'data-pt-tip-mono':'true'},r.error)),
                  h('td',{className:'pt-error-copy'},h(Uy,{variant:'ghost',size:'icon',tooltip:t(copied===r.id?'已复制':'复制'),'aria-label':text('复制错误','Copy error'),'data-testid':'agy-copy-error',onClick:()=>{void copy(r);}},icon(copied===r.id?'check':'content_copy',15)))):
                h(R.Fragment,null,
                  h('td',null,h(Status,{value:r.status})),
                  h('td',{className:'numeric','data-pt-tip':speedTip(r)},r.tps==null?'-':`${r.tps} tok/s`,h('div',{className:'pt-muted'},r.ttftMs!=null?`${(r.ttftMs/1000).toFixed(1)}s`:(compact&&r.durationMs!=null?`${(r.durationMs/1000).toFixed(1)}s`:'-'))),
                  h('td',{className:'numeric'},r.estimated&&r.trajectoryLength==null?'–':n(r.inputTokens),r.estimated&&r.trajectoryLength!=null&&estimatedTokens()),
                  h('td',{className:'numeric'},n(r.cacheReadTokens)),
                  h('td',{className:'numeric','data-testid':'agy-request-cache-hit','data-pt-tip':anomalyTip(anomaly)},
                    h('span',{className:'pt-cache-hit','data-tone':hitTone},r.cacheHitPercent==null?'-':`${r.cacheHitPercent.toFixed(1)}%`),
                    anomaly&&h('div',null,h('span',{className:'pt-cache-drop-tag','data-testid':'agy-cache-drop-badge'},text(anomaly.kind==='cleared'?'缓存异常':anomaly.kind==='missed'?'未命中':'骤降',anomaly.kind==='cleared'?'Anomaly':anomaly.kind==='missed'?'Missed':'Drop')))),
                  h('td',{className:'numeric'},n(r.outputTokens)),
                  h('td',{className:'numeric'},h('span',{className:'pt-cost-val','data-high':r.costUsd!=null&&r.costUsd>=1?'true':undefined},money(r.costUsd)))));
            }))),
          !rows.length&&h('div',{className:'pt-empty-state','data-testid':'agy-events-empty'},
            h('span',{className:'pt-empty-icon','aria-hidden':true},icon(raw.length?'search':'receipt_long',18)),
            h('strong',{role:'status'},raw.length?text('无匹配结果','No matching results'):t(errors?'暂无错误记录':'暂无请求记录')),
            raw.length>0&&h(Uy,{variant:'secondary',size:'sm',type:'button',onClick:resetFilters,'data-testid':'agy-events-clear-filter'},text('清除筛选','Clear filter')))),
        h('div',{className:'pt-row pt-muted'},`${Math.min(limit,rows.length)} / ${rows.length}`,rows.length>limit&&button('显示更多',()=>setLimit(limit+100))));
    };
function PlanBadge({tier}){const cap=env.capabilities()||{},plan=tier?D.subscriptionIdentity(tier):(cap.subscription||D.subscriptionIdentity(cap.tier||{id:cap.planId,name:cap.plan}));return h('span',{className:'pt-plan-badge','data-plan':plan.style,'data-testid':'agy-subscription-badge','data-pt-tip':plan.family==='ultra'&&!plan.multiplier?text('客户端未提供 Ultra 倍率','The client does not report the Ultra multiplier'):undefined},h('span',{className:'pt-plan-symbol'},icon(plan.family==='ultra'?'auto_awesome':'verified',20)),plan.label);};
function planInfoOf(tier){if(D?.subscriptionIdentity)return D.subscriptionIdentity(tier||{});const name=tier?.name||'';const id=tier?.id||'';const v=`${name} ${id}`;const family=/ultra/i.test(v)?'ultra':/\bpro\b/i.test(v)?'pro':/plus/i.test(v)?'plus':/team/i.test(v)?'team':/free/i.test(v)?'free':'unknown';return{family,multiplier:null,style:family,label:name||'-',id};};
function shortPlanLabel(plan){if(plan.family==='ultra')return plan.multiplier?`Ultra ${plan.multiplier}x`:'Ultra';if(plan.family==='pro')return 'Pro';if(plan.family==='plus')return 'Plus';if(plan.family==='team')return 'Team';if(plan.family==='free')return 'Free';return plan.label||'-';};
function PlanMiniBadge({tier}){const plan=planInfoOf(tier);return h('span',{className:'pt-acct-plan-mini','data-plan':plan.style},shortPlanLabel(plan));};
function ListViewIcon(){return h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round','aria-hidden':true},h('line',{x1:8,y1:6,x2:21,y2:6}),h('line',{x1:8,y1:12,x2:21,y2:12}),h('line',{x1:8,y1:18,x2:21,y2:18}),h('circle',{cx:4,cy:6,r:1,fill:'currentColor'}),h('circle',{cx:4,cy:12,r:1,fill:'currentColor'}),h('circle',{cx:4,cy:18,r:1,fill:'currentColor'}));};
function CardViewIcon(){return h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('rect',{x:3,y:3,width:7,height:7,rx:1.5}),h('rect',{x:14,y:3,width:7,height:7,rx:1.5}),h('rect',{x:3,y:14,width:7,height:7,rx:1.5}),h('rect',{x:14,y:14,width:7,height:7,rx:1.5}));};
function TagIcon(){return h('svg',{width:11,height:11,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z'}),h('circle',{cx:7,cy:7,r:1.5,fill:'currentColor'}));};
function AccountsManageIcon(){return h('svg',{width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2'}),h('circle',{cx:9,cy:7,r:3.5}),h('path',{d:'M22 21v-2a4 4 0 0 0-3-3.87'}),h('path',{d:'M16 3.5a3.5 3.5 0 0 1 0 7'}));};
function GripIcon(){return h('svg',{width:13,height:13,viewBox:'0 0 24 24',fill:'currentColor','aria-hidden':true},h('circle',{cx:9,cy:6,r:1.5}),h('circle',{cx:15,cy:6,r:1.5}),h('circle',{cx:9,cy:12,r:1.5}),h('circle',{cx:15,cy:12,r:1.5}),h('circle',{cx:9,cy:18,r:1.5}),h('circle',{cx:15,cy:18,r:1.5}));};
function EyeIcon({off=false,size=15}){return off?h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94'}),h('path',{d:'M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19'}),h('path',{d:'M14.12 14.12a3 3 0 1 1-4.24-4.24'}),h('line',{x1:1,y1:1,x2:23,y2:23})):h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.9,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z'}),h('circle',{cx:12,cy:12,r:3}));};
function AliasTag({alias}){if(!alias)return null;const masked=isAccountPrivacy();return h('span',{className:'pt-acct-alias-tag','data-pt-tip':masked?undefined:alias,'data-testid':'agy-account-alias-tag'},h(TagIcon),h('span',null,masked?'***':alias));};
function NoteIcon({size=11}){return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z'}),h('polyline',{points:'14 2 14 8 20 8'}),h('line',{x1:8,y1:13,x2:16,y2:13}),h('line',{x1:8,y1:17,x2:13,y2:17}));};
function NoteAddIcon({size=12}){return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M12 20h9'}),h('path',{d:'M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z'}));};
const BurnChartIcon=({size=13})=>h('svg',{width:size,height:size,viewBox:'0 0 16 16',fill:'none',stroke:'currentColor',strokeWidth:'1.55',strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},h('path',{d:'M2.25 11.5L5.75 8L8.75 10.25L13.75 4.75'}),h('path',{d:'M10.75 4.75H13.75V7.75'}));
function buildSparklineFallback(rawPoints,{width=200,height=56,padX=6,padY=6}={}){
      const H=helpers();
      if(typeof H?.buildBurnCurveSparkline==='function')return H.buildBurnCurveSparkline(rawPoints,{width,height,padX,padY});
      const plotW=Math.max(1,width-padX*2),plotH=Math.max(1,height-padY*2);
      const yFor=f=>Number((padY+(1-f)*plotH).toFixed(2));
      const refLines=[{pct:100,y:yFor(1)},{pct:50,y:yFor(0.5)},{pct:0,y:yFor(0)}];
      const valid=(Array.isArray(rawPoints)?rawPoints:[]).map(p=>({atMs:Number(p?.atMs),fraction:typeof p?.fraction==='number'?Math.max(0,Math.min(1,p.fraction)):NaN})).filter(p=>Number.isFinite(p.atMs)&&p.atMs>0&&Number.isFinite(p.fraction)).sort((a,b)=>a.atMs-b.atMs);
      let sliceStart=0;
      for(let i=1;i<valid.length;i++){if(valid[i].fraction-valid[i-1].fraction>=0.15)sliceStart=i;}
      const series=sliceStart>0?valid.slice(sliceStart):valid;
      if(series.length<2)return {width,height,sampleCount:series.length,hasCurve:false,points:[],polylinePoints:'',linePath:'',areaPath:'',refLines,latestPoint:series[0]?{x:width-padX,y:yFor(series[0].fraction),...series[0]}:null,firstAtMs:series[0]?.atMs??null,lastAtMs:series.at(-1)?.atMs??null,startFraction:series[0]?.fraction??null,endFraction:series.at(-1)?.fraction??null,deltaPercent:0,consumedPercent:0,spanMs:0,tone:'ok'};
      const firstAtMs=series[0].atMs,lastAtMs=series.at(-1).atMs,spanMs=Math.max(0,lastAtMs-firstAtMs);
      const pts=series.map((p,i)=>({...p,x:Number((padX+(spanMs>0?(p.atMs-firstAtMs)/spanMs:i/(series.length-1))*plotW).toFixed(2)),y:yFor(p.fraction)}));
      let linePath=`M ${pts[0].x} ${pts[0].y}`;
      for(let i=1;i<pts.length;i++){const mx=Number(((pts[i-1].x+pts[i].x)/2).toFixed(2));linePath+=` C ${mx} ${pts[i-1].y}, ${mx} ${pts[i].y}, ${pts[i].x} ${pts[i].y}`;}
      const latestPoint=pts.at(-1),baseY=yFor(0),areaPath=`${linePath} L ${latestPoint.x} ${baseY} L ${pts[0].x} ${baseY} Z`;
      const endF=latestPoint.fraction,startF=pts[0].fraction;
      return {width,height,sampleCount:pts.length,hasCurve:true,points:pts,polylinePoints:pts.map(p=>`${p.x},${p.y}`).join(' '),linePath,areaPath,refLines,latestPoint,firstAtMs,lastAtMs,startFraction:startF,endFraction:endF,deltaPercent:Number(((endF-startF)*100).toFixed(1)),consumedPercent:Number(Math.max(0,(startF-endF)*100).toFixed(1)),spanMs,tone:endF<0.1?'critical':endF<0.25?'warning':'ok'};
    };
function QuotaBurnCard({info}){
      if(!info)return null;
      const H=helpers(),opts=env.options?.()||{},lang=opts.language||'zh-CN',now=Date.now();
      const chart=buildSparklineFallback(info.points,{width:200,height:56});
      const tone=info.likelyReset?'muted':(info.tone||chart.tone||'ok');
      const strokeColor=tone==='critical'?'var(--error)':tone==='warning'?'var(--warning)':tone==='muted'?'var(--muted-foreground)':'var(--primary)';
      const fmtAxis=ms=>{
        if(!Number.isFinite(ms))return '';
        try{
          return info.window==='weekly'
            ?new Date(ms).toLocaleString(lang,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
            :new Date(ms).toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit',hour12:false});
        }catch{return '';}
      };
      const fmtReset=ms=>{
        if(!Number.isFinite(ms))return '';
        if(ms<=now)return text('预计已重置','Likely reset');
        const cd=H?.formatResetCountdown?H.formatResetCountdown(ms,now,lang):'';
        return cd||fmtAxis(ms);
      };
      const observedLabel=Number.isFinite(info.observedAtMs)
        ?(H?.formatRelativeTime?`${text('观测于 ','Observed ')}${H.formatRelativeTime(info.observedAtMs,now,lang)}`:fmtAxis(info.observedAtMs))
        :'';
      const resetLabel=info.likelyReset?text('预计已重置','Likely reset'):fmtReset(info.resetTimeMs);
      const pctText=info.observedFraction==null?'-':`${(info.observedFraction*100).toFixed(1)}%`;
      const spanLabel=chart.hasCurve&&chart.spanMs>0?(H?.formatBurnSpan?H.formatBurnSpan(chart.spanMs,lang):`${Math.max(1,Math.round(chart.spanMs/60000))}m`):'';
      const deltaSummary=chart.hasCurve
        ?(chart.consumedPercent>=0.1
          ?`${text('净消耗 ','Net burn ')}${chart.consumedPercent.toFixed(1)}%`
          :chart.deltaPercent>=0.1
            ?`${text('回升 ','Recovered ')}+${chart.deltaPercent.toFixed(1)}%`
            :text('区间内无变化','No change'))
        :'';
      const cleanGradId=`pt-burn-g-${String(info.key||'curve').replace(/[^a-zA-Z0-9_-]/g,'')}`;
      return h('div',{className:'pt-burn-card','data-agy-powertools-root':'burn-popover'},
        h('div',{className:'pt-burn-pop-head'},
          h('div',{className:'pt-burn-pop-title'},
            h('span',null,info.groupLabel||'-'),
            h('span',{className:'pt-acct-win-tag'},info.window==='weekly'?text('周','7d'):'5H')),
          info.likelyReset
            ?h('span',{className:'pt-quota-reset-badge','data-testid':'agy-burn-likely-reset'},text('预计已重置','Likely reset'))
            :h('span',{className:'pt-burn-pop-pct',style:{color:strokeColor}},pctText)),
        (observedLabel||resetLabel)&&h('div',{className:'pt-burn-pop-meta'},
          observedLabel&&h('span',{'data-testid':'agy-burn-observed-at'},observedLabel),
          resetLabel&&!info.likelyReset&&h('span',{'data-testid':'agy-burn-reset-at'},resetLabel),
          info.likelyReset&&info.observedFraction!=null&&h('span',null,`${text('上次观测 ','Last observed ')}${pctText}`)),
        h('div',{className:'pt-burn-chart-box'},
          chart.hasCurve
            ?h(R.Fragment,null,
                h('svg',{className:'pt-burn-svg',width:chart.width,height:chart.height,viewBox:`0 0 ${chart.width} ${chart.height}`,'aria-hidden':true,'data-testid':'agy-quota-burn-svg'},
                  h('defs',null,
                    h('linearGradient',{id:cleanGradId,x1:'0',y1:'0',x2:'0',y2:'1'},
                      h('stop',{offset:'0%',stopColor:strokeColor,stopOpacity:'0.26'}),
                      h('stop',{offset:'100%',stopColor:strokeColor,stopOpacity:'0.02'}))),
                  ...chart.refLines.map(rl=>h('line',{key:rl.pct,x1:4,y1:rl.y,x2:chart.width-4,y2:rl.y,stroke:'var(--border)',strokeOpacity:'0.68',strokeWidth:'1',strokeDasharray:rl.pct===50?'2 3':undefined})),
                  h('path',{d:chart.areaPath,fill:`url(#${cleanGradId})`,'data-testid':'agy-quota-burn-area'}),
                  h('path',{d:chart.linePath,fill:'none',stroke:strokeColor,strokeWidth:'1.8',strokeLinecap:'round',strokeLinejoin:'round','data-testid':'agy-quota-burn-line'}),
                  chart.latestPoint&&h('circle',{cx:chart.latestPoint.x,cy:chart.latestPoint.y,r:'4.8',fill:strokeColor,fillOpacity:'0.22'}),
                  chart.latestPoint&&h('circle',{cx:chart.latestPoint.x,cy:chart.latestPoint.y,r:'2.5',fill:strokeColor,stroke:'var(--popover,var(--card))',strokeWidth:'1.2','data-testid':'agy-quota-burn-dot'})),
                h('div',{className:'pt-burn-axis'},
                  h('span',null,fmtAxis(chart.firstAtMs)),
                  h('span',null,fmtAxis(chart.lastAtMs))))
            :h('div',{className:'pt-burn-empty','data-testid':'agy-quota-burn-empty'},text('采样积累中，至少需要 2 次观测以绘制消耗曲线','Collecting samples; at least 2 observations needed for burn curve'))),
        chart.hasCurve&&h('div',{className:'pt-burn-foot','data-testid':'agy-quota-burn-footer'},
          h('span',{className:'pt-burn-delta'},deltaSummary),
          h('span',null,spanLabel?`${chart.sampleCount} ${text('次采样','samples')} | ${spanLabel}`:`${chart.sampleCount} ${text('次采样','samples')}`)));
    };
function AccountAvatar({account,size='sm'}){
      const H=helpers(),plan=planInfoOf(account?.tier);
      if(account?.avatarUrl){
        return h('span',{className:'pt-acct-avatar','data-size':size,'data-photo':'true','aria-hidden':true},h('img',{src:account.avatarUrl,alt:'',className:'pt-acct-avatar-img'}));
      }
      const initial=H?H.accountInitials(account):String(account?.name||account?.email||account?.alias||'A').trim().slice(0,1).toUpperCase()||'A';
      return h('span',{className:'pt-acct-avatar','data-plan':plan.style,'data-size':size,'aria-hidden':true},initial);
    };
function bucketToneColor(tone){return tone==='critical'?'var(--error)':tone==='warning'?'var(--warning)':'var(--primary)';};
function displayAccountName(account,masked=isAccountPrivacy()){
      const rawName=String(account?.name||'').trim();
      const rawEmail=String(account?.email||'').trim();
      const emailPrefix=rawEmail.includes('@')?rawEmail.split('@')[0]:rawEmail;
      if(!masked)return rawName||emailPrefix||'-';
      if(!rawName)return emailPrefix?maskAccountEmail(emailPrefix):'-';
      if(rawName.includes('@'))return maskAccountEmail(rawName);
      if(emailPrefix&&rawName.toLowerCase()===emailPrefix.toLowerCase()){
        return emailPrefix.length>=3?`${emailPrefix.slice(0,2)}***`:emailPrefix.length===2?`${emailPrefix[0]}***`:'***';
      }
      return rawName;
    };
function shortGroupName(group){return group?.shortName||helpers()?.quotaGroupMeta?.(group)?.shortName||(group?.key==='gemini'?'Gemini':'Claude / GPT');};
function compactGroupName(group){return group?.compactName||group?.shortName||helpers()?.quotaGroupMeta?.(group)?.compactName||(group?.key==='gemini'?'Gemini':'Claude/GPT');};
let activeModalCount=0;
function ModalFrame({open,title,onClose,testId,children}){
      R.useEffect(()=>{if(!open)return;activeModalCount++;return()=>{activeModalCount=Math.max(0,activeModalCount-1);};},[open]);
      R.useEffect(()=>{if(!open)return;const onKey=e=>{if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();onClose?.();}};window.addEventListener('keydown',onKey,true);return()=>window.removeEventListener('keydown',onKey,true);},[open,onClose]);
      if(!open)return null;
      const portal=typeof globalThis.ReactDOM?.createPortal==='function'&&document?.body;
      if(!portal&&typeof Wz==='function'){return h(Wz,{isOpen:true,positioning:'fixed',onClose,title,className:'max-w-md rounded-xl bg-background',innerContentClassName:'px-1 -mx-1',scrollToBottomOnOpen:false},h('div',{'data-testid':testId},children));}
      const modal=h('div',{className:'pt-acct-modal-backdrop','data-agy-modal-root':'',style:portal?{zIndex:2147483647}:undefined,onMouseDown:e=>{if(e.target===e.currentTarget)onClose?.();}},
        h('div',{role:'dialog','aria-modal':'true','aria-label':title,'data-testid':testId,className:'pt-acct-modal-card'},
          h('div',{className:'pt-row'},h('strong',{style:{fontSize:15,fontWeight:'var(--agy-fw-semibold,600)',lineHeight:1.35}},title),h(Uy,{variant:'ghost',size:'icon',type:'button','aria-label':t('关闭'),onClick:onClose},icon('close',16))),
          children));
      return portal?globalThis.ReactDOM.createPortal(modal,document.body):modal;
    };
const currentAccountRestoreLabel=()=>text('恢复当前账号','Use current account');
const currentAccountRestoreTooltip=()=>text('将当前窗口账号的已保存凭据写回系统','Write the current window account’s saved credentials to the system');
function SwitchConfirmModal({target,active,useCurrentAccount=false,runningTurn,busy,error,isRemoteSsh=false,sshHost='',onConfirm,onCancel}){
      const display=a=>a?`${displayAccountName(a)} (${shownAccountEmail(a.email)})`:'-';
      const hostLabel=sshHost||text('当前 SSH 主机','this SSH host');
      const restoreCurrent=useCurrentAccount&&target&&target.id===active?.id;
      const title=restoreCurrent?currentAccountRestoreLabel():text('切换账号','Switch account');
      return h(ModalFrame,{open:!!target,title,onClose:busy?undefined:onCancel,testId:'agy-account-switch-dialog'},
        h('div',{className:'pt-stack',style:{gap:12}},
          h('div',{style:{fontSize:13,lineHeight:1.6}},restoreCurrent
            ?h(R.Fragment,null,h('strong',null,display(target)),h('div',null,text('此操作会用当前窗口账号的已保存凭据替换系统里的凭据。','This replaces the system credential with the saved credentials for the current window account.')))
            :target&&target.id===active?.id&&target.email===active.email
            ?text(`即将重新应用 ${display(target)} 的登录凭据。`,`Reapply the saved credentials for ${display(target)}.`)
            :text(`即将从 ${display(active)} 切换到 ${display(target)}。`,`Switch from ${display(active)} to ${display(target)}.`)),
          runningTurn&&h('div',{className:'pt-acct-warn-box','data-testid':'agy-switch-running-warning'},icon('warning',16,{style:{flexShrink:0,marginTop:2,color:'var(--warning)'}}),h('span',null,text('当前或后台仍有会话正在执行，切换账号会中断进行中的生成。建议等待完成或先停止后再切换。','An active or background conversation is still running. Switching accounts will interrupt in-progress generation.'))),
          h('div',{className:'pt-muted',style:{lineHeight:1.5}},isRemoteSsh
            ?text(`切换会停止远端 ${hostLabel} 上共享这份凭据的 language_server，其他共享凭据的 SSH 窗口也可能中断。凭据更新后会尝试重连当前窗口，聊天记录会保留。`,`Switching stops language servers that share this credential on ${hostLabel} and can interrupt their SSH windows. After updating the credential, Powertools will try to reconnect this window. Chats are preserved.`)
            :text('切换账号会写入目标账号的本地系统凭据并自动重启 Antigravity 生效，本地历史聊天记录会自动保留。','Switching updates the local system credential and automatically relaunches Antigravity while preserving local chats.')),
          error&&h('div',{role:'alert',className:'text-error',style:{fontSize:12}},error),
          h('div',{style:{display:'flex',justifyContent:'flex-end',gap:8,paddingTop:4}},
            h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:busy,'data-testid':'agy-switch-cancel',onClick:onCancel},t('取消')),
            h(Uy,{variant:'primary',size:'sm',type:'button',disabled:busy,'data-testid':'agy-switch-confirm',onClick:onConfirm},busy?(isRemoteSsh?text('正在切换并重连…','Switching & reconnecting…'):text('正在切换并重启…','Switching…')):restoreCurrent?title:runningTurn?text('仍要切换','Switch anyway'):text('确认切换','Confirm switch')))));
    };
function AddAccountModal({open,runningTurn,busy,error,isRemoteSsh=false,sshHost='',onSubmit,onClose}){
      const [alias,setAlias]=R.useState('');
      const [sessionState,setSessionState]=R.useState(null);
      const [copiedUrl,setCopiedUrl]=R.useState(false);
      const [switchingMode,setSwitchingMode]=R.useState(false);
      const [switchError,setSwitchError]=R.useState('');
      const [authCode,setAuthCode]=R.useState('');
      const [submittingCode,setSubmittingCode]=R.useState(false);
      const [authCodeError,setAuthCodeError]=R.useState('');
      const [codeAccepted,setCodeAccepted]=R.useState(false);
      const normalizeSession=snap=>{
        const rawUrl=typeof snap?.authUrl==='string'?snap.authUrl.trim():'';
        return {
          active:Boolean(snap?.active),
          authUrl:/^https:\/\//i.test(rawUrl)?rawUrl:'',
          mode:typeof snap?.mode==='string'&&snap.mode?snap.mode:'none',
          canSwitchToAuthCode:Boolean(snap?.canSwitchToAuthCode)
        };
      };
      const readLiveSession=()=>normalizeSession(env.loginSession?.());
      const resetLoginUi=()=>{
        setSessionState(null);
        setCopiedUrl(false);
        setSwitchingMode(false);
        setSwitchError('');
        setAuthCode('');
        setSubmittingCode(false);
        setAuthCodeError('');
        setCodeAccepted(false);
      };
      R.useEffect(()=>{if(open){setAlias('');resetLoginUi();}else{resetLoginUi();}},[open]);
      R.useEffect(()=>{
        if(!open||!busy){resetLoginUi();return;}
        const syncLive=()=>{
          const next=readLiveSession();
          setSessionState(prev=>prev&&prev.active===next.active&&prev.authUrl===next.authUrl&&prev.mode===next.mode&&prev.canSwitchToAuthCode===next.canSwitchToAuthCode?prev:next);
        };
        syncLive();
        const sub=env.onLoginSessionChange?.(snap=>{
          const next=normalizeSession(snap);
          setSessionState(prev=>prev&&prev.active===next.active&&prev.authUrl===next.authUrl&&prev.mode===next.mode&&prev.canSwitchToAuthCode===next.canSwitchToAuthCode?prev:next);
        });
        const timer=setInterval(syncLive,400);
        return()=>{
          clearInterval(timer);
          if(typeof sub==='function')sub();
          else sub?.dispose?.();
        };
      },[open,busy]);
      const liveSession=open&&busy?readLiveSession():{active:false,authUrl:'',mode:'none',canSwitchToAuthCode:false};
      const session=open&&busy
        ?(sessionState
            ?(sessionState.mode==='authCode'&&liveSession.mode!=='authCode'
                ?sessionState
                :liveSession.mode==='authCode'&&sessionState.mode!=='authCode'
                  ?liveSession
                  :{
                      active:liveSession.active||sessionState.active,
                      authUrl:liveSession.authUrl||sessionState.authUrl,
                      mode:liveSession.mode!=='none'?liveSession.mode:sessionState.mode,
                      canSwitchToAuthCode:liveSession.canSwitchToAuthCode||sessionState.canSwitchToAuthCode
                    })
            :liveSession)
        :{active:false,authUrl:'',mode:'none',canSwitchToAuthCode:false};
      const isAuthCodeMode=open&&busy&&session.mode==='authCode';
      const activeAuthUrl=open&&busy?session.authUrl:'';
      const showOAuthBox=open&&busy&&Boolean(activeAuthUrl||isAuthCodeMode||(session.active&&session.canSwitchToAuthCode));
      const openAuthUrl=()=>{
        if(!activeAuthUrl)return;
        try{
          const opener=typeof window!=='undefined'&&typeof window?.open==='function'?window:globalThis;
          opener.open?.(activeAuthUrl,'_blank','noopener,noreferrer');
        }catch{}
      };
      const copyAuthUrl=async()=>{
        if(!activeAuthUrl)return;
        try{
          await navigator.clipboard.writeText(activeAuthUrl);
          setCopiedUrl(true);
          setTimeout(()=>setCopiedUrl(false),1800);
        }catch{}
      };
      const handleSwitchToAuthCode=async()=>{
        if(switchingMode||!busy)return;
        setSwitchingMode(true);
        setSwitchError('');
        setAuthCodeError('');
        setCopiedUrl(false);
        try{
          const res=await env.switchLoginToAuthCode?.({openBrowser:false});
          const next=normalizeSession(res);
          if(next.mode!=='authCode'){
            setSwitchError(text('切换授权码登录失败，请重试或重新发起登录。','Failed to switch to authorization code sign-in. Please try again or restart sign-in.'));
          }else{
            setSessionState(next);
          }
        }catch(err){
          setSwitchError(err?.message||text('切换授权码登录失败，请重试或重新发起登录。','Failed to switch to authorization code sign-in. Please try again or restart sign-in.'));
        }finally{
          setSwitchingMode(false);
        }
      };
      const handleSubmitCode=async()=>{
        const trimmed=authCode.trim();
        if(!trimmed||submittingCode||codeAccepted||!busy)return;
        setSubmittingCode(true);
        setAuthCodeError('');
        try{
          const res=await env.submitLoginAuthCode?.(trimmed);
          if(res?.accepted){
            setCodeAccepted(true);
            setAuthCodeError('');
          }else{
            const retryErr=typeof res?.retryError==='string'?res.retryError.trim():'';
            setAuthCodeError(retryErr||text('授权码无效或已过期，请重新复制后再试。','Invalid or expired authorization code. Copy a new code and try again.'));
          }
        }catch(err){
          setAuthCodeError(err?.message||text('授权码无效或已过期，请重新复制后再试。','Invalid or expired authorization code. Copy a new code and try again.'));
        }finally{
          setSubmittingCode(false);
        }
      };
      const handleCancel=()=>{
        if(busy){
          try{void env.cancelAccountLogin?.();}catch{}
        }
        resetLoginUi();
        onClose?.();
      };
      const submit=e=>{
        e?.preventDefault?.();
        if(busy)return;
        resetLoginUi();
        onSubmit?.(alias.trim());
      };
      const hostLabel=sshHost||text('当前 SSH 主机','this SSH host');
      return h(ModalFrame,{open,title:text('添加账号','Add account'),onClose:busy?undefined:onClose,testId:'agy-add-account-dialog'},
        h('form',{className:'pt-stack',style:{gap:14},onSubmit:submit},
          h('div',{className:'pt-muted',style:{lineHeight:1.6}},isRemoteSsh
            ?text(`将先在本机系统凭据管理器中加密备份远端主机（${hostLabel}）当前账号的登录状态，随后拉起 Antigravity 官方 Google 登录流程。登录完成后会重启远端 language_server 并重连当前 SSH 窗口生效，与本机账号完全隔离。`,`Your current remote credential for ${hostLabel} will be backed up encrypted in your local OS keyring first, then Antigravity will open the official Google sign-in flow. Afterward, the remote language_server restarts and this SSH window reconnects cleanly, isolated from local accounts.`)
            :text('将先在系统凭据管理器中保存当前账号的登录状态，随后拉起 Antigravity 官方 Google 登录流程。登录完成后会自动重启 Antigravity，使新账号彻底生效并避免后台刷新回退到旧账号。','Your current account credential will be backed up in the system keyring first, then Antigravity will open the official Google sign-in flow. Antigravity will automatically relaunch after sign-in so the new account takes effect cleanly without background token refreshes reverting to the previous account.')),
          runningTurn&&h('div',{className:'pt-acct-warn-box','data-testid':'agy-add-running-warning'},icon('warning',16,{style:{flexShrink:0,marginTop:2,color:'var(--warning)'}}),h('span',null,isRemoteSsh
            ?text('当前或后台仍有会话正在执行，添加账号完成后的远端重启与重连会中断进行中的生成。建议等待完成或先停止后再添加。','An active or background conversation is still running. Reconnecting after sign-in will interrupt in-progress generation.')
            :text('当前或后台仍有会话正在执行，添加账号完成后的自动重启会中断进行中的生成。建议等待完成或先停止后再添加。','An active or background conversation is still running. Relaunching after sign-in will interrupt in-progress generation.'))),
          h('label',{className:'pt-stack',style:{gap:6}},
            h('span',{className:'pt-proxy-field-label'},text('新账号备注（可选）','Alias for new account (optional)')),
            h('input',{className:'pt-acct-input',type:'text',maxLength:40,disabled:busy,placeholder:text('例如：公司备用号','e.g. Work backup'),value:alias,onChange:e=>setAlias(e.target.value),'data-testid':'agy-add-account-alias'})),
          showOAuthBox&&h('div',{
            className:'pt-stack',
            'data-testid':'agy-add-account-oauth-box',
            style:{gap:8,padding:'10px 12px',borderRadius:8,border:'1px solid var(--border)',background:'color-mix(in srgb,var(--secondary) 55%,transparent)'}
          },
            isAuthCodeMode
              ?h(R.Fragment,null,
                  h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}},
                    h('span',{className:'pt-proxy-field-label'},text('授权码登录链接','Authorization code link')),
                    h('div',{style:{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}},
                      h(Uy,{
                        variant:'primary',size:'sm',type:'button',
                        disabled:!activeAuthUrl,
                        'data-testid':'agy-add-account-open-url',
                        onClick:openAuthUrl
                      },icon('open_in_new',14),h('span',null,text('打开授权页','Open auth page'))),
                      h(Uy,{
                        variant:'secondary',size:'sm',type:'button',
                        disabled:!activeAuthUrl,
                        'data-testid':'agy-add-account-copy-url',
                        onClick:()=>{void copyAuthUrl();}
                      },icon(copiedUrl?'check':'content_copy',14),h('span',null,copiedUrl?t('已复制'):text('复制授权链接','Copy auth link'))))),
                  activeAuthUrl&&h('div',{
                    'data-testid':'agy-add-account-oauth-url',
                    style:{fontSize:11,fontFamily:'var(--font-mono,ui-monospace,monospace)',color:'var(--muted-foreground)',wordBreak:'break-all',maxHeight:48,overflow:'hidden',textOverflow:'ellipsis',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}
                  },activeAuthUrl),
                  h('div',{className:'pt-muted',style:{lineHeight:1.5}},text('请通过上方新链接完成 Google 登录，并在完成页复制一次性授权码。','Complete Google sign-in via the new link above, then copy the one-time authorization code shown on the completion page.')))
              :h(R.Fragment,null,
                  activeAuthUrl&&h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8}},
                    h('span',{className:'pt-proxy-field-label'},text('手动打开登录链接','Manual sign-in link')),
                    h(Uy,{
                      variant:'secondary',size:'sm',type:'button',
                      'data-testid':'agy-add-account-copy-url',
                      onClick:()=>{void copyAuthUrl();}
                    },icon(copiedUrl?'check':'content_copy',14),h('span',null,copiedUrl?t('已复制'):text('复制登录链接','Copy sign-in link')))),
                  activeAuthUrl&&h('div',{
                    'data-testid':'agy-add-account-oauth-url',
                    style:{fontSize:11,fontFamily:'var(--font-mono,ui-monospace,monospace)',color:'var(--muted-foreground)',wordBreak:'break-all',maxHeight:48,overflow:'hidden',textOverflow:'ellipsis',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical'}
                  },activeAuthUrl),
                  activeAuthUrl&&h('div',{className:'pt-muted',style:{lineHeight:1.5}},text('如需在指定浏览器或独立配置中登录，可复制上方链接后粘贴打开，完成后会自动返回生效。','Need a specific browser or profile? Copy the link above and open it there; sign-in will complete automatically.')),
                  session.canSwitchToAuthCode&&h('div',{
                    className:'pt-stack',
                    style:{gap:6,...(activeAuthUrl?{paddingTop:8,marginTop:2,borderTop:'1px solid var(--border)'}:{})}
                  },
                    h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,flexWrap:'wrap'}},
                      h('span',{className:'pt-muted',style:{lineHeight:1.5,flex:'1 1 180px'}},text('若在 WSL2、远端环境或浏览器回调 localhost 失败，可改用一次性授权码登录。','If localhost callback fails in WSL2, remote environments, or your browser, switch to a one-time authorization code.')),
                      h(Uy,{
                        variant:'secondary',size:'sm',type:'button',
                        disabled:switchingMode,
                        'data-testid':'agy-add-account-switch-auth-code',
                        onClick:()=>{void handleSwitchToAuthCode();}
                      },icon('key',14),h('span',null,switchingMode?text('正在切换模式…','Switching mode…'):text('改用授权码登录','Use authorization code')))),
                    switchError&&h('div',{
                      role:'alert',
                      className:'text-error',
                      'data-testid':'agy-add-account-switch-error',
                      style:{fontSize:12,lineHeight:1.45}
                    },switchError)))),
          isAuthCodeMode&&h('div',{
            className:'pt-stack',
            'data-testid':'agy-add-account-auth-code-panel',
            style:{gap:8,padding:'10px 12px',borderRadius:8,border:'1px solid var(--border)',background:'color-mix(in srgb,var(--secondary) 38%,transparent)'}
          },
            h('span',{className:'pt-proxy-field-label'},text('一次性授权码','One-time authorization code')),
            h('div',{style:{display:'flex',alignItems:'center',gap:8}},
              h('input',{
                className:'pt-acct-input',
                style:{flex:1,minWidth:0,height:34,fontFamily:'var(--font-mono,ui-monospace,monospace)',fontSize:12},
                type:'text',
                autoComplete:'off',
                spellCheck:false,
                disabled:submittingCode||codeAccepted,
                placeholder:text('粘贴一次性授权码或回调链接','Paste authorization code or callback URL'),
                value:authCode,
                onChange:e=>{
                  const nextVal=e?.target?.value??'';
                  setAuthCode(nextVal);
                  if(authCodeError)setAuthCodeError('');
                },
                onKeyDown:e=>{
                  if(e?.key==='Enter'){
                    if(e.isComposing||e.nativeEvent?.isComposing)return;
                    e.preventDefault?.();
                    e.stopPropagation?.();
                    void handleSubmitCode();
                  }
                },
                'data-testid':'agy-add-account-auth-code-input'
              }),
              h(Uy,{
                variant:'primary',
                size:'sm',
                type:'button',
                disabled:submittingCode||codeAccepted||!authCode.trim(),
                'data-testid':'agy-add-account-auth-code-submit',
                onClick:()=>{void handleSubmitCode();}
              },submittingCode?text('正在校验…','Verifying…'):text('提交授权码','Submit code'))),
            authCodeError&&!codeAccepted&&h('div',{
              role:'alert',
              className:'text-error',
              'data-testid':'agy-add-account-auth-code-error',
              style:{fontSize:12,lineHeight:1.45}
            },authCodeError),
            codeAccepted&&h('div',{
              role:'status',
              'data-testid':'agy-add-account-auth-code-pending',
              style:{fontSize:12,lineHeight:1.45,color:'var(--primary)',display:'flex',alignItems:'center',gap:6}
            },icon('sync',14,{className:'animate-spin'}),h('span',null,text('授权码校验通过，正在完成登录并同步账号…','Authorization code accepted. Completing sign-in and syncing account…')))),
          error&&h('div',{role:'alert',className:'text-error',style:{fontSize:12}},error),
          h('div',{style:{display:'flex',justifyContent:'flex-end',gap:8,paddingTop:2}},
            h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:busy&&!activeAuthUrl&&!session.active&&!isAuthCodeMode,'data-testid':'agy-add-account-cancel',onClick:handleCancel},t('取消')),
            h(Uy,{variant:'primary',size:'sm',type:'submit',disabled:busy,'data-testid':'agy-add-account-submit'},busy?(isAuthCodeMode?text('等待授权码验证…','Waiting for authorization code…'):text('等待浏览器登录…','Waiting for sign-in…')):text('前往 Google 登录','Sign in with Google')))));
    };
function AccountSwitcher(){
      useData();
      const opts=env.options();
      const H=helpers(),store=env.accounts?.(),cap=env.capabilities?.()||{},lang=opts.language;
      const [open,setOpen]=R.useState(false),[switchTarget,setSwitchTarget]=R.useState(null),[addOpen,setAddOpen]=R.useState(false),[busy,setBusy]=R.useState(false),[refreshing,setRefreshing]=R.useState(false),[error,setError]=R.useState(''),[notice,setNotice]=R.useState(''),[now,setNow]=R.useState(()=>Date.now());
      R.useEffect(()=>{if(!open)return;setNow(Date.now());const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer);},[open]);
      if(!opts.multiAccount||!H)return null;
      const isRemoteSsh=Boolean(store?.isRemoteSsh||env.isRemoteSsh?.());
      const sshHost=typeof store?.sshHost==='string'?store.sshHost:'';
      const sshReadOnly=Boolean(isRemoteSsh&&(store?.sshManaged===false||(store?.sshManaged!==true&&store?.vaultSupported===false)));
      const liveGroups=normalizeLiveGroups(env.account?.()?.groups);
      const accounts=Array.isArray(store?.accounts)?store.accounts:[];
      const capEmail=String(cap.email||'').trim().toLowerCase();
      const active=H.resolveCurrentAccount?H.resolveCurrentAccount(store,cap):resolveEffectiveActiveAccount(store,cap,{fallbackFirst:false}).active;
      const savedActive=Boolean(active&&accounts.includes(active));
      const displayList=active&&!savedActive?[active,...accounts.filter(a=>a.id!==active.id)]:accounts;
      const privacyMode=Boolean(opts.accountPrivacyMode);
      const privacyLabel=privacyMode?text('显示邮箱与备注','Show emails and notes'):text('隐藏邮箱与备注','Mask emails and notes');
      const activeEffective=active?fuseActiveAccount(active,true,liveGroups,capEmail,cap.tier):null;
      const activeTitle=activeEffective?displayAccountName(activeEffective,privacyMode):text('账号与设置','Accounts & Settings');
      const mismatch=windowCredentialMismatch(store,capEmail);
      const canReselect=Boolean(mismatch&&!store?.switchPending&&!sshReadOnly);
      const winMode=opts.accountQuotaWindow==='weekly'?'weekly':'5h';
      const hideClaude=Boolean(opts.hideClaudeQuota);
      const doSwitch=async()=>{if(!switchTarget||busy)return;setBusy(true);setError('');setNotice('');try{const res=await env.switchAccount?.(switchTarget.id);setSwitchTarget(null);if(res?.manualReconnectRequired){setNotice(text('远端账号凭据已切换，请重新连接或重开当前 SSH 窗口生效。','Remote credentials switched. Please reconnect or reopen this SSH window to apply.'));setOpen(true);}else if(res?.manualRestartRequired){setNotice(text('账号凭据已切换，请手动重启 Antigravity 生效。','Credentials switched. Please restart Antigravity manually to apply.'));setOpen(true);}}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doAdd=async alias=>{if(busy)return;setBusy(true);setError('');setNotice('');try{const res=await env.startAddAccount?.(alias);setAddOpen(false);if(res?.manualReconnectRequired){setNotice(text('新远端账号凭据已保存，请重新连接或重开当前 SSH 窗口生效。','New remote account credential saved. Please reconnect or reopen this SSH window to apply.'));setOpen(true);}else if(res?.manualRestartRequired){setNotice(text('新账号凭据已保存，请手动重启 Antigravity 以避免旧账号后台刷新导致自动回退。','New account credential saved. Please restart Antigravity manually to prevent reverting to the previous account.'));setOpen(true);}}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doRefreshActive=async()=>{if(refreshing||busy)return;setRefreshing(true);setError('');try{const res=await env.refreshAccountQuotas?.(active?.id||'');if(res?.credentialMismatch)setError(text('检测到系统凭据与当前显示账号不一致，已跳过同步以保护本地凭据','Credential mismatch detected; skipped sync to protect local credentials'));}catch(e){setError(e.message);}finally{setRefreshing(false);}};
      const listContent=h('div',{className:'pt-acct-popover'},
        displayList.length>0&&h('div',{className:'pt-acct-pop-head'},
          h('div',{style:{display:'flex',alignItems:'center',gap:6,minWidth:0,flexWrap:'wrap'}},
            hideClaude
              ?h('span',{className:'pt-acct-dual-tag','data-testid':'agy-popover-dual-window-tag'},text('5H + 周','5H + 7d'))
              :h('div',{className:'pt-acct-win-mini','data-testid':'agy-popover-window-tabs'},
                  h('button',{type:'button','aria-pressed':winMode==='5h',onClick:()=>{void env.change?.({accountQuotaWindow:'5h'});}},'5H'),
                  h('button',{type:'button','aria-pressed':winMode==='weekly',onClick:()=>{void env.change?.({accountQuotaWindow:'weekly'});}},text('周','W'))),
            h('button',{
              type:'button',
              className:'pt-acct-gemini-btn',
              'data-compact':'true',
              'aria-pressed':hideClaude,
              'aria-label':text('仅 Gemini','Gemini only'),
              'data-testid':'agy-popover-hide-claude-toggle',
              'data-pt-tip':hideClaude
                ?text('仅显示 Gemini（点击恢复显示全部模型额度）','Gemini only active (click to show all quotas)')
                :text('隐藏 Claude / GPT 额度条，同时展示 Gemini 5H 与周额度','Hide Claude / GPT quota and show Gemini 5H + weekly together'),
              onClick:()=>{void env.change?.({hideClaudeQuota:!hideClaude});}
            },h(GeminiSparkleIcon,{size:14})),
            h('button',{
              type:'button',
              className:'pt-acct-privacy-btn',
              'data-compact':'true',
              'aria-pressed':privacyMode,
              'aria-label':privacyLabel,
              'data-testid':'agy-popover-privacy-toggle',
              'data-pt-tip':privacyLabel,
              onClick:()=>{void env.change?.({accountPrivacyMode:!privacyMode});}
            },h(EyeIcon,{off:privacyMode,size:14})),
            isRemoteSsh&&h('span',{className:'pt-acct-pill','data-testid':'agy-popover-ssh-badge',style:{fontSize:10,maxWidth:150,overflow:'hidden',textOverflow:'ellipsis'}},sshHost?`SSH: ${sshHost}`:'SSH')),
          h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-6 w-6 rounded-md',disabled:refreshing||busy,tooltip:text('刷新当前账号额度','Refresh current account quota'),'aria-label':text('刷新当前账号额度','Refresh current account quota'),'data-testid':'agy-popover-refresh-quotas',onClick:()=>{void doRefreshActive();}},
            icon('refresh',14,{className:refreshing?'animate-spin':''}))),
        sshReadOnly&&store?.vaultReason&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-popover-ssh-readonly',style:{margin:'4px 6px',fontSize:11,padding:'6px 8px'}},icon('info',14,{style:{flexShrink:0,marginTop:1,color:'var(--primary)'}}),h('span',null,store.vaultReason)),
        !sshReadOnly&&!store?.switchPending&&mismatch&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-popover-credential-mismatch',style:{margin:'4px 6px',fontSize:11,padding:'6px 8px'}},icon('warning',14,{style:{flexShrink:0,marginTop:1,color:'var(--warning)'}}),h('span',null,credentialMismatchBannerText(store,mismatch))),
        notice&&!switchTarget&&!addOpen&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-popover-manual-restart',style:{margin:'4px 6px',fontSize:11,padding:'6px 8px'}},icon('info',14,{style:{flexShrink:0,marginTop:1,color:'var(--primary)'}}),h('span',null,notice)),
        error&&!switchTarget&&!addOpen&&h('div',{role:'alert',className:'text-error','data-testid':'agy-popover-error',style:{fontSize:11,padding:'4px 8px',lineHeight:1.4}},error),
        displayList.length>0&&h('div',{className:'pt-acct-pop-list'},...displayList.map(acct=>{
          const isActive=acct===active;
          const effectiveAcct=fuseActiveAccount(acct,isActive,liveGroups,capEmail,cap.tier);
          const acctSummary=H.summarizeAccountQuota(effectiveAcct,now,{isActive,syncedAtMs:isActive?(env.accountFetchedAt?.()||acct.syncedAtMs):acct.syncedAtMs}),name=displayAccountName(effectiveAcct,privacyMode),needsRelogin=(!isActive||canReselect)&&!sshReadOnly&&(acct.hasCredential===false||(isActive&&!savedActive)),isDisabled=Boolean(acct.disabled||(!isActive&&sshReadOnly));
          const slots=buildAccountQuotaSlots(acctSummary.groups,{winMode,hideClaude,H});
          const statusEl=needsRelogin
            ?h('span',{className:'pt-acct-pill','data-tone':'warning',style:{fontSize:10}},text('需重新登录','Re-login'))
            :isActive&&canReselect
              ?h('span',{className:'pt-acct-pill','data-tone':'warning',style:{fontSize:10}},currentAccountRestoreLabel())
              :isActive
                ?icon(mismatch?'person':'check_circle',16,{style:{color:'var(--primary)'}})
                :acct.disabled
                  ?h('span',{className:'pt-acct-pill','data-tone':'critical',style:{fontSize:10}},text('已禁用','Disabled'))
                  :null;
          const updatedText=(!isActive||mismatch)&&acct.syncedAtMs
            ?`${text('更新于 ','Updated ')}${H.formatRelativeTime(acct.syncedAtMs,now,lang)}`
            :'';
          return h('button',{key:acct.id,type:'button',disabled:isDisabled,className:'pt-acct-pop-item','data-active':isActive?'true':undefined,'data-disabled':isDisabled?'true':undefined,'data-pt-tip':isActive&&canReselect&&!needsRelogin?currentAccountRestoreTooltip():undefined,'data-testid':`agy-account-row-${acct.id}`,onClick:()=>{if(isDisabled)return;if(isActive&&!canReselect){setOpen(false);return;}setOpen(false);setError('');if(needsRelogin){setAddOpen(true);return;}setSwitchTarget(acct);}},
            h('div',{style:{display:'flex',alignItems:'center',gap:8,minWidth:0,width:'100%'}},
              h(AccountAvatar,{account:effectiveAcct,size:'sm'}),
              h('div',{style:{minWidth:0,flex:1,display:'flex',flexDirection:'column',gap:1}},
                h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:6,minWidth:0}},
                  h('div',{style:{display:'flex',alignItems:'center',gap:5,minWidth:0,flex:1}},h('span',{className:'pt-label',style:{fontSize:13,fontWeight:'var(--agy-fw-medium,500)'}},name),h(PlanMiniBadge,{tier:effectiveAcct.tier}),h(AliasTag,{alias:acct.alias})),
                  statusEl&&h('div',{style:{display:'flex',alignItems:'center',gap:4,flexShrink:0}},statusEl)),
                h('div',{style:{display:'flex',alignItems:'center',justifyContent:'space-between',gap:8,minWidth:0}},
                  h('span',{className:'pt-label pt-muted',style:{fontSize:11,minWidth:0,flex:1}},shownAccountEmail(acct.email,privacyMode)),
                  updatedText&&h('span',{className:'pt-muted','data-testid':`agy-popover-updated-${acct.id}`,style:{fontSize:10.5,flexShrink:0,whiteSpace:'nowrap',opacity:.82}},updatedText)))),
            slots.length>0&&h('div',{className:'pt-acct-mini-grid'},...slots.map(slot=>{
              const {key:slotKey,group:g,bucket:b,dualWindow}=slot;
              const pct=b?.effectiveFraction==null?null:Math.round(b.effectiveFraction*100);
              const winTag=b?.window==='weekly'?text('周','7d'):'5h';
              const effectiveWin=dualWindow?(b?.window||winMode):winMode;
              const hint=groupQuotaHint(g,b,effectiveWin);
              const cd=b&&!b.isReset?H.formatCompactCountdown(b.resetTimeMs,now):'';
              const fullResetTip=b&&!b.isReset?H.formatResetCountdown(b.resetTimeMs,now,lang):'';
              const miniTip=[hint.tip,fullResetTip].filter(Boolean).join('\n')||undefined;
              return h('div',{key:slotKey,className:'pt-acct-mini-group','data-pt-tip':miniTip,'data-estimated':b?.isReset?'true':undefined,'data-weekly-risk':hint.weeklyTight?hint.displayTone:undefined},
                h('div',{className:'pt-acct-mini-head'},
                  h('span',{className:'pt-acct-mini-name'},h('span',null,compactGroupName(g)),h('span',{className:'pt-acct-win-tag'},winTag)),
                  h('span',{className:'tabular-nums',style:{flexShrink:0,color:hint.displayTone==='critical'?'var(--error)':hint.displayTone==='warning'?'var(--warning)':'var(--foreground)'}},pct==null?'-':`${b?.isReset?'≈':''}${pct}%`)),
                h('span',{className:'pt-acct-mini-bar'},h('span',{className:'pt-acct-mini-fill',style:{width:`${pct??0}%`,background:bucketToneColor(hint.displayTone)}})),
                cd&&h('div',{className:'pt-acct-mini-foot'},
                  h('span',{className:'pt-acct-mini-reset','data-testid':'agy-acct-mini-reset'},
                    h(MiniClockIcon),h('span',null,cd))));
            })));
        })),
        h('div',{className:'pt-acct-pop-foot'},
          !sshReadOnly&&h('button',{type:'button',className:'pt-acct-pop-action','data-testid':'agy-account-add-quick',onClick:()=>{setOpen(false);setError('');setAddOpen(true);}},icon('add',15),h('span',null,text('添加账号','Add account'))),
          h('button',{type:'button',className:'pt-acct-pop-action','data-testid':'agy-account-open-manager',onClick:()=>{setOpen(false);env.openManagementTab?.('quota');}},h(AccountsManageIcon),h('span',null,text('管理全部账号与额度','Manage all accounts & quota'))),
          h('button',{type:'button',className:'pt-acct-pop-action','data-testid':'agy-account-open-settings',onClick:()=>{setOpen(false);env.openNativeSettings?.();}},icon('settings',15),h('span',null,t('设置')))));
      const triggerButton=h('button',{type:'button',className:'pt-acct-trigger','data-testid':'agy-account-switcher-trigger','aria-label':text('账号与设置','Account & settings'),'aria-expanded':open,onClick:typeof HC==='function'?undefined:()=>setOpen(v=>{if(v)setError('');return !v;})},
        activeEffective?h(AccountAvatar,{account:activeEffective,size:'sm'}):h('span',{className:'pt-acct-avatar','aria-hidden':true},icon('person',15)),
        h('div',{style:{minWidth:0,flex:1,display:'flex',flexDirection:'column',gap:2}},
          h('div',{style:{display:'flex',alignItems:'center',gap:5,minWidth:0}},
            h('span',{className:'pt-label',style:{fontSize:12,fontWeight:'var(--agy-fw-medium,500)'}},activeTitle),
            activeEffective&&h(PlanMiniBadge,{tier:activeEffective.tier}),
            active&&h(AliasTag,{alias:active.alias})),
          active&&h('span',{className:'pt-label pt-muted',style:{fontSize:11}},shownAccountEmail(active.email,privacyMode))),
        icon('unfold_more',15,{style:{flexShrink:0,color:'var(--muted-foreground)'}}));
      return h(R.Fragment,null,
        typeof HC==='function'
          ?h(HC,{open,onOpenChange:next=>{setOpen(next);if(!next)setError('');},placement:'top-start',disableMobileSheet:true},h(IC,{asChild:true},triggerButton),h(JC,{className:'!w-80 pt-popover-card','data-testid':'agy-account-popover','aria-label':text('账号与设置','Account & settings'),role:'dialog'},listContent))
          :h('div',{style:{position:'relative'}},triggerButton,open&&h('div',{className:'pt-popover-card','data-side':'top','data-testid':'agy-account-popover',role:'dialog',style:{position:'absolute',bottom:'100%',left:0,width:312,marginBottom:6,zIndex:50,border:'1px solid var(--border)',borderRadius:12,background:'var(--card)',padding:6,boxShadow:'0 10px 24px rgba(0,0,0,.18)'}},listContent)),
        h(SwitchConfirmModal,{target:switchTarget,active,useCurrentAccount:canReselect,runningTurn:!!env.isTurnRunning?.(),busy,error,isRemoteSsh,sshHost,onConfirm:()=>{void doSwitch();},onCancel:()=>{setSwitchTarget(null);setError('');}}),
        h(AddAccountModal,{open:addOpen,runningTurn:!!env.isTurnRunning?.(),busy,error,isRemoteSsh,sshHost,onSubmit:alias=>{void doAdd(alias);},onClose:()=>{setAddOpen(false);setError('');}}));
    };
function Quotas(){
      useScopedData(()=>{
        const store=env.accounts?.();
        return [env.options(),store?.accounts,store?.activeId,store?.credentialMismatch,store?.switchPending,
          store?.vaultSupported,store?.vaultReason,store?.isRemoteSsh,store?.sshHost,store?.sshManaged,
          env.account?.(),env.accountFetchedAt?.(),env.quotaHistory?.(),env.quotaSnapshots?.(),
          env.fxRate?.(),env.fxRates?.()?.[activeCurrency()],
          env.capabilities?.()?.email,env.isRemoteSsh?.()];
      });
      const H=helpers(),store=env.accounts?.(),opts=env.options(),lang=opts.language,now=Date.now();
      const [switchTarget,setSwitchTarget]=R.useState(null),[addOpen,setAddOpen]=R.useState(false),[editingId,setEditingId]=R.useState(''),[editingAlias,setEditingAlias]=R.useState(''),[editingNoteId,setEditingNoteId]=R.useState(''),[editingNoteVal,setEditingNoteVal]=R.useState(''),[openBurnKey,setOpenBurnKey]=R.useState(''),[busy,setBusy]=R.useState(false),[busyAction,setBusyAction]=R.useState(''),[error,setError]=R.useState(''),[notice,setNotice]=R.useState('');
      const noteCancelledRef=R.useRef?R.useRef(false):{current:false};
      const [query,setQuery]=R.useState(''),[tierFilter,setTierFilter]=R.useState('all');
      const [dragId,setDragId]=R.useState(''),[dragOverId,setDragOverId]=R.useState('');
      R.useEffect?.(()=>{void env.loadQuotaHistory?.();},[]);
      const viewMode=opts.accountViewMode==='card'?'card':'list';
      const winMode=opts.accountQuotaWindow==='weekly'?'weekly':'5h';
      const hideClaude=Boolean(opts.hideClaudeQuota);
      const privacyMode=Boolean(opts.accountPrivacyMode);
      const privacyLabel=privacyMode?text('显示邮箱与备注','Show emails and notes'):text('隐藏邮箱与备注','Mask emails and notes');
      const isRemoteSsh=Boolean(store?.isRemoteSsh||env.isRemoteSsh?.());
      const sshHost=typeof store?.sshHost==='string'?store.sshHost:'';
      const sshReadOnly=Boolean(isRemoteSsh&&(store?.sshManaged===false||(store?.sshManaged!==true&&store?.vaultSupported===false)));
      const cap=env.capabilities?.()||{};
      const accounts=Array.isArray(store?.accounts)?store.accounts:[];
      const quotaHistory=env.quotaHistory?.()||{};
      const quotaSnapshots=env.quotaSnapshots?.()||{};
      const capEmail=String(cap.email||'').trim().toLowerCase();
      const activeAcct=H?.resolveCurrentAccount?H.resolveCurrentAccount(store,cap):resolveEffectiveActiveAccount(store,cap,{fallbackFirst:false}).active;
      const mismatch=windowCredentialMismatch(store,capEmail);
      const canReselect=Boolean(mismatch&&!store?.switchPending&&!sshReadOnly);
      const groups=env.account()?.groups||[];
      const liveGroups=normalizeLiveGroups(groups);
      const canReorder=!query.trim()&&tierFilter==='all'&&accounts.length>1&&!editingId&&!editingNoteId;
      const fuseOfflineAccount=(acct,isActive)=>{
        const base=fuseActiveAccount(acct,isActive,liveGroups,capEmail,cap.tier);
        if(isActive)return {account:base,observedAtMs:env.accountFetchedAt?.()||acct.quotaObservedAtMs||acct.syncedAtMs||null};
        const acctEmail=String(acct?.email||'').trim().toLowerCase();
        const snap=acctEmail&&quotaSnapshots&&typeof quotaSnapshots==='object'?quotaSnapshots[acctEmail]:null;
        const storedObs=acct.quotaObservedAtMs||acct.syncedAtMs||null;
        const useSnap=Boolean(snap&&Array.isArray(snap.groups)&&snap.groups.length&&(!Array.isArray(base.groups)||!base.groups.length||(Number.isFinite(snap.observedAt)&&(!storedObs||snap.observedAt>storedObs))));
        if(useSnap)return {account:{...base,groups:snap.groups,syncedAtMs:snap.observedAt,quotaObservedAtMs:snap.observedAt},observedAtMs:snap.observedAt};
        return {account:base,observedAtMs:storedObs};
      };
      const BURN_CYCLE_TOLERANCE_MS=15*60_000;
      const resolveBurnPoints=(email,bucketId,observedFraction,observedAtMs,currentResetTimeMs=null,likelyReset=false)=>{
        const key=String(email||'').trim().toLowerCase();
        const map=quotaHistory&&typeof quotaHistory==='object'?quotaHistory:{};
        const entry=(key&&map[key]?.[bucketId])||((!key||Object.keys(map).every(k=>k==='__default__'))?map.__default__?.[bucketId]:null)||null;
        let out=[];
        if(entry&&Array.isArray(entry.points)&&entry.points.length){
          const entryReset=Number(entry.resetTimeMs);
          const hasEntryReset=Number.isFinite(entryReset)&&entryReset>0;
          const hasCurrentReset=Number.isFinite(currentResetTimeMs)&&currentResetTimeMs>0;
          let sameCycle=true;
          if(hasCurrentReset&&hasEntryReset){
            sameCycle=Math.abs(entryReset-currentResetTimeMs)<=BURN_CYCLE_TOLERANCE_MS;
          }else if(!hasCurrentReset&&!likelyReset){
            if(hasEntryReset&&Number.isFinite(observedAtMs)&&entryReset<=observedAtMs)sameCycle=false;
            else if(typeof observedFraction==='number'&&observedFraction>=0.999){
              const lastHist=entry.points[entry.points.length-1];
              if(lastHist&&typeof lastHist.fraction==='number'&&observedFraction-lastHist.fraction>=0.15)sameCycle=false;
            }
          }
          if(sameCycle)out=entry.points.slice();
        }
        if(typeof observedFraction==='number'&&Number.isFinite(observedFraction)&&Number.isFinite(observedAtMs)&&observedAtMs>0){
          const last=out[out.length-1];
          if(!last||observedAtMs>last.atMs)out.push({atMs:observedAtMs,fraction:observedFraction});
        }
        return out;
      };
      const renderBurnTrigger=(key,payload,testId,compact=false)=>{
        if(!payload)return null;
        const isOpen=openBurnKey===key;
        const tipLabel=text('查看额度消耗曲线','View quota burn curve');
        const infoWithKey={...payload,key};
        const btn=h('button',{
          type:'button',
          className:compact?'pt-burn-trigger pt-burn-trigger-sm':'pt-burn-trigger',
          'aria-label':tipLabel,
          'aria-expanded':isOpen,
          'data-pt-tip':isOpen?undefined:tipLabel,
          'data-testid':testId,
          onClick:e=>{
            e?.stopPropagation?.();
            if(typeof HC!=='function')setOpenBurnKey(prev=>prev===key?'':key);
          }
        },h(BurnChartIcon,{size:compact?12:13}));
        if(typeof HC==='function'){
          return h(HC,{open:isOpen,onOpenChange:next=>setOpenBurnKey(prev=>next?key:(prev===key?'':prev)),placement:'bottom-end',disableMobileSheet:true},
            h(IC,{asChild:true},btn),
            isOpen&&h(JC,{className:'pt-burn-pop pt-popover-card',role:'dialog','aria-label':tipLabel,'data-testid':'agy-quota-burn-popover'},h(QuotaBurnCard,{info:infoWithKey})));
        }
        return h('span',{className:'pt-burn-anchor'},btn,isOpen&&h('div',{className:'pt-burn-pop pt-popover-card',role:'dialog','aria-label':tipLabel,'data-testid':'agy-quota-burn-popover'},h(QuotaBurnCard,{info:infoWithKey})));
      };
      const doSwitch=async()=>{if(!switchTarget||busy)return;setBusy(true);setError('');setNotice('');try{const res=await env.switchAccount?.(switchTarget.id);setSwitchTarget(null);if(res?.manualReconnectRequired){setNotice(text('远端账号凭据已切换，请重新连接或重开当前 SSH 窗口生效。','Remote credentials switched. Please reconnect or reopen this SSH window to apply.'));}else if(res?.manualRestartRequired){setNotice(text('账号凭据已切换，请手动重启 Antigravity 生效。','Credentials switched. Please restart Antigravity manually to apply.'));}}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doAdd=async alias=>{if(busy)return;setBusy(true);setError('');setNotice('');try{const res=await env.startAddAccount?.(alias);setAddOpen(false);if(res?.manualReconnectRequired){setNotice(text('新远端账号凭据已保存，请重新连接或重开当前 SSH 窗口生效。','New remote account credential saved. Please reconnect or reopen this SSH window to apply.'));}else if(res?.manualRestartRequired){setNotice(text('新账号凭据已保存，请手动重启 Antigravity 以避免旧账号后台刷新导致自动回退。','New account credential saved. Please restart Antigravity manually to prevent reverting to the previous account.'));}}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doRename=async id=>{if(busy)return;setBusy(true);setError('');try{await env.renameAccount?.(id,editingAlias);setEditingId('');}catch(e){setError(e.message);}finally{setBusy(false);}};
      const startEditNote=acct=>{noteCancelledRef.current=false;setEditingId('');setEditingNoteId(acct.id);setEditingNoteVal(acct.note||'');};
      const cancelEditNote=()=>{noteCancelledRef.current=true;setEditingNoteId('');setEditingNoteVal('');};
      const commitEditNote=async acct=>{
        if(noteCancelledRef.current){noteCancelledRef.current=false;setEditingNoteId('');return;}
        const nextClean=String(editingNoteVal||'').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/\s+/g,' ').trim();
        const prevClean=String(acct?.note||'').trim();
        setEditingNoteId('');
        if(nextClean===prevClean)return;
        setBusy(true);setError('');
        try{await env.setAccountNote?.(acct.id,nextClean);}catch(e){setError(e.message);}finally{setBusy(false);}
      };
      const renderNoteControl=acct=>{
        if(editingNoteId===acct.id){
          return h('input',{
            className:'pt-acct-note-input',
            type:'text',
            maxLength:80,
            autoFocus:true,
            value:editingNoteVal,
            placeholder:text('输入备注（回车保存）','Add note (Enter to save)'),
            'aria-label':text('账号备注','Account note'),
            'data-testid':`agy-account-note-input-${acct.id}`,
            onClick:e=>e?.stopPropagation?.(),
            onChange:e=>setEditingNoteVal(e?.target?.value??''),
            onKeyDown:e=>{
              if(e.key==='Escape'){e.preventDefault?.();e.stopPropagation?.();cancelEditNote();}
              else if(e.key==='Enter'){if(e.isComposing||e.nativeEvent?.isComposing)return;e.preventDefault?.();e.stopPropagation?.();void commitEditNote(acct);}
            },
            onBlur:()=>{void commitEditNote(acct);}
          });
        }
        if(acct.note){
          const shownNote=privacyMode?'***':acct.note;
          const noteTip=privacyMode?text('点击编辑备注','Click to edit note'):`${acct.note}\n${text('点击编辑备注','Click to edit note')}`;
          return h('button',{
            type:'button',
            className:'pt-acct-note-pill',
            'data-testid':`agy-account-note-pill-${acct.id}`,
            'data-pt-tip':noteTip,
            'aria-label':text('编辑账号备注','Edit account note'),
            onClick:e=>{e?.stopPropagation?.();startEditNote(acct);}
          },h(NoteIcon),h('span',null,shownNote));
        }
        return h('button',{
          type:'button',
          className:'pt-acct-note-add',
          'data-testid':`agy-account-note-add-${acct.id}`,
          'data-pt-tip':text('添加备注','Add note'),
          'aria-label':text('添加备注','Add note'),
          onClick:e=>{e?.stopPropagation?.();startEditNote(acct);}
        },h(NoteAddIcon));
      };
      const doToggleDisabled=async acct=>{if(busy)return;setBusy(true);setError('');try{await env.setAccountDisabled?.(acct.id,!acct.disabled);}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doRemove=async id=>{if(busy)return;setBusy(true);setError('');try{await env.removeAccount?.(id);}catch(e){setError(e.message);}finally{setBusy(false);}};
      const doRefreshQuotas=async(accountId='')=>{if(busy||busyAction)return;setBusyAction(`quota:${accountId||'all'}`);setError('');try{const res=await env.refreshAccountQuotas?.(accountId);if(res?.credentialMismatch)setError(text('检测到系统凭据与当前显示账号不一致，已跳过同步以保护本地凭据','Credential mismatch detected; skipped sync to protect local credentials'));}catch(e){setError(e.message);}finally{setBusyAction('');}};
      const switchButton=(acct,isActive,needsRelogin)=>{
        if(acct.disabled||(isActive&&!canReselect))return null;
        const label=needsRelogin?text('需先重新登录该账号','Re-login required'):isActive?currentAccountRestoreLabel():text('切换到此账号','Switch to this account');
        const tooltip=isActive&&!needsRelogin?currentAccountRestoreTooltip():label;
        return h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip,'aria-label':label,'data-testid':`agy-switch-account-${acct.id}`,onClick:()=>{setError('');if(needsRelogin){setAddOpen(true);return;}setSwitchTarget(acct);}},icon('compare_arrows',15));
      };
      const doDrop=async targetId=>{
        setDragOverId('');
        if(!dragId||dragId===targetId||!canReorder)return;
        const ids=accounts.map(a=>a.id),from=ids.indexOf(dragId),to=ids.indexOf(targetId);
        setDragId('');
        if(from<0||to<0)return;
        const [moved]=ids.splice(from,1);ids.splice(to,0,moved);
        try{await env.reorderAccounts?.(ids);}catch(e){setError(e.message);}
      };
      const {tierCounts,accountIndex}=useMemo(()=>{
        const tierCounts={all:accounts.length,ultra:0,ultra20:0,ultra5:0,pro:0,plus:0,team:0,free:0};
        const accountIndex=accounts.map(account=>{
          const fused=account===activeAcct?fuseActiveAccount(account,true,liveGroups,capEmail,cap.tier):account;
          const plan=planInfoOf(fused.tier);
          const tier=plan.family;
          if(Object.hasOwn(tierCounts,tier)&&tier!=='all')tierCounts[tier]++;
          if(plan.style==='ultra20')tierCounts.ultra20++;
          else if(plan.style==='ultra5')tierCounts.ultra5++;
          const search=`${account.name||''} ${account.email||''} ${account.alias||''} ${account.note||''} ${shortPlanLabel(plan)}`.toLowerCase();
          return {tier,style:plan.style,search};
        });
        return {tierCounts,accountIndex};
      },[accounts,activeAcct,liveGroups,capEmail,cap.tier]);
      const standaloneOfflineSnapshots=useMemo(()=>{
        if(opts.multiAccount||!quotaSnapshots||typeof quotaSnapshots!=='object')return [];
        return Object.values(quotaSnapshots)
          .filter(snap=>snap&&snap.email&&snap.email!==capEmail&&Array.isArray(snap.groups)&&snap.groups.length>0)
          .sort((a,b)=>(b.observedAt||0)-(a.observedAt||0));
      },[opts.multiAccount,quotaSnapshots,capEmail]);
      const tierItems=[
        ['all',`${text('全部','All')} ${tierCounts.all}`],
        ['ultra',`Ultra ${tierCounts.ultra}`],
        ...(tierCounts.ultra20>0||tierFilter==='ultra20'?[['ultra20',`Ultra 20x ${tierCounts.ultra20}`]]:[]),
        ...(tierCounts.ultra5>0||tierFilter==='ultra5'?[['ultra5',`Ultra 5x ${tierCounts.ultra5}`]]:[]),
        ['pro',`Pro ${tierCounts.pro}`],
        ['plus',`Plus ${tierCounts.plus}`],
        ...(tierCounts.team>0||tierFilter==='team'?[['team',`Team ${tierCounts.team}`]]:[]),
        ['free',`Free ${tierCounts.free}`]
      ];
      const normalizedQuery=query.trim().toLowerCase();
      const filtered=accounts.filter((account,i)=>{
        const {tier,style,search}=accountIndex[i];
        const tierMatch=tierFilter==='all'||(tierFilter==='ultra20'||tierFilter==='ultra5'?style===tierFilter:tier===tierFilter);
        return tierMatch&&search.includes(normalizedQuery);
      });
      const activeEffective=activeAcct?fuseActiveAccount(activeAcct,true,liveGroups,capEmail,cap.tier):null;
      const activeBadgeTier=(activeEffective?.tier?.upgradeSubscriptionText||activeEffective?.tier?.upgradeSubscriptionUri||activeEffective?.tier?.multiplier)?activeEffective.tier:undefined;
      const renderPrivacyToggle=(testId,compact=false)=>h('button',{
        type:'button',
        className:'pt-acct-privacy-btn',
        'data-compact':compact?'true':undefined,
        'aria-pressed':privacyMode,
        'aria-label':privacyLabel,
        'data-testid':testId,
        'data-pt-tip':privacyLabel,
        onClick:()=>{void env.change?.({accountPrivacyMode:!privacyMode});}
      },h(EyeIcon,{off:privacyMode,size:compact?14:15}));
      const showHeaderPrivacyToggle=Boolean((opts.multiAccount&&(sshReadOnly||accounts.length===0))||(!opts.multiAccount&&standaloneOfflineSnapshots.length>0));
      const currentLabel=opts.multiAccount&&activeEffective?h('div',{style:{display:'flex',alignItems:'center',gap:10,minWidth:0}},
        h(AccountAvatar,{account:activeEffective,size:'sm'}),
        h('div',{style:{minWidth:0}},
          h('div',{style:{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap'}},h('span',{style:{fontWeight:'var(--agy-fw-medium,500)'}},displayAccountName(activeEffective,privacyMode)),h(AliasTag,{alias:activeEffective.alias})),
          h('div',{className:'pt-muted'},shownAccountEmail(activeEffective.email,privacyMode)))):text('订阅方案','Plan');
      const formatLastUsed=ts=>{
        if(!Number.isFinite(ts))return '-';
        const d=new Date(ts),pad=v=>String(v).padStart(2,'0');
        return {date:`${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()}`,clock:`${pad(d.getHours())}:${pad(d.getMinutes())}`};
      };
      const visibleTopGroups=filterVisibleQuotaGroups(groups,hideClaude,H);
      const quotaHeader=h('div',{className:'pt-acct-th-quota'},
        h('span',null,text('模型配额','Model quota')),
        hideClaude
          ?h('span',{className:'pt-acct-dual-tag','data-testid':'agy-account-dual-window-tag'},text('5H + 周','5H + 7d'))
          :h('div',{className:'pt-acct-win-mini','data-testid':'agy-account-window-tabs'},
              h('button',{type:'button','aria-pressed':winMode==='5h',onClick:()=>{void env.change?.({accountQuotaWindow:'5h'});}},'5H'),
              h('button',{type:'button','aria-pressed':winMode==='weekly',onClick:()=>{void env.change?.({accountQuotaWindow:'weekly'});}},text('周','W'))));
      const autoSwitchGroupLabels={
        active:text('跟随当前模型分组','Follow active model group'),
        gemini:text('仅 Gemini 额度','Gemini quota only'),
        claude:text('仅 Claude 与 GPT 额度','Claude & GPT quota only')
      };
      const activeAutoSwitchGroupLabel=autoSwitchGroupLabels[opts.autoSwitchQuotaGroup]||'';
      const autoSwitchBaseTip=isRemoteSsh
        ?text('当前远端账号 5 小时或周限额用尽时，自动切换到剩余额度最充足的已启用远端账号并重连 SSH 窗口','Auto-switch to the best enabled remote account and reconnect this SSH window when quota runs out')
        :text('当前账号 5 小时或周限额用尽时，自动切换到剩余额度最充足的已启用账号并重启','Auto-switch to the best enabled account and relaunch when quota runs out');
      const autoSwitchTip=activeAutoSwitchGroupLabel
        ?`${autoSwitchBaseTip} (${text('触发额度分组','Trigger quota group')}: ${activeAutoSwitchGroupLabel})`
        :autoSwitchBaseTip;
      return h('div',{className:'pt-stack'},
        section(opts.multiAccount?text('当前账号额度','Current account quota'):text('订阅','Subscription'),h(TP,null,h(UP,{label:currentLabel,'data-testid':'agy-setting-row-current-plan',rightElement:showHeaderPrivacyToggle?h('div',{style:{display:'inline-flex',alignItems:'center',gap:8}},renderPrivacyToggle('agy-account-privacy-toggle'),h(PlanBadge,{tier:activeBadgeTier})):h(PlanBadge,{tier:activeBadgeTier})}))),
        ...visibleTopGroups.map((group,gIdx)=>{const visibleBuckets=(Array.isArray(group?.buckets)?group.buckets:[]).filter(b=>b&&b.disabled!==true);if(!visibleBuckets.length)return null;return card(group.displayName,h('div',{className:'pt-grid2'},...visibleBuckets.map((bucket,bIdx)=>{const fraction=readBucketFraction(bucket),reset=readBucketResetMs(bucket,fraction),isWeekly=bucket.window==='weekly'||/weekly/i.test(bucket.bucketId||''),estimate=env.estimates()?.find(e=>e.bucketId===bucket.bucketId);const pace=isWeekly?readWeeklyPace({bucketId:bucket.bucketId,window:'weekly',remainingFraction:fraction,resetTimeMs:reset,cycleStartMs:estimate&&estimate.resetTimeMs===reset?estimate.cycleStartMs:undefined,description:bucket.description},now):null;const activePace=pace&&pace.status!=='untouched'?pace:null;const expectedPctRaw=activePace?activePace.expectedRemainingFraction*100:null;const expectedPct=activePace?Math.round(expectedPctRaw):null;const tickPos=activePace?Number(Math.min(98,Math.max(2,expectedPctRaw)).toFixed(2)):null;const tickTip=activePace?text(`${activePace.totalCycleDays} 天匀速参考剩余 ${expectedPct}%`,`${activePace.totalCycleDays}-day linear pace target: ${expectedPct}% remaining`):undefined;let paceBucketTip;if(activePace){const dayText=text(`第 ${activePace.dayIndex} / ${activePace.totalCycleDays} 天`,`Day ${activePace.dayIndex} / ${activePace.totalCycleDays}`);const deltaPct=Math.round(Math.abs(activePace.deltaFraction)*100);const statusText=activePace.status==='early'?text('周期刚开始','Cycle started'):activePace.status==='surplus'?text(`结余 +${deltaPct}%`,`+${deltaPct}% surplus`):activePace.status==='fast'?text(`超前 ${deltaPct}%`,`${deltaPct}% over pace`):text('节奏平稳','Steady pace');const tipLines=[`${dayText} | ${statusText}`,tickTip];if(activePace.status!=='early'){const remPct=Math.round(activePace.remainingFraction*100);const dailyP=activePace.dailyBudgetFraction*100;const dailyText=dailyP>0&&dailyP<1?'<1':String(Math.round(dailyP));const budgetLine=activePace.isFinalDay?text(`最后一天剩余 ${remPct}%`,`Final day: ${remPct}% left`):text(`后续日均 ${dailyText}%/天`,`Avg ${dailyText}%/day left`);const projLine=activePace.projectedDaysLeft!=null?(activePace.willLastUntilReset?text('预计可撑至重置','Lasts until reset'):text(`预计可撑 ${activePace.projectedDaysLeft.toFixed(1)} 天`,`Est. ${activePace.projectedDaysLeft.toFixed(1)}d left`)):'';tipLines.push(projLine?`${budgetLine} | ${projLine}`:budgetLine);}paceBucketTip=tipLines.join('\n');}const activeObsMs=env.accountFetchedAt?.()||now;const burnKey=`active:${bucket.bucketId||`${gIdx}-${bIdx}`}`;const activeBurnPayload={groupLabel:shortGroupName(group),window:isWeekly?'weekly':'5h',observedFraction:fraction,observedAtMs:activeObsMs,resetTimeMs:reset,likelyReset:false,tone:fraction!=null&&fraction<.1?'critical':fraction!=null&&fraction<.25?'warning':'ok',points:resolveBurnPoints(capEmail||activeAcct?.email||'',bucket.bucketId||'',fraction,activeObsMs,reset,false)};const barNode=h('div',{className:'pt-bar'},h('div',{className:'pt-fill',style:{width:`${Math.max(0,Math.min(1,fraction||0))*100}%`,background:fraction!=null&&fraction<.1?'var(--error)':fraction!=null&&fraction<.25?'var(--warning)':undefined}}));return h('div',{key:bucket.bucketId||`${gIdx}-${bIdx}`,className:'pt-quota'},h('div',{className:'pt-row','data-pt-tip':paceBucketTip,'data-testid':isWeekly?`agy-quota-panel-weekly-row-${gIdx}`:undefined},h('span',null,t(isWeekly?'周限额':'5 小时限额')),h('span',{style:{display:'inline-flex',alignItems:'center',gap:4}},h('span',{className:'font-medium tabular-nums'},fraction==null?'-':`${(fraction*100).toFixed(1)}%`),renderBurnTrigger(burnKey,activeBurnPayload,`agy-quota-burn-trigger-active-${gIdx}-${bIdx}`))),activePace?h('div',{className:'pt-bar-wrap','data-pt-tip':tickTip},barNode,h('span',{className:'pt-bar-tick','data-testid':'agy-quota-pace-tick','data-expected-percent':String(expectedPct),'data-pt-tip':tickTip,'aria-hidden':true,style:{left:`${tickPos}%`}})):barNode,h('div',{className:'pt-row'},h('span',{className:'pt-estimate'},h(Tip,{label:estimate?.estimateTokens==null?text('按本周期消耗推算100%的额度（消耗满 1% 后显示）','Estimated 100% quota from current cycle usage (shown after 1% use)'):text(`按本周期消耗推算100%的额度：${n(estimate.estimateTokens)} Token`,`Estimated 100% quota from current cycle usage: ${n(estimate.estimateTokens)} tokens`)},h('span',{className:'inline-flex items-center gap-1'},icon('token',14),n(estimate?.estimateTokens))),h(Tip,{label:estimate?.estimateUsd==null?text('按本周期消耗推算100%的额度（消耗满 1% 后显示）','Estimated 100% quota from current cycle usage (shown after 1% use)'):text(`按本周期消耗推算100%的额度：${money(estimate.estimateUsd)}`,`Estimated 100% quota from current cycle usage: ${money(estimate.estimateUsd)}`)},h('span',{className:'inline-flex items-center gap-1'},icon('payments',14),estimate?.estimateUsd==null?'-':money(estimate.estimateUsd)))),h('span',{className:'pt-muted'},reset?new Date(reset).toLocaleString(env.options().language,{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'')));})));}),
        standaloneOfflineSnapshots.length>0&&h('section',{className:'pt-stack pt-offline-snaps',style:{gap:10},'data-testid':'agy-offline-quota-snapshots'},
          h('div',{className:'pt-row'},
            h('h2',{className:'pt-section-title'},text('本地离线额度记录','Local offline quota snapshots')),
            h('span',{className:'pt-muted'},text('仅本机被动观测，不发起联网请求','Passive local observations only; zero extra requests'))),
          h('div',{className:'pt-acct-cards'},...standaloneOfflineSnapshots.map(snap=>{
            const summary=H?H.summarizeAccountQuota({email:snap.email,groups:snap.groups,syncedAtMs:snap.observedAt},now,{isActive:false,syncedAtMs:snap.observedAt}):{groups:[]};
            const visibleSnapGroups=filterVisibleQuotaGroups(summary.groups,hideClaude,H);
            return h('article',{key:snap.email,className:'pt-card pt-acct-card','data-testid':`agy-offline-snapshot-${snap.email}`},
              h('div',{className:'pt-acct-card-body'},
                h('div',{className:'pt-acct-card-head-row'},
                  h('div',{style:{minWidth:0,flex:1}},
                    h('strong',{style:{fontSize:13.5,fontWeight:'var(--agy-fw-medium,500)'}},privacyMode?(maskAccountEmail(snap.email).split('@')[0]||'***'):snap.email.split('@')[0]),
                    h('div',{className:'pt-muted pt-label',style:{marginTop:2}},shownAccountEmail(snap.email,privacyMode))),
                  snap.observedAt&&h('span',{className:'pt-quota-obs-tag','data-testid':`agy-offline-observed-${snap.email}`},
                    H?.formatRelativeTime?`${text('观测于 ','Observed ')}${H.formatRelativeTime(snap.observedAt,now,lang)}`:'')),
                visibleSnapGroups.length>0&&h('div',{className:'pt-acct-card-quotas','data-cols':visibleSnapGroups.length===1?'1':undefined},...visibleSnapGroups.map(group=>h('div',{key:group.key,className:'pt-acct-bucket-box'},
                  h('div',{style:{fontSize:13,fontWeight:'var(--agy-fw-medium,500)',lineHeight:1.4}},shortGroupName(group)),
                  h('div',{className:'pt-acct-bucket-items'},...group.buckets.map(b=>{
                    const rawPct=b.rawFraction==null?null:`${(b.rawFraction*100).toFixed(1)}%`;
                    const resetLabel=b.isReset?'':H.formatResetCountdown(b.resetTimeMs,now,lang);
                    const burnKey=`offline:${snap.email}:${b.bucketId}`;
                    const burnPayload={groupLabel:shortGroupName(group),window:b.window,observedFraction:b.rawFraction,observedAtMs:snap.observedAt,resetTimeMs:b.resetTimeMs,likelyReset:Boolean(b.isReset),tone:b.tone,points:resolveBurnPoints(snap.email,b.bucketId,b.rawFraction,snap.observedAt,b.resetTimeMs,Boolean(b.isReset))};
                    return h('div',{key:b.bucketId,className:'pt-acct-bucket-item','data-estimated':b.isReset?'true':undefined},
                      h('div',{className:'pt-row',style:{fontSize:12}},
                        h('span',{className:'pt-muted'},t(b.window==='weekly'?'周限额':'5 小时限额')),
                        h('span',{style:{display:'inline-flex',alignItems:'center',gap:4}},
                          b.isReset
                            ?h(R.Fragment,null,
                                rawPct&&h('span',{className:'pt-muted tabular-nums'},rawPct),
                                h('span',{className:'pt-quota-reset-badge','data-testid':'agy-quota-likely-reset'},text('预计已重置','Likely reset')))
                            :h('span',{className:'tabular-nums font-medium'},rawPct??'-'),
                          renderBurnTrigger(burnKey,burnPayload,`agy-quota-burn-trigger-offline-${snap.email}-${b.bucketId}`,true))),
                      h('div',{className:'pt-bar','data-likely-reset':b.isReset?'true':undefined,style:{height:5}},h('div',{className:'pt-fill',style:{width:`${Math.max(0,Math.min(1,b.rawFraction??0))*100}%`,background:bucketToneColor(b.tone)}})),
                      resetLabel&&h('div',{className:'pt-muted'},resetLabel));
                  })))))));
          }))),
        H&&opts.multiAccount&&sshReadOnly&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-accounts-ssh-notice'},icon('info',15,{style:{flexShrink:0,marginTop:2,color:'var(--primary)'}}),h('span',null,store?.vaultReason||text('当前 SSH 远端主机不支持文件型凭据切换，上方仅展示当前远端登录账号的实时额度。','Remote multi-account switching is unavailable on this SSH host; only the active remote account quota is shown above.'))),
        H&&opts.multiAccount&&!sshReadOnly&&h('section',{className:'pt-stack',style:{gap:12},'data-testid':'agy-accounts-overview'},
          h('div',{className:'pt-row',style:{minHeight:34}},
            h('div',{style:{display:'flex',alignItems:'center',gap:8,minWidth:0,flexWrap:'wrap'}},
              h('h2',{className:'pt-section-title'},text(`账号管理与切换 (${accounts.length})`,`Accounts (${accounts.length})`)),
              isRemoteSsh&&h('span',{className:'pt-acct-pill','data-tone':'active','data-testid':'agy-accounts-ssh-badge'},sshHost?`SSH: ${sshHost}`:'SSH')),
            h('div',{className:'pt-toolbar'},
              h('div',{className:'pt-acct-autoswitch','data-pt-tip':autoSwitchTip,'data-testid':'agy-autoswitch-control'},
                icon('bolt',14,{style:{color:opts.autoSwitchAccount?'var(--primary)':'var(--muted-foreground)'}}),
                h('span',null,text('耗尽自动切号','Auto switch')),
                h(XP,{checked:!!opts.autoSwitchAccount,onCheckedChange:val=>{void env.change?.({autoSwitchAccount:val});},'aria-label':text('耗尽自动切号','Auto switch on quota limit'),'data-testid':'agy-autoswitch-toggle'})),
              h(Uy,{variant:'secondary',size:'sm',type:'button',disabled:busy,'data-testid':'agy-add-account',onClick:()=>{setError('');setAddOpen(true);}},icon('add',15),h('span',null,text('添加账号','Add account'))))),
          store?.vaultSupported===false&&store?.vaultReason&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-vault-unsupported'},icon('warning',15,{style:{flexShrink:0,marginTop:2,color:'var(--warning)'}}),h('span',null,store.vaultReason)),
          store?.vaultSupported!==false&&!store?.switchPending&&mismatch&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-credential-mismatch'},icon('warning',15,{style:{flexShrink:0,marginTop:2,color:'var(--warning)'}}),h('span',null,credentialMismatchBannerText(store,mismatch))),
          notice&&h('div',{className:'pt-acct-warn-box',role:'status','data-testid':'agy-switch-manual-restart'},icon('info',15,{style:{flexShrink:0,marginTop:2,color:'var(--primary)'}}),h('span',null,notice)),
          error&&h('div',{role:'alert',className:'text-error',style:{fontSize:12}},error),
          accounts.length>0&&h('div',{className:'pt-acct-toolbar'},
            h('div',{className:'pt-search',style:{minWidth:140,flex:'1 1 160px'}},icon('search',14,{'aria-hidden':true}),h('input',{type:'search',value:query,style:{outline:'none',boxShadow:'none',border:0,background:'transparent'},'aria-label':text('搜索账号、邮箱或备注…','Search accounts...'),placeholder:text('搜索账号、邮箱或备注…','Search accounts...'),onChange:e=>setQuery(e.target.value),'data-testid':'agy-account-search'})),
            h(Tabs,{value:tierFilter,onChange:setTierFilter,testId:'agy-account-tier-tabs',items:tierItems}),
            h('button',{
              type:'button',
              className:'pt-acct-gemini-btn',
              'aria-pressed':hideClaude,
              'aria-label':text('仅 Gemini','Gemini only'),
              'data-testid':'agy-hide-claude-quota-toggle',
              'data-pt-tip':hideClaude
                ?text('仅显示 Gemini（点击恢复显示全部模型额度）','Gemini only active (click to show all quotas)')
                :text('隐藏 Claude / GPT 额度条，同时展示 Gemini 5H 与周额度','Hide Claude / GPT quota and show Gemini 5H + weekly together'),
              onClick:()=>{void env.change?.({hideClaudeQuota:!hideClaude});}
            },h(GeminiSparkleIcon,{size:16})),
            renderPrivacyToggle('agy-account-privacy-toggle'),
            h('div',{className:'pt-acct-icon-seg','data-testid':'agy-account-view-toggle'},
              h('button',{type:'button',className:'pt-acct-icon-btn','aria-label':text('列表视图','List view'),'aria-pressed':viewMode==='list','data-testid':'agy-view-list',onClick:()=>{void env.change?.({accountViewMode:'list'});}},h(ListViewIcon)),
              h('button',{type:'button',className:'pt-acct-icon-btn','aria-label':text('卡片视图','Card view'),'aria-pressed':viewMode==='card','data-testid':'agy-view-card',onClick:()=>{void env.change?.({accountViewMode:'card'});}},h(CardViewIcon)))),
          accounts.length===0
            ?h('div',{className:'pt-card p-6 text-center pt-muted'},text('正在同步当前登录账号，你也可以点击右上角「添加账号」登录更多 Google 账号。','Waiting for your current account to sync. To sign in to a different Google account, click "Add account".'))
            :viewMode==='list'
              ?h('div',{className:'pt-card pt-table-wrap'},
                  h('table',{className:'pt-acct-table','data-testid':'agy-accounts-table'},
                    h('colgroup',null,
                      canReorder&&h('col',{style:{width:24}}),
                      h('col',null),
                      h('col',{style:{width:214}}),
                      h('col',{style:{width:76}}),
                      h('col',{style:{width:186}})),
                    h('thead',null,h('tr',null,
                      canReorder&&h('th',{style:{padding:'9px 2px'}}),
                      h('th',null,text('账号','Account')),
                      h('th',null,quotaHeader),
                      h('th',null,text('最后使用','Last used')),
                      h('th',{style:{textAlign:'right'}},text('操作','Actions')))),
                    h('tbody',null,...filtered.map(acct=>{
                      const isActive=acct===activeAcct,{account:effectiveAcct,observedAtMs}=fuseOfflineAccount(acct,isActive),summary=H.summarizeAccountQuota(effectiveAcct,now,{isActive,syncedAtMs:observedAtMs}),editing=editingId===acct.id,lu=formatLastUsed(acct.lastUsedAtMs||observedAtMs),needsRelogin=(!isActive||canReselect)&&acct.hasCredential===false;
                      return h('tr',{
                        key:acct.id,
                        draggable:canReorder,
                        onDragStart:()=>{if(canReorder)setDragId(acct.id);},
                        onDragOver:e=>{if(canReorder&&dragId&&dragId!==acct.id){e.preventDefault();setDragOverId(acct.id);}},
                        onDragLeave:()=>{if(dragOverId===acct.id)setDragOverId('');},
                        onDrop:e=>{e.preventDefault();void doDrop(acct.id);},
                        onDragEnd:()=>{setDragId('');setDragOverId('');},
                        'data-active':isActive?'true':undefined,
                        'data-disabled':acct.disabled?'true':undefined,
                        'data-drag-over':dragOverId===acct.id?'true':undefined,
                        'data-testid':`agy-account-row-${acct.id}`
                      },
                        canReorder&&h('td',{style:{padding:'9px 2px',textAlign:'center'}},h('span',{className:'pt-acct-grip','data-pt-tip':text('拖动排序','Drag to reorder')},h(GripIcon))),
                        h('td',null,
                          editing
                            ?h('form',{className:'pt-acct-edit-form',onSubmit:e=>{e.preventDefault();void doRename(acct.id);}},
                                h('input',{className:'pt-acct-input','data-inline':'true',type:'text',maxLength:40,placeholder:text('输入账号备注','Account alias'),value:editingAlias,onChange:e=>setEditingAlias(e.target.value),'data-testid':`agy-alias-input-${acct.id}`}),
                                h(Uy,{variant:'primary',size:'sm',type:'submit',disabled:busy,className:'pt-acct-edit-btn'},t('保存')),
                                h(Uy,{variant:'ghost',size:'sm',type:'button',className:'pt-acct-edit-btn',onClick:()=>setEditingId('')},t('取消')))
                            :h('div',{style:{display:'flex',alignItems:'center',gap:10,minWidth:0}},
                                h(AccountAvatar,{account:effectiveAcct,size:'sm'}),
                                h('div',{style:{minWidth:0,flex:1}},
                                  h('div',{className:'pt-acct-cell-primary'},
                                    h('span',{className:'pt-acct-cell-name','data-pt-tip':privacyMode?undefined:displayAccountName(effectiveAcct,false)},displayAccountName(effectiveAcct,privacyMode)),
                                    h('span',{className:'pt-muted pt-acct-cell-email','data-pt-tip':privacyMode?undefined:acct.email},shownAccountEmail(acct.email,privacyMode))),
                                  h('div',{className:'pt-acct-cell-badges'},
                                    h(PlanMiniBadge,{tier:effectiveAcct.tier}),
                                    h(AliasTag,{alias:acct.alias}),
                                    renderNoteControl(acct),
                                    isActive&&h('span',{className:'pt-acct-pill','data-tone':'active'},mismatch?text('窗口账号','Window account'):text('当前生效','Active')),
                                    needsRelogin&&h('span',{className:'pt-acct-pill','data-tone':'warning'},text('需重新登录','Re-login required')),
                                    acct.disabled&&h('span',{className:'pt-acct-pill','data-tone':'critical'},text('已禁用','Disabled')))))),
                        h('td',null,acct.disabled
                          ?h('div',{className:'pt-acct-quota-chip',style:{justifyContent:'center',color:'var(--muted-foreground)'}},icon('block',13),h('span',null,text('账号已禁用','Account disabled')))
                          :h('div',{className:'pt-acct-quota-chips'},...buildAccountQuotaSlots(summary.groups,{winMode,hideClaude,H}).map(slot=>{
                              const {key:slotKey,group,bucket:b,dualWindow}=slot;
                              const pct=b?.effectiveFraction==null?null:Math.round(b.effectiveFraction*100);
                              const cd=b&&!b.isReset?H.formatCompactCountdown(b.resetTimeMs,now):'';
                              const mismatchWin=b&&b.window!==winMode;
                              const effectiveWin=dualWindow?(b?.window||winMode):winMode;
                              const hint=groupQuotaHint(group,b,effectiveWin);
                              const burnKey=b?`list:${acct.id}:${b.bucketId}`:'';
                              const burnTestId=`agy-quota-burn-trigger-list-${acct.id}-${dualWindow?`${group.key}-${b?.window||'5h'}`:group.key}`;
                              const burnPayload=b?{groupLabel:shortGroupName(group),window:b.window,observedFraction:b.rawFraction,observedAtMs,resetTimeMs:b.resetTimeMs,likelyReset:Boolean(b.isReset),tone:hint.displayTone,points:resolveBurnPoints(acct.email,b.bucketId,b.rawFraction,observedAtMs,b.resetTimeMs,Boolean(b.isReset))}:null;
                              return h('div',{key:slotKey,className:'pt-acct-quota-chip','data-tone':hint.displayTone,'data-estimated':b?.isReset?'true':undefined,'data-weekly-risk':hint.weeklyTight?hint.displayTone:undefined,'data-pt-tip':hint.tip},
                                h('span',{className:'pt-acct-chip-fill',style:{width:`${pct??0}%`}}),
                                h('span',{className:'pt-acct-chip-label'},shortGroupName(group),(dualWindow||mismatchWin)&&b&&h('span',{className:'pt-acct-win-tag'},b.window==='weekly'?text('周','7d'):'5h')),
                                h('span',{className:'pt-acct-chip-meta'},hint.weeklyPct!=null?h('span',{className:'pt-muted'},text(`周 ${hint.weeklyPct}%`,`7d ${hint.weeklyPct}%`)):(cd&&h('span',{className:'pt-muted'},cd)),h('strong',{className:'tabular-nums'},pct==null?'-':`${b?.isReset?'≈':''}${pct}%`),burnPayload&&renderBurnTrigger(burnKey,burnPayload,burnTestId,true)));
                            }))),
                        h('td',null,isActive?h('div',{className:'pt-muted'},mismatch?text('窗口账号','Window account'):text('当前使用','Active'),mismatch&&observedAtMs&&h('div',{style:{fontSize:11}},text('更新于 ','Updated ')+H.formatRelativeTime(observedAtMs,now,lang))):lu==='-'?'-':h('div',null,h('div',null,lu.date),h('div',{className:'pt-muted',style:{fontSize:11}},lu.clock))),
                        h('td',{style:{textAlign:'right'}},h('div',{style:{display:'inline-flex',alignItems:'center',gap:1}},
                          switchButton(acct,isActive,needsRelogin),
                          isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy||!!busyAction,tooltip:text('刷新当前账号额度','Refresh current account quota'),'aria-label':text('刷新当前账号额度','Refresh current account quota'),'data-testid':`agy-refresh-quota-${acct.id}`,onClick:()=>{void doRefreshQuotas(acct.id);}},icon('refresh',14,{className:busyAction===`quota:${acct.id}`?'animate-spin':''})),
                          h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:text('编辑备注','Edit alias'),'aria-label':text('备注','Alias'),'data-testid':`agy-rename-account-${acct.id}`,onClick:()=>{setEditingNoteId('');setEditingId(acct.id);setEditingAlias(acct.alias||'');}},icon('edit',15)),
                          !isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:acct.disabled?text('启用账号','Enable account'):text('禁用账号','Disable account'),'aria-label':acct.disabled?text('启用','Enable'):text('禁用','Disable'),'data-testid':`agy-toggle-account-${acct.id}`,onClick:()=>{void doToggleDisabled(acct);}},icon(acct.disabled?'check_circle':'block',15)),
                          !isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:t('移除'),'aria-label':t('移除'),'data-testid':`agy-remove-account-${acct.id}`,onClick:()=>{void doRemove(acct.id);}},icon('delete',15)))));
                    }))),
                  !filtered.length&&h('div',{className:'p-6 text-center pt-muted'},text('没有匹配的账号','No matching accounts')))
              :h('div',{className:'pt-acct-cards','data-testid':'agy-accounts-cards'},
                  ...filtered.map(acct=>{
                    const isActive=acct===activeAcct,{account:effectiveAcct,observedAtMs}=fuseOfflineAccount(acct,isActive),summary=H.summarizeAccountQuota(effectiveAcct,now,{isActive,syncedAtMs:observedAtMs}),visibleCardGroups=filterVisibleQuotaGroups(summary.groups,hideClaude,H),editing=editingId===acct.id,needsRelogin=(!isActive||canReselect)&&acct.hasCredential===false;
                    return h('article',{
                      key:acct.id,
                      draggable:canReorder,
                      onDragStart:()=>{if(canReorder)setDragId(acct.id);},
                      onDragOver:e=>{if(canReorder&&dragId&&dragId!==acct.id){e.preventDefault();setDragOverId(acct.id);}},
                      onDragLeave:()=>{if(dragOverId===acct.id)setDragOverId('');},
                      onDrop:e=>{e.preventDefault();void doDrop(acct.id);},
                      onDragEnd:()=>{setDragId('');setDragOverId('');},
                      className:'pt-card pt-acct-card',
                      'data-active':isActive?'true':undefined,
                      'data-disabled':acct.disabled?'true':undefined,
                      'data-drag-over':dragOverId===acct.id?'true':undefined,
                      'data-testid':`agy-account-card-${acct.id}`
                    },
                      h('div',{className:'pt-acct-card-body'},
                        h('div',{className:'pt-acct-card-head-row'},
                          h('div',{style:{display:'flex',alignItems:'center',gap:10,minWidth:0,flex:1}},
                            canReorder&&h('span',{className:'pt-acct-grip','data-pt-tip':text('拖动排序','Drag to reorder')},h(GripIcon)),
                            h(AccountAvatar,{account:effectiveAcct,size:'lg'}),
                            editing
                              ?h('form',{className:'pt-acct-edit-form',onSubmit:e=>{e.preventDefault();void doRename(acct.id);}},
                                  h('input',{className:'pt-acct-input','data-inline':'true',type:'text',maxLength:40,placeholder:text('输入账号备注','Account alias'),value:editingAlias,onChange:e=>setEditingAlias(e.target.value),'data-testid':`agy-alias-input-${acct.id}`}),
                                  h(Uy,{variant:'primary',size:'sm',type:'submit',disabled:busy,className:'pt-acct-edit-btn'},t('保存')),
                                  h(Uy,{variant:'ghost',size:'sm',type:'button',className:'pt-acct-edit-btn',onClick:()=>setEditingId('')},t('取消')))
                              :h('div',{style:{minWidth:0,flex:1}},
                                  h('div',{style:{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap',minWidth:0}},
                                    h('strong',{style:{fontSize:14,fontWeight:'var(--agy-fw-medium,500)',lineHeight:1.4,flexShrink:0}},displayAccountName(effectiveAcct,privacyMode)),
                                    h(PlanMiniBadge,{tier:effectiveAcct.tier}),
                                    h(AliasTag,{alias:acct.alias}),
                                    renderNoteControl(acct),
                                    isActive&&h('span',{className:'pt-acct-pill','data-tone':'active'},mismatch?text('窗口账号','Window account'):text('当前使用','Active')),
                                    needsRelogin&&h('span',{className:'pt-acct-pill','data-tone':'warning'},text('需重新登录','Re-login required')),
                                    acct.disabled&&h('span',{className:'pt-acct-pill','data-tone':'critical'},text('已禁用','Disabled'))),
                                  h('div',{className:'pt-muted pt-label',style:{marginTop:2}},shownAccountEmail(acct.email,privacyMode)))),
                          !editing&&h('div',{style:{display:'flex',alignItems:'center',gap:2,flexShrink:0}},
                            switchButton(acct,isActive,needsRelogin),
                            isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy||!!busyAction,tooltip:text('刷新当前账号额度','Refresh current account quota'),'aria-label':text('刷新当前账号额度','Refresh current account quota'),'data-testid':`agy-refresh-quota-${acct.id}`,onClick:()=>{void doRefreshQuotas(acct.id);}},icon('refresh',15,{className:busyAction===`quota:${acct.id}`?'animate-spin':''})),
                            h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:text('编辑备注','Edit alias'),'aria-label':text('备注','Alias'),'data-testid':`agy-rename-account-${acct.id}`,onClick:()=>{setEditingNoteId('');setEditingId(acct.id);setEditingAlias(acct.alias||'');}},icon('edit',15)),
                            !isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:acct.disabled?text('启用账号','Enable account'):text('禁用账号','Disable account'),'aria-label':acct.disabled?text('启用','Enable'):text('禁用','Disable'),'data-testid':`agy-toggle-account-${acct.id}`,onClick:()=>{void doToggleDisabled(acct);}},icon(acct.disabled?'check_circle':'block',15)),
                            !isActive&&h(Uy,{variant:'ghost',size:'icon',type:'button',className:'h-7 w-7',disabled:busy,tooltip:t('移除'),'aria-label':t('移除'),'data-testid':`agy-remove-account-${acct.id}`,onClick:()=>{void doRemove(acct.id);}},icon('delete',15)))),
                        visibleCardGroups.length>0&&h('div',{className:'pt-acct-card-quotas','data-cols':visibleCardGroups.length===1?'1':undefined},...visibleCardGroups.map(group=>h('div',{key:group.key,className:'pt-acct-bucket-box'},
                          h('div',{style:{fontSize:13,fontWeight:'var(--agy-fw-medium,500)',lineHeight:1.4}},shortGroupName(group)),
                          h('div',{className:'pt-acct-bucket-items'},...group.buckets.map(b=>{
                            const observedFrac=b.rawFraction;
                            const pct=observedFrac==null?null:`${(observedFrac*100).toFixed(1)}%`;
                            const resetLabel=b.isReset?'':H.formatResetCountdown(b.resetTimeMs,now,lang);
                            const tip=b.isReset?text('按上次记录的重置窗口本地推算（非实时）','Local estimate based on the last recorded reset window. Not updated in real time.'):undefined;
                            const burnKey=`card:${acct.id}:${b.bucketId}`;
                            const burnPayload={groupLabel:shortGroupName(group),window:b.window,observedFraction:observedFrac,observedAtMs,resetTimeMs:b.resetTimeMs,likelyReset:Boolean(b.isReset),tone:b.tone,points:resolveBurnPoints(acct.email,b.bucketId,observedFrac,observedAtMs,b.resetTimeMs,Boolean(b.isReset))};
                            return h('div',{key:b.bucketId,className:'pt-acct-bucket-item','data-pt-tip':tip,'data-estimated':b.isReset?'true':undefined},
                              h('div',{className:'pt-row',style:{fontSize:12}},
                                h('span',{className:'pt-muted'},t(b.window==='weekly'?'周限额':'5 小时限额')),
                                h('span',{style:{display:'inline-flex',alignItems:'center',gap:4}},
                                  b.isReset
                                    ?h(R.Fragment,null,
                                        pct&&h('span',{className:'pt-muted tabular-nums'},pct),
                                        h('span',{className:'pt-quota-reset-badge','data-testid':'agy-quota-likely-reset'},text('预计已重置','Likely reset')))
                                    :h('span',{className:'tabular-nums font-medium'},pct??'-'),
                                  renderBurnTrigger(burnKey,burnPayload,`agy-quota-burn-trigger-${acct.id}-${b.bucketId}`,true))),
                              h('div',{className:'pt-bar','data-likely-reset':b.isReset?'true':undefined,style:{height:5}},h('div',{className:'pt-fill',style:{width:`${Math.max(0,Math.min(1,observedFrac??0))*100}%`,background:bucketToneColor(b.tone)}})),
                              resetLabel&&h('div',{className:'pt-muted'},resetLabel));
                          }))))),
                        (!isActive||mismatch)&&observedAtMs&&h('div',{className:'pt-row pt-muted'},
                          h('span',{'data-testid':`agy-account-observed-${acct.id}`},`${text('更新于 ','Updated ')}${H.formatRelativeTime(observedAtMs,now,lang)}`))));
                  }),
                  !filtered.length&&h('div',{className:'pt-card p-6 text-center pt-muted'},text('没有匹配的账号','No matching accounts')))),
        h(SwitchConfirmModal,{target:switchTarget,active:activeAcct,useCurrentAccount:canReselect,runningTurn:!!env.isTurnRunning?.(),busy,error,isRemoteSsh,sshHost,onConfirm:()=>{void doSwitch();},onCancel:()=>{setSwitchTarget(null);setError('');}}),
        h(AddAccountModal,{open:addOpen,runningTurn:!!env.isTurnRunning?.(),busy,error,isRemoteSsh,sshHost,onSubmit:alias=>{void doAdd(alias);},onClose:()=>{setAddOpen(false);setError('');}}));
    };
function Pricing({dashboard}){
      const [busy,setBusy]=R.useState(false),[error,setError]=R.useState('');
      const catalog=env.capabilities()?.models||[],models=new Map();
      for(const config of catalog){const {id,effort}=D.modelIdentity(config.modelId||config.label);if(!models.has(id))models.set(id,new Set());if(effort)models.get(id).add(effort);}
      const pricingInfo=dashboard?.pricing||{};
      const rates=pricingInfo.rates||[];
      const pricingMode=activePricingMode(dashboard);
      const cur=activeCurrency();
      const formatUnitRate=val=>val==null?'-':(cur==='USD'?`$${val}`:money(val));
      const today=new Date().toISOString().slice(0,10);
      const rateModels=rates.map(r=>r.model);
      const all=models.size>0
        ?[...new Set([...rateModels.filter(id=>models.has(id)),...models.keys()])]
        :[...new Set(rateModels)];
      const hasActivePromo=all.some(id=>{const r=rates.find(item=>item.model===id);return Boolean(r?.until&&r?.next&&today<r.until);});
      const refresh=async()=>{setBusy(true);setError('');try{await env.request('pricing.refresh');await Promise.all([env.refreshState?.(),env.loadDashboard(true,{refreshQuota:false})]);}catch(e){setError(e.message);}finally{setBusy(false);}};
      const switchMode=next=>{if(next===pricingMode)return;void env.change?.({pricingMode:next});};
      return h('div',{className:'pt-stack'},
        h('div',{className:'pt-row pt-muted'},
          h('span',{'data-testid':'agy-price-unit-label'},text(`每百万 Token 单价 (${cur})`,`Price per 1M tokens (${cur})`)),
          h('div',{className:'pt-price-controls'},
            hasActivePromo&&h('div',{className:'pt-price-mode',role:'group','aria-label':text('费用估算口径','Cost estimation basis'),'data-testid':'agy-pricing-mode'},
              h('button',{type:'button',className:'pt-price-mode-btn','aria-pressed':pricingMode==='standard','data-testid':'agy-pricing-mode-standard',onClick:()=>switchMode('standard')},text('正式标准价','Standard')),
              h('button',{type:'button',className:'pt-price-mode-btn','aria-pressed':pricingMode==='promo','data-testid':'agy-pricing-mode-promo',onClick:()=>switchMode('promo')},text('含 API 优惠','API promo'))),
            h(Uy,{variant:'secondary',size:'sm',onClick:()=>{void refresh();},disabled:busy,'data-testid':'agy-price-refresh'},text(busy?'正在拉取…':'重新拉取价格',busy?'Fetching…':'Fetch prices again')))),
        error&&h('div',{role:'alert'},error),
        h('div',{className:'pt-card pt-table-wrap'},
          h('table',{className:'pt-table pt-pricing','data-testid':'agy-price-table'},
            h('thead',null,h('tr',null,...['模型','输入','输出','缓存读取',text('缓存写入','Cache write'),''].map((label,index)=>h('th',{key:index,className:index?'numeric':''},t(label))))),
            h('tbody',null,...all.map(id=>{
              const rate=rates.find(r=>r.model===id);
              const hasScheduled=Boolean(rate?.until&&rate?.next);
              const promoActive=Boolean(hasScheduled&&today<rate.until);
              const active=hasScheduled?(pricingMode==='standard'?rate.next:(today>=rate.until?rate.next:rate)):rate;
              const through=promoActive?promoThroughDate(rate.until):'';
              const efforts=[...(models.get(id)||[])].sort((a,b)=>['minimal','low','medium','high','xhigh','max','persistent'].indexOf(a)-['minimal','low','medium','high','xhigh','max','persistent'].indexOf(b));
              const isOrchestrator=!active&&/orchestrator/i.test(id);
              const promoTagText=text(`API 优惠至 ${through}`,`API promo thru ${through}`);
              const showPromoTag=promoActive&&pricingMode==='promo';
              const promoTagTip=showPromoTag?text(`${rate.until} 起恢复正式标准价（输入 ${formatUnitRate(rate.next.input)} / 输出 ${formatUnitRate(rate.next.output)}）`,`Standard list pricing (${formatUnitRate(rate.next.input)} in / ${formatUnitRate(rate.next.output)} out) starts ${rate.until}`):undefined;
              return h('tr',{key:id,'data-model':id},
                h('td',null,
                  h('div',{className:'pt-price-model'},id),
                  (efforts.length>0||showPromoTag)&&h('div',{className:'pt-efforts'},
                    ...efforts.map(effort=>h('span',{key:effort,className:'pt-effort','data-pt-tip':text('思考深度','Reasoning effort')},({low:'Low',medium:'Medium',high:'High',xhigh:'XHigh',max:'Max',minimal:'Minimal',persistent:'Persistent',thinking:'Thinking'})[effort]||effort)),
                    showPromoTag&&h('span',{className:'pt-price-promo-tag','data-active':'true','data-testid':'agy-price-promo-tag','data-pt-tip':promoTagTip},promoTagText))),
                isOrchestrator
                  ?h('td',{colSpan:5,className:'numeric pt-muted'},text('按实际规划 / 执行模型计价','Priced by underlying planner / execution model'))
                  :h(R.Fragment,null,
                    ...[active?.input,active?.output,active?.cache,active?.cacheWrite].map((value,index)=>h('td',{key:index,className:'numeric','data-pt-tip':index===3&&active?.cacheWriteTtl?text('5 分钟缓存写入','5-minute cache write'):undefined},formatUnitRate(value))),
                    h('td',{className:'numeric'},rate?.source&&h('a',{href:rate.source,target:'_blank',rel:'noopener noreferrer','aria-label':t('官方价格'),className:'text-muted-foreground hover:text-foreground'},icon('open_in_new')))));
            })))));
    };