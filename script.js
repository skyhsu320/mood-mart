// 各區獨立掛載，個別畫布或瀏覽器 API 失敗時其餘段落仍可操作。
function mountEffect(fn,...args){
    try{return fn(...args)}catch(error){console.warn(fn.name,error)}
}
function watchSize(element,callback){
    if(window.ResizeObserver)new ResizeObserver(callback).observe(element);
    else {
        addEventListener('resize',callback);
        addEventListener('pageshow',callback);
        callback();
    }
}
function observeScenes(callback,options){
    if(window.IntersectionObserver)return new IntersectionObserver(callback,options);
    const nodes=new Set(),margin=parseFloat(options && options.rootMargin)||0;
    let ticket=0;
    function scan(){
        ticket=0;
        callback(Array.from(nodes,target=>{
            const box=target.getBoundingClientRect();
            return {target,isIntersecting:box.bottom>=-margin&&box.top<=innerHeight+margin};
        }));
    }
    function queue(){if(!ticket)ticket=requestAnimationFrame(scan)}
    const events=['scroll','resize','load','pageshow'];
    events.forEach(type=>addEventListener(type,queue,{passive:true}));
    return {
        observe(node){nodes.add(node);queue()},
        disconnect(){nodes.clear();events.forEach(type=>removeEventListener(type,queue));cancelAnimationFrame(ticket)}
    };
}
const menu=document.querySelector('.menu-panel');
const toggle=document.querySelector('.menu-button');
const bar=document.querySelector('.site-header');

// 原生浮層保留點擊外部與 Esc。舊版瀏覽器使用相同鍵盤行為。
if (menu && typeof menu.hidePopover==='function') {
    menu.addEventListener('toggle',event=>bar.classList.toggle('opened',event.newState==='open'));
    menu.addEventListener('click',e=>{ if(e.target.closest('a')) menu.hidePopover(); });
} else if(menu&&toggle) {
    const show=value=>{
        menu.hidden=!value;
        bar.classList.toggle('opened',value);
        menu.classList.toggle('open',value);
        toggle.setAttribute('aria-expanded',String(value));
    };
    show(false);
    toggle.addEventListener('click',()=>show(menu.hidden));
    document.addEventListener('click',e=>{if(!toggle.contains(e.target)) show(false)});
    document.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&!menu.hidden){show(false);toggle.focus()}
    });
}
let lastY=0;
function navigate(){
    const y=Math.max(0,scrollY);
    if(!bar)return;
    bar.classList.toggle('solid',y>45);
    if(Math.abs(y-lastY)>6||y<60){
        bar.classList.toggle('away',y>lastY&&y>95);
        lastY=y;
    }
}
addEventListener('scroll',navigate,{passive:true});
navigate();

// 每次工作階段只播放一次，捲動、按鍵或點擊都可中止。
function playArrival(overlay){
    if(location.hash||scrollY)return;
    try {
        if(sessionStorage.getItem('mm2.arrival'))return;
        sessionStorage.setItem('mm2.arrival','seen');
    }catch{}
    overlay.hidden=false;
    const events=['keydown','pointerdown','touchstart','scroll','pagehide'];
    let timeout;
    function finish(){
        clearTimeout(timeout);
        overlay.hidden=true;
        events.forEach(type=>removeEventListener(type,finish));
        overlay.removeEventListener('click',finish);
        overlay.removeEventListener('animationend',end);
    }
    function end(e){if(e.animationName==='curtain')finish()}
    events.forEach(type=>addEventListener(type,finish,{passive:true}));
    overlay.addEventListener('click',finish);
    overlay.addEventListener('animationend',end);
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(overlay.hidden)return;
        overlay.classList.add('opening');
        timeout=setTimeout(finish,3000);
    }));
}

const clamp=x=>Math.max(0,Math.min(1,x));
const moods=['bloom','ease','surge','settle'];
const colors=['green','yellow','red','blue'];

// 等實際快照就緒。沒有快照或被取消時，在目的頁播放同一條橢圓揭幕曲線。
function connectPages(){
    const root=document.documentElement,key='moodmart.incoming';
    let incoming=false,transition=null,timer,epoch=0;
    try{
        incoming=sessionStorage.getItem(key)===location.pathname;
        sessionStorage.removeItem(key);
    }catch{}
    if(document.referrer){
        const ref=new URL(document.referrer);
        incoming=incoming||(ref.origin===location.origin&&ref.pathname!==location.pathname);
    }
    const nav=performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
    if(nav && nav.type==='reload')incoming=false;
    function clear(){
        clearTimeout(timer);
        root.classList.remove('arriving');
    }
    function reveal(){
        if(!incoming||root.classList.contains('arriving'))return;
        root.classList.add('arriving');
        timer=setTimeout(clear,950);
    }
    addEventListener('pageswap',event=>{
        if(event.viewTransition)event.viewTransition.ready.catch(()=>{});
    });
    function capture(vt){
        if(!vt){reveal();return}
        clear();
        transition=vt;
        vt.ready.catch(()=>{if(transition===vt){incoming=true;reveal()}});
    }
    addEventListener('pagereveal',event=>capture(event.viewTransition));
    // defer 腳本可能晚於 pagereveal，補查目前文件的快照。
    if(document.activeViewTransition)capture(document.activeViewTransition);
    addEventListener('pageshow',event=>{
        if(event.persisted)incoming=true;
        const current=epoch;
        requestAnimationFrame(()=>{
            if(epoch!==current||transition||!incoming)return;
            if(document.activeViewTransition)return capture(document.activeViewTransition);
            if(document.getAnimations&&document.getAnimations().some(a=>a.animationName==='emerge'))return;
            reveal();
        });
    });
    addEventListener('pagehide',()=>{epoch++;transition=null;clear()});
    document.addEventListener('click',event=>{
        const a=event.target.closest('a[href]');
        if(!a||a.target||a.hasAttribute('download')||event.defaultPrevented||event.button||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
        if(a.origin!==location.origin)return;
        if(a.pathname===location.pathname){
            if(a.hash)root.classList.add('browsing');
        }else{
            try{sessionStorage.setItem(key,a.pathname)}catch{}
        }
    });
}

// 不錄音。由選色、落水和觸碰事件合成輕敲杯緣的泛音。
function mountChimes(){
    const button=document.querySelector('.sound-toggle');
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!button||!Audio)return;
    button.hidden=false;
    let ctx,output,last=-1,mood=1;
    function stop(){
        button.setAttribute('aria-pressed','false');
        if(output)output.disconnect();
        if(ctx)ctx.close().catch(()=>{});
        ctx=output=null;
        last=-1;
    }
    function play(drop=false){
        if(document.hidden||!ctx||ctx.state!=='running')return;
        const t=ctx.currentTime;
        if(t-last<.13)return;
        last=t;
        const base=[659.26,440,587.33,293.66][mood]*(drop ? .75 : 1);
        const partials=drop?[[1,.09,.4],[2.04,.018,.18]]:[[1,.065,1.25],[2.71,.013,.44],[4.12,.005,.19]];
        for(const [ratio,level,duration] of partials){
            const wave=ctx.createOscillator(),gain=ctx.createGain();
            wave.frequency.setValueAtTime(base*ratio*(drop ? .62 : 1.004),t);
            wave.frequency.exponentialRampToValueAtTime(base*ratio,t+(drop ? .075 : .024));
            gain.gain.setValueAtTime(0,t);
            gain.gain.linearRampToValueAtTime(level,t+.006);
            gain.gain.exponentialRampToValueAtTime(.00001,t+duration);
            wave.connect(gain).connect(output);
            wave.start(t);
            wave.stop(t+duration+.01);
        }
    }
    button.addEventListener('click',async()=>{
        if(ctx)return stop();
        let audio;
        try{
            audio=ctx=new Audio();
            output=audio.createGain();
            output.connect(audio.destination);
            await audio.resume();
            if(audio===ctx){button.setAttribute('aria-pressed','true');play()}
        }catch{if(!audio||audio===ctx)stop()}
    });
    document.addEventListener('click',e=>{
        const el=e.target.closest('.spectrum-options button,.mood-card,.quadrant,.collection-index a,.folio button');
        if(!el)return;
        const choice=el.dataset.emotion?moods.indexOf(el.dataset.emotion):colors.findIndex(c=>el.closest('.'+c));
        if(choice>=0)mood=choice;
        play();
    });
    document.addEventListener('pointerdown',e=>{
        if(e.isPrimary&&e.button===0&&e.target.matches('.shape-art'))play(true);
    });
    document.addEventListener('keydown',e=>{
        if(!e.repeat&&e.target.matches('.shape-art')&&[' ','Enter'].includes(e.key))play(true);
    });
    addEventListener('moodmart:drop',()=>play(true));
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
    addEventListener('pagehide',stop);
}

