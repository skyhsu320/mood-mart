// 第二幕以捲動位置作為唯一時間軸，可雙向逐格回看。
(()=>{
    const film=document.querySelector('.fluid-hero');
    const frame=film.querySelector('.frame');
    const stage=frame.querySelector('.fluid-stage');
    const poster=frame.querySelector('.poster');
    const echo=frame.querySelector('.echo');
    const canvas=echo.querySelector('canvas');
    const first=echo.querySelector('.echo-first');
    const last=echo.querySelector('.echo-last');
    const narrow=matchMedia('(max-aspect-ratio: 1/1), (max-width:760px)');
    const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
    let warming=true, draw, ticket=0, distance=1, previous=-1;
    // 由視線與球面的解析交點取得法線，雙次折射後取樣虛擬棚燈。
    // 水面依距離衰減，用波高的一階差分計算反射方向。
    function build(gl){
        const program=gl.createProgram();
        function shader(type,source){
            const part=gl.createShader(type);
            gl.shaderSource(part,source);
            gl.compileShader(part);
            if(!gl.getShaderParameter(part,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(part));
            gl.attachShader(program,part);
            gl.deleteShader(part);
        }
        shader(gl.VERTEX_SHADER,'attribute vec2 xy;void main(){gl_Position=vec4(xy,0.,1.);}');
        shader(gl.FRAGMENT_SHADER,`
        precision highp float;
        uniform vec2 size;
        uniform vec3 dye;
        uniform float t,vertical,intensity;
        vec3 studio(vec3 ray){
            float f=ray.y+.09*sin(ray.x*4.2+ray.z)+.05*sin(ray.z*8.+ray.x*3.);
            vec3 sky=mix(vec3(.99),dye,.14+.6*smoothstep(.03,.98,abs(f)));
            sky*=1.-.78*exp(-abs(f+.23)*18.);
            sky+=.45*exp(-abs(f-.38)*11.);
            sky*=1.-.78*smoothstep(.65,.77,abs(ray.x))*(1.-smoothstep(.78,.86,abs(ray.x)));
            sky+=.43*exp(-abs(f+.145)*120.);
            sky-=.32*exp(-abs(f-.56)*72.);
            sky+=.24*exp(-abs(ray.x-.47)*85.);
            return sky;
        }
        float heightAt(float d){
            float age=max(t-.78,0.);
            float radius=.18+3.7*age;
            float front=d-radius;
            float freq=34.+10.*intensity;
            return .006*sin(36.*d-10.*t)*exp(-d*2.)+
                (.018+.022*intensity)*sin(freq*front)*exp(-abs(front)*6.)*smoothstep(.77,.81,t)+
                .085*exp(-d*d*65.)*sin(age*23.)*exp(-age*6.);
        }
        void main(){
            vec2 uv=gl_FragCoord.xy/size;
            vec2 q=(uv-.5)*vec2(size.x/size.y,1.);
            float contact=mix(-.19,-.147,vertical);
            vec2 surface=vec2(q.x,(q.y-contact)*4.8);
            float d=length(surface);
            vec3 background=mix(vec3(.968,.976,.984),dye,.05+.54*abs(q.y+.07));
            float slope=(heightAt(d+.001)-heightAt(d))/.001;
            vec3 n=normalize(vec3(-slope*surface/max(d,.001),1.));
            vec3 water=studio(reflect(normalize(vec3(0.,.95,-.32)),n));
            water+=.33*exp(-abs(slope-.42)*7.);
            water*=1.-.35*exp(-4.*d);
            vec3 col=mix(background,water,smoothstep(.0,.16,-q.y)*.8*exp(-d*.68));
            float fall=clamp((t-.48)/.32,0.,1.);
            float radius=mix(.184,.124,vertical)*smoothstep(.13,.37,t)*(1.-smoothstep(.74,.82,t));
            vec2 ctr=vec2(.14*sin(t*8.)*(1.-smoothstep(.12,.55,t)),mix(.095,.006,vertical)-fall*fall*mix(.31,.18,vertical));
            vec2 local=q-ctr;
            float stretch=1.+.08*sin(t*24.)+.3*fall;
            local*=vec2(sqrt(stretch),1./stretch);
            float sd=length(local)-radius;
            if(sd<0.&&radius>.001){
                vec3 N=normalize(vec3(local,sqrt(max(0.,radius*radius-dot(local,local)))));
                vec3 view=vec3(0.,0.,-1.);
                vec3 inside=refract(view,N,1./1.333);
                vec3 back=normalize(N-2.*dot(N,inside)*inside);
                vec3 exitRay=refract(inside,-back,1.333);
                vec3 reflected=reflect(view,N);
                float fresnel=.026+.974*pow(1.-max(N.z,0.),5.);
                vec3 refracted=studio(exitRay)*mix(vec3(1.),dye,.34+.35*intensity);
                col=mix(refracted,studio(reflected),fresnel+.13);
                col+=.88*pow(max(dot(reflected,normalize(vec3(-.42,.76,.45))),0.),52.);
                col+=.68*pow(max(dot(reflected,normalize(vec3(.27,-.82,-.4))),0.),18.);
                col+=.2*exp(-abs(N.z-.28)*44.);
                col*=.76+.24*smoothstep(0.,.055,N.z);
            }
            gl_FragColor=vec4(col,1.);
        }`);
        gl.linkProgram(program);
        if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
        const point=gl.getAttribLocation(program,'xy');
        gl.enableVertexAttribArray(point);
        gl.vertexAttribPointer(point,2,gl.FLOAT,false,0,0);
        const uniform=name=>gl.getUniformLocation(program,name);
        const size=uniform('size'),dye=uniform('dye'),time=uniform('t'),portrait=uniform('vertical'),strength=uniform('intensity');
        return p=>{
            const mood=emotionProfiles[film.dataset.emotion||'neutral'];
            const rgb=mood.color||'#98AAB7';
            gl.viewport(0,0,canvas.width,canvas.height);
            gl.uniform2f(size,canvas.width,canvas.height);
            gl.uniform3fv(dye,[1,3,5].map(i=>parseInt(rgb.slice(i,i+2),16)/255));
            gl.uniform1f(time,p);
            gl.uniform1f(portrait,narrow.matches?1:0);
            gl.uniform1f(strength,mood.amplitude);
            gl.drawArrays(gl.TRIANGLES,0,3);
        };
    }
    function position(){
        ticket=0;
        if(!film.classList.contains('running'))return;
        const p=clamp(-film.getBoundingClientRect().top/distance);
        if(p===previous)return;
        if(previous>=0&&previous<.78&&p>=.78)dispatchEvent(new Event('moodmart:drop'));
        previous=p;
        // 鏡頭從杯緣推入，一圈向外擴大的水線帶出第二幕。
        const cut=ramp(.08,.38,p),part=ramp(0,.32,p);
        poster.style.opacity=1-part;
        poster.style.transform='translateX('+(-part*12)+'%)';
        stage.style.transform='scale('+(1+.32*part)+')';
        echo.style.opacity=cut>0?1:0;
        const x=narrow.matches?53:67;
        const y=narrow.matches?42:33;
        echo.style.clipPath=cut>=1?'none':'circle('+cut*104+'vmax at '+x+'% '+y+'%)';
        first.style.opacity=ramp(.22,.4,p)*(1-ramp(.53,.68,p));
        last.style.opacity=ramp(.63,.83,p);
        if(cut>0&&draw)draw(p);
    }
    function seek(){if(!ticket&&film.classList.contains('running'))ticket=requestAnimationFrame(position)}
    function layout(){
        const active=(warming||!!draw)&&!motionDisabled&&innerHeight>=frame.offsetHeight-2;
        film.classList.toggle('running',active);
        if(active){
            frame.append(echo);
            distance=film.offsetHeight-frame.offsetHeight;
            const cap=narrow.matches?780000:1550000;
            const scale=Math.min(devicePixelRatio,1.6,Math.sqrt(cap/(frame.clientWidth*frame.clientHeight)));
            canvas.width=Math.round(frame.clientWidth*scale);
            canvas.height=Math.round(frame.clientHeight*scale);
            previous=-1;
            position();
        }else{
            film.append(echo);
            for(const el of [poster,echo,first,last,stage])el.removeAttribute('style');
        }
    }
    function init(){
        warming=false;
        if(!motionDisabled&&!draw){
            const gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:false});
            if(gl)try{draw=build(gl)}catch(err){console.warn('改為靜態詩句',err)}
        }
        layout();
    }
    new MutationObserver(()=>{previous=-1;seek()}).observe(film,{attributes:true,attributeFilter:['data-emotion']});
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();draw=null;layout()});
    canvas.addEventListener('webglcontextrestored',init);
    reducedMotion.addEventListener('change',init);
    addEventListener('scroll',seek,{passive:true});
    addEventListener('resize',layout);
    addEventListener('pageshow',layout);
    // 保留捲動距離。手機先畫出酒杯，收到手勢時再預熱下一幕。
    layout();
    if(narrow.matches&&!location.hash&&!scrollY&&!motionDisabled){
        const intent=new AbortController();
        const start=()=>{intent.abort();init()};
        for(const type of ['touchstart','wheel','keydown','scroll']){
            addEventListener(type,start,{passive:true,signal:intent.signal});
        }
        return;
    }
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
        if(opening&&!opening.hidden){
            const afterOpening=new MutationObserver(()=>{
                if(!opening.hidden)return;
                afterOpening.disconnect();
                init();
            });
            afterOpening.observe(opening,{attributes:true,attributeFilter:['hidden']});
        }else if('requestIdleCallback' in window)requestIdleCallback(init,{timeout:480});
        else setTimeout(init,0);
    }));
})();
