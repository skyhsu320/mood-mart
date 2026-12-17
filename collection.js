(async()=>{
    const {api,session,find,notice,print,explain,mood,date}=MM;
    const meta=find('.metadata'),retry=find('#retry'),login=find('#identify'),feedback=find('#feedback');
    const sections=document.querySelectorAll('main>section:not(#edition)');
    const text=(tag,value)=>Object.assign(document.createElement(tag),{textContent:value});
    let entries=[],index=0,file=null,limit,revision=0;
    const refresh=()=>location.reload();
    retry.onclick=refresh;
    function close(error){
        if(meta.hidden===false) {
            // 失效後立即清空私人內容，重新載入取得伺服器最新狀態。
            location.replace(error==='expired'?'login.html':'collection.html');
            return;
        }
        notice.textContent=explain(error);
        login.hidden=!['expired','guest'].includes(error);
        retry.hidden=!['offline','failed'].includes(error);
    }
    // 下載以原有圖版加上專屬題名；只輸出 PNG 像素，不轉傳領取碼、數值或帳號。
    async function makePrint(card,stamp){
        file=null;
        find('#download').disabled=find('#share').disabled=true;
        try{
            const img=find('.printed img');
            await Promise.all([img.decode(),document.fonts.ready]);
            if(stamp!==revision)return;
            const canvas=document.createElement('canvas');
            canvas.width=1080;
            canvas.height=1780;
            const ctx=canvas.getContext('2d');
            ctx.drawImage(img,0,0,1080,1620);
            ctx.fillStyle='#F5F6F7';
            ctx.fillRect(0,1620,1080,160);
            ctx.fillStyle='#111111';
            ctx.font='54px Instrument, "Noto Serif TC", serif';
            ctx.fillText(card.name,52,1720,930);
            const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
            if(stamp!==revision)return;
            if(!png)throw 'failed';
            file=new File([png],'MOOD-MART.png',{type:'image/png'});
            find('#download').disabled=find('#share').disabled=false;
        }catch{if(stamp===revision)feedback.textContent='卡面製作失敗，請重新載入。'}
    }
    function show(i){
        index=(i+entries.length)%entries.length;
        const card=entries[index];
        print(card);
        meta.hidden=true;
        find('#title').textContent=card.name;
        find('#mood').textContent=mood(card);
        find('#date').textContent='體驗日期　'+date(card);
        find('#serial').textContent='ID　'+card.id;
        find('#switch').hidden=entries.length<2;
        find('output').textContent=(index+1)+' / '+entries.length;
        find('#words').textContent=card.words?.join(' ・ ') || '未提供特徵詞';
        find('#verse').textContent=card.story||'這次沒有取得足夠的聲音資料，故事留白。';
        find('#source').textContent=!card.story?'':card.story_source==='device'?'來自這次展場體驗':'依本次聲音特徵與象限寫成';
        find('dl').replaceChildren();
        for(const [label,key,unit] of [
            ['愉悅度 Valence','valence',' / 10'],['喚起度 Arousal','arousal',' / 10'],
            ['聲音能量 RMS','rms',''],['音高 Pitch','pitch_hz',' Hz'],['語速 Speech Rate','speech_rate',' 音節／秒']
        ]){
            const row=document.createElement('div');
            row.append(text('dt',label),text('dd',card[key]==null?'—':card[key]+unit));
            find('dl').append(row);
        }
        find('ol').replaceChildren();
        entries.forEach((c,j)=>{
            const li=document.createElement('li'),button=document.createElement('button');
            const name=text('span',c.name);
            name.append(text('small',date(c)+'　'+mood(c)));
            const img=Object.assign(new Image(),{alt:'',loading:'lazy',src:'images/cards/'+c.art+'.webp?v=wave'});
            button.append(img,name,text('b',j===index?'展出中':'↗'));
            if(j===index)button.setAttribute('aria-current','true');
            button.onclick=()=>{show(j);find('main').focus({preventScroll:true});window.scrollTo(0,0)};
            li.append(button);
            find('ol').append(li);
        });
        feedback.textContent='';
        meta.hidden=false;
        sections.forEach(el=>el.hidden=false);
        makePrint(card,++revision);
    }
    find('#previous').onclick=()=>show(index-1);
    find('#next').onclick=()=>show(index+1);
    let start;
    const plate=find('.souvenir');
    plate.onpointerdown=e=>{if(e.isPrimary){start=e.clientX;plate.setPointerCapture(e.pointerId)}};
    plate.onpointercancel=()=>start=null;
    plate.onpointerup=e=>{
        if(e.isPrimary&&start!=null&&entries.length>1&&Math.abs(e.clientX-start)>45)show(index+(e.clientX<start?1:-1));
        start=null;
    };
    find('#download').onclick=()=>{
        if(!file)return;
        const href=URL.createObjectURL(file);
        Object.assign(document.createElement('a'),{href,download:file.name}).click();
        setTimeout(()=>URL.revokeObjectURL(href),30000);
    };
    find('#share').onclick=async()=>{
        if(!file)return;
        try{
            if(!navigator.canShare?.({files:[file]})){
                feedback.textContent='此瀏覽器無法直接分享圖片，請先下載酒卡。';
                return;
            }
            await navigator.share({files:[file]});
        }catch(error){if(error.name!=='AbortError')feedback.textContent='無法分享，請先下載酒卡。'}
    };
    const dialog=find('#confirm');
    find('#remove').onclick=()=>{
        dialog.returnValue='';
        dialog.querySelector('p').textContent='即將刪除「'+entries[index].name+'」及其分析與故事。此操作無法復原。';
        dialog.showModal();
    };
    dialog.onclose=async()=>{
        if(dialog.returnValue!=='delete')return;
        const {id}=entries[index];
        find('#remove').disabled=true;
        try{
            await api('delete',{id});
            entries=entries.filter(c=>c.id!==id);
            if(!entries.length)return location.replace('collection.html');
            show(0);
            feedback.textContent='酒卡已刪除。';
        }catch(error){
            if(['expired','guest','missing'].includes(error))close(error);
            else feedback.textContent=explain(error);
        }finally{find('#remove').disabled=false}
    };
    const state=await session;
    if(!state.email)return close(state.error||'guest');
    // 定期核對工作階段，避免共用裝置切換帳號後仍展示舊內容。
    limit=Date.now()+state.remaining*1000;
    const check=async()=>{
        if(Date.now()>=limit)return close('expired');
        try{if((await api('session')).email!==state.email)close('expired')}
        catch(e){if(e==='expired')close(e)}
    };
    addEventListener('focus',check);
    setInterval(check,60000);
    setTimeout(()=>close('expired'),state.remaining*1000);
    try{
        entries=(await api('cards')).cards;
        if(!entries.length){
            notice.textContent='這裡還沒有酒卡。完成現場體驗後，掃描專屬 QR Code，把第一杯帶回來。';
            find('#visit-link').hidden=false;
            return;
        }
        notice.textContent=location.hash==='#saved'?'酒卡已收入你的私人收藏。':'';
        if(location.hash==='#saved')history.replaceState(null,'',location.pathname);
        show(0);
    }catch(error){close(error)}
})();