// 多條諧波共用包絡線，手勢改變振幅與峰值位置，僅在可見時持續重繪。
function mountScore(canvas){
    const ctx=canvas.getContext('2d');
    if(!ctx)return;
    const hero=canvas.closest('.fluid-hero'),foot=canvas.closest('.footer');
    const host=hero||foot||canvas.closest('.journey');
    let width=0,height=0,active=false,ticket=0,last=0,phase=1,position=.47,target=.47,level=.25;
    function draw(now){
        ticket=0;
        if(!active||!width||document.hidden)return;
        if(now-last<31){ticket=requestAnimationFrame(draw);return}
        const dt=Math.min(.065,(now-last)/1000);
        last=now;
        const profile=emotionProfiles[hero&&hero.dataset.emotion||'neutral'];
        const step=Number(canvas.dataset.step||0);
        const freq=hero?profile.frequency:[.65,1.12,1.85,1.35,.78][step];
        const energy=hero?profile.amplitude:[.34,.71,.53,.89,.36][step];
        phase+=dt*(.55+level*1.3+profile.speed*.56);
        position+=(target-position)*.1;
        level*=Math.exp(-dt*1.4);
        // 柔線與短柱共用中心曲線，切換情緒時維持相位一致。
        function waveY(x,u){
            const dx=x-position;
            const envelope=Math.sin(x*Math.PI)**.7;
            const burst=Math.exp(-dx*dx*29);
            const f=x*(10+freq*6)-phase+u*1.72;
            const a=Math.sin(f)+profile.overtone*Math.cos(f*1.87-phase)+u*.55;
            const b=Math.cos(8*x+phase*.71-3.5*u);
            return .5+envelope*(.095*b+(.10+.083*energy+.076*level*burst)*a);
        }
        const lines=foot?5:13;
        const samples=Math.min(340,Math.round(width/2));
        ctx.clearRect(0,0,width,height);
        for(let j=0;j<lines;j++){
            const u=j/(lines-1)-.5;
            ctx.lineWidth=j===0||j===lines-1?1.12:.8;
            ctx.strokeStyle=foot?'#ced5db':hero&&j%3!==0?'#ffffff':'#526774';
            ctx.globalAlpha=foot ? .56 : hero ? .55 : .35;
            ctx.beginPath();
            for(let i=0;i<=samples;i++){
                const x=i/samples;
                ctx.lineTo(x*width,waveY(x,u)*height);
            }
            ctx.stroke();
        }
        // 短柱沿同一條諧波生長，峰值跟隨光譜、手勢和五步體驗。
        const count=Math.max(12,Math.round(width/(foot?4:width<600?5:7)));
        ctx.lineCap='round';
        ctx.lineWidth=foot?1.3:Math.min(2.6,width/420+1);
        ctx.strokeStyle=foot?'#f5f6f7':'#536c7b';
        ctx.globalAlpha=foot ? .76:hero ? .44:.5;
        ctx.beginPath();
        for(let i=1;i<count;i++){
            const x=i/count, weight=Math.sin(x*Math.PI)**.7;
            const local=Math.exp(-((x-position)**2)*44);
            const ridge=waveY(x,0);
            const beat=Math.abs(Math.cos(x*(18+freq*5)+phase*.65))**5;
            const amp=weight*(1.1+height*(foot ? .23:.112)*beat*(.5+energy*.6+level*local*.55));
            ctx.moveTo(x*width,ridge*height-amp);
            ctx.lineTo(x*width,ridge*height+amp);
        }
        ctx.stroke();
        ticket=requestAnimationFrame(draw);
    }
    function wake(burst=false){
        if(burst)level=1;
        if(active&&!ticket&&!document.hidden)ticket=requestAnimationFrame(draw);
    }
    watchSize(canvas,()=>{
        const scale=Math.min(devicePixelRatio,1.5);
        width=canvas.clientWidth;height=canvas.clientHeight;
        canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
        ctx.setTransform(scale,0,0,scale,0,0);
        wake();
    });
    observeScenes(([entry])=>{active=entry.isIntersecting;if(active)wake()}).observe(canvas);
    host.addEventListener('pointermove',event=>{
        target=clamp(event.clientX/innerWidth);wake(true);
    },{passive:true});
    new MutationObserver(()=>wake(true)).observe(hero||canvas,{attributes:true,attributeFilter:['data-step','data-emotion']});
    document.addEventListener('visibilitychange',()=>wake());
}

// 同一幀先讀取畫面座標，之後才寫入樣式。離開畫面的段落停止運算。
function directScenes(){
    function transform(node,property,value){
        if(property in node.style)node.style[property]=value;
        else node.style.transform=property+'('+String(value).replace(' ',',')+')';
    }
    const panels=[...document.querySelectorAll('.installation-art,.statement,.about-hero,.collection-index,.card-detail,#menu .mood-grid,.analysis-item,.team-photo,.steps')];
    const visible=new Set();
    const guide=document.querySelector('.journey .score');
    const progress=document.querySelector('.progress');
    let ticket=0;
    function render(){
        ticket=0;
        const h=innerHeight;
        const reading=clamp(scrollY/Math.max(1,document.documentElement.scrollHeight-h));
        const positions=[...visible].map(el=>[el,el.getBoundingClientRect()]);
        if(progress)progress.style.setProperty('--read',reading);
        for(const [el,b] of positions){
            const enter=clamp((h-b.top)/Math.min(h*.73,b.height*.8+55));
            const travel=clamp((h-b.top)/(h+b.height));
            if(el.matches('.installation-art')){
                el.style.clipPath='inset('+9*(1-enter)+'% '+29*(1-enter)**2+'%)';
                el.querySelector('img').style.transform='scale('+(1.11-.11*travel)+')';
            }else if(el.matches('.statement')){
                el.querySelector('.stream').style.clipPath='inset(0 '+100*(1-enter)**2+'% 0 0)';
            }else if(el.matches('.about-hero')){
                const exit=clamp(-b.top/b.height);
                transform(el.querySelector('img'),'scale',1+.18*exit);
                transform(el.querySelector('h1'),'translate',(-5*exit)+'vw 0');
                transform(el.querySelector('em'),'translate',(10*exit)+'vw 0');
            }else if(el.matches('.collection-index')){
                const exit=clamp(-b.top/b.height);
                [...el.children].forEach((link,i)=>link.style.transform='rotateX('+(-exit*(i%2?16:34))+'deg)');
            }else if(el.matches('.card-detail')){
                const side=el.parentElement.matches('.green,.red')?1:-1;
                el.querySelector('.originals').style.setProperty('--turn',((1-enter)**2*side*40)+'deg');
            }else if(el.matches('.mood-grid')){
                el.style.setProperty('--fold',.66*(1-enter)**2);
            }else if(el.matches('.analysis-item')){
                transform(el.querySelector('.score-line'),'scale',enter+' 1');
            }else if(el.matches('.team-photo')){
                transform(el.querySelector('img'),'scale',.88+.12*enter);
            }else if(el.matches('.steps')){
                const step=Math.min(4,Math.floor(clamp((h*.48-b.top)/b.height)*5));
                if(guide.dataset.step!==String(step)){
                    guide.dataset.step=step;
                    [...el.children].forEach((item,i)=>item.classList.toggle('playing',step===i));
                }
            }
        }
    }
    function schedule(){if(!ticket)ticket=requestAnimationFrame(render)}
    const observer=observeScenes(entries=>{
        for(const entry of entries)entry.isIntersecting?visible.add(entry.target):visible.delete(entry.target);
        schedule();
    },{rootMargin:'100px'});
    panels.forEach(panel=>observer.observe(panel));
    const about=document.querySelector('.about-hero');
    if(about)about.addEventListener('pointermove',event=>{
        const glow=about.querySelector('.refraction');
        glow.style.setProperty('--light-x',event.clientX+'px');
        glow.style.setProperty('--light-y',event.clientY+scrollY+'px');
    },{passive:true});
    addEventListener('scroll',schedule,{passive:true});
    addEventListener('resize',schedule);
    addEventListener('pageshow',schedule);
    schedule();
}

const emotionProfiles = {
    neutral: {
        quote: "選一道水紋，觀看情緒如何流動。",
        amplitude: 0.42, speed: 0.44, flow: 0.5, spacing: 2,
        frequency: 1, overtone: 0.34, fall: 0, spread: 0.09, taper: 0.06, direction: 1
    },
    bloom: {
        color: "#86AE8C", quote: "一點光落下，水面向四周打開。",
        amplitude: 0.82, speed: 0.77, flow: 0.8, spacing: 4.2,
        frequency: 1.18, overtone: 0.23, fall: -25, spread: 0.75, taper: 0.05, direction: 1
    },
    ease: {
        color: "#DFCA79", quote: "光在水面停一會兒，漣漪輕輕舒開。",
        amplitude: 0.21, speed: 0.29, flow: 0.43, spacing: 2.9,
        frequency: 0.71, overtone: 0.08, fall: -4, spread: 0.27, taper: 0.08, direction: 1
    },
    surge: {
        color: "#C97D7D", quote: "一股水撞上另一股，沉默有了稜角。",
        amplitude: 0.98, speed: 0.94, flow: 0.63, spacing: 2.35,
        frequency: 1.87, overtone: 0.79, fall: 8, spread: 0.17, taper: 0.12, direction: 1
    },
    settle: {
        color: "#7D9DBF", quote: "餘波慢慢向下，水底收起最後一道光。",
        amplitude: 0.13, speed: 0.14, flow: 0.25, spacing: 3.55,
        frequency: 0.54, overtone: 0.11, fall: 43, spread: 0.05, taper: 0.56, direction: -1
    }
};

// 情緒光譜管理選色、中文題字與朗讀狀態，畫布使用同一組色票。
function mountMaterial(stage) {
    const hero = stage.closest(".fluid-hero");
    const spectrum = hero.querySelector(".spectrum");
    const choices = [...spectrum.querySelectorAll("[data-emotion]")];
    const reset = spectrum.querySelector(".spectrum-reset");
    const quote = spectrum.querySelector(".spectrum-quote");

    function applyProfile(name) {
        const profile = emotionProfiles[name];
        if (profile.color) {
            hero.dataset.emotion = name;
            hero.style.setProperty("--emotion-color", profile.color);
            hero.style.setProperty("--emotion-mid", "color-mix(in srgb, var(--emotion-color), var(--accent) 14%)");
            hero.style.setProperty("--emotion-dark", "color-mix(in srgb, var(--emotion-color) 49%, var(--ink))");
        } else {
            delete hero.dataset.emotion;
            for (const name of ["color", "mid", "dark"]) hero.style.removeProperty("--emotion-" + name);
        }
        for (const button of choices) button.setAttribute("aria-pressed", String(button.dataset.emotion === name));
        reset.setAttribute("aria-pressed", String(name === "neutral"));
        if (quote.textContent !== profile.quote) quote.textContent = profile.quote;
        const preview=document.querySelector('.sculpture img');
        if(preview){
            const shape=name==='neutral'?'bloom':name;
            preview.src='images/glass-'+shape+'.png';
            if(shape==='bloom')preview.srcset='images/bloom-small.png 530w, images/glass-bloom.png 950w';
            else preview.removeAttribute('srcset');
        }
        document.querySelectorAll('#menu .mood-card').forEach((card,i)=>card.classList.toggle('picked',moods[i]===name));
    }

    for (const button of choices) {
        const name = button.dataset.emotion;
        button.style.setProperty("--swatch", emotionProfiles[name].color);
        button.addEventListener("click", () => applyProfile(name));
    }
    reset.addEventListener("click", () => applyProfile("neutral"));
    spectrum.hidden = false;

    window.addEventListener("moodmart:motion", ({ detail }) => {
        if (detail && typeof detail.emotion === "string" && Object.prototype.hasOwnProperty.call(emotionProfiles, detail.emotion)) {
            applyProfile(detail.emotion);
        }
    });
}

