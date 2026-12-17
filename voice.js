// 裝置原值與雕塑的正規化事件分開，缺值先清除前一次的形變。
function applyMoodVoice(raw, gallery=document.querySelector('#shape')){
    const mapped={};
    const scales=[
        ['rms','rms',0,1,0],['pitch_hz','pitch',40,1000,-1],
        ['speech_rate','speechRate',0,12,-1],['valence','valence',1,10,-1],
        ['arousal','arousal',1,10,0]
    ];
    for(const [key,target,lo,hi,min] of scales){
        const n=raw?.[key];
        if(n==null)continue;
        if(!Number.isFinite(n)||n<lo||n>hi)throw new RangeError(key);
        mapped[target]=min+(1-min)*(n-lo)/(hi-lo);
    }
    gallery.dispatchEvent(new CustomEvent('moodmart:voice-features',{detail:null}));
    if(raw)gallery.dispatchEvent(new CustomEvent('moodmart:voice-features',{detail:mapped}));
    return mapped;
}
