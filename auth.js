// GitHub Pages 導覽橋接：登入、領取及收藏於正式後端的同源環境處理。
// 公開頁不跨站呼叫 API、不傳送登入資料、不在前端儲存金鑰。
(() => {
    const backend = 'https://mood-mart-backend.onrender.com';
    const page = location.pathname.split('/').pop();
    if (location.protocol !== 'https:' || location.origin === backend ||
        !['login.html', 'collection.html', 'claim.html'].includes(page)) return;
    const target = new URL('/' + page, backend);
    if (page === 'login.html' && new URLSearchParams(location.search).get('next') === 'claim') {
        target.searchParams.set('next', 'claim');
    }
    if (page === 'collection.html' && location.hash === '#saved') target.hash = 'saved';
    if (page === 'claim.html') {
        const token = new URLSearchParams(location.hash.slice(1)).get('token') ??
            new URLSearchParams(location.search).get('token');
        // 專屬憑證保留在 fragment，不將任何領取碼送入 HTTP 查詢參數。
        if (token && /^[a-f0-9]{64}$/.test(token)) target.hash = 'token=' + token;
    }
    location.replace(target.href);
})();
// 私人流程只呼叫同源服務。瀏覽器腳本無法讀取登入或待領取 Cookie。
const MM = (() => {
    const PUBLIC_PREVIEW = true; // GitHub Pages 展示版，正式 API 串接完成後才可停用。
    const find = selector => document.querySelector(selector);
    const messages = {
        setup:'請由頁面上的登入或私人收藏入口前往正式會員服務。',
        offline:'無法連線，請檢查網路後重試。',
        expired:'登入已失效，請重新驗證電子郵件。',
        guest:'登入後即可查看私人酒卡。',
        invalid:'無效的領取碼，請重新掃描展場的專屬 QR Code。',
        timeout:'領取期限已過，請洽展場工作人員。',
        taken:'這張酒卡已經領取，無法再次收藏。',
        mismatch:'預覽已變更，請重新掃描並確認要收藏的酒卡。',
        email:'請輸入有效的電子郵件。',
        otp:'驗證碼不正確或已過期，請核對最新的信件或重新寄送。',
        limit:'操作太頻繁，請稍後再試。',
        missing:'找不到這張酒卡，請重新整理。',
        failed:'服務暫時無法完成操作，請稍後重試。'
    };
    async function api(name, data={}) {
        // GitHub Pages 為靜態展示，尚未部署專用後端。禁止傳送登入或個人資料，也不模擬登入。
        if(PUBLIC_PREVIEW || location.protocol==='file:') throw 'setup';
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),18000);
        let res;
        try{
            res=await fetch('/api/'+name,{method:'POST',headers:{'Content-Type':'application/json'},
                body:JSON.stringify(data),signal:controller.signal,cache:'no-store',redirect:'error'});
        } catch { throw 'offline'; }
        finally { clearTimeout(timer); }
        if(!res.headers.get('content-type')?.includes('application/json')) throw 'setup';
        const result=await res.json();
        if(!res.ok) throw result.error || 'failed';
        return result;
    }
    const notice=find('.notice');
    const explain=code=>Object.hasOwn(messages,code)?messages[code]:messages.failed;
    const session=api('session').catch(error=>({error}));
    const account=find('.account');
    session.then(state=>{
        if(!state.email)return;
        account.dataset.active='';
        account.href='collection.html';
        account.setAttribute('aria-label','我的情緒收藏');
        const out=find('.signout');
        if(!out)return;
        out.hidden=false;
        out.onclick=async()=>{
            out.disabled=true;
            try {
                const resume=!!find('#claim .printed');
                await api('logout',{resume});
                location.replace(resume?'login.html?next=claim':'login.html');
            }
            catch(error){ notice.textContent=explain(error); out.disabled=false; }
        };
    });
    // 上一頁快取不得重現上一個帳號的酒卡。
    addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
    if(notice) addEventListener('pagehide',()=>{find('main').hidden=true});
    function print(card) {
        if(!/^0[1-4][ab]$/.test(card.art))throw 'failed';
        const image=new Image(1080,1620);
        image.alt=card.name;
        image.src='images/cards/'+card.art+'.webp?v=wave';
        const holder=find('.souvenir');
        holder.replaceChildren(image);
        holder.classList.add('printed');
        find('main').style.setProperty('--tone','var(--'+['green','yellow','red','blue'][card.quadrant-1]+')');
    }
    const mood=c=>['Euphoria 雀躍','Serenity 安然','Intensity 熾烈','Stillness 沉靜'][c.quadrant-1];
    const date=c=>new Date(c.experienced_at).toLocaleDateString('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit'});
    return {api,session,find,notice,explain,print,mood,date};
})();