// 每一列依序是曲線的空間座標、側寬與深度。用封閉曲線吹製出不同厚薄的玻璃。
function makeGlassMesh() {
    const paths = [
        null,
        // 黃：兩端圓厚，中段舒展成低矮、相互掩映的綢帶。
        [[1.03,.19,.05,.25,.29],[.86,.44,-.12,.27,.22],[.44,.46,-.27,.19,.17],
         [.01,.29,-.34,.14,.15],[-.51,.32,-.22,.21,.22],[-.96,.17,-.01,.29,.28],
         [-1.04,-.13,.19,.26,.27],[-.72,-.34,.29,.22,.23],[-.24,-.31,.36,.22,.24],
         [.21,-.22,.31,.27,.25],[.65,-.21,.22,.33,.32],[.95,-.11,.13,.27,.28]],
        // 紅：上下兩個轉折往相反方向拉開，在中央以不同深度交越。
        [[.48,.64,.12,.20,.22],[.59,1.00,.02,.095,.12],[.20,.98,-.18,.16,.18],
         [-.18,.68,-.32,.22,.17],[-.26,.30,-.37,.19,.15],[.05,-.07,-.34,.17,.17],
         [.37,-.42,-.20,.27,.19],[.22,-.74,-.08,.21,.19],[-.63,-1.00,.08,.09,.12],
         [-.58,-.60,.24,.16,.22],[-.44,-.24,.34,.28,.23],[-.11,.01,.40,.19,.21],
         [.23,.30,.29,.13,.15]],
        // 藍：上端如布料掛起，下半部積成偏心的厚滴與一道內褶。
        [[.42,.39,.01,.11,.14],[.29,.86,-.10,.087,.11],[.04,1.00,-.18,.12,.14],
         [-.23,.72,-.24,.14,.15],[-.29,.29,-.27,.12,.16],[-.44,-.11,-.21,.17,.19],
         [-.57,-.45,-.11,.28,.26],[-.48,-.76,.06,.31,.33],[-.16,-.86,.25,.36,.36],
         [.09,-.61,.38,.27,.25],[.12,-.19,.33,.115,.16],[.21,.01,.15,.09,.12],
         [.36,-.27,-.10,.12,.16],[.50,-.42,-.16,.14,.17],[.56,-.20,-.19,.11,.12]]
    ];
    const rings = 176, sides = 48;
    const count = rings * sides;
    const index = (i, j) => ((i + rings) % rings) * sides + (j + sides) % sides;
    function sample(path, t) {
        const base = Math.floor(t), f = t - base, n = path.length;
        const [a,b,c,d] = [-1,0,1,2].map(k => path[(base + k + n) % n]);
        // 週期三次 B 樣條在閉合處保有連續曲率，急轉彎也不會超出控制點。
        const g = 1-f;
        return b.map((value,k) => (g*g*g*a[k]+(4-6*f*f+3*f*f*f)*value
            +(1+3*f+3*f*f-3*f*f*f)*c[k]+f*f*f*d[k])/6);
    }
    // 綠色雕塑的外緣與開口各自成形，分枝之間是連續而厚薄不一的玻璃膜。
    const leafEdge = [[1.32,.18],[1.19,.45],[.87,.48],[.53,.37],[.38,.49],[.40,.85],[.30,1.16],
        [.15,1.23],[.06,.98],[-.04,.65],[-.29,.41],[-.53,.48],[-.80,.74],[-1.10,.78],
        [-1.18,.61],[-.95,.35],[-.77,.06],[-.77,-.30],[-.63,-.60],[-.61,-.92],
        [-.45,-1.04],[-.20,-.85],[.01,-.55],[.29,-.39],[.61,-.32],[.93,-.13],[1.12,.03]];
    const profiles = paths.map((path, mood) => {
        const position = new Float32Array(count*3), normal = new Float32Array(count*3);
        for (let i = 0; i < rings; i++) {
            if (mood === 0) {
                const t = i/rings, angle = t*2*Math.PI+.11;
                const [edgeX,edgeY] = sample(leafEdge,t*leafEdge.length);
                const rawAngle=Math.atan2(edgeY+.10,edgeX+.06);
                // 孔緣按同一方向繞行，分枝回勾也不會把兩段內緣疊在一起。
                const aperture=angle+.42*Math.atan2(Math.sin(rawAngle-angle),Math.cos(rawAngle-angle));
                const ca=Math.cos(aperture),sa=Math.sin(aperture);
                const outerRadius=Math.hypot(edgeX+.06,edgeY+.10);
                const innerRadius=1/Math.hypot((ca-.21*sa)/.36,sa/.24);
                const outerX=outerRadius*ca-.06,outerY=outerRadius*sa-.10;
                const innerX=innerRadius*ca-.06,innerY=innerRadius*sa-.10;
                for(let j=0;j<sides;j++) {
                    const v=j/sides*2*Math.PI, f=(1+Math.cos(v))*.5;
                    const x=innerX+(outerX-innerX)*f, y=innerY+(outerY-innerY)*f;
                    const fold=.27*Math.sin(2*angle+.45)+.19*Math.sin(3.8*x-2.6*y);
                    const z=fold*(.34+.80*f)+.21*Math.sin(v)*(1+.38*Math.sin(angle*3))
                        +.066*Math.sin(angle+v)*Math.sin(v);
                    position.set([x,y,z],3*index(i,j));
                }
                continue;
            }
            const t = i / rings * path.length;
            const [x,y,z,width,depth] = sample(path,t);
            const before = sample(path,t-.01), after = sample(path,t+.01);
            const [dx,dy,dz] = after.slice(0,3).map((v,k) => v-before[k]);
            const flat = Math.hypot(dx,dy), length = Math.hypot(flat,dz);
            const sideX = dy/flat, sideY = -dx/flat;
            // 限制朝彎心的截面厚度，避免緊彎內側翻面、自相交。
            const tangent=[dx/length,dy/length,dz/length];
            const acceleration=[x,y,z].map((value,k)=>after[k]+before[k]-2*value);
            const parallel=acceleration.reduce((sum,value,k)=>sum+value*tangent[k],0);
            const curvature=acceleration.map((value,k)=>4*(value-parallel*tangent[k])/(length*length));
            const twist = (.23 + .5*(mood === 2)) * Math.sin(i/rings*Math.PI*4+.6);
            for (let j = 0; j < sides; j++) {
                const v = j/sides*Math.PI*2;
                const side = width*Math.cos(v), deep = depth*Math.sin(v);
                const a = side*Math.cos(twist)-deep*Math.sin(twist);
                const b = deep*Math.cos(twist)+side*Math.sin(twist);
                const offset=[a*sideX-b*dx/flat*dz/length,a*sideY-b*dy/flat*dz/length,b*flat/length];
                const inward=offset.reduce((sum,value,k)=>sum+value*curvature[k],0);
                const ratio=inward>.55 ? (.55+.31*Math.tanh((inward-.55)/.31))/inward : 1;
                position.set([x+ratio*offset[0],y+ratio*offset[1],z+ratio*offset[2]],3*index(i,j));
            }
        }
        for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
            const u = 3*index(i+1,j), v = 3*index(i-1,j), a = 3*index(i,j+1), b = 3*index(i,j-1);
            const du = [0,1,2].map(k => position[u+k]-position[v+k]);
            const dv = [0,1,2].map(k => position[a+k]-position[b+k]);
            const n = [du[1]*dv[2]-du[2]*dv[1],du[2]*dv[0]-du[0]*dv[2],du[0]*dv[1]-du[1]*dv[0]];
            const magnitude = Math.hypot(...n) || 1;
            normal.set(n.map(value => value/magnitude),3*index(i,j));
        }
        const bubbleCenters=[];
        for(const fraction of [.14,.61,.78]){
            const a=3*index(Math.floor(fraction*rings),0), b=3*index(Math.floor(fraction*rings),sides/2);
            for(let k=0;k<3;k++)bubbleCenters.push((position[a+k]+position[b+k])*.5);
        }
        return {position,normal,bubbleCenters};
    });
    const indices = new Uint16Array(count*6);
    for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) {
        const a=index(i,j), b=index(i+1,j), c=index(i+1,j+1), d=index(i,j+1);
        indices.set([a,b,c,a,c,d],6*a);
    }
    return {profiles,indices,rings,sides};
}

// AI Bartender 可對 #shape 發送 moodmart:voice-features，detail 僅包含已正規化的數值。
// RMS 與喚起度為 0–1。音高、語速、愉悅度為 -1–1（0 為中性），null 清除輸入。
const glassVoiceFeatures=Object.freeze({
    rms: [0,1],        // 形體擴張
    pitch: [-1,1],     // 局部延伸方向
    speechRate: [-1,1],// 液體流速
    valence: [-1,1],   // 曲線與色液濃度
    arousal: [0,1]     // 震盪與動態能量
});

