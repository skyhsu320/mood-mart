(async()=>{
    const {api,find,session,notice,explain}=MM;
    const returning=new URLSearchParams(location.search).get('next')==='claim';
    // 只允許兩個固定站內目的地，不接受任意跳轉網址。
    const next=returning?'claim.html':'collection.html';
    const form=find('#email-form'), verify=find('#verify-form');
    const email=find('#email'), otp=find('#otp'), resend=find('#resend');
    const send=form.querySelector('button');
    let busy=false, until=0, timer;
    if(returning)find('#purpose').textContent='驗證後會回到酒卡預覽，請確認帳號再收藏。';
    function controls(){
        const left=Math.max(0,Math.ceil((until-Date.now())/1000));
        send.disabled=resend.disabled=busy||left>0;
        resend.textContent=left?'重新寄送（'+left+' 秒）':'重新寄送';
        send.textContent=left?'請稍候 '+left+' 秒':'寄送驗證碼 ↗';
        email.readOnly=busy;
        for(const button of verify.querySelectorAll('button:not(#resend)'))button.disabled=busy;
        if(!left)clearInterval(timer);
    }
    function wait(){
        until=Date.now()+60000;
        clearInterval(timer);
        timer=setInterval(controls,500);
    }
    async function submit(check){
        if(busy||(!check&&Date.now()<until))return;
        busy=true;
        controls();
        notice.textContent=check?'驗證中…':'寄送中…';
        try{
            if(check){
                await api('verify',{email:email.value.trim(),code:otp.value.trim()});
                notice.textContent='驗證完成。';
                location.replace(next);
                return;
            }
            await api('send',{email:email.value.trim()});
            wait();
            form.hidden=true;
            verify.hidden=false;
            otp.value='';
            notice.textContent='請查看 '+email.value+' 的最新驗證信。';
            otp.focus();
        }catch(error){
            if(error==='limit')wait();
            notice.textContent=explain(error);
            if(check)otp.select();
        }
        busy=false;
        controls();
    }
    form.onsubmit=e=>{e.preventDefault();submit(false)};
    verify.onsubmit=e=>{e.preventDefault();submit(true)};
    resend.onclick=()=>submit(false);
    find('#change').onclick=()=>{
        verify.hidden=true;
        form.hidden=false;
        otp.value='';
        notice.textContent='';
        email.focus();
    };
    const state=await session;
    if(state.email){
        form.hidden=true;
        notice.textContent='已登入　'+state.email;
        Object.assign(find('#continue'),{hidden:false,href:next,textContent:returning?'返回酒卡預覽 ↗':'我的情緒收藏 ↗'});
    }else{
        notice.textContent=state.error&&state.error!=='guest'?explain(state.error):'';
        send.disabled=state.error==='setup';
    }
})();
