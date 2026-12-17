(async()=>{
    const {api,find,notice,explain,session,print,mood,date}=MM;
    // 正式 QR 一律使用 fragment。讀完立刻移除，後續跨頁改由短效 HttpOnly Cookie 接手。
    // 同頁再次掃描時，重新啟動預覽，避免沿用前一張卡。
    addEventListener('hashchange',()=>{if(location.hash.startsWith('#token='))location.reload()});
    let token=new URLSearchParams(location.hash.slice(1)).get('token') ?? new URLSearchParams(location.search).get('token');
    if(location.hash||location.search)history.replaceState(null,'',location.pathname);
    const login=find('#identify'),save=find('#save'),retry=find('#retry');
    let card, binding;
    function failed(error){
        notice.textContent=explain(error);
        retry.hidden=!['failed','offline'].includes(error);
        login.hidden=!['expired','guest'].includes(error);
        save.hidden=true;
    }
    async function preview(){
        retry.hidden=login.hidden=save.hidden=true;
        notice.textContent='正在核對領取碼…';
        try{
            if(token!==null&&!/^[a-f0-9]{64}$/.test(token))throw 'invalid';
            const result=await api('preview',{token});
            token=null;
            let state=await session;
            if(state.error==='offline')state=await api('session');
            if(state.error&&!['expired','guest'].includes(state.error))throw state.error;
            card=result.card;
            print(card);
            find('#preview').hidden=false;
            find('#preview h3').textContent=card.name;
            find('#preview p').textContent=mood(card)+'　/　'+date(card);
            if(state.email){
                binding=state.binding;
                notice.textContent='即將收藏至 '+state.email+'。若不是你的帳號，請先登出。';
                save.hidden=false;
            }else{
                login.hidden=false;
                notice.textContent='驗證信箱後，回到這裡確認收藏。';
            }
        }catch(error){failed(error)}
    }
    save.onclick=async()=>{
        save.disabled=true;
        notice.textContent='正在收藏…';
        try{
            await api('claim',{id:card.id,binding});
            notice.textContent='收藏成功。';
            location.replace('collection.html#saved');
        }catch(error){failed(error)}
        finally{save.disabled=false}
    };
    retry.onclick=preview;
    await preview();
})();