// 依序記下背面深度、後層玻璃與最前層折射，保留交疊處的透視。
function makeGlassRenderer(canvas, gl, mesh) {
    // 剪切的漸消光帶以接點為起始，沿曲面不同方向傳遞。
    const contactLight = `
        float contactLight(vec2 p,vec3 wave,vec3 trace,float drive) {
            vec2 d=p-wave.xy;
            vec2 shear=vec2(d.x+.48*d.y,d.y-.22*d.x);
            float drift=shear.x+.33*sin(shear.y*4.)*sin(shear.y*4.);
            float tail=drift-(.03+.68*wave.z);
            float across=shear.y+.32*drift;
            float flash=exp(-tail*tail*130.-across*across*(18./(1.+wave.z))-wave.z*3.9);
            vec2 drag=p-trace.xy;
            vec2 fold=vec2(drag.x+.55*drag.y,drag.y-.46*drag.x);
            float streak=trace.z*exp(-dot(fold*vec2(4.,10.),fold*vec2(4.,10.)));
            return (flash+streak*.60)*drive;
        }`;
    const vertex = `
        attribute vec3 p0,p1,p2,p3,n0,n1,n2,n3;
        uniform vec4 weights;
        uniform vec2 scale, contact, pull;
        uniform float time, energy;
        uniform vec3 wave, trace;
        uniform vec4 voiceShape;
        uniform float drive, reshape;
        uniform vec2 viewAngle;
        ${contactLight}
        varying vec3 surface, normal, materialPoint;
        mat3 turn(float yaw,float roll) {
            float c=cos(yaw),s=sin(yaw),a=cos(roll),b=sin(roll);
            return mat3(c*a,c*b,-s,-b,a,0.,s*a,s*b,c);
        }
        void main() {
            vec3 p=p0*weights.x+p1*weights.y+p2*weights.z+p3*weights.w;
            vec3 n=n0*weights.x+n1*weights.y+n2*weights.z+n3*weights.w;
            materialPoint=p;
            p*=1.+.065*voiceShape.x;
            p.xy+=vec2(voiceShape.y, .32*voiceShape.z)*.10*exp(-3.*dot(p.xy-contact,p.xy-contact));
            p.y+=.018*voiceShape.w*sin(p.x*3.2-time*4.);
            // 過渡中暫時收攏並沿斜向錯開，讓外形在新輪廓中重新凝聚。
            float stretch=1.+reshape*.050, compress=1.-reshape*.077, shear=reshape*.065;
            p.xy=vec2(p.x*stretch+p.y*shear,p.y*compress);
            n.xy=vec2(n.x/stretch,(n.y-shear*n.x/stretch)/compress);
            float cp=cos(viewAngle.y),sp=sin(viewAngle.y);
            mat3 tilt=mat3(1.,0.,0.,0.,cp,sp,0.,-sp,cp);
            mat3 rotation=turn(-.12+.19*sin(time*.37)+viewAngle.x,.055*sin(time*.43)-.055)*tilt;
            p=rotation*p*(1.+.009*sin(time*.96));
            n=normalize(rotation*n);
            p.y+=.035*sin(time*.76);
            vec2 d=p.xy-contact;
            float near=exp(-2.9*dot(d,d));
            p.xy+=pull*near;
            float jacobian=max(.25,1.-5.8*near*dot(d,pull));
            n.xy+=5.8*d*near*(dot(n.xy,pull)+n.z*energy*.09)/jacobian;
            p.z+=near*energy*.09;
            p+=n*.012*contactLight(p.xy,wave,trace,drive);
            surface=p;
            normal=normalize(n);
            gl_Position=vec4(scale*p.xy,-p.z*.6,1.);
        }`;
    const fragment = `
        precision highp float;
        varying vec3 surface, normal, materialPoint;
        uniform sampler2D rear, underGlass;
        uniform vec2 fluid;
        uniform vec4 weights;
        uniform vec3 bubbleSites[3];
        uniform vec2 viewport, scale, contact, pull;
        uniform vec3 tint, wave, trace;
        uniform vec4 voiceShape;
        uniform float time, hold, liquidClock, liquidAge, drive;
        uniform int backPass;
        ${contactLight}

        // 霧藍展間的採光窗、側牆及天空構成同一組全景照明。
        vec3 room(vec3 r) {
            float sky=smoothstep(-.35,.9,r.y);
            vec3 light=mix(vec3(.69,.76,.80),vec3(.90,.94,.96),sky);
            float wall=smoothstep(-.94,-.21,r.x)*smoothstep(-.02,.54,r.z);
            light=mix(light,vec3(.24,.32,.36),wall*.91);
            float sill=r.y+.18*r.x+.28;
            float cove=exp(-pow(abs(sill/.21),2.))*smoothstep(-.93,.16,r.z);
            light*=1.-.46*cove;
            float south=dot(r,normalize(vec3(-.62,.54,.46)));
            light+=vec3(.38,.36,.32)*smoothstep(.71,.98,south);
            float window=r.x+.26*r.y-.44;
            float pane=exp(-pow(abs(window/.135),2.))*smoothstep(-.40,.20,r.y)*smoothstep(-.64,.24,r.z);
            light+=vec3(.76,.77,.75)*pane;
            float ledge=exp(-pow(abs((sill-.23)/.058),2.))*smoothstep(-.45,.35,r.z);
            light+=vec3(.28,.31,.32)*ledge;
            // 遠牆的落地窗與窗外水面。光線彎折時，明暗邊界會在玻璃中壓縮或放大。
            float facing=smoothstep(-.03,.58,-r.z);
            float u=atan(r.x,-r.z);
            float v=r.y+.16*r.x;
            float horizon=v+.12+.085*sin(3.4*u)+.032*sin(8.*u);
            float shore=exp(-pow(abs(horizon)/.097,2.));
            float glimmer=exp(-pow(abs(horizon+.096+.024*sin(5.*u))/.025,2.));
            float beams=.5+.5*cos(8.5*u+.7*v);
            vec3 vista=mix(vec3(.59,.70,.77),vec3(.96,.98,.99),smoothstep(-.57,.29,v));
            vista-=vec3(.41,.38,.34)*shore*(.62+.38*beams);
            vista+=vec3(.23,.22,.20)*glimmer;
            float jamb=exp(-pow(abs(u-.77+.24*v)/.17,4.))+.7*exp(-pow(abs(u+1.15+.28*v)/.11,2.));
            vista-=vec3(.27,.24,.21)*jamb;
            return mix(light,vista,facing)*.86+vec3(.12,.125,.13);
        }
        vec3 readBack(vec2 uv) {
            vec4 data=texture2D(rear,uv);
            float depth=(data.b+data.a/255.)*3.-1.5;
            return vec3(data.rg*2.-1.,depth);
        }
        // 將色液集中在薄薄的捲曲液層，中間與表皮保留清澈的空間。
        float ink(vec3 p,vec2 projectedPoint) {
            vec2 local=projectedPoint-contact;
            p.xy-=fluid*exp(-1.7*dot(local,local));
            float t=liquidClock;
            vec2 advection=fluid-pull;
            p.xy-=.48*advection*exp(-2.*dot(local,local));
            vec2 core=vec2(-.51,.32)*weights.x+vec2(-.64,-.18)*weights.y
                +vec2(-.02,.10)*weights.z+vec2(-.28,-.64)*weights.w;
            vec2 vortex=p.xy-core;
            float turn=(1.9+.44*sin(t*.81)+1.9*length(advection))*exp(-3.5*dot(vortex,vortex));
            p.xy=core+mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*vortex;
            float bend=.30*sin(3.4*p.x+2.1*p.z+t)+.17*sin(3.9*p.y-2.8*p.z-.72*t);
            float fold=p.y+.48*p.x+bend+.32*p.z+.115*sin(5.6*p.x-2.7*p.y+.64*t);
            float plume=exp(-pow(abs(fold+.13)/.20,2.));
            float veil=exp(-pow(abs(fold+.13+.052*sin(8.*p.x+3.*p.z))/.055,2.));
            float second=exp(-pow(abs(fold-.29-.07*cos(4.*p.x-t))/.082,2.));
            float pool=.46+.54*pow(.5+.5*sin(2.6*p.x-3.4*p.y+t*.53),2.);
            float stain=exp(-dot(local,local)/(0.08+.18*hold));
            vec2 bloom=projectedPoint-wave.xy-fluid*.12;
            bloom=vec2(bloom.x+.45*bloom.y,bloom.y-.22*bloom.x);
            float diffusion=exp(-dot(bloom,bloom*vec2(1.,2.2))/(.025+.27*liquidAge))
                *smoothstep(0.,.13,liquidAge)*exp(-liquidAge*2.05);
            vec2 alongDrag=projectedPoint-trace.xy-advection*.23;
            float dragged=trace.z*exp(-dot(alongDrag,alongDrag*vec2(11.,25.)));
            float curl=fold+.13*sin(7.1*p.x+1.6*sin(3.5*p.y+t)+t*.37);
            float fine=exp(-pow(abs(curl+.17)/.028,2.))+.47*exp(-pow(abs(curl+.22)/.021,2.));
            float crossing=.72+.28*smoothstep(.12,.91,pool);
            return (.62*plume+.77*veil+.61*second+1.17*fine)*pool*crossing
                +.88*hold*stain+.83*diffusion+.36*dragged;
        }
        // 微氣泡位於材質內的固定深度；只有折射光段經過球體才會顯影。
        float bubble(vec3 start,vec3 ray,float distanceInGlass,vec3 site,float radius) {
            vec3 delta=site-start;
            float along=clamp(dot(delta,ray),0.,distanceInGlass);
            vec3 offset=ray*along-delta;
            float r=length(offset)/radius;
            float rim=exp(-pow(abs(r-.82)/.21,2.));
            return rim*(.17-.37*dot(offset.xy/radius,vec2(-.49,.87)))
                -.07*exp(-r*r*3.);
        }
        void main() {
            vec3 n=normalize(normal);
            if(backPass==1) {
                float depth=clamp((surface.z+1.5)/3.,0.,.9999);
                vec2 encoded=n.xy/(abs(n.x)+abs(n.y)+abs(n.z));
                gl_FragColor=vec4(encoded*.5+.5,floor(depth*255.)/255.,fract(depth*255.));
                return;
            }
            vec3 incident=vec3(0.,0.,-1.);
            vec3 inside=refract(incident,n,1./1.46);
            vec2 uv=gl_FragCoord.xy/viewport;
            vec3 back=readBack(uv);
            float thick=clamp((surface.z-back.z)/max(.33,-inside.z),.008,1.35);
            vec3 sampleBack=readBack(uv+inside.xy*thick*scale*.38);
            // 深度連續才採用偏移取樣，輪廓外或另一片摺面不會製造假接縫。
            float trust=smoothstep(-1.39,-1.18,sampleBack.z)*smoothstep(0.,.07,surface.z-sampleBack.z)
                *(1.-smoothstep(.08,.32,abs(sampleBack.z-back.z)));
            back=mix(back,sampleBack,trust);
            thick=clamp((surface.z-back.z)/max(.33,-inside.z),.008,1.35);
            vec3 backNormal=normalize(vec3(back.xy,-max(.002,1.-abs(back.x)-abs(back.y))));
            float cosine=clamp(dot(inside,backNormal),0.,1.);
            float discriminant=1.-1.46*1.46*(1.-cosine*cosine);
            vec3 outgoing=normalize(1.46*inside-(1.46*cosine-sqrt(max(.0001,discriminant)))*backNormal);
            vec3 returned=room(reflect(inside,backNormal));
            vec3 transmitted=mix(returned,room(outgoing),smoothstep(-.055,.075,discriminant));
            float wallView=smoothstep(.08,.92,-outgoing.z)*smoothstep(-.04,.09,discriminant);
            vec2 wallPoint=surface.xy+inside.xy*thick+outgoing.xy*2.8;
            float wash=exp(-pow(abs((wallPoint.y+.09*wallPoint.x+.82)/.39),2.));
            transmitted=mix(transmitted,vec3(.94,.96,.97)-vec3(.14,.11,.095)*wash,wallView*.19);
            float density=0.;
            for(int i=0;i<7;i++) {
                float u=(float(i)+.5)/7.;
                float clearShell=smoothstep(.05,.28,u)*smoothstep(.05,.28,1.-u);
                density+=ink(materialPoint+inside*thick*u,surface.xy+inside.xy*thick*u)*clearShell;
            }
            vec3 absorption=-log(max(tint,vec3(.02)));
            // 透過中央液層看見被捲起的薄緣，前後玻璃殼仍透光。
            float coreInk=ink(materialPoint+inside*thick*.53,surface.xy+inside.xy*thick*.53);
            float depthColor=thick*(.045+density*.82+1.12*coreInk)*(1.+.12*voiceShape.z);
            // 濃色液維持最低透光量，連續觸碰時也看得到後方曲面。
            depthColor=3.15*(1.-exp(-depthColor/3.15));
            vec3 filterColor=exp(-absorption*depthColor);
            transmitted*=filterColor;
            float backFresnel=.035+.38*pow(1.-abs(dot(inside,backNormal)),3.);
            transmitted=mix(transmitted,returned,backFresnel);
            // 交疊時，穿出前層的光線會取到較遠的玻璃及色液。
            if(backPass==0) {
                vec4 layer=texture2D(underGlass,uv+inside.xy*thick*scale*.38);
                float gap=back.z-(layer.a*3.-1.5);
                float coverage=smoothstep(.10,.32,layer.a)*smoothstep(.035,.16,gap);
                transmitted=mix(transmitted,layer.rgb*filterColor,coverage*.63);
            }
            float fresnel=.035+.91*pow(1.-max(n.z,0.),4.5);
            vec3 reflected=room(reflect(incident,n));
            float rim=pow(1.-max(0.,n.z),2.);
            vec3 color=mix(transmitted,reflected,fresnel);
            color+=vec3(.075,.084,.082)*rim*max(0.,reflected.g-.68);
            float sheen=contactLight(surface.xy,wave,trace,drive);
            vec3 windowLight=mix(reflected,vec3(.95,.975,.985),.48);
            color=mix(color,windowLight,sheen*(.18+.10*rim));
            vec3 bubbleStart=materialPoint-vec3(fluid*.24,0.);
            color+=bubble(bubbleStart,inside,thick,bubbleSites[0],.018)
                +bubble(bubbleStart,inside,thick,bubbleSites[1],.010)
                +bubble(bubbleStart,inside,thick,bubbleSites[2],.015);
            gl_FragColor=vec4(clamp(color,0.,1.),backPass==2 ? (surface.z+1.5)/3. : 1.);
        }`;
    const program=gl.createProgram();
    for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
        const shader=gl.createShader(type);
        gl.shaderSource(shader,source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniforms={};
    for (const key of ['scale','weights','contact','pull','wave','time','energy','hold','viewport','tint','rear','underGlass','backPass','fluid','bubbleSites[0]','trace','liquidClock','liquidAge','drive','voiceShape','viewAngle','reshape']) {
        uniforms[key]=gl.getUniformLocation(program,key);
    }
    function buffer(target,data) {
        gl.bindBuffer(target,gl.createBuffer());
        gl.bufferData(target,data,gl.STATIC_DRAW);
    }
    mesh.profiles.forEach(({position,normal},i) => {
        for (const [prefix,data] of [['p',position],['n',normal]]) {
            const location=gl.getAttribLocation(program,prefix+i);
            buffer(gl.ARRAY_BUFFER,data);
            gl.enableVertexAttribArray(location);
            gl.vertexAttribPointer(location,3,gl.FLOAT,false,0,0);
        }
    });
    buffer(gl.ELEMENT_ARRAY_BUFFER,mesh.indices);
    const target=gl.createFramebuffer(), rear=gl.createTexture(), layer=gl.createTexture(), depth=gl.createRenderbuffer();
    for (const texture of [rear,layer]) {
        gl.bindTexture(gl.TEXTURE_2D,texture);
        for (const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
        for (const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
    }
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.DITHER);
    let width=0,height=0;
    const render=state => {
        if (width!==canvas.width || height!==canvas.height) {
            width=canvas.width;
            height=canvas.height;
            gl.viewport(0,0,width,height);
            for (const texture of [rear,layer]) {
                gl.bindTexture(gl.TEXTURE_2D,texture);
                gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
            }
            gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
            gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,width,height);
            gl.bindFramebuffer(gl.FRAMEBUFFER,target);
            gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rear,0);
            gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
            if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error('玻璃背面深度緩衝配置失敗');
        }
        gl.uniform2f(uniforms.viewport,width,height);
        gl.uniform2fv(uniforms.scale,state.scale);
        gl.uniform4fv(uniforms.weights,state.weights);
        gl.uniform2fv(uniforms.contact,state.contact);
        gl.uniform2fv(uniforms.pull,state.pull);
        gl.uniform2fv(uniforms.viewAngle,state.viewAngle);
        gl.uniform2fv(uniforms.fluid,state.fluid);
        const sites=mesh.profiles[0].bubbleCenters.map((_,k)=>
            mesh.profiles.reduce((sum,profile,i)=>sum+state.weights[i]*profile.bubbleCenters[k],0));
        gl.uniform3fv(uniforms['bubbleSites[0]'],sites);
        gl.uniform3fv(uniforms.wave,state.wave);
        gl.uniform3fv(uniforms.trace,state.trace);
        gl.uniform4fv(uniforms.voiceShape,state.voiceShape);
        gl.uniform3fv(uniforms.tint,state.tint);
        for (const key of ['time','energy','hold','liquidClock','liquidAge','drive','reshape']) gl.uniform1f(uniforms[key],state[key]);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D,null);
        gl.uniform1i(uniforms.underGlass,1);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D,null);
        gl.bindFramebuffer(gl.FRAMEBUFFER,target);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rear,0);
        gl.uniform1i(uniforms.backPass,1);
        gl.cullFace(gl.FRONT);
        gl.clearColor(0,0,0,0);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,layer,0);
        gl.bindTexture(gl.TEXTURE_2D,rear);
        gl.uniform1i(uniforms.rear,0);
        gl.uniform1i(uniforms.backPass,2);
        gl.cullFace(gl.BACK);
        gl.clearDepth(0);
        gl.depthFunc(gl.GREATER);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        gl.clearDepth(1);
        gl.depthFunc(gl.LESS);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D,layer);
        gl.activeTexture(gl.TEXTURE0);
        gl.uniform1i(uniforms.backPass,0);
        gl.cullFace(gl.BACK);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.drawElements(gl.TRIANGLES,mesh.indices.length,gl.UNSIGNED_SHORT,0);
    };
    // 讀取已繪出的玻璃背面，留白與雕塑孔洞不觸發共鳴。
    const pixel=new Uint8Array(4);
    render.hits=(point,scale) => {
        const x=Math.floor((point[0]*scale[0]+1)*width/2);
        const y=Math.floor((point[1]*scale[1]+1)*height/2);
        if(x<0||x>=width||y<0||y>=height||gl.isContextLost()) return false;
        gl.bindFramebuffer(gl.FRAMEBUFFER,target);
        gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,rear,0);
        gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        gl.bindFramebuffer(gl.FRAMEBUFFER,null);
        return pixel[2]>8;
    };
    return render;
}

