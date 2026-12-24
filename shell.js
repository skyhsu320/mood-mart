// 舊版引擎缺少 ES2022 自有屬性檢查，於共用腳本載入前補足。
if(!Object.hasOwn)Object.defineProperty(Object,'hasOwn',{
    value:(object,key)=>Object.prototype.hasOwnProperty.call(object,key),
    configurable:true,writable:true
});
// 只在這裡維護已確認的公開資料，空陣列不會產生空白卡片。
(() => {
    const credits = {
        people: [], // { name, role }
        partners: [], sponsors: [], // 品牌名稱字串
        contact: '' // 聯絡信箱
    };
    const pages = [
        ['品牌首頁','index.html#top'], ['品牌故事','about.html'],
        ['情緒體驗','experience.html'], ['情緒圖鑑','cards.html'],
        ['近期營業','index.html#visit'], ['品牌夥伴','#partners'],
        ['我的情緒收藏','https://mood-mart-backend.onrender.com/collection.html']
    ];
    const main = document.getElementById('main');
    main.insertAdjacentHTML('beforebegin', `    <header class="site-header">
        <div class="header-bar">
            <a class="site-logo" href="index.html#top" aria-label="MOOD MART 品牌首頁">
                <img src="images/mark-mist.png" srcset="images/previews/logo.webp?v=wave 400w, images/mark-mist.png 1117w" sizes="(max-width:760px) 112px, 174px" width="1117" height="446" alt="MOOD MART">
            </a>
            <p class="brand-signature" lang="en">An interactive emotional bar</p>
            <nav class="quick" aria-label="常用導覽"></nav>
            <button type="button" class="sound-toggle" aria-label="互動音效" aria-pressed="false" title="互動音效" hidden>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l6-5v16l-6-5H3z"/><path class="mute" d="m17 10 5 5m0-5-5 5"/></svg>
                <span aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span>
            </button>
            <a class="account" href="https://mood-mart-backend.onrender.com/login.html" aria-label="電子郵件登入">
                <svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="9" r="4.7"/><path d="M4 24c1-10 19-10 20 0"/></svg>
            </a>
            <button class="menu-button" type="button" popovertarget="main-menu"
                    aria-controls="main-menu" aria-label="導覽選單">
                <span></span><span></span><span></span>
            </button>
        </div>
        <!-- 原生浮層支援鍵盤、點擊外部及 Esc 關閉。 -->
        <nav id="main-menu" class="menu-panel" popover="auto" aria-label="主要導覽">
            <div class="menu-wave" aria-hidden="true">
                <span></span><span></span><span></span>
                <span></span><span></span><span></span>
                <span></span><span></span><span></span>
                <span></span><span></span><span></span>
            </div>
        </nav>
        <div class="progress" aria-hidden="true"></div>
    </header>
    `);
    if (!document.querySelector('.fluid-hero')) document.querySelector('.brand-signature').textContent='Emotion is Fluid';
    document.body.insertAdjacentHTML('beforeend', `
    <footer class="footer" id="partners">
        <div class="container footer-inner">
            <div class="signature">
                <a class="footer-brand" href="index.html#top"><img src="images/mark-small.png" width="514" height="205" loading="lazy" alt="MOOD MART."></a>
                <p lang="en">Every emotion has a flavor.</p>
            </div>
            <details class="directory" open>
                <summary>導覽與夥伴</summary>
                <div class="credits">
                    <nav aria-label="頁尾導覽"></nav>
                    <div><h2>品牌夥伴與贊助</h2><p id="patrons"></p></div>
                    <div><h2>聯絡方式</h2><p id="contact"></p></div>
                </div>
            </details>
            <a class="team-link" href="about.html#team">團隊與分工</a>
            <a class="top-button" href="#top">BACK TO TOP ↑</a>
            <div class="copyright">
                <canvas class="score" aria-hidden="true"></canvas>
                <p>© MOOD MART</p>
            </div>
        </div>
    </footer>`);
    // 窄螢幕將連結收在同一列，從選單前往品牌夥伴時自動展開。
    const directory=document.querySelector('.directory');
    const compact=matchMedia('(max-width:960px)');
    const layout=()=>{directory.open=!compact.matches||location.hash==='#partners'};
    layout();
    if(compact.addEventListener)compact.addEventListener('change',layout);
    else compact.addListener(layout);
    addEventListener('hashchange',()=>{if(location.hash==='#partners')directory.open=true});
    document.querySelector('#main-menu').addEventListener('click',e=>{
        if(e.target.closest('a[href="#partners"]'))directory.open=true;
    });
    const node=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
    for (const [i,[name,href]] of pages.entries()) {
        const link = node('a',name);
        link.href=href;
        if(i!==4 && i!==5 && link.pathname===location.pathname) link.setAttribute('aria-current','page');
        if(i>=1 && i<=4) document.querySelector('.quick').append(link.cloneNode(true));
        if(i!==5) document.querySelector('.credits nav').append(link.cloneNode(true));
        const arrow=node('span','↗');
        arrow.setAttribute('aria-hidden','true');
        link.append(arrow);
        document.querySelector('.menu-wave').before(link);
    }
    const list=document.querySelector('.team-grid');
    if(list && credits.people.length){
        list.textContent='';
        for (const {name,role} of credits.people){
            const person=node('article','');
            person.className='team-member';
            person.append(node('h3',name),node('p',role));
            list.append(person);
        }
    }
    document.querySelector('#patrons').textContent=[
        credits.partners.length && '夥伴　'+credits.partners.join('、'),
        credits.sponsors.length && '贊助　'+credits.sponsors.join('、')
    ].filter(Boolean).join(' · ') || '合作名單待公布';
    const contact=document.querySelector('#contact');
    if(credits.contact) contact.append(Object.assign(node('a',credits.contact),{href:'mailto:'+credits.contact}));
    else contact.textContent='聯絡信箱待公布';
})();
