// 在瀏覽器本機編碼，不上傳網址或酒卡。保留四格靜區與整數像素。
function moodStamp(page,quadrant){
    const url=new URL(page);
    url.search='';
    url.hash=quadrant;
    const code=qrcode(0,'M');
    code.addData(url.href);
    code.make();
    const n=code.getModuleCount();
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=200;
    const ctx=canvas.getContext('2d');
    const step=Math.floor(200/(n+8)), offset=Math.floor((200-step*n)/2);
    ctx.fillStyle='#fff';
    ctx.fillRect(0,0,200,200);
    ctx.fillStyle='#111';
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        if(code.isDark(y,x))ctx.fillRect(offset+x*step,offset+y*step,step,step);
    }
    return canvas;
}

// 網頁版沿用原始 WebP，僅在選取大圖時輸出有碼的 PNG。
function prepareMoodCard(art,button,quadrant){
    if(!/^https?:$/.test(location.protocol)||typeof qrcode!=='function')return;
    const stamp=moodStamp(location.href,quadrant);
    const overlay=document.createElement('canvas');
    overlay.width=394;
    overlay.height=200;
    overlay.setAttribute('aria-hidden','true');
    const pen=overlay.getContext('2d');
    const ready=async()=>{
        await art.decode();
        pen.save();
        pen.beginPath();
        pen.arc(94,106,84,0,Math.PI*2);
        pen.clip();
        pen.drawImage(art,847,1304,168,168,10,22,168,168);
        pen.restore();
        pen.drawImage(stamp,194,0);
        button.append(overlay);
    };
    let done;
    const load=()=>done??=ready();
    if(art.complete&&art.naturalWidth)load();
    else art.addEventListener('load',load,{once:true});
    return async()=>{
        art.loading='eager';
        await load();
        const out=document.createElement('canvas');
        out.width=1080;
        out.height=1620;
        const ctx=out.getContext('2d');
        ctx.drawImage(art,0,0);
        ctx.drawImage(overlay,627,1282);
        return new Promise((resolve,reject)=>out.toBlob(b=>b?resolve(b):reject(Error('無法輸出酒卡')),'image/png'));
    };
}