// 軟體光柵化沿用同一組 3D 頂點、法線與混合權重，深度緩衝處理自遮擋。
function makeGlassFallback(canvas,mesh) {
    const ctx=canvas.getContext('2d'), {profiles,indices}=mesh;
    const vertices=new Float32Array(profiles[0].position.length*2);
    let pixels,depth;
    return state=>{
        const {width:w,height:h}=canvas;
        if(!pixels||pixels.width!==w||pixels.height!==h){
            pixels=ctx.createImageData(w,h);
            depth=new Float32Array(w*h);
        }
        depth.fill(-Infinity);
        const data=pixels.data;
        data.fill(0);
        const {time:t,weights,viewAngle,contact,pull,reshape,voiceShape:v,tint,wave,trace}=state;
        const yaw=-.12+.19*Math.sin(t*.37)+viewAngle[0],pitch=viewAngle[1];
        const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
        const roll=.055*Math.sin(t*.43)-.055,cr=Math.cos(roll),sr=Math.sin(roll);
        const unit=Math.min(w,h)/3.3,zoom=(1+.065*v[0])*(1+.009*Math.sin(t*.96));
        for(let i=0;i<vertices.length;i+=6){
            const j=i/2;
            let x=0,y=0,z=0,nx=0,ny=0,nz=0;
            for(let k=0;k<4;k++){
                const a=weights[k];
                if(!a)continue;
                const {position:p,normal:n}=profiles[k];
                x+=p[j]*a;y+=p[j+1]*a;z+=p[j+2]*a;
                nx+=n[j]*a;ny+=n[j+1]*a;nz+=n[j+2]*a;
            }
            x=x*(1+reshape*.05)+y*reshape*.065;
            y=y*(1-reshape*.077)+.018*v[3]*Math.sin(x*3.2-t*4);
            const py=cp*y-sp*z,pz=sp*y+cp*z,px=c*x+s*pz;
            const u=(cr*px-sr*py)*zoom,b=(sr*px+cr*py)*zoom+.035*Math.sin(t*.76);
            const dx=u-contact[0],dy=b-contact[1],near=Math.exp(-2.9*(dx*dx+dy*dy));
            const fx=u+near*(pull[0]+.1*v[1]),fy=b+near*(pull[1]+.032*v[2]);
            const d=Math.hypot(fx-wave[0],fy-wave[1])-.86*wave[2];
            const ripple=Math.exp(-12*Math.abs(d)-2*wave[2])*state.drive;
            const drag=trace[2]*Math.exp(-14*((fx-trace[0])**2+(fy-trace[1])**2));
            const normalY=cp*ny-sp*nz,normalZ=sp*ny+cp*nz;
            const normalX=c*nx+s*normalZ,front=Math.abs(c*normalZ-s*nx);
            const flow=fy+.22*Math.sin(3*fx+state.liquidClock*4)+state.fluid[1]-.2*normalY;
            const rim=(1-front)**3;
            const line=Math.sin(8*normalY+normalX*3+flow);
            const shine=.78*line**16+.43*rim+.65*ripple+drag;
            const light=.43+.36*front+.14*line+.12*Math.sin(4*flow);
            const dye=clamp(.48-.38*flow+near*state.hold*.35+v[2]*.1);
            vertices[i]=w/2+unit*(fx+.012*ripple*normalX);
            vertices[i+1]=h/2-unit*(fy+.012*ripple*normalY);
            vertices[i+2]=(c*pz-s*x)*zoom+near*state.energy*.09;
            for(let k=0;k<3;k++)vertices[i+3+k]=255*(shine+light*(1-(1-tint[k])*dye*1.55));
        }
        // 重心座標插值，重用像素緩衝，避免逐幀產生路徑及漸層物件。
        const p=vertices;
        for(let i=0;i<indices.length;i+=3){
            const a=indices[i]*6,b=indices[i+1]*6,c=indices[i+2]*6;
            const x=p[a],y=p[a+1],bx=p[b]-x,by=p[b+1]-y,cx=p[c]-x,cy=p[c+1]-y;
            const det=bx*cy-by*cx;
            if(!det)continue;
            const left=Math.max(0,Math.ceil(Math.min(x,p[b],p[c])));
            const right=Math.min(w-1,Math.floor(Math.max(x,p[b],p[c])));
            const top=Math.max(0,Math.ceil(Math.min(y,p[b+1],p[c+1])));
            const bottom=Math.min(h-1,Math.floor(Math.max(y,p[b+1],p[c+1])));
            for(let row=top;row<=bottom;row++)for(let col=left;col<=right;col++){
                const u=((col-x)*cy-(row-y)*cx)/det;
                const v=((row-y)*bx-(col-x)*by)/det;
                const r=1-u-v;
                if(u<0||v<0||r<0)continue;
                const j=row*w+col,z=r*p[a+2]+u*p[b+2]+v*p[c+2];
                if(z<=depth[j])continue;
                depth[j]=z;
                for(let k=3;k<6;k++)data[4*j+k-3]=r*p[a+k]+u*p[b+k]+v*p[c+k];
                data[4*j+3]=238;
            }
        }
        ctx.putImageData(pixels,0,0);
    };
}

