  let detectionInfo=null,detectCommand=null,detectSeen='',detectSeq=Date.now()
  let detectionTimer=0,detectOffline=false
  function watchDetection(){
    if(detectionTimer||detectOffline)return
    detectionTimer=setTimeout(()=>{
      detectionTimer=0;detectOffline=true
      detectCommand=null;detectSeen=''
      paintDetection()
    },12000)
  }
  function clearDetection(){
    clearTimeout(detectionTimer);detectionTimer=0;detectOffline=false
    detectionInfo=null;detectCommand=null;detectSeen=''
  }
  function detectionProbe(){
    if(!detectCommand&&!detectionInfo?.job?.busy&&!modal?.querySelector('[data-detection]')&&
        !(prefs.dubiasShortcut&&[...views].some(v=>v.showingContext())))return null
    return {command:detectCommand,seen:detectSeen}
  }
  function receiveDetection(info){
    if(info.id!==selected||detectCommand&&info.received!==detectCommand.seq)return
    clearTimeout(detectionTimer);detectionTimer=0;detectOffline=false
    detectSeen=JSON.stringify(info)
    detectSeq=Math.max(detectSeq,info.received||0)
    detectionInfo=info;detectCommand=null
    paintDetection()
  }
  function requestDetection(action){
    if(detectCommand||!['start','stop'].includes(action))return
    if(action==='start'&&(!detectionInfo?.target||detectionInfo.job?.busy||!prefs.enabled||readPage()!==selected))return
    detectCommand={seq:++detectSeq,action,id:selected,target:detectionInfo?.target,expires:Date.now()+12000}
    watchDetection()
    paintDetection()
  }
  function paintDetection(){
    const row=modal?.querySelector('[data-detection]')
    if(row)row.innerHTML=detectionPanel()
    if(prefs.dubiasShortcut)for(const v of views)if(v.showingContext())v.display()
  }
  function detectionLink(){
    const job=detectionInfo?.job,top=job?.result?.rows?.[0]
    const value=job?.busy?tx('检测中…'):top&&job.result.decision==='scored'?
      tx('首位候选')+' · '+esc(top.name):'Dubias'
    return `<button class="detection-link" data-open-detection><span>${tx('模型指纹检测')}</span><span>${value} ${ico('caret-right')}</span></button>`
  }
  function detectionPanel(){
    const t=detectionInfo?.target,job=detectionInfo?.job,busy=job?.busy,result=job?.result
    if(!detectionInfo&&selected&&prefs.enabled)watchDetection()
    const label=detectOffline?tx('助手未响应，请确认 PowerTools 托盘助手正在运行。'):!prefs.enabled?tx('PowerTools 已暂停'):t?[t.model,t.effort,t.tier==='priority'?'Fast':''].filter(Boolean).join(' · '):
      !selected||detectionInfo?tx('请打开已有回复的本机 OpenAI 会话。'):tx('正在读取当前会话设置…')
    const status={login:tx('请在 Codex 中使用 ChatGPT 登录。'),missing:tx('未找到商店版 Codex。'),
      tools:tx('检测遇到工具调用，已停止。'),bank:tx('参考库加载失败，请检查网络。'),
      cancelled:tx('检测已取消。'),error:tx('未获得有效回答，请检查模型权限、网络或额度。')}
    const descriptions={scored:tx('候选模型排名'),partial:tx('有效样本不足，仅显示初步排名。'),
      unscorable:tx('有效数字不足，无法评分。'),not_model:tx('序列特征异常，无法判断。')}
    const progress=busy?job.step?tx('采样')+' '+job.step+' / 3':tx('正在加载参考库…'):
      job?.error?status[job.error]:result?descriptions[result.decision]:''
    const buttonText=detectCommand?tx('处理中…'):busy?tx('停止检测'):tx('开始检测')
    const stamp=job?new Date(job.started).toLocaleString(locale==='zh'?'zh-CN':'en-US',{dateStyle:'medium',timeStyle:'short'}):''
    return `<div class="option detect-control"><div><b>${esc(label)}</b>
      <small>${tx('复用本机 Codex 登录和最近生效的模型设置。三次临时请求会消耗额度。')}</small></div>
      <button class="${busy?'pill':'primary'}" data-detect="${busy?'stop':'start'}" ${detectCommand||!busy&&(!t||!prefs.enabled||detectOffline)?'disabled':''}>${buttonText}</button></div>
      ${progress?`<div class="option"><div aria-live="polite"><b>${progress}</b><small>${esc(stamp)}${result?' · '+tx('有效样本')+' '+result.used+' / 3 · '+tx('参考库')+' '+esc(result.date):''}</small></div>
        ${busy?`<div class="detect-steps">${[1,2,3].map(n=>`<i class="${n<=job.step?'done':''}"></i>`).join('')}</div>`:''}</div>`:''}
      ${result?.rows.length&&['scored','partial'].includes(result.decision)?`<div class="detect-results"><div><small>${tx('候选模型')}</small><small>${tx('分数')}</small><small>${tx('相对权重')}</small></div>
        ${result.rows.map(r=>`<div><b>${esc(r.name)}</b><span>${r.score.toFixed(3)}</span><span>${pct(num(r.probability)?r.probability*100:null)}</span></div>`).join('')}</div>`:''}
      <div class="option"><small>${tx('仅发送数字题，不附带当前对话。首次使用需下载参考库，回答在本机评分。结果反映新请求的相似度，无法验证历史回复的模型身份。')}</small></div>`
  }