// 將照在玻璃上的光束依曲面法線偏折，投向地面。光束密集處形成摺光亮紋。
function makeCausticReceiver(canvas,mesh,palette) {
    const width=420, height=108, maps=[];
    canvas.width=width;
    canvas.height=height;
    const ctx=canvas.getContext('2d');
    const floorDepth=[1.10,.66,1.13,1.23];
    function bake(mood,yaw) {
        const {position,normal}=mesh.profiles[mood];
        const light=[.22,-.94,-.25], density=new Float32Array(width*height);
        const projected=new Float32Array(position.length), irradiance=new Float32Array(position.length/3);
        for(let i=0;i<irradiance.length;i++) {
            const k=3*i;
            const c=Math.cos(yaw), sn=Math.sin(yaw);
            const nx=normal[k]*c+normal[k+2]*sn,ny=normal[k+1],nz=normal[k+2]*c-normal[k]*sn;
            const facing=-(nx*light[0]+ny*light[1]+nz*light[2]);
            irradiance[i]=Math.max(0,facing);
            const drop=Math.max(.03,position[k+1]+floorDepth[mood]);
            const bend=.43+.11*(1-facing);
            const rayX=(light[0]-bend*nx)/Math.max(.40,-light[1]+bend*ny);
            const rayZ=(light[2]-bend*nz)/Math.max(.40,-light[1]+bend*ny);
            const x=position[k]*c+position[k+2]*sn+rayX*drop;
            const z=position[k+2]*c-position[k]*sn+rayZ*drop;
            projected[k]=(x/3.7+.46)*width;
            projected[k+1]=(.50+z*.66-.078*x)*height;
        }
        // 以面積加權，避免靠近內彎的細三角形在人為的網格接縫上累積光。
        for(let i=0;i<mesh.indices.length;i+=3) {
            const [a,b,c]=mesh.indices.subarray(i,i+3);
            const cosine=(irradiance[a]+irradiance[b]+irradiance[c])/3;
            if(cosine<.01) continue;
            const u=3*a,v=3*b,w=3*c;
            const ax=position[v]-position[u],ay=position[v+1]-position[u+1],az=position[v+2]-position[u+2];
            const bx=position[w]-position[u],by=position[w+1]-position[u+1],bz=position[w+2]-position[u+2];
            const power=cosine*Math.hypot(ay*bz-az*by,az*bx-ax*bz,ax*by-ay*bx)*1100;
            for(let j=0;j<4;j++) {
                const f=[.18,.63,.18,.34][j], g=[.18,.18,.63,.33][j];
                const x=projected[u]+f*(projected[v]-projected[u])+g*(projected[w]-projected[u]);
                const y=projected[u+1]+f*(projected[v+1]-projected[u+1])+g*(projected[w+1]-projected[u+1]);
                const col=Math.floor(x), row=Math.floor(y);
                if(col<0 || col>=width-1 || row<0 || row>=height-1) continue;
                const fx=x-col,fy=y-row,k=row*width+col;
                density[k]+=power*(1-fx)*(1-fy); density[k+1]+=power*fx*(1-fy);
                density[k+width]+=power*(1-fx)*fy; density[k+width+1]+=power*fx*fy;
            }
        }
        const mask=document.createElement('canvas');
        mask.width=width; mask.height=height;
        const m=mask.getContext('2d'), pixels=m.createImageData(width,height);
        for(let i=0;i<density.length;i++) {
            const x=i%width, y=Math.floor(i/width);
            const edge=Math.min(1,x/24,(width-1-x)/24,y/17,(height-1-y)/17);
            const feather=edge*edge*(3-2*edge);
            pixels.data[i*4+3]=255*feather*(1-Math.exp(-density[i]*1.45));
        }
        m.putImageData(pixels,0,0);
        const plate=document.createElement('canvas'); plate.width=width; plate.height=height;
        const p=plate.getContext('2d');
        p.filter='blur(11px)'; p.drawImage(mask,0,2);
        p.globalCompositeOperation='source-in';
        const wash=palette[mood].map(v=>Math.round(92+v*89));
        p.fillStyle='rgba('+wash.join(',')+',.21)'; p.fillRect(0,0,width,height);
        // 白光經散射後帶有極淡的象限色，亮部與底色以寬柔邊相融。
        const lightTint=palette[mood].map(v=>Math.round(249+v*6));
        m.globalCompositeOperation='source-in'; m.fillStyle='rgb('+lightTint.join(',')+')'; m.fillRect(0,0,width,height);
        p.globalCompositeOperation='source-over';
        p.filter='blur(2.65px)'; p.globalAlpha=.68; p.drawImage(mask,3,-1);
        return plate;
    }
    return (state,unit) => {
        const ground=state.weights.reduce((sum,w,i)=>sum+w*floorDepth[i],0);
        canvas.style.width=unit*3.70+'px';
        canvas.style.height=unit*.60+'px';
        canvas.style.top='calc(50% + '+unit*(ground-.22)+'px)';
        ctx.clearRect(0,0,width,height);
        for(let i=0;i<4;i++) {
            const weight=state.weights[i];
            if(weight<.006) continue;
            if(!maps[i]) maps[i]=[bake(i,-.31),bake(i,.07)];
            ctx.save();
            const [x,y,glint]=state.ground;
            const yaw=Math.max(0,Math.min(1,.5+.5*Math.sin(state.time*.37)+state.viewAngle[0]*1.15));
            ctx.translate(width*.46+x*36+glint*state.wave[0]*8,height*.5+y*10);
            ctx.transform(1+.12*x+.06*glint,.025*Math.sin(state.time*.43)+y*.050,
                .11*x+.08*glint,1+.09*glint,0,0);
            ctx.globalAlpha=weight*(1-yaw);
            ctx.drawImage(maps[i][0],-width*.46,-height*.5);
            ctx.globalAlpha=weight*yaw;
            ctx.drawImage(maps[i][1],-width*.46,-height*.5);
            ctx.restore();
        }
    };
}

// 回彈、色液慣性與殘留動能依象限混合，切換途中也能繼續拖曳。
const glassMotion={
    bloom:  { spring:154, damping:14, liquidSpring:35, viscosity:6.5, reach:.43, decay:2.3, viewReturn:3.0, resonance:.93 },
    ease:   { spring:71,  damping:17, liquidSpring:20, viscosity:9.0, reach:.34, decay:3.2, viewReturn:2.6, resonance:.65 },
    surge:  { spring:222, damping:11, liquidSpring:47, viscosity:5.5, reach:.46, decay:1.9, viewReturn:3.6, resonance:1.22 },
    settle: { spring:44,  damping:15, liquidSpring:11, viscosity:8.1, reach:.30, decay:2.7, viewReturn:2.1, resonance:.59 }
};

function mountGallery(gallery) {
    let canvas=gallery.querySelector('.shape-art');
    const options=gallery.querySelector('.spectrum-options');
    const names=[];
    for (const button of options.querySelectorAll('button[data-emotion]')) {
        button.style.setProperty('--swatch',emotionProfiles[button.dataset.emotion].color);
        const name=button.dataset.emotion;
        names.push(name);
        button.addEventListener('click',() => select(name));
    }
    gallery.hidden=false;
    const palette=names.map(name => [1,3,5].map(start => parseInt(emotionProfiles[name].color.slice(start,start+2),16)/255));
    const mesh=makeGlassMesh();
    const drawGround=mountEffect(makeCausticReceiver,gallery.querySelector('.shape-light'),mesh,palette);
    const state={
        weights:[1,0,0,0], scale:[1,1], tint:palette[0], time:0, energy:0, hold:0,
        contact:[0,0], pull:[0,0], fluid:[0,0], ground:[0,0,0],
        wave:[0,0,9], trace:[0,0,0], liquidClock:0, liquidAge:9, drive:1,
        voiceShape:[0,0,0,0], viewAngle:[0,0], reshape:0
    };
    const voiceTarget=Object.keys(glassVoiceFeatures).map(()=>0);
    const voice=voiceTarget.slice();
    gallery.addEventListener('moodmart:voice-features',event => {
        if(event.detail!==null && (!event.detail || typeof event.detail!=='object')) return;
        Object.entries(glassVoiceFeatures).forEach(([name,[min,max]],i) => {
            const value=event.detail && event.detail[name];
            if(event.detail===null) voiceTarget[i]=0;
            else if(Number.isFinite(value)) voiceTarget[i]=Math.max(min,Math.min(max,value));
        });
        redraw();
    });
    const velocity=[0,0], fluidVelocity=[0,0], target=[0,0], viewTarget=[0,0];
    const motion=names.map(name=>glassMotion[name]);
    const mixMotion=property=>motion.reduce((sum,profile,i)=>sum+state.weights[i]*profile[property],0);
    let tintPending=true,switchAt=-Infinity, fromWeights=state.weights.slice(), fromTint=state.tint.slice(), fromReshape=0;
    let dragReach=motion[0].reach;
    let lastGround=-Infinity, lastContact=-Infinity, dragLight=0;
    let selected=0, pointer=null, pressed=false, started=0, previousPoint=[0,0], previousTime=0;
    let frame=0,last=0,visible=false,unit=1,draw;
    const manualColor=!window.CSS||!CSS.registerProperty||!CSS.supports('color','color-mix(in srgb, black, white)');
    let gl,backup;
    function software(){
        if(backup)return;
        // 原畫布保持焦點與手勢，覆蓋層只負責顯示軟體繪製的影像。
        backup=document.createElement('canvas');
        backup.className='shape-art';
        backup.style.pointerEvents='none';
        backup.setAttribute('aria-hidden','true');
        canvas.after(backup);
        canvas.style.opacity='0';
        draw=makeGlassFallback(backup,mesh);
        resize();
        redraw();
    }
    function hardware(){
        try{
            gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:true});
            if(!gl){draw=makeGlassFallback(canvas,mesh);return}
            draw=makeGlassRenderer(canvas,gl,mesh);
            if(backup){backup.remove();backup=null;canvas.style.opacity=''}
            redraw();
        }catch(error){console.warn('切換至軟體繪製',error);software()}
    }
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();software()});
    canvas.addEventListener('webglcontextrestored',hardware);
    hardware();
    function select(name) {
        const next=names.indexOf(name);
        if(next!==selected) {
            fromWeights=state.weights.slice();
            fromTint=state.tint.slice();
            fromReshape=state.reshape;
            tintPending=true;
            switchAt=performance.now();
            selected=next;
        }
        gallery.querySelector('.shape-number').textContent=String(selected+1).padStart(2,'0');
        gallery.querySelector('.shape-dimensions').textContent=(selected<2?'高':'低')+'愉悅度 · '+(selected%2===0?'高':'低')+'喚起度';
        gallery.querySelector('.shape-verse').textContent=emotionProfiles[name].quote;
        lastGround=-Infinity;
        for (const button of options.children) button.setAttribute('aria-pressed',String(button.dataset.emotion===name));
        if(!manualColor)gallery.style.setProperty('--emotion-dark',emotionProfiles[name].color);
        gallery.querySelector('.shape-name').textContent=['Euphoria','Serenity','Intensity','Stillness'][selected];
        redraw();
    }
    function resize() {
        const width=canvas.clientWidth, height=canvas.clientHeight;
        if (!width || !height) return;
        const dpr=Math.min(Math.max(devicePixelRatio,1.32),2,Math.sqrt(1380000/(width*height)));
        lastGround=-Infinity;
        canvas.width=Math.max(1,Math.round(width*dpr));
        canvas.height=Math.max(1,Math.round(height*dpr));
        if(backup){backup.width=canvas.width;backup.height=canvas.height}
        unit=Math.min(width,height)/3.30;
        state.scale=[2*unit/width,2*unit/height];
        redraw();
    }
    function tick(now) {
        frame=0;
        if (!visible || document.hidden) return;
        const elapsed=last ? Math.min(.09,(now-last)/1000) : 1/60;
        if(last && now-last<28) { redraw(); return; }
        last=now;
        const phase=Math.max(0,Math.min(1,(now-switchAt)/1040));
        const blend=phase*phase*(3-2*phase);
        const pigmentPhase=Math.max(0,Math.min(1,(phase-.07)/.93));
        const pigment=pigmentPhase*pigmentPhase*(3-2*pigmentPhase);
        state.weights=fromWeights.map((w,i)=>w+(Number(i===selected)-w)*blend);
        state.tint=fromTint.map((channel,i)=>channel+(palette[selected][i]-channel)*pigment);
        if(manualColor&&tintPending){
            tintPending=phase<1;
            const fog=[227,233,237];
            const rgb=state.tint.map((v,i)=>Math.round(102*v+.6*fog[i]));
            gallery.style.setProperty('--glass-fog','rgb('+rgb.join(',')+')');
        }
        state.reshape=fromReshape*(1-blend)+(phase<1 ? Math.sin(Math.PI*phase)**2*.82 : 0);
        const speed=names.reduce((sum,name,i) => sum+state.weights[i]*emotionProfiles[name].speed,0);
        const voiceBlend=1-Math.exp(-elapsed*5.5);
        voice.forEach((value,i) => { voice[i]+=(voiceTarget[i]-value)*voiceBlend; });
        const [rms,pitch,speechRate,valence,arousal]=voice;
        state.voiceShape=[rms,pitch,valence,arousal];
        state.drive=mixMotion("resonance")+.18*arousal;
        state.time+=elapsed*(.32+speed*.56+state.energy*.8+arousal*.25);
        state.liquidClock+=elapsed*(.10+speed*.26+state.energy*.16)*(1+.53*speechRate);
        state.wave[2]=Math.min(9,state.wave[2]+elapsed*(.86+speed*.55));
        state.liquidAge=Math.min(9,state.liquidAge+elapsed*(.69+speed*.31));
        dragLight*=Math.exp(-elapsed*7);
        state.trace[2]+=(dragLight-state.trace[2])*(1-Math.exp(-elapsed*13));
        state.energy*=Math.exp(-elapsed*mixMotion("decay"));
        const gathering=pressed ? Math.min(1,Math.max(0,(now-started-180)/650)) : 0;
        state.hold+=(gathering-state.hold)*(1-Math.exp(-elapsed*4.5));
        const spring=mixMotion("spring"), damping=mixMotion("damping");
        const liquidSpring=mixMotion("liquidSpring"), viscosity=mixMotion("viscosity");
        dragReach=mixMotion("reach");
        const viewBlend=1-Math.exp(-elapsed*(pressed?9:mixMotion("viewReturn")));
        for(let axis=0;axis<2;axis++) {
            state.viewAngle[axis]=state.viewAngle[axis]+(viewTarget[axis]-state.viewAngle[axis])*viewBlend;
        }
        for(let axis=0;axis<2;axis++) {
            const steps=Math.ceil(elapsed*120), dt=elapsed/Math.max(1,steps);
            for(let step=0;step<steps;step++) {
                velocity[axis]+=((target[axis]-state.pull[axis])*spring-velocity[axis]*damping)*dt;
                state.pull[axis]+=velocity[axis]*dt;
                fluidVelocity[axis]+=((state.pull[axis]-state.fluid[axis])*liquidSpring-fluidVelocity[axis]*viscosity)*dt;
                state.fluid[axis]+=fluidVelocity[axis]*dt;
            }
        }
        const groundBlend=1-Math.exp(-elapsed*(2.1+speed*1.65));
        const glint=state.trace[2]*.42+Math.exp(-state.wave[2]*3.2)*.55;
        const lightTarget=[state.pull[0],state.pull[1],glint];
        state.ground.forEach((value,i)=>{state.ground[i]+=(lightTarget[i]-value)*groundBlend;});
        if(drawGround&&now-lastGround>48) { drawGround(state,unit); lastGround=now; }
        try{draw(state)}catch(error){if(!gl||backup)throw error;software()}
        redraw();
    }
    function redraw() {
        if (!frame && visible && !document.hidden) frame=requestAnimationFrame(tick);
    }
    function point(event) {
        const box=canvas.getBoundingClientRect();
        return [(event.clientX-box.left-box.width/2)/unit,(box.top+box.height/2-event.clientY)/unit];
    }
    function touch(p,now) {
        state.contact=p;
        state.wave=[...p,0];
        state.liquidAge=0;
        state.trace=[...p,0];
        dragLight=0;
        lastContact=now;
        pressed=true;
        started=previousTime=now;
        previousPoint=p;
        redraw();
    }
    function release() {
        pointer=null;
        pressed=false;
        target.fill(0);
        viewTarget.fill(0);
        dragLight=0;
        redraw();
    }
    canvas.addEventListener('pointerdown',event => {
        if (!event.isPrimary || event.button!==0) return;
        const at=point(event);
        if(draw.hits && !draw.hits(at,state.scale)) return;
        pointer=event.pointerId;
        if(canvas.setPointerCapture)canvas.setPointerCapture(pointer);
        touch(at,performance.now());
    });
    canvas.addEventListener('pointermove',event => {
        if (!event.isPrimary) return;
        const p=point(event);
        if(pointer!==event.pointerId) {
            if(event.pointerType==='mouse' && !pressed) {
                state.contact=p;
                viewTarget[0]=.13*Math.tanh(p[0]);
                viewTarget[1]=-.075*Math.tanh(p[1]);
                for(let k=0;k<2;k++) target[k]=.045*Math.tanh(p[k]);
                redraw();
            }
            return;
        }
        const now=performance.now();
        const speed=Math.hypot(p[0]-previousPoint[0],p[1]-previousPoint[1])/Math.max(.009,(now-previousTime)/1000);
        state.energy=Math.min(1,Math.max(state.energy,speed*.12));
        if(now-lastContact>96 && speed>.24) {
            lastContact=now;
            if(!draw.hits || draw.hits(p,state.scale)) {
                state.trace[0]=p[0]; state.trace[1]=p[1];
                dragLight=Math.min(.92,.27+speed*.075);
            }
        }
        const dx=p[0]-state.contact[0],dy=p[1]-state.contact[1];
        viewTarget[0]=.30*Math.tanh(dx*1.6);
        viewTarget[1]=-.20*Math.tanh(dy*1.5);
        target[0]=(dragReach+.14*state.energy)*Math.tanh(dx*2.4);
        target[1]=(dragReach+.14*state.energy)*Math.tanh(dy*2.4);
        previousPoint=p;
        previousTime=now;
        redraw();
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']) {
        canvas.addEventListener(type,event => { if(pointer===event.pointerId) release(); });
    }
    canvas.addEventListener('pointerleave',() => { if(pointer===null) release(); });
    canvas.addEventListener('keydown',event => {
        if(event.key===' ' || event.key==='Enter') {
            event.preventDefault();
            if(!event.repeat) touch([-.39,-.32],performance.now());
        } else if(['ArrowLeft','ArrowRight','ArrowDown','ArrowUp'].includes(event.key)) {
            event.preventDefault();
            state.contact=[-.39,-.32];
            target[0]=.43*((event.key==='ArrowRight')-(event.key==='ArrowLeft'));
            target[1]=.43*((event.key==='ArrowUp')-(event.key==='ArrowDown'));
            redraw();
        }
    });
    canvas.addEventListener('keyup',release);
    canvas.addEventListener('blur',release);
    watchSize(canvas,resize);
    observeScenes(([entry]) => {
        visible=entry.isIntersecting;
        last=0;
        if (visible) redraw(); else release();
    }).observe(canvas);
    document.addEventListener('visibilitychange',() => { last=0; if(document.hidden) release(); else redraw(); });
    select(names[0]);
}

mountEffect(connectPages);
mountEffect(mountChimes);
mountEffect(directScenes);
document.querySelectorAll('.score').forEach(canvas=>mountEffect(mountScore,canvas));
const opening=document.querySelector('.arrival');
if(opening)mountEffect(playArrival,opening);
const stage=document.querySelector('.fluid-stage');
if(stage)mountEffect(mountMaterial,stage);
const gallery=document.querySelector('.shape-gallery');
if(gallery)mountEffect(function prepareGallery(){
    let installed=false;
    // 先保留展品區塊，接近展間才建立網格及折射材質。
    gallery.hidden=false;
    function install(event){
        if(installed)return;
        installed=true;
        prepare.disconnect();
        gallery.removeEventListener('moodmart:voice-features',install);
        mountEffect(mountGallery,gallery);
        if(event)gallery.dispatchEvent(new CustomEvent('moodmart:voice-features',{detail:event.detail}));
    }
    gallery.addEventListener('moodmart:voice-features',install);
    const prepare=observeScenes(entries=>{
        if(!entries.some(entry=>entry.isIntersecting))return;
        install();
    },{rootMargin:'520px 0px'});
    prepare.observe(gallery);
});
// 每個象限兩張，開啟大圖後可連續切換八款。
function mountPrints(){
    const dialog=document.querySelector('.print-view');
    if(!dialog)return;
    if(!dialog.showModal){
        dialog.hidden=true;
        dialog.showModal=()=>{dialog.hidden=false;dialog.setAttribute('open','');dialog.querySelector('button').focus()};
        dialog.close=()=>{dialog.hidden=true;dialog.removeAttribute('open');dialog.dispatchEvent(new Event('close'))};
        dialog.addEventListener('keydown',e=>{if(e.key==='Escape')dialog.close()});
    }
    const windowArt=dialog.querySelector('.view-art');
    const counter=dialog.querySelector('output');
    const download=dialog.querySelector('.download-view');
    const items=[];
    // 直接打開本機 HTML 時，各 file URL 的來源不同，瀏覽器會忽略下載屬性。
    if(location.protocol==='file:'){
        download.target='_blank';
        download.rel='noopener';
        download.textContent='開啟原圖另存 ↗';
    }
    let current=0,origin=null;
    let revision=0,blobUrl;
    function releasePrint(){
        revision++;
        if(blobUrl)URL.revokeObjectURL(blobUrl);
        blobUrl=null;
    }
    dialog.addEventListener('close',()=>{
        releasePrint();
        bar.classList.remove('away');
    });
    function display(index){
        releasePrint();
        const ticket=revision;
        current=(index+items.length)%items.length;
        const {art,color,title,render}=items[current];
        const image=art.cloneNode(true);
        image.loading='eager';
        download.href=art.src;
        if(location.protocol!=='file:')download.download='mood-mart-'+new URL(art.src).pathname.split('/').pop();
        windowArt.className='view-art '+color;
        windowArt.textContent='';windowArt.append(image);
        if(render){
            download.removeAttribute('href');
            download.textContent='製作酒卡中…';
            render().then(blob=>{
                if(ticket!==revision)return;
                blobUrl=URL.createObjectURL(blob);
                image.src=download.href=blobUrl;
                download.download=download.download.replace(/\.webp$/,'.png');
                download.textContent='下載酒卡 ↓';
            }).catch(()=>{
                if(ticket!==revision)return;
                download.href=art.src;
                download.textContent='下載無碼原圖 ↓';
            });
        }
        counter.textContent=title+'　'+String(current+1).padStart(2,'0')+' / '+String(items.length).padStart(2,'0');
    }
    for(const panel of document.querySelectorAll('.emotion-section')){
        const print=panel.querySelector('.print');
        const originals=[...panel.querySelectorAll('.originals img')];
        const title=print.querySelector('h2 span').textContent;
        for(const art of originals){
            const button=document.createElement('button');
            const caption=art.alt||title;
            button.type='button';
            button.className='enlarge';
            button.setAttribute('aria-label','放大 '+caption);
            button.setAttribute('aria-haspopup','dialog');
            const render=prepareMoodCard(art,button,panel.id);
            const index=items.push({art,color:panel.id,title,render})-1;
            art.replaceWith(button);
            button.append(art);
            button.addEventListener('click',()=>{
                display(index);
                dialog.showModal();
            });
        }
    }
    dialog.querySelector('.previous').onclick=()=>display(current-1);
    dialog.querySelector('.next').onclick=()=>display(current+1);
    dialog.querySelector('.close-view').onclick=()=>dialog.close();
    dialog.addEventListener('click',event=>{
        if(event.target===dialog||event.target===windowArt)dialog.close();
    });
    dialog.addEventListener('keydown',event=>{
        if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
            event.preventDefault();
            display(current+(event.key==='ArrowLeft'?-1:1));
        }
    });
    windowArt.addEventListener('pointerdown',e=>{
        if(e.isPrimary)origin={x:e.clientX,y:e.clientY};
    });
    windowArt.addEventListener('pointercancel',()=>origin=null);
    windowArt.addEventListener('pointerup',e=>{
        if(!e.isPrimary||!origin)return;
        const x=e.clientX-origin.x,y=e.clientY-origin.y;
        if(Math.abs(x)>44&&Math.abs(x)>1.4*Math.abs(y))display(current+(x<0?1:-1));
        origin=null;
    });
}
mountEffect(mountPrints);
